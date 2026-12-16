# PR #17 Production-Sensitive Deployment Runbook — Independent Security Review

**Seat:** Seat 2 — Security Architect (independent, adversarial, read-only)
**Review date:** 2026-12-16 (UTC)
**Repository:** `gm-prog/AI-PHISHING-DETECTOR` (public)
**Reviewed commit:** `edda0d9febdd3e7bf9024a731f0e21189ec1927e` (branch `arena/5e922d62-ai-phishing-detector`, parent `main` @ `a76a1b5a73b7eb21241e7a5c5df9d71e03003c51`)
**Reviewed path:** `audit-artifacts/pr-17/remediated-preview-deployment.md`
**Reviewed candidate SHA-256:** `35dcbbf88408b84c4a1960949f8ef456790b1092eb4ccdd4d9d57d25cf526995`
**Review scope:** security review only (Deployment Protection, access/bypass mechanisms, exposure during failed/canceled/rollback deployment states, secret handling, Vercel→Render proxy controls, public domains/aliases/cached content, prod/staging isolation, containment/rollback). This review does **not** approve the runbook as a whole or approve PR #17.

> **Provenance note (added at publication, 2026-12-16):** The original Seat 2 report file was written to `/home/user/pr17-review-seat2-security-architect.md`, which was not retained in the persisted workspace. This published copy was reconstructed verbatim from the original Seat 2 review output in the same Arena session (same findings, severities, quotations, line references, scenarios, and verdict). No findings, severities, or conclusions were changed. The reviewed candidate was re-retrieved from the pinned commit before publication and re-verified against the same SHA-256, Git blob SHA, and byte count stated in Section 2.

---

## 1. Reviewer / session identity and assigned seat

- **Seat:** Seat 2 — Security Architect.
- **Role:** Independent adversarial reviewer of the candidate runbook at the pinned commit. Read-only: no files, branches, PRs, GitHub settings, Vercel/Render state, deployments, or Blueprint state were modified. PR #17 was not approved, commented on, or merged.
- **Session:** Arena Agent Mode session working on branch `arena/7b3d8861-ai-phishing-detector` (branched from `main` @ `a76a1b5`). This is a distinct session from any prior reviewer; I make **no claim** about the underlying model identity of any other reviewer or seat.
- **Live provider access:** None. No Vercel or Render credentials were used and no live configuration was read back. Every platform statement below is either (a) verified against current official documentation/code fetched on 2026-12-16, or (b) explicitly marked as requiring live read-back.

---

## 2. Evidence integrity attestation

The candidate file was retrieved **directly from the pinned commit** via the authenticated GitHub REST API (`contents` endpoint with `Accept: application/vnd.github.raw+json`, `ref=edda0d9febdd3e7bf9024a731f0e21189ec1927e`), not from summaries, prior reviews, older revisions, or third-party conclusions.

| Property | Expected | Observed | Result |
| --- | --- | --- | --- |
| Commit exists | `edda0d9febdd3e7bf9024a731f0e21189ec1927e` | Exists; message `docs: publish PR 17 remediation candidate for independent review`; parent `a76a1b5`; tree `c3fdae7d`; date 2026-12-16T09:44:34Z | ✅ Match |
| Path | `audit-artifacts/pr-17/remediated-preview-deployment.md` | Same; the only file under `audit-artifacts/pr-17/` in the commit tree (mode 100644) | ✅ Match |
| Blob SHA | `f8907a90f3a9e1cec4674735ac56307cd55989fd` | `git hash-object` of retrieved bytes = `f8907a90f3a9e1cec4674735ac56307cd55989fd` | ✅ Match |
| SHA-256 | `35dcbbf88408b84c4a1960949f8ef456790b1092eb4ccdd4d9d57d25cf526995` | `sha256sum` = `35dcbbf88408b84c4a1960949f8ef456790b1092eb4ccdd4d9d57d25cf526995` | ✅ Match |
| Size | 113,189 bytes | 113,189 bytes | ✅ Match |
| Lines | 1,562 display lines incl. trailing empty line | 1,561 newline-terminated lines (= 1,562 display lines incl. trailing empty line) | ✅ Match |
| Retrieval completeness | Full file | Complete; read end-to-end in passes; no truncation | ✅ Complete |

**Additional provenance facts (recorded, non-blocking):**
- GitHub reports the commit signature as `verified: false` (unsigned/unverified signature). Content is nonetheless pinned unambiguously by commit SHA + blob SHA + SHA-256.
- The candidate commit is 1 commit ahead of `main` (`a76a1b5`) and behind 0; it adds exactly one file.
- PR #17 (`pulls/17`) is **open, draft**, base `main`, head `36430a3`, 8 commits, created 2026-12-13T19:49:56Z; its changed files are `docs/preview-deployment.md` and `render.preview.yaml`. The reviewed candidate file is **not** one of the PR #17 files at head `36430a3`; it lives in commit `edda0d9` on the review branch. Neither `main` nor the review branch is protected (`protected: false`).
- In-repo contracts relied on by the candidate were independently re-verified at the pinned refs (`render.preview.yaml`, `frontend/vercel.mjs`, `frontend/scripts/api-upstream-origin.mjs`, `backend/app/main.py`, `backend/app/config.py`, `render.yaml` @ `a76a1b5`, `.github/workflows/security.yml`). Key confirmed facts: proxy header `x-sentinel-proxy-auth`; exact-match `GET`/`HEAD` exemption for `/api/health` and `/api/ready`; fail-closed constant-time check with HTTP 403; `.invalid` origin rejected when `production=True` but accepted in staging; `render.preview.yaml` has `previews.generation: 'off'`, `autoDeployTrigger: 'off'`, `branch: main`; production `render.yaml` has no previews, no `ipAllowList`, and no `SENTINEL_PROXY_SHARED_SECRET`; CI workflow has no deploy jobs.

**Conclusion:** exact content was established; the review was **not** BLOCKED on evidence integrity.

---

## 3. Threat-model scope

Reviewed against the assigned threat model: **operator error, stale settings, accidental public access, compromised credentials, and unexpected provider behavior**. Deployment Protection toggles were treated as *claims to be read back*, never as proof of protection. Documented provider behavior was separated from live configuration requiring read-back.

In-scope areas:
- Vercel Deployment Protection: All Deployments + Vercel Authentication, and read-back requirements.
- All access/bypass mechanisms: team/project members, access groups, granted access, Shareable Links, Protection Bypass for Automation, Trusted Sources, Trusted IPs, Deployment Protection Exceptions, OPTIONS Allowlist.
- Exposure during first/failed/canceled deployment, redeploy, and rollback.
- Secret handling: logs, evidence bundles, URLs, browser artifacts, Git.
- Vercel→Render proxy controls: shared secret, direct backend reach, CORS/CSRF, cookies, client-IP.
- Public domains, generated URLs, aliases, cached content.
- Production/staging isolation.
- Whether containment and rollback could restore an obsolete secret, unsafe origin, or vulnerable artifact.

---

## 4. Findings (ordered by severity)

No P1 findings were identified: the candidate's fail-closed structure (protection read-back before Git link, zero Production/Preview environment variables before the first deployment, staging-only proxy secret, per-push read-back gates, BLOCKED-by-default outcomes) prevents direct anonymous exposure under compliant execution. Findings below are documentation/coverage defects that become exploitable only through the assumed threat model (operator error, stale/disabled settings, or compromised credentials).

### F-01 — P2 — Containment cannot stop a READY exposed deployment or revoke a protection bypass/exception/share grant

**Location:** Section 10.2, lines 1246–1272 (and 1248–1254); related inventory at lines 806–816.
**Quotation (L1251–1254):** "returns HTTP **`400`** if already `READY`, `ERROR`, or `CANCELED` … Cancellation stops the build only — it does **not** prove the generated URL is inaccessible (verify per Section 9.1)."
**Quotation (L1260–1272):** Section 10.2 item 3 prescribes only freezing merges/pushes, disabling Render auto-deploys/`autoSync`, and "record any authorized change to `git.deploymentEnabled` or Git integration". There is **no** step to remove a Deployment Protection Exception, revoke a Shareable Link or granted-access account, rotate/revoke a Protection Bypass for Automation secret, or delete an already-READY exposed deployment.

**Concrete weakness / reproducible scenario:** An operator accidentally leaves a Deployment Protection Exception (which, per current Vercel docs, makes the listed preview domains **public**, applies to existing *and future* deployments on that domain, and bypasses Vercel Authentication/Password/Trusted IPs), or a Shareable Link is leaked, or the Automation Bypass secret is committed to a fork/branch and used with `x-vercel-protection-bypass`. Section 9.2 Check 1 fires `FAIL` → "invoke Section 10". Section 10.2 then tells the operator to cancel the deployment, which returns HTTP 400 for a `READY` deployment; Section 10.1's HOLD-FROM-NORMAL-USE is procedural only ("no normal traffic reliance"), and the candidate itself states at L813–816 that protection changes expose existing deployments. The affected URL therefore remains publicly readable while the incident is "contained". The candidate also does not state that an Exception persists for future deployments on the same domain (it only says "Any exempted preview domains (exemptions make domains **public**!)", L810).

**Realistic impact and preconditions:** Preconditions: any of the misconfigurations the threat model already assumes (stale setting, accidental exception, leaked bypass secret, compromised credential). Impact: staging app HTML/API content remains anonymously reachable during an active incident; a rotated secret cannot be confirmed effective without revoking the old bypass. Staging-only scope limits blast radius, but the mandatory scenario "unintentional bypass/public exception" is not actually containable with the current text.

**Smallest adequate correction:** In Section 10.2 add an ordered Vercel containment step set executed under incident authority, before trigger suppression: (1) remove the offending Deployment Protection Exception (state that this re-protects existing and future deployments on that domain); (2) revoke Shareable Links and external granted-access accounts; (3) revoke/rotate the Protection Bypass for Automation secret(s) and record that existing deployments remain invalidated until redeploy; (4) for a deployment already `READY`/serving, delete it (`DELETE /v13/deployments/{id}`) or remove the bypass path, since `PATCH /v12/deployments/{id}/cancel` is documented to return 400 for `READY`/`ERROR`/`CANCELED`; (5) re-run the clean-client unauthenticated test (Check 1) and require `401`/login challenge/`303` with zero app content before leaving HOLD. Add one sentence at L810 noting exceptions apply to existing and future deployments on that domain.

**Acceptance criterion:** Section 10.2 contains explicit, role-assigned revocation/deletion actions covering Deployment Protection Exceptions, Shareable Links, granted access, and Automation Bypass secrets, plus a deployment-deletion path for `READY` deployments, and requires a post-containment clean-client unauthenticated test to pass before HOLD can be released (Section 10.7).

---

### F-02 — P2 — Git Fork Protection and arbitrary-branch Preview builds are never inventoried or verified; Preview-scoped proxy secret is available to any Preview build of the staging project

**Location:** Section 4.1.2 lines 450–467 (project read-back list); Section 4.2 lines 591–594 (Vercel matrix inputs); Section 6.2 step 8 lines 853–857; Section 8.1 lines 1008–1016; Section 9.2 Check 9 line 1224.
**Quotation (L459–467):** the read-back list includes Ignored Build Step, `autoExposeSystemEnvs`, `deploymentPolicy`, `previewDeploymentsDisabled`, `ssoProtection`, `passwordProtection`, `trustedIps`, `trustedSources`, `protectionBypass` — **no `gitForkProtection`**; the word "fork" does not occur anywhere in the 1,561-line candidate.
**Quotation (L591–594):** "**Vercel rows:** Production Branch; Custom Environment branch matcher; Ignored Build Step; `autoExposeSystemEnvs`; repo-level `ignoreCommand` and `git.deploymentEnabled`; Deploy Hooks (presence/branch); `deploymentPolicy`; `previewDeploymentsDisabled`."
**Quotation (L854–857):** "select **“Only build pre-production”** (builds only when `VERCEL_ENV` is `preview`)."

**Concrete weakness / reproducible scenario:** The repository is **public**. The runbook links the staging Vercel project to it and then adds `SENTINEL_API_ORIGIN` and `SENTINEL_PROXY_SHARED_SECRET` to the project's **Preview** scope (L1008–1016). Per Vercel docs, a push to any branch other than the configured Production Branch produces a Preview deployment — and the candidate set the Production Branch to the never-created `sentinel-staging-production-placeholder` (L858–861), so **every** branch push (including `main`, `staging`, and any random branch) is a Preview deployment on the staging project, and "Only build pre-production" builds all of them. Preview-scoped environment variables are present in the build environment (`frontend/vercel.mjs` reads `SENTINEL_API_ORIGIN` and `process.env[PROXY_SECRET_ENV]` at config/build time and emits `deploymentEnv(...)` placeholders). For fork pull requests, Vercel's documented default behavior requires authorization from the owner/team before deploying a fork PR, **unless the commit author is already a team member**; this behavior is controlled by the project's Git Fork Protection setting, which the runbook never reads back or requires. If Git Fork Protection is off (operator error, a legacy/API-created project default, or a team-member-authored fork PR), or if any collaborator/compromised-credential actor pushes a branch to the repository, that untrusted branch is built with the preview secret in its environment, and a modified `vercel.mjs`/build script can read and exfiltrate `SENTINEL_PROXY_SHARED_SECRET` during the build. The runbook's Check 8 ("Built bundle hygiene", L1223) only inspects deployed JS assets of the legitimate Preview and would not detect a build-time exfiltration from another branch.

**Realistic impact and preconditions:** Preconditions: public repo (true); staging project linked (planned); Git Fork Protection disabled/unverified, or any branch pushed by a collaborator or via compromised credentials (assumed threat). Impact: disclosure of the staging proxy shared secret, enabling direct `x-sentinel-proxy-auth` access to the staging Render backend (bypassing the Vercel proxy boundary for staging), plus deployment of attacker-controlled frontend content on a protected-by-All-Deployments staging URL. Blast radius is staging-only (the secret is distinct from production by design and the backend requires a valid secret), so P2 rather than P1.

**Smallest adequate correction:** Add `gitForkProtection` to the Section 4.1.2 read-back list and to the Section 4.2 Vercel matrix inputs, with a required value of enabled (or an explicitly approved exception; unreadable/disabled ⇒ BLOCKED). Add an explicit row/sentence in Section 4.2 and Section 8.3 for **pushes to arbitrary non-staging branches and fork PRs** on the staging project (classification: Preview deployment when built), and either require `git.deploymentEnabled` to pin preview builds to approved branches or document the accepted risk with approval. Add one sentence in Section 3.2/8.1 that Preview-scoped `SENTINEL_PROXY_SHARED_SECRET` is available to the build of every Preview deployment of the staging project, so the set of identities/branches that can create Preview builds is a secret-exposure boundary.

**Acceptance criterion:** Section 4.1.2 evidence records `gitForkProtection` for every linked Vercel project with a required value; Section 4.2 contains a row for arbitrary-branch and fork-PR consequences; any disabled/unreadable fork protection or uncontrolled branch source marks the gate BLOCKED (or carries a signed risk acceptance).

---

### F-03 — P2 — Render Blueprint list contract is stated incorrectly; unapproved (`created`) Blueprints may be silently omitted from the inventory endpoint

**Location:** Section 4.1.4 table, line 516; Sources, line 1539.
**Quotation (L516):** "Returns `status` enum including **`created`**. **Does NOT exclude unapproved `created` Blueprints** (still cross-check dashboard for token-scope or visibility gaps)."
**Quotation (L1539):** "`GET /v1/blueprints`: returns `status` enum including `created` (does **not** exclude unapproved Blueprints)."

**Concrete weakness / reproducible scenario:** The only current authoritative contract located is Render's official `render-oss/render-mcp-server` (updated 2026-12-04), whose `list_blueprints` tool description states: "List one page of Blueprints in the workspace **whose first sync has been approved. Blueprints awaiting their first approval are excluded**, even after create_blueprint or plan_blueprint succeeds. Use get_blueprint with a known Blueprint ID to retrieve those Blueprints." Its handler (`pkg/blueprint/repo.go` `ListBlueprints`) calls the REST `ListBlueprintsWithResponse` and converts the returned items without any client-side filtering — so the exclusion is server-side REST behavior, not an MCP wrapper artifact. The API reference page for `GET /v1/blueprints` currently renders status codes only (no response schema), so the candidate's positive assertion cannot be confirmed from the cited endpoint page. Scenario: an inventory operator runs `GET /v1/blueprints` per L516 expecting every Blueprint (including an existing `created` Blueprint linked to `gm-prog/AI-PHISHING-DETECTOR`), gets an empty/partial list, and records "complete inventory / zero unapproved Blueprints". Section 2.4(5) does call for dashboard cross-check, which mitigates but does not cure the false statement; §13.2 records it as a verified source conclusion.

**Realistic impact and preconditions:** Preconditions: an unapproved/`created` Blueprint exists for the repository (the exact state the runbook itself creates and manages at L523–530, L916–920, L967–973). Impact: inventory completeness (Section 4.1.1/4.1.4, Template A) and the Section 4.2 go/no-go gate are based on incomplete data, violating the candidate's own "zero-resource/unknown ⇒ BLOCKED" rule; an unapproved Blueprint that could be approved by someone later is not tracked in the evidence bundle.

**Smallest adequate correction:** Replace the L516 and L1539 claims with: `GET /v1/blueprints` may exclude Blueprints awaiting their first approval (`created` state) per Render's official MCP server contract; enumerate Blueprints via the Render dashboard and/or `GET /v1/blueprints/{blueprintId}` for known IDs; treat an empty list as **not** proof that no unapproved Blueprint exists. Require dashboard cross-check for `created`-state Blueprints in Section 4.1.4 with BLOCKED if unverifiable.

**Acceptance criterion:** L516 and L1539 no longer assert non-exclusion; Section 4.1.4 requires a dashboard check (or known-ID retrieval) for unapproved Blueprints and marks unverified coverage BLOCKED; the failure-outcome line reflects this.

---

### F-04 — P3 — Pre-rollback env/secret comparison has no defined source for the target deploy's historical environment

**Location:** Section 10.4 lines 1289–1294; Section 10.5 line 1318; Section 10.7 line 1374.
**Quotation (L1289–1291):** "compare target vs current env/secret fingerprints (never print values!). **Check specifically for obsolete/rotated secrets or `https://staging-bootstrap.invalid`.**"
**Quotation (L1318):** "Reuses target deploy's env vars (**env-group values NOT reverted**; which groups attach may change)."

**Concrete weakness / reproducible scenario:** Render rollback reuses the **target deploy's** environment variables (verified in Render rollback docs: Environment variables "Matches target deploy"; env-group values not modified; applied-group set may change). The gate requires comparing the target deploy's env snapshot against current, but Render's API reference for Retrieve Deploy does not publish a response schema containing an environment snapshot (the reference page renders status codes only), and the runbook never tells the operator where to obtain a historical per-deploy env fingerprint. Scenario: an operator triggered a rollback to the deploy created while `ALLOWED_ORIGINS`/`SENTINEL_FRONTEND_ORIGIN` were `https://staging-bootstrap.invalid` (Section 7.2, L955–961). At rollback time the current config has the real `STAGING_FRONTEND_ORIGIN`; the operator can only fingerprint **current** env, cannot reconstruct the target deploy's env, and either skips the gate or mis-records it as pass — reactivating the `.invalid` bootstrap origin or an obsolete rotated secret.

**Realistic impact and preconditions:** Preconditions: a rollback is attempted and per-deploy env history is not available via API/dashboard. Impact: the candidate's own identified danger ("NEVER reactivate an obsolete secret or bootstrap origin", L1292–1293) is not operationally testable; the gate's fail-closed wording ("any failed or unverified item ⇒ BLOCKED", L1309) exists but is undermined by the absence of an evidence source.

**Smallest adequate correction:** Require, at every Render deploy under this runbook, recording a **non-secret fingerprint** (e.g., per-variable salted hash/length stored in the password manager or an opaque reference) of the active env set so a later rollback target's env can be compared; and state explicitly in Section 10.4 that if the target deploy's env snapshot cannot be established from recorded evidence or the dashboard, the rollback target is BLOCKED (no inference from current config).

**Acceptance criterion:** Section 10.4 names the evidence source for the target deploy's env snapshot, and the runbook requires per-deploy fingerprints to be captured (or records BLOCKED when they are unavailable). The wording permits no path where current-config matching substitutes for target-deploy evidence.

---

### F-05 — P3 — Render auto-deploy suppression and read-back use only the legacy `autoDeploy` field

**Location:** Section 10.2 line 1264; Section 10.3 line 1280; Section 10.5 line 1321; contrast with Section 7.1 line 885 and Section 8.5 line 1182.
**Quotation (L1264):** "`PATCH /v1/services/{serviceId}` (`autoDeploy: \"no\"`)".
**Quotation (L1280):** "Render `autoDeploy: \"no\"` (mandatory after **API** rollback!)".
**Quotation (L1321):** "Call Update Service (`autoDeploy: \"no\"`) separately or pushes may reintroduce bad code."

**Concrete weakness / reproducible scenario:** Render's current Update Service API reference example response exposes **both** `autoDeploy` and `autoDeployTrigger` on a service, while `render.preview.yaml` and the candidate's own Section 7.1 (L885) treat `autoDeployTrigger: 'off'` as the authoritative staging control. The suppression steps in Section 10 prescribe `autoDeploy: "no"` only and never require reading back `autoDeployTrigger`, so a containment operator cannot objectively confirm the effective trigger state, and an API that rejects conflicting legacy/current fields could fail the suppression silently if the response is not checked.

**Realistic impact and preconditions:** Preconditions: containment after a Render deploy incident; the service was created with `autoDeployTrigger`. Impact: operator believes auto-deploys are disabled while `autoDeployTrigger` remains `commit`, so a push can reintroduce the bad code during HOLD.

**Smallest adequate correction:** In all three locations, specify reading back **both** `autoDeploy` and `autoDeployTrigger` via `GET /v1/services/{serviceId}` after the update and require the effective state to be `autoDeployTrigger: 'off'` / `autoDeploy: "no"`; where the service was created with `autoDeployTrigger`, prefer setting `autoDeployTrigger: "off"` and verifying it.

**Acceptance criterion:** Section 10 requires documented read-back of both fields (and records both in evidence category 6, L170/L1376) before suppression is accepted.

---

### F-06 — P3 — "Only build pre-production" preset dependency on `autoExposeSystemEnvs` is documented only for the production project, not the staging project

**Location:** Section 6.2 step 8 lines 853–857; Section 8.2 lines 1039–1041; Section 9.2 Check 9 line 1224.
**Quotation (L854–857):** "**Ignored Build Step:** Settings → Build and Deployment → Ignored Build Step → select **“Only build pre-production”** (builds only when `VERCEL_ENV` is `preview`)."
**Quotation (L1039–1041, production only):** "**Verify system-env exposure:** `autoExposeSystemEnvs` must already read back `true`. **If `false`, stop with `BLOCKED`**".

**Concrete weakness / reproducible scenario:** Vercel documents that system environment variables such as `VERCEL_ENV` are only populated when "Enable access to System Environment Variables" (`autoExposeSystemEnvs`) is on; presets like "Only build pre-production" are implemented as commands reading `VERCEL_ENV`. The candidate correctly enforces `autoExposeSystemEnvs: true` for the **production** guard (§8.2), but for the **staging** project it requires the preset at §6.2 step 8 without requiring `autoExposeSystemEnvs: true`. Scenario: the new staging project has system-env exposure off; every Preview build (including the intended `staging` branch) exits 0 and is CANCELED; the operator cannot reach the Ready Preview required by §8.4 and might switch to "Automatic", silently disabling the Preview-only control afterwards.

**Realistic impact and preconditions:** Preconditions: API-created project where `autoExposeSystemEnvs` defaults off, or an operator toggles it. Impact: availability failure (fails into §8.4 BLOCKED) with an operator-temptation path to weaken the control; not a direct secret exposure.

**Smallest adequate correction:** At Section 6.2 step 8 / Section 8.3 add: read back `autoExposeSystemEnvs: true` on the staging project before selecting "Only build pre-production" (BLOCKED if `false`), and note that disabling it later cancels all Preview builds on the staging project as well as the production guard behavior in §8.2.

**Acceptance criterion:** Staging-project settings read-back (Section 6.2 step 8 / Check 9) includes `autoExposeSystemEnvs` and requires `true` for the preset to be accepted.

---

## 5. Adversarial scenarios tested and outcomes

| # | Mandatory scenario | Candidate coverage | Outcome |
| --- | --- | --- | --- |
| 1 | Anonymous request to a failed/canceled deployment URL | §9.1 L1191–1207 separates build state, domain serving, URL existence, protection, access; documents that `CANCELED`/`ERROR` URLs still exist and may return `303 DEPLOYMENT_NOT_READY_REDIRECTING`; §9.2 Check 1 L1216 uses a clean client against `<STAGING_FRONTEND_ORIGIN>` and "any `CANCELED`/non-Ready generated URL under review"; failure ⇒ Section 10. | **Covered.** Residual note: the test only covers URLs the operator actually lists; §9.1's `url` existence requirement should make that list complete. |
| 2 | Unintentional bypass / public exception | Inventory table L802–811 captures all eight mechanisms with non-secret records; L813–816 documents exposure on disabling protection; L817–818 blocks unexplained bypasses/exceptions. | **Partially covered — see F-01.** Exceptions correctly identified as making domains public, but containment lacks removal/revocation steps; the "applies to future deployments on that domain" behavior is not stated. |
| 3 | Access cookie surviving a protection change | L813–816: "re-enabling it keeps access for users who already hold a valid single-URL auth cookie." §9.2 Check 1 uses a clean client; no check verifies stale cookie holders. | **Documented, not verifiable/revocable.** Residual risk (provider limitation): an outstanding single-URL auth cookie holder retains access after re-enable; no enumeration/revocation procedure exists. |
| 4 | Staging secret reused in production | §3.1 L347 (distinct secret by fingerprint); §7.2 L933–936 (staging-only generation); §9.2 Check 9 L1224 (staging vs prod distinctness by fingerprint/length only); production `render.yaml` @ `a76a1b5` confirmed to contain no `SENTINEL_PROXY_SHARED_SECRET`. | **Covered.** Residual: F-04 historical-target env visibility for rollback. |
| 5 | Direct Render backend reach | §3.1 L348; §9.2 Check 3 L1218 expects HTTP 403 for `/api/auth/me` without `x-sentinel-proxy-auth`; confirmed in `backend/app/main.py` (fail-closed constant-time compare; only `GET`/`HEAD` `/api/health`, `/api/ready` exempt). | **Covered for staging.** Residual: production `render.yaml` does not declare `SENTINEL_REQUIRE_PROXY_AUTH`/`SENTINEL_PROXY_SHARED_SECRET`, so production direct-reach controls are outside this runbook and must be verified separately (unresolved question, not a defect of the staging procedure). |
| 6 | Rollback restoring old env var or `staging-bootstrap.invalid` | §10.4 L1289–1294 gate; §10.5 L1318 rollback rows (Render reuses target env; Vercel keeps target deploy env; Redeploy uses current env); §8.5 L1174–1178 replaces bootstrap origin and manually redeploys; Check 9 requires zero `.invalid` origin. | **Partially covered — see F-04.** Logic is correct and fail-closed, but the target-deploy env evidence source is undefined. |
| 7 | OPTIONS exception / Trusted Source weakening protection | L807–811 inventories Protection Bypass, Trusted Sources, Trusted IPs, Exceptions, OPTIONS Allowlist (path prefixes, OPTIONS only); L817–818 BLOCKS unauthorized bypasses; L1203–1207 requires approved access/bypass policy plus clean anonymous test. | **Covered as inventory/gate.** Residual minor: no dedicated negative OPTIONS preflight test; OPTIONS-only bypass is low-impact (no content), so not raised to a finding. |
| 8 | Fork PR / arbitrary branch push building the staging project with Preview-scoped secrets | Not addressed anywhere (zero "fork" references). | **Not covered — see F-02.** |
| 9 | Containment of a `READY`/public deployment | §10.2 uses cancel (400 for READY) and trigger suppression only. | **Not effectively covered — see F-01.** |
| 10 | Protection toggle treated as proof of protection | §9.1 L1203–1207 explicitly requires (a) read-back AND (b) policy review AND (c) anonymous HTTP test before claiming unauthorized access is impossible; §6.3 BLOCKED if read-back unavailable. | **Covered.** The candidate consistently separates saved setting from verified effect. |

---

## 6. Unresolved questions and residual risks

1. **`gitForkProtection` default on API-created projects:** Vercel documents fork-PR authorization as the default project behavior (and third-party provider docs state the setting defaults to true), but I could not confirm from the API reference the default value applied to a project created via `POST /v11/projects` with no `gitForkProtection` field. Requires live read-back (reinforces F-02).
2. **`GET /v1/blueprints` response contract:** Current API reference renders no response schema; the exclusion of awaiting-first-approval Blueprints is taken from Render's official MCP server contract (public alpha, subject to change). Verify live in the target workspace before relying on either behavior (F-03).
3. **Render per-deploy environment snapshot:** The Retrieve Deploy reference page exposes no response schema; whether the API or dashboard can reconstruct a historical deploy's env vars is unverified. This is the feasibility risk behind F-04.
4. **`autoDeploy` vs `autoDeployTrigger` API semantics:** The Update Service reference shows both fields on the response; whether setting the legacy `autoDeploy` alone always updates `autoDeployTrigger`, or whether setting both returns 400, is not documented on the fetched page (F-05).
5. **Vercel `protectionBypass` GET secret exposure:** The project GET response was truncated in the official reference chunk retrieved; the candidate's "presence/scope only — never the secret value" rule is safe regardless, but whether the API can return the secret is unconfirmed.
6. **Live configuration not inspected:** This review verified the candidate's factual claims against documentation and in-repo contracts only; none of the described provider settings was read back live (consistent with the candidate's own "observed live state only" rule). The runbook's PASS gates remain conditional on those read-backs.
7. **Outstanding Vercel auth cookies:** No documented enumeration/revocation mechanism was found; re-enabling protection preserves existing single-URL cookie holders (candidate L813–816). Residual access persists until cookie expiry.
8. **Production `render.yaml` gaps:** No `SENTINEL_REQUIRE_PROXY_AUTH`, `SENTINEL_PROXY_SHARED_SECRET`, `SENTINEL_FRONTEND_ORIGIN`, or previews configuration appears in the production Blueprint at `a76a1b5`. That is outside this candidate's staging scope, but production direct-backend exposure and prod proxy controls should be audited separately; the candidate does not claim otherwise, and §13.3 correctly notes only that `render.yaml` omits `branch:` and `autoDeployTrigger:`.
9. **Minor documentation edges:** (a) `[skip render]`/`[render skip]` skip-phrase semantics (L906–908) were not re-verified in this pass; (b) the candidate's "Render cancel not supported for cron jobs" (L1258) matches the current API reference; (c) the 204-char guard command length and 256-char API limit (L1054–1059, L1082–1084) match documented `maxLength: 256`.

---

## 7. Verdict

**FAIL — security-review scope only.** The candidate is withdrawn from "ready" status pending correction of the three P2 findings (F-01, F-02, F-03) and the three P3 refinements (F-04 to F-06). This verdict does **not** approve, block, or merge PR #17, and says nothing about the runbook's non-security quality, which is outside this seat's scope.

**Why FAIL rather than PASS:**
- F-03 is a factual error about a documented provider contract that directly undermines the inventory-completeness gate the runbook is built around (it contradicts Render's own official MCP server contract and cannot be confirmed from the currently rendered endpoint docs).
- F-01 leaves the mandatory "public exception / leaked bypass / compromised credential" containment path ineffective for `READY` deployments and omits revocation of the very mechanisms the runbook inventories.
- F-02 omits the only provider control (`gitForkProtection`) and the branch-surface analysis required to bound who can build with the Preview-scoped proxy shared secret on a **public** repository, while the runbook itself creates the very Preview environment that holds that secret.

**What the candidate gets right (documented for the record, not an endorsement of the whole runbook):**
- Evidence integrity is sound and the document is consistently fail-closed (`BLOCKED` over assumed safety; observed live state only; non-secret evidence rules; revision/freshness binding).
- Deployment Protection is treated as a claim requiring API + dashboard read-back plus an anonymous clean-client test (§9.1–9.2); All Deployments + Vercel Authentication on all plans is consistent with current docs; Standard Protection substitution is explicitly refused (L780–783).
- The first-deployment Production-classification trap is handled correctly and thoroughly (§6.1–6.2), including the "never delete all deployments" rule.
- The Render and Vercel rollback scope matrix (§10.5) matches official documentation on code/artifact reuse, environment-variable source, database non-reversion, auto-deploy disablement asymmetry (dashboard vs API), and Vercel alias/auto-assignment behavior.
- Ignored Build Step length/charset behavior, system-environment-variable dependency (for the production guard), SHA deduplication, and generated-URL truncation are accurately handled.
- The in-repo claims about `frontend/vercel.mjs`, `frontend/scripts/api-upstream-origin.mjs`, `backend/app/config.py`, and `backend/app/main.py` match the code at the pinned refs.

**Required to re-review to PASS:** apply the smallest adequate corrections in F-01 through F-06 (plus update §13.2 sources for F-03 and §9.1/§10.2 for F-01), keeping the document's fail-closed style; then re-run evidence-integrity verification on the new commit and I will re-adjudicate against the same threat model.

---

*End of report. Reviewer: Seat 2 — Security Architect. No files in the repository, PR #17, or provider state were modified.*
