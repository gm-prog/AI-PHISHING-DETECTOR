# SENTINEL AI — PR #12 V3.2 Corrective Review Report

**Repository:** `gm-prog/AI-PHISHING-DETECTOR` (public)
**Pull request:** [#12](https://github.com/gm-prog/AI-PHISHING-DETECTOR/pull/12) — OPEN, unmerged
**PR branch:** `arena/9ebe1ac9-ai-phishing-detector`
**Patch base (`refs/pull/12/head`, re-verified):** `12d0e420d584b9d8b1786fa38afd875f38f57944`
**`origin/main` baseline:** `68804b02499678e1f924008a30420250a5dcfdd9`
**Artifact branch:** `audit-artifacts/arena-pr12-remediation-v3-2-20261213` (artifact-only)
**Evidence directory:** `review-artifacts/arena/pr-12-v3-2/`
**Patch SHA-256:** `a14c07768633e5d9fd10801f9d63a26b4c99169eb76d916cc2e6d2aa8ab6c15c`
**Patch size:** 121,548 bytes · 7 files · **+2226 / −187**

---

## 1. Executive summary

V3.2 corrects two residual IPv4 classification defects and two documentation/tooling defects.
No validator redesign was needed: both IPv4 defects had the same root cause — *treating
absence from the IANA Special-Purpose registry as proof of public unicast reachability*.

| # | Finding | Confirmed V3.1 behaviour | V3.2 correction | Status |
| --- | --- | --- | --- | --- |
| P1a | IPv4 multicast accepted | `224.0.0.0`, `224.0.1.1`, `239.0.0.1`, `239.255.255.255`, `230.0.0.1`, `234.1.2.3` all `reachable=true code=ok` | Whole `224.0.0.0/4` rejected as `ip-multicast`, no exceptions | Fixed |
| P1b | 6to4 parent treated as public | `192.88.99.0`, `.1`, `.3`, `.255` all `reachable=true code=ok` | Whole `192.88.99.0/24` rejected as `ip-deprecated`; `.2` keeps `ip-special-purpose` | Fixed |
| P2 | IPv4 policy categories undocumented | reachability and address-space reservations conflated | Four categories separated in code and docs, with per-table sources and retrieval date | Fixed |
| P2 | PowerShell retrieval unsound | `Set-Content -Encoding utf8NoBOM -NoNewline` (5.1-incompatible, line-joining) | Two byte-preserving methods; archive prefix handled explicitly | Fixed |

Both defects were **reproduced before the fix** (see the table above, captured from the
unmodified V3.1 tree). All in-Arena checks pass: **82/82 tests**, `tsc -b` 0, production build
0, targeted ESLint 0, 25-row build matrix correct.

**Negative controls (all three run).** The same 82 tests against earlier implementations:

| Baseline | Result | Interpretation |
| --- | --- | --- |
| V2 | **24 failures** | defect still present; tests bind it |
| V3 | **11 failures** | V3.1 + V3.2 assertions fail as designed |
| V3.1 | **6 failures**, exactly the six V3.2 assertions | the fix is what makes them pass |

The multicast tests fail against V3.1, and the parent-prefix tests fail against V3.1 — both
required properties hold.

**No implementation source was pushed to PR #12, and no pull request was merged.**

---

## 2. Preservation of prior work (verified before editing)

| Check | Command | Result |
| --- | --- | --- |
| Branch / HEAD | `git rev-parse` | `arena/9ebe1ac9-ai-phishing-detector` @ `12d0e42` |
| Worktree | `git status --short --branch` | 7 modified files + untracked `pr12-review.patch` (pre-existing) |
| **V3.1 identity** | `git diff \| sha256sum` | `bd3193d5…d9528c3` — **exactly the published V3.1 hash** |
| Remote PR head | `git ls-remote origin refs/pull/12/head` | `12d0e42…` (unchanged) |
| Prior artifacts | `git ls-remote --heads` | V1 `f3e49d1`, V2 `92cae7e`, V3 `c390935`, V3.1 `e8e6e11` — all intact |
| Backups | `sha256sum` on 6 files | all intact (§8) |

No reset, clean, stash, overwrite or reconstruction. V3.2 was applied on top of the verified
V3.1 tree.

---

## 3. P1a — IPv4 multicast (`224.0.0.0/4`)

### 3.1 Why it slipped through

`classifyIPv4Bytes()` consults `IPV4_ALLOWED_SPECIAL`, then `IPV4_NON_REACHABLE`, then falls
through to `{ reachable: true, code: "ok" }`. Multicast appears in **neither** table — the
Special-Purpose registry does not list it — so every multicast address was classified as
ordinary public unicast.

### 3.2 Sources

| Source | Version | What it establishes |
| --- | --- | --- |
| [IANA IPv4 Address Space](https://www.iana.org/assignments/ipv4-address-space) | **2025-10-10** | `224/8`–`239/8` are RESERVED for MULTICAST (note 14) |
| [IANA IPv4 Multicast Address Space](https://www.iana.org/assignments/multicast-addresses) | **2026-12-04** | range statement: "224.0.0.0 through 239.255.255.255"; `224.0.0.0/24` reserved for routing/low-level protocols |

Retrieved **2026-12-13**. Each of the 16 constituent `/8` blocks was read individually from
the address-space registry rather than inferred from the first and last.

### 3.3 Implementation

```js
// Entries are consulted most-specific-first.
{ cidr: "224.0.0.0/4", name: "Multicast (Class D)", code: "ip-multicast" },
```

A single `/4` entry covers `224.0.0.0`–`239.255.255.255`. **No exceptions were created for
individual multicast assignments.** A multicast group address is a destination for a group,
never a unicast origin, so nothing in `224/4` can legitimately name an API base URL. The
existing `ip-multicast` remedy ("a multicast address") is reused, so the operator message is
unchanged in tone and no new code was introduced for IPv4.

### 3.4 Behaviour

| Address | V3.1 | V3.2 |
| --- | --- | --- |
| `224.0.0.0`, `224.0.0.1`, `224.0.1.1` | `ok` | **`ip-multicast`** |
| `230.0.0.1`, `234.1.2.3`, `239.0.0.1`, `239.255.255.255` | `ok` | **`ip-multicast`** |
| every `x.0.0.1` and `x.255.255.254` for x = 224…239 | `ok` | **`ip-multicast`** |
| `223.255.255.255` (just below) | `ok` | `ok` (unchanged) |
| `240.0.0.0` (just above) | `ip-reserved` | `ip-reserved` (unchanged) |

Real build evidence: `VERCEL=1 VITE_API_BASE_URL=https://239.1.2.3` → exit 1,
`VITE_API_BASE_URL points at a multicast address ("239.1.2.3"): a deployed bundle cannot reach
that destination. Set the public backend origin.`

---

## 4. P1b — `192.88.99.0/24` policy

### 4.1 What V3.1 got right and wrong

V3.1 correctly added `192.88.99.2/32` from its explicit "Globally Reachable = False" row. It
then left the parent open, reasoning that the parent's registry row has blank reachability
fields. That reasoning is sound about *reachability* but wrong about *suitability*: an address
can be non-reachable-as-asserted-by-nobody and still be unusable as a public API origin.

**Blank is not `False`, and blank is not "public".** V3.1 collapsed the second half of that
statement into the first.

### 4.2 Sources

| Source | Version | What it establishes |
| --- | --- | --- |
| [IANA IPv4 Address Space](https://www.iana.org/assignments/ipv4-address-space) | 2025-10-10 | note 10: `192.88.99.0/24` reserved for 6to4 Relay Anycast (RFC 7526); `192.88.99.2/32` reserved for 6a44 Relay Anycast (RFC 6751) |
| [IANA IPv4 Special-Purpose Address Space](https://www.iana.org/assignments/iana-ipv4-special-registry) | 2026-12-08 | `192.88.99.0/24` row: all reachability fields **blank**, allocation terminated 2015-03; `192.88.99.2/32` row: **Globally Reachable = False** |
| [RFC 7526](https://www.rfc-editor.org/rfc/rfc7526.html) | — | the prefix MUST NOT be reassigned for other use except by a future IETF Standards Action |

Retrieved **2026-12-13**.

### 4.3 Implementation

Two entries, most-specific-first, with deliberately different codes:

```js
// Conservative API-origin policy grounded in the reservation, NOT a reachability claim.
{ cidr: "192.88.99.0/24", name: "Deprecated (6to4 Relay Anycast)", code: "ip-deprecated" },
// Kept so 192.88.99.2 retains its precise, registry-backed reason.
{ cidr: "192.88.99.2/32", name: "6a44-relay anycast address", code: "ip-special-purpose" },
```

`compileTable()` sorts by prefix length descending, so the `/32` is matched before the `/24`
and `192.88.99.2` still reports `ip-special-purpose`. New remedy text:
`"ip-deprecated": "a deprecated 6to4 relay anycast address (192.88.99.0/24)"`.

The distinction is preserved rather than flattened, so an operator sees *which* authority
rejected the address: an explicit registry `False` for `.2`, a reservation-based policy for
the rest of the prefix.

### 4.4 Behaviour

| Address | V3.1 | V3.2 |
| --- | --- | --- |
| `192.88.99.0` | `ok` | **`ip-deprecated`** |
| `192.88.99.1` | `ok` | **`ip-deprecated`** |
| `192.88.99.3` | `ok` | **`ip-deprecated`** |
| `192.88.99.255` | `ok` | **`ip-deprecated`** |
| `192.88.99.2` | `ip-special-purpose` | `ip-special-purpose` (**more-specific precedence retained**) |
| `192.88.99.99` | `ok` | **`ip-deprecated`** |
| `192.88.98.255`, `192.88.100.0`, `192.89.99.2` | `ok` | `ok` (unchanged) |

Real build evidence: `https://192.88.99.1` → exit 1, *"points at a deprecated 6to4 relay
anycast address (192.88.99.0/24)"*; `https://192.88.99.2` → exit 1, *"an IANA special-purpose
address"*; `https://192.88.100.0` → exit 0.

No individual address is described as publicly routed, and no reachability claim is invented
for `.0`, `.1`, `.3` or `.255`.

---

## 5. P2 — IPv4 classification audit

Six categories are now distinguished explicitly, in code comments and in `docs/deployment.md`
§10.2.2, each with its own authority:

| Category | Basis | Codes |
| --- | --- | --- |
| Special-purpose, Globally Reachable = False | Special-Purpose registry boolean | `ip-private`, `ip-loopback`, `ip-documentation`, `ip-benchmarking`, `ip-shared`, `ip-link-local`, `ip-unspecified`, `ip-special-purpose` |
| Address-space reservation, non-unicast | IPv4 Address Space registry `RESERVED` | `ip-multicast` (`224.0.0.0/4`), `ip-reserved` (`240.0.0.0/4`, `255.255.255.255/32`) |
| Deprecated / special-use allocation | Address Space note + RFC 7526 | `ip-deprecated` (`192.88.99.0/24`) |
| Globally reachable special-purpose exception | Special-Purpose registry `True` | `192.0.0.9/32`, `192.0.0.10/32`, and `192.31.196/24`, `192.52.193/24`, `192.175.48/24` (outside blocked parents) → `ok` |
| Ordinary public unicast | none of the above | `ok` |

Completeness review of `IPV4_NON_REACHABLE` against all three registers plus RFC 7526 found
**no remaining gap** of the kind that let multicast and 6to4 space through: every `/8` in
`224/8`–`239/8` is covered by the `/4`; `240/8`–`255/8` by `240.0.0.0/4` plus the
`255.255.255.255/32` entry; the special-purpose rows remain covered as documented in V3.1.
Explicit non-goals: the registry's `192.0.0.0/29` and `0.0.0.0/32` rows remain covered by
their parents rather than duplicated.

**IPv6 is untouched.** No V3.2 IPv6 regression was found; the global-unicast gate, allocation
gate and exception ordering are byte-identical to V3.1. The IPv6 test blocks still pass
unchanged, which is the evidence for that claim.

---

## 6. P2 — PowerShell retrieval repair

The V3.1 guide used `git show ... | Set-Content -Encoding utf8NoBOM -NoNewline`. Two defects:

1. `utf8NoBOM` does not exist in Windows PowerShell 5.1 (only `utf8`, which **does** emit a
   BOM), so the command either fails or silently writes a BOM.
2. `-NoNewline` joins the streamed lines into one line, destroying every `\n` in the unified
   diff.

V3.2 replaces it with two byte-preserving methods:

- **3.2.a** — `System.Diagnostics.ProcessStartInfo` with `RedirectStandardOutput`, copying
  `StandardOutput.BaseStream` with `File.Create(...)`. Bytes only; no string conversion and no
  native-argument re-quoting.
- **3.2.b** — `cmd.exe /d /c 'git show … > "path"'`, invoked with the call operator so the
  command arrives as one argument.

Both are stated to work on PowerShell 5.1 and 7+. The archive fallback now creates the
destination directory first, extracts, and then **copies out of the retained
`review-artifacts/arena/pr-12-v3-2/` prefix** to the exact path every later command uses.
The guide states plainly that neither PowerShell method was executed on Windows in this
package, and makes the SHA-256 check the authoritative test.

---

## 7. Verification results (all run in Arena)

| # | Check | Command | Exit | Result |
| --- | --- | --- | --- | --- |
| 1 | Full test suite | `npm test` | 0 | **82 tests, 82 pass, 0 fail** |
| 2 | TypeScript | `npx tsc -b` | 0 | clean |
| 3 | Production build | `npm run build` | 0 | expected local-mode warning |
| 4 | Build-mode matrix | 25 × `npm run build` | — | 25/25 as designed |
| 5 | IPv4 regression | tests #18–22, #56, #76 | 0 | pass |
| 6 | Multicast boundary | tests #72–76 | 0 | pass |
| 7 | 6to4 parent/child | tests #63–65, #77 | 0 | pass |
| 8 | IPv6 boundary/special-purpose | tests #23–29, #49–55 | 0 | pass, unchanged |
| 9 | Targeted ESLint | `npx eslint vite.config.ts scripts/` | 0 | clean |
| 10 | Full ESLint | `npx eslint .` | 1 | 9 errors, 3 warnings — **pre-existing in `src/`** |
| 11 | Dependency audit | `npm audit` | 1 | 12 vulns (9 M, 2 H, 1 C) — **pre-existing** |
| 12 | Secret scan | credential-pattern grep over patch + artifacts | no match | clean |
| 13 | Forward apply | `git apply --check` then `git apply` at `12d0e42` | 0 / 0 | 7/7 files byte-identical |
| 14 | Reverse apply | `git apply --check --reverse` | 0 | reversible |
| 15 | Clean-clone replay | `npm ci && npm test` in `/tmp/v32-verify` | 0 | 82/82 |
| 16 | Negative control vs **V2** | 82 tests, V2 classifier | 1 | **24 failures** |
| 17 | Negative control vs **V3** | 82 tests, V3 classifier | 1 | **11 failures** |
| 18 | Negative control vs **V3.1** | 82 tests, V3.1 classifier | 1 | **6 failures** = exactly the V3.2 assertions |

Lockfile check: `git status --short frontend/package.json frontend/package-lock.json` empty
after the full run — dependencies untouched.

### 7.1 Pre-existing vs introduced

| Finding | Classification |
| --- | --- |
| 9 ESLint errors / 3 warnings in `src/` | **Pre-existing.** No modified file appears in the output. Not fixed (out of scope). |
| 12 audit vulnerabilities | **Pre-existing.** Dependency tree untouched. Not fixed. |
| 24 / 11 / 6 failures on V2 / V3 / V3.1 | **Intended negative controls**, not regressions. |
| Introduced failures | **None observed.** |
| Fixed | 2 IPv4 classification defects, 1 documentation-category gap, 1 unsound retrieval recipe. |

**Not verified:** no CI run exists for V3.2; the PowerShell methods were not executed on
Windows; the user's PC has not been tested; branch protection state was not inspected.

---

## 8. Backups and prior artifacts (preserved)

| Path | SHA-256 | Status |
| --- | --- | --- |
| `/tmp/backup-tracked.patch` | `39e9d62c…5712` | intact |
| `/tmp/backup-untracked.tgz` | `896dba24…7df` | intact |
| `/tmp/weekly/{IMPLEMENTATION.patch,tracked.diff}` | `6366dbe1…416` | intact |
| `/tmp/v2/IMPLEMENTATION.patch` | `8615ff6d…a50` | intact |
| `/tmp/v3/IMPLEMENTATION.patch` | `93947a1b…a5f` | intact |
| `/tmp/v31/IMPLEMENTATION.patch` | `bd3193d5…8c3` | intact |

Artifact branches V1 `f3e49d1`, V2 `92cae7e`, V3 `c390935`, V3.1 `e8e6e11` all still present.

---

## 9. Security considerations and remaining limitations

- Both P1 fixes **tighten only**. They add rejections; no previously rejected address becomes
  acceptable. Verified by the IPv4 regression test and the unchanged IPv6 suite.
- The `ip-deprecated` code keeps a policy decision visibly separate from a registry finding,
  so a future reviewer can re-evaluate the policy without misreading it as registry data.
- Most-specific-first ordering means the `/32` cannot be masked by the `/24` or vice versa.
- **Remaining limitations.** (a) Registry tables are point-in-time transcriptions; stale data
  over-rejects, never under-rejects. (b) Classification is static — no DNS at build time.
  (c) PowerShell retrieval is documented but unexecuted on Windows. (d) Full-tree ESLint and
  `npm audit` debt remain by scope choice. (e) IPv6 zone identifiers are rejected as malformed.

---

## 10. Scope statement

- **No implementation source was pushed to PR #12** (head still `12d0e42`); **nothing merged**.
- Artifact branch contains only the four evidence files; no application source.
- `main` unmodified. No deploy, provider, DNS, secret, dependency or lockfile change.
  No destructive Git operation. V1/V2/V3/V3.1 artifacts untouched.

---

## 11. Readiness

Every required check was executed and recorded with exact commands and exit codes. The
cumulative patch applies forward and reverse at the verified PR head, replays 82/82 in a clean
clone, and each new test is proven to fail against the implementation that lacked the fix.

**Status: READY FOR INDEPENDENT PC VERIFICATION.**
