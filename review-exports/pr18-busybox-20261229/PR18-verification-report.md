# PR #18 — BusyBox correction, final shim test-fidelity revision: Verification report

**Date:** 2026-12-29 · **Environment:** Debian GNU/Linux 12 (bookworm), kernel `6.1.158+` `x86_64` · **Scope:** review artifacts only on the existing artifact-only branch — no push to `main`, no push to PR #18's feature branch, no PR #18/PR #17 action.
**This is a rebuild of the review package for the final targeted test-fidelity correction** (P2: A08-i runs the actual production capability preflight against the exact production-generated shim; P3: A08-i2–A08-i6 activated through their controlled `PATH`s; plus the one-line shim escaping restoration that the strengthened P2 test exposed). All hashes are new — earlier values are historical and are not reused.

## Verdict

**PASS — READY FOR FRESH INDEPENDENT REVIEW**

(The independent reviewer's acceptance verdict is theirs to give; this report claims readiness only.)

---

## 1. Preflight (all confirmed before any edit)

- Disposable clones under `/tmp/pr18-final/`; remote verified as `https://github.com/gm-prog/AI-PHISHING-DETECTOR.git`; remote refs fetched.
- PR #18: **OPEN, DRAFT, base `main`, head `4c59e0e41ad2d00d83c5a14fa054111b83daa5f9`** (`gh pr view 18`); `origin/main` = `a76a1b5a73b7eb21241e7a5c5df9d71e03003c51`; feature-head ref and `refs/pull/18/head` both at the expected SHA. PR #17 also verified OPEN/DRAFT and untouched.
- Artifact-only branch `review/pr18-busybox-artifacts-20261229` verified before work at **`be30f000045d6179602c760749a88951bc37f3c7`**.
- The previously published correction diff was retrieved from that branch (sha256 `431781e0aaf2e53b2ce3639849d4a71a5fadc32abfdc4153b7f0be08db79a321`) and applied to a fresh disposable clone at exactly `4c59e0e` with `git apply --check` first (OK; the 4 known single-space whitespace warnings are blank context lines inside the embedded rollback-patch content). The result reproduced the previously published candidate byte-for-byte: runbook blob `dcc2ed498c346389e9fa312f2dee85557a8a516c` (sha256 `b08e6fb29b74b636372ad2717dcf09d86362bd8bdc07c33a6c29f8e3435170e0`), rollback-patch blob `146cbad543721e126436cab19f25143c128a7c5b` (sha256 `c1193c7e6796579c562d0e1839f85db6b308eee13b81d09e5c992359a1fc302c`). All editing below was done only in that disposable clone; the original workspace `/home/user/AI-PHISHING-DETECTOR` was never modified.

## 2. The two findings addressed

**P2 — A08-i did not test the generated shim's capability behavior.** The previous A08-i proved that the shared production function `a08b_build_selected_wrapper "$REAL_AWK" "$A08I_OUT"` takes the simulated branch and that ordinary AWK through `$A08I_OUT` works. It never ran `canon3_awk_preflight` against `$A08I_OUT`, so a pass-through wrapper (simulated classification, ordinary output correct) would pass. On this host the previous revision's generated shim was, for the probe, exactly such a pass-through (see §3.3) — P2 was not hypothetical.

**P3 — A08-i2–A08-i6 wrappers created but never activated.** `a08s_wrap_tools()` created `mktemp`/`cmp`/`rm` wrappers, but each smoke invocation ran the helper with only `WORK=...` set, i.e. under the ambient system `PATH`, so the intended controlled utilities were unused.

## 3. Implementation (smallest correct changes)

### 3.1 P2 — actual preflight through the exact generated wrapper

Inspected `canon3_awk_preflight` first: on unsupported capability it executes `echo "ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported" >&2` and returns 1. The diagnostic is therefore on **stderr**, with exactly one terminating newline (from `echo`), and stdout is empty. A08-i now, after `a08b_build_selected_wrapper` generates `$A08I_OUT` and the simulated classification/`A08B_NATIVE`-empty checks, executes:

```sh
printf 'ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported\n' > "$A08I_DIR/preflight.exp"
PATH="$A08I_BIN" WORK="$A08I_TMP" canon3_awk_preflight "$A08I_OUT" C >"$A08I_DIR/preflight.out" 2>"$A08I_DIR/preflight.err"; A08I_PRE_RC=$?
```

(`WORK` is the A08-i scratch directory, as required; the controlled fixture `PATH` is additionally kept active so the preflight's `mktemp`/`cmp`/`rm` resolve through the fixture wrappers.) A08-i then requires, all folded into its single pass/fail condition: `A08I_PRE_RC != 0`; `cmp -s preflight.err preflight.exp` (byte-exact diagnostic including the terminating newline — never command substitution, which would strip it); `[ ! -s preflight.out ]` (empty stdout); zero `WORK` leftovers after the preflight (`A08I_PRE_LEFT` and the final `A08I_LEFT_AFTER`). `canon3_awk_preflight` was not modified in any way.

### 3.2 Byte-exact ordinary verification through the same wrapper

The former `A08I_ORD=$(printf 'a,b\n' | "$A08I_OUT" -F, '{print $2}' 2>/dev/null)` command-substitution check is replaced by file-based verification:

```sh
printf 'a,b\n' | "$A08I_OUT" -F, '{print $2}' >"$A08I_DIR/ord.out" 2>"$A08I_DIR/ord.err"; A08I_ORD_RC=$?
printf 'b\n' > "$A08I_DIR/ord.exp"
cmp -s "$A08I_DIR/ord.out" "$A08I_DIR/ord.exp"   # stdout is exactly: b + one newline
[ ! -s "$A08I_DIR/ord.err" ]                    # stderr empty; exit status must be 0
```

Capability and ordinary behavior are thus both proven through the **same** generated `$A08I_OUT`.

### 3.3 Defect the new test exposed — one-line shim escaping restoration

The first run of the strengthened harness **failed A08-i** (`pre_rc=0 pre_err_ok=0`, ordinary output correct): the production-generated shim passed the preflight instead of failing it. Root cause, verified by direct experiment: when the previous revision extracted shim generation into `a08b_build_selected_wrapper()`, the probe-rewrite `sed` pattern lost one heredoc escaping level. The feature-head original and the (working) GAP fixture both carry four backslashes before the `n` in the harness source (`RS="\\\\n"` in source text → `RS="\\n"` in the generated wrapper → `sed` matches the literal backslash-`n` and deletes the dynamic-`RS` line). The previous revision's production-function copy carried only two (`RS="\\n"` → `RS="\n"` in the generated wrapper → GNU `sed` reads `\n` as a newline pattern, never matches, probe forwarded unchanged to the real awk). A manual probe experiment confirmed the two behaviors: with the two-backslash generated pattern the probe script prints `OK:canon3-awk-nul-rs` (rc 0, i.e. pass-through); with the four-backslash pattern it exits 7 (dynamic-`RS` line deleted, correct simulated-unsupported behavior).

Correction: restore the four-backslash source pattern in that single line inside `a08b_build_selected_wrapper()` — the same bytes as the feature-head original and the GAP fixture. Nothing else in production code changed: candidate-selection order (harness-resolved `$REAL_AWK` → `original-awk`, `goawk`, `nawk`, `mawk`, `gawk` skipping checked paths → BusyBox only if no native unsupported candidate and applet-gated → deterministic shim), the native-unsupported rule (nonzero preflight + exact diagnostic), the documented TOCTOU limitation, serializer/preflight semantics, `busybox_awk_applet_available()`'s byte-exact contract, and A08-a–A08-h plus the REAL_AWK-only discovery regression are all unchanged. The function architecture is unchanged; the generated shim now does what its own comments and classification label always claimed.

### 3.4 P3 — controlled PATH activated for A08-i2–A08-i6

Each smoke invocation is now structurally:

```sh
PATH="$A08S2/bin" WORK="$A08S2/tmp" busybox_awk_applet_available "$A08S2/bin/busybox" 2>"$A08S2/err"; A08I2_RC=$?
```

(analogously `A08S3`–`A08S6`). The fake BusyBox is still addressed by its explicit fixture path; the helper's `mktemp`/`cmp`/`rm` now resolve through the `a08s_wrap_tools` wrappers, each exec'ing the absolute host executable resolved before the `PATH` restriction; no AWK candidate is exposed by these fixture `PATH`s (busybox + the three wrappers only). Assignment-before-function `PATH`/`WORK` scoping was verified temporary in both dash and bash (restored after the call), so subsequent harness commands (`find`, `cat`, fixture creation) are unaffected. Per-case contracts retained: A08-i2 incorrect stdout rejected; A08-i3 correct stdout + extra newline rejected; A08-i4 correct stdout + stderr with rc 0 rejected; A08-i5 exact stdout + nonzero exit rejected; A08-i6 exact contract accepted; each with expected helper status, empty helper stderr, and zero scratch leftovers.

### 3.5 Pass-through mutation (scratch only — never committed)

Mutation command (run in a disposable scratch copy of the extracted harness): a small Python script (`mutate.py`, scratch only) located the simulated-shim heredoc body inside `a08b_build_selected_wrapper()` (the `# Deterministic compatibility shim (NOT a native unsupported awk binary):` block) and replaced those body lines with a plain pass-through:

```sh
# MUTATION (scratch only, never committed): plain pass-through wrapper;
# simulated classification below deliberately left unchanged.
exec "$_bsw_real" "\$@"
```

leaving the `A08B_KIND="simulated unsupported awk: ..."` classification line untouched. Result of `LC_ALL=C dash re01-harness-v1.3.8.sh` on the mutated copy (`utc=2026-12-29T17:42:50Z`): **exit 1, `RESULT: 540 passed, 1 failed`** — A08-i FAIL with `pre_rc=0 pre_err_ok=0 pre_out_empty=1 ord_ok=1 ord_err_empty=1` (the pass-through wrapper forwards the probe to the real `mawk`, which passes the preflight, so no diagnostic is emitted; ordinary output through it is still exactly `b`). This is precisely the distinguishability P2 required: ordinary invocation alone accepts the mutant; the new preflight assertion rejects it. The mutant copy was not published or committed anywhere.

## 4. Test matrix — actual results

Fenced harness extracted verbatim from the final runbook; the embedded source was verified byte-identical (`cmp`) to the executed file (see §7).

| Invocation (command) | Shell | LC_ALL | RESULT | exit | harness utc |
|---|---|---|---|---|---|
| `dash re01-harness-v1.3.8.sh` | dash 0.5.12-2 | C | **541 passed, 0 failed** | 0 | 2026-12-29T17:43:21Z |
| `bash re01-harness-v1.3.8.sh` | bash 5.2.15-2+b13 | C | **541 passed, 0 failed** | 0 | 2026-12-29T17:43:44Z |
| `LC_ALL=C.utf8 dash re01-harness-v1.3.8.sh` | dash 0.5.12-2 | C.utf8 | **541 passed, 0 failed** | 0 | 2026-12-29T17:44:16Z |
| `LC_ALL=C.utf8 bash re01-harness-v1.3.8.sh` | bash 5.2.15-2+b13 | C.utf8 | **541 passed, 0 failed** | 0 | 2026-12-29T17:44:41Z |

Environment: Debian GNU/Linux 12 (bookworm), kernel `6.1.158+ #1 SMP PREEMPT_DYNAMIC x86_64`; awk = `mawk 1.3.4 20200120` (`/usr/bin/awk` → mawk; **gawk not installed** — `SKIPPED: A08-g-gawk` in every run); `git 2.39.5`; GNU `sed 4.9`; GNU coreutils 9.1; `openssl 3.0.20`; host `BusyBox v1.36.1` with the awk applet compiled in (exercised only as the A08-b native-rejection example; A08-i/i2–i6 use deterministic fakes).

Accounting reconciliation (measured, not hardcoded): **38 distinct static Part N35 assertion sites** (19 AUD-06 + 5 AUD-07 + 14 AUD-08 — counted by `ok "A0x-...` sites in the Part N35 region of the executed harness: 19/5/14). No site was added or removed in this correction; A08-i was strengthened in place. With mawk only, A08-g executes once ⇒ **38 Part N35 executions** ⇒ 503 preserved + 38 = **541 total**, matching every run's `RESULT:` line. The pass-through mutation run (§3.5) reported 540/1 with A08-i the sole failure. In an environment with both gawk and mawk installed the accounting expectation would be 39 executions ⇒ 542 total — **NOT executed here, not claimed**.

**RE-02** (corrected script; runbook §10.6 block unchanged, see §6): **16 passed, 0 failed, exit 0** under both `dash 0.5.12-2` (`utc=2026-12-29T17:45:17Z`) and `bash 5.2.15-2+b13` (`utc=2026-12-29T17:45:18Z`) against the final runbook.

**A08-b on this host (unchanged):** `$REAL_AWK` (mawk) passes the gate; named candidates absent/already-checked; the host BusyBox awk applet exists but fails the actual preflight, so A08-b selects the native BusyBox candidate. A08-i complements this on the simulated branch: the production function builds the shim and the actual preflight rejects that exact generated shim (§3.1) while ordinary AWK through it still works byte-exactly (§3.2).

## 5. Rollback patch — mechanical regeneration & verification

- Preimage: blob `06fac1144eaf587a6ad2487e9742514e3f513a22` (`docs/preview-deployment.md` at PR #17 head `36430a3d...`, 1,017 lines, 67,567 bytes, sha256 `663336add897e20016a07a318d2769ab4be2feaf394b0013a8102ece3a1f8bbf`; re-fetched from the local object store and hash-verified).
- Postimage: this revision's final runbook, git blob **`55a9c0c47288ad22f1cdd0f49b1069fe2ee15a05`** (`index 06fac11..55a9c0c 100644`).
- Generated mechanically only (`git diff` in a disposable repo holding preimage → postimage at `docs/preview-deployment.md`); never hand-edited. **Two independent generations byte-identical**: sha256 **`9b65ae5a098ed66fdc51b2c831088a3c16940c499b79a96ee4e6650acd6b3f42`**, 969,596 bytes, 12,490 lines, exactly **1** hunk (`@@ -1,1017 +1,11482 @@`), path `docs/preview-deployment.md`, mode `100644`.
- Disposable verification repository: `git apply --check` OK → `git apply` → reconstruction byte-identical to the final runbook (`cmp` clean; sha256 `0cfd9ca7...`) → `git apply -R` → preimage restored exactly (blob `06fac11...`, `cmp` clean). A second independent working-copy application of the second generation also reconstructs byte-identically. The patch was copied into the candidate tree only after all checks passed; it was never applied to the actual PR #17 runbook.
- Whitespace note: `git diff --check` over the whole candidate exits 2 with four warnings, all single-space blank context lines (`+ `) embedded in the rollback-patch file itself (`...rollback.patch:7,762,771,960`); the runbook itself is clean (exit 0). Deliberately unfixed — byte-exact mechanical patch output is required.

## 6. Frozen / protected artifacts — verified unchanged

| Artifact / invariant | Status |
|---|---|
| `pr17-phase1-re02-tests.sh` | blob `220ff74d22dacf057889d4dc3f3c3995369d0243` unchanged (sha256 `f3e84fce...`) |
| §10.6 region (`### 10.6` → before `### 10.7`) | sha256 `eb2bf3ac4c76406b0d0576f769040a2db12f9a5c9a1c528a227888c3c91bbab0`, 12,347 bytes — byte-identical before/after |
| Dated execution records #1 (13:41Z WSL), #2 (15:35Z), #3 (16:08Z) | byte-identical spans retained; record #4 (17:43Z) appended |
| `canon3_awk_preflight` | untouched (not weakened or modified) |
| Candidate order / native rule / TOCTOU docs | unchanged (§3.3) |
| `busybox_awk_applet_available()` contract | unchanged |
| Original workspace `/home/user/AI-PHISHING-DETECTOR` | read-only access only; all work in disposable clones |
| PR #18 / PR #17 | untouched (PR #18 remains OPEN/DRAFT at `4c59e0e...`); no comments, reviewers, state, or titles changed |

## 7. Hashes (this revision — all regenerated; do not reuse older values)

- Runbook `remediated-preview-deployment.md`: sha256 **`0cfd9ca7a29fcbe41d81d869968332b9922cf9044089b361c02dc563703c84e3`**, 889,725 bytes, 11,482 lines, git blob `55a9c0c47288ad22f1cdd0f49b1069fe2ee15a05`
- Rollback patch `pr17-phase1-release-identity-rollback.patch`: sha256 **`9b65ae5a098ed66fdc51b2c831088a3c16940c499b79a96ee4e6650acd6b3f42`**, 969,596 bytes, 12,490 lines (1 hunk; `index 06fac11..55a9c0c`)
- Executed/embedded harness: sha256 **`4a6b1a8b7325fac7aead95c453fc882cdfb504edb3571005b11083448e68b654`**, 404,094 bytes, 5,546 lines (embedded ≡ executed, `cmp` verified)
- Correction diff (vs PR #18 head `4c59e0e`): sha256 **`212595dbd3b70eda0b5adc55ade7aef2d8cd0a89f638f24f2c13b98769b9ae79`**, 249,159 bytes, 3,891 lines, exactly 2 paths (`remediated-preview-deployment.md`, `pr17-phase1-release-identity-rollback.patch`)
- RE-02 script: sha256 `f3e84fcee99c32273c4f482afbbd07d99438e4b45064ae66b6d76ad04d63bba3` (blob `220ff74d...`)

The correction diff was additionally verified in a fresh disposable checkout at `4c59e0e`: `git apply --check` and `git apply` succeed (four single-space whitespace warnings as in §5) and both resulting files are byte-identical (`cmp`) to the final runbook and rollback patch above.

## 8. Safety scan

Before packaging, the candidate runbook and correction diff were scanned with credential-pattern searches (private-key headers, `ghp_`/`github_pat_` tokens, cloud key prefixes, chat/API token prefixes, `password=`/`secret=` assignments outside placeholders/examples). No secrets or sensitive evidence were found (no `gitleaks` binary is installed in this environment; the pattern scan is the scan actually performed, and it is reported as such). No local absolute scratch paths from the authoring environment are embedded in the published artifacts (fixture `example.invalid` URLs are pre-existing harness test data). If a future scan finds anything, publication must stop — nothing was found in this revision.

## 9. Residual risks / environment limitations (plainly)

- **gawk absent** (mawk 1.3.4 only) ⇒ A08-g-gawk and the 542-total accounting are **NOT EXECUTED / NOT CLAIMED**.
- **No WSL, no Windows/MSYS2, no PowerShell** in this correction ⇒ no claims for those environments; the 13:41Z WSL record and Windows/MSYS2 RE-02 results remain historical evidence for their earlier revisions and validate nothing about this one.
- **`git 2.38.5` unavailable** (2.39.5 used). Native BSD/macOS utilities: NOT EXECUTED.
- No native unsupported AWK beyond this host's BusyBox v1.36.1 applet case (host-specific). A08-i is a deterministic-fixture regression around the exact production-generated wrapper, not a native-BusyBox integration test; the documented TOCTOU wrapper limitation remains.
- The §3.3 escaping restoration was proven on this host's GNU sed/mawk combination; the pattern bytes are identical to the feature-head original and the GAP fixture, but behavior under other sed implementations was not executed here.

## 10. Exactly what the reviewer gets

- `PR18-busybox-correction.diff` — the two-file source candidate (runbook + regenerated rollback patch) vs PR #18 head `4c59e0e`; applies with `git apply` (4 whitespace warnings noted in §5).
- `PR18-verification-report.md` — this document.
- `SHA256SUMS.txt` — sha256 of the diff and this report.
- `PR18-busybox-independent-review.zip` — exactly those three files; standalone copies byte-identical to the ZIP-embedded ones (`sha256sum -c` passes).

**Bottom line:** P2 is closed by executing the actual production preflight against the exact production-generated shim — byte-exact stderr diagnostic, empty stdout, nonzero exit, clean scratch — alongside byte-exact ordinary output through that same wrapper; the strengthened test immediately exposed (and this revision narrowly fixes) a one-level escaping defect that had made the previous shim probe-transparent, and a pass-through mutant with the simulated label intact now fails A08-i for the preflight reason while its ordinary output stays correct. P3 is closed by activating each smoke fixture's controlled `PATH` for its helper invocation. All four available Debian 12 matrix invocations pass 541/0, RE-02 passes 16/16 under both shells, and the rollback patch regenerates and verifies mechanically. Ready for fresh independent review; published only as updated artifacts on the existing artifact-only branch, with PR #18 and PR #17 untouched.
