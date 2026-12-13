# SENTINEL AI — PR #12 V3.1 Corrective Review Report

**Repository:** `gm-prog/AI-PHISHING-DETECTOR` (public)
**Pull request:** [#12](https://github.com/gm-prog/AI-PHISHING-DETECTOR/pull/12) — OPEN, unmerged
**PR branch:** `arena/9ebe1ac9-ai-phishing-detector`
**Patch base (`refs/pull/12/head`, re-verified):** `12d0e420d584b9d8b1786fa38afd875f38f57944`
**`origin/main` baseline:** `68804b02499678e1f924008a30420250a5dcfdd9`
**Artifact branch:** `audit-artifacts/arena-pr12-remediation-v3-1-20261213` (artifact-only)
**Evidence directory:** `review-artifacts/arena/pr-12-v3-1/`
**Patch SHA-256:** `bd3193d5cc40d5f6040fa1cfee66ae907c440fdd56c8e793e943b0ee3d9528c3`
**Patch size:** 109,435 bytes · 7 files · **+2003 / −187**

---

## 1. Executive summary

V3.1 is a narrow corrective pass over the V3 remediation. Four defects were corrected, none
of which required redesigning the validator.

| # | Finding | V3 behaviour | V3.1 correction | Status |
| --- | --- | --- | --- | --- |
| P1 | IANA IPv4 registry omission | `192.88.99.2/32` (6a44-relay anycast, "Globally Reachable = False") was treated as public | Child `/32` blocked as `ip-special-purpose`; parent `/24` deliberately unchanged | Fixed |
| P2 | Asymmetric force validation | `force=0` then `legacy=1` selected **deployment**; only the reverse order threw | Any conflicting pair throws in either order; both names are symmetric | Fixed |
| P3 | Duplicate object key | `SCOPE_REMEDY` defined `"ip-reserved"` twice with different text | Single unambiguous entry | Fixed |
| P4 | Documentation drift | Duplicated heading, stale "generic CI → deployment" claim, inaccurate `192.88.99.0/24` note | Corrected, and the parent/child distinction documented | Fixed |

Plus the PC validation guide was corrected (exact artifact branch, mandatory `refs/pull/12/head`
verification, dual-shell commands, executable PowerShell env harness, executable directory
creation, honest hash guidance).

All in-Arena checks pass: **74/74 tests**, `tsc -b` 0, production build 0, targeted ESLint 0,
23-row build matrix correct. The patch applies forward and reverse in a clean clone at
`12d0e42` with byte-identical results.

**Negative controls (both run):** the same 74 tests against the **V2** classifier give
**18 failures**; against the **V3** classifier they give **5 failures** — exactly the five
V3.1 assertions. The new tests therefore bind the new behaviour rather than restating it.

**No implementation source was pushed to PR #12 and no pull request was merged.**

---

## 2. Preservation of prior work (verified before editing)

| Check | Command | Result |
| --- | --- | --- |
| Branch / HEAD | `git rev-parse` | `arena/9ebe1ac9-ai-phishing-detector` @ `12d0e42` |
| Worktree | `git status --short --branch` | 7 modified files + untracked `pr12-review.patch` (pre-existing) |
| V3 patch identity | `git diff \| sha256sum` | `93947a1b…9c0a5f` — **exactly the published V3 hash** |
| Remote PR head | `git ls-remote origin refs/pull/12/head` | `12d0e42…` (unchanged) |
| V1/V2/V3 artifact branches | `git ls-remote --heads` | `f3e49d1`, `92cae7e`, `c390935` — all present, untouched |
| Backups | `sha256sum` on 5 `/tmp` files | all intact |

No reset, clean, stash, overwrite or reconstruction was performed. V3.1 was built **on top of**
the verified V3 tree, so the published V3 patch is recoverable from the working tree at any
time by reversing the V3.1 delta.

---

## 3. P1 — IPv4 registry omission

### 3.1 Registry reconciliation (row by row)

Source: [IANA IPv4 Special-Purpose Address Space](https://www.iana.org/assignments/iana-ipv4-special-registry/iana-ipv4-special-registry.xhtml),
**last updated 2026-12-08**, **retrieved 2026-12-13**. Every row was checked against its
"Globally Reachable" column; no value was inferred.

| # | Registry row | Globally Reachable | Covered by | Code |
| --- | --- | --- | --- | --- |
| 1 | `0.0.0.0/8` This network | False | `IPV4_NON_REACHABLE` | `ip-unspecified` |
| 2 | `0.0.0.0/32` This host on this network | False | parent `0.0.0.0/8` | `ip-unspecified` |
| 3 | `10.0.0.0/8` Private-Use | False | `IPV4_NON_REACHABLE` | `ip-private` |
| 4 | `100.64.0.0/10` Shared Address Space | False | `IPV4_NON_REACHABLE` | `ip-shared` |
| 5 | `127.0.0.0/8` Loopback | False | `IPV4_NON_REACHABLE` | `ip-loopback` |
| 6 | `169.254.0.0/16` Link Local | False | `IPV4_NON_REACHABLE` | `ip-link-local` |
| 7 | `172.16.0.0/12` Private-Use | False | `IPV4_NON_REACHABLE` | `ip-private` |
| 8 | `192.0.0.0/24` IETF Protocol Assignments | False | `IPV4_NON_REACHABLE` | `ip-special-purpose` |
| 9 | `192.0.0.0/29` IPv4 Service Continuity Prefix | False | parent `192.0.0.0/24` | `ip-special-purpose` |
| 10 | `192.0.0.8/32` IPv4 dummy address | False | parent `192.0.0.0/24` | `ip-special-purpose` |
| 11 | `192.0.0.9/32` PCP Anycast | **True** | `IPV4_ALLOWED_SPECIAL` | `ok` |
| 12 | `192.0.0.10/32` TURN Anycast | **True** | `IPV4_ALLOWED_SPECIAL` | `ok` |
| 13 | `192.0.0.170/32`, `192.0.0.171/32` NAT64/DNS64 Discovery | False | parent `192.0.0.0/24` | `ip-special-purpose` |
| 14 | `192.0.2.0/24` Documentation (TEST-NET-1) | False | `IPV4_NON_REACHABLE` | `ip-documentation` |
| 15 | `192.31.196.0/24` AS112-v4 | **True** | outside every blocked parent | `ok` |
| 16 | `192.52.193.0/24` AMT | **True** | outside every blocked parent | `ok` |
| 17 | `192.88.99.0/24` Deprecated (6to4 Relay Anycast) | **empty** (all reachability fields) | **deliberately not blocked** §3.2 | parent: none |
| 18 | `192.88.99.2/32` 6a44-relay anycast address | **False** | **added in V3.1** | `ip-special-purpose` |
| 19 | `192.168.0.0/16` Private-Use | False | `IPV4_NON_REACHABLE` | `ip-private` |
| 20 | `192.175.48.0/24` Direct Delegation AS112 | **True** | outside every blocked parent | `ok` |
| 21 | `198.18.0.0/15` Benchmarking | False | `IPV4_NON_REACHABLE` | `ip-benchmarking` |
| 22 | `198.51.100.0/24` Documentation (TEST-NET-2) | False | `IPV4_NON_REACHABLE` | `ip-documentation` |
| 23 | `203.0.113.0/24` Documentation (TEST-NET-3) | False | `IPV4_NON_REACHABLE` | `ip-documentation` |
| 24 | `240.0.0.0/4` Reserved | False | `IPV4_NON_REACHABLE` | `ip-reserved` |
| 25 | `255.255.255.255/32` Limited Broadcast | False | `IPV4_NON_REACHABLE` | `ip-reserved` |

**Result: every explicit "Globally Reachable = False" row is covered.** The only row not
enforced is #17, and only because the registry supplies no value for it (§3.2). Deliberate
exclusions: none that contradict a registry value. `0.0.0.0/32` and `192.0.0.0/29` are covered
by more-specific *parents* already present, and rows 15/16/20 (reachable) sit outside every
blocked range, so no exception entry is needed for them.

### 3.2 The parent/child distinction, and why the parent stays open

The registry asserts something different about each of the two rows:

- `192.88.99.0/24` — "Deprecated (6to4 Relay Anycast)", RFC 7526, allocation terminated
  2015-03. **Source, Destination, Forwardable and Globally Reachable are all blank.** Blank is
  not `False`; the registry makes no claim.
- `192.88.99.2/32` — "6a44-relay anycast address", RFC 6751, still allocated. **Explicitly
  `Globally Reachable = False`.**

V3 enforced neither: the parent was skipped for the blank-field reason, and the child was
never consulted because no `/32` entry existed. Blocking the whole `/24` would fabricate a
non-reachability claim the parent row does not contain (and would break `192.88.99.1`, which
is ordinary routed space). V3.1 therefore adds **only** the child, at `/32`, as
`ip-special-purpose`, and leaves the parent untouched.

Because `compileTable()` sorts entries **most-specific-first**, the `/32` is consulted before
any broader entry, so no future parent change can silently mask the child.

### 3.3 Behaviour (verified)

| Address | V3 | V3.1 |
| --- | --- | --- |
| `192.88.99.2` | `ok` (reachable) | **`ip-special-purpose`** (rejected) |
| `192.88.99.0`, `.1`, `.3`, `.4`, `.255` | `ok` | `ok` (unchanged) |
| `192.88.98.255`, `192.88.100.0` | `ok` | `ok` (unchanged) |
| `192.0.0.9`, `192.0.0.10` | `ok` | `ok` (exceptions preserved) |
| `192.31.196.1`, `192.52.193.1`, `192.175.48.1` | `ok` | `ok` (exceptions preserved) |
| `8.8.8.8`, `1.1.1.1` | `ok` | `ok` |

Real build evidence: `VERCEL=1 VITE_API_BASE_URL=https://192.88.99.2` → exit 1,
`… points at an IANA special-purpose address ("192.88.99.2"): a deployed bundle cannot reach
that destination.` `https://192.88.99.1` → exit 0.

---

## 4. P2 — symmetric deployment-force validation

V3 iterated `[SENTINEL_REQUIRE_API_BASE_URL, SENTINEL_DEPLOYMENT_BUILD]` and compared each
value only against the *previously assigned* force, so `0` followed by `1` silently produced
`deployment`, while `1` followed by `0` threw. Order decided the outcome.

### 4.1 V3.1 contract

Both variables express one intent and are validated as a set, with no fallback relationship:

| Environment | Result |
| --- | --- |
| `REQUIRE=0` + `DEPLOYMENT_BUILD=1` | **throws** `BuildModeConfigError`, message names both |
| `REQUIRE=1` + `DEPLOYMENT_BUILD=0` | **throws** `BuildModeConfigError`, message names both |
| `REQUIRE=0` + `DEPLOYMENT_BUILD=0` | `local` |
| `REQUIRE=1` + `DEPLOYMENT_BUILD=1` | `deployment` |
| `REQUIRE=0` alone | `local` |
| `REQUIRE=1` alone | `deployment` |
| `DEPLOYMENT_BUILD=0` alone | `local` |
| `DEPLOYMENT_BUILD=1` alone | `deployment` |
| `VERCEL=1` + `REQUIRE=0` | **throws** — provider signals cannot be overridden |
| `VERCEL=1` + `REQUIRE=0` + `DEPLOYMENT_BUILD=1` | **throws** (conflict detected first) |
| `VERCEL=1` + `REQUIRE=1` + `DEPLOYMENT_BUILD=0` | **throws** |
| `VERCEL=1` + `REQUIRE=0` + `DEPLOYMENT_BUILD=0` | **throws** (provider outranks force) |
| `VERCEL=1` + `REQUIRE=1` + `DEPLOYMENT_BUILD=1` + `COMPILE_ONLY=1` | `deployment` |
| `REQUIRE=0` + `COMPILE_ONLY=1` | `local` (compile-only, non-deployment) |

Malformed values (`yes`, `true`, `2`, empty) still throw before any comparison. `reason` now
names the variable that actually supplied the value — the first one seen, so `REQUIRE=1` +
`DEPLOYMENT_BUILD=1` reports `SENTINEL_REQUIRE_API_BASE_URL force`.

Real build evidence: rows 21 and 22 of the matrix both exit 1; `VERCEL=1` + `REQUIRE=0`
exits 1 with "Provider signals cannot be overridden."

---

## 5. P3 — duplicate key

`SCOPE_REMEDY` declared `"ip-reserved"` twice (`"a reserved address"` and `"reserved
(non-global-unicast) address space"`). Under ES module semantics the last wins, so the mapping
was effectively order-dependent and the first entry was dead. The duplicate is removed; the
surviving text covers both the IPv4 `240/4` and IPv6 outside-`2000::/3` cases. A test now
asserts that every rejected class yields a class-specific remedy and never the generic
"non-public destination" fallback, and that IPv4 and IPv6 reserved space produce identical
text.

*(Note: this was a correctness/readability defect, not an exploitable one — the message never
contains user-supplied values, which the existing message-safety tests still enforce.)*

---

## 6. P4 — documentation corrections

| Location | Defect | Correction |
| --- | --- | --- |
| §10.2 | `#### CI compile verification#### CI compile verification` | single heading |
| §10.4 | "Generic CI signals resolve to `deployment` mode" | now states `CI`/`GITHUB_ACTIONS` resolve to **`local`**, and explains why |
| §10.4 | implied flag availability | states the flag is set on **that step only**, not job- or workflow-level, so nothing inherits it |
| §10.2.2 | `192.88.99.0/24` described as "not blocked" with no mention of the child | parent/child table with both registry rows, their fields and the rationale |
| §10.2.2 table | no `192.88.99.2/32` row | added |
| §10.2 | force-loop asymmetry undocumented | new bullet documenting the symmetric contract |

README and `frontend/.env.example` were checked for the same claims and are consistent with
the source; no further change was needed.

---

## 7. Verification results (all run in Arena)

| # | Check | Command | Exit | Result |
| --- | --- | --- | --- | --- |
| 1 | Full test suite | `npm test` | 0 | **74 tests, 74 pass, 0 fail** |
| 2 | TypeScript | `npx tsc -b` | 0 | clean |
| 3 | Production build | `npm run build` | 0 | expected local-mode warning |
| 4 | Build-mode matrix | 23 × `npm run build` with env | — | 23/23 as designed |
| 5 | IPv4 regression | tests #18–22, #56 | 0 | unchanged, pass |
| 6 | New `192.88.99.2` tests | tests #62–64 | 0 | pass |
| 7 | IPv6 boundary/special-purpose | tests #23–29, #49–55 | 0 | pass |
| 8 | Targeted ESLint | `npx eslint vite.config.ts scripts/` | 0 | clean |
| 9 | Full ESLint | `npx eslint .` | 1 | 9 errors, 3 warnings — **pre-existing**, all in `src/` |
| 10 | Dependency audit | `npm audit` | 1 | 12 vulns (9 M, 2 H, 1 C) — **pre-existing** |
| 11 | Secret scan | credential-pattern grep over patch + artifacts | no match | clean |
| 12 | Forward apply | `git apply --check` then `git apply` at `12d0e42` | 0 / 0 | 7/7 files byte-identical |
| 13 | Reverse apply | `git apply --check --reverse` | 0 | reversible |
| 14 | Clean-clone replay | `npm ci && npm test` in `/tmp/v31-verify` | 0 | 74/74 |
| 15 | Negative control vs **V2** | 74 tests on V2 classifier | 1 | **18 failures** |
| 16 | Negative control vs **V3** | 74 tests on V3 classifier | 1 | **5 failures** (exactly the V3.1 assertions) |

### 7.1 Pre-existing vs introduced

| Finding | Classification |
| --- | --- |
| 9 ESLint errors / 3 warnings in `src/` | **Pre-existing.** No modified file appears in the output. Not fixed (out of scope). |
| 12 audit vulnerabilities | **Pre-existing.** `package.json` and `package-lock.json` untouched. Not fixed. |
| 18 failures on V2, 5 on V3 | **Intended negative controls**, not regressions. |
| Introduced failures | **None observed.** |
| Fixed in V3.1 | 4 findings (§1) + 1 documentation inconsistency set. |

**Not verified:** no CI run exists for V3.1; the user's PC has not been tested; branch
protection state was not inspected.

---

## 8. Security considerations and remaining limitations

- `192.88.99.2/32` is now blocked without inventing a claim about its parent; the most-specific
  sort guarantees the child wins over any future broader entry.
- Force validation fails closed in both directions, so neither variable name can be used to
  downgrade a decision made by the other, and no force value can weaken a provider signal.
- `SCOPE_REMEDY` de-duplication changes only operator-facing text; message-safety tests
  (no echoed input, no credentials) still pass.
- **Remaining limitations.** (a) IPv6 allocated-prefix table is a point-in-time transcription
  (retrieved 2026-12-13); stale data over-rejects, never under-rejects. (b) IPv4 registry is a
  point-in-time transcription (updated 2026-12-08); a future addition would need a code change.
  (c) Classification is static — no DNS at build time. (d) Zone identifiers are rejected as
  malformed. (e) Dependency and `src/` lint debt remain by scope choice.

---

## 9. Scope statement

- **No implementation source was pushed to PR #12** (its head is still `12d0e42`), and **no
  pull request was merged**.
- The artifact branch contains only the four files in `review-artifacts/arena/pr-12-v3-1/`;
  no application source is committed to it.
- `main` unmodified. No deployment, provider, DNS, secret, dependency or lockfile change.
  No destructive Git operation. V1, V2 and V3 artifacts preserved.

---

## 10. Readiness

All required checks were executed and recorded with exact commands and exit codes. The cumulative
patch applies cleanly to the verified PR head, applies in reverse, and reproduces 74/74 in a
clean clone. Independent reproduction is the remaining step.

**Status: READY FOR INDEPENDENT PC VERIFICATION.**
