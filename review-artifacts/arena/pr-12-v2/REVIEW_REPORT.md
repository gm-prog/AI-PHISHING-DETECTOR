# PR #12 — Arena Remediation V2: Implementation & Verification Report

**Artifact-only evidence publication.** This document records what an Arena
coding agent changed and verified in **V2** of the PR #12 API-origin validation
remediation, addressing the four findings of the independent review of V1.

> **Status: UNPUBLISHED IMPLEMENTATION.** The changes described here are
> **uncommitted** in the Arena workspace and have **not** been pushed to PR #12.
> This artifact branch contains evidence only — no application source. No CI has
> run against these changes; every result below is **local**.

---

## 1. Repository, PR and workspace identity

| Field | Value | Status |
| --- | --- | --- |
| Repository | `gm-prog/AI-PHISHING-DETECTOR` | **Verified** (`gh repo view`) |
| Visibility | **Public** (`isPrivate: false`) — drove strict secret scanning | **Verified** |
| Default branch | `main` = `68804b02499678e1f924008a30420250a5dcfdd9` | **Verified** |
| PR | **#12** — `fix(frontend): fail the build on a placeholder API origin` | **Verified** |
| PR URL | https://github.com/gm-prog/AI-PHISHING-DETECTOR/pull/12 | **Verified** |
| PR state | `OPEN`, unmerged, head `12d0e420d584b9d8b1786fa38afd875f38f57944` | **Verified** |
| Implementation branch | `arena/9ebe1ac9-ai-phishing-detector` | **Verified** |
| **Original starting SHA** | `12d0e420d584b9d8b1786fa38afd875f38f57944` | **Verified** |
| Implementation SHA | `12d0e420d584b9d8b1786fa38afd875f38f57944` | **Verified — unchanged; changes are uncommitted** |

The implementation SHA equals the starting SHA **because Arena does not commit**.
The working-tree delta is captured exclusively in `IMPLEMENTATION.patch`.

---

## 2. V1 backup verification (preserved, not deleted)

The V1 report referenced backups under `/tmp`. All were located and hashed.
**Nothing was deleted.**

| Path | Bytes | SHA-256 | Meaning |
| --- | ---: | --- | --- |
| `/tmp/backup-tracked.patch` | 16416 | `39e9d62c34b9e7679d98810415fa625c853a0d9a404d0b8793a91924e1395712` | Pre-reconciliation tracked-file diff from the superseded local worktree |
| `/tmp/backup-untracked.tgz` | 5242 | `896dba24d2040d698de4adbd43ffae07282679a89c84ad6b163eadb47e0cb7df` | Pre-reconciliation untracked files (`frontend/scripts`, `.env.example`) |
| `/tmp/weekly/tracked.diff` | 41215 | `6366dbe17f961811cf74844740725fc62760dc5c1e9a442c78c3380692d65416` | V1 patch source |
| `/tmp/weekly/IMPLEMENTATION.patch` | 41215 | `6366dbe17f961811cf74844740725fc62760dc5c1e9a442c78c3380692d65416` | V1 published patch — **hash matches the V1 artifact manifest** |

**Provenance established:** the V1 patch hash is identical to the value recorded
in the V1 `MANIFEST.md`, confirming the V1 artifact was published unmodified.

*Caveat:* `/tmp` is outside the repository and is **not** captured in Arena
workspace snapshots. These files exist for this session only and must not be
relied on across sessions.

---

## 3. Changed files (V2)

`git diff --stat 12d0e42`:

```
 .github/workflows/security.yml                  |  11 +-
 README.md                                       |   6 +-
 docs/deployment.md                              | 221 ++++++--
 frontend/.env.example                           |   7 +-
 frontend/scripts/validate-api-base-url.d.mts    |  58 +-
 frontend/scripts/validate-api-base-url.mjs      | 677 +++++++++++++++++++++---
 frontend/scripts/validate-api-base-url.test.mjs | 516 ++++++++++++++++---
 7 files changed, 1308 insertions(+), 188 deletions(-)
```

No files added, deleted or renamed. **No dependency and no lockfile change** —
`git diff --stat frontend/package.json frontend/package-lock.json` is empty.

---

## 4. Findings addressed

### 4.1 Finding 1 — deployment detection and CI

**Defect in V1:** `isDeploymentBuild()` accepted `SENTINEL_DEPLOYMENT_BUILD=0` as
an override that could disable deployment rules *even when `VERCEL=1` was
present*, so a real provider build could be pushed into a weaker mode. CI also
had no supported compile-only path, so the guard would have broken the existing
GitHub Actions build.

**Fix — `resolveBuildMode(env)` with strict precedence:**

| # | Signal | Result | Overridable |
| --- | --- | --- | --- |
| 1 | `VERCEL`, `NETLIFY`, `CF_PAGES`, `RENDER` | `deployment` | **Never** |
| 2 | `SENTINEL_BUILD_MODE=deployment\|local` | that mode | — |
| 3 | `SENTINEL_COMPILE_ONLY=1` (only when no provider signal) | `local` | — |
| 4 | `SENTINEL_DEPLOYMENT_BUILD=1` (legacy) | `deployment` | — |
| 5 | `SENTINEL_REQUIRE_API_BASE_URL=1` (legacy) | `deployment` | — |
| 6 | `CI`, `GITHUB_ACTIONS`, `GITLAB_CI`, `CIRCLECI`, `TRAVIS`, `BUILDKITE`, `TF_BUILD`, `BUILD_BUILDID` | `deployment` | — |
| 7 | nothing recognised | `local` | — |

An unrecognised `SENTINEL_BUILD_MODE` value is **not** trusted to weaken
validation; it resolves to `deployment`. The guard now appends
`(build mode: <mode>, <reason>)` to every message so a failure states which
signal decided the mode.

**CI change (`.github/workflows/security.yml`):** the build step is now

```yaml
- name: Type-check and build (compile-only)
  env:
    SENTINEL_COMPILE_ONLY: "1"
  run: npm run build
```

This is a compile verification, not a deployable artifact: a missing origin warns
instead of failing, while placeholders and malformed values still fail.

### 4.2 Finding 2 — hostname classification

All required categories are now rejected, with a **dot-delimited suffix
boundary** so lookalikes are unaffected:

| Code | Matches |
| --- | --- |
| `host-loopback` | `localhost`, `*.localhost` |
| `host-special-use` | `.local`, `.home.arpa`, `.example`, `.invalid`, `.test`, `.onion`, `.alt` |
| `host-reserved-domain` | `example.com`, `example.net`, `example.org` + subdomains |
| `host-single-label` | any name containing no dot |

Trailing DNS dots are normalized first (`api.example.com.` ≡ `api.example.com`).

**Policy is documented separately from IANA classification**, as requested:
`.local` and the single-label rule are labelled **local product policy**, while
`.localhost`, `.example`, `.invalid`, `.test`, `.onion`, `.alt`, `.home.arpa` and
`example.com/net/org` are RFC-based.

### 4.3 Finding 3 — IP classification against the IANA registries

Retrieved from the authoritative sources and implemented as *data*:

- IPv4 registry: last updated **2026-12-08**
- IPv6 registry: last updated **2025-10-09**

Classification uses the **"Globally Reachable = False"** column, and tables are
matched **most-specific-prefix-first so registry exceptions override their
parent block** rather than blocking whole parent ranges.

**Newly rejected ranges required by the review:**

| Range | Code |
| --- | --- |
| `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24` | `ip-documentation` |
| `198.18.0.0/15` | `ip-benchmarking` |
| `2001:2::/48` | `ip-benchmarking` |
| `3fff::/20` | `ip-documentation` |
| `5f00::/16` | `ip-special-purpose` |

**Registry exceptions preserved as reachable (not blindly blocked):**

- IPv4: `192.0.0.9/32` (PCP anycast), `192.0.0.10/32` (TURN anycast) inside
  `192.0.0.0/24`; plus `192.31.196.0/24`, `192.52.193.0/24`, `192.175.48.0/24`.
- IPv6: `2001:1::1/128`, `2001:1::2/128`, `2001:1::3/128`, `2001:3::/32`,
  `2001:4:112::/48`, `2001:20::/28`, `2001:30::/28` inside `2001::/23`.

**Existing protections preserved:** IPv4 loopback/private/link-local/unspecified/
CGNAT/reserved; IPv6 loopback/unspecified, `fc00::/7`, `fe80::/10`, `ff00::/8`,
`100::/64`, `100:0:0:1::/64`, `64:ff9b:1::/48`, Teredo `2001::/32`; and
IPv4-embedded unwrapping for `::ffff:0:0/96`, `64:ff9b::/96` and `2002::/16`.

**Judgement call requiring review:** `192.88.99.0/24` (deprecated 6to4 relay
anycast) is **not** blocked, because the registry no longer asserts
non-reachability for it. This is documented in the module and in
`docs/deployment.md` §10.2.2.

### 4.4 Finding 4 — verification and documentation

`docs/deployment.md` §10.2 was rewritten: build modes and override precedence,
hostname policy table with policy-vs-IANA labelling, full IPv4/IPv6 range tables
with exceptions, transition-form handling, alternate IPv4 spellings, the DNS
limitation, and error-message safety. §10.4 now documents the actual CI
configuration. `README.md` and `frontend/.env.example` were aligned.

---

## 5. Tests executed (all LOCAL)

Environment: Node **v22.22.3**, npm **10.9.8**, `npm ci` from the committed
lockfile (unchanged).

| # | Command | Exit | Result |
| --- | --- | --- | --- |
| 1 | `npm test` | **0** | **50 tests, 50 pass, 0 fail** |
| 2 | `npx tsc -b` | **0** | Type check clean |
| 3 | `npx eslint vite.config.ts scripts/` | **0** | Clean (all changed JS/TS) |
| 4 | `npx eslint .` | **1** | 9 errors, 3 warnings — **all pre-existing**, see §5.2 |
| 5 | `npm audit --audit-level=high` | **1** | 12 vulns (9 moderate, 2 high, 1 critical) — see §5.3 |

Test count grew 40 → **50**, adding precedence, hostname-policy, IANA boundary
and CI-mode coverage.

### 5.1 Production build matrix

| Scenario | Exit | Expected |
| --- | --- | --- |
| CI compile-only (workflow config) | **0** | 0 ✅ |
| CI compile-only + placeholder | **1** | 1 ✅ |
| CI compile-only + malformed | **1** | 1 ✅ |
| CI plain, no flag (fail-closed) | **1** | 1 ✅ |
| VERCEL + valid public origin | **0** | 0 ✅ |
| VERCEL + missing | **1** | 1 ✅ |
| VERCEL + `SENTINEL_COMPILE_ONLY=1` + `SENTINEL_BUILD_MODE=local` | **1** | 1 ✅ |
| NETLIFY + compile-only | **1** | 1 ✅ |
| CF_PAGES + compile-only | **1** | 1 ✅ |
| RENDER + compile-only | **1** | 1 ✅ |
| deploy + `192.0.2.1` | **1** | 1 ✅ |
| deploy + `198.18.0.1` | **1** | 1 ✅ |
| deploy + `[3fff::1]` | **1** | 1 ✅ |
| deploy + `[5f00::1]` | **1** | 1 ✅ |
| deploy + `[2001:2::1]` | **1** | 1 ✅ |
| deploy + `printer.local` | **1** | 1 ✅ |
| deploy + `intranet` (single-label) | **1** | 1 ✅ |
| deploy + `www.example.com` | **1** | 1 ✅ |
| local, loopback origin | **0** + warning | 0 ✅ |
| local, missing origin | **0** + warning | 0 ✅ |

Bundle hygiene on the valid deployment build: configured origin ×**6**,
placeholder ×**0**, `127.0.0.1:8000` ×**0**.

One matrix row initially failed — `VERCEL=1` with
`https://api.sentinel-backend.example.org` — and investigation confirmed the
guard was **right**: the host ends in the reserved `.example.org`. Re-run with a
non-reserved origin: exit **0**.

### 5.2 Pre-existing ESLint findings (reported separately, not hidden)

Identical to the `main` baseline; **none** in any file changed by this work:

| File | Findings |
| --- | --- |
| `src/components/Header.tsx` | 1 error (`set-state-in-effect`), 1 warning |
| `src/components/RiskGauge.tsx` | 1 error (`set-state-in-effect`) |
| `src/components/AuthModal.tsx` | 1 warning |
| `src/context/AuthContext.tsx` | 3 errors (`no-explicit-any` ×2, `only-export-components`) |
| `src/context/PhishingContext.tsx` | 1 error (`only-export-components`) |
| `src/hooks/usePhishingScanner.ts` | 1 error (`no-explicit-any`), 1 warning |
| `src/types.ts` | 2 errors (`no-explicit-any`) |

These are the subject of open, unmerged PR #11.

### 5.3 Pre-existing dependency vulnerabilities (deferred, per instruction)

Recorded for a **separate remediation task**; no dependency or lockfile change
was made:

| Package | Installed | Severity | Advisory |
| --- | --- | --- | --- |
| `cross-spawn` | 7.0.6 | **critical** | GHSA-ghv9-86vm-4v8m |
| `vite` | 8.2.2 | **high** | 6 advisories incl. GHSA-9jrq-w75r-8gcw |
| `zod` | 4.4.3 | **high** | GHSA-mrhx-c7xc-m3w5 |

### 5.4 Defects found by the tests during V2 development (fixed)

1. **Ordering bug:** the IPv6 non-reachable table was scanned in declaration
   order, so the broad `2001::/23` blocked the more specific `2001:2::/48`.
   Fixed by sorting every table most-specific-prefix-first.
2. **Missing IPv6 exception list:** `2001:1::1/128`, `2001:3::/32` etc. were
   wrongly blocked. Fixed by adding `IPV6_ALLOWED_SPECIAL`.
3. **Bare TLD precedence:** `local` was reported as `host-special-use` rather
   than `host-single-label`. Fixed.
4. Two of my own test expectations were wrong and corrected: a dotless
   lookalike (`notlocalhost`) and `[2001:1:ffff:ffff::1]`, which genuinely lies
   inside the non-reachable `2001::/23`.

---

## 6. CI results — none for this patch

| Item | Status |
| --- | --- |
| Remote CI for **these changes** | **NONE — never pushed** |
| Remote CI for the starting SHA `12d0e42` | **pass**, run [39418617137](https://github.com/gm-prog/AI-PHISHING-DETECTOR/actions/runs/39418617137) — **does not cover this patch** |

All four jobs (Backend tests/SAST, Backend PostgreSQL, Frontend build/audit,
Secret scan) passed at `12d0e42`. That is verified remote state for the starting
commit only.

**Predicted CI impact if this patch is applied to PR #12** *(reasoning, not
observation)*: the frontend build step would now pass thanks to
`SENTINEL_COMPILE_ONLY=1`, but the `npm audit --audit-level=high` step would
**still fail** on the pre-existing vulnerabilities in §5.3. That is independent
of this work and needs its own decision.

---

## 7. Tests not run, and why

| Not run | Reason |
| --- | --- |
| Remote CI for this patch | Uncommitted/unpushed by instruction |
| `gitleaks` locally | Release asset host outside the sandbox egress allowlist |
| Backend `pytest` | Backend unmodified in V2 |
| PostgreSQL integration | No local PostgreSQL |
| Browser CORS/cookie E2E | No deployed environment available |
| `npm audit fix` | Deliberately not run — would mutate dependencies |

---

## 8. Unresolved risks

| Risk | Severity | Notes |
| --- | --- | --- |
| **No CI coverage of this patch** | **High** | All results local |
| **`npm audit` gate still fails** | **High** | Pre-existing, deferred by instruction |
| Hostname resolving to a private IP is accepted | Medium | Direct consequence of the no-DNS design (§10.2.4) |
| Reserved TLD list is a policy snapshot | Low | New TLDs (e.g. future special-use) need a code update |
| `192.88.99.0/24` treated as public | Low | Registry no longer asserts non-reachability |
| Cross-site third-party cookies may be dropped | Medium | Infra decision; `docs/deployment.md` §10.5 |
| Operator must still set `VITE_API_BASE_URL` at the provider | High | Not verifiable from Arena |

---

## 9. Decisions requiring independent review

1. **Provider signals are absolute.** No override — not even
   `SENTINEL_BUILD_MODE=local` — can weaken `VERCEL`/`NETLIFY`/`CF_PAGES`/`RENDER`.
   This is the core of Finding 1 and materially changes breaker behaviour.
2. **Generic CI still fails closed**, requiring explicit
   `SENTINEL_COMPILE_ONLY=1`. The workflow now opts in.
3. **`192.88.99.0/24` left public** based on the registry's blank reachability
   fields — a defensible but arguable reading.
4. **`.local` treated as product policy**, not as an IANA special-use
   registration.
5. **Single-label hostnames rejected.** Correct for a public FQDN, but it will
   also reject a legitimate corporate short name.
6. **Teredo `2001::/32` blocked wholesale** while 6to4 `2002::/16` is unwrapped.

---

## 10. Confirmation of non-actions

| Action | Performed |
| --- | --- |
| Merged any PR | **No** |
| Deployed anything | **No** |
| Pushed to `main` | **No** (`main` still `68804b0`) |
| Pushed to the PR #12 branch | **No** (still `12d0e42`) |
| Committed implementation changes | **No** |
| Force-pushed | **No** |
| Created an application-code PR | **No** |
| Changed provider settings / secrets / DNS | **No** |
| Changed repository visibility or permissions | **No** |
| Modified the implementation workspace | **No** — 7 modifications preserved |
| Deleted the V1 `/tmp` backups | **No** — verified by hash in §2 |

---

## 11. Security review of this artifact set

Repository is **public**. Scanned before publication:

| Check | Result |
| --- | --- |
| API keys (`AIza…`, `sk-…`, `AKIA…`) | 0 |
| GitHub tokens (`ghp_`, `github_pat_`) | 0 |
| Slack tokens, JWTs (`eyJ…`) | 0 |
| Private key PEM headers | 0 |
| Credential-bearing connection strings | 0 |
| `.env` secret assignments | 0 |
| Cookies / session identifiers | None present |
| Customer data / raw phishing submissions | None present |
| Real production hostnames | None — placeholders and reserved domains only |

**Disclosed synthetic fixtures:** the patch contains **fake** credential strings
used as negative-test fixtures (`Sup3rS3cretPassw0rd`, `hunter2`,
`s3cr3t-token-value`). They match no real credential format and grant access to
nothing. **No redaction was applied and nothing was omitted.**

---

## 12. Artifact inventory

| Artifact | Description |
| --- | --- |
| `REVIEW_REPORT.md` | This report |
| `IMPLEMENTATION.patch` | Unified diff vs `12d0e42`, 7 files, 76,047 bytes, SHA-256 `8615ff6d9d85768d4c05312825ceb9911c27abf075ee1a63f39d64f7a7b08a50` |
| `MANIFEST.md` | Provenance, SHAs, sizes, redaction status |

The patch was validated by reverse-applying to the current worktree and
forward-applying to a clean clone of `12d0e42` — see `MANIFEST.md` §4.
