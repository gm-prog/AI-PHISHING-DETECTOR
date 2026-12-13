# SENTINEL AI — PR #12 V3.2 Local PC Validation

Independent reproduction instructions for the cumulative V3 + V3.1 + V3.2 remediation patch.

> **Safety first.** Nothing here requires `git reset --hard`, `git clean`, `git stash drop`,
> or any command that discards uncommitted work. Nothing here writes to your existing
> checkout — all work happens in a **separate Git worktree**. A dirty working tree is fine
> and is preserved by design.

Both **WSL/Linux Bash** and **Windows PowerShell** are covered. Pick one path and stay on it
for a given step — paths differ (`/tmp/...` vs `$env:TEMP\...`).

---

## 0. Reference values

| Item | Value |
| --- | --- |
| Repository | `gm-prog/AI-PHISHING-DETECTOR` |
| **Required source base** | `12d0e420d584b9d8b1786fa38afd875f38f57944` (`refs/pull/12/head`) |
| PR branch | `arena/9ebe1ac9-ai-phishing-detector` |
| **Artifact branch** | `audit-artifacts/arena-pr12-remediation-v3-2-20261213` |
| Artifact directory | `review-artifacts/arena/pr-12-v3-2/` |
| Patch file | `review-artifacts/arena/pr-12-v3-2/IMPLEMENTATION.patch` |
| **Patch SHA-256** | `a14c07768633e5d9fd10801f9d63a26b4c99169eb76d916cc2e6d2aa8ab6c15c` |
| Patch size | 121,548 bytes |
| Expected effect | 7 files changed, 2226 insertions(+), 187 deletions(-) |
| Expected test result | 82 tests, 82 pass, 0 fail |

Verified in Arena on the artifact commit recorded in `MANIFEST.md`. **Nothing here has been
executed on your machine.**

### Shell requirements

| Path | Requirement |
| --- | --- |
| Bash | Any Linux/WSL/macOS shell with `git`, `sha256sum` (or `shasum -a 256`), `node` ≥ 20, `npm` |
| PowerShell | **Windows PowerShell 5.1 or PowerShell 7+.** The retrieval method in §3 works on both because it does not use `utf8NoBOM` (5.1 lacks it) or string redirection (which can corrupt a unified diff). |

---

## 1. Inspect your checkout (read-only)

```bash
git rev-parse HEAD
git status --short --branch
git worktree list
```

The same three commands work verbatim in PowerShell. Record the `git status` output so you
can prove at the end that it is unchanged. **Do not clean or stash anything.**

---

## 2. Fetch and verify the PR head before touching anything

```bash
git fetch origin refs/pull/12/head:refs/remotes/origin/pr-12
git rev-parse refs/remotes/origin/pr-12
```

Identical in PowerShell.

**Expected output, both shells:**

```
12d0e420d584b9d8b1786fa38afd875f38f57944
```

> **STOP if it differs.** Do not substitute another commit and do not apply the patch to a
> different base. Record the SHA you got and report it — validating against a moved PR head
> would not reproduce this evidence.

Only now is the commit guaranteed to exist locally; §4 creates the worktree from **that
verified SHA**, not from a branch name that could move.

Then fetch the artifact branch and record its head:

```bash
git fetch origin audit-artifacts/arena-pr12-remediation-v3-2-20261213
git rev-parse FETCH_HEAD
```

Compare with the artifact commit SHA in `MANIFEST.md`; they must match.

---

## 3. Retrieve the patch byte-safely

Do **not** copy/paste from a rendered web page, and do **not** pipe `git show` through a
PowerShell cmdlet: `Set-Content`/`Out-File` re-encode text, and `-Encoding utf8NoBOM` does not
exist in Windows PowerShell 5.1. `-NoNewline` additionally joins every streamed line, which
destroys a unified diff. Use one of the byte-preserving methods below.

### 3.1 Bash — native redirect (exact bytes)

```bash
mkdir -p /tmp/pr12-v32
git show FETCH_HEAD:review-artifacts/arena/pr-12-v3-2/IMPLEMENTATION.patch > /tmp/pr12-v32/IMPLEMENTATION.patch
sha256sum /tmp/pr12-v32/IMPLEMENTATION.patch
```

### 3.2 PowerShell — byte-preserving retrieval

Two methods are given. Both work on Windows PowerShell 5.1 and PowerShell 7+.

**Neither method was executed on Windows as part of this evidence package** — Arena runs
Linux, and no Windows host was available. What *was* verified here: `git show <rev>:<path>`
emits the blob byte-for-byte identically to `git cat-file blob` (compared with `cmp` on this
repository), so the byte stream these methods copy is known-good; only the PowerShell plumbing
around it is untested. Let the SHA-256 check in §3.4 decide — that hash is the authoritative
test of byte preservation. If it matches, retrieval was byte-exact whatever produced it; if
it does not, re-retrieve with the other method.

**3.2.a — .NET stream copy (recommended).** `git` is started as a native process and its
standard-output *byte stream* is copied straight to a file. No text encoding, no line joining,
and no PowerShell native-argument re-quoting is involved:

```powershell
$dst = Join-Path $env:TEMP "pr12-v32"
New-Item -ItemType Directory -Force -Path $dst | Out-Null
$patchPath = Join-Path $dst "IMPLEMENTATION.patch"

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName               = "git"
$psi.Arguments              = "show FETCH_HEAD:review-artifacts/arena/pr-12-v3-2/IMPLEMENTATION.patch"
$psi.RedirectStandardOutput = $true
$psi.UseShellExecute        = $false
$psi.CreateNoWindow         = $true

$proc = [System.Diagnostics.Process]::Start($psi)
$out  = [System.IO.File]::Create($patchPath)
try {
    $proc.StandardOutput.BaseStream.CopyTo($out)
} finally {
    $out.Close()
}
$proc.WaitForExit()
if ($proc.ExitCode -ne 0) {
    throw "Patch retrieval failed with exit code $($proc.ExitCode). Do not continue."
}

Get-FileHash $patchPath -Algorithm SHA256
(Get-Item $patchPath).Length
```

**3.2.b — `cmd.exe` native redirection (the form requested in review).** Here `cmd.exe` opens
the file and writes raw stdout bytes:

```powershell
$dst = Join-Path $env:TEMP "pr12-v32"
New-Item -ItemType Directory -Force -Path $dst | Out-Null
$patchPath = Join-Path $dst "IMPLEMENTATION.patch"

$command = 'git show FETCH_HEAD:review-artifacts/arena/pr-12-v3-2/IMPLEMENTATION.patch > "' + $patchPath + '"'

Remove-Item $patchPath -ErrorAction SilentlyContinue
& cmd.exe /d /c $command
if ($LASTEXITCODE -ne 0) {
    throw "Patch retrieval failed with exit code $LASTEXITCODE. Do not continue."
}

Get-FileHash $patchPath -Algorithm SHA256
```

`& cmd.exe /d /c $command` passes the single quoted string through as one argument. If your
shell version mangles the quoting (symptom: a `git` usage error, or a hash mismatch), use
method 3.2.a instead — do not "fix" it by piping through `Set-Content`.

**Avoid entirely:** `git show ... | Set-Content`, `| Out-File`, and `| Add-Content`.
`-Encoding utf8NoBOM` does not exist in Windows PowerShell 5.1, and `-NoNewline` joins every
streamed line, which corrupts a unified diff. Both are silently wrong rather than obviously
broken, which is why the hash check is mandatory.

If `FETCH_HEAD` no longer points at the artifact branch in your session (for example because
you fetched something else afterwards), pin the commit explicitly instead of guessing:

```powershell
$artifactCommit = (git rev-parse FETCH_HEAD).Trim()
$psi.Arguments  = "show $artifactCommit`:review-artifacts/arena/pr-12-v3-2/IMPLEMENTATION.patch"
```

(The backtick escapes the colon inside the double-quoted PowerShell string.)

### 3.3 Fallback — archive extraction (both shells)

`git archive` keeps its directory prefix, so extracted files land under
`.../review-artifacts/arena/pr-12-v3-2/`, **not** directly in the destination. Create the
destination first, then account for the prefix.

**Bash**

```bash
mkdir -p /tmp/pr12-v32
git archive --format=tar FETCH_HEAD review-artifacts/arena/pr-12-v3-2 | tar -x -C /tmp/pr12-v32
cp /tmp/pr12-v32/review-artifacts/arena/pr-12-v3-2/IMPLEMENTATION.patch /tmp/pr12-v32/IMPLEMENTATION.patch
sha256sum /tmp/pr12-v32/IMPLEMENTATION.patch
```

**PowerShell**

```powershell
$dst = Join-Path $env:TEMP "pr12-v32"
New-Item -ItemType Directory -Force -Path $dst | Out-Null

$zip = Join-Path $dst "pkg.zip"
git archive --format=zip --output $zip FETCH_HEAD review-artifacts/arena/pr-12-v3-2
if ($LASTEXITCODE -ne 0) { throw "git archive failed." }

Expand-Archive -Path $zip -DestinationPath $dst -Force

# Note the retained prefix: the extracted file is NOT directly under $dst.
Copy-Item -Path (Join-Path $dst "review-artifacts\arena\pr-12-v3-2\IMPLEMENTATION.patch") `
          -Destination (Join-Path $dst "IMPLEMENTATION.patch") -Force

Get-FileHash (Join-Path $dst "IMPLEMENTATION.patch") -Algorithm SHA256
```

Every later command uses `$dst\IMPLEMENTATION.patch` — i.e. `%TEMP%\pr12-v32\IMPLEMENTATION.patch`
— which is what the copy above guarantees regardless of the archive prefix.

**Web UI fallback:** open the branch, navigate to the file, use **Raw → Save as**. Never use
"Save page as" on a rendered view.

### 3.4 Verify the hash

**Bash**

```bash
sha256sum /tmp/pr12-v32/IMPLEMENTATION.patch      # Linux/WSL
shasum -a 256 /tmp/pr12-v32/IMPLEMENTATION.patch  # macOS
```

**PowerShell**

```powershell
(Get-FileHash (Join-Path $env:TEMP "pr12-v32\IMPLEMENTATION.patch") -Algorithm SHA256).Hash.ToLower()
```

**Expected:** `a14c07768633e5d9fd10801f9d63a26b4c99169eb76d916cc2e6d2aa8ab6c15c`

If it differs, **stop**. Re-retrieve with a different method; never apply an unverified file.

### 3.5 Verify shape

```bash
wc -c /tmp/pr12-v32/IMPLEMENTATION.patch            # expect 121548
grep -c '^diff --git' /tmp/pr12-v32/IMPLEMENTATION.patch   # expect 7
```

```powershell
(Get-Item (Join-Path $env:TEMP "pr12-v32\IMPLEMENTATION.patch")).Length   # 121548
(Select-String -Path (Join-Path $env:TEMP "pr12-v32\IMPLEMENTATION.patch") -Pattern '^diff --git').Count  # 7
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
git worktree add /tmp/pr12-v32-wt 12d0e420d584b9d8b1786fa38afd875f38f57944
cd /tmp/pr12-v32-wt
git rev-parse HEAD      # must print 12d0e42...
git status --short      # must print nothing
git apply --check /tmp/pr12-v32/IMPLEMENTATION.patch
echo "check exit: $?"   # must be 0
```

**PowerShell**

```powershell
$wt = Join-Path $env:TEMP "pr12-v32-wt"
git worktree add $wt 12d0e420d584b9d8b1786fa38afd875f38f57944
Set-Location $wt
git rev-parse HEAD      # must print 12d0e42...
git status --short      # must print nothing
git apply --check (Join-Path $env:TEMP "pr12-v32\IMPLEMENTATION.patch")
"check exit: $LASTEXITCODE"   # must be 0
```

`git apply --check` writes nothing. A non-zero exit means the tree does not match the patch
base — **stop**, do not use `--3way` or `-C0` to force it.

---

## 5. Apply the patch

**Bash**

```bash
cd /tmp/pr12-v32-wt
git apply /tmp/pr12-v32/IMPLEMENTATION.patch
echo "apply exit: $?"
git status --short        # exactly the 7 files, all ' M'
git diff --stat           # 7 files changed, 2226 insertions(+), 187 deletions(-)
git apply --check --reverse /tmp/pr12-v32/IMPLEMENTATION.patch
echo "reverse check exit: $?"   # must be 0
```

**PowerShell**

```powershell
Set-Location (Join-Path $env:TEMP "pr12-v32-wt")
git apply (Join-Path $env:TEMP "pr12-v32\IMPLEMENTATION.patch")
"apply exit: $LASTEXITCODE"
git status --short
git diff --stat
git apply --check --reverse (Join-Path $env:TEMP "pr12-v32\IMPLEMENTATION.patch")
"reverse check exit: $LASTEXITCODE"
```

Changes stay uncommitted on purpose so you can inspect them.

> **Hash note.** Do **not** expect a freshly generated `git diff` of your worktree to have the
> same SHA-256 as the published patch. Diff output depends on local `core.autocrlf`,
> `diff.noprefix`, `diff.context`, and on any extra untracked files. Keep the checks separate:
> **artifact integrity = SHA-256 of the downloaded file**; **patch correctness = `git apply`
> exit codes + `git diff --stat` counts.**

---

## 6. Install and run the checks

```bash
cd /tmp/pr12-v32-wt/frontend
npm ci
```

```powershell
Set-Location (Join-Path $env:TEMP "pr12-v32-wt\frontend")
npm ci
```

`npm ci` installs the committed lockfile exactly. Do **not** run `npm install`; if
`package-lock.json` changes, stop — the patch must not touch dependencies.

| # | Command | Expected exit | Expected output |
| --- | --- | --- | --- |
| 1 | `npm test` | 0 | `# tests 82` · `# pass 82` · `# fail 0` |
| 2 | `npx tsc -b` | 0 | no output |
| 3 | `npm run build` | 0 | one warning that `VITE_API_BASE_URL` is unset (local mode) |
| 4 | `npx eslint vite.config.ts scripts/` | 0 | no output |
| 5 | `npx eslint .` | **1** | 12 problems (9 errors, 3 warnings) — **pre-existing**, all in `src/` |
| 6 | `npm audit` | **1** | 12 vulnerabilities (9 moderate, 2 high, 1 critical) — **pre-existing** |

Checks 5 and 6 fail identically **before** the patch: neither `src/` nor the dependency tree
is touched. To confirm, create a second worktree at the base commit, run `npm ci` and
`npx eslint .` there, and compare.

### 6.1 Build-mode matrix

All rows were run in Arena with real `npm run build`. Clean `dist` between rows.

#### Bash

```bash
cd /tmp/pr12-v32-wt/frontend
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
b VERCEL=1 VITE_API_BASE_URL=https://239.1.2.3                        # 1  ip-multicast
b VERCEL=1 VITE_API_BASE_URL=https://192.88.99.1                      # 1  ip-deprecated
b VERCEL=1 VITE_API_BASE_URL=https://192.88.99.2                      # 1  ip-special-purpose
b VERCEL=1 VITE_API_BASE_URL=https://192.88.100.0                     # 0  adjacent public
b SENTINEL_REQUIRE_API_BASE_URL=0 SENTINEL_DEPLOYMENT_BUILD=1         # 1  symmetric conflict
b SENTINEL_REQUIRE_API_BASE_URL=1 SENTINEL_DEPLOYMENT_BUILD=0         # 1  symmetric conflict
```

#### PowerShell (executable env-var setup and restoration)

`$env:NAME=...` persists for the rest of the session, so every row restores the variables
afterwards. The harness snapshots and restores all managed variables per row, and reports a
mismatch without aborting the remaining rows.

```powershell
Set-Location (Join-Path $env:TEMP "pr12-v32-wt\frontend")

$managed = @(
  "VERCEL","NETLIFY","CF_PAGES","RENDER","CI","GITHUB_ACTIONS","NODE_ENV",
  "VITE_API_BASE_URL","SENTINEL_COMPILE_ONLY","SENTINEL_REQUIRE_API_BASE_URL",
  "SENTINEL_DEPLOYMENT_BUILD","SENTINEL_BUILD_MODE"
)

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

$script:failures = 0

function Invoke-Row {
  param([string]$Label, [hashtable]$Vars, [int]$Expected)

  Clear-Managed
  foreach ($k in $Vars.Keys) { Set-Item "Env:$k" $Vars[$k] }
  Remove-Item -Recurse -Force dist -ErrorAction SilentlyContinue

  npm run build *> $null
  $actual = $LASTEXITCODE
  $verdict = if ($actual -eq $Expected) { "OK" } else { $script:failures++; "MISMATCH" }

  "{0,-8} exit={1} expected={2}  {3}" -f $verdict, $actual, $Expected, $Label
  Restore-Managed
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
Invoke-Row "VERCEL + IPv4 multicast"       @{ VERCEL="1"; VITE_API_BASE_URL="https://239.1.2.3" } 1
Invoke-Row "VERCEL + 6to4 parent"          @{ VERCEL="1"; VITE_API_BASE_URL="https://192.88.99.1" } 1
Invoke-Row "VERCEL + 6a44 child"           @{ VERCEL="1"; VITE_API_BASE_URL="https://192.88.99.2" } 1
Invoke-Row "VERCEL + adjacent public"      @{ VERCEL="1"; VITE_API_BASE_URL="https://192.88.100.0" } 0
Invoke-Row "primary 0 + legacy 1"          @{ SENTINEL_REQUIRE_API_BASE_URL="0"; SENTINEL_DEPLOYMENT_BUILD="1" } 1
Invoke-Row "primary 1 + legacy 0"          @{ SENTINEL_REQUIRE_API_BASE_URL="1"; SENTINEL_DEPLOYMENT_BUILD="0" } 1

Restore-Managed
Remove-Item -Recurse -Force dist -ErrorAction SilentlyContinue
"Environment restored. Mismatches: $script:failures"
```

Every row should print `OK` and the last line should report `Mismatches: 0`. A `MISMATCH`
line names the failing scenario — report it verbatim.

### 6.2 IPv4 and IPv6 spot checks

**Bash**

```bash
cd /tmp/pr12-v32-wt/frontend
node --input-type=module -e '
import { classifyHost } from "./scripts/validate-api-base-url.mjs";
for (const h of ["224.0.0.0","224.0.1.1","239.255.255.255","223.255.255.255",
                 "192.88.99.0","192.88.99.1","192.88.99.2","192.88.100.0",
                 "[4000::1]","[3ffe::1]"]) {
  const r = classifyHost(h);
  console.log(h.padEnd(18), "reachable=" + r.reachable, "code=" + r.code);
}'
```

**PowerShell**

```powershell
Set-Location (Join-Path $env:TEMP "pr12-v32-wt\frontend")
@'
import { classifyHost } from "./scripts/validate-api-base-url.mjs";
for (const h of ["224.0.0.0","224.0.1.1","239.255.255.255","223.255.255.255",
                 "192.88.99.0","192.88.99.1","192.88.99.2","192.88.100.0",
                 "[4000::1]","[3ffe::1]"]) {
  const r = classifyHost(h);
  console.log(h.padEnd(18), "reachable=" + r.reachable, "code=" + r.code);
}
'@ | node --input-type=module
```

**Expected**

```
224.0.0.0          reachable=false code=ip-multicast
224.0.1.1          reachable=false code=ip-multicast
239.255.255.255    reachable=false code=ip-multicast
223.255.255.255    reachable=true  code=ok
192.88.99.0        reachable=false code=ip-deprecated
192.88.99.1        reachable=false code=ip-deprecated
192.88.99.2        reachable=false code=ip-special-purpose
192.88.100.0       reachable=true  code=ok
[4000::1]          reachable=false code=ip-reserved
[3ffe::1]          reachable=false code=ip-unallocated
```

Against V3.1 the multicast addresses and `192.88.99.0/.1` printed `reachable=true code=ok`.

---

## 7. Interpreting divergence

- A `224.0.0.0/4` address returning reachable ⇒ the multicast rule is missing.
- `192.88.99.1` or `.3` returning reachable ⇒ the parent-prefix policy is missing.
- `192.88.99.2` losing `ip-special-purpose` ⇒ the more-specific `/32` precedence broke.
- `192.88.100.0` or `192.88.98.255` rejected ⇒ the policy over-reaches beyond the prefix.
- Any IPv6 address in `4000::/3`, `6000::/3`, `8000::/3`, `a000::/3`, `e000::/4`, `3ffe::/16`,
  `5f01::/16` returning reachable ⇒ the IPv6 gate regressed.
- `VERCEL=1` + `SENTINEL_COMPILE_ONLY=1` building successfully ⇒ provider precedence broken.
- `SENTINEL_BUILD_MODE=local` rescuing a `VERCEL=1` build ⇒ bypass reintroduced.

Do not edit the source, loosen a check, or change the tests to reach green. Report the
divergence with the exact command and output.

---

## 8. Preserve the worktree

Keep `/tmp/pr12-v32-wt` (or `%TEMP%\pr12-v32-wt`) and the patch directory intact until the
reviewer is finished. They live outside your repository, so they cannot affect your checkout.

```bash
cd /tmp/pr12-v32-wt && git diff --stat > /tmp/pr12-v32/applied-stat.txt
```

```powershell
Set-Location (Join-Path $env:TEMP "pr12-v32-wt")
git diff --stat | Out-File (Join-Path $env:TEMP "pr12-v32\applied-stat.txt")
```

This is an inspection artifact. Its hash is **not** expected to equal the published patch
SHA-256 (see §5); compare the `git diff --stat` counts against §0 instead.

---

## 9. Remove the worktree — only with explicit human authorization

**Do not run this section without a human explicitly approving it.**

```bash
git worktree remove /tmp/pr12-v32-wt
git worktree remove /tmp/pr12-v32-base    # only if you created a baseline worktree
git worktree prune
```

```powershell
git worktree remove (Join-Path $env:TEMP "pr12-v32-wt")
git worktree remove (Join-Path $env:TEMP "pr12-v32-base")
git worktree prune
```

`git worktree remove` refuses to delete a worktree containing uncommitted changes. That
refusal is the safety net — if it refuses and you still intend to proceed, archive the diff
first (§8) and confirm with the reviewer. Do **not** escalate to `--force`.

Never use `git reset --hard` or `git clean -fdx` to clear a worktree, and never delete your
original checkout.

---

## 10. Checklist

- [ ] `refs/pull/12/head` fetched and equals `12d0e420d584b9d8b1786fa38afd875f38f57944`
- [ ] Artifact commit SHA matches `MANIFEST.md`
- [ ] Patch SHA-256 equals `a14c07768633e5d9fd10801f9d63a26b4c99169eb76d916cc2e6d2aa8ab6c15c`
- [ ] Patch is 121,548 bytes, 7 files, `^diff --git` count 7
- [ ] `git apply --check` exits 0 at the verified commit
- [ ] 7 files modified, +2226 / −187, nothing else
- [ ] `npm test` → 82/82, exit 0
- [ ] `npx tsc -b` → exit 0
- [ ] `npm run build` → exit 0
- [ ] `npx eslint vite.config.ts scripts/` → exit 0
- [ ] All 25 matrix rows match their expected exit codes
- [ ] `224.0.0.0/4` rejected, `192.88.99.0/24` rejected, `192.88.100.0` accepted
- [ ] `192.88.99.2` still reports `ip-special-purpose`
- [ ] `[4000::1]`, `[6000::1]`, `[3ffe::1]`, `[5f01::1]` all rejected
- [ ] `eslint .` and `npm audit` match the documented pre-existing baseline
- [ ] Original checkout's `git status` identical to §1
