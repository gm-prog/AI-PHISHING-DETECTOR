# PR #12 — Arena Implementation & Verification Report

**Artifact-only evidence publication.** This document records what an Arena coding
agent implemented and verified for **PR #12**. It is published on a dedicated
artifact branch so an independent reviewer can inspect the work through GitHub.

> **Scope note:** the changes described here are **uncommitted** in the Arena
> workspace and have **not** been pushed to the PR #12 branch. This artifact
> branch contains evidence only — no application source code. See
> [§11](#11-what-was-and-was-not-done).

---

## 1. Repository and PR identity

| Field | Value | Status |
| --- | --- | --- |
| Repository | `gm-prog/AI-PHISHING-DETECTOR` | **Verified** (`gh repo view`) |
| Repository URL | https://github.com/gm-prog/AI-PHISHING-DETECTOR | **Verified** |
| Visibility | **Public** (`isPrivate: false`) — drove strict secret scanning | **Verified** |
| Default branch | `main` | **Verified** |
| PR number | **#12** — `fix(frontend): fail the build on a placeholder API origin` | **Verified** |
| PR URL | https://github.com/gm-prog/AI-PHISHING-DETECTOR/pull/12 | **Verified** |
| PR state | `OPEN`, unmerged | **Verified** |
| PR head branch | `arena/9ebe1ac9-ai-phishing-detector` | **Verified** |
| Merge base | `68804b02499678e1f924008a30420250a5dcfdd9` (`main`) | **Verified** |

---

## 2. Commits and SHAs

| Role | SHA | Status |
| --- | --- | --- |
| **Starting commit** (PR #12 head when this task began) | `12d0e420d584b9d8b1786fa38afd875f38f57944` | **Verified** — equals `origin/arena/9ebe1ac9-ai-phishing-detector` |
| **Implementation HEAD** (workspace `HEAD` at report time) | `12d0e420d584b9d8b1786fa38afd875f38f57944` | **Verified** |
| Working-tree changes | **uncommitted** (6 modified files) | **Verified** |
| `origin/main` | `68804b02499678e1f924008a30420250a5dcfdd9` | **Verified** |
| Artifact branch base | `68804b02499678e1f924008a30420250a5dcfdd9` | **Verified** |

**Important:** the implementation HEAD SHA and the starting SHA are identical
because **Arena did not commit**. The remediation exists purely as working-tree
modifications, captured verbatim in `IMPLEMENTATION.patch`. There is no commit
SHA that contains this work.

### 2.1 Workspace reconciliation performed at session start

The Arena sandbox worktree did **not** initially match the published branch head:

- Local `HEAD` was `68804b0` (PR #10 merge) with an **earlier, superseded** copy
  of the work uncommitted.
- The remote branch had advanced **9 commits** to `12d0e42`.

Resolution (recorded for transparency):

1. Backed up the local uncommitted work to `/tmp` (outside the repo).
2. `git reset --hard 12d0e42` — aligned the worktree to the published head.
3. Verified clean: `git status --porcelain` empty, `HEAD == origin`.

**No commit or push occurred during reconciliation**, and the branch pointer on
the remote was not altered. The 9 intervening commits were preserved untouched.

---

## 3. Current working-tree status

Captured immediately before artifact generation:

```
$ git rev-parse HEAD
12d0e420d584b9d8b1786fa38afd875f38f57944

$ git status --porcelain
 M README.md
 M docs/deployment.md
 M frontend/.env.example
 M frontend/scripts/validate-api-base-url.d.mts
 M frontend/scripts/validate-api-base-url.mjs
 M frontend/scripts/validate-api-base-url.test.mjs
?? pr12-review.patch
```

| Category | Files |
| --- | --- |
| Staged | **none** |
| Unstaged (tracked) | the 6 `M` files above |
| Untracked | `pr12-review.patch` — **scratch copy of the diff**, deliberately excluded from the artifact patch (it would be self-referential) |
| Committed since starting SHA | **none** |

---

## 4. Exact files changed

`git diff --stat 12d0e42`:

```
 README.md                                       |   6 +-
 docs/deployment.md                              |  76 ++++-
 frontend/.env.example                           |   3 +-
 frontend/scripts/validate-api-base-url.d.mts    |  13 +
 frontend/scripts/validate-api-base-url.mjs      | 360 ++++++++++++++++++++----
 frontend/scripts/validate-api-base-url.test.mjs | 261 ++++++++++++++++-
 6 files changed, 659 insertions(+), 60 deletions(-)
```

| File | Status | Role |
| --- | --- | --- |
| `frontend/scripts/validate-api-base-url.mjs` | Modified | Validator: IP classification, deployment detection, redacted errors |
| `frontend/scripts/validate-api-base-url.test.mjs` | Modified | Regression suite: 17 → 40 tests |
| `frontend/scripts/validate-api-base-url.d.mts` | Modified | Types for new exports |
| `docs/deployment.md` | Modified | §10.2 rewritten; new §10.4 "Building inside CI" |
| `README.md` | Modified | Wording aligned to the new contract |
| `frontend/.env.example` | Modified | Wording aligned to the new contract |

**No files were added, deleted, or renamed.** No application code (`src/**`), no
`vite.config.ts`, no CI workflow, no dependency, and no lockfile change.

---

## 5. Original defect and how it was addressed

### 5.1 The defect (established on `main` = `68804b0`)

`frontend/.env.production` shipped a hard-coded placeholder:

```
VITE_API_BASE_URL=https://your-render-backend-url.onrender.com
```

Vite substitutes `import.meta.env.VITE_API_BASE_URL` with a **string literal** at
build time, so the placeholder was compiled into every production bundle while
`npm run build` still exited **0**. Because the value was non-empty, the
`|| "http://127.0.0.1:8000"` fallback at six call sites was dead code, so all API
traffic targeted a host that does not exist.

**Verified at the time:** 6 occurrences of the placeholder in
`dist/assets/*.js`, 0 occurrences of `127.0.0.1:8000`.

That initial fix (`461a919`) plus follow-ups landed on the PR branch. **This**
task completes the remaining hardening of the guard itself.

### 5.2 Defects addressed in this remediation

| # | Requirement | Defect in `12d0e42` | Fix |
| --- | --- | --- | --- |
| 1 | Fail closed without Vercel env vars | `isDeploymentBuild()` only honoured `VERCEL=1` / `SENTINEL_REQUIRE_API_BASE_URL=1`. A GitHub Actions or Netlify build with no origin only **warned** and shipped. | Explicit `SENTINEL_DEPLOYMENT_BUILD` override (authoritative; `0` disables) → legacy switch → 12 host/CI signals. |
| 2 | Reject empty `?` / `#` | `new URL("https://h?")` yields `search=""` and `hash=""`; such values were **accepted**. | Literal-text `/[?#]/` scan before parsing. |
| 3 | Reject private/loopback/link-local/unspecified/internal | Only `127/8`, `localhost`, `::1` were detected. `10.0.0.5`, `192.168.1.10`, `169.254.169.254`, `::`, `fd00::`, `fe80::` all returned `ok`. | Full IPv4 + IPv6 scope classifier. |
| 4 | Handle IPv4 and IPv6 representations | Hand-written `127.x.x.x` regex; **no IPv6 parsing at all** (IPv6 compared as raw strings). | Byte-level `parseIPv4` / `parseIPv6`; handles `::` compression, embedded dotted-quad, IPv4-mapped, IPv4-compatible, NAT64, 6to4. |
| 5 | Never expose URL or credentials in errors | The **`malformed` message interpolated the entire raw value**, so `https://user:Sup3rS3cret@host` leaked the credential into build logs and CI output. | Messages never echo the value; the credential check runs before any host-bearing message. |
| 6 | Preserve local development | — | Local builds still exit 0 with a loud "NOT deployable" warning; `SENTINEL_DEPLOYMENT_BUILD=0` opts a CI compile-check out. |

Additionally found during self-review: `[::2]` and `[::ffff:0:0]` fell through to
`public`. The reserved `::/8` remainder now reports `unspecified`.

---

## 6. Important security design decisions

1. **No DNS resolution during the build.** A build-time lookup is
   non-deterministic, network-dependent, and would make a third-party resolver a
   build dependency. Only the literal host text is validated. Documented in the
   module header.
2. **Failure direction is deliberate.** Being too strict reddens a build; being
   too lax ships a bundle aimed at a laptop. Everything CI-like is therefore
   treated as a deployment build.
3. **Messages are safe to paste into an issue.** They name only the offending
   *component* — a placeholder marker, a scheme, a hostname — never the supplied
   value. This matters because the value can accidentally contain credentials.
4. **IPv4-embedding IPv6 forms are unwrapped, not trusted**, so a tunnel cannot
   smuggle `127.0.0.1` past the check disguised as a global IPv6 address.
5. **No guessed production origin.** The guard refuses to invent a backend URL;
   it fails the build and tells the operator what to supply.
6. **Local development is preserved**, so the guard does not become a reason to
   weaken or disable validation.

---

## 7. Tests actually executed

Environment: Node **v22.22.3**, npm **10.9.8**, dependencies installed with
`npm ci` from the committed lockfile (lockfile **unchanged**).

### 7.1 Commands and exit codes

| # | Command | Exit | Result |
| --- | --- | --- | --- |
| 1 | `npm test` | **0** | 40 tests, **40 pass**, **0 fail** |
| 2 | `npx tsc -b` | **0** | Type check clean |
| 3 | `npx eslint vite.config.ts` | **0** | Clean |
| 4 | `npx eslint .` | **1** | 9 errors, 3 warnings — **all pre-existing** (see 7.3) |
| 5 | `npm audit --audit-level=high` | **1** | 12 vulnerabilities: 9 moderate, 2 high, 1 critical (see 7.4) |

### 7.2 Vite production build matrix (real `npm run build`)

| Scenario | Environment | Exit | Expected | Match |
| --- | --- | --- | --- | --- |
| Valid deployment origin | `VERCEL=1` + real origin | **0** | 0 | ✅ |
| Missing origin — deployment | `VERCEL=1` | **1** | 1 | ✅ |
| Missing origin — CI without Vercel | `CI=true GITHUB_ACTIONS=true` | **1** | 1 | ✅ |
| Placeholder | `VERCEL=1` + placeholder | **1** | 1 | ✅ |
| Loopback — deployment | `VERCEL=1` + `127.0.0.1` | **1** | 1 | ✅ |
| Private IPv4 — deployment | `VERCEL=1` + `192.168.1.10` | **1** | 1 | ✅ |
| Private IPv6 — deployment | `VERCEL=1` + `[fd00::1]` | **1** | 1 | ✅ |
| Malformed | `VERCEL=1` + `not-a-url` | **1** | 1 | ✅ |
| Empty query `?` | `VERCEL=1` + `…com?` | **1** | 1 | ✅ |
| Empty fragment `#` | `VERCEL=1` + `…com#` | **1** | 1 | ✅ |
| Missing origin — local | (no deployment signal) | **0** + warning | 0 | ✅ |
| Loopback — local | `VITE_API_BASE_URL=http://127.0.0.1:8000` | **0** + warning | 0 | ✅ |
| CI with explicit local override | `CI=true SENTINEL_DEPLOYMENT_BUILD=0` | **0** | 0 | ✅ |

### 7.3 Pre-existing ESLint failures (not introduced here)

`npx eslint .` fails with 9 errors / 3 warnings, **identical to the `main`
baseline**, and **none originate from any file in this change**:

| File | Findings |
| --- | --- |
| `src/components/Header.tsx` | 1 error (`set-state-in-effect`), 1 warning (`exhaustive-deps`) |
| `src/components/RiskGauge.tsx` | 1 error (`set-state-in-effect`) |
| `src/components/AuthModal.tsx` | 1 warning (`exhaustive-deps`) |
| `src/context/AuthContext.tsx` | 2 errors (`no-explicit-any`), 1 error (`only-export-components`) |
| `src/context/PhishingContext.tsx` | 1 error (`only-export-components`) |
| `src/hooks/usePhishingScanner.ts` | 1 error (`no-explicit-any`), 1 warning (`exhaustive-deps`) |
| `src/types.ts` | 2 errors (`no-explicit-any`) |

These are the intended subject of **PR #11** (`ci(frontend): enforce ESLint in
quality gate`), which is open and unmerged. They are reported here, not hidden.

### 7.4 Pre-existing dependency vulnerabilities

`npm audit --audit-level=high` now exits **1** against the committed lockfile:

| Package | Installed (lockfile) | Severity | Advisory |
| --- | --- | --- | --- |
| `cross-spawn` | 7.0.6 | **critical** | GHSA-ghv9-86vm-4v8m (Windows command injection) |
| `vite` | 8.2.2 | **high** | 6 advisories incl. GHSA-9jrq-w75r-8gcw |
| `zod` | 4.4.3 | **high** | GHSA-mrhx-c7xc-m3w5 |

**This change touches no dependency and no lockfile** — `git diff --quiet
frontend/package-lock.json` confirms it. `npm audit fix` was deliberately **not**
run, because it rewrites the lockfile and upgrades dependencies, which is outside
this task's scope and needs its own change control.

### 7.5 Test failures encountered during development (fixed)

Recorded for honesty; both are resolved and the final suite is 40/40:

1. A test of mine asserted a single error code across mixed IPv6 scopes; `::1`
   correctly reports `loopback` while `fd00::1` reports `private-host`. The
   **test** was wrong and was corrected.
2. An ordering bug: `*.localhost` was classified as a placeholder before reaching
   the loopback check. The **implementation** was wrong and was corrected.

---

## 8. CI results

### 8.1 Independently verified (remote, exact SHA)

PR #12 checks for head **`12d0e420d584b9d8b1786fa38afd875f38f57944`** — run
[39418617137](https://github.com/gm-prog/AI-PHISHING-DETECTOR/actions/runs/39418617137):

| Job | Result |
| --- | --- |
| Backend PostgreSQL integration (real postgres:16-alpine) | **pass** |
| Backend tests and SAST | **pass** |
| Frontend build and dependency audit | **pass** |
| Repository secret scan | **pass** |

All four passed on the exact starting SHA. **Verified** via `gh pr checks 12`.

### 8.2 Not verified — no CI exists for this remediation

**No CI run covers the changes in `IMPLEMENTATION.patch`.** They are uncommitted
and unpushed, so no remote check has ever executed against them. Every result in
§7 is a **local** result. This is the single most important limitation of this
artifact.

Additionally, **predicted CI impact if this patch is published** (reasoning, not
observation): the `frontend` job runs `npm run build` inside GitHub Actions,
where `CI=true` now makes the build a deployment build; with no
`VITE_API_BASE_URL` set, the guard will **fail the build**. The `npm audit
--audit-level=high` step also currently fails on `main` independently of this
work. Both need a decision before the patch is pushed to the PR branch.

---

## 9. Tests not run, and why

| Not run | Reason |
| --- | --- |
| Remote CI for the patched tree | Changes are uncommitted/unpushed by design |
| `gitleaks` (local) | Release asset host is outside the Arena sandbox egress allowlist; the download failed. CI runs Gitleaks and passed at `12d0e42` (does not cover this patch) |
| Backend `pytest` | Backend was not modified in this task |
| PostgreSQL integration (local) | No local PostgreSQL; CI covers it |
| Browser-based CORS/cookie E2E | No deployed environment was available; performing this was out of scope |
| `npm audit fix` verification | Deliberately not executed (would mutate dependencies) |

---

## 10. Known limitations and unresolved risks

| Risk | Severity | Notes |
| --- | --- | --- |
| **No CI coverage of this patch** | **High** | All results are local; see §8.2 |
| **Predicted CI breakage if pushed** | **High** | `npm run build` in CI now fails without `VITE_API_BASE_URL`; workflow unchanged (out of scope) |
| **`npm audit` gate failing** | **High** | Pre-existing, unrelated to this patch; needs a dependency decision |
| Hostname that *resolves* to a private IP is not detected | Low | Accepted consequence of the "no DNS" constraint |
| Cross-site third-party cookies (`*.vercel.app` → `*.onrender.com`) may be blocked by browsers | Medium | Infrastructure decision; documented in `docs/deployment.md` §10.5 |
| Operator must still set `VITE_API_BASE_URL` in the hosting provider | High | Provider-side; not verifiable from Arena (Vercel not connected) |
| Residual `main` ESLint errors | Medium | Will fail the gate once PR #11 merges; fixed by PR #11, not here |

---

## 11. Implementation decisions requiring independent review

1. **Treating *any* CI signal as a deployment build** (§6.2). This is the crux of
   requirement 1 and is a deliberate fail-closed trade-off. It changes CI
   behaviour: a compile-only CI job must now either set `VITE_API_BASE_URL` or
   pass `SENTINEL_DEPLOYMENT_BUILD=0`. A reviewer should agree this is the right
   default rather than, say, warning-only.
2. **The `::/8` remainder classified as `unspecified`** rather than `internal`.
   Both are non-public, so the security outcome is identical; only the diagnostic
   label is a judgement call.
3. **Scope of "private".** `100.64/10` (CGNAT), `198.18/15`, `224/4` multicast and
   `240/4` are classified non-public. Some are not strictly "private", but none is
   a valid public API origin.
4. **Rejecting a trailing slash** (carried over from `12d0e42`, not changed here).
   Defensible, but it rejects `https://host/` which many operators would type.
5. **Not editing `.github/workflows/security.yml`** to pass
   `SENTINEL_DEPLOYMENT_BUILD=0`, because CI changes were outside the stated
   scope — leaving a known, predicted CI failure (§8.2).

---

## 12. Confirmation of non-actions

| Action | Performed? |
| --- | --- |
| Merged any pull request | **No** |
| Deployed anything | **No** |
| Pushed to `main` | **No** |
| Pushed to the PR #12 branch | **No** |
| Force-pushed | **No** |
| Created an application-code PR | **No** |
| Changed provider settings / secrets / DNS | **No** |
| Changed repository visibility or permissions | **No** |
| Modified the implementation workspace | **No** — preserved with all 6 modifications intact |
| Committed the implementation changes | **No** |
| Created a pull request for these artifacts | **No** |

---

## 13. Sensitive-material review (this artifact set)

The repository is **public**, so the artifact content was scanned before upload:

| Check | Result |
| --- | --- |
| API keys (`AIza…`, `sk-…`, `AKIA…`) | **0 matches** |
| GitHub tokens (`ghp_`, `github_pat_`) | **0 matches** |
| Slack tokens (`xox[baprs]-`) | **0 matches** |
| JWTs (`eyJ…`) | **0 matches** |
| Private keys (`BEGIN … PRIVATE KEY`) | **0 matches** |
| Connection strings with credentials | **0 matches** |
| `.env` contents / secret assignments | **0 matches** |
| Cookies / session identifiers | **None present** |
| Customer or user data | **None present** |
| Raw phishing submissions | **None present** |
| Real production hostnames | **None** — only placeholders and reserved/example domains |

**One category requires explicit disclosure:** `IMPLEMENTATION.patch` contains
**deliberately fake credential strings used as negative-test fixtures**:

- `Sup3rS3cretPassw0rd`, `hunter2`, `s3cr3t-token-value`

These are synthetic literals asserted *not* to appear in error messages. They are
not credentials to anything, they match no real provider format, and their
inclusion is intentional. **No redaction was applied, and nothing was omitted.**

---

## 14. Artifact inventory and provenance

| Artifact | Description |
| --- | --- |
| `REVIEW_REPORT.md` | This report |
| `IMPLEMENTATION.patch` | Full unified diff vs `12d0e42`, 41,215 bytes, 6 files |
| `MANIFEST.md` | Artifact manifest, SHAs, sizes, provenance |

Patch integrity: SHA-256
`6366dbe17f961811cf74844740725fc62760dc5c1e9a442c78c3380692d65416`.

The patch was validated by applying it in both directions against a clean copy of
the starting commit — see `MANIFEST.md` §4.
