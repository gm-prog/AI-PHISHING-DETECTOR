# SENTINEL AI — PR #12 V3 Remediation Review Report

**Repository:** `gm-prog/AI-PHISHING-DETECTOR` (public)
**Pull request:** [#12](https://github.com/gm-prog/AI-PHISHING-DETECTOR/pull/12) — OPEN, unmerged
**PR branch:** `arena/9ebe1ac9-ai-phishing-detector`
**Original PR #12 source head (patch base):** `12d0e420d584b9d8b1786fa38afd875f38f57944`
**`origin/main` baseline at time of work:** `68804b02499678e1f924008a30420250a5dcfdd9`
**Artifact branch:** `audit-artifacts/arena-pr12-remediation-v3-20261213` (artifact-only, no application source)
**Evidence package:** `review-artifacts/arena/pr-12-v3/`
**Implementation patch SHA-256:** `93947a1b39aa7280fd6985d80dd9307a8e1e18efc61d5f93a4545da9e19c0a5f`
**Patch size:** 100,304 bytes · 7 files · +1817 / −187

---

## 1. Executive summary

V3 closes two defects that survived the V2 remediation of PR #12:

| # | Defect | V2 behaviour | V3 behaviour | Status |
|---|---|---|---|---|
| 1 | IPv6 classification accepted address space outside global unicast | `[4000::1]`, `[6000::1]`, `[3ffe::1]`, `[5f01::1]`, `[8000::1]`, `[a000::1]`, `[e000::1]` all returned `level=ok`, `reachable=true` | All rejected (`ip-reserved` / `ip-unallocated`), plus every other non-`2000::/3` block and unallocated space inside `2000::/3` | Fixed |
| 2 | General-purpose local-mode bypass via `SENTINEL_BUILD_MODE` | `SENTINEL_BUILD_MODE=local` forced a permissive local build; malformed flag values were tolerated | Variable has **no effect**; no equivalent bypass exists. Strict `1`/`0` parsing, provider signal absolute, contradictions throw `BuildModeConfigError` | Fixed |

All in-Arena checks pass: **66/66 tests**, `tsc -b` exit 0, production build exit 0, targeted ESLint exit 0, 18-row build-mode matrix correct, forward-apply of the patch to a clean clone of `12d0e42` produces byte-identical files, and the same 66 tests produce **13 failures against the V2 classifier** (proving the new tests exercise the defect rather than describing it).

Two pre-existing conditions are **reported, not fixed** (out of scope by instruction): full-tree ESLint reports 9 errors / 3 warnings, all in `src/` application code untouched by this patch; `npm audit` reports 12 vulnerabilities (9 moderate, 2 high, 1 critical) in the dependency tree, which this patch does not modify.

**No implementation source was pushed to PR #12, and nothing was merged.** All evidence is published to a separate artifact-only branch.

---

## 2. Starting state (verified before any change)

Recorded with `git rev-parse`, `git status --short --branch`, `git worktree list`, `git ls-remote`:

```
HEAD      12d0e420d584b9d8b1786fa38afd875f38f57944
branch    arena/9ebe1ac9-ai-phishing-detector
upstream  (none configured)
worktree  clean apart from the remediation work itself
```

`git apply --check --reverse /tmp/v2/IMPLEMENTATION.patch` against the live tree **succeeded**, proving the workspace already equalled the published V2 patch byte-for-byte. **No V2 reconstruction was performed or needed.** V2 (branch `audit-artifacts/arena-pr12-remediation-v2-20261213` @ `92cae7e`) is preserved untouched.

---

## 3. Defect 1 — IPv6 classification

### 3.1 Root cause

V2 classified IPv6 by consulting **only** the IANA IPv6 Special-Purpose Address Registry. That registry enumerates *exceptions and exclusions*; it is not an inventory of allocatable unicast space. Any address absent from it was therefore treated as publicly routable. `4000::/3`, `6000::/3`, `8000::/3`, `a000::/3`, `e000::/4` and the returned 6bone space `3ffe::/16` are all "Reserved by IETF" in the **IPv6 Address Space** registry, yet absent from the special-purpose registry — so V2 accepted them.

### 3.2 V3 design — two gates, ordered

Classification runs in this exact order; each step can only tighten:

1. **Transition unwrapping.** `::ffff:0:0/96` (IPv4-mapped), `64:ff9b::/96` (NAT64) and `2002::/16` (6to4) are unwrapped and the embedded IPv4 address is classified by the existing IPv4 rules. Transition forms are never trusted on their own.
2. **Special-purpose exceptions**, honoured **only if** the address is already inside `2000::/3`. This is the non-bypass property: no registry entry can make non-unicast space routable.
3. **Special-purpose exclusions**, applied **most-specific-first** so overlaps resolve deterministically (e.g. `2001:db8::/32` documentation wins over the broader `2001::/23` IETF-protocol block).
4. **Global-unicast gate** — the address must be inside `2000::/3`, the only block IANA may allocate for unicast. Everything else is `ip-reserved`.
5. **Allocation gate** — inside `2000::/3` the address must fall in an ALLOCATED prefix from the *IPv6 Global Unicast Address Space* registry. Otherwise `ip-unallocated`.
6. Otherwise `ok`.

### 3.3 Registries used (retrieved 2026-12-13; contents transcribed, not invented)

| Registry | Version | Role |
|---|---|---|
| [IPv6 Address Space](https://www.iana.org/assignments/ipv6-address-space/ipv6-address-space.xhtml) | updated 2025-10-23 | Establishes `2000::/3` as the only Global Unicast block; everything else Reserved by IETF |
| [IPv6 Global Unicast Address Space](https://www.iana.org/assignments/ipv6-unicast-address-assignments/ipv6-unicast-address-assignments.xhtml) | updated 2025-10-10 | 36 allocated prefixes (`IPV6_ALLOCATED_UNICAST`); `3ffe::/16` recorded as returned 6bone space; `3fff::/20` Documentation |
| [IPv6 Special-Purpose Address Space](https://www.iana.org/assignments/iana-ipv6-special-registry/iana-ipv6-special-registry.xhtml) | updated 2025-10-09 | 15 non-reachable entries (`IPV6_NON_REACHABLE`) and 7 reachable exceptions (`IPV6_ALLOWED_SPECIAL`) |

Reachable exceptions retained inside `2001::/23`: `2001:1::1/128`, `2001:1::2/128`, `2001:1::3/128`, `2001:3::/32`, `2001:4:112::/48`, `2001:20::/28`, `2001:30::/28`. Everything else in that block, including `2001:2::/48`, stays blocked.

### 3.4 Measured behaviour

Verified by direct module invocation against the V3 implementation (26-case table, 0 mismatches) and by the test suite:

| Address | V2 result | V3 result |
|---|---|---|
| `[4000::1]` | `ok` | `ip-reserved` |
| `[6000::1]` | `ok` | `ip-reserved` |
| `[3ffe::1]` | `ok` | `ip-unallocated` |
| `[5f01::1]` | `ok` | `ip-reserved` |
| `[8000::1]` / `[a000::1]` / `[e000::1]` | `ok` | `ip-reserved` |
| `[2000::1]` / `[2d00::1]` | `ok` | `ip-unallocated` |
| `[1fff:ffff::1]` | `ok` | `ip-reserved` |
| `[2001:db8::1]` / `[3fff::1]` | `ip-documentation` | `ip-documentation` |
| `[fe80::1]` / `[ff02::1]` / `[fc00::1]` / `::1` / `::` | correct | unchanged |
| `[5f00::1]` / `[100::1]` | `ip-special-purpose` | `ip-special-purpose` |
| `[::ffff:127.0.0.1]` | `ip-loopback` | `ip-loopback` |
| `[::ffff:8.8.8.8]` | — | `ok` (embedded IPv4 classified) |
| `[2001:3::1]`, `[2002:808:808::1]`, `[2606:4700:4700::1111]`, `[2a00:1450:4001:800::200e]` | `ok` | `ok` |

Exact boundary arithmetic exercised: `3fff::/20` **documentation** ends at `3fff:0fff:ffff:…`; `3fff:1000::1` is **`ip-unallocated`** (inside `2000::/3`, outside every allocated prefix).

**IPv4 behaviour is unchanged** — a dedicated regression test asserts it.

### 3.5 Tests must fail against V2 (negative control)

The V3 test file was run against a checkout of the original base with the **V2 patch** applied (V2 classifier logic untouched; only a no-op `BuildModeConfigError` export shim added so the module loads rather than failing at import):

```
# tests 66
# pass 53
# fail 13
```

Failing tests include `IPv6: the specifically required ranges are rejected`, `IPv6: boundary tests around the missed ranges`, `V3: the four required non-global-unicast examples are rejected`, `V3: every non-global-unicast /3 block is rejected`, `V3: global-unicast boundaries are exact`, and the build-mode matrix rows. The tests therefore demonstrate the defect rather than merely describing the fix.

---

## 4. Defect 2 — build-mode and deployment detection

### 4.1 Precedence (V3)

| Order | Signal | Result |
|---|---|---|
| 1 | Explicit deployment force `SENTINEL_REQUIRE_API_BASE_URL` (legacy `SENTINEL_DEPLOYMENT_BUILD` still validated) | `deployment`, unless `0` — and `0` **contradicting a provider signal throws** |
| 2 | Provider signal `VERCEL` / `NETLIFY` / `CF_PAGES` / `RENDER` | `deployment`, **always**; cannot be overridden by any flag |
| 3 | `SENTINEL_COMPILE_ONLY=1` (only when no provider signal exists) | `local` with reason `SENTINEL_COMPILE_ONLY compile-only build` |
| 4 | Nothing | `local` — "no deployment signal; local build" |

`SENTINEL_BUILD_MODE` **has no effect whatsoever**; there is no replacement bypass. Accepted flag values are exactly `"1"` and `"0"`; `true`, `yes`, `TRUE`, `2` throw `BuildModeConfigError` (surfaced by the guard as a build failure with the message prefix `SENTINEL build-mode configuration error`). Generic `CI` / `GITHUB_ACTIONS` alone is deliberately **not** treated as proof of production deployment — it is a CI signal, not a deployment signal.

### 4.2 Build-mode matrix — 18 rows, all verified by real `npm run build`

| # | Environment | Exit | Outcome |
|---|---|---|---|
| 1 | `VERCEL=1` + valid origin | 0 | deployment validation passes |
| 2 | `VERCEL=1`, no origin | 1 | "not set for this deployment build … (build mode: deployment, provider signal VERCEL)" |
| 3 | `VERCEL=1` + placeholder | 1 | placeholder rejected, deployment mode |
| 4 | `VERCEL=1` + `SENTINEL_COMPILE_ONLY=1` | 1 | **deployment wins** |
| 5 | force `=1` + `SENTINEL_COMPILE_ONLY=1` | 1 | deployment wins, missing origin fails |
| 6 | generic `CI`/`GITHUB_ACTIONS` only | 0 | local — no automatic deployment classification |
| 7 | `CI` + `SENTINEL_COMPILE_ONLY=1` | 0 | compile-only (warns on missing origin) |
| 8 | no signals | 0 | local development |
| 9 | `SENTINEL_COMPILE_ONLY=true` | 1 | rejected: must be exactly `"1"` or `"0"` |
| 10 | `SENTINEL_COMPILE_ONLY=0` | 0 | flag inactive |
| 11 | `SENTINEL_BUILD_MODE=local` + private origin | 0 | **no bypass**; still local-by-default, private origin warned |
| 12 | `NETLIFY=1` + compile-only | 1 | deployment wins |
| 13 | `CF_PAGES=1` + compile-only | 1 | deployment wins |
| 14 | `RENDER=1` + compile-only | 1 | deployment wins |
| 15 | `VERCEL=1` + force `=0` | 1 | "Provider signals cannot be overridden." |
| 16 | `VERCEL=1` + `192.0.2.1` (documentation) | 1 | reserved space rejected |
| 17 | `VERCEL=1` + `[4000::1]` | 1 | `ip-reserved` |
| 18 | `VERCEL=1` + valid public IPv6 | 0 | accepted |

All four providers were exercised independently. Compile-only does **not** weaken runtime or deployment validation: rows 4, 12, 13, 14 prove a provider build fails on a missing origin even with the flag set.

### 4.3 Workflow change

`.github/workflows/security.yml` gains `SENTINEL_COMPILE_ONLY: "1"` on the compile-verification step only. Nothing is set globally, so no other job can inherit it. This is the minimum change that lets the CI compile job run without a production origin while keeping the deployment contract intact everywhere else.

---

## 5. Verification results (all commands run in Arena)

| Check | Command | Exit | Result |
|---|---|---|---|
| Full test suite | `npm test` | 0 | **66 tests, 66 pass, 0 fail** |
| TypeScript | `npx tsc -b` | 0 | clean |
| Production build | `npm run build` | 0 | local-mode warning only (no origin) |
| Build-mode matrix | 18 × `npm run build` with env | as above | 18/18 as designed |
| IPv6 table | module probe, 26 cases | 0 | 0 mismatches |
| IPv4 regression | test #56 + suite | 0 | unchanged |
| Targeted ESLint | `npx eslint vite.config.ts scripts/` | 0 | clean |
| Full ESLint | `npx eslint .` | 1 | **9 errors, 3 warnings — all pre-existing, all in `src/`** |
| Dependency audit | `npm audit` | 1 | **12 vulns: 9 moderate, 2 high, 1 critical — pre-existing, unmodified dependency tree** |
| Patch forward-apply | `git apply --check` + `git apply` on clean `12d0e42` | 0 / 0 | 7/7 files byte-identical to workspace |
| Reproduced in clean clone | `npm ci && npm test` in `/tmp/v3-verify2` | 0 | 66/66 |
| Secret scan (patch) | credential-pattern grep | 1 (no match) | no secrets; only disclosed synthetic negative-test fixtures |

### 5.1 Pre-existing vs introduced

| Finding | Classification |
|---|---|
| 9 ESLint errors / 3 warnings in `src/` | **Pre-existing.** None of the modified files appear in the ESLint output. Not fixed (out of scope, no unrelated refactoring). |
| 12 audit vulnerabilities (`cross-spawn` critical, `minimatch` moderate, `vite` high, `zod` high) | **Pre-existing.** `package.json` / `package-lock.json` untouched (`git status` clean for both). Not fixed, per instruction. |
| 13 test failures against the V2 classifier | **Intended negative control**, not a regression. |
| 5 rewritten test assertions | **Justified**: they encoded the V2 contract (accepting non-unicast IPv6; `SENTINEL_BUILD_MODE` as a bypass; generic CI as a deployment). Each was replaced with an assertion of the V3 contract. |
| Anything introduced | **None observed.** |

**Not verified:** no CI run exists for V3 (no workflow was triggered and none may be triggered from this workspace); the user's PC environment has not been tested; GitHub-side branch protection / required-check state for the artifact branch was not inspected.

---

## 6. Security considerations and remaining limitations

- **The gates can only tighten.** Order (unwrap → exceptions → exclusions → global-unicast gate → allocation gate → `ok`) means every added registry entry can at worst leave an address blocked; no entry can promote non-unicast space.
- **Most-specific resolution** prevents a broad entry from masking a narrower exclusion.
- **Fail-closed defaults.** Unknown mode values throw rather than silently selecting the permissive branch; the default mode is `local`, which warns and marks the build non-deployable but never authorizes a deployment.
- **Error messages never echo the supplied value or embedded credentials** — covered by tests #37 and #38.
- **Known limitations.** (a) The allocated-prefix table is a point-in-time transcription of IANA data retrieved 2026-12-13; it must be refreshed when IANA allocates new space — a stale table over-rejects, it does not under-reject. (b) IPv6 zone identifiers are rejected as malformed rather than resolved. (c) Classification is static: no DNS resolution is performed, so a hostname that later resolves into reserved space is not caught at build time. (d) Dependency vulnerabilities and `src/` lint debt remain outstanding by scope choice.

---

## 7. Statement of scope

- This package is **evidence only**. **No implementation source change was pushed to PR #12**, and **no pull request was merged**.
- The artifact branch contains only the four files listed in `MANIFEST.md` under `review-artifacts/arena/pr-12-v3/`; it contains no application source.
- `main` was not modified. No deployment, no Vercel/Render/DNS change, no environment secret change, no dependency or lockfile change, no destructive Git operation.
- Arena checks **do not** make PR #12 merge-ready. Independent reproduction on a separate machine is required before any merge decision.

---

## 8. Readiness

All ten Arena validation items were executed and recorded above with exact commands and exit codes. The patch applies cleanly to the stated base and reproduces byte-identically in a clean clone.

**Status: READY FOR INDEPENDENT PC VERIFICATION.**
