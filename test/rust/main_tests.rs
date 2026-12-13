use super::*;
use rusqlite::params;
use std::sync::atomic::{AtomicUsize, Ordering};

static COUNTER: AtomicUsize = AtomicUsize::new(0);

struct Sandbox(PathBuf);

impl Sandbox {
    fn new() -> Self {
        let n = COUNTER.fetch_add(1, Ordering::SeqCst);
        let root = std::env::temp_dir().join(format!("tdotask-test-{}-{}", std::process::id(), n));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        Sandbox(root)
    }

    fn app_dir(&self) -> PathBuf {
        let d = self.0.join("com.tdotask.app");
        fs::create_dir_all(&d).unwrap();
        d
    }

    fn legacy(&self, id: &str, content: &str) -> PathBuf {
        let d = self.0.join(id);
        fs::create_dir_all(&d).unwrap();
        let p = d.join("todo.db");
        fs::write(&p, content).unwrap();
        p
    }
}

impl Drop for Sandbox {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn migrate_copies_previous_identifier_db() {
    let sb = Sandbox::new();
    sb.legacy("com.todotask.app", "from-todotask");
    let dir = sb.app_dir();
    let db = dir.join("todo.db");
    let src = migrate_legacy_db(&dir, &db);
    let src = src.expect("legacy db should be copied");
    assert_eq!(src.parent().unwrap().file_name().unwrap(), "com.todotask.app");
    assert_eq!(fs::read_to_string(&db).unwrap(), "from-todotask");
}

#[test]
fn migrate_prefers_newest_legacy_identifier() {
    let sb = Sandbox::new();
    sb.legacy("com.taskflow.todo", "from-taskflow");
    sb.legacy("com.todotask.app", "from-todotask");
    let dir = sb.app_dir();
    let db = dir.join("todo.db");
    migrate_legacy_db(&dir, &db);
    assert_eq!(fs::read_to_string(&db).unwrap(), "from-todotask");
}

#[test]
fn migrate_falls_back_to_oldest_identifier() {
    let sb = Sandbox::new();
    sb.legacy("com.taskflow.todo", "from-taskflow");
    let dir = sb.app_dir();
    let db = dir.join("todo.db");
    assert!(migrate_legacy_db(&dir, &db).is_some());
    assert_eq!(fs::read_to_string(&db).unwrap(), "from-taskflow");
}

#[test]
fn migrate_never_overwrites_existing_db() {
    let sb = Sandbox::new();
    sb.legacy("com.taskflow.todo", "legacy");
    let dir = sb.app_dir();
    let db = dir.join("todo.db");
    fs::write(&db, "current").unwrap();
    assert!(migrate_legacy_db(&dir, &db).is_none());
    assert_eq!(fs::read_to_string(&db).unwrap(), "current");
}

#[test]
fn migrate_without_legacy_is_noop() {
    let sb = Sandbox::new();
    let dir = sb.app_dir();
    let db = dir.join("todo.db");
    assert!(migrate_legacy_db(&dir, &db).is_none());
    assert!(!db.exists());
}

#[test]
fn migrate_keeps_legacy_file() {
    let sb = Sandbox::new();
    let legacy = sb.legacy("com.taskflow.todo", "legacy");
    let dir = sb.app_dir();
    migrate_legacy_db(&dir, &dir.join("todo.db"));
    assert!(legacy.exists());
}

fn count(conn: &Connection, sql: &str) -> i64 {
    conn.query_row(sql, [], |r| r.get(0)).unwrap()
}

#[test]
fn init_creates_schema_and_seeds_once() {
    let conn = Connection::open_in_memory().unwrap();
    db::init(&conn).unwrap();
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM tasks"), 6);
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM important_dates"), 3);
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM settings WHERE key = 'seeded'"), 1);
    db::init(&conn).unwrap();
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM tasks"), 6);
}

#[test]
fn init_does_not_reseed_after_user_deletes_everything() {
    let conn = Connection::open_in_memory().unwrap();
    db::init(&conn).unwrap();
    conn.execute("DELETE FROM tasks", []).unwrap();
    db::init(&conn).unwrap();
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM tasks"), 0);
}

#[test]
fn seeded_tasks_use_today() {
    let conn = Connection::open_in_memory().unwrap();
    db::init(&conn).unwrap();
    let today = db::today_string();
    let n: i64 = conn
        .query_row("SELECT COUNT(*) FROM tasks WHERE date = ?1", params![today], |r| r.get(0))
        .unwrap();
    assert_eq!(n, 6);
}

#[test]
fn today_string_is_iso_date() {
    let s = db::today_string();
    assert_eq!(s.len(), 10);
    assert_eq!(&s[4..5], "-");
    assert_eq!(&s[7..8], "-");
}

#[test]
fn task_json_uses_camel_case_contract() {
    let json = r#"{"id":"x","timeSlot":"9:00 AM","description":"d","priority":"High","status":"Not Started","duration":"1h","notes":"","completed":true,"date":"2026-12-04"}"#;
    let t: Task = serde_json::from_str(json).unwrap();
    assert_eq!(t.time_slot, "9:00 AM");
    assert!(t.completed);
    let back = serde_json::to_value(&t).unwrap();
    assert!(back.get("timeSlot").is_some());
    assert!(back.get("time_slot").is_none());
}

#[test]
fn app_data_serializes_important_dates_camel_case() {
    let data = AppData {
        tasks: vec![],
        important_dates: vec![ImportantDate { id: "1".into(), date: "2026-01-01".into(), description: "x".into() }],
        top3: vec!["a".into(), "b".into(), "c".into()],
    };
    let v = serde_json::to_value(&data).unwrap();
    assert_eq!(v["importantDates"][0]["description"], "x");
    assert_eq!(v["top3"][2], "c");
}

fn task(id: &str, desc: &str) -> db::Task {
    db::Task {
        id: id.into(),
        time_slot: "9:00 AM".into(),
        description: desc.into(),
        priority: "High".into(),
        status: "Not Started".into(),
        duration: "1h".into(),
        notes: String::new(),
        completed: false,
        date: "2026-12-04".into(),
    }
}

fn payload(mode: &str, tasks: Vec<db::Task>) -> db::ImportPayload {
    db::ImportPayload { mode: mode.into(), tasks, important_dates: vec![], top3: None }
}

#[test]
fn import_merge_twice_has_no_duplicates_and_updates_by_id() {
    let mut conn = Connection::open_in_memory().unwrap();
    db::init(&conn).unwrap();
    let before = count(&conn, "SELECT COUNT(*) FROM tasks");
    let p = payload("merge", vec![task("imp-1", "A"), task("1", "seed overwritten")]);
    db::import_data(&mut conn, &p).unwrap();
    db::import_data(&mut conn, &p).unwrap();
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM tasks"), before + 1);
    let desc: String = conn.query_row("SELECT description FROM tasks WHERE id='1'", [], |r| r.get(0)).unwrap();
    assert_eq!(desc, "seed overwritten");
}

#[test]
fn import_replace_wipes_tasks_and_dates_first() {
    let mut conn = Connection::open_in_memory().unwrap();
    db::init(&conn).unwrap();
    let mut p = payload("replace", vec![task("only", "B")]);
    p.top3 = Some(vec!["x".into(), "y".into(), "z".into()]);
    db::import_data(&mut conn, &p).unwrap();
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM tasks"), 1);
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM important_dates"), 0);
    let top3: String = conn.query_row("SELECT value FROM settings WHERE key='top3'", [], |r| r.get(0)).unwrap();
    assert_eq!(top3, r#"["x","y","z"]"#);
}

#[test]
fn import_rejects_unknown_mode_without_writing() {
    let mut conn = Connection::open_in_memory().unwrap();
    db::init(&conn).unwrap();
    let before = count(&conn, "SELECT COUNT(*) FROM tasks");
    assert!(db::import_data(&mut conn, &payload("nuke", vec![task("z", "Z")])).is_err());
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM tasks"), before);
}

#[test]
fn settings_round_trip() {
    let conn = Connection::open_in_memory().unwrap();
    db::init(&conn).unwrap();
    assert_eq!(db::get_settings(&conn).unwrap(), None);
    db::set_settings(&conn, r#"{"language":"vi"}"#).unwrap();
    db::set_settings(&conn, r#"{"language":"ja"}"#).unwrap();
    assert_eq!(db::get_settings(&conn).unwrap().as_deref(), Some(r#"{"language":"ja"}"#));
}

#[test]
fn export_name_rejects_paths_and_unknown_extensions() {
    assert!(safe_export_name("TDoTask-26-12-04-15-30-05.xlsx").is_ok());
    assert!(safe_export_name("TDoTask-26-12-04-15-30-05.txt").is_ok());
    for bad in ["../evil.xlsx", "a/b.xlsx", "a\\b.txt", "C:evil.txt", "x.exe", "", "..xlsx"] {
        assert!(safe_export_name(bad).is_err(), "{bad} should be rejected");
    }
}

#[test]
fn export_never_overwrites_existing_file() {
    let t = Sandbox::new();
    let dir = t.app_dir();
    let a = write_export(&dir, "TDoTask-x.txt", b"one").unwrap();
    let b = write_export(&dir, "TDoTask-x.txt", b"two").unwrap();
    assert_ne!(a, b);
    assert!(b.ends_with("TDoTask-x (1).txt"));
    assert_eq!(fs::read(&a).unwrap(), b"one");
}

// --- Live web API (ops::dispatch), request guards, desktop helpers ---

fn fresh() -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    db::init(&conn).unwrap();
    conn
}

#[test]
fn dispatch_round_trips_tasks_like_ipc() {
    let mut conn = fresh();
    let t = serde_json::to_value(task("live-1", "from browser")).unwrap();
    ops::dispatch(&mut conn, "add_task", serde_json::json!({ "task": t })).unwrap();
    ops::dispatch(&mut conn, "update_task", serde_json::json!({ "id": "live-1", "patch": { "completed": true, "notes": "n" } })).unwrap();
    let all = ops::dispatch(&mut conn, "get_all_data", serde_json::json!({})).unwrap();
    let row = all["tasks"].as_array().unwrap().iter().find(|t| t["id"] == "live-1").unwrap().clone();
    assert_eq!(row["completed"], true);
    assert_eq!(row["notes"], "n");
    assert_eq!(row["timeSlot"], "9:00 AM");
    ops::dispatch(&mut conn, "delete_task", serde_json::json!({ "id": "live-1" })).unwrap();
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM tasks WHERE id='live-1'"), 0);
}

#[test]
fn dispatch_settings_top3_and_dates() {
    let mut conn = fresh();
    assert_eq!(ops::dispatch(&mut conn, "get_settings", serde_json::json!({})).unwrap(), serde_json::Value::Null);
    ops::dispatch(&mut conn, "set_settings", serde_json::json!({ "json": r#"{"runInBackground":true}"# })).unwrap();
    assert!(ops::setting_flag(&conn, "runInBackground"));
    assert!(!ops::setting_flag(&conn, "missing"));
    ops::dispatch(&mut conn, "set_top3", serde_json::json!({ "top3": ["a", "b", "c"] })).unwrap();
    ops::dispatch(&mut conn, "set_important_dates", serde_json::json!({ "dates": [{ "id": "d", "date": "2026-12-05", "description": "x" }] })).unwrap();
    let all = ops::dispatch(&mut conn, "get_all_data", serde_json::json!({})).unwrap();
    assert_eq!(all["top3"][1], "b");
    assert_eq!(all["importantDates"].as_array().unwrap().len(), 1);
}

#[test]
fn reveal_path_must_be_absolute_without_newlines() {
    assert!(validate_reveal_path("Downloads\\file.xlsx").is_err());
    assert!(validate_reveal_path("C:\\a\n.xlsx").is_err());
    assert!(validate_reveal_path("C:\\a\r.xlsx").is_err());
    #[cfg(windows)]
    assert!(validate_reveal_path(r"C:\Users\x\Downloads\TDoTask.xlsx").is_ok());
    #[cfg(not(windows))]
    assert!(validate_reveal_path("/tmp/TDoTask.xlsx").is_ok());
}

#[test]
fn dispatch_rejects_unknown_commands_and_bad_args() {
    let mut conn = fresh();
    assert!(ops::dispatch(&mut conn, "set_autostart", serde_json::json!({ "enabled": true })).is_err());
    assert!(ops::dispatch(&mut conn, "save_to_downloads", serde_json::json!({})).is_err());
    assert!(ops::dispatch(&mut conn, "reveal_in_explorer", serde_json::json!({ "path": "C:\\\\a.xlsx" })).is_err());
    assert!(ops::dispatch(&mut conn, "add_task", serde_json::json!({ "task": 1 })).is_err());
    assert!(ops::dispatch(&mut conn, "set_settings", serde_json::json!({ "json": "{not json" })).is_err());
}

#[test]
fn setting_flag_survives_malformed_settings() {
    let conn = fresh();
    db::set_settings(&conn, "[]").unwrap();
    assert!(!ops::setting_flag(&conn, "runInBackground"));
}

#[test]
fn live_server_only_answers_its_own_host() {
    assert!(web::host_allowed(Some("localhost:8444")));
    assert!(web::host_allowed(Some("127.0.0.1:8444")));
    assert!(!web::host_allowed(Some("evil.example:8444")));
    assert!(!web::host_allowed(Some("localhost")));
    assert!(!web::host_allowed(None));
}

#[test]
fn live_api_command_names_are_plain() {
    assert_eq!(web::api_command("/api/get_all_data"), Some("get_all_data"));
    assert_eq!(web::api_command("/api/"), None);
    assert_eq!(web::api_command("/api/../x"), None);
    assert_eq!(web::api_command("/api/Get"), None);
    assert_eq!(web::api_command("/daily"), None);
    assert_eq!(web::live_url(), "http://localhost:8444/daily");
}

#[test]
fn live_spa_routes_fall_back_to_index() {
    assert!(web::spa_route("/"));
    assert!(web::spa_route("/daily"));
    assert!(web::spa_route("/settings/"));
    assert!(!web::spa_route("/assets/index-abc.js"));
    assert!(!web::spa_route("/favicon.ico"));
}

#[test]
fn browser_exe_parsed_from_registry_command() {
    assert_eq!(
        desktop::exe_from_command(r#""C:\Program Files\Google\Chrome\Application\chrome.exe" --single-argument %1"#).as_deref(),
        Some(r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    );
    assert_eq!(desktop::exe_from_command(r"C:\Apps\brave.exe -- %1").as_deref(), Some(r"C:\Apps\brave.exe"));
    assert_eq!(desktop::exe_from_command("   ").as_deref(), None);
}

#[test]
fn top_priorities_have_no_fixed_length() {
    let mut conn = fresh();
    let many: Vec<String> = (1..=20).map(|i| format!("p{i}")).collect();
    ops::dispatch(&mut conn, "set_top3", serde_json::json!({ "top3": many })).unwrap();
    let all = ops::dispatch(&mut conn, "get_all_data", serde_json::json!({})).unwrap();
    assert_eq!(all["top3"].as_array().unwrap().len(), 20);
    assert_eq!(all["top3"][19], "p20");
    ops::dispatch(&mut conn, "set_top3", serde_json::json!({ "top3": [] })).unwrap();
    let all = ops::dispatch(&mut conn, "get_all_data", serde_json::json!({})).unwrap();
    assert_eq!(all["top3"].as_array().unwrap().len(), 0);
}

#[test]
fn legacy_three_item_top3_still_reads() {
    let conn = fresh();
    let data = ops::get_all_data(&conn).unwrap();
    assert_eq!(data.top3, vec!["Review quarterly report", "Code review PRs", "Team sync meeting"]);
}

// --- Write batching, data revision, change coalescing (Live sync) ---

#[test]
fn add_tasks_inserts_many_in_one_transaction() {
    let mut conn = fresh();
    let before = count(&conn, "SELECT COUNT(*) FROM tasks");
    let many: Vec<db::Task> = (0..10_000).map(|i| task(&format!("bulk-{i}"), "copied")).collect();
    let t = std::time::Instant::now();
    ops::add_tasks(&mut conn, &many).unwrap();
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM tasks") - before, 10_000);
    // One transaction: well under a few seconds even in a debug build (thousands of separate
    // commits would take far longer on disk).
    assert!(t.elapsed() < std::time::Duration::from_secs(10), "took {:?}", t.elapsed());
}

#[test]
fn add_tasks_is_all_or_nothing() {
    let mut conn = fresh();
    ops::add_task(&conn, &task("dup", "exists")).unwrap();
    let before = count(&conn, "SELECT COUNT(*) FROM tasks");
    let batch = vec![task("new-1", "a"), task("dup", "clash"), task("new-2", "b")];
    assert!(ops::add_tasks(&mut conn, &batch).is_err());
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM tasks"), before);
}

#[test]
fn every_data_write_moves_the_revision_and_reads_do_not() {
    let mut conn = fresh();
    let r0 = ops::revision();
    ops::get_all_data(&conn).unwrap();
    ops::dispatch(&mut conn, "get_revision", serde_json::json!({})).unwrap();
    // Tests run in parallel and share the counter, so writes are checked with ">" not exact steps.
    let t = serde_json::to_value(task("rev-1", "x")).unwrap();
    ops::dispatch(&mut conn, "add_task", serde_json::json!({ "task": t })).unwrap();
    let r1 = ops::revision();
    assert!(r1 > r0);
    ops::update_task(&conn, "rev-1", &serde_json::json!({ "notes": "n" })).unwrap();
    let r2 = ops::revision();
    assert!(r2 > r1);
    ops::delete_task(&conn, "rev-1").unwrap();
    let r3 = ops::revision();
    assert!(r3 > r2);
    assert!(ops::dispatch(&mut conn, "get_revision", serde_json::json!({})).unwrap().as_u64().unwrap() >= r3);
}

#[test]
fn dispatch_exposes_bulk_add_and_revision() {
    let mut conn = fresh();
    let tasks = serde_json::to_value(vec![task("b-1", "a"), task("b-2", "b")]).unwrap();
    ops::dispatch(&mut conn, "add_tasks", serde_json::json!({ "tasks": tasks })).unwrap();
    assert_eq!(count(&conn, "SELECT COUNT(*) FROM tasks WHERE id IN ('b-1','b-2')"), 2);
    assert!(ops::dispatch(&mut conn, "get_revision", serde_json::json!({})).unwrap().is_u64());
    assert!(ops::is_write("add_tasks") && ops::is_write("import_data"));
    assert!(!ops::is_write("get_all_data") && !ops::is_write("get_revision") && !ops::is_write("set_settings"));
}

#[test]
fn coalescer_turns_a_burst_of_writes_into_one_notification() {
    use std::sync::atomic::AtomicUsize;
    use std::sync::Arc;
    use std::time::Duration;
    let fired = Arc::new(AtomicUsize::new(0));
    let f = fired.clone();
    let tx = web::spawn_coalescer(Duration::from_millis(60), Duration::from_millis(2000), move || {
        f.fetch_add(1, Ordering::SeqCst);
    });
    for _ in 0..10_000 {
        tx.send(()).unwrap();
    }
    std::thread::sleep(Duration::from_millis(300));
    assert_eq!(fired.load(Ordering::SeqCst), 1);
    tx.send(()).unwrap();
    std::thread::sleep(Duration::from_millis(300));
    assert_eq!(fired.load(Ordering::SeqCst), 2);
}

#[test]
fn coalescer_still_fires_during_a_steady_stream() {
    use std::sync::atomic::AtomicUsize;
    use std::sync::Arc;
    use std::time::Duration;
    let fired = Arc::new(AtomicUsize::new(0));
    let f = fired.clone();
    let tx = web::spawn_coalescer(Duration::from_millis(100), Duration::from_millis(200), move || {
        f.fetch_add(1, Ordering::SeqCst);
    });
    // A write every 40 ms never leaves 100 ms of quiet; max wait must still fire.
    for _ in 0..20 {
        tx.send(()).unwrap();
        std::thread::sleep(Duration::from_millis(40));
    }
    assert!(fired.load(Ordering::SeqCst) >= 2);
    drop(tx);
}
