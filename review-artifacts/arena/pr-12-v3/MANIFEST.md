# SENTINEL AI — PR #12 V3 Evidence Package Manifest

## 1. References

| Item | Value |
|---|---|
| Repository | `gm-prog/AI-PHISHING-DETECTOR` (public, default branch `main`) |
| Pull request | [#12](https://github.com/gm-prog/AI-PHISHING-DETECTOR/pull/12) — OPEN, unmerged |
| PR branch | `arena/9ebe1ac9-ai-phishing-detector` |
| `origin/main` baseline (artifact branch base) | `68804b02499678e1f924008a30420250a5dcfdd9` |
| **Original PR #12 source head / patch base** | `12d0e420d584b9d8b1786fa38afd875f38f57944` |
| Implementation workspace at validation time | `12d0e42` + V3 working-tree changes (uncommitted, by design) |
| Artifact branch | `audit-artifacts/arena-pr12-remediation-v3-20261213` |
| Artifact directory | `review-artifacts/arena/pr-12-v3/` |
| Artifact commit | recorded in §7 below and in the publication receipt |

## 2. File inventory

| File | Bytes | SHA-256 |
|---|---|---|
| `REVIEW_REPORT.md` | 15,463 | `253bd780f9d949673f10ad3509a3072df3d69a8272729b4c7bf6f52535ecf443` |
| `IMPLEMENTATION.patch` | 100,304 | `93947a1b39aa7280fd6985d80dd9307a8e1e18efc61d5f93a4545da9e19c0a5f` |
| `LOCAL_PC_VALIDATION.md` | 11,768 | `adaf091e495cf36b7493822e327b0bbd5054047627933a9f82291fddac68e775` |
| `MANIFEST.md` | (this file) | not self-hashed — a hash of a file cannot contain itself. The three hashes above are the ones to verify, and `sha256sum review-artifacts/arena/pr-12-v3/*` reproduces all four on disk. |

Exactly four files plus the `review-artifacts/arena/pr-12-v3/` parent directories. The
branch contains **no application source modification** — verified with
`git diff --stat <base> <artifact-commit>` showing only these four added paths.

## 3. Patch statistics

Cumulative V3 diff against `12d0e42` — a genuine unified diff, not an approximation and not
only the last round of edits.

```
 .github/workflows/security.yml                  |   11 +-
 README.md                                       |    8 +-
 docs/deployment.md                              |  256 +++++++-
 frontend/.env.example                           |    9 +-
 frontend/scripts/validate-api-base-url.d.mts    |   66 ++
 frontend/scripts/validate-api-base-url.mjs      |  857 ++++++++++++++++++-
 frontend/scripts/validate-api-base-url.test.mjs |  797 ++++++++++++++++++-
 7 files changed, 1817 insertions(+), 187 deletions(-)
```

Per-file `+`/`-`: security.yml 10/1 · README.md 6/2 · deployment.md 226/30 ·
.env.example 7/2 · .d.mts 61/5 · validator 783/74 · tests 724/73.

## 4. Verification commands and outcomes (run in Arena)

| Check | Command | Exit | Outcome |
|---|---|---|---|
| Full test suite | `npm test` (in `frontend/`) | 0 | 66 tests, 66 pass, 0 fail |
| TypeScript | `npx tsc -b` | 0 | clean |
| Production build | `npm run build` | 0 | expected local-mode warning |
| Build-mode matrix | 18 env-var combinations | — | 18/18 match `REVIEW_REPORT.md` §4.2 |
| IPv6 classification probe | 26-case module table | 0 | 0 mismatches |
| Targeted ESLint | `npx eslint vite.config.ts scripts/` | 0 | clean |
| Full ESLint | `npx eslint .` | 1 | 9 errors / 3 warnings, all pre-existing in `src/` |
| Dependency audit | `npm audit` | 1 | 12 vulns (9 moderate, 2 high, 1 critical), pre-existing |
| Patch applicability | `git apply --check` at `12d0e42` in clean clone | 0 | applies |
| Patch application | `git apply` at `12d0e42` in clean clone | 0 | 7/7 files byte-identical to workspace |
| Reproduction in clean clone | `npm ci && npm test` in `/tmp/v3-verify2` | 0 | 66/66 |
| Negative control | V3 tests against V2 classifier | 1 | 13 failures — proves tests catch the defect |
| Secret scan | credential-pattern grep over patch and artifacts | no match | clean (see §6) |

## 5. Backup inventory (preserved, unrelated to this package)

| Path | Bytes | SHA-256 | Status |
|---|---|---|---|
| `/tmp/backup-tracked.patch` | 16,416 | `39e9d62c34b9e7679d98810415fa625c853a0d9a404d0b8793a91924e1395712` | intact |
| `/tmp/backup-untracked.tgz` | 5,242 | `896dba24d2040d698de4adbd43ffae07282679a89c84ad6b163eadb47e0cb7df` | intact |
| `/tmp/weekly/IMPLEMENTATION.patch` | 41,215 | `6366dbe17f961811cf74844740725fc62760dc5c1e9a442c78c3380692d65416` | intact |
| `/tmp/weekly/tracked.diff` | 41,215 | `6366dbe17f961811cf74844740725fc62760dc5c1e9a442c78c3380692d65416` | intact |
| `/tmp/v2/IMPLEMENTATION.patch` | 76,047 | `8615ff6d9d85768d4c05312825ceb9911c27abf075ee1a63f39d64f7a7b08a50` | intact |

`/tmp/v2/IMPLEMENTATION.patch` was used to prove the workspace still equalled the published
V2 state (`git apply --check --reverse` exited 0) before any V3 edit. No V2 work was
reconstructed, overwritten, or discarded.

## 6. Secret scan detail

Patterns searched across the patch and the report files: API-key/secret/password/token
assignments, bearer tokens, PEM private-key headers, GitHub (`ghp_`, `gho_`, `ghu_`, `ghs_`,
`github_pat_`), Slack (`xox[baprs]-`), AWS (`AKIA…`), OpenAI-style (`sk-…`) and JWT
prefixes. **No matches.**

The only credential-looking strings in the patch are deliberate negative-test fixtures
(`Sup3rS3cretPassw0rd`, `hunter2`, `s3cr3t-token-value`) which exist to assert that error
messages do **not** echo them. No real credential, token, password or private configuration
value is present.

## 7. Artifact commit

```
branch                  audit-artifacts/arena-pr12-remediation-v3-20261213
base                    68804b02499678e1f924008a30420250a5dcfdd9
initial publication     539f9bcd22180b55b3655965bf6b93ee516c59e7   (adds the four files)
head at finalization    a6b4efd0b15f90d1815b3db26ac70bd13e8d5640
```

A Git commit cannot contain its own SHA, so the head named above is the head at the moment
this paragraph was written. The commit that carries this paragraph is one documentation-only
commit later and **is** the authoritative head — it changes nothing but this section. Resolve
it with:

```bash
git ls-remote origin refs/heads/audit-artifacts/arena-pr12-remediation-v3-20261213
git log --oneline 68804b02499678e1f924008a30420250a5dcfdd9..<that SHA>
git diff --stat 68804b02499678e1f924008a30420250a5dcfdd9 <that SHA>
```

The `git diff --stat` output must list only `review-artifacts/arena/pr-12-v3/*`, and every
commit on the branch must be documentation-only.

## 8. Known limitations

1. No CI run exists for V3. CI status for this artifact branch was not inspected, and no
   workflow was triggered from Arena. The only CI evidence in this package is local command
   output recorded above.
2. The IPv6 allocated-prefix table is a point-in-time transcription of IANA data retrieved
   2026-12-13 (registries updated 2025-10-23, 2025-10-10 and 2025-10-09). A stale table
   over-rejects; it does not under-reject. It must be refreshed when IANA allocates new space.
3. Full-tree ESLint (9 errors / 3 warnings in `src/`) and `npm audit` (12 vulnerabilities)
   are pre-existing and deliberately **not** fixed — out of scope, and fixing them would
   require unrelated changes or dependency/lockfile edits.
4. Classification is static. No DNS resolution happens at build time, so a hostname that
   later resolves into reserved space is not caught by this check.
5. The user's PC environment has **not** been tested. `LOCAL_PC_VALIDATION.md` describes how
   to reproduce; it is not a record of reproduction.
6. IPv6 zone identifiers are rejected as malformed rather than resolved.

## 9. Scope statement

Artifact-only. No implementation source was committed to the artifact branch, pushed to
PR #12, or merged. `main` unchanged. No deployment, provider, DNS, environment-secret,
dependency or lockfile change. No destructive Git operation.
