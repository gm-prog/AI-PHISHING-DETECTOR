# PR #18 — Independent-review BusyBox AWK applet-detection correction: Verification report (rebuild export)

**Date:** 2026-12-29 · **Environment:** Debian GNU/Linux 12 (bookworm), kernel `6.1.158+` `x86_64` · **Scope:** local artifacts only — **no publication, no push, no PR action, no merge, no Ready for review**.
**Rebuild note:** the sandbox's `/tmp` was wiped between sessions; the earlier build's artifacts were lost. Everything was rebuilt from a fresh clone of the same repository at the same PR #18 head (`4c59e0e`). Byte-identical reproduction of the previous build was impossible (the runbook embeds run-specific UTC timestamps), so this export carries **new** SHA-256 values; the Git state and the two changed paths are the same as in the finished implementation.

## Verdict

**PASS — IMPLEMENTATION READY FOR INDEPENDENT REVIEW**

---

## 1. Preflight (all confirmed before any edit)

- Isolated disposable clone `/tmp/sentinel-pr18-busybox` (remote `gm-prog/AI-PHISHING-DETECTOR`), detached at the PR #18 head **`4c59e0e41ad2d00d83c5a14fa054111b83daa5f9`**. The user's own worktree `/home/user/AI-PHISHING-DETECTOR` was not opened for implementation work (read-only `git status`/`gh pr view` only).
- PR #18 is OPEN / DRAFT, base `main` (`a76a1b5a73b7eb21241e7a5c5df9d71e03003c51`), head `4c59e0e` — **unchanged** by this work (verified again after the rebuild: OPEN, `isDraft=true`, `headRefOid=4c59e0e…`).
- Baseline artifact hashes (fresh clone, pre-edit): `remediated-preview-deployment.md` = `de3c716bb632811a3daccd7f1f18565320da433c01bf3dc5b9eb41330ee1c6ec`; `pr17-phase1-release-identity-rollback.patch` = `8c81e758dc565d72baa8f96b4ad55af6ad7dece33e4e4280ce4bce2baff5ceba`; RE-02 blob `220ff74d22dacf057889d4dc3f3c3995369d0243` (file sha256 `f3e84fcee99c32273c4f482afbbd07d99438e4b45064ae66b6d76ad04d63bba3`).
- §10.6 frozen block sha256 `eb2bf3ac4c76406b0d0576f769040a2db12f9a5c9a1c528a227888c3c91bbab0` (12,347 B) — **byte-identical after all edits** (re-verified on the final file).
- Environment: NO WSL, NO Windows/MSYS2, NO PowerShell, **gawk NOT installed** (`A08-g-gawk` SKIPs every run), git `2.39.5-0+deb12u3` only (git 2.38.5 unavailable).

## 2. Files changed (exactly two tracked paths)

```
 M audit-artifacts/pr-17/phase-1/remediated-preview-deployment.md
 M audit-artifacts/pr-17/phase-1/pr17-phase1-release-identity-rollback.patch
```

`git diff --name-only HEAD` returns exactly these two paths. `git diff --stat HEAD`: 540 insertions(+), 78 deletions(−) — runbook 301 changed lines, patch 317.

## 3. Implementation — A08-b fix

In the fenced `sh` harness (embedded in the runbook):

1. **`busybox_awk_applet_available()`** — reusable BusyBox applet-availability check. Resolves the busybox executable (fails if not `-x`), runs its awk applet as `busybox awk 'BEGIN { print "A08B_BUSYBOX_AWK_PRESENT" }' </dev/null` inside a `mktemp -d` scratch under `$WORK/bb-awk-applet.XXXXXX`, and requires: exit 0, stdout **exactly** `A08B_BUSYBOX_AWK_PRESENT`, **stderr empty**; scratch always removed (`rm -rf`). POSIX `sh`, no GNU-specific features.
2. **`a08b_consider_busybox()`** — called only after native candidates are exhausted. Requires `command -v busybox`, then the applet check; only a busybox whose awk applet EXISTS and runs is wrapped (`$N35/bin-busybox-awk/awk` → `exec "$REAL_BUSYBOX" awk "$@"`) and passed to the **actual** `canon3_awk_preflight`. The wrapper is accepted as native unsupported ONLY when preflight returns **nonzero with exactly** `ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported`. Missing applet / unavailable exe / any other failure ⇒ rejected, never classified as unsupported capability.
3. **`a08b_select()`** — candidate selection in the mandated order: (1) harness-resolved `$REAL_AWK` through `canon3_awk_preflight`; (2) installed named candidates `original-awk`, `goawk`, `nawk`, `mawk`, `gawk` (resolved paths already checked are skipped); (3) **no native unsupported candidate identified ⇒ BusyBox considered, and only after the applet check**; (4) else the documented deterministic compatibility shim (labeled simulated). Unsupported-capability classification requires the actual preflight to return nonzero with the exact `ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported` diagnostic.
4. **Native-vs-simulated labelling** preserved; fixtures labelled deterministic scaffolding; `canon3_awk_preflight` never weakened; no arbitrary AWK failure is treated as unsupported.
5. A08-a…A08-h preserved (no removal/reorder/weakening; the A08-b pass message was refreshed to reflect `command -v`-resolved discovery, no assertion semantics changed).

## 4. A08-i — new deterministic regression (works WITHOUT host BusyBox)

- Deterministic **fake** BusyBox v1.36.1-style multi-call binary **compiled WITHOUT the awk applet**: every applet invocation prints `fakesys/busybox: applet not found` to stderr, exits 127, stdout empty. Lives on a **controlled `PATH`** exposing only the fake plus `mktemp`/`cmp`/`rm` wrappers (no `awk`, no `original-awk`/`goawk`/`nawk`/`mawk`/`gawk`). Host BusyBox not used; labelled test scaffolding, not a native unsupported-AWK test.
- Exercises the **actual** selection logic:
  - fake resolved via `command -v busybox` in the controlled PATH;
  - applet invocation fails (rc=127, stdout empty, stderr diagnostic);
  - `busybox_awk_applet_available()` rejects it (rc≠0);
  - `a08b_consider_busybox()` rejects it (rc≠0), never classifies it as native unsupported AWK;
  - `a08b_select()` returns 1 → **compatibility shim selected**;
  - ordinary awk through the selected fixture works (`-F, '{print $2}'` → `b`);
  - preflight scratch leftovers = **0**.
- **Result: PASS** in all four full-harness runs.

## 5. REAL_AWK discovery regression (strengthened, still isolated)

The A08-b isolated REAL_AWK-only regression now resolves the fixture `awk` via `command -v awk` **inside the controlled fixture PATH** and passes the **resolved path** into the actual discovery function (never a hard-coded path); the fixture exposes only the unsupported `awk` wrapper + `mktemp`/`cmp`/`rm`; the named candidates and `busybox` are confirmed absent from the fixture PATH (`unexpected=` empty); the resolved candidate is selected as native (not simulated); ordinary invocation intact. PASS (all four runs).

## 6. Test matrix — results

Fenced harness extracted verbatim from the updated runbook; **embedded source is byte-identical (`cmp`, sha256 `694be46b40c5a5a13a0f472fa5052096f08e8d7080e4791614c7f6d4e0e01d4d`, 5,317 lines, 391,670 B) to the executed file.**

| Invocation | Shell | LC_ALL | RESULT | exit |
|---|---|---|---|---|
| `dash re01-harness-v1.3.8.sh` (utc=2026-12-29T15:35:02Z) | dash 0.5.12-2 | C | **536 passed, 0 failed** | 0 |
| `bash re01-harness-v1.3.8.sh` (utc=2026-12-29T15:35:25Z) | bash 5.2.15-2+b13 | C | **536 passed, 0 failed** | 0 |
| `LC_ALL=C.utf8 dash re01-harness-v1.3.8.sh` (utc=2026-12-29T15:35:54Z) | dash 0.5.12-2 | C.utf8 | **536 passed, 0 failed** | 0 |
| `LC_ALL=C.utf8 bash re01-harness-v1.3.8.sh` (utc=2026-12-29T15:36:15Z) | bash 5.2.15-2+b13 | C.utf8 | **536 passed, 0 failed** | 0 |

Accounting (reconciled from ACTUAL output; guidance ≈537/34, not hardcoded):

- Part N35 static assertion sites: **33** (19 AUD-06 + 5 AUD-07 + **9** AUD-08 = A08-a…A08-i) — verified by counting `ok "A0*"` occurrences in the Part N35 region (pristine: 32 = 19+5+8; with the fix: 33 = 19+5+9).
- A08-g loop executed for **mawk only** (gawk absent; `SKIPPED: A08-g-gawk` in every run) ⇒ Part N35 executions = **33** ⇒ 503 + 33 = **536 total** (matches ACTUAL output).
- Both gawk+mawk present ⇒ A08-g twice ⇒ 34 executions ⇒ **537 total** — *expected guidance only, NOT executed, NOT claimed.*
- **A08-b on this host:** `$REAL_AWK` (`/usr/bin/awk` → mawk 1.3.4) **passed** the capability gate; `original-awk`/`goawk`/`nawk`/`gawk` absent; `/usr/bin/mawk` already-checked; host **BusyBox v1.36.1 (awk applet compiled in) FAILS the actual canon3 gate** ⇒ A08-b selected the native unsupported candidate `busybox awk applet (wrapper -> /usr/bin/busybox awk)` (pass-through fixture exercised end-to-end; label "native", not simulated). Host-specific fact.
- **RE-02** (corrected script, §10.6 block unchanged, file sha256 `f3e84fcee99c32273c4f482afbbd07d99438e4b45064ae66b6d76ad04d63bba3`, blob `220ff74d…` frozen): **16 passed, 0 failed, exit 0** under both `dash 0.5.12-2` and `bash 5.2.15-2+b13` on the final runbook.
- **Historical evidence records:** byte-identical to PR #18 HEAD (13:41Z WSL record span compare = true; 3,314 B). The runbook carries a *new, separate* dated execution record (UTC 2026-12-29T15:35Z, "rebuild export").
- WSL / MSYS2 / gawk / git 2.38.5 / native BSD/macOS: **NOT EXECUTED, NOT CLAIMED** (vs the historical WSL record, which describes the pre-A08-i harness).

## 7. Rollback patch — regeneration & verification

- Preimage blob: `06fac1144eaf587a6ad2487e9742514e3f513a22` (`docs/preview-deployment.md`, 67,567 B; re-fetched from the GitHub blob API; `git hash-object` = `06fac114…`).
- Postimage (this revision): git blob **`bf316a78ec15122f941b2f5b027774bdafb3b349`** (`index 06fac11..bf316a7 100644`).
- **Two independent generations are byte-identical**: sha256 **`bd8b4c9cf08772cbc5bfefd6911ef1da072692f0577e01c126651f8a925255fd`**, 937,141 B, 11,964 lines, exactly **1** `@@` hunk (`@@ -1,1017 +1,10956 @@`).
- Disposable verification repository (never the real PR #17 artifact): `git apply --check` OK → `git apply` → result **byte-identical** to the final runbook (sha256 `129a90d567bc8d3aa79d178a1ea0b7c8f2be49b0cb546bb683952ff00d5a15de`, blob `bf316a78…`) → `git apply -R` → **preimage restored exactly** (blob id returns to `06fac114…`). Also applied outside a repo-init directory (plain `git apply`) with the same byte-identical result.
- The patch is scoped to `docs/preview-deployment.md` only; path/mode/preimage/postimage/hunk counts correct.
- Patch copied into the repo only after the above passed.

## 8. Frozen / protected artifacts — verified unchanged

| Artifact / invariant | Status |
|---|---|
| `pr17-phase1-re02-tests.sh` | blob `220ff74d22dacf057889d4dc3f3c3995369d0243` unchanged |
| §10.6 POSIX rollback block | sha256 `eb2bf3ac4c76406b0d0576f769040a2db12f9a5c9a1c528a227888c3c91bbab0` — byte-identical |
| Historical execution records (incl. 13:41Z WSL record) | byte-identical (span-compare verified) |
| A08-a…A08-h | preserved (no removal/reorder/weakening) |
| `/home/user/AI-PHISHING-DETECTOR` tracked files | untouched by implementation (read-only `git status` only) |
| Publication (push/PR/merge/Ready/comments) | **none performed**; PR #18 stays at `4c59e0e` |

## 9. New hashes (this rebuilt export)

- Runbook `remediated-preview-deployment.md`: sha256 **`129a90d567bc8d3aa79d178a1ea0b7c8f2be49b0cb546bb683952ff00d5a15de`**, 857,796 B, 10,956 lines, git blob `bf316a78ec15122f941b2f5b027774bdafb3b349`
- Rollback patch `pr17-phase1-release-identity-rollback.patch`: sha256 **`bd8b4c9cf08772cbc5bfefd6911ef1da072692f0577e01c126651f8a925255fd`**, 937,141 B, 11,964 lines (1 hunk; `index 06fac11..bf316a7`)
- Executed/embedded harness: sha256 **`694be46b40c5a5a13a0f472fa5052096f08e8d7080e4791614c7f6d4e0e01d4d`**, 391,670 B, 5,317 lines (embedded ≡ executed, sha match and `cmp` equal)
- Preimage `docs/preview-deployment.md`: blob `06fac1144eaf587a6ad2487e9742514e3f513a22`, 67,567 B
- `git diff --check`: **exit 2** — four warnings, all `pr17-phase1-release-identity-rollback.patch:<7|751|760|937>: trailing whitespace` where the offending lines are single-space blank context lines introduced by standard git diff context encoding (the `.patch` file embeds the runbook's diff); the runbook itself passes `git diff --check` clean (exit 0). Left unfixed deliberately (read-only packaging; altering bytes would invalidate the verified patch).

## 10. git diff summary (vs PR #18 head `4c59e0e`)

```
 audit-artifacts/pr-17/phase-1/remediated-preview-deployment.md | 301 +++-
 audit-artifacts/pr-17/phase-1/pr17-phase1-release-identity-rollback.patch | 317 ++-
 2 files changed, 540 insertions(+), 78 deletions(-)
```
Only the two permitted paths are modified; the diff is inspectable in the clone (`git -C /tmp/sentinel-pr18-busybox diff HEAD`). No commit was made; nothing was pushed; PR #18 is unaffected.

## 11. Environment limitations / NOT EXECUTED (plainly)

- **gawk absent** (mawk 1.3.4 only) ⇒ 537-total scenario and A08-g-gawk results **NOT EXECUTED / NOT CLAIMED**.
- **No WSL** ⇒ the WSL record in the runbook is historical for the pre-A08-i harness and does not validate this revision; **no new WSL claim**.
- **No Windows / MSYS2 / PowerShell** ⇒ RE-02 16/16 is claimed for **Debian bookworm dash & bash only**; **no MSYS2 N35 claim of any kind**.
- **git 2.38.5** not available (2.39.5 used).
- Native BSD/macOS utilities: **NOT EXECUTED**; no BSD/macOS claim.
- Host BusyBox result is host-specific; A08-i is a fixture test, not a native BusyBox integration test.
- All runs are `FIXTURE_ONLY`; live GitHub configuration (branch protection, required checks, merge queue) remains **unverified**.

## 12. Checks NOT performed

WSL/MSYS2/PowerShell execution; gawk execution; git 2.38.5; native BSD/macOS; native unsupported-AWK beyond the host BusyBox case; concurrency/TOCTOU verification of the wrapper (documented limitation stands); publication acts; review-comment resolution; application to the real PR #17 artifacts; changes outside the two named paths.

## 13. How to inspect / reproduce

1. `git -C /tmp/sentinel-pr18-busybox status --short` → exactly the two paths.
2. `git -C /tmp/sentinel-pr18-busybox diff HEAD` → full inspectable diff.
3. Extract the fenced `sh` block from the updated runbook → sha256 == `694be46b…`; run with `dash`/`bash` → `RESULT: 536 passed, 0 failed`.
4. `sh audit-artifacts/pr-17/phase-1/pr17-phase1-re02-tests.sh <abs path to runbook>` → `RESULT: 16 passed, 0 failed` (same for `bash`).
5. Apply `pr17-phase1-release-identity-rollback.patch` to the `06fac11` preimage → byte-identical reconstruction of the updated runbook; `git apply -R` restores the preimage exactly.

**Bottom line:** implementation, deterministic regression (A08-i), strengthened REAL_AWK discovery regression, full available test matrix, dated runbook execution record, and mechanical rollback-patch regeneration + disposable verification are complete and internally consistent. Nothing was published; the implementation remains uncommitted in the disposable clone.
