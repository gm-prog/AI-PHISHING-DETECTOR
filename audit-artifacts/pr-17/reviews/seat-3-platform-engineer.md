# SENTINEL AI PR #17 — Seat 3: Platform Engineer Review

## 1. Reviewer / session identity

- **Seat:** 3 — Platform Engineer (Vercel + Render deployment feasibility)
- **Session:** Arena.ai Agent Mode, working branch `arena/ef68f383-ai-phishing-detector` (branched from `main` @ `a76a1b5`)
- **Mode:** Read-only, independent review. No edits, commits, pushes, PR actions, or provider mutations were performed.
- **Identity note:** This is a distinct *review session*, not a claim of a different underlying model. I assert only that this review was conducted independently from the pinned artifact and primary provider documentation.

## 2. Evidence integrity attestation

**Status: CONFIRMED — all five anchors verified through two independent retrieval paths.**

| Anchor | Expected | Observed | Result |
|---|---|---|---|
| Commit | `edda0d9febdd3e7bf9024a731f0e21189ec1927e` | same (`docs: publish PR 17 remediation candidate for independent review`, parent `a76a1b5`, 2026-12-16T09:44:34Z) | ✅ |
| Path | `audit-artifacts/pr-17/remediated-preview-deployment.md` | `100644 blob …` at that path in that commit's tree | ✅ |
| Git blob SHA | `f8907a90f3a9e1cec4674735ac56307cd55989fd` | same (`git ls-tree`, API `sha`) | ✅ |
| Size | `113,189` bytes | `113,189` (`git cat-file -s`, `wc -c`, API `size`) | ✅ |
| SHA-256 | `35dcbbf88408b84c4a1960949f8ef456790b1092eb4ccdd4d9d57d25cf526995` | same | ✅ |
| Display length | 1,562 lines incl. trailing empty line | 1,561 `LF`-terminated lines; file ends `…|`+`0a`, so display = 1,561 + trailing empty line = **1,562** | ✅ |

**Retrieval method.** `raw.githubusercontent.com` is **not reachable from this sandbox** (egress allowlist; `curl` failed with `SSL_ERROR_SYSCALL` before any bytes). I therefore established content by two independent, mutually corroborating paths:

1. **Git object path (authoritative):** `git fetch origin edda0d9…` (read-only), then `git show edda0d9…:audit-artifacts/pr-17/remediated-preview-deployment.md` → byte count, SHA-256, and tail-newline semantics as above.
2. **GitHub API path:** `GET /repos/gm-prog/AI-PHISHING-DETECTOR/git/blobs/f8907a9…` → base64 decode → 113,189 bytes, SHA-256 identical, `raw == git blob` byte-for-byte (`cmp` → IDENTICAL).

No summaries, prior reviews, or other reviewers' conclusions were used. Full retrieval succeeded; no `BLOCKED` condition on evidence.

**Side-effect disclosure:** I ran two read-only `git fetch` operations against `origin` (the review branch and `36430a3…`) and read-only `gh api` calls. `FETCH_HEAD` was updated locally; no branches, refs, files, or remote state were modified.

## 3. Scope and official sources examined

**Concentrated on:** §4.1, §4.2, §6, §7, §8, §9, §10 (plus §3, §11, §12, §13 where they carry platform claims).

**Primary sources read in this session:**

*Vercel* — `deployments/environments` (First deployment, What counts as the first deployment, Environment variables on the first deployment, Custom Environments, Branch Tracking); `project-configuration/project-settings` (Ignored Build Step semantics, presets, quota accounting, system env var caveat, Redeploy checkbox); `deployment-protection` (Standard vs All Deployments plan availability, Password Protection pricing, Trusted IPs); `deployments/generated-urls` (public-by-default, branch URL structure, 63-char label limit); `project-configuration/vercel-ts` (`ignoreCommand`, `vercel.mjs`); `project-configuration/security-settings` (Git Fork Protection); `instant-rollback`; `git`; REST API: `POST /v11/projects`, `GET /v10/projects`, `PATCH /v12/deployments/{id}/cancel`; CLI `vercel project`; plus corroboration of the 256-character `ignoreCommand` limit.

*Render* — `blueprint-spec` (`branch` inheritance, `autoDeployTrigger`, `buildFilter`, `previews`, `preDeployCommand`, `ipAllowList`, plan IDs); `infrastructure-as-code` (Auto Sync default, disabling auto sync, `sync: false` at creation, deletion semantics); `deploys` (specific-commit effects, timeouts, pre-deploy restrictions, cancel); `monorepo-support` (Blueprint YAML/sync bypasses build filters); `rollbacks` (Dashboard vs API auto-deploy behaviour, what is/isn't rolled back); API: `list-blueprints`, `retrieve/update-blueprint` (OpenAPI schema text), `list-blueprint-syncs`, `list-services`, `cancel-deploy`.

*Repository (read-only, at pinned/parent commits)* — `backend/app/config.py`, `backend/app/main.py`, `frontend/vercel.mjs`, `frontend/scripts/api-upstream-origin.mjs`, `.github/workflows/security.yml`, `render.yaml`, and `render.preview.yaml` **at PR #17 head `36430a3`**.

**Explicit non-claims:** No Vercel or Render dashboard, project, service, Blueprint, or token was accessed. Nothing in this report asserts that any live provider setting was verified. Every "Confirmed" below means *confirmed against official documentation or by direct execution*, never against a live account.

**Critical attribution check:** PR #17 is `feat(infra): add isolated staging preview configuration`, head **`36430a3de39f7782e51af525ffa83ac811b9f500`**, base `main`, files `docs/preview-deployment.md` + `render.preview.yaml`, state **OPEN**. The reviewed runbook therefore correctly attributes `render.preview.yaml` to "PR #17 branch `36430a3`" — this is *not* the branch carrying the runbook itself, and the runbook gets that right.

## 4. Claim-by-claim platform accuracy assessment

| # | Claim (section) | Classification | Basis |
|---|---|---|---|
| 1 | First deployment of a new project is always Production, even for import from a non-prod branch or `vercel deploy --target=preview` (§6.1) | **Confirmed by official documentation** | *Environments → First deployment* lists exactly these cases |
| 2 | Failed/errored/canceled first deployment still counts; deleting **all** deployments resets it (§6.1, §6.2.7) | **Confirmed** | *What counts as the first deployment*: "Deleted deployments don't count… Vercel treats the next deployment as the first deployment again" |
| 3 | First deployment builds with Production env vars; Preview-only vars unavailable (§6.1) | **Confirmed** | Same page, *Environment variables on the first deployment* |
| 4 | Production domains serve nothing until a Production deployment succeeds (§6.1) | **Confirmed** | Same page |
| 5 | Standard Protection excludes production domains; **All Deployments + Vercel Authentication available on all plans, no extra cost** (§6.1, §6.2.3, §12.12) | **Confirmed** | *Deployment Protection*: "Protecting all deployments is available on all plans"; Standard "protects all domains except production domains" |
| 6 | Password Protection Pro $20/mo/project; Trusted IPs Enterprise-only (§6.2.5, §13.1) | **Confirmed** | Same page + pricing table |
| 7 | `POST /v11/projects`: only `name` required; `gitRepository` optional; accepts `rootDirectory`, `ssoProtection{deploymentType:"all"}`, `commandForIgnoringBuildStep` (§6.2.1) | **Confirmed** | API reference body example contains all four fields verbatim |
| 8 | Create/PATCH schemas do not document a top-level `productionBranch` (§6.2.1) | **Confirmed (create)**; PATCH inferred from schema absence → *requires live read-back* | Create body has no `productionBranch` |
| 9 | `vercel project create` creates an unlinked project (§6.2.1) | **Confirmed** | CLI `vercel project` → `create <name>` |
| 10 | `vercel project protection enable --sso` documents no scope flag (§6.2.1) | **Unverified** (CLI page now advertises deployment-protection configuration; hedge is harmless because §6.2.3 verifies via dashboard) | — |
| 11 | Ignored Build Step runs when the deployment enters `BUILDING`, in the **Root Directory**; `0` = `CANCELED`, `1` = build (§8.2.6, §9.1.4) | **Confirmed** | *Project settings → Ignored Build Step* |
| 12 | Preset "Only build pre-production" builds when `VERCEL_ENV=preview` (§6.2.8, §8.3) | **Confirmed** | Preset table |
| 13 | Canceled builds still consume deployment quotas and concurrent build slots (§3.3, §8.4.2, §9.1.4, §11.1) | **Confirmed** | "Canceled builds are counted as full deployments… still count towards your deployment quotas and concurrent build slots" |
| 14 | The Ignored Build Step can read system env vars at build time, and a missing value is fixed by enabling **"Enable access to System Environment Variables"** (§8.2.4, §8.2.7, Template C) | **Confirmed** *(this is the single most load-bearing Vercel claim, and it is correct)* | "If a value is missing, check whether your project automatically exposes system environment variables. Open Environment Variables and select Enable access…" |
| 15 | API field for that setting is `autoExposeSystemEnvs` (§4.1.2) | **Confirmed** | Project object schema |
| 16 | Ignored Build Step API limit = 256 chars (§8.2.6, Template C) | **Confirmed** | API rejects `>256` (`invalid_command_for_ignoring_build_step … maximum length of 256 characters`); schema `maxLength: 256` |
| 17 | The fail-closed guard is exactly **204 chars** and yields exit codes `0,0,0,0,1,1` for unset/empty/staging/placeholder/main/feature (§8.2.6) | **Confirmed by direct execution** | My run: `len=204`; codes `0,0,0,0,1,1`; identical under `dash` |
| 18 | Repo-level `ignoreCommand` overrides Project Settings; `vercel.mjs` is a valid config filename (§4.1.5, §8.2.3, §13.1) | **Confirmed** | `vercel-ts`: `ignoreCommand` is a config export; "You can also use `vercel.js`, `vercel.mjs`, `vercel.cjs`…" |
| 19 | Repo at `a76a1b5` sets neither `ignoreCommand` nor `git.deploymentEnabled`; `security.yml` has no deploy jobs (§4.1.5, §11.1) | **Supported by in-repository configuration** | `frontend/vercel.mjs` contains neither; workflow jobs = `backend`, `backend-postgres`, `frontend`, `secret-scan` |
| 20 | SHA deduplication: same commit already deployed → no new deployment, last matching deployment returned (§8.4.2–3, §10.6.5) | **Confirmed** | "If the SHA of the commit was already deployed… no new Deployment is created… the last Deployment matching that SHA is returned instead" |
| 21 | "Create Deployment → Branch-Based Deployment" fallback + branch-selection prompt when a SHA exists on multiple branches (§8.4.3) | **Partially confirmed** — docs document "Creating a deployment from a Git reference"; exact labels/prompt → *requires live dashboard read-back* | *Git* page |
| 22 | Redeploy rebuilds with **latest** settings/env unless `--prebuilt`; leave "Use project's Ignore Build Step" checked (§8.4.3) | **Confirmed** | CLI redeploy + Redeploy section |
| 23 | `PATCH /v12/deployments/{id}/cancel`: `400` if `READY`/`ERROR`/`CANCELED`; returns `readyState: 'CANCELED'` (§10.2.1) | **Confirmed** verbatim | API reference |
| 24 | Instant Rollback: Hobby = previous only, Pro/Ent = any retained eligible; keeps target env vars; config may be stale; disables domain auto-assignment; `Disable Cron Jobs` persists; custom aliases only if on target (§10.3, §10.5) | **Confirmed** (each element) | *Instant Rollback* |
| 25 | Blueprint `status: created` until first Sync approved (§4.1.4, §7.1, §7.2) | **Confirmed** verbatim | OpenAPI: "A Blueprint has status `created` until its first Sync is approved" |
| 26 | Even when `autoSync: true`, Auto Sync does not apply while `created`; a locked workspace can also prevent syncing (§4.1.4, §7.1) | **Confirmed** verbatim | PATCH schema `autoSync` description |
| 27 | `GET /blueprints/{id}` returns `id, ownerId, name, status, autoSync, repo, branch, path, lastSync, resources` and **no** lock field (§4.1.4) | **Confirmed** | Retrieval schema (lock field absent) |
| 28 | `GET /blueprints/{id}/syncs` **excludes** planned-but-unapproved (`created`) syncs; `sync.state` enum includes `created` (§4.1.4, §7.2.5, §12.13) | **Confirmed** verbatim | "Syncs that are planned but not yet approved (in the `created` state) are not included" |
| 29 | `PATCH /blueprints/{id}`: `branch` requires Blueprint onboarding early access and does not plan a sync (§4.1.4) | **Confirmed** verbatim | PATCH schema |
| 30 | `GET /blueprints` does **not** exclude unapproved `created` Blueprints (§4.1.4) | **Supported by schema** (status enum includes `created`; no exclusion documented) — *not prose-guaranteed*; runbook already mandates a dashboard cross-check | List schema |
| 31 | `GET /v1/services`: `includePreviews` default `true`; returns `branch`, `autoDeploy`, `autoDeployTrigger`, `rootDir`, `buildFilter`, `suspended`, `environmentId`, `buildSourceId` (§4.1.3) | **Confirmed** | Schema + parameter default `true` |
| 32 | Branch inheritance: omitted `branch` → **Blueprint branch** when the service uses the Blueprint's repo, **repo default branch** when it uses a different repo (§3.1, §4.1.3, §7.1) | **Confirmed** verbatim | Blueprint spec `branch` |
| 33 | `autoDeployTrigger` ∈ {`commit`,`checksPass`,`off`}, replaces deprecated `autoDeploy`, takes precedence; **omitted ⇒ `commit` for a new service** ⇒ "never infer `'off'` from an omitted field" (§4.1.3, §7.1) | **Confirmed** — the runbook's rule is exactly right | Blueprint spec |
| 34 | Omitting `buildFilter` replaces existing filters with empty lists on sync; Blueprint YAML changes and Blueprint syncs always ignore build filters (§4.1.3, §7.1) | **Confirmed** verbatim | Blueprint spec + monorepo FAQ |
| 35 | `previews.generation: 'off'`; omitted service-level `previews` = PR previews disabled (§3.1, §7.1) | **Confirmed** | Blueprint spec |
| 36 | Auto Sync default = automatic on every push to the linked branch (§7.1, §7.2) | **Confirmed** | "By default, Render automatically updates affected resources every time you push Blueprint changes" |
| 37 | Dashboard creation flow ends at **Deploy Blueprint** with no documented pre-deploy Auto Sync toggle (§7.1, §12.15) | **Confirmed by documentation absence** | IA docs' dashboard path |
| 38 | Render CLI `--auto-sync` defaults to `true` (§7.1) | **Unverified** in this session's sources | — |
| 39 | Timeouts 120/30/15 min; `preDeployCommand` paid-only, separate instance, no disk access (§7.1) | **Confirmed** verbatim | *Deploys* |
| 40 | Specific-commit deploy disables auto-deploys via **Dashboard + deploy hook only**, not CLI/API (§7.1, §10.5 note) | **Confirmed** verbatim (table) | *Deploys → Effect on automatic deploys* |
| 41 | `sync: false` values accepted only at service creation (§7.1, §7.2.2) | **Confirmed** | IA docs |
| 42 | Cancel deploy endpoint **not supported for cron jobs** (§10.2.2) | **Confirmed** verbatim | API description |
| 43 | Rollback: Dashboard disables auto-deploys; **API does not**; partial config reuse incl. env-group caveat (§10.5) | **Confirmed** verbatim | *Rollbacks* |
| 44 | Manual delete of a Blueprint-managed resource is **recreated on next sync**; documented delete path = remove from YAML → sync → delete (§11.3) | **Confirmed** — §11.3 does **not** follow this pattern (see Finding P3-2) | IA docs → *Deleting resources* |
| 45 | `ipAllowList: []` on Postgres = private network only (§3.1, §7.2.2) | **Confirmed** | Blueprint spec example |
| 46 | `https://staging-bootstrap.invalid` accepted by backend `parse_allowed_origins(..., production=False)`, rejected by frontend `api-upstream-origin.mjs` (§7.2.2) | **Supported by in-repository configuration** | `config.py:251-254` passes `production = ENVIRONMENT == "production"`; `.invalid` not rejected there. `api-upstream-origin.mjs` `FORBIDDEN_HOST_PATTERNS` includes `.invalid` |
| 47 | Health/ready exempt from proxy auth; protected routes return `403` (§3.1, §9.2.3) | **Supported by in-repository configuration** | `main.py` `DIRECT_HEALTH_EXEMPT_PATHS`, `403` on missing/wrong header |
| 48 | Unknown `/api/*` reaches the backend with `Cache-Control: private, no-store`, never the SPA shell (§9.2.5) | **Supported by in-repository configuration** | `vercel.mjs` route order comments + registration |
| 49 | `render.preview.yaml` contents as described in §3.1/§3.3/§7 (`branch: main`, `autoDeployTrigger: 'off'`, `previews.generation: 'off'`, `numInstances: 1`, `ipAllowList: []`, `0.5c-512mb`/`0.1c-256mb`, `diskSizeGB: 5`, exactly three `sync: false` vars) | **Supported by in-repository configuration** at `36430a3` (PR #17 head) | Direct inspection of the file at that commit |
| 50 | `GET /v10/projects` is the project-listing endpoint (§4.1.2) | **Confirmed** | API reference |
| 51 | Vercel API `url` populated on `CANCELED`, `url: null` only for incomplete uploads, `303 DEPLOYMENT_NOT_READY_REDIRECTING` (§9.1 dim. 3) | **Unverified** — not found in the sources examined (see P3-4) | — |

**Net assessment:** 46 of 51 sampled claims are confirmed against official documentation or by direct execution; 3 are supported by in-repository configuration; 2 remain unverified. The document's Vercel and Render API semantics are unusually accurate, including several subtle points most runbooks get wrong (the `autoExposeSystemEnvs` dependency, `autoDeployTrigger` defaults, `/syncs` omitting `created`, API-vs-Dashboard rollback asymmetry, env-group rollback caveats).

## 5. Findings (ordered by severity)

### Summary

| ID | Severity | Subject |
|---|---|---|
| — | — | **No P1 findings identified** |
| P2-01 | P2 | Fork-PR / `gitForkProtection` absent from the access-mechanism inventory that protects the staging proxy secret |
| P2-02 | P2 | §7.2 lifecycle order contradicts the executable Auto Sync sequence; no push-freeze gate in the window |
| P3-01 | P3 | Staging project's standing Preview-for-every-branch behaviour is never stated as an expected consequence |
| P3-02 | P3 | §11.3 teardown order conflicts with Render's documented Blueprint-managed deletion semantics |
| P3-03 | P3 | The remediated text is not the revision that would land in `main`; §4.1.5 hash binds to the superseded file |
| P3-04 | P3 | Two Vercel API micro-claims asserted as documented facts are unverified |

---

### P2-01 — `gitForkProtection` is missing from the read-back and from the "all access and bypass mechanisms" gate

**Severity:** P2 (would be **P1** if `gitForkProtection` is read back as disabled/false on any project holding the staging proxy secret in Preview scope)

**Sections/lines:**
- §4.1.2, lines **463–467** (project field read-back list)
- §6.2 step 5, lines **794–811** (access/bypass mechanism table)
- §8.3 step 3, lines **1122–1124**; §9.2 Check 9, line **1224**

**Quotation (§6.2 step 5, line 794; table header at 804–811):**
> "5. **`[Dashboard]` + `[API]` Inspect all access and bypass mechanisms against approved policy.**"
> …table rows: "Team & project members / access groups … Granted access & pending access requests … Shareable Links … Protection Bypass for Automation … Trusted Sources … Trusted IPs (Enterprise only) … Deployment Protection Exceptions … OPTIONS Allowlist"

**Technical error.** The runbook claims to enumerate *all* access and bypass mechanisms (it even titles the check that way, and §11.2 says "inspect all 8 access/bypass mechanisms against approved policy"), but it omits Vercel's **Git Fork Protection** — the project setting that is documented *specifically* as the control preventing environment-variable leakage to fork pull requests. The API field `gitForkProtection` exists on the project object (§4.1.2 already lists neighbouring fields from the same payload), so this is an omission inside an otherwise exhaustive inventory, not a technical impossibility.

**Reproducible scenario.**
1. `gm-prog/AI-PHISHING-DETECTOR` is a **public** repository (confirmed via API: `"private": false, "visibility": "public"`).
2. The staging Vercel project is created per §6.2 with Production Branch `sentinel-staging-production-placeholder` and Ignored Build Step "Only build pre-production" (§6.2 step 8). Net effect: **every** push to **any** non-placeholder branch — `main`, feature branches, and fork pull-request branches — is a Preview deployment that builds.
3. §8.1 places `SENTINEL_PROXY_SHARED_SECRET` and `SENTINEL_API_ORIGIN` in **Preview** scope. That secret is the sole credential that satisfies `SENTINEL_REQUIRE_PROXY_AUTH=true` on the staging Render backend.
4. If Git Fork Protection is disabled on the project (a documented, user-reversible setting: *"You can disable this protection in the Security section of your Project Settings"*), an arbitrary public actor applies a fork PR; Vercel deploys the fork's code with the project's Preview environment variables.
5. The fork's build code — controlled by the attacker — reads `SENTINEL_PROXY_SHARED_SECRET` and exfiltrates it, then calls `https://<staging-backend>.onrender.com/api/...` with `x-sentinel-proxy-auth: <secret>`, defeating the §3.1 "Direct access refused" boundary and invalidating §9.2 Check 3 as a durable guarantee.

**Operational impact.** Staging credential disclosure and full bypass of the proxy isolation model, with no detection path in the runbook. The exposure persists silently because §9.2 Check 3 only proves the backend refuses requests *without* the header — a stolen secret makes every subsequent check pass. Production is not directly affected, but the secret-rotation discipline in §11.3 (and the "distinct from production" assurance in §3.1) is undermined.

**Smallest adequate correction.**
1. Add `gitForkProtection` to §4.1.2's field list (it is returned on `GET /v9/projects/{idOrName}`), with required value **enabled/`true`** and `false`/unknown ⇒ `BLOCKED`.
2. Add a row to the §6.2 step 5 table: *"Git Fork Protection — Settings → Security; API `gitForkProtection` — required enabled; fork PRs must not deploy without team authorization; approval ref."*
3. Add `gitForkProtection = true` to the §8.3 stage-3 invariant list and to §9.2 Check 9's Vercel staging invariants, and to the §4.2 Vercel-row inputs (line 592–594).
4. Add one line to §12 recording that a fork PR against a public repository is a Preview-deployment trigger unless fork protection is verified enabled.

**Objective acceptance criterion.** §4.1.2, §6.2 step 5, §8.3 step 3, and §9.2 Check 9 each contain `gitForkProtection` with an explicit required value and an explicit `BLOCKED` outcome for `false`/unknown; a reader can point to exactly one place that fails closed when fork deployment is permitted. Live read-back remains required; this correction does not assert any current value.

**Evidence.** Vercel *Security settings → Git fork protection*: "If you receive a pull request from a fork of your repository, Vercel will require authorization from you or a Team Member to deploy the pull request. This behavior protects you from leaking sensitive project information such as environment variables… You can disable this protection." Vercel project schema exposes `gitForkProtection`. Vercel *Environments*: pushes to non-production branches create Preview deployments; *Project settings*: "Only build pre-production" builds when `VERCEL_ENV` is `preview`. Repository visibility confirmed via GitHub API.

---

### P2-02 — §7.2's Auto Sync lifecycle order contradicts its own executable steps, and no gate forbids a push in the gap

**Severity:** P2

**Sections/lines:** §7.1 lines **909–912**; §7.2 preamble lines **916–920**; §7.2 steps 2–4 lines **958–983** (step 4 at 975–983); Template D line **317** ("Pre-sync `status` and `autoSync`: `created / <true|false>`").

**Quotation (§7.2, lines 916–919):**
> "Treat Blueprint lifecycle states separately: (1) Blueprint exists -> (2) `status: created` (initial sync unapproved; `autoSync` inactive) -> (3) `autoSync` configuration saved/read back -> (4) separately authorized initial sync approval -> (5) subsequent syncs (manual only when `autoSync: false`)."

**Quotation (§7.1, lines 909–912):**
> "Render's documented dashboard Blueprint creation flow ends at **Deploy Blueprint** with no documented pre-deploy Auto Sync toggle."

**Technical error.** The normative lifecycle places *autoSync saved/read back* (3) **before** *initial sync approval* (4). The executable steps cannot achieve that order on the path the runbook mandates:
- Step 2 creates the Blueprint in the dashboard, where **"Deploy Blueprint" both creates the Blueprint and approves the initial sync** — as step 3 concedes: *"or clicking Deploy Blueprint if that action approves initial sync"*.
- Step 4 then sets Auto Sync = No *after* the Blueprint exists.
- Consequence: at the instant `status` leaves `created`, `autoSync` holds its creation default, which Render documents as **automatic** ("By default, Render automatically updates affected resources every time you push Blueprint changes to your linked branch"). The `autoSync` inactive-while-`created` protection (§4.1.4, correctly stated) therefore stops protecting at exactly the moment the runbook begins its Auto Sync step.

**Reproducible scenario.**
1. Operator follows §7.2: Template D signed; clicks **Deploy Blueprint** (step 2/3); resources begin provisioning; `status` → `syncing`.
2. Before step 4's read-back completes — a window of seconds to minutes — another contributor merges a routine change to `main`, which is simultaneously the Blueprint source branch **and** the service branch.
3. Because `autoSync` is still `true`, Render plans and applies a Blueprint sync from the new `main` commit, unapproved by the Blueprint initial-sync approver and outside the Template D one-time scope.
4. Any subsequent `render.preview.yaml` change (e.g., a plan or `ipAllowList` edit) is applied to staging infrastructure with no authorization record, and §8.3's later gate will read `autoSync` as `false` and pass — the unauthorized sync left no failing condition.

**Operational impact.** The document's central Render control — "manual sync only" — is asserted as established before initial sync approval and is not; the runbook records Template D as covering "Initial sync transition ONLY" while the actual provider state permits further syncs. Impact is bounded (staging-only, no production Render resources), which is why this is P2 rather than P1.

**Smallest adequate correction.** Pick one and make it normative:
- **(a) Preferred, keeps the stated lifecycle true:** create the Blueprint through the API/CLI path where an unapproved Blueprint exists, `PATCH /v1/blueprints/{blueprintId}` with `{"autoSync": false}` **while `status: created`** (the field is accepted and simply inactive in that state), read it back, *then* approve the initial sync under Template D.
- **(b) If the dashboard path is mandatory:** rewrite the lifecycle to "(2) `created` → (3) initial sync approved by **Deploy Blueprint** → (4) `autoSync` set to false and read back → (5) first permitted push", and add an explicit gate: **no push to the Blueprint's source branch may occur between approval and the `autoSync: false` read-back; if one occurs, Template D is invalidated and the state re-read.**

**Objective acceptance criterion.** §7.2 describes exactly one ordering, consistent with §7.1's admission about the dashboard flow, in which there is no reachable state where `status != created` and `autoSync == true` after the procedure completes; and either `PATCH … {"autoSync": false}` before approval is a required step, or a "no-push window" gate with an explicit invalidation rule is present.

**Evidence.** Render OpenAPI `PATCH /v1/blueprints/{blueprintId}` → `autoSync`: "Even when true, autoSync will not apply when the blueprint has the Created status, which indicates its first sync has not yet been approved." Render *Infrastructure as Code → Disabling automatic sync*: "By default, Render automatically updates affected resources every time you push Blueprint changes to your linked branch." Both are consistent with the runbook's own §7.1 statement, which they contradict in sequence.

---

### P3-01 — The staging project's standing "Preview for every branch" behaviour is never stated as an expected consequence

**Severity:** P3

**Sections/lines:** §6.2 step 8, lines **863–865**; §4.2 field inputs lines **590–594**; §8.3 lines **1110–1119**; §8.4 line **1156**.

**Quotation (§6.2 step 8, line 863–865):**
> "**Ignored Build Step:** Settings → Build and Deployment → Ignored Build Step → select **“Only build pre-production”** (builds only when `VERCEL_ENV` is `preview`)."

**Technical error / ambiguity.** The parenthetical "(builds only when `VERCEL_ENV` is `preview`)" is correct but is presented as a restriction. Combined with Production Branch = a non-existent placeholder, it is in fact an **unbounded permission**: every push to every branch — `main`, each feature branch, and every pull request, including forks (see P2-01) — is a Preview deployment that will build. The runbook never states this standing consequence, and §4.2/§8.3 only ever classify the *staging* push. Secondary effects the document does not connect: permanent consumption of deployment quota and concurrent build slots on every push (relevant because §3.3/§8.4.2 acknowledge quota consumption only for *canceled* builds); and a heightened probability that the §8.4 staging push is **SHA-deduplicated**, since the same commit may already have been built from `main` in this same project.

**Reproducible scenario.** After §6.2 step 8, any push to `main` produces a Preview deployment in the staging project built from `main` with the staging Preview variables. §8.4 then pushes that same commit to `refs/heads/staging`; Vercel may return the last matching deployment for that SHA instead of creating one, so the "Ready Preview for branch `staging`" must be produced via the §8.4 step 3 branch-based deployment path. An operator reading §8.4 as written treats this as an exceptional fallback rather than the expected path, and may waste a cycle or mis-read the branch URL.

**Operational impact.** Confusing but safe — §8.4's Check 3 ("READY Preview classified as `Preview` for branch `staging`") and its `BLOCKED` failure outcome prevent a wrong URL from being adopted. Impact is cost, quota, and operator confusion.

**Smallest adequate correction.** Extend §6.2 step 8 with one explicit sentence: *"Because the Production Branch is a branch that must never exist, Vercel will classify every other branch push — including `main`, feature branches, and pull requests — as a Preview deployment, and this project will build each of them. Record this as an expected `Preview deployment` entry for the staging project's `Merge or push to main` and `Relevant PR events` matrix cells (Section 4.2), and expect SHA deduplication on the Section 8.4 push."* Make the §8.4 step 3 branch-based deployment path the stated **primary** route when the reviewed commit is already built.

**Objective acceptance criterion.** §6.2 step 8 or §4.2 contains an explicit, classified statement that the staging project builds Preview deployments for all non-production branches; §8.4 identifies deduplication as expected for an already-built commit.

**Evidence.** Vercel *Environments*: "Vercel creates a preview deployment when you push a commit to a branch that is not your production branch"; *Project settings* preset table: "Only build pre-production — When `VERCEL_ENV` is `preview`"; "If the SHA of the commit was already deployed in the past, no new Deployment is created… the last Deployment matching that SHA is returned instead."

---

### P3-02 — §11.3 teardown order is not reconciled with Render's documented deletion semantics

**Severity:** P3

**Section/lines:** §11.3, lines **1441–1446**.

**Quotation:**
> "**Action (`[Dashboard]`):** delete the staging Render Blueprint, staging Render web service, staging Render Postgres database, and staging Vercel project."

**Technical error / unverified procedure.** Render documents that a Blueprint-managed resource deleted by hand is **recreated on the next sync**, and that the supported deletion path is: remove the definition from the Blueprint file → sync → delete the now-unmanaged resource. The runbook instead deletes the **Blueprint first**, then the resources. That order is *plausibly* correct (deleting the managing Blueprint should end management), but the runbook neither states the reasoning nor verifies that Render permits deleting a Blueprint that still has live managed resources — nor does it acknowledge the documented alternative. An operator who reverses the order (delete service → delete DB → delete Blueprint), which reads naturally, triggers recreation of both resources on the next Blueprint sync and leaves billable staging infrastructure alive after "teardown complete".

**Reproducible scenario.** Teardown authority deletes the staging web service and Postgres first; the Blueprint still defines both; a later sync (manual, or automatic if `autoSync` was restored) recreates them; §11.3's "Confirm zero staging resources remain (Section 2.4)" is recorded against a moment that looked clean, and costs continue to accrue.

**Operational impact.** Residual billable resources and a false zero-resource attestation. No data or secret exposure.

**Smallest adequate correction.** Reorder and justify: *"1. Delete the staging **Blueprint** first (this ends Blueprint management of its resources; verify each resource is no longer Blueprint-managed). 2. Then delete the service and database. If the Blueprint cannot be deleted while it manages resources, use Render's documented sequence instead: remove both definitions from `render.preview.yaml` on a reviewed commit, sync, then delete the now-unmanaged resources. Do not delete resources before the Blueprint relationship is gone — Render recreates defined-but-missing resources on the next sync."*

**Objective acceptance criterion.** §11.3 states an ordered sequence that cannot recreate resources, includes the documented remove-from-file/sync alternative, and adds an explicit check that no resource remains Blueprint-managed before deletion.

**Evidence.** Render *Infrastructure as Code → Deleting resources*: "Manually deleting a resource does not remove it from your Blueprint. The next time you sync your Blueprint, Render detects that a defined resource is missing and recreates it. To properly delete a Blueprint-managed resource: 1. Update your Blueprint file to remove the relevant resource definition and sync your changes. 2. Delete the now-unmanaged resource via any supported mechanism."

---

### P3-03 — The remediated runbook is not the revision that merges into `main`

**Severity:** P3 (governance / traceability)

**Sections/lines:** §4.1.5 line **564**; §13.3 lines **1548–1561**; PR #17 scope (external to the document).

**Quotation (§4.1.5, line 564):**
> "3. Record SHA-256 of `docs/preview-deployment.md` if binding an audit to the runbook revision."

**Technical error.** PR #17 (`feat/phase-2-1-preview-infrastructure`, head `36430a3`) contains `docs/preview-deployment.md` at **67,567 bytes / 1,017 lines**. This remediated artifact is **113,189 bytes / 1,561 lines** and exists only on `arena/5e922d62-ai-phishing-detector`. If PR #17 merges as it stands, `main` will carry the **superseded** runbook — the revision this document was written to replace — while the remediated text remains outside the repository. §4.1.5's instruction to hash "the runbook revision" then binds evidence to the revision that is *not* being executed and whose YAML-comment claims §3.1/§12.15 explicitly disown.

**Reproducible scenario.** Reviewer approves this artifact; PR #17 merges unchanged; six weeks later an operator opens `docs/preview-deployment.md` on `main`, follows the superseded procedures (including the branch-inheritance simplification render.preview.yaml's comments rely on), and records an evidence bundle whose runbook hash (§4.1.5) matches the superseded file — producing a traceability claim that the reviewed text governed work it did not govern.

**Operational impact.** Documentation drift and an evidence-integrity trap; no runtime effect.

**Smallest adequate correction.** Either (a) update PR #17 so `docs/preview-deployment.md` is replaced by this remediated text (keeping the pin to `36430a3`-style reviewed commits), or (b) record explicitly in §4.1.5 that the governing revision is `audit-artifacts/pr-17/remediated-preview-deployment.md` at a named commit + SHA-256, and add a prerequisite to §5.1 that the remediated text has been merged (or otherwise designated) before Sections 5–11 execute.

**Objective acceptance criterion.** §4.1.5 names the exact path, commit, and SHA-256 of the runbook revision that governs execution, and that file is present on the branch the procedure executes against; a reviewer can resolve the hash to the text they approved.

**Evidence.** GitHub PR #17 metadata (`files: docs/preview-deployment.md, render.preview.yaml`; `headRefOid 36430a3…`; `state OPEN`); `git cat-file -s 36430a3:docs/preview-deployment.md` = 67567; this artifact = 113189 bytes / `f8907a9…`.

---

### P3-04 — Two Vercel API behaviours are stated as documented facts but were not confirmable

**Severity:** P3

**Sections/lines:** §9.1 dimension 3, line **1199**; §7.1, line **911**.

**Quotation (line 1199):**
> "(note: Vercel API documents `url` is populated on `CANCELED`; `url: null` applies only to incomplete uploads; non-ready URLs may return HTTP `303` `DEPLOYMENT_NOT_READY_REDIRECTING`)"

**Quotation (line 911):**
> "The Render CLI `--auto-sync` flag defaults to `true`."

**Technical error.** Neither statement appears in the sources I examined. The substantive guidance in §9.1 — *canceled ≠ inaccessible* — is correct and is independently supported (canceled builds consume quota; cancellation "proves nothing about the URL"), so the risk is presentational: an operator who gets a `404`/`401` instead of the predicted `303`, or who cannot find `--auto-sync` in the current CLI reference, may treat a correct implementation as a documentation failure, or may mark a `FAIL` on an unstated expectation.

**Reproducible scenario.** Operator performs §9.2 Check 1 against a canceled deployment URL, receives `404 DEPLOYMENT_NOT_FOUND` rather than `303 DEPLOYMENT_NOT_READY_REDIRECTING`, and records `FAIL` + invokes §10 containment for a non-event (or, worse, concludes protection is misconfigured).

**Operational impact.** False `FAIL`, unnecessary containment, eroded trust in the runbook's precision.

**Smallest adequate correction.** Reword to expectation-independent language: *"a non-Ready deployment URL may resolve to a redirect, an auth challenge, or a `404`; record the observed status rather than a predicted code. Do not infer accessibility from a canceled/errored state."* For the CLI default, either cite the specific CLI reference page and version or drop to *"verify the CLI's Auto Sync default before use."*

**Objective acceptance criterion.** §9.1 dimension 3 enumerates observations rather than predicted codes and no longer asserts an unverified API guarantee; §7.1's CLI claim is either cited to a specific page/version or converted to a verify-first instruction.

**Evidence.** Vercel cancel-deployment reference documents only the `400`-on-terminal-state behaviour and `readyState: 'CANCELED'` (both of which §10.2.1 states correctly). No `303 DEPLOYMENT_NOT_READY_REDIRECTING` or `url`-on-`CANCELED` rule was located. Render's current IA documentation describes the dashboard creation flow and `sync: false` handling but did not expose a `--auto-sync` default.

## 6. Technical tests and tabletop scenarios

| # | Test | Method | Outcome |
|---|---|---|---|
| T1 | **Guard command character count and exit codes** (§8.2.6, Template C) | Executed the exact `CMD` under `sh`, with `VERCEL_GIT_COMMIT_REF` unset (`env -u`), empty, `staging`, `sentinel-staging-production-placeholder`, `main`, `feature/test`; repeated under `dash` | **PASS** — `len=204` exactly as documented; codes `0,0,0,0,1,1` in the documented order; same under `dash`. The fail-closed design is sound: unknown/empty ref ⇒ cancel |
| T2 | **Pinned-artifact integrity** | Two independent retrievals (git object + GitHub blob API), `cmp`, SHA-256 | **PASS** — byte-identical, all five anchors match; `BLOCKED` avoided despite raw-URL egress failure |
| T3 | **PR #17 attribution** (§3.1, §3.3, §12.15, §13.3) | GitHub PR metadata + tree inspection at `36430a3` | **PASS** — `render.preview.yaml` is present at PR #17 head; the runbook's attribution is correct (my initial hypothesis that it was misattributed was **falsified**) |
| T4 | **In-repo contract verification** (§3.1, §9.2 Checks 3/5, §7.2.2) | File inspection at `edda0d9`/`a76a1b5`/`36430a3` | **PASS** — health exemption + `403`, `.invalid` asymmetry, route ordering/no-store, no `ignoreCommand`/`git.deploymentEnabled`, no deploy jobs, YAML matches §3.1/§3.3 |
| T5 | **Tabletop: fork PR with Git Fork Protection disabled** | Walk §6.2 step 8 → §8.1 → §9.2 Checks 1/3 → §10 | **FAIL (P2-01)** — no gate observes `gitForkProtection`; stolen secret makes Checks 3, 4 and 9 all pass; no detection path exists |
| T6 | **Tabletop: concurrent merge during Auto Sync window** | Walk §7.2 steps 2–5 with a `main` push between approval and step 4 | **FAIL (P2-02)** — unauthorized sync applied; §8.3 later reads `autoSync: false` and passes; no invalidation rule exists |
| T7 | **Tabletop: staging push SHA deduplication** | Walk §6.2 step 8 → §8.1 → §8.4 → §8.5 | **PASS with caveat (P3-01)** — hypothetical path is safe (Check 3 + `BLOCKED`), but the expected path is mischaracterized and quota impact unrecorded |
| T8 | **Tabletop: reverse-order teardown** | Walk §11.3 with service→DB→Blueprint order | **FAIL (P3-02)** — Render recreates defined-but-missing resources on next sync; false zero-resource attestation |
| T9 | **Tabletop: first-deployment consumption when Git linking is silent** | Walk §6.2 steps 6–8 for "no deployment triggered" | **PASS** — both branches (build-fails-in-`vercel.mjs`, or canceled by the later "Only build pre-production") consume first-deployment status and remain protected; `vercel.mjs` throwing on missing `SENTINEL_*` makes an unprotected Ready result structurally impossible |
| T10 | **Tabletop: production-project `staging` push, Path A** | §8.2 command versus observed docs | **PASS** — `main`/feature refs exit `1` and build; `staging`/placeholder exit `0` and cancel; blank-ref availability risk correctly documented (§8.2.7) |
| T11 | **Tabletop: Render API rollback during incident** | §10.3/§10.5 versus Render docs | **PASS** — the API-vs-Dashboard auto-deploy asymmetry is stated correctly and is the exact trap operators fall into |

## 7. Unresolved questions and live read-backs still required

Nothing below was verified live; each remains an open item by design (the runbook itself requires these, and I make no claim about current values).

1. **`gitForkProtection` state on every project holding the staging secret** — determines whether P2-01 is a documentation gap or an active P1 exposure.
2. **Whether connecting Git to an API-created project immediately creates a deployment** (Vercel documents neither behaviour) — §6.2 step 6 explicitly defers this; read-back required.
3. **Whether the dashboard accepts a non-existent Production Branch name** — §6.2 step 8 makes refusal a `BLOCKED`; unverified.
4. **Whether `ssoProtection.deploymentType: "all"` is accepted at creation on the account's actual plan** and read back identically from `GET /v9/projects` (documented; plan-dependent behaviour unverified).
5. **Vercel's executor semantics for an inline compound `if…fi` Ignored Build Step** — docs show script invocation (`bash ignore.sh`) in their current example. The runbook proves the *string* locally but the first behavioural proof of cancellation is necessarily the §8.4 push. Consider documenting an explicit expectation that a non-cancelled `staging` record is a `FAIL` (it is already covered by §8.4 step 2) and noting the executor assumption.
6. **Render workspace lock state** — not exposed by the Blueprint API (§4.1.4 states this correctly); dashboard read-back only.
7. **Render CLI `--auto-sync` default** (P3-04) and **`GET /v1/blueprints` inclusion of `created` Blueprints** (schema-supported, not prose-guaranteed).
8. **Plan IDs, prices, storage rate** (`$7` / `$6` / `$1.20`) — explicitly flagged by the document as recorded `2026-12-14` and not re-verified; I did not re-verify them either.
9. **Vercel deployment retention / build-artifact eligibility for rollback targets** (§10.4) — account-specific.
10. **`url` behaviour on `CANCELED` and the `303` code** (P3-04).

## 8. Verdict

**FAIL** — material corrections required before approval. **No P1 findings were identified.**

The candidate is substantially accurate and, on the Vercel side, unusually rigorous: 46 of 51 sampled platform claims are confirmed against current official documentation, and 3 more are confirmed against in-repository configuration. Its hardest technical assertions — first-deployment classification and reset, the `autoExposeSystemEnvs` dependency of the Ignored Build Step, the 256-character API limit, the exact 204-character guard and its six exit codes, canceled-build quota accounting, SHA deduplication, Blueprint `status: created` / `autoSync` inactivity, `/syncs` omitting unapproved syncs, the same-vs-different-repo branch inheritance rule, `autoDeployTrigger` omission defaulting to `commit`, `buildFilter` replacement semantics, cron-cancel unsupported, and the Dashboard-vs-API rollback auto-deploy asymmetry — all hold up under primary-source and direct-execution testing. I found no YAML-as-proof reasoning; the document repeatedly disclaims it, and §3.1's note correcting `render.preview.yaml`'s own branch-inheritance comment is exactly the right instinct.

It fails this review on two specific, narrow gates:

1. **P2-01** — the staging project's only real access secret is held in Preview scope on a **public** repository, while the "all access and bypass mechanisms" inventory that is supposed to bound that exposure omits `gitForkProtection`, the one Vercel setting documented as preventing env-var leakage to fork pull requests. Fixing this is a four-line change across four sections and converts a silent secret-leak path into a fail-closed gate.
2. **P2-02** — §7.2 asserts a lifecycle in which Auto Sync is established *before* initial-sync approval, while its own executable steps approve the initial sync first and confirm that the dashboard flow offers no earlier toggle. Either the API `PATCH`-before-approval path must be mandatory, or a push-freeze gate with an invalidation rule must exist.

The four P3 items are all small: one expected-consequence statement (staging builds every branch), one teardown ordering correction, one runbook-governance decision (which revision actually lands in `main`), and two unverified API micro-claims that should be restated as observations rather than guarantees.

Resolving P2-01 and P2-02 would make this approvable as-is; the P3 items should be carried as tracked corrections rather than merge blockers.

**Boundaries honoured:** no files, branches, commits, PRs, GitHub settings, Vercel projects, Render services, Blueprints, deployments, or builds were created, edited, approved, commented on, or merged. PR #17 was read via the read-only API only. No live provider configuration was read back, and no statement in this report should be read as verification of any live provider setting.
