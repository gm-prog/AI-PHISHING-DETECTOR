# SENTINEL AI — PR #12 V3.1 Local PC Validation

Independent reproduction instructions for the cumulative V3 + V3.1 remediation patch.

> **Safety first.** Nothing here requires `git reset --hard`, `git clean`, `git stash drop`,
> or any command that discards uncommitted work. Nothing here writes to your existing
> checkout — all work happens in a **separate Git worktree**. If your working tree is dirty,
> that is fine; it is preserved by design.

Both **WSL/Linux Bash** and **Windows PowerShell** commands are given. Pick one path and stay
on it — do not mix shells for the same step (paths differ: `/tmp/...` vs `$env:TEMP\...`).

---

## 0. Reference values

| Item | Value |
| --- | --- |
| Repository | `gm-prog/AI-PHISHING-DETECTOR` |
| **Required source base** | `12d0e420d584b9d8b1786fa38afd875f38f57944` (`refs/pull/12/head`) |
| PR branch | `arena/9ebe1ac9-ai-phishing-detector` |
| **Artifact branch** | `audit-artifacts/arena-pr12-remediation-v3-1-20261213` |
| Artifact directory | `review-artifacts/arena/pr-12-v3-1/` |
| Patch file | `review-artifacts/arena/pr-12-v3-1/IMPLEMENTATION.patch` |
| **Patch SHA-256** | `bd3193d5cc40d5f6040fa1cfee66ae907c440fdd56c8e793e943b0ee3d9528c3` |
| Patch size | 109,435 bytes |
| Expected effect | 7 files changed, 2003 insertions(+), 187 deletions(-) |
| Expected test result | 74 tests, 74 pass, 0 fail |

Verified in Arena on the artifact commit recorded in `MANIFEST.md`. **Nothing here has been
executed on your machine.**

---

## 1. Inspect your checkout (read-only)

**Bash**

```bash
git rev-parse HEAD
git status --short --branch
git worktree list
```

**PowerShell**

```powershell
git rev-parse HEAD
git status --short --branch
git worktree list
```

Record the `git status` output now so you can prove at the end that it is unchanged.
**Do not clean or stash anything.**

---

## 2. Fetch and verify the PR head before touching anything

This step is mandatory: it proves the source base you are about to patch is the commit the
patch was generated against.

**Bash**

```bash
git fetch origin refs/pull/12/head:refs/remotes/origin/pr-12
git rev-parse refs/remotes/origin/pr-12
```

**PowerShell**

```powershell
git fetch origin refs/pull/12/head:refs/remotes/origin/pr-12
git rev-parse refs/remotes/origin/pr-12
```

**Expected output, both shells:**

```
12d0e420d584b9d8b1786fa38afd875f38f57944
```

> **STOP if it differs.** Do not substitute another commit and do not apply the patch to a
> different base. Record the SHA you got and report it — validating against a moved PR head
> would not reproduce this evidence.

Only now is the commit guaranteed to exist locally; the worktree in step 4 is created from
**that verified SHA**, not from a branch name that could move.

Also fetch the artifact branch and record its head:

**Bash / PowerShell**

```bash
git fetch origin audit-artifacts/arena-pr12-remediation-v3-1-20261213
git rev-parse FETCH_HEAD
```

Compare with the artifact commit SHA in `MANIFEST.md`; they must match.

---

## 3. Retrieve the patch byte-safely

Do **not** copy/paste from a rendered web page — browsers can re-wrap lines. Use one of:

**Bash — from Git (preferred, exact bytes)**

```bash
mkdir -p /tmp/pr12-v31
git show FETCH_HEAD:review-artifacts/arena/pr-12-v3-1/IMPLEMENTATION.patch > /tmp/pr12-v31/IMPLEMENTATION.patch
sha256sum /tmp/pr12-v31/IMPLEMENTATION.patch
```

**PowerShell — from Git**

```powershell
$dst = Join-Path $env:TEMP "pr12-v31"
New-Item -ItemType Directory -Force -Path $dst | Out-Null
git show FETCH_HEAD:review-artifacts/arena/pr-12-v3-1/IMPLEMENTATION.patch |
  Set-Content -Path (Join-Path $dst "IMPLEMENTATION.patch") -Encoding utf8NoBOM -NoNewline
Get-FileHash (Join-Path $dst "IMPLEMENTATION.patch") -Algorithm SHA256
```

> `-Encoding utf8NoBOM -NoNewline` matters: Windows PowerShell 5.1's default `Out-File`
> adds a BOM and CRLF translation, which changes the hash. If your `git show` output differs
> from the expected SHA-256, fall back to `git archive` (below) and extract the file
> unmodified.

**Bash — from a tar archive (create the directory first)**

```bash
mkdir -p /tmp/pr12-v31
git archive --format=tar FETCH_HEAD review-artifacts/arena/pr-12-v3-1 | tar -x -C /tmp/pr12-v31
```

**PowerShell — from a zip archive (create the directory first)**

```powershell
$dst = Join-Path $env:TEMP "pr12-v31"
New-Item -ItemType Directory -Force -Path $dst | Out-Null
git archive --format=zip --output (Join-Path $dst "pkg.zip") FETCH_HEAD review-artifacts/arena/pr-12-v3-1
Expand-Archive -Path (Join-Path $dst "pkg.zip") -DestinationPath $dst -Force
```

**Web UI fallback:** open the branch, navigate to the file, use **Raw → Save as**. Never use
"Save page as" on a rendered view.

### Verify the hash

**Bash**

```bash
sha256sum /tmp/pr12-v31/IMPLEMENTATION.patch      # Linux/WSL
shasum -a 256 /tmp/pr12-v31/IMPLEMENTATION.patch  # macOS
```

**PowerShell**

```powershell
Get-FileHash (Join-Path $env:TEMP "pr12-v31\IMPLEMENTATION.patch") -Algorithm SHA256
```

**Expected:** `bd3193d5cc40d5f6040fa1cfee66ae907c440fdd56c8e793e943b0ee3d9528c3`

If it differs, **stop**. Re-retrieve with a different method; never apply an unverified file.

### Verify shape

```bash
wc -c /tmp/pr12-v31/IMPLEMENTATION.patch            # expect 109435
grep -c '^diff --git' /tmp/pr12-v31/IMPLEMENTATION.patch   # expect 7
```

```powershell
(Get-Item (Join-Path $env:TEMP "pr12-v31\IMPLEMENTATION.patch")).Length   # 109435
(Select-String -Path (Join-Path $env:TEMP "pr12-v31\IMPLEMENTATION.patch") -Pattern '^diff --git').Count  # 7
```

The seven paths must be exactly:

```
.github/workflows/security.yml
README.md
docs/deployment.md
frontend/.env.example
frontend/scripts/validate-api-base-url.d.mts
frontend/scripts/validate-api-base-url.mjs
frontend/scripts/validate-api-base-url.test.mjs
```

Any other path ⇒ **stop and report**; the patch would be out of scope.

---

## 4. Create the isolated worktree at the verified commit

**Bash**

```bash
git worktree add /tmp/pr12-v31-wt 12d0e420d584b9d8b1786fa38afd875f38f57944
cd /tmp/pr12-v31-wt
git rev-parse HEAD      # must print 12d0e42...
git status --short      # must print nothing
git apply --check /tmp/pr12-v31/IMPLEMENTATION.patch
echo "check exit: $?"   # must be 0
```

**PowerShell**

```powershell
$wt = Join-Path $env:TEMP "pr12-v31-wt"
git worktree add $wt 12d0e420d584b9d8b1786fa38afd875f38f57944
Set-Location $wt
git rev-parse HEAD      # must print 12d0e42...
git status --short      # must print nothing
git apply --check (Join-Path $env:TEMP "pr12-v31\IMPLEMENTATION.patch")
"check exit: $LASTEXITCODE"   # must be 0
```

`git apply --check` writes nothing. A non-zero exit means the tree does not match the patch
base — **stop**, do not use `--3way` or `-C0` to force it.

---

## 5. Apply the patch

**Bash**

```bash
cd /tmp/pr12-v31-wt
git apply /tmp/pr12-v31/IMPLEMENTATION.patch
echo "apply exit: $?"
git status --short        # exactly the 7 files, all ' M'
git diff --stat           # 7 files changed, 2003 insertions(+), 187 deletions(-)
git apply --check --reverse /tmp/pr12-v31/IMPLEMENTATION.patch
echo "reverse check exit: $?"   # must be 0
```

**PowerShell**

```powershell
Set-Location (Join-Path $env:TEMP "pr12-v31-wt")
git apply (Join-Path $env:TEMP "pr12-v31\IMPLEMENTATION.patch")
"apply exit: $LASTEXITCODE"
git status --short
git diff --stat
git apply --check --reverse (Join-Path $env:TEMP "pr12-v31\IMPLEMENTATION.patch")
"reverse check exit: $LASTEXITCODE"
```

The changes stay uncommitted on purpose so you can inspect them.

> **Hash note.** The forward/reverse `--check` results tell you the patch *matches* this base.
> Do **not** expect a freshly generated `git diff` of your worktree to have the same SHA-256
> as the published patch: diff output depends on local `core.autocrlf`, `diff.noprefix`,
> `diff.context`, and on uncommitted extra files. Keep the two checks separate:
> **artifact integrity = SHA-256 of the downloaded file**; **patch correctness = `git apply`
> exit codes + `git diff --stat` counts**.

---

## 6. Install and run the checks

**Bash**

```bash
cd /tmp/pr12-v31-wt/frontend
npm ci
```

**PowerShell**

```powershell
Set-Location (Join-Path $env:TEMP "pr12-v31-wt\frontend")
npm ci
```

`npm ci` installs the committed lockfile exactly. Do **not** run `npm install`; if
`package-lock.json` changes, stop — the patch must not touch dependencies.

| # | Command | Expected exit | Expected output |
| --- | --- | --- | --- |
| 1 | `npm test` | 0 | `# tests 74` · `# pass 74` · `# fail 0` |
| 2 | `npx tsc -b` | 0 | no output |
| 3 | `npm run build` | 0 | one warning that `VITE_API_BASE_URL` is unset (local mode) |
| 4 | `npx eslint vite.config.ts scripts/` | 0 | no output |
| 5 | `npx eslint .` | **1** | 12 problems (9 errors, 3 warnings) — **pre-existing**, all in `src/` |
| 6 | `npm audit` | **1** | 12 vulnerabilities (9 moderate, 2 high, 1 critical) — **pre-existing** |

Checks 5 and 6 fail identically **before** the patch: neither `src/` nor the dependency tree
is touched. To confirm, create a second worktree at the base commit, run `npm ci` and
`npx eslint .` there, and compare.

### 6.1 Build-mode matrix

All rows below were run in Arena with real `npm run build`. Clean `dist` between rows
(`rm -rf dist` / `Remove-Item -Recurse -Force dist -ErrorAction SilentlyContinue`).

#### Bash

```bash
cd /tmp/pr12-v31-wt/frontend
b() { rm -rf dist; env "$@" npm run build >/dev/null 2>&1; echo "exit=$? :: $*"; }
b VERCEL=1 VITE_API_BASE_URL=https://sentinel-api.backend-infra.net   # 0
b VERCEL=1                                                            # 1
b VERCEL=1 VITE_API_BASE_URL=https://your-render-backend-url.onrender.com  # 1
b VERCEL=1 SENTINEL_COMPILE_ONLY=1                                    # 1  provider wins
b SENTINEL_REQUIRE_API_BASE_URL=1 SENTINEL_COMPILE_ONLY=1             # 1  force wins
b CI=true GITHUB_ACTIONS=true                                         # 0  local, not deployment
b CI=true SENTINEL_COMPILE_ONLY=1                                     # 0  compile-only
b NODE_ENV=development                                                # 0  local dev
b CI=true SENTINEL_COMPILE_ONLY=true                                  # 1  invalid value
b CI=true SENTINEL_COMPILE_ONLY=0                                     # 0  inactive
b SENTINEL_BUILD_MODE=local VITE_API_BASE_URL=https://10.0.0.5        # 0  no bypass, warns
b VERCEL=1 SENTINEL_BUILD_MODE=local                                  # 1  BUILD_MODE does nothing
b NETLIFY=1 SENTINEL_COMPILE_ONLY=1                                   # 1
b CF_PAGES=1 SENTINEL_COMPILE_ONLY=1                                  # 1
b RENDER=1 SENTINEL_COMPILE_ONLY=1                                    # 1
b VERCEL=1 SENTINEL_REQUIRE_API_BASE_URL=0                            # 1  conflict
b VERCEL=1 VITE_API_BASE_URL=https://192.0.2.1                        # 1  documentation
b VERCEL=1 VITE_API_BASE_URL=https://[4000::1]                        # 1  ip-reserved
b VERCEL=1 VITE_API_BASE_URL=https://[2606:4700:4700::1111]           # 0  valid GUA
b VERCEL=1 VITE_API_BASE_URL=https://192.88.99.2                      # 1  V3.1 child
b VERCEL=1 VITE_API_BASE_URL=https://192.88.99.1                      # 0  parent peer
b SENTINEL_REQUIRE_API_BASE_URL=0 SENTINEL_DEPLOYMENT_BUILD=1         # 1  symmetric conflict
b SENTINEL_REQUIRE_API_BASE_URL=1 SENTINEL_DEPLOYMENT_BUILD=0         # 1  symmetric conflict
```

#### PowerShell (executable env-var setup and restoration)

`$env:NAME=...` assignments are per-process and survive across commands in the same
PowerShell session, so each row must **restore** the variables afterwards. This harness does
that automatically and prints the exit code for each row:

```powershell
Set-Location (Join-Path $env:TEMP "pr12-v31-wt\frontend")

$managed = @(
  "VERCEL","NETLIFY","CF_PAGES","RENDER","CI","GITHUB_ACTIONS","NODE_ENV",
  "VITE_API_BASE_URL","SENTINEL_COMPILE_ONLY","SENTINEL_REQUIRE_API_BASE_URL",
  "SENTINEL_DEPLOYMENT_BUILD","SENTINEL_BUILD_MODE"
)

# Snapshot the current values so nothing is left changed afterwards.
$saved = @{}
foreach ($name in $managed) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, "Process") }

function Clear-Managed {
  foreach ($name in $managed) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
}

function Restore-Managed {
  Clear-Managed
  foreach ($name in $managed) {
    $value = $saved[$name]
    if ($null -ne $value) { Set-Item "Env:$name" $value }
  }
}

function Invoke-Row {
  param([string]$Label, [hashtable]$Vars, [int]$Expected)

  Clear-Managed
  foreach ($k in $Vars.Keys) { Set-Item "Env:$k" $Vars[$k] }
  Remove-Item -Recurse -Force dist -ErrorAction SilentlyContinue

  npm run build *> $null
  $actual = $LASTEXITCODE
  $verdict = if ($actual -eq $Expected) { "OK" } else { "MISMATCH" }

  "{0,-6} exit={1} expected={2}  {3}" -f $verdict, $actual, $Expected, $Label
  Restore-Managed      # every row leaves the environment as it was found
}

Invoke-Row "VERCEL + valid origin"        @{ VERCEL="1"; VITE_API_BASE_URL="https://sentinel-api.backend-infra.net" } 0
Invoke-Row "VERCEL + missing origin"      @{ VERCEL="1" } 1
Invoke-Row "VERCEL + placeholder"          @{ VERCEL="1"; VITE_API_BASE_URL="https://your-render-backend-url.onrender.com" } 1
Invoke-Row "VERCEL + compile-only"         @{ VERCEL="1"; SENTINEL_COMPILE_ONLY="1" } 1
Invoke-Row "force=1 + compile-only"        @{ SENTINEL_REQUIRE_API_BASE_URL="1"; SENTINEL_COMPILE_ONLY="1" } 1
Invoke-Row "generic CI only"               @{ CI="true"; GITHUB_ACTIONS="true" } 0
Invoke-Row "CI + compile-only=1"           @{ CI="true"; SENTINEL_COMPILE_ONLY="1" } 0
Invoke-Row "no signals (local dev)"        @{ NODE_ENV="development" } 0
Invoke-Row "COMPILE_ONLY=true (invalid)"   @{ CI="true"; SENTINEL_COMPILE_ONLY="true" } 1
Invoke-Row "COMPILE_ONLY=0"                @{ CI="true"; SENTINEL_COMPILE_ONLY="0" } 0
Invoke-Row "BUILD_MODE=local + private IP" @{ SENTINEL_BUILD_MODE="local"; VITE_API_BASE_URL="https://10.0.0.5" } 0
Invoke-Row "VERCEL + BUILD_MODE=local"     @{ VERCEL="1"; SENTINEL_BUILD_MODE="local" } 1
Invoke-Row "NETLIFY + compile-only"        @{ NETLIFY="1"; SENTINEL_COMPILE_ONLY="1" } 1
Invoke-Row "CF_PAGES + compile-only"       @{ CF_PAGES="1"; SENTINEL_COMPILE_ONLY="1" } 1
Invoke-Row "RENDER + compile-only"         @{ RENDER="1"; SENTINEL_COMPILE_ONLY="1" } 1
Invoke-Row "VERCEL + force=0 conflict"     @{ VERCEL="1"; SENTINEL_REQUIRE_API_BASE_URL="0" } 1
Invoke-Row "VERCEL + documentation IP"     @{ VERCEL="1"; VITE_API_BASE_URL="https://192.0.2.1" } 1
Invoke-Row "VERCEL + IPv6 [4000::1]"       @{ VERCEL="1"; VITE_API_BASE_URL="https://[4000::1]" } 1
Invoke-Row "VERCEL + valid public IPv6"    @{ VERCEL="1"; VITE_API_BASE_URL="https://[2606:4700:4700::1111]" } 0
Invoke-Row "VERCEL + 192.88.99.2 (child)"  @{ VERCEL="1"; VITE_API_BASE_URL="https://192.88.99.2" } 1
Invoke-Row "VERCEL + 192.88.99.1 (parent)" @{ VERCEL="1"; VITE_API_BASE_URL="https://192.88.99.1" } 0
Invoke-Row "primary 0 + legacy 1"          @{ SENTINEL_REQUIRE_API_BASE_URL="0"; SENTINEL_DEPLOYMENT_BUILD="1" } 1
Invoke-Row "primary 1 + legacy 0"          @{ SENTINEL_REQUIRE_API_BASE_URL="1"; SENTINEL_DEPLOYMENT_BUILD="0" } 1

# Leave the session exactly as found.
Restore-Managed
Remove-Item -Recurse -Force dist -ErrorAction SilentlyContinue
Write-Host "Environment restored."
```

Every row should print `OK`. A `MISMATCH` line names the failing scenario and the expected
exit code — report that line verbatim.

### 6.2 IPv6 and IPv4 spot checks

**Bash**

```bash
cd /tmp/pr12-v31-wt/frontend
node --input-type=module -e '
import { classifyHost } from "./scripts/validate-api-base-url.mjs";
for (const h of ["[4000::1]","[6000::1]","[3ffe::1]","[5f01::1]","192.88.99.2","192.88.99.1"]) {
  const r = classifyHost(h);
  console.log(h, "reachable=" + r.reachable, "code=" + r.code);
}'
```

**PowerShell**

```powershell
Set-Location (Join-Path $env:TEMP "pr12-v31-wt\frontend")
@'
import { classifyHost } from "./scripts/validate-api-base-url.mjs";
for (const h of ["[4000::1]","[6000::1]","[3ffe::1]","[5f01::1]","192.88.99.2","192.88.99.1"]) {
  const r = classifyHost(h);
  console.log(h, "reachable=" + r.reachable, "code=" + r.code);
}
'@ | node --input-type=module
```

**Expected**

```
[4000::1] reachable=false code=ip-reserved
[6000::1] reachable=false code=ip-reserved
[3ffe::1] reachable=false code=ip-unallocated
[5f01::1] reachable=false code=ip-reserved
192.88.99.2 reachable=false code=ip-special-purpose
192.88.99.1 reachable=true code=ok
```

Against the defective V2 classifier the first four print `reachable=true code=ok` and
`192.88.99.2` prints `reachable=true`.

---

## 7. Interpreting divergence

- Any IPv6 address in `4000::/3`, `6000::/3`, `8000::/3`, `a000::/3`, `e000::/4`, `3ffe::/16`
  or `5f01::/16` returning reachable ⇒ the IPv6 gate did not take.
- `192.88.99.2` returning reachable ⇒ the V3.1 child entry is missing.
- `192.88.99.1` or `192.88.99.3` being **rejected** ⇒ the parent was blanket-blocked, which
  is also wrong (the registry asserts nothing about the parent).
- `VERCEL=1` + `SENTINEL_COMPILE_ONLY=1` building successfully ⇒ provider precedence broken.
- `SENTINEL_REQUIRE_API_BASE_URL=0` + `SENTINEL_DEPLOYMENT_BUILD=1` (or the reverse) not
  failing ⇒ V3.1 symmetry not applied.
- `SENTINEL_BUILD_MODE=local` rescuing a `VERCEL=1` build ⇒ bypass reintroduced.

Do not edit the source, loosen a check, or change the tests to reach green. Report the
divergence with the exact command and output.

---

## 8. Preserve the worktree

Keep `/tmp/pr12-v31-wt` (or `%TEMP%\pr12-v31-wt`) and the patch directory intact until the
reviewer is finished. They live outside your repository, so they cannot affect your checkout.

To archive what you applied:

```bash
cd /tmp/pr12-v31-wt && git diff > /tmp/pr12-v31/applied.diff
```

```powershell
Set-Location (Join-Path $env:TEMP "pr12-v31-wt")
git diff | Set-Content (Join-Path $env:TEMP "pr12-v31\applied.diff") -Encoding utf8NoBOM
```

This is an inspection artifact. Its hash is **not** expected to equal the published patch
SHA-256 (see the note in step 5); compare `git diff --stat` counts instead.

---

## 9. Remove the worktree — only with explicit human authorization

**Do not run this section without a human explicitly approving it.**

```bash
git worktree remove /tmp/pr12-v31-wt
git worktree remove /tmp/pr12-v31-base    # only if you created a baseline worktree
git worktree prune
```

```powershell
git worktree remove (Join-Path $env:TEMP "pr12-v31-wt")
git worktree remove (Join-Path $env:TEMP "pr12-v31-base")
git worktree prune
```

`git worktree remove` refuses to delete a worktree containing uncommitted changes. That
refusal is the safety net — if it refuses and you still intend to proceed, archive the diff
first (step 8) and confirm with the reviewer. Do **not** escalate to `--force`.

Never use `git reset --hard` or `git clean -fdx` to clear a worktree, and never delete your
original checkout.

---

## 10. Checklist

- [ ] `refs/pull/12/head` fetched and equals `12d0e420d584b9d8b1786fa38afd875f38f57944`
- [ ] Artifact commit SHA matches `MANIFEST.md`
- [ ] Patch SHA-256 equals `bd3193d5cc40d5f6040fa1cfee66ae907c440fdd56c8e793e943b0ee3d9528c3`
- [ ] Patch is 109,435 bytes, 7 files, `^diff --git` count 7
- [ ] `git apply --check` exits 0 at the verified commit
- [ ] 7 files modified, +2003 / −187, nothing else
- [ ] `npm test` → 74/74, exit 0
- [ ] `npx tsc -b` → exit 0
- [ ] `npm run build` → exit 0
- [ ] `npx eslint vite.config.ts scripts/` → exit 0
- [ ] All 23 matrix rows match their expected exit codes
- [ ] `192.88.99.2` rejected, `192.88.99.1`/`.3` accepted
- [ ] `[4000::1]`, `[6000::1]`, `[3ffe::1]`, `[5f01::1]` all rejected
- [ ] `eslint .` and `npm audit` match the documented pre-existing baseline
- [ ] Original checkout's `git status` identical to step 1
