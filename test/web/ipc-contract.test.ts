import { describe, expect, it } from "vitest"
import { read } from "./helpers"

const rust = read("src-tauri/src/main.rs")
const ops = read("src-tauri/src/ops.rs")
const repoTs = read("src/data/repository.ts")
const desktopTs = read("src/features/desktop/api.ts")

const registered = rust
  .match(/generate_handler!\[([\s\S]*?)\]/)![1]
  .split(",")
  .map(s => s.trim())
  .filter(Boolean)
  .sort()
const defined = [...rust.matchAll(/#\[tauri::command\]\s*fn\s+(\w+)/g)].map(m => m[1]).sort()
const CALL = /(?:invoke|call)(?:<[^>]+>)?\("(\w+)"/g
const dataCmds = [...new Set([...repoTs.matchAll(CALL)].map(m => m[1]))].sort()
const invoked = [...new Set([...dataCmds, ...[...desktopTs.matchAll(CALL)].map(m => m[1])])].sort()
const dispatched = [...ops.match(/pub fn dispatch[\s\S]*?\n\}/)![0].matchAll(/^\s*"(\w+)" =>/gm)].map(m => m[1]).sort()

describe("IPC contract between repository.ts and main.rs", () => {
  it("every #[tauri::command] is registered", () => {
    expect(registered).toEqual(defined)
  })

  it("frontend invokes exactly the registered commands", () => {
    expect(invoked).toEqual(registered)
  })

  it("Live web API dispatches every data command except desktop-only file saving", () => {
    expect(dispatched).toEqual(dataCmds.filter(c => c !== "save_to_downloads" && c !== "reveal_in_explorer"))
  })

  it("update_task allow-list covers every editable Task field", () => {
    const appTs = read("src/App.tsx")
    const fields = [...appTs.match(/export interface Task \{([\s\S]*?)\}/)![1].matchAll(/^\s*(\w+):/gm)]
      .map(m => m[1])
      .filter(f => f !== "id")
      .sort()
    const allowed = [...ops.matchAll(/\("(\w+)", "\w+"\)/g)].map(m => m[1]).sort()
    expect(allowed).toEqual(fields)
  })
})
