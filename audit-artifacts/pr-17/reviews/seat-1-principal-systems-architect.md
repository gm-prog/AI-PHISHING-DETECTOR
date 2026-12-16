# PR #17 Seat 1: Principal Systems Architect Review

## 1. Reviewer / session identity and seat
- **Seat:** 1, Principal Systems Architect.
- **Session identity:** A helpful agent on Arena.ai. This session is a separate, independent review. I make no claim of a distinct underlying model identity.
- **Mode:** Read-only. I edited no files, branches, commits, PRs, settings, provider resources, or deployments. I did not approve, comment on, or merge PR #17. I briefly created a scratch copy of the candidate in the workspace and deleted it; the working tree is clean.

## 2. Evidence integrity attestation

| Check | Expected | Observed | Result |
|---|---|---|---|
| Commit | `edda0d9febdd3e7bf9024a731f0e21189ec1927e` | Fetched `arena/5e922d62-ai-phishing-detector` tip = `edda0d9febdd…` (also confirmed by GitHub API commit lookup) | Match |
| Path | `audit-artifacts/pr-17/remediated-preview-deployment.md` | Same path in commit tree | Match |
| Git blob SHA | `f8907a90f3a9e1cec4674735ac56307cd55989fd` | `f8907a90f3a9e1cec4674735ac56307cd55989fd` (git ls-tree, rev-parse, GitHub contents API) | Match |
| Byte size | `113,189` | `113189` (git cat-file and API `size`) | Match |
| SHA-256 | `35dcbbf88408b84c4a1960949f8ef456790b1092eb4ccdd4d9d57d25cf526995` | Same (`sha256sum` of `git cat-file -p` output) | Match |
| Display lines | 1,562 incl. trailing empty line | 1,561 newline-terminated lines; 1,562 with trailing empty display line | Match |
| Raw GitHub URL | Retrieve via raw | `curl` to `raw.githubusercontent.com` failed at TLS (`SSL_ERROR_SYSCALL`). Content was retrieved from the git object at the fixed commit and cross-checked with the GitHub API. | Raw path unavailable; exact content established via git object + API |

**Retrieval status:** Complete. I read all 1,562 display lines in four chunks (1–400, 401–800, 801–1200, 1201–1562). No summaries, prior reviews, or older revisions were used for the findings below. Repo-fact claims were checked against `main` (`a76a1b5`), the PR #16 feat branch tip `36430a3`, and the candidate commit.

## 3. Scope reviewed
- Full runbook (Sections 1–13), with focus on Sections 2, 4, 5, 6, 7, 8, 9, 10.
- Cross-checks against repository state:
  - `main` (`a76a1b5`): `render.yaml` present; `frontend/vercel.mjs` present; no `vercel.json`/`vercel.ts`; no `ignoreCommand` or `git.deploymentEnabled` in `frontend/`; `.github/workflows/security.yml` has no deploy jobs; `docs/deployment.md` present; **`render.preview.yaml` absent; `docs/preview-deployment.md` absent.**
  - `36430a3` (branch `feat/phase-2-1-preview-infrastructure`): contains `render.preview.yaml` and `docs/preview-deployment.md`. **Not an ancestor of `main` or of `edda0d9`.**
  - `edda0d9`: adds only the audit artifact (1 file, 1,561 insertions).
- The 204-character Ignored Build Step command (Section 8.2 step 6), tested in POSIX `sh` with the runbook's six cases (see Section 5 below).
- Provider documentation claims were **not** re-fetched in this session. I treat them as the document's claims, not verified facts.

## 4. Findings (ordered by severity)

### P1-01 — Blueprint Auto Sync ordering is not achievable as written
- **Section / lines:** §7.2 steps 2–4 (approx. lines 936–983); §7.1 "Creation UI/CLI caveat" (approx. lines 905–912); §2.5 Template D "Pre-sync `status` and `autoSync`" (approx. lines 303–320).
- **Quotation:** step 2 "click deploy/approve"; step 4 "Immediately after the Blueprint exists — and **before any subsequent push** … set **Auto Sync = No**"; §7.1 "Render's documented dashboard Blueprint creation flow ends at **Deploy Blueprint** with no documented pre-deploy Auto Sync toggle."
- **Problem / reproducible scenario:** The runbook needs `autoSync: false` before the initial sync, yet its own creation flow ends at the approval click and it documents no pre-sync toggle. Template D asks for pre-sync `autoSync`, which the operator cannot read before approving. Meanwhile §4.1.4 says `autoSync` is inactive only while `status: created`. So the window between initial-sync approval and step 4 is open. Any push to `main` in that window (for example, a follow-up merge) could auto-sync the Blueprint and create or modify paid resources.
- **Impact:** Unapproved infrastructure changes and paid resource creation on a push, violating the "one-time, scoped" approval model. The approval record cannot be completed as specified.
- **Smallest correction:** Make the required state explicit: (a) freeze pushes to `main` for the Blueprint's source branch until `autoSync: false` is read back; or (b) require that the initial-sync approval be performed only after a verified dashboard or API path sets `autoSync: false`, with the observed pre-approval value recorded in Template D. If no such path exists, mark Section 7.2 `BLOCKED`.
- **Acceptance criterion:** A dated read-back of `GET /v1/blueprints/{id}` shows `autoSync: false` and `status` = expected, and the Template D record contains the pre-approval `autoSync` value as observed (not inferred), before any push to the source branch. No push occurs in the interval.

### P1-02 — The staging contract is not in the merge target, and the document misstates its provenance
- **Section / lines:** §3.1 table, row "Separate Render resources" and "Explicit branch pin" (approx. lines 336–352); §5.1 (approx. line 692: "**`BLOCKED`** if `render.preview.yaml` is not on `main`"); §4.1.5 step 3 (approx. lines 570–573); §13.3 (last table).
- **Quotation:** §3.1 "`render.preview.yaml` (on PR #17 branch `36430a3`)"; §4.1.5 "Record SHA-256 of `docs/preview-deployment.md`"; §5.1 "confirm `render.preview.yaml` and `frontend/vercel.mjs` exist on `main`".
- **Problem / reproducible scenario:**
  1. Check `git cat-file -e edda0d9:render.preview.yaml` → absent.
  2. Check `git cat-file -e a76a1b5:render.preview.yaml` → absent.
  3. `36430a3` is not an ancestor of either.
  4. Thus PR #17 (commit `edda0d9`) does not contain the staging Blueprint, the `branch: main` pin, `autoDeployTrigger: 'off'`, `ipAllowList: []`, or the `docs/preview-deployment.md` the runbook cites. The document nonetheless labels `36430a3` as "PR #17 branch".
  5. Pre-merge Decisions 1–2 can pass on the exact SHA without these artifacts, because they are not required inputs there. Post-merge, §5.1 halts, and no step says how the files reach `main`.
- **Impact:** A reviewer could approve the runbook believing the staging isolation controls are in the reviewed change. The Decision 2 matrix cannot evaluate the staging Render service's branch pin or `autoDeployTrigger`, which the Render-side go/no-go depends on. Operators may then take the `render.preview.yaml` comments as the live contract.
- **Smallest correction:** Correct §3.1 and §13.3 to state that `render.preview.yaml` and `docs/preview-deployment.md` exist only on `36430a3` (feat branch, not PR #17). Add to §4.1.5 an explicit pre-merge check that every file the runbook depends on exists at the reviewed SHA or on the exact Blueprint source branch, or block.
- **Acceptance criterion:** At the reviewed SHA, `git cat-file -e` succeeds for every file cited as a contract (`render.preview.yaml`, `docs/preview-deployment.md`, `frontend/vercel.mjs`), and the document names the branch/PR that carries each one. Any missing file yields a recorded `BLOCKED`.

### P2-01 — Rollback `--force-with-lease` expected value is taken after the audit, not from the audited value
- **Section / lines:** §10.6 steps 1 and 3 (approx. lines 1330–1356).
- **Quotation:** "`expected=\"$(git rev-parse --verify refs/remotes/origin/staging)\"`" after "`git fetch origin`".
- **Problem:** The audit in step 1 is run against the matrix at time T. The lease value is then taken from a fetch at T+δ. If `origin/staging` moved during δ, the lease accepts the new value without it being audited.
- **Impact:** A staging-branch move could land unreviewed during a rollback.
- **Smallest correction:** Record the audited `origin/staging` SHA in the Section 8.3 evidence and require that the lease equal that value; if `git rev-parse` differs, stop with `BLOCKED`.
- **Acceptance criterion:** Push is refused unless `origin/staging` equals the SHA recorded in the Section 8.3 audit.

### P2-02 — Containment field names are inconsistent between `autoDeploy` and `autoDeployTrigger`
- **Section / lines:** §10.2 step 3 (approx. line 1224 "`autoDeploy: \"no\"`"); §10.3 (approx. line 1281 "`autoDeployTrigger: 'off'`"); §10.5 (approx. lines 1318–1319); §4.1.3 (approx. lines 466–468).
- **Problem:** The runbook uses two different controls for Render auto-deploy without saying they are the same setting or how each is read back. A containment operator could PATCH `autoDeploy: "no"` and believe `autoDeployTrigger: 'off'` is satisfied, or the reverse.
- **Smallest correction:** State one authoritative field per check, the read-back endpoint, and the expected value after containment. Mark the unverified mapping as an unresolved question until confirmed live.
- **Acceptance criterion:** Containment record shows both fields read back by `GET /v1/services/{id}` with the expected values.

### P2-03 — First-deployment handling is contradictory when Git linking creates no deployment
- **Section / lines:** §6.2 step 7 (approx. lines 831–844); §6.2 step 8 (approx. lines 853–866); §8.4 step 3 (approx. lines 1149–1166).
- **Problem:** Step 7 says that if linking created no deployment, "the very next deployment … will still be Production (consume it fail-closed…)". It also says deployment #1 "is canceled if a preview-only Ignored Build Step is already active". But the Ignored Build Step is set only in step 8, after step 7. No step triggers deployment #1 deliberately. Section 8.4 then expects a Ready Preview from the `staging` push, which under the document's own first-deployment rule may be Production-classified.
- **Tabletop (Git linking creates no deployment):** The operator reaches §8.4 without a consumed first deployment. The push either builds as Production with no `SENTINEL_*` variables (fails closed in `vercel.mjs`) or is canceled. Neither yields the Preview the runbook expects, and the step has no defined stop.
- **Impact:** Ambiguous state; a Production-classified record may exist without an intended protection check. Protection is ordered first, which limits exposure.
- **Smallest correction:** Add an explicit state: if no deployment exists after linking, stop and record `BLOCKED` until deployment #1 is deliberately created under the protected configuration, and only then proceed to step 8.
- **Acceptance criterion:** Before §8.1, the record shows exactly one retained first deployment with a recorded classification, and no deployment exists that was created before protection read-back.

### P2-04 — Resume and recovery after a partial provisioning stop is not defined
- **Section / lines:** §6.2 step 1 failure outcome and §6.3 (approx. lines 766–768, 1000–1010 region); §7.2 (no resume rule).
- **Tabletop (provisioning halts after project creation but before protection read-back):** The project exists, unlinked, with zero deployments. Step 1's failure outcome says `BLOCKED`, but there is no instruction for the next attempt. Re-running `POST /v11/projects` with the same name would fail on name collision, and the document does not say whether to adopt, delete, or rename. Re-running in the dashboard risks the import flow the runbook forbids.
- **Impact:** Operators may improvise, which could produce an unprotected linked project.
- **Smallest correction:** Add a resume procedure per stage: detect existing project by ID, read back protection, and resume at the first unverified step. Forbid dashboard import on resume.
- **Acceptance criterion:** A resumed run records the pre-existing project ID and reaches the same read-back state as a clean run, with no second `POST`.

### P2-05 — Rotation of `SENTINEL_PROXY_SHARED_SECRET` is not defined
- **Section / lines:** §7.2 step 1; §10 (no rotation subsection); §12 item 10.
- **Problem:** Rotation requires coordinated changes on Render, Vercel Preview scope, and a Render redeploy. There is no procedure, no ordering, and no mismatch-window handling. The document notes only that a mismatch yields `403`.
- **Impact:** During an emergency rotation an operator could create a window where the proxy fails or old values remain active.
- **Smallest correction:** Add a rotation procedure with ordering, read-back, and a `BLOCKED` condition for any mismatch.
- **Acceptance criterion:** Post-rotation Check 4 passes and the old value is confirmed unused.

### P2-06 — Path A / Path B labels are overloaded across Vercel and Render
- **Section / lines:** §5.2 (approx. lines 701–714); §8.2 (approx. line 1022 "Under **Vercel Path B**"); §1.2 `NOT APPLICABLE` example.
- **Problem:** "Path A/B" is defined per provider in §5.2 but reused in §8.2 and §8.3 without provider qualification. Also, the staging Vercel project created in §6 is itself a Vercel project, and the document does not say whether it is excluded from the Vercel "production project" count taken before creation.
- **Impact:** Path B could be applied to a Vercel scope that still has a production project, skipping the guard.
- **Smallest correction:** Use `Vercel-Path-A/B` and `Render-Path-A/B` consistently. Specify that the Vercel count is taken before §6 step 1 and excludes only the staging project by ID.
- **Acceptance criterion:** Each Section 8 gate names its provider path, and the pre-creation inventory record shows zero or more production projects by ID.

### P2-07 — Production Vercel Ignored Build Step claims are not read back
- **Section / lines:** §8.2 step 5 table, row "Only build production" (approx. line 1048 region); §8.2 step 7 (approx. lines 1075–1085).
- **Problem:** The table says the "Only build production" preset "already cancels all Preview builds, including both names" and requires no change. That is a platform-behavior claim the runbook does not verify. The guard's correctness also depends on `autoExposeSystemEnvs` being true, which the document already requires.
- **Impact:** A `staging` build could proceed if the preset behaves differently than assumed.
- **Smallest correction:** Require a live `staging` push test result on the production project (canceled, or deduplicated) before accepting any non-custom preset as equivalent.
- **Acceptance criterion:** Section 8.3 post-push record shows a canceled or deduplicated production record for `staging`, not an assumption.

### P3-01 — PowerShell secret generator prints the secret to the console
- **Section / lines:** §7.2 step 1 `[PowerShell]` block (approx. lines 930–934).
- **Problem:** The `($bytes | …) -join ''` expression is written to output, not assigned to a variable, so the secret appears on screen and in transcripts. This contradicts "do not print to logs/history."
- **Smallest correction:** Assign the value to a variable and clear it after entry.
- **Acceptance criterion:** The PowerShell snippet produces no printed output.

### P3-02 — Teardown order and `staging` Git ref
- **Section / lines:** §11.3 (approx. lines 1436–1450).
- **Problem:** Deleting the Blueprint first may detach or leave resources depending on the provider. The `staging` branch in the repository is not addressed.
- **Smallest correction:** Specify the deletion order, confirm each resource's removal by read-back, and state whether the `staging` branch is deleted or kept.
- **Acceptance criterion:** Post-teardown inventory shows zero staging resources and the Git ref decision is recorded.

### P3-03 — "Path" terminology and Section 5 status
- Covered by P2-06. Also, Section 5's checklist items reference "PR #17 is merged … `[Git]`", which is confirmed by merge state, not by this review.

## 5. Tabletop tests performed and outcomes

| Scenario | Outcome | Notes |
|---|---|---|
| Provider inventory incomplete or workspace inaccessible | **Pass** | §2.4, §4.1.1, and Template A treat inaccessible scopes as `BLOCKED`. |
| No merge-triggered deployment found | **Pass** | §4.3 allows verified `NOT APPLICABLE`, backed by the Decision 2 matrix and zero-resource proof. |
| Git linking creates no deployment | **Fail (P2-03)** | Sequence is ambiguous; no defined stop before §8.4. |
| First deployment created but fails or is canceled | **Pass with caveat** | §6.2 step 7 and §12 say retain the record and never delete all deployments. Caveat: first-deployment semantics are unverified live. |
| Staging push affects an unexpected provider resource | **Pass** | §8.3 go/no-go covers all rows; a `BLOCKED` cell stops the push. |
| Rollback target has incompatible DB revision | **Pass with caveat** | §10.4 blocks rollback and requires forward fix. Caveat: "forward fix" and "separately approved DB recovery plan" are undefined; P2-02 applies to any Render redeploy because `preDeployCommand` reruns Alembic (unverified). |
| Provisioning halts midway and must safely resume | **Fail (P2-04)** | No resume procedure. |

**Command verification (Section 8.2 step 6), performed in POSIX `sh`:**
- Length: `204` characters (matches). API max `256` (per document; not re-verified live).
- Exit codes: unset `0`, empty `0`, `staging` `0`, placeholder `0`, `main` `1`, `feature/test` `1`. These match the runbook's expected `0, 0, 0, 0, 1, 1`.
- Other behavior, which the document accepts: an empty ref cancels all builds, including `main`. This is an acknowledged availability risk (§8.2 step 7).

## 6. Unresolved questions and residual risks
1. **Render Auto Sync default and pre-approval toggle:** Can `autoSync` be read or set before initial-sync approval? Dashboard behavior is unverified (P1-01).
2. **Vercel first-deployment semantics and `ssoProtection` on creation:** The document's claims come from Vercel docs; I did not fetch them. Needs live read-back.
3. **Render rollback and `preDeployCommand`:** Does a rollback rerun `alembic upgrade head`? Unverified.
4. **Render `autoDeploy` vs `autoDeployTrigger` mapping:** Unverified (P2-02).
5. **Provider documentation dates:** Several citations are dated `2026-12-16` or `2026-12-14`. I did not re-verify them.
6. **Missing organizational policy:** Storage location, naming, retention, and any TTL are not defined (§2.1, §2.3). Remains `BLOCKED` until owners designate them.
7. **Raw GitHub retrieval** failed at TLS; content was established via git and API. Re-attempt raw access if the reviewer requires that channel.

## 7. Verdict

**`FAIL`**

Reasons:
- P1-01 (Blueprint Auto Sync ordering) is a fundamentally unsafe sequence that the runbook cannot satisfy as written.
- P1-02 (staging contract not in the merge target, and misstated provenance) undermines the pre-merge gate.
- Two tabletop scenarios fail (P2-03, P2-04).

This verdict is scoped to the architecture and sequencing of this runbook. A `PASS` would not approve the entire runbook, and this `FAIL` does not evaluate Vercel, Render, or security areas outside that scope.
