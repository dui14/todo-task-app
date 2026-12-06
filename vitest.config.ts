import { existsSync } from "node:fs"
import { defineConfig } from "vitest/config"

// src-tauri/ is not on GitHub: CI has only the web app, so tests that need the Rust sources are left out there.
const hasDesktop = existsSync(new URL("./src-tauri/tauri.conf.json", import.meta.url))

export default defineConfig({
  test: {
    include: ["test/web/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", ...(hasDesktop ? [] : ["test/web/ipc-contract.test.ts"])],
    environment: "jsdom",
    restoreMocks: true,
    // First render in a file pays the module import cost; under a parallel full run that can pass 5 s.
    testTimeout: 15_000,
  },
})
