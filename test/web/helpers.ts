import { existsSync, readFileSync } from "node:fs"
import { it } from "vitest"
import { resolve } from "node:path"

export const ROOT = resolve(__dirname, "../..")
export const read = (p: string) => readFileSync(resolve(ROOT, p), "utf8")
export const readJson = <T = any>(p: string): T => JSON.parse(read(p))

/** The desktop sources (src-tauri/) stay on the developer machine; CI checks out only the web app. */
export const HAS_DESKTOP = existsSync(resolve(ROOT, "src-tauri", "tauri.conf.json"))
/** A test that reads src-tauri/: runs locally, skipped on CI. */
export const itDesktop = it.skipIf(!HAS_DESKTOP)
