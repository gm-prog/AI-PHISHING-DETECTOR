# PR #18 — BusyBox AWK applet-detection correction, test-fidelity revision: Verification report

**Date:** 2026-12-29 · **Environment:** Debian GNU/Linux 12 (bookworm), kernel `6.1.158+` `x86_64` · **Scope:** local artifacts only — no publication of PR #18, no push to the feature branch, no PR action.
**This is a rebuild of the review package for the test-fidelity correction** (A08-i production-path proof, byte-exact smoke contract, controlled-PATH dependency wrappers, A08-i2–A08-i6). All hashes are new — earlier values are historical and are not reused.

## Verdict

**PASS — CORRECTION READY FOR FRESH INDEPENDENT REVIEW**

(The independent reviewer's acceptance verdict is theirs to give; this report claims readiness only.)

---

## 1. Preflight (all confirmed before any edit)

- Disposable clone (fresh) `/tmp/pr18-fix-clone`; remote `https://github.com/gm-prog/AI-PHISHING-DETECTOR.git` (verified via `git remote get-url origin`); refs fetched (`--prune`).
- PR #18: **OPEN, DRAFT, base `main`, head `4c59e0e41ad2d00d83c5a14fa054111b83daa5f9`** (`gh pr view 18`); `origin/main` = `a76a1b5a73b7eb21241e7a5c5df9d71e03003c51`. Unchanged by this work.
- Artifact-only branch `review/pr18-busybox-artifacts-20261229` verified before work at **`ccff474459a4f7db663dad67671ccf84c7624d65`** (parent `4c59e0e`).
- The published correction diff was retrieved from that branch; sha256 = `157e3a21e733ad4a8bb07eee0c4852e12968c1df5bda7916b4dd6f08a824bf09` (matches the published artifact). Applied to pristine `4c59e0e` in the clone with `git apply --check` first (OK; the 4 known whitespace warnings are the single-space blank context lines in the patch-file content itself); result reproduces the published baseline exactly: md blob `bf316a78ec15122f941b2f5b027774bdafb3b349`, patch blob `7c3a383bf1a81fa53adae65dca294ea8fb0044ce`, md sha256 `129a90d567bc8d3aa79d178a1ea0b7c8f2be49b0cb546bb683952ff00d5a15de` — the candidate the independent review approved.
- No change to `/home/user/AI-PHISHING-DETECTOR` tracked files; PR #17 artifacts never applied to; RE-02 script untouched (blob `220ff74d…`).

## 2. What was wrong (the three findings)

1. **P2-A (test fidelity).** A08-i called `a08b_select "$REAL_AWK"` and then exercised ordinary AWK via the main harness's *earlier* fixture `$N35/bin-bad-awk-nl/awk`. In the recorded Debian 12 environment, the host's real BusyBox applet was selected as a native unsupported candidate there — so the ordinary-AWK check could exercise the earlier native BusyBox wrapper rather than prove that A08-i's production path builds and selects the compatibility shim. The selection *return code* was proven; the production wrapper-*construction* path was not.
2. **P2-B (controlled PATH dependencies).** `busybox_awk_applet_available()` executed `cat "$_sr/out"` and `cat "$_sr/err"`, but the A08-i controlled PATH provided only `mktemp`/`cmp`/`rm` — so the helper could die with `cat: not found`, an unrelated execution failure that weakened the diagnostics (rejection occurred, but not provably for the intended reason).
3. **P3 (byte-exact output contract).** The helper used `_out=$(cat "$_sr/out")`, which strips trailing newlines — `A08B_BUSYBOX_AWK_PRESENT` and `A08B_BUSYBOX_AWK_PRESENT` with extra trailing newlines collapse to the same shell string, not strictly enforcing the documented output contract.

## 3. Implementation (smallest correct change)

**`busybox_awk_applet_available()` (helper)** — command substitution removed. Expected bytes are written by the `printf` builtin to `$_sr/exp`; the applet's stdout goes to `$_sr/out` and stderr to `$_sr/err`; rc captured immediately; stdout compared with `cmp -s` (byte-for-byte, exactly one terminating newline required); stderr must be empty (file-size test `[ ! -s "$_sr/err" ]`); scratch removed with `rm -rf` regardless of outcome and **cleanup failure rejects the applet** (`return 1`). External deps: `mktemp`, `cmp`, `rm` (+builtins).

**`a08b_build_selected_wrapper()` (new shared production function)** — the ONLY implementation of the selection-then-wrapper sequence, used unchanged by the normal harness flow and by the A08-i regression (no duplicated test-only construction):
1. runs the real `a08b_select()` candidate selection;
2. native unsupported candidate selected ⇒ pass-through wrapper built around it; `A08B_KIND` = `native unsupported awk: …`;
3. otherwise ⇒ the documented deterministic compatibility shim is built (intercepts only the canon3 preflight probe, disables only the dynamic-RS switch, forwards ordinary AWK unchanged to the real awk); `A08B_KIND` = `simulated unsupported awk: …` (never labeled native);
4. `mkdir -p "${out%/*}"`, wrapper written by `cat` heredoc, `chmod +x` enforced — **creation/executable-bit failure returns 1**;
5. on success `A08B_WRAPPER` = wrapper path (callers use it directly).

The main harness flow now calls this function (`A08B_BUILD_OK=1|0`, folded into the A08-b pass condition). The A08-i regression calls the same function with `REAL_AWK`, the fake-BusyBox-only controlled PATH, and a dedicated output path (`$N35/a08i-busybox-no-applet/generated/awk`).

**A08-i regression (rewritten; missing-applet coverage preserved and strengthened)** proves, all inside the controlled PATH:
- fake resolved via `command -v busybox` ⇒ exactly the fixture path;
- applet invocation fails (rc 127, stdout empty, stderr byte-identical to `fakesys/busybox: applet not found\n` — compared with `cmp -s`);
- `busybox_awk_applet_available()` rejects it — ambient **and** inside the controlled PATH, **helper stderr verified empty** (no missing-utility error);
- `a08b_build_selected_wrapper()` returns 0 taking the **simulated** branch: `A08B_NATIVE` empty, no other candidate named (`awk`/`original-awk`/`goawk`/`nawk`/`mawk`/`gawk` confirmed absent), classification says simulated, `A08B_WRAPPER` = the dedicated path (NOT `bin-bad-awk-nl`), wrapper exists and is executable;
- ordinary AWK `printf 'a,b\n' | "$A08I_OUT" -F, '{print $2}'` ⇒ exactly `b`;
- preflight/fixture scratch cleaned (0 leftovers in the controlled tmp dir).

**Mutation verification (scratch copies, not committed):** disabling the shim branch ⇒ A08-i **FAIL**; replacing the shim body with a fake-BusyBox `awk` exec plus a native mislabel ⇒ A08-i **FAIL**. The regression fails if the production caller's compatibility-shim construction is disabled or replaced.

**Controlled PATH dependency inventory** (every external utility the production path requires, each resolved before PATH restriction, each wrapper exec'ing the absolute host path):

| Utility | Used by |
|---|---|
| `mktemp`, `cmp`, `rm` | `busybox_awk_applet_available()`, `canon3_awk_preflight()` |
| `command -v` (builtin) | selection, `a08b_select()`, fixture scans |
| `mkdir` | `a08b_build_selected_wrapper()` (wrapper dir) |
| `cat` | wrapper creation (heredoc) |
| `chmod` | wrapper executable bit |
| `printf` (builtin) | all of the above |

The fixtures expose only the fake `busybox` + those wrappers — never an AWK (`awk`, `original-awk`, `goawk`, `nawk`, `mawk`, `gawk` verified absent; busybox present by construction). Canon3 preflight and serializer semantics unchanged (never weakened).

**New smoke-suite assertions** (deterministic fake fixtures; one failure reason per case; acceptance control included):
- **A08-i2** applet runs, emits *incorrect* stdout (rc 0, empty stderr) → rejected by byte-exact stdout comparison;
- **A08-i3** exact stdout **plus an extra trailing newline** → rejected (exactly one terminating newline required);
- **A08-i4** exact stdout with non-empty stderr (rc 0) → rejected by empty-stderr size test;
- **A08-i5** exact stdout with rc 1 → rejected on exit status;
- **A08-i6** acceptance control: exact contract bytes, rc 0, empty stderr → **accepted** (checker is not vacuously rejecting);
- A08-i covers byte-exact missing-applet rejection (rc != 0, exact diagnostic) and the full production path.

A08-a…A08-h and the REAL_AWK-only discovery regression are **unchanged**; candidate order unchanged (REAL_AWK → named candidates → BusyBox (applet-gated) → deterministic shim); native unsupported classification still requires nonzero + exactly `ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported`; TOCTOU limitation remains documented.

## 4. Test matrix — results (ACTUAL, not predetermined)

Fenced harness extracted verbatim from the final runbook; **embedded source byte-identical (`cmp`) to the executed file** (sha256 `b7adc9438ebe8338a3bf342502b2fb5d1b22f0fc22122eabbe35d95f57f48236`, 5,513 lines, 401,047 B).

| Invocation (command) | Shell | LC_ALL | RESULT | exit |
|---|---|---|---|---|
| `dash re01-harness-v1.3.8.sh` (utc=2026-12-29T16:07:15Z) | dash 0.5.12-2 | C | **541 passed, 0 failed** | 0 |
| `bash re01-harness-v1.3.8.sh` (utc=2026-12-29T16:07:39Z) | bash 5.2.15-2+b13 | C | **541 passed, 0 failed** | 0 |
| `LC_ALL=C.utf8 dash re01-harness-v1.3.8.sh` (utc=2026-12-29T16:08:12Z) | dash 0.5.12-2 | C.utf8 | **541 passed, 0 failed** | 0 |
| `LC_ALL=C.utf8 bash re01-harness-v1.3.8.sh` (utc=2026-12-29T16:08:38Z) | bash 5.2.15-2+b13 | C.utf8 | **541 passed, 0 failed** | 0 |

Accounting reconciliation (literal counting; guidance is not gospel):
- **38 distinct static N35 assertion sites** — counted in the Part N35 region: 19 AUD-06 + 5 AUD-07 + 14 AUD-08 (`A08-a`…`A08-h`, strengthened `A08-i`, `A08-i2`…`A08-i6`; tallied occurrence-by-occurrence).
- A08-g executed for **mawk only** (gawk absent; `SKIPPED: A08-g-gawk` in every run) ⇒ Part N35 executions = **38** ⇒ 503 + 38 = **541** ✔ matches actual output.
- With both gawk+mawk: A08-g twice ⇒ 39 executions ⇒ **542 total** — *expected accounting, NOT executed here, not claimed.*

**RE-02** (corrected script, §10.6 block unchanged, blob `220ff74d22dacf057889d4dc3f3c3995369d0243` untouched): **16 passed, 0 failed, exit 0** under both `dash 0.5.12-2` and `bash 5.2.15-2+b13`.

**Mutation checks (scratch, not committed):** shim branch disabled ⇒ A08-i FAIL (540/1); shim replaced by fake-BusyBox exec + native mislabel ⇒ A08-i FAIL (540/1).

## 5. Rollback patch — regeneration & verification

- Preimage blob `06fac1144eaf587a6ad2487e9742514e3f513a22` (`docs/preview-deployment.md`, 67,567 B) — re-fetched from the GitHub blob API; `git hash-object` matches.
- Postimage = this revision's runbook; git blob **`dcc2ed498c346389e9fa312f2dee85557a8a516c`** (`index 06fac11..dcc2ed4 100644`).
- **Two independent mechanical generations byte-identical**: sha256 **`c1193c7e6796579c562d0e1839f85db6b308eee13b81d09e5c992359a1fc302c`**, 955,465 B, 12,290 lines, exactly **1** `@@` hunk (`@@ -1,1017 +1,11282 @@`).
- Disposable verification: `git apply --check` OK → `git apply` → byte-identical reconstruction (sha256 == final runbook) → `git apply -R` → preimage restored exactly (blob `06fac114…`). A second independent working-copy application also reconstructs byte-identically.
- Patch copied into the repo only after all of the above passed. The actual PR #17 runbook (`06fac11…`) was never applied to.
- Patch whitespace note: `git diff --check` (whole diff) exits 2 — four warnings, `pr17-phase1-release-identity-rollback.patch:<7|757|766|948>: trailing whitespace`, all single-space blank context lines in the patch file (the patch embeds the runbook's diff); the runbook itself is clean (exit 0). Deliberately unfixed (read-only packaging; byte-exact patch required).

## 6. Frozen / protected artifacts — verified unchanged

| Artifact / invariant | Status |
|---|---|
| `pr17-phase1-re02-tests.sh` | blob `220ff74d…` unchanged; file sha256 `f3e84fce…` |
| §10.6 POSIX rollback block | sha256 `eb2bf3ac4c76406b0d0576f769040a2db12f9a5c9a1c528a227888c3c91bbab0` — byte-identical |
| Dated execution records #1 (13:41Z WSL) and #2 (15:35Z rebuild) | byte-identical in the final runbook (span-compare vs the published baseline) |
| A08-a…A08-h, REAL_AWK discovery regression | unchanged |
| canon3_awk_preflight / serializer semantics | unchanged (never weakened) |
| `/home/user/AI-PHISHING-DETECTOR` tracked files | read-only access only (`git status`) |
| Publication of PR #18 / feature branch / PR #17 | none; PR #18 stays at `4c59e0e` |

## 7. Hashes (this revision — all new; do not reuse older values)

- Runbook `remediated-preview-deployment.md`: sha256 **`b08e6fb29b74b636372ad2717dcf09d86362bd8bdc07c33a6c29f8e3435170e0`**, 875,794 B, 11,282 lines, git blob `dcc2ed498c346389e9fa312f2dee85557a8a516c`
- Rollback patch `pr17-phase1-release-identity-rollback.patch`: sha256 **`c1193c7e6796579c562d0e1839f85db6b308eee13b81d09e5c992359a1fc302c`**, 955,465 B, 12,290 lines (1 hunk; `index 06fac11..dcc2ed4`)
- Executed/embedded harness: sha256 **`b7adc9438ebe8338a3bf342502b2fb5d1b22f0fc22122eabbe35d95f57f48236`**, 401,047 B, 5,513 lines (embedded ≡ executed)
- Correction diff (vs PR #18 head `4c59e0e`): sha256 **`431781e0aaf2e53b2ce3639849d4a71a5fadc32abfdc4153b7f0be08db79a321`** (220,555 B, exactly 2 paths)
- RE-02 script: sha256 `f3e84fcee99c32273c4f482afbbd07d99438e4b45064ae66b6d76ad04d63bba3` (blob `220ff74d…`)

## 8. git diff summary (vs PR #18 head `4c59e0e`)

```
 audit-artifacts/pr-17/phase-1/remediated-preview-deployment.md | 659 +-
 audit-artifacts/pr-17/phase-1/pr17-phase1-release-identity-rollback.patch | 2539 +-
 2 files changed, 2156 insertions(+), 1042 deletions(-)
```

## 9. Residual risks / environment limitations (plainly)

- **gawk absent** (mawk 1.3.4 only) ⇒ the 542-total accounting and A08-g-gawk are **NOT EXECUTED / NOT CLAIMED**.
- **No WSL, no Windows/MSYS2, no PowerShell** ⇒ no WSL/MSYS2/PowerShell claims for this revision; both historical WSL/Windows records remain historical for their revisions and validate nothing about this one.
- **`git 2.38.5` unavailable** (2.39.5 used).
- Native BSD/macOS utilities: NOT EXECUTED. No native unsupported AWK beyond the host BusyBox v1.36.1 applet case (host-specific; fails the canon3 gate).
- A08-i is a deterministic-fixture regression, not a native-BusyBox integration test; the documented TOCTOU wrapper limitation remains.
- `git diff --check` exits 2 (4 single-space blank context lines in the regenerated `.patch` file; the runbook itself is clean, exit 0).

## 10. Exactly what the reviewer gets

- `PR18-busybox-correction.diff` — two-file source candidate (md + regenerated rollback patch) vs PR #18 head `4c59e0e`; applies with `git apply` (4 whitespace warnings noted above).
- `PR18-verification-report.md` — this document.
- `SHA256SUMS.txt` — sha256 of the diff and this report.
- `PR18-busybox-independent-review.zip` — exactly those three files; standalone copies byte-identical to the ZIP-embedded ones (`sha256sum -c` passes).

**Bottom line:** the three test-fidelity findings are fixed at the production-source level (shared wrapper-construction function, byte-exact smoke contract, complete controlled-PATH utility wrappers), the deterministic regression set grew (A08-i rewritten; A08-i2…A08-i6 added), the production path and the test path are the same code, the mutation evidence demonstrates the regression bites, and every available environment check passes (541/0 in all four invocations; RE-02 16/16 under both shells). Ready for fresh independent review; nothing was published to PR #18 or PR #17 and their state is unchanged.
