# SENTINEL AI — PR #12 V3 Local PC Validation

Independent reproduction instructions for the V3 remediation patch.

> **Safety first.** These instructions never require `git reset --hard`, `git clean`,
> `git stash drop`, or any command that discards uncommitted work. They never ask you to
> modify your existing checkout. All work happens in a **separate Git worktree**.
> If you have uncommitted local work, it is preserved by design — nothing below touches it.

---

## 0. Reference values

| Item | Value |
|---|---|
| Repository | `gm-prog/AI-PHISHING-DETECTOR` |
| Expected starting commit (patch base) | `12d0e420d584b9d8b1786fa38afd875f38f57944` |
| PR branch | `arena/9ebe1ac9-ai-phishing-detector` |
| Artifact branch | `audit-artifacts/arena/pr12-remediation-v3-20261213` |
| Patch file | `review-artifacts/arena/pr-12-v3/IMPLEMENTATION.patch` |
| Patch SHA-256 | `93947a1b39aa7280fd6985d80dd9307a8e1e18efc61d5f93a4545da9e19c0a5f` |
| Patch size | 100,304 bytes |
| Expected patch effect | 7 files changed, 1817 insertions(+), 187 deletions(-) |
| Expected test result | 66 tests, 66 pass, 0 fail |

All of the above are **Verified in Arena** on the artifact commit named in `MANIFEST.md`.
Nothing here has been executed on your machine.

---

## 1. Inspect your current checkout without changing it

Run these read-only commands in your existing clone:

```bash
git rev-parse HEAD
git status --short --branch
git worktree list
```

- **Expected HEAD:** `12d0e420d584b9d8b1786fa38afd875f38f57944` **or** any commit on
  `arena/9ebe1ac9-ai-phishing-detector`. If your HEAD is *newer*, that is fine — the patch
  is written against `12d0e42` and will be applied to that commit explicitly in step 3,
  so a newer HEAD does not need to be moved backward.
- **A dirty worktree is fine.** Do not clean it. The instructions below never write to
  your existing checkout.
- Record what `git status` shows before you start, so you can confirm in step 8 that it is
  unchanged.

Fetch the artifact branch (read-only, adds a remote-tracking ref — it does not touch your
working tree or your current branch):

```bash
git fetch origin audit-artifacts/arena-pr12-remediation-v3-20261213
git rev-parse FETCH_HEAD
```

Compare `FETCH_HEAD` with the artifact commit SHA recorded in `MANIFEST.md`. They must match.

---

## 2. Retrieve the patch

Pick **one** method.

**Method A — straight from the artifact commit (recommended):**

```bash
mkdir -p /tmp/pr12-v3
git show FETCH_HEAD:review-artifacts/arena/pr-12-v3/IMPLEMENTATION.patch > /tmp/pr12-v3/IMPLEMENTATION.patch
```

**Method B — from the GitHub web UI:** open the branch
`audit-artifacts/arena-pr12-remediation-v3-20261213`, navigate to
`review-artifacts/arena/pr-12-v3/IMPLEMENTATION.patch`, and use **Raw → Save as**.
Save as `IMPLEMENTATION.patch`. Do not let the browser re-wrap or re-encode the file.

**Method C — download the whole evidence package:**

```bash
git archive --format=tar FETCH_HEAD review-artifacts/arena/pr-12-v3 | tar -x -C /tmp/pr12-v3
```

---

## 3. Verify the patch before using it

### 3.1 SHA-256

```bash
sha256sum /tmp/pr12-v3/IMPLEMENTATION.patch      # Linux
shasum -a 256 /tmp/pr12-v3/IMPLEMENTATION.patch  # macOS
certutil -hashfile IMPLEMENTATION.patch SHA256   # Windows cmd
```

**Expected:** `93947a1b39aa7280fd6985d80dd9307a8e1e18efc61d5f93a4545da9e19c0a5f`

If it differs, **stop**. Do not apply a file whose hash does not match; re-download using a
different method and compare again.

### 3.2 Size and shape

```bash
wc -c /tmp/pr12-v3/IMPLEMENTATION.patch   # expected 100304
grep -c '^diff --git' /tmp/pr12-v3/IMPLEMENTATION.patch   # expected 7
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

If any other path appears, **stop and report** — the patch would be touching files outside
its declared scope.

### 3.3 Applicability (check only — writes nothing)

Create a **separate worktree** at the exact base commit. This does not alter your existing
checkout, your current branch, or any uncommitted work:

```bash
git worktree add /tmp/pr12-v3-wt 12d0e420d584b9d8b1786fa38afd875f38f57944
cd /tmp/pr12-v3-wt
git rev-parse HEAD          # must print 12d0e42...
git status --short          # must print nothing
git apply --check /tmp/pr12-v3/IMPLEMENTATION.patch
echo "check exit: $?"       # must be 0
```

`git apply --check` only *tests* applicability. A non-zero exit means the patch does not
match this tree — **stop and report**, do not force it with `--3way` or `-C0`.

---

## 4. Apply the patch

```bash
cd /tmp/pr12-v3-wt
git apply /tmp/pr12-v3/IMPLEMENTATION.patch
echo "apply exit: $?"      # must be 0
git status --short         # expect exactly the 7 files above, all ' M'
git diff --stat            # expect 7 files changed, 1817 insertions(+), 187 deletions(-)
```

The patch is a plain unified diff against `12d0e42`. It has **not** been committed — the
worktree holds uncommitted changes on purpose, so you can inspect them.

Optional cross-check: if you applied it correctly, applying the *reverse* patch must also
verify:

```bash
git apply --check --reverse /tmp/pr12-v3/IMPLEMENTATION.patch
echo "reverse check exit: $?"   # must be 0
```

---

## 5. Install and run the checks

```bash
cd /tmp/pr12-v3-wt/frontend
npm ci
```

`npm ci` installs exactly the committed lockfile. **Do not run `npm install`, and do not
commit any lockfile change.** If `package-lock.json` changes, something is wrong — stop.

Run each command from `/tmp/pr12-v3-wt/frontend`:

| # | Command | Expected exit | Expected output |
|---|---|---|---|
| 1 | `npm test` | 0 | `# tests 66` · `# pass 66` · `# fail 0` |
| 2 | `npx tsc -b` | 0 | no output |
| 3 | `npm run build` | 0 | one warning that `VITE_API_BASE_URL` is unset (local mode) — this is expected |
| 4 | `npx eslint vite.config.ts scripts/` | 0 | no output |
| 5 | `npx eslint .` | **1** | 12 problems (9 errors, 3 warnings) — **pre-existing**, all in `src/` |
| 6 | `npm audit` | **1** | 12 vulnerabilities (9 moderate, 2 high, 1 critical) — **pre-existing** |

Checks 5 and 6 are expected to fail. They fail identically **before** the patch is applied,
because neither `src/` nor the dependency tree is touched by this patch. Confirm that by
running them on the unpatched base if you want a side-by-side:

```bash
git -C /tmp/pr12-v3-wt worktree list      # confirm you are in the intended worktree
# in a second worktree at the base commit, before applying the patch:
git worktree add /tmp/pr12-v3-base 12d0e420d584b9d8b1786fa38afd875f38f57944
cd /tmp/pr12-v3-base/frontend && npm ci && npx eslint . ; echo $?   # same 9 errors / 3 warnings
```

### 5.1 Build-mode matrix (the security-relevant part)

From `/tmp/pr12-v3-wt/frontend`, clean `dist` between rows:

| # | Command | Expected exit |
|---|---|---|
| 1 | `VERCEL=1 VITE_API_BASE_URL=https://sentinel-api.backend-infra.net npm run build` | 0 |
| 2 | `VERCEL=1 npm run build` | 1 |
| 3 | `VERCEL=1 VITE_API_BASE_URL=https://your-render-backend-url.onrender.com npm run build` | 1 |
| 4 | `VERCEL=1 SENTINEL_COMPILE_ONLY=1 npm run build` | 1 (provider wins) |
| 5 | `SENTINEL_REQUIRE_API_BASE_URL=1 SENTINEL_COMPILE_ONLY=1 npm run build` | 1 (deployment wins) |
| 6 | `CI=true GITHUB_ACTIONS=true npm run build` | 0 (no deployment classification) |
| 7 | `CI=true SENTINEL_COMPILE_ONLY=1 npm run build` | 0 (compile-only) |
| 8 | `npm run build` | 0 (local dev) |
| 9 | `CI=true SENTINEL_COMPILE_ONLY=true npm run build` | 1 (invalid value) |
| 10 | `CI=true SENTINEL_COMPILE_ONLY=0 npm run build` | 0 (flag inactive) |
| 11 | `SENTINEL_BUILD_MODE=local VITE_API_BASE_URL=https://10.0.0.5 npm run build` | 0, warning — **no bypass** |
| 12 | `NETLIFY=1 SENTINEL_COMPILE_ONLY=1 npm run build` | 1 |
| 13 | `CF_PAGES=1 SENTINEL_COMPILE_ONLY=1 npm run build` | 1 |
| 14 | `RENDER=1 SENTINEL_COMPILE_ONLY=1 npm run build` | 1 |
| 15 | `VERCEL=1 SENTINEL_REQUIRE_API_BASE_URL=0 npm run build` | 1 (conflict) |
| 16 | `VERCEL=1 VITE_API_BASE_URL=https://192.0.2.1 npm run build` | 1 |
| 17 | `VERCEL=1 VITE_API_BASE_URL=https://[4000::1] npm run build` | 1 |
| 18 | `VERCEL=1 VITE_API_BASE_URL=https://[2606:4700:4700::1111] npm run build` | 0 |

(Windows PowerShell: prefix with `$env:VERCEL="1";` style assignments instead.)

### 5.2 IPv6 spot checks

```bash
node --input-type=module -e '
import { classifyHost } from "./scripts/validate-api-base-url.mjs";
for (const h of ["[4000::1]","[6000::1]","[3ffe::1]","[5f01::1]"]) {
  const r = classifyHost(h);
  console.log(h, "reachable=" + r.reachable, "code=" + r.code);
}'
```

**Expected:** every line shows `reachable=false` with code `ip-reserved` or `ip-unallocated`.
Against the V2 classifier all four printed `reachable=true code=ok`.

---

## 6. Interpreting results

- **66/66 tests, tsc 0, build 0, targeted ESLint 0, matrix as tabled** ⇒ the patch reproduces.
- **Any IPv6 address in `4000::/3`, `6000::/3`, `8000::/3`, `a000::/3`, `e000::/4`, `3ffe::/16`.
  or `5f01::/16` coming back reachable** ⇒ the IPv6 fix did not take; report with the exact
  address and code.
- **`SENTINEL_COMPILE_ONLY=1` rescuing a `VERCEL=1` build** ⇒ the precedence fix did not
  take; report the failing row number.
- **`SENTINEL_BUILD_MODE=local` producing a permissive deployment build** ⇒ the bypass is
  still present; report immediately.
- **ESLint/audit differ from the numbers above** ⇒ compare against your own unpatched base
  first. Only differences beyond the documented pre-existing set are new findings.

Do not adjust the source, loosen a check, or edit the tests to reach green. Report the
divergence instead.

---

## 7. Preserve the test worktree

Keep `/tmp/pr12-v3-wt` and `/tmp/pr12-v3` intact until the human reviewer has finished with
them. They are outside your repository, so they cannot affect your checkout. To archive the
evidence:

```bash
cd /tmp/pr12-v3-wt && git diff > /tmp/pr12-v3/applied.diff
sha256sum /tmp/pr12-v3/applied.diff
```

That hash should equal `93947a1b39aa7280fd6985d80dd9307a8e1e18efc61d5f93a4545da9e19c0a5f`
when produced from a clean base commit.

---

## 8. Remove the worktrees — only with explicit human authorization

**Do not run this section without a human explicitly approving it.** Both commands are
non-destructive to committed history, but they remove your reviewed working copy.

```bash
git worktree remove /tmp/pr12-v3-wt
git worktree remove /tmp/pr12-v3-base   # only if you created it in 5.0
git worktree prune
```

`git worktree remove` refuses to delete a worktree with uncommitted changes — that refusal
is the safety net. If it refuses and you still intend to proceed, do **not** reach for
`--force`; archive the diff first (step 7) and confirm with the reviewer.

Never use `git reset --hard` or `git clean -fdx` to clear a worktree. Never delete your
original checkout.

---

## 9. Checklist

- [ ] Artifact commit SHA matches `MANIFEST.md`
- [ ] Patch SHA-256 matches `93947a1b39aa7280fd6985d80dd9307a8e1e18efc61d5f93a4545da9e19c0a5f`
- [ ] `git apply --check` exits 0 at `12d0e42`
- [ ] 7 files modified, +1817 / −187, nothing else
- [ ] `npm test` → 66/66, exit 0
- [ ] `npx tsc -b` → exit 0
- [ ] `npm run build` → exit 0
- [ ] `npx eslint vite.config.ts scripts/` → exit 0
- [ ] 18-row build-mode matrix matches the table
- [ ] All four required IPv6 addresses rejected
- [ ] `eslint .` and `npm audit` diverge from the documented pre-existing baseline (if at all) only in ways you can explain
- [ ] Original checkout's `git status` unchanged from step 1
