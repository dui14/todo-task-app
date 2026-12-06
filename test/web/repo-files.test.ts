import { describe, expect, it } from "vitest"
import { existsSync } from "node:fs"
import { execSync } from "node:child_process"
import { resolve } from "node:path"
import { ROOT } from "./helpers"

// What `git add -A` would track: committed files plus untracked files that .gitignore lets through.
const tracked = execSync("git ls-files --cached --others --exclude-standard", { cwd: ROOT, encoding: "utf8" })
  .split("\n")
  .filter(Boolean)

describe("git tracks only the web app", () => {
  it("includes every file `npm ci && npm run build` needs", () => {
    for (const f of ["package.json", "package-lock.json", "index.html", "tsconfig.json", "vite.config.ts", "public/robots.txt", "src/main.tsx", "src/App.tsx", "src/index.css", "README.md", "LICENSE", ".gitignore",
      "vitest.config.ts", "test/web/helpers.ts", "test/web/repo-files.test.ts", "test/rust/main_tests.rs",
      ".github/workflows/ci.yml", ".github/assets/webapp.png", "scripts/release.mjs"]) {
      expect(tracked, f).toContain(f)
    }
  })

  it("leaves desktop, AI agent files, docs, releases and build output on this machine", () => {
    const blockedDirs = ["src-tauri/", "release/", "ai-context/", "spec/", "docs/", ".claude/", ".playwright-mcp/", "node_modules/", "dist/"]
    expect(tracked.filter(f => blockedDirs.some(b => f.startsWith(b)))).toEqual([])
    for (const f of ["AGENTS.md", "CLAUDE.md", "GUIDE.md", ".mcp.json", "pnpm-lock.yaml"]) {
      expect(tracked, f).not.toContain(f)
    }
  })

  it("has no deploy-host config left (vercel.json removed) and no serverless api/ dir", () => {
    expect(existsSync(resolve(ROOT, "vercel.json"))).toBe(false)
    expect(existsSync(resolve(ROOT, "api"))).toBe(false)
  })

  it("never tracks secrets or local databases", () => {
    expect(tracked.filter(f => /(^|\/)\.env|\.db$|\.sqlite$/.test(f))).toEqual([])
  })
})
