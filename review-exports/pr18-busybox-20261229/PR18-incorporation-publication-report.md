# PR #18 — Incorporation patch publication report

**Repository:** `https://github.com/gm-prog/AI-PHISHING-DETECTOR.git`
**Publication date (UTC):** 2026-12-29
**Artifact-only branch:** `review/pr18-busybox-artifacts-20261229`
**Pre-publication artifact HEAD:** `1b7f68d8589730c03b8aab6ddac6cacd8f7cbe50`
**Artifact directory:** `review-exports/pr18-busybox-20261229/`

This publication places the exact source patch for the locally incorporated
PR #18 correction and this report on the existing artifact-only branch for
independent inspection. It is a review-artifact publication only.

## Local source commit being published

- Commit: `ce58218fda2f1589c66f785cba8486c02a42c3fd`
- Sole parent: `4c59e0e41ad2d00d83c5a14fa054111b83daa5f9`
- Subject: `audit(pr18): incorporate accepted BusyBox shim correction`
- Author: `Arena Agent <arena-agent@users.noreply.github.com>`
- Committer: `Arena Agent <arena-agent@users.noreply.github.com>`
- Author/committer date: `2026-12-29T18:23:53+00:00`
- Worktree status at generation: clean (verified after the commit)

## Patch

Generation command (run in the verified disposable clone, no hand editing):

```sh
git diff --binary --full-index --no-ext-diff \
  4c59e0e41ad2d00d83c5a14fa054111b83daa5f9 \
  ce58218fda2f1589c66f785cba8486c02a42c3fd -- \
  audit-artifacts/pr-17/phase-1/remediated-preview-deployment.md \
  audit-artifacts/pr-17/phase-1/pr17-phase1-release-identity-rollback.patch \
  > PR18-incorporation-from-4c59e0e-to-ce58218.patch
```

The patch contains exactly these two paths and no binary payloads:

1. `audit-artifacts/pr-17/phase-1/remediated-preview-deployment.md`
2. `audit-artifacts/pr-17/phase-1/pr17-phase1-release-identity-rollback.patch`

- Patch SHA-256: `6be756c0c6fd795ab7eaccd7fb127f2ab3336e1e1749cf05161274b6d223a533`
- Patch size: 249,291 bytes
- Patch lines: 3,891

Note on format: because this patch was generated with `--full-index` as
specified for this publication, its two `index` lines carry full 40-character
blob IDs. Apart from those two index lines, its hunks are identical to the
previously accepted correction diff
(`212595dbd3b70eda0b5adc55ade7aef2d8cd0a89f638f24f2c13b98769b9ae79`, abbreviated
index lines). No source content differs.

## Independent validation (second fresh clone, before publication)

In a second fresh disposable clone checked out cleanly at exactly
`4c59e0e41ad2d00d83c5a14fa054111b83daa5f9`:

1. `git apply --check` on the generated patch: passed (exit 0; four known
   single-space whitespace warnings, see below).
2. `git apply`: succeeded; exactly the two authorized paths modified.
3. Resulting files reproduced exactly:
   - Runbook SHA-256 `0cfd9ca7a29fcbe41d81d869968332b9922cf9044089b361c02dc563703c84e3`,
     Git blob `55a9c0c47288ad22f1cdd0f49b1069fe2ee15a05`
   - Rollback patch SHA-256 `9b65ae5a098ed66fdc51b2c831088a3c16940c499b79a96ee4e6650acd6b3f42`,
     Git blob `57197785da4c616ba29d4686458fc4f51bbd0704`
4. Frozen RE-02 script in the validated tree: blob
   `220ff74d22dacf057889d4dc3f3c3995369d0243`, unchanged.
5. In a separate disposable copy, `git apply -R` restored the original two
   feature-head files byte-for-byte (runbook blob `a8b8df36…`, rollback-patch
   blob `c07363a9…`; working tree clean afterwards).

Final candidate blobs at the local source commit:

| Path | SHA-256 | Git blob |
|---|---|---|
| `remediated-preview-deployment.md` | `0cfd9ca7a29fcbe41d81d869968332b9922cf9044089b361c02dc563703c84e3` | `55a9c0c47288ad22f1cdd0f49b1069fe2ee15a05` |
| `pr17-phase1-release-identity-rollback.patch` | `9b65ae5a098ed66fdc51b2c831088a3c16940c499b79a96ee4e6650acd6b3f42` | `57197785da4c616ba29d4686458fc4f51bbd0704` |
| `pr17-phase1-re02-tests.sh` (frozen) | `f3e84fcee99c32273c4f482afbbd07d99438e4b45064ae66b6d76ad04d63bba3` | `220ff74d22dacf057889d4dc3f3c3995369d0243` |

## Previously reported execution evidence (incorporation run — not rerun here)

The following results were captured during the incorporation run and are
carried forward as previously reported evidence. They were **not** rerun
during this publication-only task:

- Complete embedded harness (`4a6b1a8b7325fac7aead95c453fc882cdfb504edb3571005b11083448e68b654`,
  5,546 lines, 404,094 bytes) extracted verbatim and verified byte-identical
  to the embedded source.
- Debian 12 / mawk-only matrix: **541 passed, 0 failed, exit 0** for each of
  `LC_ALL=C dash`, `LC_ALL=C bash`, `LC_ALL=C.utf8 dash`, and
  `LC_ALL=C.utf8 bash` invocations of `re01-harness-v1.3.8.sh`.
- RE-02: **16/16, exit 0** under both dash and bash.
- Accounting: 38 static Part N35 sites (19 AUD-06 + 5 AUD-07 + 14 AUD-08),
  38 mawk-only executions, 503 preserved assertions, 541 total.
- Pass-through mutation (scratch copy only): plain pass-through shim with
  simulated classification preserved produced **540 passed, 1 failed**,
  with A08-i the sole failure (`pre_rc=0`, ordinary output still correct).

## Environment limitations

In the incorporation run: gawk was absent (`A08-g-gawk` skipped; no
gawk-inclusive 542 total is claimed), and there was no WSL, Windows/MSYS2,
PowerShell, Git 2.38.5, or native BSD/macOS execution. Earlier WSL/Windows
records remain historical for their respective revisions.

## Whitespace warnings (intentionally preserved)

Applying this patch emits four warnings of the form
`trailing whitespace` on single-space blank lines, and
`git diff --check` over the validated tree reports the same four warnings
inside the regenerated rollback-patch file (its lines 7, 762, 771, 960).
Each flagged line is the single-space content `+ ` required for byte-exact
reconstruction of the audited runbook/rollback patch. They were deliberately
not normalized or trimmed; doing so would change the audited bytes.

## Publication scope

This publication adds only review artifacts to the existing artifact-only
branch. It does **not** update PR #18, does **not** update PR #17, does not
push to PR #18's feature branch, and does not change `main`. PR #18 remains
OPEN/DRAFT at `4c59e0e41ad2d00d83c5a14fa054111b83daa5f9` and PR #17 remains
OPEN/DRAFT at `36430a3de39f7782e51af525ffa83ac811b9f500` as of preflight.

## Direct GitHub URLs (resolve to this publication commit on the artifact branch)

- Patch file: https://github.com/gm-prog/AI-PHISHING-DETECTOR/blob/review/pr18-busybox-artifacts-20261229/review-exports/pr18-busybox-20261229/PR18-incorporation-from-4c59e0e-to-ce58218.patch
- This report: https://github.com/gm-prog/AI-PHISHING-DETECTOR/blob/review/pr18-busybox-artifacts-20261229/review-exports/pr18-busybox-20261229/PR18-incorporation-publication-report.md
- Checksum manifest: https://github.com/gm-prog/AI-PHISHING-DETECTOR/blob/review/pr18-busybox-artifacts-20261229/review-exports/pr18-busybox-20261229/PR18-incorporation-SHA256SUMS.txt
- Artifact directory at branch head: https://github.com/gm-prog/AI-PHISHING-DETECTOR/tree/review/pr18-busybox-artifacts-20261229/review-exports/pr18-busybox-20261229
- Publication commit: the single new commit on
  `review/pr18-busybox-artifacts-20261229` whose parent is
  `1b7f68d8589730c03b8aab6ddac6cacd8f7cbe50` (branch URL above resolves to
  that commit and its tree; the exact commit SHA is reported to the owner
  with the publication result).
