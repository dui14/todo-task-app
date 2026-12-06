import { describe, expect, it } from "vitest"
import { itDesktop, read } from "./helpers"

describe("dev server stays responsive for tauri dev (white-screen regression)", () => {
  it("Tailwind only scans src/, not src-tauri/target or other large folders", () => {
    const firstLine = read("src/index.css").split("\n")[0].trim()
    expect(firstLine).toMatch(/^@import ['"]tailwindcss['"] source\(['"]\.['"]\);$/)
  })

  it("Vite file watcher ignores src-tauri (Rust build output)", () => {
    expect(read("vite.config.ts")).toMatch(/ignored:\s*\[[^\]]*'\*\*\/src-tauri\/\*\*'/)
  })

  itDesktop("Tauri devUrl matches the fixed Vite port", () => {
    const tauri = JSON.parse(read("src-tauri/tauri.conf.json"))
    expect(tauri.build.devUrl).toBe("http://localhost:8443")
    expect(read("vite.config.ts")).toContain("strictPort: true")
  })

  it('pre-bundles lazily imported exceljs so the first export does not hit a 504 re-optimize', () => {
    expect(read('vite.config.ts')).toMatch(/optimizeDeps:\s*\{\s*include:\s*\[[^\]]*'exceljs'/)
  })
})
