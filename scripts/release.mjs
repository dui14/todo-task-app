// Build the Windows installers into release/v<version>/ — nothing is tagged or uploaded.
// The desktop app is built on this machine: src-tauri/ is not on GitHub, so CI only checks the web app.
//
//   npm run release                         npm test + tsc, then the x64, x86 and arm64 installers
//   npm run release -- --skip-tests         skip npm test / tsc
//   npm run release -- --targets x64,x86    only some targets (x64, x86, arm64)
//
// One-time setup per extra target:
//   x86:   rustup target add i686-pc-windows-msvc
//   arm64: rustup target add aarch64-pc-windows-msvc
//          + Visual Studio Installer → "MSVC v143 - VS 2022 C++ ARM64/ARM64EC build tools"
//
// Output (version from package.json, which must match Cargo.toml and tauri.conf.json):
//   TDoTask_<v>_<arch>-setup.exe   one installer per target: the files to upload to the GitHub release
//   SHA256SUMS.txt                 their checksums
//   RELEASE_NOTES.md               draft notes to paste into the release (not uploaded)
import { execSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const args = process.argv.slice(2)
const skipTests = args.includes("--skip-tests")

const TARGETS = {
  // x64 is this machine's own target: build it without --target so it reuses target/release
  // (a --target build gets its own cache folder and recompiles every dependency).
  x64: { triple: null, label: "Windows 10/11 64-bit — most PCs" },
  x86: { triple: "i686-pc-windows-msvc", label: "Windows 32-bit — old PCs only" },
  arm64: { triple: "aarch64-pc-windows-msvc", label: "Windows on ARM — Snapdragon laptops" },
}

function run(cmd) {
  console.log(`\n> ${cmd}`)
  execSync(cmd, { cwd: ROOT, stdio: "inherit" })
}
function read(p) {
  return readFileSync(join(ROOT, p), "utf8")
}
function fail(msg) {
  console.error(`\nrelease: ${msg}`)
  process.exit(1)
}

const targetArg = args.includes("--targets") ? args[args.indexOf("--targets") + 1] : null
const wanted = targetArg ? targetArg.split(",").map((s) => s.trim()) : Object.keys(TARGETS)
for (const t of wanted) if (!TARGETS[t]) fail(`unknown target "${t}" (use ${Object.keys(TARGETS).join(", ")})`)

// 1. One version everywhere.
const version = JSON.parse(read("package.json")).version
const tauriVersion = JSON.parse(read("src-tauri/tauri.conf.json")).version
const cargoVersion = read("src-tauri/Cargo.toml").match(/^version\s*=\s*"([^"]+)"/m)?.[1]
if (version !== tauriVersion || version !== cargoVersion) {
  fail(`version mismatch: package.json ${version}, tauri.conf.json ${tauriVersion}, Cargo.toml ${cargoVersion}`)
}
console.log(`TDoTask v${version} — installers: ${wanted.join(", ")}`)

// 2. Gates.
if (!skipTests) {
  run("npm test")
  run("npx tsc --noEmit")
}

// 3. Output folder.
const out = join(ROOT, "release", `v${version}`)
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

// 4. Installers. `tauri build` runs `npm run build` first (beforeBuildCommand).
const built = []
const failed = []
for (const arch of wanted) {
  const { triple } = TARGETS[arch]
  try {
    run(triple ? `npx tauri build --target ${triple}` : "npx tauri build")
  } catch {
    failed.push(arch)
    console.error(`\nrelease: ${arch} build failed — see the error above (one-time setup is listed at the top of this script).`)
    continue
  }
  const name = `TDoTask_${version}_${arch}-setup.exe`
  const base = triple ? join(ROOT, "src-tauri", "target", triple, "release") : join(ROOT, "src-tauri", "target", "release")
  const setup = join(base, "bundle", "nsis", name)
  if (!existsSync(setup)) {
    failed.push(arch)
    console.error(`\nrelease: ${arch} built but ${setup} is missing`)
    continue
  }
  copyFileSync(setup, join(out, name))
  built.push({ arch, name })
}
if (!built.length) fail(`no installer was built (failed: ${failed.join(", ")})`)

// 5. Checksums + draft notes.
const sums = built.map(({ name }) => `${createHash("sha256").update(readFileSync(join(out, name))).digest("hex")}  ${name}`)
writeFileSync(join(out, "SHA256SUMS.txt"), sums.join("\n") + "\n")

writeFileSync(
  join(out, "RELEASE_NOTES.md"),
  `# TDoTask v${version}

Offline personal planner: daily, weekly, monthly views and analytics. Your data stays on your computer.

## Download

Not sure which one? Take **\`TDoTask_${version}_x64-setup.exe\`**.

| Installer | For |
|---|---|
${built.map(({ arch, name }) => `| \`${name}\` | ${TARGETS[arch].label} |`).join("\n")}

Windows may show "Windows protected your PC" because the installer is not code-signed yet: click **More info → Run anyway**.

## Changes

- _fill in_

## Checksums (SHA-256)

\`\`\`
${sums.join("\n")}
\`\`\`
`,
)

console.log(`\nUpload these from ${out}:`)
for (const { name } of built) console.log(`  ${name}`)
console.log(`  (+ SHA256SUMS.txt; paste RELEASE_NOTES.md into the release text)`)
if (failed.length) fail(`not built: ${failed.join(", ")} — the installers above are complete`)
console.log(`\nNext (manual): git tag v${version} && git push origin v${version}, then create the GitHub release and upload the files.`)
