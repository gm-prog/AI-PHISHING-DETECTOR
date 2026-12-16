# SENTINEL AI — Preview (staging) deployment runbook

Operator runbook for testing the same-origin Vercel → Render proxy against a
fully isolated staging environment.

> **Status of this document:** repository-only. Creating this document (PR
> #17) changed no provider settings, created no cloud resources, set no
> secrets, and triggered no deployments. Every step below is executed manually
> by an authorized operator in the Render and Vercel dashboards. Following the
> runbook creates the separate staging resources and changes **at most one**
> production-project setting: the production Vercel project's **Ignored Build
> Step**, narrowed to cancel builds of the `staging` branch and the
> placeholder name `sentinel-staging-production-placeholder` (no such
> branch exists), and to fail closed when `VERCEL_GIT_COMMIT_REF` is
> missing (Section 6, Stage 5). That command requires the project to
> already expose system
> environment variables; that checkbox is read back, not changed. If it is
> unchecked, or if the current step is “Only build pre-production”, the
> operator is **BLOCKED**. The Ignored Build Step changes no variable,
> domain, or deployment and does not deploy anything to production.
> Production `render.yaml`, the production
> Render service, and the production Vercel project's variables/domains are
> not otherwise modified.
>
> **PR #17 merge prerequisite:** before PR #17 is merged into `main`, the
> **PRE-MERGE PROVIDER DEPLOYMENT SAFETY GATE** below must pass. It is a
> read-only operator audit of Vercel and Render provider settings; passing
> it authorizes no deployment, merge, or provider-setting change by itself.

## PRE-MERGE PROVIDER DEPLOYMENT SAFETY GATE

**This gate must pass before PR #17 is merged into `main`.** Merging PR #17
changes `main`. Existing Vercel and Render Git integrations may automatically
deploy that change depending on their actual provider-side configuration,
and nothing in this repository proves those provider settings. The gate is a
read-only, operator-executed provider audit; it is not satisfied by reading
or approving this document. **No deployment, merge, or provider-setting
change is authorized by passing this documentation review alone.**

This gate is executed **before** the PR #17 merge. The staging provisioning
steps in Sections 3–7 are executed **after** the merge (Section 3 requires
PR #17 to be merged so Render and Vercel read `render.preview.yaml` and
`frontend/vercel.mjs` from `main`). The gate adds a pre-merge check; it does
not replace, reorder, or weaken the existing isolation requirements. In
particular, the staging branch discipline is unchanged: staging deployments
never originate from a push to `main` (Section 6 step 3). The PR #17 merge is
itself a change to `main`, and its provider consequences are exactly what
this gate inventories.

### Ground rules

- **Read-only.** Inspect dashboards/read APIs only. Do not trigger a
  deployment, redeploy, Blueprint sync, or build; do not change any Vercel or
  Render setting (including disabling auto-deploy or Blueprint Auto Sync); do
  not create branches, push, merge, delete projects, or rotate secrets during
  this audit.
- **Evidence-based provider-account inventory.** Inventory every Vercel
  account/team and every Render account/workspace known to have owned,
  configured, or deployed `gm-prog/AI-PHISHING-DETECTOR`, including personal
  accounts, team/org accounts, legacy or delegated owners, and any account
  used for an earlier integration. Reconcile that inventory against
  available GitHub integration evidence and provider access. **Do not assume
  the currently connected ChatGPT account, or the currently signed-in
  dashboard/CLI account, is the complete provider inventory.** Obtain the
  operator's completeness attestation below. The gate is **BLOCKED** if a
  known account is inaccessible, an identified project/service remains
  uninspected, or evidence indicates an additional unaccounted owner.
  Investigate any actual evidence of additional provider ownership; do not
  ignore it.
- **Observed settings only.** Do not infer actual dashboard settings from
  repository files (`render.yaml`, `render.preview.yaml`,
  `frontend/vercel.mjs`, workflows). Those files are contracts/desired
  configuration, not evidence of provider state. Read back each provider's
  live setting directly.
- **Non-secret evidence only.** Record account/team/workspace slugs, names,
  and non-secret IDs, project/service/Blueprint names and non-secret URLs,
  settings values, dates, and operator identity. Never record tokens, API
  keys, cookies, session data, environment-variable values, connection
  strings, or other secrets in the audit record, PR, ticket, or logs.
- **Fail closed.** If ownership, inventory completeness, or any relevant
  setting cannot be verified, the gate remains **BLOCKED** and PR #17 must not
  be merged. Do not work around a missing readback by disabling provider
  automation, changing a setting, deleting a project, or assuming a default.

### Vercel verification

1. **Identify every Vercel account/team** known to own or have configured
   `gm-prog/AI-PHISHING-DETECTOR`. Record each non-secret account/team
   identity (for example team name/slug/ID, account username/ID). Check all
   known accounts/teams, not only the one currently open.
2. **Inventory all projects linked to the repository** in every identified
   account/team: production, any staging project, duplicate/abandoned
   projects, and any other project whose Git integration points at
   `gm-prog/AI-PHISHING-DETECTOR`. Record project names and non-secret
   identifiers. An incomplete or uncertain project list is **BLOCKED**.
3. **Read back each relevant project's Git integration and deployment
   configuration:**
   - Git integration: which Git provider/repository is connected
     (`gm-prog/AI-PHISHING-DETECTOR`) and whether automatic Git deployments
     are configured (including any branch/preview deployment settings shown
     in the dashboard).
   - **Production Branch** exact current value (Project Settings →
     Environments → Production → Branch Tracking), including any placeholder
     or unexpected branch name.
   - Ignored Build Step exact current value (preset or custom command), and
     whether access to system environment variables is enabled, when shown.
   - Any other setting the dashboard exposes that affects whether a push to
     `main` builds a deployment.
4. **Determine the merge consequence for every relevant project:** would
   merging PR #17 into `main` trigger a **Production** deployment, another
   deployment (for example Preview), or no deployment? Base this only on the
   read-back settings. Record the actual observed behavior and evidence. If
   the settings needed to answer cannot be read back, the gate is
   **BLOCKED**.

### Render verification

1. **Identify every Render account/workspace** known to own or have
   configured `gm-prog/AI-PHISHING-DETECTOR`. Record each non-secret
   workspace/account identity (for example workspace name/slug/ID, owner
   identity). Check all known workspaces, not only the one currently open.
2. **Inventory all services and Blueprints linked to the repository** in
   every identified workspace: production services (for example
   `ai-phishing-detector-backend`), any staging service, any other service or
   background worker/cron job linked to `gm-prog/AI-PHISHING-DETECTOR`, and
   every Blueprint instance linked to the repository (production Blueprint
   pointing at `render.yaml`, any staging Blueprint pointing at
   `render.preview.yaml`, and any other Blueprint). Record service and
   Blueprint names and non-secret identifiers. An incomplete or uncertain
   inventory is **BLOCKED**.
3. **For every relevant Render service, read back and record:**
   - the linked repository (`gm-prog/AI-PHISHING-DETECTOR`);
   - the actual deployment branch shown in the dashboard (exact branch name;
     note whether it is explicitly set or inherited from the default branch);
   - the actual auto-deploy trigger as displayed in the dashboard (for
     example enabled on commit/push, off/manual only, or after CI checks
     pass — record the exact observed value);
   - whether a merge to `main` would initiate a deployment of that service.
   If the branch or trigger cannot be read back, the gate is **BLOCKED**.
4. **Inspect Blueprint Auto Sync separately for every relevant Blueprint.**
   For each Blueprint, open its Blueprint Settings page and read back:
   - the **Auto Sync** value (Yes/No) exactly as saved;
   - the Blueprint's linked/source branch (the branch from which Render reads
     the Blueprint file, e.g. `render.yaml` or `render.preview.yaml`);
   - whether a merge to `main` would automatically apply Blueprint changes
     (if Auto Sync is on and the Blueprint source branch is `main`, it would)
     and which resources would be affected.
   Blueprint Auto Sync is a distinct control from the service's
   `autoDeployTrigger`; verify both, as neither substitutes for the other.
5. **Do not infer actual dashboard settings from `render.yaml` (or
   `render.preview.yaml`) alone.** For example, `render.yaml` contains no
   `branch:` or `autoDeployTrigger:` field, but the live dashboard values
   still govern behavior; only the observed readback counts.

### Required audit record

Complete and retain an operator-readable audit record with the PR #17 merge
decision (for example attached to the PR review/approval record or an
operator audit log). It must contain at least:

| Field | Required content |
| --- | --- |
| Provider | `Vercel` or `Render` |
| Provider account/team/workspace identity | Non-secret identifier(s) only (name, slug, username, ID) |
| Relevant project/service/Blueprint identity | Project, service, or Blueprint name and non-secret ID/URL |
| Repository and branch | `gm-prog/AI-PHISHING-DETECTOR` plus the exact branch read back (Vercel Production Branch; Render service deployment branch and Blueprint source branch) |
| Observed deployment-trigger settings | Exact read-back values: Vercel Git integration, Production Branch, Ignored Build Step and system-variable exposure as applicable; Render service `autoDeployTrigger` and deployment branch, Blueprint Auto Sync and linked branch |
| Can a merge to `main` trigger deployment? | One of `Yes — Production`, `Yes — other/Preview`, `No`, or `BLOCKED — unverified`, naming the project/service/Blueprint and what would trigger it |
| Evidence | Dashboard page/API read, non-secret screenshot/export reference, exact read-back, operator name/role, and read-back time/date (UTC) |
| Verification date | Date the readback was performed and recorded |

Record one row/entry per relevant Vercel project, Render service, and Render
Blueprint.

**Operator completeness attestation (required).** Record the operator's
name/role and verification date with a statement substantially as follows:

> I attest that, to the best of my knowledge, the provider-account inventory
> above is complete: every Vercel account/team and Render account/workspace
> that owns or has configured `gm-prog/AI-PHISHING-DETECTOR` has been
> identified and recorded, and every relevant project, service, and
> Blueprint has been read back as shown.

Without this attestation, the gate is **BLOCKED**.

### Zero-resource inventory evidence

A zero-resource result must be distinguishable from an incomplete or
inaccessible inventory. Apply these rules under the fail-closed policy:

1. When an inspected provider account/team/workspace has zero relevant
   projects, services, or Blueprints, record an explicit zero-resource
   result.
2. The record must identify the provider, account/team/workspace, inventory
   surface inspected, date/time (UTC), scope, result count (`0`), and
   supporting evidence.
3. Confirm that the inventory was fully enumerated, including pagination
   where applicable.
4. A failed API call, inaccessible account, incomplete listing, missing
   permission, or unavailable inventory surface must never be interpreted
   as zero resources. If the missing coverage cannot be completed using
   another authoritative read-only source, record it as **BLOCKED**.
5. Where an API omits a resource category (for example, Render's
   approved-Blueprint listing excludes Blueprints awaiting first approval),
   use an appropriate dashboard inspection or other authoritative
   read-only evidence before recording zero.
6. When no relevant resource exists, there is no project/service-specific
   deployment setting to read back. Record the verified absence explicitly
   rather than inventing a settings row.
7. The operator completeness attestation remains mandatory. A zero-resource
   result does not remove that requirement.

### Gate decision

- **PASS** only when: all Vercel accounts/teams and Render
  accounts/workspaces have been identified and recorded; the completeness
  attestation is recorded; every relevant Vercel project, Render service, and
  Render Blueprint has been read back directly and recorded with evidence and
  verification date; and for each one it is established from observed
  settings whether merging PR #17 into `main` can trigger a deployment and
  what kind.
- **BLOCKED** if any account/team/workspace ownership or inventory
  completeness cannot be verified, any relevant project/service/Blueprint
  cannot be identified or read back, any setting or trigger cannot be
  determined, or the operator cannot make the completeness attestation. Do
  not merge PR #17 while the gate is blocked.
- If verified evidence shows that merging PR #17 into `main` would trigger a
  Production deployment or any other deployment, record that observed
  behavior explicitly; never assume the merge is deployment-free. Passing
  this gate records and surfaces the consequence for the merge decision — it
  neither authorizes nor performs that deployment. If the observed behavior
  is unexpected or its scope cannot be determined, the gate is **BLOCKED**
  pending separate, explicitly authorized resolution.
- Passing this documentation review alone authorizes **no** deployment,
  merge, or provider-setting change. Do not disable provider automation,
  edit `render.yaml`/`render.preview.yaml`, delete provider resources, or
  push anything to `main` as a workaround for a blocked gate.

## 1. Architecture and isolation guarantees

```text
Browser ──/api/*──> Vercel STAGING project (Preview deployment)
                      │  server-side rewrite, injects X-Sentinel-Proxy-Auth
                      ▼
                    Render STAGING backend ──> Render STAGING Postgres
                    (ai-phishing-detector-backend-staging)
```

Isolation from production rests on all of the following; removing any one of
them breaks the guarantee:

| Boundary | Mechanism |
| --- | --- |
| Separate Render resources | `render.preview.yaml` defines its own uniquely named web service and database. It is created as a **separate Blueprint instance** pointing at `render.preview.yaml`; any existing production Blueprint continues to point at `render.yaml`. |
| Separate database | `DATABASE_URL` is wired with `fromDatabase` to the staging database defined in the same file. Alembic (backend/alembic/env.py) resolves the same `DATABASE_URL`, so `preDeployCommand` migrations can only reach that database. Never repoint it at the production database in the dashboard. |
| No SQLite fallback | `ENVIRONMENT=staging` makes `backend/app/config.py` fail closed at startup if `DATABASE_URL` is missing/blank/SQLite/malformed. Only `development`/`test` may fall back to SQLite. |
| Separate proxy secret | `SENTINEL_PROXY_SHARED_SECRET` is `sync: false` (operator-supplied, never committed), staging-only, and distinct from any production secret. The app rejects secrets shorter than 32 characters or containing non-printable-ASCII/space characters. |
| Direct access refused | `SENTINEL_REQUIRE_PROXY_AUTH=true` on the staging backend: requests to the public Render hostname without the proxy header are rejected (403) on protected routes. Generate the secret with `openssl rand -hex 32`. |
| No automatic deploys | Two independent Render controls, both required: (1) service `autoDeployTrigger: 'off'` — no code deploys on commits to the service branch; (2) **Blueprint Auto Sync = No** (Blueprint Settings page in the dashboard, set before the initial sync) — no automatic application of Blueprint-file changes on pushes to the Blueprint's linked branch; infrastructure changes apply only via **Manual sync**. Neither substitutes for the other (Section 5). Render Blueprint previews: top-level `previews.generation: 'off'`. Vercel staging project: preview-only build (Section 4). |
| Pinned branches | Render Blueprint **source** branch (branch Render reads `render.preview.yaml` from — dashboard setting at Blueprint creation) and the service **deployment** branch (`branch:` pin in `render.preview.yaml`) are different fields. Both are `main`: the proxy-aware code (PR #16) is merged to `main` and was verified to support this Blueprint before the pin was set, and this file lands on `main` with PR #17. The explicit pin means deployed code is a reviewed choice, not the omission default; changing either branch deliberately requires reviewing and re-verifying the other (Section 5). |
| Preview-scoped Vercel vars | `SENTINEL_API_ORIGIN` and `SENTINEL_PROXY_SHARED_SECRET` exist **only** in the staging project's Preview scope. They are never added to any production Vercel project, and no production credential or backend origin is copied into the staging project. |
| No staging build in the production Vercel project | Applies only when the topology decision (Section 3) finds a relevant production Vercel project (Path A). Where that project and the staging project integrate the same repository, a GitHub push to `staging` is seen by both. The **production** project's custom Ignored Build Step cancels any new deployment whose `VERCEL_GIT_COMMIT_REF` is `staging` or `sentinel-staging-production-placeholder`, and fails closed (cancels) when that variable is empty (Section 6, Stage 5); it only sees the variable if the project already exposes system environment variables, which must be read back. Verified by settings read-back and by a CANCELED record whenever a new record is created; when Vercel deduplicates an already-deployed commit SHA, no new record is created and no build runs. Without the gate, a `staging`-only SHA would build an unintended Preview there with the production project's Preview-scoped variables. With no relevant production project (Path B), the verified zero-resource record replaces this check; the production-project guard is not applicable. |
| No public database ingress | The staging database `ipAllowList` is empty (private network only; service and database are both in `oregon`). Add an operator CIDR only deliberately. |
| Forwarded IPs untrusted | `SENTINEL_TRUST_PROXY_CLIENT_IP=false` until a live Preview deployment proves how Vercel populates forwarding headers for an external rewrite. |

Rate limiting: `RATE_LIMIT_STORAGE_URI=memory://` is verified safe for
staging from application source — Redis is required only when
`ENVIRONMENT=production` (`backend/app/config.py`). The staging service runs
exactly one instance (`numInstances: 1`), so per-process limits stay coherent.
Limits reset when the instance restarts/redeploys; acceptable for staging.
Do not scale beyond one instance without switching to a shared Redis store.

Cookies: behind the same-origin proxy, API cookies are first-party to the
Vercel staging origin, so the staging Blueprint sets
`AUTH_COOKIE_SAMESITE=lax` with `AUTH_COOKIE_SECURE=true` (production uses
`none` because it is cross-site there). Live `Set-Cookie` propagation through
the Vercel external rewrite is **not yet verified** — Section 6 includes the
browser check that verifies it.

## 2. Resource inventory and cost

Verified 2026-12-14 against Render's published pricing/blueprint docs
(see Sources). Re-confirm on the Blueprint sync review screen before
approving creation — prices and plan IDs are provider-controlled.

| Resource | Blueprint identifier | Plan | Verified price |
| --- | --- | --- | --- |
| Web service `ai-phishing-detector-backend-staging` | `0.5c-512mb` (cheapest paid web plan; paid is required for `preDeployCommand`) | 0.5 CPU / 512 MB | $7/month |
| Postgres `ai-phishing-detector-db-staging` | `0.1c-256mb` (cheapest paid Postgres) | 0.1 CPU / 256 MB / 100 connections | $6/month |
| Postgres storage | `diskSizeGB: 5` | first 1 GB included; additional storage billed at published $0.30/GB/month (4 GB beyond the included 1 GB at 5 GB provisioned) | $1.20/month |
| Render pipeline minutes (build + preDeploy) | — | included workspace allotment first; overage billed by Render | confirm in dashboard |

**Verified compute subtotal: $13/month** before storage/pipeline overage.
Plan budget: $13 + $1.20 storage = roughly $14.20/month while staging exists,
excluding pipeline overages; delete the Blueprint resources when testing is
finished.

Deliberately avoided: the Postgres `free` plan ($0) — free Render Postgres
databases **expire 30 days after creation** (then a 14-day grace period, then
deletion). Also avoided: legacy plan names and any Redis/Key Value instance
(unnecessary with one backend instance and `memory://` rate limiting).

The Vercel staging project uses a Preview deployment of the frontend; verify
any Vercel plan/usage implications in that project's dashboard before relying
on them for a cost claim.

## 3. Prerequisites

- Authorized access to the Render workspace(s) and Vercel team(s)
  identified by the provider audit — at minimum the scope that hosts the
  repository (to create *separate* staging resources — never modify
  existing production variables, domains, deployments, services, or the
  Render Blueprint). There is **exactly one narrow exception**, and only
  when a relevant production Vercel project exists (Section 3 topology
  decision, Vercel Path A): the production
  Vercel project's **Ignored Build Step** must cancel builds whose
  `VERCEL_GIT_COMMIT_REF` is `staging` or
  `sentinel-staging-production-placeholder`, and must fail closed
  (cancel) when that variable is missing (Section 6, Stage 5); it
  changes no variable, domain, or deployment. That command only sees the
  variable if the project's **Enable access to System Environment
  Variables** setting is already checked; if it is unchecked, or if the
  current step is “Only build pre-production” (which cancels `main`
  production builds), creating the `staging` branch is **BLOCKED** — do
  not tick the exposure checkbox or edit a pre-existing “Only build
  pre-production” step to unblock yourself, because either is a
  production policy change this runbook does not authorize. If the
  Ignored Build Step cannot be set and read back, creating the `staging`
  branch is likewise **BLOCKED** — do not push it and hope to delete the
  resulting deployment afterward. The
  no-push redeploy path (3(a)) remains available only once a Preview
  deployment already exists; the Git-reference fallback (3(c)) still
  needs the `staging` branch to exist, so it does not bypass this gate.
- PR #17 merged, so Render and Vercel read `render.preview.yaml` and
  `frontend/vercel.mjs` from `main`. The proxy-aware code (PR #16) is on
  `main` and was verified against this Blueprint's contract
  (`ENVIRONMENT=staging` fail-closed PostgreSQL, `memory://` rate limiting,
  proxy-auth/secret validation, Alembic `DATABASE_URL` resolution) before
  the service branch was pinned to `main`. **STOP if `render.preview.yaml`
  is not yet on `main`** — staging is provisioned from the merged files,
  not from a feature branch.
- `openssl` (or equivalent) to generate the staging proxy secret locally.
  Never paste it into git, tickets, chat, or shell history files.

### Production-resource topology (decide before proceeding)

The provider audit may find that no production Vercel project, Render
service, or Render Blueprint exists for this repository. That is a valid
state. Assess Vercel and Render **independently**; one provider may have
production resources while the other has none. A verified absence is a
recorded zero-resource finding, not an unknown state, and not a reason to
create production infrastructure for this runbook.

**Unknown is not absent.** The affected provider path stays **BLOCKED**
for any inaccessible known account, incomplete provider inventory,
incomplete pagination, missing permission, uninspected known
project/service/Blueprint, or API result that omits a category with no
authoritative read-only alternative. Apply the Zero-resource inventory
evidence rules in the pre-merge gate before recording zero. Do not claim
that all provider accounts everywhere were inspected unless the
operator's completeness attestation supports that conclusion.

| Vercel | Render | Required behavior |
| --- | --- | --- |
| Relevant production project exists | Relevant production service or Blueprint exists | Inspect both actual settings (Path A for each) |
| No relevant production project | Relevant production service or Blueprint exists | Record Vercel zero-resource evidence; production-project Vercel settings are not applicable; inspect Render |
| Relevant production project exists | No relevant production service or Blueprint | Inspect Vercel; record Render zero-resource evidence; Render settings read-backs are not applicable |
| No relevant production project | No relevant production service or Blueprint | Record both zero-resource findings; set up the staging project and Blueprint independently |

**Vercel decision.**

- **Path A — relevant production Vercel project exists:** identify the
  project linked to `gm-prog/AI-PHISHING-DETECTOR`; read its actual Git
  integration and exact Production Branch; inspect its existing Ignored
  Build Step and system-environment-variable exposure. Apply the Section 6
  production-project branch guard only when this project exists. Preserve
  its current behavior for production and all other Git refs. Never infer
  live settings from repository files.
- **Path B — no relevant production Vercel project exists:** permitted
  only after the inventory is completely enumerated under the
  Zero-resource inventory evidence rules. Record the explicit zero-resource
  result, the account/team scope, and supporting evidence. State that no
  production-project Git or deployment settings exist to read back, and
  mark the production-project settings inspection **not applicable**. Do
  not invent a Production Branch or Ignored Build Step value. Do not
  create a production project, change team defaults, or edit unrelated
  Vercel projects to satisfy the runbook. If any known account is
  inaccessible or the inventory is incomplete, this path is **BLOCKED**,
  not absent.

**Render decision.**

- **Path A — relevant production Render resources exist:** inspect each
  production service linked to the repository (actual deployment branch,
  actual `autoDeployTrigger`, whether a merge to `main` can deploy it) and
  each relevant Blueprint separately (source branch, Auto Sync read-back,
  whether a merge to `main` can sync it). A standalone service still needs
  inspection when no Blueprint exists. A Blueprint still needs inspection
  when no production web service is found.
- **Path B — no relevant production Render resources exist:** permitted
  only after complete inventory evidence. Record zero services and zero
  relevant Blueprints (and zero Postgres/Key Value resources where relevant
  to the inventory) with the exact workspace and evidence. State that no
  production service deployment settings or Blueprint Auto Sync settings
  exist to read back. Do not invent service IDs, branch settings, or Auto
  Sync values. Do not provision production infrastructure, modify a
  production Blueprint, or create a substitute. Render's Blueprint API
  listing omits unapproved first-sync Blueprints: close that gap with a
  dashboard inspection or another authoritative read-only source before
  claiming zero.

Where the production-project guard or a production settings read-back is
not applicable under Path B, the staging requirements in Sections 4–7
still apply in full.

## 4. Vercel staging project (create FIRST, configure fail-closed)

Verified against current official Vercel documentation (see Sources):
the **first deployment of a new project is always a Production
deployment** — even when imported from a non-production branch, and even
via `vercel deploy --target=preview` — and it builds with **Production**
environment variables (Preview-scoped variables are not available to it).
A failed, errored, or **canceled** first deployment still counts as the
first deployment; **deleted deployments do not count** — if every
deployment is deleted, the next one is again treated as first. Production
domains serve nothing until a Production deployment *succeeds*. After
that first deployment, deployments from branches other than the
production branch are Preview deployments using Preview variables.

Two consequences shape this section (an earlier draft got both wrong):

- **Do not delete the first deployment.** Canceling/failing it is fine and
  useful — it *consumes* first-deployment status — but deleting all
  deployments resets it, and the next deployment becomes Production again.
- **Do not rely on the failed/canceled first deployment to reveal the
  stable branch URL.** The docs confirm a Git branch URL exists, stays the
  same across pushes to the branch, and points at the branch's latest
  deployment, but they do not state that a failed or canceled deployment
  publishes/aliases that URL or exposes it for copying. That step is
  therefore **BLOCKED unless visually verified in the dashboard**, and the
  procedure below does not depend on it: the branch URL is obtained from
  the first **successful** Preview deployment (Section 6, Stage 6) and
  always copied verbatim, never constructed
  (generated labels are truncated to the 63-character DNS limit by an
  undocumented shortening rule, and anti-phishing shortening can apply —
  with this project's long branch name, truncation is likely).

1. **Create a separate project.** Vercel dashboard → Add New Project → import
   `gm-prog/AI-PHISHING-DETECTOR`. This must be a *new* project, distinct
   from any existing production project. Suggested name: `sentinel-staging`
   (confirm availability; the exact name determines generated URLs).
   As early as the creation flow permits — and if it is not offered there,
   immediately after the project exists and before relying on it — set
   Deployment Protection to **All Deployments** with **Vercel
   Authentication**, then read the saved values back in Project Settings →
   Deployment Protection (scope and method, not just a toggle). Standard
   Protection does **not** protect production domains, and this project's
   first deployment is Production-classified (Section 6, Stage 4 lists the
   safeguards; if All Deployments is unavailable without an upgrade,
   **STOP/BLOCKED**).
2. **Root directory:** set to `frontend/`. Framework/build/output settings
   are pinned in-repo by `frontend/vercel.mjs` (`npm run build`, `dist`,
   Vite preset) — if the dashboard build settings disagree with
   `vercel.mjs`, the in-repo contract wins for the proxy routes; fix the
   dashboard values rather than editing `vercel.mjs` for staging.
3. **Do not set any environment variables yet**, in any scope, and do not
   copy any values from any production project. In particular: no
   `SENTINEL_API_ORIGIN` / `SENTINEL_PROXY_SHARED_SECRET` in Production
   scope (or anywhere yet), **no `VITE_API_BASE_URL`** (in any scope), no
   production backend origin, no production secret.
   `frontend/.env.production` in-repo contains no active `VITE_API_BASE_URL`
   assignment (commented example only) — keep it that way.
4. **Let the first (Production) deployment run and fail closed; keep its
   record.** With no Production variables set it either (a) builds and
   fails in `vercel.mjs` validation (“Refusing to build Vercel
   configuration: SENTINEL_API_ORIGIN is not set…”), or (b) if the
   preview-only ignored build step in step 5 is somehow already in effect,
   is canceled before building because that first deployment's
   `VERCEL_ENV` is `production`, not `preview` (the ignored-build-step
   command exits 0 for non-Preview builds and Vercel marks the deployment
   CANCELED). Either outcome counts as the first deployment (failed /
   errored / canceled all count) and either is safe: no Production
   deployment has succeeded, so no production domain serves traffic.
   - **Never delete all deployments in this project.** Deleting the
     failed/canceled record resets first-deployment status and makes the
     *next* deployment Production again. Leave the record in place.
   - Verify in the Deployments tab that the record exists and is
     failed/canceled (not Ready). **STOP / BLOCKED** if it somehow
     succeeded: that means variables existed in Production scope — remove
     them, investigate before continuing, and do not proceed on the
     assumption that Preview scoping held.
   - If the import flow lets you set project settings before any build is
     triggered, set the preview-only ignored build step (step 5) at that
     point too — but do not assume you beat the build; the procedure works
     either way, which is the point of steps 4–5 ordering.
5. **Now make later deployments Preview-only (prevents Production
   deployments in this project):** two settings, both required. Do the
   ignored build step first, so no branch you touch afterward can build a
   Production deployment here.
   - **Ignored Build Step → “Only build pre-production”.** Project
     Settings → Build and Deployment → Ignored Build Step → **“Only build
     pre-production”** (older label: “Only build preview”; current docs:
     a new build is issued only when `VERCEL_ENV` is `preview`, and the
     command runs in BUILDING state with exit 0 aborting the build as
     CANCELED). Defence in depth: any deployment here that is nevertheless
     classified Production is canceled before building. This project's
     ignored step is **separate** from any existing production project's
     `staging`-canceling step (Section 6, Stage 5); neither substitutes
     for the other. “Only build pre-production” is correct **here**
     because every deployment this project should ever make is a Preview;
     never copy this preset to an existing production project — there it
     cancels `main` production builds and Section 6, Stage 5 marks it
     BLOCKED.
   - **Production Branch → a non-existent placeholder.** Project
     Settings → Environments → Production → Branch Tracking: change the
     branch name to `sentinel-staging-production-placeholder` and Save.
     Keep that branch **non-existent**. The current docs describe changing
     the branch name and saving, not picking an existing branch; a name
     with no branch is exactly what makes it unbuildable, because no push
     can ever target it. If your dashboard refuses to save a name whose
     branch does not exist, **STOP/BLOCKED** — do not create the branch
     just to satisfy the setting, because that would turn the placeholder
     into a pushable branch. Staging deployments originate **only** from a
     dedicated `staging` branch (created once from a reviewed `main`
     commit — it does not exist in the repository today; see Section 6,
     Stage 5). `staging` must be neither this project's placeholder
     production branch nor any existing production Vercel project's
     production branch. **Never push to `main` to trigger staging:** the
     explicit pin in `render.preview.yaml` is Render-side only — a push to
     `main` is also the production trigger (production `render.yaml` sets
     no `branch:`/`autoDeployTrigger:`, so it follows the default branch;
     an existing production Vercel project deploys Production from its
     production branch, which must read back as `main` — gate in
     Section 6, Stage 5; with no production project, recorded zero-resource
     evidence applies instead), so it would deploy production
     even though it would classify as Preview in *this* project. With
     the placeholder saved, pushes to the `staging` branch in *this*
     project produce Preview deployments (`VERCEL_ENV=preview`) using
     Preview-scoped variables, and no branch exists that could produce a
     Production deployment here.
   Rationale: the absence of deployment jobs in GitHub Actions
   (`.github/workflows/security.yml` only runs tests/audits on push/PR to
   `main`) does **not** disable Vercel's own Git-integration deployments —
   provider-side automation is controlled here, in provider settings.
   Defense in depth: the `SENTINEL_*` variables in Section 6 exist only in
   Preview scope, so even a stray Production build that somehow ran would
   fail closed in `vercel.mjs` validation instead of silently proxying
   anywhere. Note the preview-only step does **not** retroactively change
   the first deployment (step 4) — that is why step 4 comes first.
6. **Record nothing yet.** `STAGING_FRONTEND_ORIGIN` is obtained in
   Section 6 (Stage 6) from the first **successful** Preview deployment. A
   failed or canceled deployment never supplies it. It is the **Git branch
   URL**
   (pattern: `https://<project>-git-<branch>-<scope>.vercel.app` — always
   copy the dashboard value; do not construct it by guessing, truncation
   rules apply). It always points to the latest deployment of that
   branch, unlike per-commit URLs. It must be a bare origin: scheme +
   host, no path/query/fragment/trailing slash.

## 5. Render staging Blueprint (create SECOND)

### 5.0 Blueprint Auto Sync = No (required before the initial sync)

Render Blueprint Auto Sync is a **dashboard setting on the Blueprint**
(Blueprint Settings page), not a field in `render.preview.yaml`, and it is
**not** the same control as the service's `autoDeployTrigger: 'off'`:

| Control | Where | Governs | Required value here |
| --- | --- | --- | --- |
| Blueprint **Auto Sync** | Blueprint Settings page (dashboard) | Whether Render **automatically applies Blueprint-file changes** to the managed resources on every push to the Blueprint's linked branch. Default behavior per Render docs: “Render automatically updates affected resources every time you push Blueprint changes to your linked branch.” | **No** — changes apply only when the operator clicks **Manual sync** on the Blueprint page. |
| Service **`autoDeployTrigger`** | `render.preview.yaml` (`'off'`) | Whether **service code deploys** automatically on commits to the service's linked branch. | `'off'` — deploys are manual in the dashboard. |

Both must be manual: with Auto Sync left at its default, merely pushing a
change to `render.preview.yaml` (or any Blueprint-file change) on the
linked branch would rewrite staging infrastructure without review, even
though the service itself never auto-deploys code. Conversely,
`autoDeployTrigger: 'off'` alone does not stop a Blueprint sync from
applying infrastructure changes.

Procedure (all before relying on the Blueprint; the exact placement of the
toggle in the creation flow is a dashboard UI detail the published docs do
not specify, so treat it as a visual verification gate):

1. During Blueprint creation, if the flow offers an Auto Sync choice,
   select **No**.
2. **Immediately after the Blueprint is created — and before pushing any
   further change to the Blueprint's linked branch** (pushes are what
   trigger automatic syncs) — open the Blueprint's **Settings** page, set
   **Auto Sync = No** if it is not already, and read back that the saved
   value is No. The one initial sync you explicitly approve at creation
   is a manual approval, not an auto-sync; what Auto Sync = No prevents
   is every *subsequent* push-triggered sync.
3. **BLOCKED** if the setting cannot be found, cannot be set to No, or
   does not persist on read-back: do not push to the linked branch and do
   not approve further syncs until it can be verified. Do not work around
   it by accepting automatic syncs.
4. From then on, Blueprint changes deploy only via **Manual sync**
   (Blueprint page) after review on the sync/plan screen, and service
   code deploys only via a manual dashboard deploy. Verify both again in
   Section 7, step 8.

### 5.1 First Preview bootstrap and `STAGING_FRONTEND_ORIGIN`

Render startup validates that `ALLOWED_ORIGINS` / `SENTINEL_FRONTEND_ORIGIN`
are bare origins, but the *correct* staging origin is only known once Vercel
has produced a Ready Preview — while a successful Preview build needs the
Render origin (`SENTINEL_API_ORIGIN`). Bootstrap with the temporary origin
`https://staging-bootstrap.invalid`, then replace it with the exact branch
URL from the first Ready Preview. Follow the procedure in this fixed order:

1. **Stage 1 — Create the staging Vercel project safely**
   (Section 4 steps 1–4): new project, root `frontend/`, no production
   secrets or backend origins, no `SENTINEL_*` in Production scope, first
   Production-classified deployment fails closed, its record retained, no
   deletion of all deployments, All Deployments + Vercel Authentication set
   and read back. Deployment protection does not change the first
   deployment into Preview.
2. **Stage 2 — Configure Preview-only behavior** (Section 4 step 5):
   Ignored Build Step = “Only build pre-production”; Production Branch =
   `sentinel-staging-production-placeholder`; read both back; confirm the
   first failed/canceled Production record still exists. **STOP/BLOCKED**
   if Vercel refuses to save the placeholder branch name; never create the
   placeholder branch, and never push to `main` for staging.
3. **Stage 3 — Create the Render staging backend with the bootstrap
   origin** (this section, steps 1–6): separate staging Blueprint from
   `render.preview.yaml`, Blueprint source branch reviewed, Auto Sync = No
   saved and read back, separate database, dedicated staging secret,
   `autoDeployTrigger: 'off'`, manual provisioning, no preview
   environments. Supply the temporary `https://staging-bootstrap.invalid`
   identically for `ALLOWED_ORIGINS` and `SENTINEL_FRONTEND_ORIGIN`.
   Confirm against current `backend/app/config.py` that this bare origin
   still passes `parse_allowed_origins` and `normalize_frontend_origin`.
   It only lets the isolated service start before the Preview URL exists:
   never use it as a production origin or for browser testing, never use a
   wildcard, production credential, production database, or production
   proxy secret, and replace it before the environment is called usable.
4. **Stage 4 — Prepare Vercel Preview configuration**
   (Section 6, Stage 4): after the Render service is healthy, record
   `STAGING_API_ORIGIN` and add only `SENTINEL_API_ORIGIN` and
   `SENTINEL_PROXY_SHARED_SECRET` to the staging project's **Preview**
   scope. Never add them to Production scope.
5. **Stage 5 — Create the first Preview deployment** (Section 6,
   Stage 5): create the dedicated `staging` branch from the reviewed
   `main` commit; complete the production-project guard if a relevant
   production project exists, or use the verified zero-resource path if
   not; use the documented dashboard Git-reference fallback if automatic
   deployment is deduplicated; confirm **Preview**, Ready, and the correct
   Preview environment. Stop conditions are in Section 6, Stage 5.
6. **Stage 6 — Obtain the correct frontend origin** (Section 6, Stage 6):
   copy the exact branch URL shown for the Ready Preview (never construct
   it), record it as `STAGING_FRONTEND_ORIGIN`, replace the temporary
   `.invalid` value in both Render variables, read both back as identical
   single-origin values, and manually redeploy the Render service.
7. **Stage 7 — Verify and close the bootstrap** (Section 7): complete the
   full verification sequence before calling staging usable. If the
   replacement was missed, the real-browser CSRF/origin check fails closed
   — treat that as a stop, not a workaround.

1. Generate the staging-only proxy secret locally:
   `openssl rand -hex 32` → store it in your password manager as a
   staging-only credential. It will be entered in both providers (Section 6).
2. Render dashboard → New → Blueprint → same repository, **Blueprint
   source branch** `main` (the branch Render reads `render.preview.yaml`
   from; requires PR #17 merged — STOP if the file is not on `main`),
   **Blueprint path `render.preview.yaml`** (critical: not the production
   `render.yaml`). The service **deployment** branch is separate from the
   source branch: it is pinned in the YAML (`branch: main` on the staging
   service), so the deployed code follows the explicit pin even if the
   Blueprint source branch is later changed. The pin is mandatory: per
   current Render documentation, an omitted service `branch` follows the
   default-branch rule instead of a reviewed choice — do not remove it.
   `main` was verified to carry the proxy-aware code this Blueprint
   requires (PR #16 merged) before the pin was set to it.
3. Complete the Auto Sync = No gate in §5.0. Then, before approving sync,
   verify on the review screen:
   - Resources are *new* and named `ai-phishing-detector-backend-staging`
     and `ai-phishing-detector-db-staging` (no production resource is
     adopted/modified).
   - Plans are the paid `0.5c-512mb` / `0.1c-256mb` and the priced total
     matches Section 2 (stop if the database shows `free`).
   - `DATABASE_URL` is populated by database reference, originating from the
     new staging database — never paste a literal connection string.
   - Service branch shows `main` (the
     YAML pin), Blueprint path is `render.preview.yaml`, and Auto Sync is
     No per §5.0.
4. Supply the `sync: false` values when prompted:
   - `SENTINEL_PROXY_SHARED_SECRET` — the generated staging secret (≥32 chars).
   - `ALLOWED_ORIGINS` — the temporary bootstrap origin
     `https://staging-bootstrap.invalid` (single entry), to be replaced
     with the exact Vercel branch URL in Section 6, Stage 6 before browser
     testing.
   - `SENTINEL_FRONTEND_ORIGIN` — identical value to `ALLOWED_ORIGINS`
     (bare origin).
   Leave every other value to the Blueprint (`ENVIRONMENT=staging`,
   `RATE_LIMIT_STORAGE_URI=memory://`, `SENTINEL_REQUIRE_PROXY_AUTH=true`,
   `SENTINEL_TRUST_PROXY_CLIENT_IP=false`, cookie settings).
5. Approve the initial sync (a manual, one-time approval — Auto Sync
   remains No per §5.0) and let the first **manual** deploy run
   (`autoDeployTrigger: 'off'` means creation/sync deploy behavior must be
   confirmed in the dashboard — trigger the deploy manually if it does not
   start). Confirm in the deploy log:
   - `preDeployCommand` ran `alembic upgrade head` successfully against the
     staging database (watch for migration completion before app start).
   - The service starts without config errors (a SQLite/missing/bad
     `DATABASE_URL`, short secret, or invalid origin all fail startup by
     design — fix the staging value; never switch `ENVIRONMENT` to
     `development` to make it “work”, that would silently allow SQLite).
6. Record the staging backend's real public origin from the dashboard
   (scheme + host of `ai-phishing-detector-backend-staging`, typically
   `https://ai-phishing-detector-backend-staging.onrender.com` — verify,
   do not assume). Record it as `STAGING_API_ORIGIN`.

## 6. Wire Vercel Preview variables and create the first Preview (MANUAL)

Apply these stages in order. Never push to `main` for staging.

### Stage 4 — Prepare Vercel Preview configuration

1. After the Render staging service is healthy (Section 5), record its
   verified public origin as `STAGING_API_ORIGIN`.
2. In the **staging** Vercel project → Settings → Environment Variables, add
   **Preview scope only**, server-side (mark Sensitive where offered):
   - `SENTINEL_API_ORIGIN` = `STAGING_API_ORIGIN` (https bare origin, no
     trailing slash/path/credentials — `vercel.mjs` validation rejects
     anything else and fails the build).
   - `SENTINEL_PROXY_SHARED_SECRET` = the same staging secret from Section 5.
   Add nothing to Production scope. Add no `VITE_*` variable. Verify the
   scopes read back correctly without printing secret values.
3. **Deployment Protection read-back and safeguards.** New projects
   inherit team defaults, so do not assume any protection was applied.
   Verify in Project Settings → Deployment Protection that the saved
   configuration is **Protection scope: All Deployments** and **Protection
   method: Vercel Authentication**. This protects both Preview and
   Production deployment URLs, including the first Production-classified
   deployment, giving authenticated access for authorized team users
   instead of a public staging environment. Vercel's changelog of
   9 September 2026 announces Vercel Authentication with All Deployments
   at no additional cost on every plan, including Hobby (see Sources); the
   older deployment-protection documentation still contains conflicting
   availability wording, so the newer dated changelog is the more recent
   evidence. Still verify what the actual dashboard offers:
   - Set the protection as early as the creation flow permits; if that is
     not possible, set it immediately after the project exists and verify
     it before relying on the project.
   - Verify the selected scope and method, not just the presence of a
     protection toggle.
   - Do not expose a deployment publicly to simplify browser testing, do
     not use Deployment Protection Exceptions to make the whole staging
     project public, and do not disable authentication to make bootstrap
     deployments work. Do not change team-wide default protection settings.
   - Do not upgrade the account, activate a paid add-on, or accept any new
     charge to obtain the feature. If the operator's dashboard does not
     offer All Deployments without an upgrade, **STOP/BLOCKED** and record
     the limitation. Never substitute Standard Protection and claim the
     first Production deployment is equally protected — Standard
     Protection does not protect production domains.
   - Protection controls access only; it does not change deployment
     classification. Classification is controlled by the Production Branch
     and deployment environment settings.
   - Automated/API tests from outside a logged-in session receive a
     protection challenge/401 instead of the app — they never reach the
     proxy, which looks like an app failure. Recommended handling: keep
     Vercel Authentication enabled and, only when a test harness requires
     it, create a **Protection Bypass for Automation** secret (Project
     Settings → Deployment Protection) and send it in the
     `x-vercel-protection-bypass` request **header**, never in a URL.
     Store it in the harness's secret store, never in git, frontend
     environment variables, the browser bundle, logs, or documentation
     with real values; rotating it requires a redeploy. Never create a
     public exception as an alternative. Same-domain requests from within
     the deployment itself do not need a bypass secret.

### Stage 5 — Create the first Preview deployment

This is the critical procedure. The dedicated `staging` branch must exist
at the reviewed `main` commit that contains the proxy-aware code and merged
PR #17 configuration (a new-branch ref push: `git push origin
<reviewed-main-commit>:refs/heads/staging`; no commit is pushed *to*
`main`, and never push to `main` for staging).

Before any staging branch push:

- **Production Vercel project guard, only if the Section 3 topology
  decision found a relevant production Vercel project (Path A).** All
  read-backs must pass, else **STOP/BLOCKED**:
  - Production Branch reads back as `main`. If it reads back as `staging`,
    any other value, or cannot be read: **BLOCKED** — a `staging` push
    could then classify as Production somewhere.
  - Settings → Build and Deployment → Ignored Build Step: make the
    `staging` branch **and** the placeholder name
    (`sentinel-staging-production-placeholder`, which should never exist)
    unbuildable **there** before creating `staging`. This is the only
    production-project setting this runbook may change. Two preconditions,
    both read back:
    - **System environment variables are exposed.** Settings → Environment
      Variables → **Enable access to System Environment Variables** (older
      label: “Automatically Expose System Environment Variables”) must be
      checked. Without it, `VERCEL_GIT_COMMIT_REF` is empty inside the
      ignored step. If unchecked, **BLOCKED** — do not tick it.
    - **Read the current Ignored Build Step value** and choose exactly one:
      - **Automatic:** set the fail-closed command
        `if [ -z "${VERCEL_GIT_COMMIT_REF:-}" ]; then exit 0; elif [ "$VERCEL_GIT_COMMIT_REF" = "staging" ] || [ "$VERCEL_GIT_COMMIT_REF" = "sentinel-staging-production-placeholder" ]; then exit 0; else exit 1; fi`.
        It builds `main` and every other named ref, cancels both gated
        names, and cancels rather than builds when the variable is missing.
      - **Only build production:** change nothing — it already cancels
        every Preview build, including both names. Read it back.
      - **Only build pre-production** (older label “Only build preview”):
        **BLOCKED** — do not edit it. In this project it cancels every
        production (`main`) build and builds Previews, the opposite of the
        intended production policy. Report it and let the operator resolve
        production's build policy deliberately.
      - **Don't build anything:** change nothing — it already cancels every
        deployment, including both names; preserve that behavior.
      - **Already cancels both names and also cancels when the ref is
        missing:** change nothing.
      - **Cancels both names but builds when the ref is missing:** add the
        empty-ref `exit 0` guard (or replace it with the fail-closed
        command if every other ref's behavior is unchanged).
      - **Any other value:** compose a command that cancels both names,
        cancels when the ref is missing, and preserves the current behavior
        for every other ref; if that cannot be done confidently,
        **BLOCKED**. Do not change whether `main` builds.
    Exit 0 cancels the deployment as CANCELED; exit 1 lets it build.
    Presets and custom commands run in BUILDING state and can read
    build-time system variables such as `VERCEL_GIT_COMMIT_REF` and
    `VERCEL_ENV` only when the exposure above is enabled. Save, re-open,
    and read back the exact value. Never use a bare `exit 0`, and never
    make `main` newly unbuildable.
- **Production Vercel project guard, if no relevant production Vercel
  project exists (Path B).** Use only the verified zero-resource path from
  Section 3: the zero-resource result, account/team scope, and evidence
  must already be recorded under the Zero-resource inventory evidence
  rules. State that no production-project guard is applicable because no
  production project exists. Do not invent a Production Branch or Ignored
  Build Step value, and do not create a production project. If the
  inventory is incomplete or a known account is inaccessible, **BLOCKED**,
  not absent.
- **Inspect every other known Vercel project linked to the repository** so
  the staging push cannot silently trigger an unintended deployment.
- **Staging Vercel project settings:** Production Branch is the
  non-existent placeholder (≠ `staging`), Ignored Build Step is “Only
  build pre-production”, Deployment Protection reads back All Deployments +
  Vercel Authentication, and the failed/canceled first-deployment record
  from Section 4 step 4 still exists (else the next deployment would again
  be first/Production).

Then create the branch and proceed:

1. Push the `staging` branch once (new-branch ref push to the reviewed
   `main` commit). A `staging` push cannot deploy production Render
   (production service follows only the default branch; staging Render
   deploys are manual-only) and cannot create a Production deployment in
   either Vercel project.
2. Immediately verify the **production** project (Path A), if it exists.
   Vercel deduplicates by commit SHA within a project, so there are two
   acceptable outcomes: a new `staging` record **CANCELED by the ignored
   build step** (no app build log, no Ready URL), or **no new record at
   all** because that SHA was already deployed in that project; confirm the
   existing deployment was not rebuilt and production still serves the same
   deployment. A placeholder-name record must also be CANCELED. If a new
   `staging` record built, is Ready, or serves traffic: **STOP/BLOCKED** —
   the production guard failed. Canceled records count toward quotas but
   run no app build and never serve the app.
3. In the **staging** project, the push may automatically create a Preview.
   Do not assume it will: Vercel may deduplicate a commit SHA already
   deployed in that project (no new record is the expected reason for the
   documented fallback below).
   - If the automatic push already produced a Ready **Preview**, do not
     create a
     duplicate.
   - If an automatic **Preview** record exists but failed because
     configuration was incomplete, correct the Preview variables and Render
     bootstrap prerequisites, then use that existing Preview's **Redeploy**
     action. Confirm the environment remains Preview.
   - If no new Preview record appeared (SHA deduplication), use the
     documented fallback: staging project → **Deployments** → **Create
     Deployment** → **Branch-Based Deployment** → enter the exact branch
     name `staging` → **Create Deployment**. If Vercel prompts to choose a
     branch configuration because the same commit appears on multiple
     branches, explicitly select `staging`. Confirm the result is
     classified **Preview**, not Production; uses the Preview environment
     and Preview-scoped variables; and succeeds as **Ready**.
   - Do not rely on a failed or canceled deployment displaying a stable
     branch URL. Do not use CLI deployment as a substitute for the
     Git-branch Preview when the stable branch URL is required. Do not
     create dummy commits, force-pushes, temporary production deployments,
     or undocumented deployment API workarounds to bypass SHA
     deduplication.
4. **Stop condition:** if the documented branch-based deployment cannot
   produce a new Ready Preview with the correct `staging` branch
   configuration, mark the procedure **BLOCKED** and stop. Record what
   Vercel returned. Do not claim the bootstrap is complete.

### Stage 6 — Obtain the correct frontend origin and close the bootstrap

1. Only after a Ready Preview exists, open it in Vercel and copy the exact
   branch URL shown by the dashboard. Do not construct the URL from a
   naming pattern and do not assume the failed first deployment exposed a
   stable alias. Record it as `STAGING_FRONTEND_ORIGIN` (bare origin, no
   path/query/fragment/trailing slash). **BLOCKED** if no branch URL is
   displayed: stop and do not construct one (63-character label truncation
   and anti-phishing shortening make the dashboard the only authoritative
   source).
2. In the Render staging service, set both `ALLOWED_ORIGINS` and
   `SENTINEL_FRONTEND_ORIGIN` to exactly that value (identical, single
   entry — replacing the temporary `https://staging-bootstrap.invalid`),
   save, and read both back. Then **manually redeploy** the Render service
   and confirm it starts cleanly. No Vercel change is needed: the branch URL
   aliases to the latest deployment of the branch automatically.
3. **Production guard / topology re-check:** the Section 4 step 4
   failed/canceled first-deployment record still exists (never deleted all
   deployments); no Production deployment in the staging project is
   Ready/serving a domain; the ignored build step is still “Only build
   pre-production”; the production branch is still the non-existent
   placeholder (not `main`); `SENTINEL_*` variables still exist only in
   Preview scope; and Deployment Protection still reads back All
   Deployments + Vercel Authentication. Never set this project's production
   branch back to `main` or add production credentials to it. If a
   production Vercel project exists (Path A), also confirm production
   itself is unchanged by the staging trigger, re-read its Ignored Build
   Step and confirm it is the same value read back in Stage 5, still
   cancels both names, and still exits 0 when `VERCEL_GIT_COMMIT_REF` is
   empty; confirm the system-environment-variable exposure checkbox is
   still checked; confirm no `staging` or placeholder deployment there has a
   Ready URL. If no production Vercel project exists (Path B), confirm the
   recorded zero-resource evidence still stands. Any built/Ready preview in
   the production project means the guard failed — **STOP/BLOCKED**, do not
   delete deployments to hide it. Production Render checks apply only when
   the Render topology decision found production Render resources (Path A);
   under Render Path B, the zero-resource record stands.

## 7. Verification sequence (all must pass before calling staging usable)

Run in order; do not skip the negative tests.

1. **Backend direct, health exempt:** `GET <STAGING_API_ORIGIN>/api/health`
   → 200 `{"status":"healthy",…}` and `/api/ready` → 200 with database
   available. (Health/readiness are intentionally exempt from proxy auth so
   Render's health check works; every other route is tested next.)
2. **Backend direct, protected route refused:** `GET
   <STAGING_API_ORIGIN>/api/auth/me` without the proxy header → 403 proxy
   error. This proves the public Render hostname alone cannot drive the API.
3. **Through the proxy:** `GET <STAGING_FRONTEND_ORIGIN>/api/health` → 200.
   (With Deployment Protection bypass configured for your client, if
   applicable.) `GET <STAGING_FRONTEND_ORIGIN>/api/auth/me` → 401 (past the
   proxy barrier, no session) — not 403, not the SPA HTML shell.
4. **Unknown API path:** `GET <STAGING_FRONTEND_ORIGIN>/api/does-not-exist`
   → backend error/404 JSON with `Cache-Control: private, no-store`,
   never `index.html`.
5. **Browser smoke test** at `STAGING_FRONTEND_ORIGIN`: app loads, health
   indicator connected, register/login succeeds, session persists across
   reload, an authenticated flow (e.g. history/scan) works, logout works.
   This is the check that verifies first-party cookie propagation and the
   `SameSite=lax; Secure` settings through the rewrite — if login loops or
   the session does not stick, stop and investigate cookie attributes
   before trusting any result from this environment.
6. **CSRF/origin behavior:** an unsafe request (e.g. scan submit) from the
   real UI succeeds; the same request reproduced cross-origin/without the
   CSRF pair is rejected (403). Confirms `SENTINEL_FRONTEND_ORIGIN` matches
   the browser's actual Origin (i.e. you recorded the correct stable URL).
7. **Bundle hygiene:** download/inspect the deployed JS assets — they must
   contain **no** backend hostname (`onrender.com` staging/production), no
   proxy secret, and no `VITE_API_BASE_URL` value. The backend origin must
   exist only in the server-side Vercel rewrite configuration.
8. **Isolation spot-checks:** production frontend/backend untouched and
   healthy where they exist (topology Path A; under Path B confirm the
   recorded zero-resource evidence still stands); staging Render service
   shows `ENVIRONMENT=staging`, one instance, auto-deploy off
   (`autoDeployTrigger: 'off'`), service branch pinned to `main`, and the
   Blueprint's **Auto Sync reads back No** (Blueprint Settings page; if a
   Blueprint change was pushed to the linked branch during setup, confirm
   no sync occurred until Manual sync was clicked); no temporary
   `https://staging-bootstrap.invalid` origin remains in either Render
   origin variable, and both equal the copied branch URL exactly; staging
   database is a separate resource from any production database (different
   host/name in the dashboard); Vercel staging project shows the
   failed/canceled first-deployment record still present, no Ready
   Production deployment, ignored build step = “Only build pre-production”,
   deployment classification of the staging deployment = **Preview**,
   Preview deployment status = **Ready**, and Deployment Protection reads
   back **All Deployments** with **Vercel Authentication**; if a production
   Vercel project exists (Path A), its Ignored Build Step still cancels
   both names and still exits 0 on an empty `VERCEL_GIT_COMMIT_REF` (same
   value read back in Section 6, Stage 5), system environment variables are
   still exposed, and any `staging`/placeholder record is CANCELED or
   absent (SHA deduplication), with no Ready URL; if it does not exist
   (Path B), the zero-resource record stands; no production secret value
   was reused (compare by fingerprint/length in your password manager,
   never by printing values into logs/tickets).

Rollback returns staging to the previous reviewed build without touching
`main`:

- **Render:** on the staging service's **Deploys** page, select the previous
  successful deploy and choose **Rollback** (Render reuses that deploy's
  build artifact; it does not rebuild). If the target is outside the
  workspace's retained builds, use **Manual Deploy → Deploy a specific
  commit** with the known-good SHA instead. Staging already has
  `autoDeployTrigger: 'off'`, so no push can silently undo the rollback
  (the dashboard Rollback also disables auto-deploys as a safeguard).
  Rollback reuses the target deploy's environment variables, so a target
  from before a secret/origin change brings those old values back — re-check
  `ALLOWED_ORIGINS`, `SENTINEL_FRONTEND_ORIGIN`, and the proxy secret after
  rolling back (rotate the secret if the old value must not be reused). A
  rollback does **not** reverse database migrations — keep migrations
  backward-compatible, and remember staging data is disposable (never
  restore production dumps into it).
- **Vercel, preferred:** redeploy the previous **existing** Preview
  deployment in the staging project (Section 6, Stage 5 — a redeploy keeps
  the Preview environment and needs no branch move).
- **Vercel, branch move:** if the `staging` branch itself must move back,
  `git push origin <previous-commit>:refs/heads/staging` is a
  **non-fast-forward** update once `staging` has advanced, and Git rejects
  it by default. Use a lease with the exact expected value:

  ```bash
  git fetch origin
  expected="$(git rev-parse --verify refs/remotes/origin/staging)"
  git push --force-with-lease=refs/heads/staging:"$expected" \
    origin <previous-commit>:refs/heads/staging
  ```

  The explicit expected value makes the push fail if `origin/staging`
  changed after the fetch, so a concurrent update is never clobbered. If it
  is rejected, re-fetch, compare, and decide again — never retry with a
  plain `--force`. If branch protection blocks force pushes, use the
  redeploy path above or **STOP**; do not disable protection. On PowerShell,
  run these commands separately (PowerShell does not use `\` for line
  continuation) and substitute the SHA printed by `git rev-parse` for
  `$expected`. This is the **only** intentional non-fast-forward update in
  this runbook; normal forward updates (Section 6, Stage 5: `staging` → a
  later reviewed `main` commit) remain fast-forward while `main` history is
  not rewritten, and use the plain refspec. If `main` is ever force-pushed
  or rebased, treat every `staging` update as potentially non-fast-forward
  and stop to re-plan rather than forcing. Do **not** use a revert commit
  on `staging` as the rollback
  mechanism unless the team accepts that `staging` will then diverge from
  `main` and every later forward update also becomes non-fast-forward.
- **Never push a revert or force-push to `main`** to roll staging back —
  `main` is the production trigger (Section 6, Stage 5).

After either path, re-run the health, direct-rejection, and browser checks
above, and confirm the Git branch URL again serves the rolled-back build. A
`staging` force-push may create a new Preview deployment or none at all —
the target SHA was already deployed in the staging project, so SHA
deduplication can apply. Do not assume the branch URL moved; if it did not,
use the redeploy path. On the production side, verify the push produced
either a CANCELED `staging` record or no new record, and that production is
unchanged (Section 6, Stage 5). If no production Vercel project exists
(Vercel Path B), no production-side record check applies.

## 8. Preventing unintended Preview / Production deployments (summary)

- **Render:** staging service has `autoDeployTrigger: 'off'` (no code
  deploys on commits) **and** the Blueprint's Auto Sync is set to No
  (Section 5.0; no automatic application of Blueprint-file changes on
  pushes), and the Blueprint generates no previews. Only a manual
  dashboard deploy or a Manual sync changes staging. Any existing
  production Blueprint/service is a separate instance with its own
  settings — this change does not alter it. If Render Path B verified no
  production Render resource exists, the zero-resource record applies and
  no production Render setting is read back.
- **Vercel staging project:** Production Branch = the non-existent
  placeholder name (Section 4 step 5), so deployments from the dedicated
  `staging` branch classify as Preview deployments here (pushes to
  `main` are never used as a staging trigger — they deploy production,
  Section 6, Stage 5); Ignored Build Step = “Only build pre-production”
  (`VERCEL_ENV=preview` only; any Production-classified build is
  canceled before building); Deployment Protection = **All Deployments**
  with **Vercel Authentication**, which protects Preview and Production
  URLs including the first Production-classified deployment (read back in
  Project Settings → Deployment Protection; Standard Protection does not
  protect production domains); `SENTINEL_*` variables are Preview-scoped
  only, so a Production build that somehow ran would still fail closed
  during `vercel.mjs` validation. The project's first deployment was
  Production-by-definition and was consumed by a failed/canceled record
  that must never be deleted en masse (deleting all deployments resets
  first-deployment status). Deployments in this project cannot reach an
  existing production Vercel project, which is a different project with
  its own variables/domains. Vercel deduplicates deployments by commit
  SHA, so a branch push at an already-deployed SHA may create no new
  Preview at all; that is the expected reason to use the documented
  dashboard Git-reference fallback (Section 6, Stage 5), not a CLI-only
  deployment.
- **Vercel production project (guard), only when a relevant production
  Vercel project exists (Section 3, Vercel Path A):** its **custom Ignored
  Build Step** cancels any deployment whose `VERCEL_GIT_COMMIT_REF` is
  `staging` or the placeholder name, and cancels (fail closed) when the
  variable is missing (Section 6, Stage 5), so the shared-repository
  `staging` push cannot build or serve a Preview deployment there with
  the production project's Preview-scoped variables. It can only see the
  variable if the project's system environment variables are exposed;
  verify that checkbox and the command by read-back. If the current step
  is “Only build pre-production”, it cancels `main` production builds and
  the branch path is BLOCKED — this runbook does not re-policy it. Then
  verify after each push that a new `staging` record is CANCELED or that
  no new record was created because the SHA was already deployed there
  (deduplication — no new build either way). A built or Ready `staging`
  record means the guard failed — STOP. This is a provider-side setting
  and can be edited or reset, so re-verify it before every `staging`
  branch push. Canceled builds still count toward deployment quotas (they
  run the ignore-step command), but they never run the app build and
  never serve the app. **When no relevant production Vercel project exists
  (Path B),** this guard is not applicable; the verified zero-resource
  record from Section 3 stands, and no Production Branch or Ignored Build
  Step value is invented or read back.
- **GitHub Actions is not a deploy control:** the repo workflow runs tests
  and audits only (no deployment jobs). That absence does not stop
  provider-side Git integrations — the dashboard controls above are the
  actual prevention mechanism and must be re-verified if project settings
  are ever edited.

## 9. Remaining operator setup requirements (not done by this change)

- [ ] Record the production-resource topology decision independently for
      Vercel and Render (Section 3): Path A for each provider with
      relevant production resources, or Path B only after a completely
      enumerated zero-resource inventory with the recorded result, scope,
      evidence, and completeness attestation. BLOCKED on any inaccessible
      account, incomplete inventory or pagination, missing permission, or
      unsupported API without authoritative alternative evidence.
- [ ] Create the Render Blueprint instance from `render.preview.yaml`,
      with **Auto Sync = No verified on the Blueprint Settings page**
      before any push to the linked branch (Section 5.0 — BLOCKED if it
      cannot be set/read back); supply the three `sync: false` values
      (Section 5), including the temporary `https://staging-bootstrap.invalid`
      origin for both Render origin variables.
- [ ] Create the separate Vercel staging project; set root `frontend/`;
      set Deployment Protection to **All Deployments** + **Vercel
      Authentication** as early as possible and read it back (BLOCKED if
      not offered without an upgrade; never substitute Standard
      Protection); let the first (Production) deployment fail/cancel and
      **keep its record** (never delete all deployments); then set the
      preview-only ignored build step and the non-existent placeholder
      production branch (Section 4 steps 1–5).
- [ ] Production Vercel project, only if Section 3 Vercel Path A found
      one: first read back that **Enable access to System Environment
      Variables** is checked (else **BLOCKED**), then read and, if needed,
      set the custom Ignored Build Step that cancels
      `VERCEL_GIT_COMMIT_REF = staging` or
      `sentinel-staging-production-placeholder`, also cancels when that
      variable is empty, and preserves the previous behavior for every
      other ref; read it back, then verify the first `staging` push is
      CANCELED there (or creates no record because that SHA was already
      deployed) before proceeding (Section 6, Stage 5 — **BLOCKED** if it
      cannot be set or verified, or if the current step is “Only build
      pre-production”). Under Path B, record that the production-project
      settings inspection is not applicable; do not invent values or
      create a production project.
- [ ] If the `staging` push does not create the first Preview
      automatically — a normal outcome when Vercel already deployed that
      commit SHA — use the staging project's **Create Deployment →
      Branch-Based Deployment → `staging`** fallback; do not substitute a
      CLI-only deployment (Section 6, Stage 5). If that fallback cannot
      produce a Ready Preview with the correct branch configuration,
      **BLOCKED** — stop and record what Vercel returned.
- [ ] Generate and vault the staging-only proxy secret; enter it in both
      providers.
- [ ] Copy the exact Git branch URL from Vercel's first **successful**
      Preview deployment (never from a failed or canceled deployment);
      enter it (identically) as Render `ALLOWED_ORIGINS` +
      `SENTINEL_FRONTEND_ORIGIN`, replacing the temporary
      `https://staging-bootstrap.invalid` bootstrap origin, and manually
      redeploy Render (Section 6, Stage 6).
- [ ] Enter the verified Render staging origin as Vercel Preview
      `SENTINEL_API_ORIGIN`; keep Vercel Authentication enabled and create
      a Protection Bypass for Automation secret only if automated tests
      must reach Preview URLs (send it in the request header; never in a
      URL, frontend env var, bundle, log, or git).
- [ ] Run Section 7 end-to-end and record results.
- [ ] Branch discipline (verified at audit time): PR #16's proxy code is
      merged to `main` and this file lands on `main` with PR #17, so both
      the Blueprint source branch and the service `branch:` pin are
      `main`. If either is ever moved, update **both** in the same
      reviewed change, Manual-sync the Blueprint (Auto Sync still No),
      re-verify the target branch carries the proxy-aware code, and
      repeat Section 7. The Vercel staging project's production branch
      stays the non-existent placeholder, any existing production Vercel
      project's production branch stays `main` (≠ `staging`, read-back
      gate in Section 6, Stage 5; under Path B no such setting exists),
      and staging deployments originate only from the dedicated `staging`
      branch, its dashboard Git-reference fallback, or a redeploy of an
      existing staging Preview — never from a push to `main`. Rollback
      moves the branch only with `--force-with-lease` (Section 7); never
      force `main`.
- [ ] Decide a teardown date; delete staging resources (Blueprint, database,
      Vercel project) when testing ends — costs run while they exist.
- [ ] Optional, only if wanted: a dedicated staging subdomain assigned to
      the Preview branch (more stable than the generated branch URL) — this
      requires owning DNS/a domain and is out of scope here; if adopted,
      update both Render origin variables to that exact origin.

## 10. Security risks and unresolved assumptions

1. **First-deployment-is-Production (Vercel):** documented behavior — the
   first deployment is always Production (building with Production
   variables), and the preview-only ignored build step does not change
   that. Managed by consuming first-deployment status with a
   failed/canceled record (Section 4 step 4) and **never deleting all
   deployments** (deletion resets the status). The operator must visually
   confirm that record exists, is not Ready, and no Production domain
   serves traffic in the staging project. If a Ready Production deployment
   exists, or the ignored-build-step control is unavailable on the team's
   Vercel plan, stop (BLOCKED) and reassess rather than weakening scoping.
   Protection must be **All Deployments** with **Vercel Authentication**
   so the first Production-classified URL is protected too (Section 4
   step 1; Section 6, Stage 4). Standard Protection alone would not
   protect that URL.
2. **Stable branch URL:** docs confirm the Git branch URL stays the same
   across pushes and points at the branch's latest deployment, but do
   **not** confirm that a failed/canceled deployment publishes a copyable
   branch URL. The runbook therefore takes the origin only from the first
   successful **Ready Preview** (Section 6, Stage 6); a failed deployment
   must not be relied on for a branch URL. If the first Preview is not
   created automatically, use the documented dashboard Git-reference
   fallback (Section 6, Stage 5); a CLI deployment does not generate the
   stable Git branch URL. Also verify
   after the second deployment on the branch
   that the URL is unchanged and serves the latest build; if Vercel shows
   a different alias, update the two Render origin variables (redeploy
   required) — never widen `ALLOWED_ORIGINS` to compensate, and never
   construct the URL from its pattern (63-character label truncation /
   anti-phishing shortening are applied by an undocumented rule).
3. **Cookie propagation through the external rewrite is unverified** until
   Section 7.5 passes in a real browser. Treat staging auth results as
   provisional until then.
4. **Forwarded client IP** remains untrusted (`false`): rate-limit keys use
   the direct peer as seen by Render, which behind Vercel may collapse many
   users onto few keys. Staging rate-limit behavior is therefore not
   representative of an eventual production design.
5. **`ipAllowList: []` on the database** blocks external `psql` debugging by
   design. If the operator needs it, add a narrow operator CIDR in the
   dashboard and remove it afterward — do not switch to allow-all.
6. **Plan IDs/prices change.** `0.5c-512mb` / `0.1c-256mb` and the $7/$6
   prices were verified against Render's published pricing on 2026-12-14;
   the sync review screen is the final authority. If a plan ID is rejected,
   pick the then-current cheapest *paid* equivalents and update
   `render.preview.yaml` in that same review — never fall back to `free`
   Postgres for anything expected to live past 30 days.
7. **Single instance = single point of failure and in-memory limits.**
   Acceptable for staging; staging outages must never page or block
   production work.
8. **Secrets entered by hand** are the main operational risk: the same
   staging secret must match in both providers, be ≥32 printable-ASCII
   characters with no spaces, and be distinct from production. A mismatch
   surfaces as 403s through the proxy while direct health checks still
   pass — diagnose there first.
9. **The production-project guard is a provider-side setting, not a code
   guarantee.** Where a relevant production Vercel project exists
   (Section 3, Vercel Path A), its custom Ignored Build Step
   (Section 6, Stage 5) is the only thing stopping a `staging` (or
   placeholder-name) push from building a Preview there. It only works if
   the project exposes system environment variables, and it is written to
   fail closed (CANCELED) when `VERCEL_GIT_COMMIT_REF` is empty, but a
   reset or a typo can still reopen the gap. Any project admin
   can edit or reset either setting, and Vercel still creates a CANCELED
   record (which counts toward deployment quotas, though it runs no app
   build) — or no record at all when it deduplicates an already-deployed
   SHA. Re-read both the checkbox and the command before every `staging`
   push and verify the outcome; if either cannot be set and read back, or
   the current step is “Only build pre-production”, the branch path is
   **BLOCKED**. Never infer isolation from the fact that a push "should"
   be ignored. With no relevant production Vercel project (Path B), this
   guard is not applicable; record the verified zero-resource evidence and
   do not fabricate production-project settings.
10. **Deployment Protection availability and scope.** Vercel's changelog of
    9 September 2026 states that Vercel Authentication with **All
    Deployments** is available at no additional cost on every plan,
    protecting production domains too; older deployment-protection
    documentation still carries conflicting plan-availability wording. The
    newer dated changelog is the more recent evidence, but the operator
    must verify what the actual dashboard offers. If All Deployments is not
    offered without an upgrade, the procedure is **BLOCKED** — do not
    upgrade the account, activate a paid add-on, accept a new charge, or
    silently substitute Standard Protection (which does not protect
    production domains). Protection controls access only; it does not
    change deployment classification (Preview versus Production).

## Sources

- Render Blueprint YAML reference (service `branch` vs Blueprint branch,
  databases, `fromDatabase`, `autoDeployTrigger`, `previews.generation`,
  plan IDs):
  <https://render.com/docs/blueprint-spec>
- Render Blueprints (IaC) — “Disabling automatic sync” (Auto Sync = No on
  the Blueprint Settings page; Manual sync; default automatic updates on
  pushes to the linked branch):
  <https://render.com/docs/infrastructure-as-code>
- Render pricing (web/Postgres plan IDs and prices, storage rate):
  <https://render.com/pricing>
- Render free-plan limits (30-day Postgres expiry):
  <https://render.com/docs/free>
- Render pre-deploy command availability (paid services):
  <https://render.com/docs/deploys>
- Render rollbacks (dashboard Rollback reuses a previous deploy's build
  artifact; `autoDeployTrigger: 'off'` still prevents push-triggered
  redeploys; migrations are not rolled back):
  <https://render.com/docs/rollbacks>
- Vercel changelog, **9 September 2026** — Vercel Authentication can
  protect all deployments, including production, at no additional cost on
  every plan; choose **All Deployments** in Settings → Deployment
  Protection. This newer dated entry supersedes older plan-availability
  wording in the deployment-protection documentation; verify the actual
  operator dashboard before relying on it:
  <https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan>
- Vercel Git deployments and manual Git-reference deployment — dashboard →
  Deployments → **Create Deployment** → **Branch-Based Deployment** (full
  branch name or URL; when the same commit appears in multiple branches,
  Vercel prompts the operator to choose the branch configuration, which
  affects settings such as environment variables):
  <https://vercel.com/docs/git#creating-a-deployment-from-a-git-reference>
- Vercel Deployment Protection and Protection Bypass for Automation
  (Standard Protection protects preview URLs but not production domains;
  All Deployments protects all URLs; verify current plan availability in
  the dashboard and see the 9 September 2026 changelog above):
  <https://vercel.com/docs/deployment-protection> ·
  <https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation>
- Vercel Project settings — Ignored Build Step (current label “Only build
  pre-production”, also seen as “Only build preview”: build when
  `VERCEL_ENV` is `preview`; a custom command exits 0 to abort/CANCEL or
  1 to build; runs in BUILDING state with build-time system variables such
  as `VERCEL_GIT_COMMIT_REF` when system environment variables are
  exposed):
  <https://vercel.com/docs/project-configuration/project-settings>
- Vercel guide — using the Ignored Build Step field (confirms the
  command must be able to read Vercel system variables and that the
  “Automatically Expose System Environment Variables” option must be
  checked first):
  <https://vercel.com/kb/guide/how-do-i-use-the-ignored-build-step-field-on-vercel>
- Vercel system environment variables (`VERCEL_ENV`,
  `VERCEL_GIT_COMMIT_REF`, `VERCEL_BRANCH_URL`) and the
  **Enable access to System Environment Variables** checkbox that exposes
  them to the deployment and its Ignored Build Step:
  <https://vercel.com/docs/environment-variables/system-environment-variables>
- Vercel deployment skipping / SHA deduplication (a commit SHA already
  deployed in the project produces no new deployment; canceled builds
  still count toward quotas):
  <https://vercel.com/kb/guide/commits-not-triggering-deployments>
- Vercel Git-reference deployments (dashboard → Deployments → Create
  Deployment → branch/commit; documented for when automatic deployments
  are interrupted or unavailable):
  <https://vercel.com/docs/git#creating-a-deployment-from-a-git-reference>
- Vercel redeploy (rebuilds an **existing** deployment; without an
  environment override it redeploys to the original deployment's
  environment — a Preview redeploys as Preview — with the latest
  environment variables; a redeploy therefore requires a deployment
  to already exist): <https://vercel.com/docs/cli/redeploy> ·
  Vercel CLI deploy (deploys to the linked project; first deployment
  is always Production even without `--prod`, so first-deployment
  status must be consumed before any Preview deploy; CLI deployments
  are not Git-provider deployments and produce a unique
  `<project>-<hash>-<scope>` URL, not the stable Git branch URL):
  <https://vercel.com/docs/cli/deploy>
- Vercel generated URLs (stable Git branch URL, URL truncation) and
  environments (first deployment is always Production; failed/errored/
  canceled first deployments count, deleted ones do not; production
  domains serve nothing until a Production deployment succeeds):
  <https://vercel.com/docs/deployments/generated-urls> ·
  <https://vercel.com/docs/deployments/environments>

In-repo contracts referenced: `backend/app/config.py` (environment/DB/proxy
validation), `backend/alembic/env.py` (migration URL resolution),
`frontend/vercel.mjs` and `frontend/scripts/api-upstream-origin.mjs`
(server-side proxy rewrite validation), `docs/deployment.md` §10.5.
