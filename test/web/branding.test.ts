import { describe, expect, it } from "vitest"
import { spawnSync } from "node:child_process"
import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { HAS_DESKTOP, ROOT, itDesktop, read, readJson } from "./helpers"

const NAME = "TDoTask"
const SLUG = "tdotask"
const IDENTIFIER = "com.tdotask.app"
const DESCRIPTION = "Plan your day, week, month"

const tauri = HAS_DESKTOP ? readJson("src-tauri/tauri.conf.json") : null
const cargo = HAS_DESKTOP ? read("src-tauri/Cargo.toml") : ""
const html = read("index.html")
const pkg = readJson("package.json")

describe("app name is consistent across web and desktop builds", () => {
  itDesktop("tauri config", () => {
    expect(tauri.productName).toBe(NAME)
    expect(tauri.mainBinaryName).toBe(NAME)
    expect(tauri.identifier).toBe(IDENTIFIER)
    expect(tauri.app.windows[0].title).toBe(NAME)
    expect(tauri.bundle.publisher).toBe(NAME)
  })

  it("package and crate names", () => {
    expect(pkg.name).toBe(SLUG)
    if (!HAS_DESKTOP) return
    expect(cargo).toMatch(new RegExp(`\\[package\\]\\s*name = "${SLUG}"`))
    expect(cargo).toMatch(new RegExp(`\\[\\[bin\\]\\]\\s*name = "${SLUG}"`))
  })

  it("web title and in-app header/notifications", () => {
    expect(html).toContain(`<title>${NAME}</title>`)
    const app = read("src/App.tsx")
    expect(app).toContain(`<span className="app-title">${NAME}</span>`)
    const dir = "src/features/notifications"
    const notifSrc = readdirSync(join(ROOT, dir)).map(n => read(`${dir}/${n}`)).join("\n")
    const titles = notifSrc.match(/notify\(\s*"(\w+)"/g) ?? []
    expect(titles.length).toBeGreaterThan(0)
    expect(titles.every(m => m.includes(NAME))).toBe(true)
  })

  it("same short description everywhere (3-6 words)", () => {
    const words = DESCRIPTION.split(/\s+/).length
    expect(words).toBeGreaterThanOrEqual(3)
    expect(words).toBeLessThanOrEqual(6)
    expect(pkg.description).toBe(DESCRIPTION)
    expect(html).toContain(`<meta name="description" content="${DESCRIPTION}" />`)
    expect(read("README.md")).toContain(DESCRIPTION)
    if (!HAS_DESKTOP) return
    expect(tauri.bundle.shortDescription).toBe(DESCRIPTION)
    expect(cargo).toContain(`description = "${DESCRIPTION}"`)
  })

  it("no old names left in shipped source/config", () => {
    // No shell: `|| true` does not exist in cmd.exe/PowerShell. git grep exits 1 when nothing matches.
    const r = spawnSync(
      "git",
      [
        "grep", "--no-index", "-n", "-I", "-E", "TaskFlow|TodoApp|Task Manager|TodoTask", "--",
        ...["src", "src-tauri/src", "src-tauri/tauri.conf.json", "src-tauri/Cargo.toml", "index.html", "README.md", "package.json"]
          .filter(p => existsSync(join(ROOT, p))),
      ],
      { cwd: ROOT, encoding: "utf8" },
    )
    expect(r.error).toBeUndefined()
    expect(r.stderr.trim()).toBe("")
    expect(r.stdout.trim()).toBe("")
    expect(r.status).toBe(1)
  })

  itDesktop("legacy identifiers stay in the migration list so user data is carried over", () => {
    const rust = read("src-tauri/src/main.rs")
    expect(rust).toContain('"com.todotask.app"')
    expect(rust).toContain('"com.taskflow.todo"')
  })
})
