# SENTINEL AI PR #17 — Seat 5: QA / Independent Auditor Review Report

## 1. Reviewer / session identity and assigned seat

- **Assigned seat:** Seat 5 — QA / Independent Auditor (black-box review of the deployment runbook candidate).
- **Session:** Arena Agent Mode session working on branch `arena/adfe77d7-ai-phishing-detector` (base `a76a1b5`). This is the same assistant system as the rest of the session; no distinct underlying model identity is claimed for this seat.
- **Review posture:** Read-only. No files, branches, commits, PRs, GitHub settings, or provider resources were edited; no comment, approval, or merge action was taken on PR #17. Evidence gathering used `git fetch` (remote-tracking refs only), `git show` to a `/tmp` extraction, `gh pr view` (read), and `GET` calls to `api.github.com`. Final `git status` on the session branch: clean.

## 2. Evidence integrity attestation

**Target:** `gm-prog/AI-PHISHING-DETECTOR` · branch `arena/5e922d62-ai-phishing-detector` · commit `edda0d9febdd3e7bf9024a731f0e21189ec1927e` · path `audit-artifacts/pr-17/remediated-preview-deployment.md`.

**Retrieval method:** The brief's `raw.githubusercontent.com` URL is not reachable from this sandbox (host outside the permitted egress list). Exact content was established instead through two independent authoritative channels:

1. **Git protocol** (`github.com`): `git fetch origin arena/5e922d62-ai-phishing-detector` → branch head resolved to exactly `edda0d9…`; file extracted with `git show edda0d9:audit-artifacts/pr-17/remediated-preview-deployment.md`.
2. **GitHub REST API** (`api.github.com`): commit endpoint confirms the commit exists (author `gm-prog`, 2026-12-16T09:44:34Z, message *"docs: publish PR 17 remediation candidate for independent review"*, tree `c3fdae7d6ba5eb76f87633528f5349e2da3c7a81`); the `git/blobs/f8907a90…` endpoint returned base64 content that is **byte-identical** to the git extraction.

| Check | Expected | Observed | Result |
|---|---|---|---|
| Commit SHA | `edda0d9febdd3e7bf9024a731f0e21189ec1927e` | same (branch head + API) | ✅ |
| Path | `audit-artifacts/pr-17/remediated-preview-deployment.md` | same (mode `100644`) | ✅ |
| Git blob SHA | `f8907a90f3a9e1cec4674735ac56307cd55989fd` | same (`git rev-parse` + API) | ✅ |
| SHA-256 | `35dcbbf88408b84c4a1960949f8ef456790b1092eb4ccdd4d9d57d25cf526995` | same (git extraction + API decode) | ✅ |
| Size | 113,189 bytes | 113,189 bytes | ✅ |
| Display length | 1,562 lines incl. trailing empty display line | 1,561 LF-terminated lines + final LF → 1,562 display lines; file ends with `\n`; LF-only (no CR) | ✅ |
| Retrieval completeness | full file | all 1,561 content lines read and analyzed | ✅ |

**Conclusion:** Exact content is established by two independent channels with matching digests. The review proceeds; **not** `BLOCKED`.

## 3. QA scope

Black-box audit of the pinned candidate for completeness, internal consistency, reproducibility, and operator safety, covering:

1. Internal contradictions, undefined terms, stale references, missing section references, inconsistent status definitions (all cross-references and TOC anchors enumerated and checked against actual headings).
2. Every numbered procedure: prerequisites, sequence, expected result, evidence, stop condition, recovery.
3. Whether all failure paths lead to an explicit safe state.
4. Whether evidence templates (A–D + Categories 1–6 + the 10.7 table) capture all information later procedures require.
5. Consistent operator distinguishability of `PASS` / `FAIL` / `BLOCKED` / `NOT APPLICABLE`.
6. Reproducibility by a second operator without verbal clarification.
7. Syntactically appropriate commands for the named shell (the 204-char POSIX test was actually executed).
8. Whether final verification checks (Section 9) actually prove the security/isolation claims (Section 3.1), including mapping every "Live provider verification required" cell to an executing step.
9. All 12 mandatory tabletop cases, plus the two explicit mandated tests (10.7 ↔ 9.1 completeness; first-deployment branch executability).
10. Spot-verification of the document's in-repo contract claims at the cited SHAs (`frontend/vercel.mjs`, `.github/workflows/security.yml`, `backend/app/main.py`, `backend/app/config.py`, `frontend/scripts/api-upstream-origin.mjs`, `frontend/.env.production`, `render.yaml`, `docs/deployment.md`, PR #17 file list) — all spot-checks held.

**Out of scope:** live Vercel/Render state, accuracy of external documentation citations (accepted as claims with their disclosed verification dates), PR #17 code correctness/merge mechanics, and any approval of PR #17.

## 4. Findings ordered by severity

**Summary: 0 × P1, 7 × P2, 7 × P3.**

| ID | Sev | Section (lines) | Short title |
|---|---|---|---|
| QA-01 | P2 | 6.2 steps 7–8 (841–844, 853, 863); 8.1 (1006); 8.4 (1150–1158) | "No deployment by Git linking" branch has no executable path; later preconditions presuppose deploy #1 |
| QA-02 | P2 | 10.7 (1373) vs 9.1 (1189–1207) | Rollback evidence table omits 9.1 dimension 2 (production-domain serving & aliases) |
| QA-03 | P2 | 10.7 (1378); 9.2 (1216–1226) | Post-rollback "Section 9 re-run" is staging-parameterized; no rule for production incidents |
| QA-04 | P2 | 7.2 steps 2–3 (938, 944, 967–973) | Template D authorization gate numbered after the state-changing click it must precede |
| QA-05 | P2 | 3.1 (353–354) vs 9.2 Check 9 (1224) | Two mandated live isolation verifications have no executing step; Check 9 overclaims coverage |
| QA-06 | P2 | 4.1.5 (564–565) | SHA-256 "runbook revision" path resolves to a different (or absent) document |
| QA-07 | P2 | 6.2 step 5 (795–811, 818); 2.2 (168) | Required access/bypass-policy approval has no record category or template |
| QA-08 | P3 | 6.2 step 6 (820–829); 7.2 steps 2, 5 (938–966, 985–997); 8.5 steps 2–3 (1174–1183) | Numbered steps missing explicit failure outcomes |
| QA-09 | P3 | 1.2 (75) vs 2.2 (167) | Four-status rule vs Category 3 `OPEN/RESOLVED` scope ambiguity |
| QA-10 | P3 | 8.2 step 6 (1054, 1063, 1071–1072) | `[POSIX sh]` test uses non-POSIX `env -u`; PowerShell path checks ≤256 not =204 |
| QA-11 | P3 | 10.6 (1341 vs 1348–1350) | POSIX force-with-lease snippet lacks the PowerShell variant's resolve guard |
| QA-12 | P3 | 9.2 Check 1 (1216) | PowerShell mode of the unauthenticated test throws instead of yielding a status code |
| QA-13 | P3 | 9.2 note (1226–1227) | Note implies whole checks may be `N/A` under Path B; only part of Check 9 can be |
| QA-14 | P3 | 6.2 step 7 (837) | Unreachable conditional: "preview-only Ignored Build Step is already active" cannot occur in the documented sequence |

### QA-01 (P2) — First-deployment branch "no deployment created by Git linking" is not executable
- **Section/lines:** 6.2 step 7 (841–844), step 8 (853, 863); 8.1 precondition (1006); 8.4 step 3 (1150–1158).
- **Quote:** *"If no deployment was triggered by linking Git, record that explicitly; the very next deployment triggered on this project will still be Production (consume it fail-closed with zero Production env vars before adding Preview variables in Section 8.1, or verify the first deployment outcome immediately)."*
- **Defect & repro:** Follow 6.2 in order in the branch the document itself contemplates (linking queues no deployment). (a) Nothing between step 8 and 8.4 touches the staging project, and no step instructs *how* to "consume" the first Production-classified deployment — the parenthetical names no trigger. (b) Step 8's heading *"after deployment #1 is consumed and retained"* and L863 *"confirm deployment #1's record is still retained"* are unexecutable when zero deployments exist. (c) 8.1's precondition *"deploy #1 consumed & retained"* (L1006) therefore cannot be met by literal execution. (d) If the operator pushes on to 8.4, the push itself becomes the first (Production-classified) deployment, producing a CANCELED/ERROR Production-classified record — neither branch of 8.4 step 3 ("push created a Ready Preview" / "no new Preview appeared (SHA deduplication)") classifies it correctly.
- **Impact:** Workflow stalls mid-sequence; a second operator needs verbal clarification or must improvise an undocumented deployment trigger. Safety properties still hold (protection set before Git, zero Production vars → fail-closed build), so this is P2, not P1.
- **Smallest correction:** In step 7's no-deployment branch, add an executable instruction (e.g., "`[Dashboard]` → Deployments → Create Deployment → Branch-Based Deployment to consume first-deployment status; confirm the record is CANCELED/ERROR and retained"); reword step 8 L863 to "if a deployment #1 record exists, confirm retained; otherwise confirm the record created above."
- **Acceptance:** A dry walkthrough of the no-deployment branch completes using only document-provided actions, satisfying step 8 and the 8.1 precondition.

### QA-02 (P2) — Section 10.7 does not capture all five dimensions required by Section 9.1 *(mandated explicit test)*
- **Section/lines:** 10.7 (1373) vs 9.1 (1189–1207).
- **Quote:** *"| Build state + URL existence + Protection + unauth access | `<4 separate values>` | `<4 separate values>` |"* vs 9.1: *"Keep these five dimensions separate in every verification record"* with dimension *"2. Production-domain serving & aliases."*
- **Defect & repro:** The mandatory pre/post rollback evidence table enumerates only 4 of the 5 dimensions; dimension 2 has no field anywhere in 10.7 (the nearest row, "Vercel `autoAssignCustomDomains` / `Disable Cron Jobs`", records config state, not whether domains route or serve). 10.4's inspection gate contains no domain/alias item either, although 10.5 documents that Instant Rollback *"Reverts production domains"* and Redeploy can leave aliases differing. Fill the 10.7 table exactly as specified after any rollback → no field can record alias serving state.
- **Impact:** The mandated tabletop *"rollback completes but production aliases differ"* is undetectable through required evidence; violates the document's own 9.1 rule; incomplete evidence for a critical control → hold can be released with unrecorded production alias drift.
- **Smallest correction:** Add a 10.7 row: *"Production-domain serving & aliases (9.1 dim 2) — domain/alias read-back + live response check — `<pre>` / `<post>`"* and reference 9.1.
- **Acceptance:** Every one of 9.1's five dimensions maps to exactly one 10.7 evidence row in both columns (bijective mapping checkable by inspection).

### QA-03 (P2) — Post-rollback re-run of Section 9 is staging-parameterized with no production-adaptation rule
- **Section/lines:** 10.7 (1378); 9.2 Checks 1–9 (1216–1224); 10.1 hold rule.
- **Quote:** *"| Section 9 verification checks re-run | `N/A` | `<Check 1–9 results + refs>` |"*
- **Defect & repro:** Checks 1–9 are written exclusively against `<STAGING_FRONTEND_ORIGIN>` / `<STAGING_API_ORIGIN>`. After a production incident → rollback → hold, 10.7 and 10.1 (*"passes the relevant Section 9 checks"*) never instruct the operator to substitute the affected environment's origins or define which checks apply to production. Literal execution re-runs them against staging; staging PASS plus the 10.7 rows satisfies the hold-release gate while production functional behavior (backend health through proxy, cookies, CSRF, bundle hygiene) is never re-verified.
- **Impact:** Hold on the affected production environment can be released without production-scoped verification — material ambiguity / missing gate in a safety procedure.
- **Smallest correction:** Add to 10.7/10.1: *"Re-run Checks 1–9 parameterized on the affected environment's origins; checks whose preconditions cannot be met in that environment are recorded `BLOCKED`, never skipped."*
- **Acceptance:** For a production rollback, the 10.7 re-run row is completable using the affected environment's URLs, with an explicit rule for applicable checks and inapplicable-check status.

### QA-04 (P2) — Template D authorization gate is sequenced after the state-changing action it must precede
- **Section/lines:** 7.2 step 2 (938, 944), step 3 (967–973).
- **Quote:** Step 2: *"On the review screen, verify **before** clicking deploy/approve:"*; step 3 (numbered after): *"Before approving the initial sync (or clicking **Deploy Blueprint** if that action approves initial sync), complete **Template D**…"*
- **Defect & repro:** Walk 7.2 steps 1→2→3 in order. The document hedges that the step-2 click may itself approve the initial sync; in that flow the click precedes the Template D record, making the gate post-hoc (*"missing Template D approval => BLOCKED"* only after the state change). Step 2's pre-check bullets do not mention Template D.
- **Impact:** Missing/sequenced-after gate: unapproved initial sync (paid resources ≈ $14.20/mo, migrations) contrary to 7.2's *"Never approve an initial sync merely to test behavior"* and Section 1.1 role gating. Staging-scoped → P2.
- **Smallest correction:** Reorder so the role-gate step precedes the creation step, or add to step 2: *"STOP — do not click deploy/approve until Template D (step 3) is signed."*
- **Acceptance:** In a numbered dry run, the first state-changing click in 7.2 occurs only after a completed Template D record; the gate holds without cross-reading.

### QA-05 (P2) — Final verification does not prove all Section 3.1 isolation claims
- **Section/lines:** 3.1 (353–354) vs 9.2 Check 9 (1224); secondary: 8.1 (1008–1013).
- **Quote:** L353 *"Confirm live DB `ipAllowList` is empty unless a temporary operator CIDR is approved."*; L354 *"Confirm live value remains `false` until Preview header behavior is measured."*; Check 9 expected: *"Every invariant matches Sections 3, 6, 7, 8 with fresh UTC timestamp."*
- **Defect & repro:** `ipAllowList` appears only at L353 (requirement), L1471 (risk note), L1560 (contract) — no numbered step in Sections 4–9 executes the confirmation. `SENTINEL_TRUST_PROXY_CLIENT_IP` live read appears only at L354. Check 9's enumerated action omits both, omits re-reading staging env-var scopes (zero Production-scope vars / zero `VITE_API_BASE_URL` — verified only once in 8.1, never re-read), and omits the Blueprint source-branch re-read — while claiming *"Every invariant matches Sections 3, 6, 7, 8."* Execute Check 9 literally → PASS is recordable with those claims unverified.
- **Impact:** The final gate can mark staging usable with a drifted DB allowlist or a flipped trust-proxy flag → exposure / rate-limit-keying risk passes the runbook's own isolation proof. (Behavioral claims like direct-access refusal *are* covered by Checks 3–4; these config-only claims are not.)
- **Smallest correction:** Extend Check 9's action list with `ipAllowList` (empty or approved CIDRs noted), `SENTINEL_TRUST_PROXY_CLIENT_IP=false`, Blueprint source branch, and a Vercel env-scope read-back (names/scopes only).
- **Acceptance:** Every "Live provider verification required" cell in 3.1 maps to ≥ 1 numbered step in Sections 6–9; a diff of 3.1 vs Check 9's action list yields no unmatched row.

### QA-06 (P2) — "Runbook revision" SHA-256 instruction resolves to a different or absent document
- **Section/lines:** 4.1.5 (564–565).
- **Quote:** *"Record SHA-256 of `docs/preview-deployment.md` if binding an audit to the runbook revision."*
- **Defect & repro:** At the pinned candidate: `docs/preview-deployment.md` does **not exist** on `main` (`a76a1b5`) nor on the candidate's own branch (`edda0d9`); it exists only at PR #17 head `36430a3`, where it is a **different document** (1,017 lines / 67,567 bytes / SHA-256 `663336add897e20016a07a318d2769ab4be2feaf394b0013a8102ece3a1f8bbf`) than the candidate under review (1,561 lines / 113,189 bytes / SHA-256 `35dcbbf8…`). The document never states its own path (`audit-artifacts/pr-17/remediated-preview-deployment.md`) nor that its content is to replace that file; the candidate is not among PR #17's changed files (verified via `gh pr view 17`).
- **Impact:** An operator "binding an audit to the runbook revision" fingerprints the wrong or a missing artifact; the executed document's revision cannot be bound as instructed → evidence-integrity and reproducibility gap.
- **Smallest correction:** Name the actual runbook path(s) and digests, e.g., *"the remediated runbook is `audit-artifacts/pr-17/remediated-preview-deployment.md` (SHA-256 `35dcbbf8…` at commit `edda0d9…`); if PR #17 is updated to carry it as `docs/preview-deployment.md`, record both fingerprints."*
- **Acceptance:** The SHA-256 instruction resolves to exactly one file containing the instructions being executed, at the pinned candidate.

### QA-07 (P2) — Required access/bypass-policy approval has no record category or template
- **Section/lines:** 6.2 step 5 (795–798, 805–811, 818); 2.2 Category 4 (168).
- **Quote:** *"It requires an **explicit, documented, approved access policy**"*; each mechanism row demands an *"approval ref"*; failure: *"no approved access policy => `BLOCKED`"*; Check 9 (1224) and 8.3 re-test *"approved access/bypass policy."*
- **Defect & repro:** Category 4 (Authorizations) covers only *"merge-triggered deploys, production config changes, Blueprint initial syncs, manual deploys, or rollbacks"*; Templates A–D contain no access-policy approval record. Complete 6.2 step 5 and try to store each "approval ref" → no template field or category covers it; approver role, location, and expiry are undefined.
- **Impact:** A PASS-critical approval lacks a durable, standard evidence home → evidence incompleteness and operator-dependent improvisation.
- **Smallest correction:** Extend Category 4 (or add a short record definition in step 5) to cover deployment-protection access/bypass policy approvals (mechanism, scope, approver, approval ref, review date).
- **Acceptance:** Every "approval ref" cell demanded by the step-5 table has a defined record location with named fields.

### QA-08 (P3) — Numbered steps missing explicit failure outcomes
- **Sections/lines:** 6.2 step 6 (820–829, ends at "Evidence:" with no failure outcome for a failed/denied link); 7.2 step 2 (938–966, only inline `BLOCKED` for `free` plan; no outcome for creation failure/lock); 7.2 step 5 (985–997, ends *"Record the verified public HTTPS origin…"* — no outcome if sync fails, `preDeployCommand` doesn't run, boot fails, or origin unobtainable); 8.5 steps 2–3 (1174–1183, no outcome if redeploy fails or invariants mismatch).
- **Defect/impact:** Safe stop is only implicit via later preconditions (e.g., 8.1's *"Section 7.2 healthy"*), contrary to the document's otherwise consistent step pattern; a tired operator could read a failed step as complete.
- **Correction:** Add explicit `**Failure outcome:** … => BLOCKED/FAIL` lines matching the pattern used elsewhere.
- **Acceptance:** Every numbered action step in Sections 6–9 ends with an explicit failure outcome (or an explicit "no failure possible" note).

### QA-09 (P3) — Four-status rule vs Category 3 item statuses
- **Sections/lines:** 1.2 (75) vs 2.2 Category 3 (167).
- **Quote:** *"Use only these four status values across every gate, matrix cell, verification check, and record template"* vs *"status (`OPEN` / `BLOCKED` / `RESOLVED`)."*
- **Defect/impact:** Category 3 is a record category (arguably not a "record template"), but the scope phrase is ambiguous enough that an operator may treat `OPEN`/`RESOLVED` as forbidden.
- **Correction:** Add an exemption sentence for Category 3 item-tracking statuses.
- **Acceptance:** No status vocabulary in the document appears to conflict with 1.2 without an explicit exemption.

### QA-10 (P3) — Shell-convention mismatches in the 8.2 command test
- **Sections/lines:** 8.2 step 6 (1054, 1063, 1071–1072).
- **Quotes:** *"Test the exact command in POSIX `sh` … (must print `len=204` …)"*; `env -u VERCEL_GIT_COMMIT_REF sh -c "$CMD"`; PowerShell: *"`$cmd.Length` (must be `<= 256`)"*.
- **Defect:** `env -u` is not specified by POSIX `env` (GNU/BSD extension) in a block labeled `[POSIX sh]`; the PowerShell alternative asserts only ≤ 256, not identity with the fixed 204-char string the POSIX path demands. (The POSIX snippet itself was executed in this review: `len=204`, exit codes `0,0,0,0,1,1` — matches the documented expectation exactly.)
- **Correction:** Add a strict-POSIX fallback (`env VERCEL_GIT_COMMIT_REF= sh -c "$CMD"` or equivalent) and make PowerShell assert `204`.
- **Acceptance:** The test block runs unmodified on a strictly-POSIX system; both shells assert the same fixed length and exit-code sequence.

### QA-11 (P3) — Asymmetric error guard in 10.6 force-with-lease snippets
- **Sections/lines:** 10.6 (1341 POSIX vs 1348–1350 PowerShell).
- **Defect:** The PowerShell variant throws if `origin/staging` cannot be resolved; the POSIX variant captures `expected` without checking `rev-parse` success — an empty value yields `--force-with-lease=refs/heads/staging:` (must-not-exist semantics) → confusing rejection instead of a clear stop.
- **Correction:** Add `… || { echo "origin/staging not found" >&2; exit 1; }` mirroring the PowerShell guard.
- **Acceptance:** Both variants fail fast with a named error when the remote-tracking ref is absent.

### QA-12 (P3) — PowerShell mode of Check 1 does not yield the documented observable
- **Sections/lines:** 9.2 Check 1 (1216).
- **Quote:** *"`[PowerShell]` `Invoke-WebRequest -MaximumRedirection 0`"* with expected *"Auth challenge / redirect … / `401`"*.
- **Defect:** `Invoke-WebRequest` throws on 3xx/401 responses; without `try/catch` or `-SkipHttpErrorCheck`, the expected status/`Location` observable is not produced as written.
- **Correction:** Specify the exception-capture form (or PS7 `-SkipHttpErrorCheck` + status extraction).
- **Acceptance:** The documented PowerShell command prints/captures the status code and `Location` header without improvisation.

### QA-13 (P3) — 9.2 closing note overstates permitted `N/A` usage
- **Sections/lines:** 9.2 note (1226–1227).
- **Quote:** *"Checks 1–9 are all `PASS`, or verified `N/A` where explicitly allowed under Path B."*
- **Defect:** Only the Path A production-guard portion of Check 9 (1224) is ever `N/A`; Checks 1–8 have no `N/A` path — the note invites inconsistent status use.
- **Correction:** Name the single permitted `N/A` explicitly.
- **Acceptance:** Status usage for each of Checks 1–9 under Path A and Path B is unambiguous.

### QA-14 (P3) — Unreachable conditional in 6.2 step 7
- **Sections/lines:** 6.2 step 7 (837).
- **Quote:** *"is canceled if a preview-only Ignored Build Step is already active."*
- **Defect:** In the documented sequence the fresh project's Ignored Build Step is default/`Automatic` until step 8 sets it — the condition cannot occur as written (defensive but confusing; reads as a stale branch).
- **Correction:** Mark it explicitly as a defensive note or remove.
- **Acceptance:** Every conditional in 6.2 is reachable in the documented sequence or labeled defensive.

## 5. Tabletop test cases and results

| # | Test case | Result | Basis |
|---|---|---|---|
| T1 | Inaccessible Vercel team or Render workspace | **PASS** | 4.1.1 (438): *"Any inaccessible known account … => `BLOCKED`"*; 2.4 rule 4 (401/403/404/429/5xx → `BLOCKED`, never zero); Template A field *"inaccessible … -> BLOCKED"*; 1.2 gives explicit stop + resolution path |
| T2 | Zero production resources | **PASS** | 2.4 zero-resource proof rules; 5.2 Path B matrix (all four combinations); 8.2 opens with Path B → `N/A`; 8.4 step 2 and Check 9 have explicit Path B `N/A` branches |
| T3 | Multiple Vercel projects linked to the repo | **PASS** | 4.1.2 requires every linked project (pagination to exhaustion); 4.2 one row per resource; 8.3 step 2 blocks any second project/Custom Environment tracking `staging` unless separately authorized |
| T4 | Render service inheriting a branch from its Blueprint | **PASS** | 4.1.3 and 7.1 state the exact inheritance rule; 8.3: service tracking `staging` (explicit *or* inherited) with auto-deploy on → `BLOCKED` |
| T5 | Blueprint in `created` state with unapproved sync | **PASS** | 4.1.4: `/syncs` excludes `created` syncs (empty list ≠ proof); record `unapproved`; `autoSync` inactive while `created`; workspace lock via dashboard; 8.3 treats only *active* `autoSync: true` as blocking; 7.2 lifecycle + "never approve to observe" |
| T6 | First deployment that is canceled | **PASS** | 6.1 (failed/errored/canceled consume first-deployment status; delete-all resets); 6.2 step 7 keeps the record; 8.4 step 2(a) accepts `CANCELED` while forbidding it as a protection proof (9.1) |
| T7 | No deployment created by Git linking | **FAIL → QA-01** | Branch documented (841) but not executable: no trigger instruction; step 8 (853/863) and 8.1 precondition (1006) presuppose deploy #1; 8.4 branches (1150/1156) misclassify the push-created Production-classified record |
| T8 | A `staging` push deduplicated by Vercel | **PASS** | 8.4 step 2(b): dedup accepted with "existing production deployment was not rebuilt" confirmation; step 3: explicit Create Deployment → Branch-Based fallback incl. multi-branch SHA prompt; 10.6 step 5 re-checks dedup after rollback |
| T9 | Generated URL exists but is not Ready | **PASS** | 9.1 dimension 3 (`url` populated on `CANCELED`; `303 DEPLOYMENT_NOT_READY_REDIRECTING`); Check 1 has an explicit non-Ready-URL branch; 6.2 step 7 forbids treating failed/canceled as "no URL" |
| T10 | Rollback changes application code but not the database | **PASS** | 10.4 migration-compatibility gate (*"Neither Render nor Vercel rollback reverts database migrations"* → `BLOCKED` + forward fix); 10.5 DB row "NOT reverted"; 10.7 DB-revision evidence row |
| T11 | Rollback completes but production aliases or protection differ | **FAIL → QA-02, QA-03** | Protection partially covered (10.3 `autoAssignCustomDomains: false`, 10.7 protection value, check re-run); **alias serving (9.1 dim 2) captured nowhere** (10.7 has 4 of 5 dimensions; 10.4 has no domain item), and the Section 9 re-run is staging-parameterized |
| T12 | Evidence becomes stale immediately before a critical action | **PASS** | 2.3: five mandatory re-read points + event-based immediate-invalidation triggers (incl. new commit on PR/target branch) + explicit outcome *"mark the gate `BLOCKED` and repeat"*; 4.4/8.3/10.6 wire the re-reads into the critical actions |
| E1 | **Explicit test: does 10.7 capture every dimension required by 9.1?** | **FAIL (4 of 5)** | 9.1 (1192–1193) mandates five dimensions in *every* verification record; 10.7 (1373) records only build state, URL existence, protection, unauth access — dimension 2 (*production-domain serving & aliases*, 1197) missing → QA-02 |
| E2 | **Explicit test: safe executable path for every documented first-deployment branch?** | **FAIL (1 gap)** | Branches 1–5 blockers, 7a/7b/7c, step-8 branch refusal, 6.3 hard block all have executable safe stops; branch 7d (841, no deployment by linking) lacks a documented trigger and breaks step 8/8.1 preconditions → QA-01 |

Additional consistency checks that passed: all 13 TOC anchors resolve; every `Section X.Y` cross-reference (48 distinct targets) exists; the 204-char guard command executes exactly as documented (`len=204`, exit codes `0,0,0,0,1,1`); PowerShell snippets are syntactically valid; `openssl rand -hex 32` output (64 hex chars) matches the stated ≥ 32 printable-ASCII contract; Templates A–D field sets cover the requirements of 4.3, 7.2 step 3, and 8.2 steps 1–9 (including all six exit codes and length); in-repo contract claims at `a76a1b5` spot-verified true (no `ignoreCommand`/`deploymentEnabled` in `frontend/vercel.mjs`; no deploy jobs in `security.yml`; health exemptions + 403 in `main.py`; ≥ 32-char secret + `TRUST_PROXY` default false in `config.py`; `.invalid` rejection in `api-upstream-origin.mjs`; no active `VITE_API_BASE_URL`; `render.yaml` omits `branch`/`autoDeployTrigger`).

## 6. Unresolved gaps and residual risks

1. **External documentation claims** (Section 13, dated 2026-12-16; pricing carried from 2026-12-14) were not re-verified live — this sandbox's egress covers GitHub only. The document discloses this risk itself (items 8, 12), but operator reliance remains on citations.
2. **Candidate ↔ PR #17 handoff is undocumented in the artifact** (QA-06): PR #17 still carries the original `docs/preview-deployment.md`; the candidate lives outside the PR. Until PR #17 is updated, "Section 4 before merging PR #17" would be executed against a different runbook revision than the one reviewed here.
3. **If PR #17's head changes** to carry the remediation, all Decision 1–3 evidence bound to `36430a3` invalidates under 2.3 (by design) — operational cost note, not a defect.
4. **Provider-live behaviors** the document flags unverified (cookie propagation through Vercel's external rewrite, Git-link trigger behavior, exact dashboard flows, plan-gated features) cannot be black-box tested without provider access; they remain execution-time risks the runbook acknowledges.
5. **Platform-specific commands** (strict-POSIX `env`, PowerShell `Invoke-WebRequest` 3xx behavior — QA-10/QA-12) were not executed on those exact platforms in this sandbox.
6. **Git history context:** the local clone is shallow; no merge-base-dependent conclusions are asserted anywhere in this report, and PR #17 code-merge semantics are out of scope (the runbook's behavioral Checks 1–9 would surface deployed-behavior drift).

## 7. Verdict: **FAIL**

**Rationale:** Evidence integrity is fully established, and the runbook's core safety design is genuinely strong (protection-before-Git, fail-closed production guard with a verified 204-char test, cross-provider push gates, rollback inspection gate, event-based freshness). However, the two explicitly mandated tests both fail — Section 10.7 captures only 4 of the 5 dimensions Section 9.1 requires in every verification record (QA-02), and the first-deployment workflow lacks a safe executable path for its documented "no deployment by Git linking" branch (QA-01) — and these sit alongside five further P2 findings: a staging rollback verification path that is staging-parameterized for production incidents (QA-03), an authorization gate that literal step ordering bypasses (QA-04), final checks that do not execute two mandated isolation verifications (QA-05), an unresolvable "runbook revision" fingerprint path (QA-06), and a PASS-critical approval with no evidence home (QA-07). These are precisely the classes the severity guide assigns to P2 — material ambiguity, missing gate, incomplete evidence, irreproducible procedure — and they prevent a conclusion that the document is complete, internally consistent, and reproducible as written. No P1 was found: no credible route to unsafe production behavior, exposure, or data loss exists in the primary flows.

**Scope note:** This verdict covers only the QA/audit scope above; it is not approval of the entire runbook and not approval, comment, or merge action on PR #17. Remediation of QA-01 through QA-07 (with regression against tests T7, T11, E1, E2) would be sufficient to re-submit for QA re-review; P3s are recommended but not verdict-determining.
