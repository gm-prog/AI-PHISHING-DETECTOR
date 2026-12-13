# SENTINEL AI — PR #12 V3.1 Evidence Package Manifest

## 1. References

| Item | Value |
| --- | --- |
| Repository | `gm-prog/AI-PHISHING-DETECTOR` (public, default `main`) |
| Pull request | [#12](https://github.com/gm-prog/AI-PHISHING-DETECTOR/pull/12) — OPEN, unmerged |
| PR branch | `arena/9ebe1ac9-ai-phishing-detector` |
| `origin/main` baseline (artifact branch base) | `68804b02499678e1f924008a30420250a5dcfdd9` |
| **Patch base — `refs/pull/12/head`, re-verified** | `12d0e420d584b9d8b1786fa38afd875f38f57944` |
| Implementation workspace at validation time | `12d0e42` + cumulative V3/V3.1 working-tree changes (uncommitted by design) |
| Artifact branch | `audit-artifacts/arena-pr12-remediation-v3-1-20261213` |
| Artifact directory | `review-artifacts/arena/pr-12-v3-1/` |

## 2. File inventory

| File | Bytes | SHA-256 |
| --- | --- | --- |
| `REVIEW_REPORT.md` | 15,817 | `b6159f9728e8e994f767ea93dac9674eef601ea79eee3200f7f344a20e2e4aa4` |
| `IMPLEMENTATION.patch` | 109,435 | `bd3193d5cc40d5f6040fa1cfee66ae907c440fdd56c8e793e943b0ee3d9528c3` |
| `LOCAL_PC_VALIDATION.md` | 19,999 | `65b6f70b31529fa820a5260a6f52b4a37650c620360a65a35e4f143b584fa330` |
| `MANIFEST.md` | (this file) | not self-hashed — a file cannot contain its own digest. `sha256sum review-artifacts/arena/pr-12-v3-1/*` reproduces all four on disk. |

Exactly four files plus parent directories. **No application source is committed to this
branch**: `git diff --stat 68804b0..<artifact-head>` lists only these paths.

## 3. Patch statistics

Complete cumulative diff (V3 + V3.1) against `12d0e42` — not an incremental delta.

```
 .github/workflows/security.yml                  |   11 +-
 README.md                                       |    8 +-
 docs/deployment.md                              |  281 ++++++++-
 frontend/.env.example                           |    9 +-
 frontend/scripts/validate-api-base-url.d.mts    |   66 +-
 frontend/scripts/validate-api-base-url.mjs      |  875 +++++++++++++++++++-
 frontend/scripts/validate-api-base-url.test.mjs |  940 +++++++++++++++++++++--
 7 files changed, 2003 insertions(+), 187 deletions(-)
```

Per file `+`/`-`: security.yml 10/1 · README.md 6/2 · deployment.md 251/30 · .env.example 7/2 ·
.d.mts 61/5 · validator 801/74 · tests 867/73.

## 4. Verification commands and outcomes (run in Arena)

| Check | Command | Exit | Outcome |
| --- | --- | --- | --- |
| Full test suite | `npm test` | 0 | 74 tests, 74 pass, 0 fail |
| TypeScript | `npx tsc -b` | 0 | clean |
| Production build | `npm run build` | 0 | expected local-mode warning |
| Build-mode matrix | 23 env combinations | — | 23/23 as designed |
| IPv4 regression | tests #18–22, #56 | 0 | pass, unchanged |
| `192.88.99.2` tests | tests #62–64 | 0 | pass |
| IPv6 boundary/special-purpose | tests #23–29, #49–55 | 0 | pass |
| Targeted ESLint | `npx eslint vite.config.ts scripts/` | 0 | clean |
| Full ESLint | `npx eslint .` | 1 | 9 errors / 3 warnings, pre-existing in `src/` |
| Dependency audit | `npm audit` | 1 | 12 vulns (9 M, 2 H, 1 C), pre-existing |
| Patch forward apply | `git apply --check` + `git apply` at `12d0e42`, clean clone | 0 / 0 | 7/7 files byte-identical |
| Patch reverse apply | `git apply --check --reverse` | 0 | reversible |
| Reproduction in clean clone | `npm ci && npm test` (`/tmp/v31-verify`) | 0 | 74/74 |
| Negative control vs V2 | 74 tests on V2 classifier | 1 | 18 failures |
| Negative control vs V3 | 74 tests on V3 classifier | 1 | 5 failures (exactly the V3.1 assertions) |
| Secret scan | credential-pattern grep, patch + artifacts | no match | clean (§6) |

## 5. Backup inventory (preserved, unrelated to this package)

| Path | Bytes | SHA-256 | Status |
| --- | --- | --- | --- |
| `/tmp/backup-tracked.patch` | 16,416 | `39e9d62c34b9e7679d98810415fa625c853a0d9a404d0b8793a91924e1395712` | intact |
| `/tmp/backup-untracked.tgz` | 5,242 | `896dba24d2040d698de4adbd43ffae07282679a89c84ad6b163eadb47e0cb7df` | intact |
| `/tmp/weekly/IMPLEMENTATION.patch` | 41,215 | `6366dbe17f961811cf74844740725fc62760dc5c1e9a442c78c3380692d65416` | intact |
| `/tmp/weekly/tracked.diff` | 41,215 | `6366dbe17f961811cf74844740725fc62760dc5c1e9a442c78c3380692d65416` | intact |
| `/tmp/v2/IMPLEMENTATION.patch` (V2) | 76,047 | `8615ff6d9d85768d4c05312825ceb9911c27abf075ee1a63f39d64f7a7b08a50` | intact |
| `/tmp/v3/IMPLEMENTATION.patch` (V3) | 100,304 | `93947a1b39aa7280fd6985d80dd9307a8e1e18efc61d5f93a4545da9e19c0a5f` | intact |

Published artifact branches, all untouched: V1 `f3e49d1acce83e4b8e1d3f6f4fbcd8a5c9552de1`,
V2 `92cae7e6b36be5c02154f61e42cbd18205c0389f`, V3 `c3909352860532ee32b42b6c6387b1b381914e3a`.

## 6. Secret scan detail

Patterns searched across the patch and all three documents: API-key/secret/password/token
assignments, bearer tokens, PEM private-key headers, GitHub (`ghp_`, `gho_`, `ghu_`, `ghs_`,
`github_pat_`), Slack (`xox[baprs]-`), AWS (`AKIA…`), OpenAI-style (`sk-…`) and JWT prefixes.
**No matches.**

The only credential-shaped strings are deliberate negative-test fixtures
(`Sup3rS3cretPassw0rd`, `hunter2`, `s3cr3t-token-value`) that assert error messages do **not**
echo supplied input. No real credential, token, password, or private configuration value.

## 7. Artifact commit

```bash
git ls-remote origin refs/heads/audit-artifacts/arena-pr12-remediation-v3-1-20261213
git log --oneline 68804b02499678e1f924008a30420250a5dcfdd9..<that SHA>
git diff --stat 68804b02499678e1f924008a30420250a5dcfdd9 <that SHA>
```

The `git diff --stat` output must list only `review-artifacts/arena/pr-12-v3-1/*`, and every
commit on the branch must be documentation-only. The exact head SHA is recorded in the
publication receipt in the final response — a commit cannot contain its own hash, so it is
deliberately not written here.

## 8. Known limitations

1. No CI run exists for V3.1; no workflow was triggered and none may be triggered from this
   workspace.
2. IANA IPv4 registry transcribed at update 2026-12-08 (retrieved 2026-12-13); IANA IPv6
   registries at updates 2025-10-23 / 2025-10-10 / 2025-10-09. All are point-in-time snapshots
   — stale data over-rejects, it does not under-reject.
3. `192.88.99.0/24` remains unblocked by design: its registry reachability fields are blank.
   Only the `/32` child is asserted non-reachable.
4. Full-tree ESLint (9 errors / 3 warnings in `src/`) and `npm audit` (12 vulnerabilities) are
   pre-existing and deliberately not fixed.
5. Classification is static — no DNS resolution at build time.
6. The user's PC environment has **not** been tested; `LOCAL_PC_VALIDATION.md` is a procedure,
   not a reproduction record.
7. IPv6 zone identifiers are rejected as malformed rather than resolved.

## 9. Scope statement

Artifact-only. No implementation source pushed to PR #12, nothing merged, `main` unchanged,
no deployment/provider/DNS/secret/dependency/lockfile change, no destructive Git operation.
V1, V2 and V3 artifacts preserved.
