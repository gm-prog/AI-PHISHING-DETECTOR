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
> missing (Section 6 step
> 3(b)). That command requires the project to already expose system
> environment variables; that checkbox is read back, not changed. If it is
> unchecked, or if the current step is “Only build pre-production”, the
> operator is **BLOCKED**. The Ignored Build Step changes no variable,
> domain, or deployment and does not deploy anything to production.
> Production `render.yaml`, the production
> Render service, and the production Vercel project's variables/domains are
> not otherwise modified.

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
| Separate Render resources | `render.preview.yaml` defines its own uniquely named web service and database. It is created as a **separate Blueprint instance** pointing at `render.preview.yaml`; the production Blueprint continues to point at `render.yaml`. |
| Separate database | `DATABASE_URL` is wired with `fromDatabase` to the staging database defined in the same file. Alembic (backend/alembic/env.py) resolves the same `DATABASE_URL`, so `preDeployCommand` migrations can only reach that database. Never repoint it at the production database in the dashboard. |
| No SQLite fallback | `ENVIRONMENT=staging` makes `backend/app/config.py` fail closed at startup if `DATABASE_URL` is missing/blank/SQLite/malformed. Only `development`/`test` may fall back to SQLite. |
| Separate proxy secret | `SENTINEL_PROXY_SHARED_SECRET` is `sync: false` (operator-supplied, never committed), staging-only, and distinct from any production secret. The app rejects secrets shorter than 32 characters or containing non-printable-ASCII/space characters. |
| Direct access refused | `SENTINEL_REQUIRE_PROXY_AUTH=true` on the staging backend: requests to the public Render hostname without the proxy header are rejected (403) on protected routes. Generate the secret with `openssl rand -hex 32`. |
| No automatic deploys | Two independent Render controls, both required: (1) service `autoDeployTrigger: 'off'` — no code deploys on commits to the service branch; (2) **Blueprint Auto Sync = No** (Blueprint Settings page in the dashboard, set before the initial sync) — no automatic application of Blueprint-file changes on pushes to the Blueprint's linked branch; infrastructure changes apply only via **Manual sync**. Neither substitutes for the other (Section 5). Render Blueprint previews: top-level `previews.generation: 'off'`. Vercel staging project: preview-only build (Section 4). |
| Pinned branches | Render Blueprint **source** branch (branch Render reads `render.preview.yaml` from — dashboard setting at Blueprint creation) and the service **deployment** branch (`branch:` pin in `render.preview.yaml`) are different fields. Both are `main`: the proxy-aware code (PR #16) is merged to `main` and was verified to support this Blueprint before the pin was set, and this file lands on `main` with PR #17. The explicit pin means deployed code is a reviewed choice, not the omission default; changing either branch deliberately requires reviewing and re-verifying the other (Section 5). |
| Preview-scoped Vercel vars | `SENTINEL_API_ORIGIN` and `SENTINEL_PROXY_SHARED_SECRET` exist **only** in the staging project's Preview scope. They are never added to the production Vercel project, and no production credential or backend origin is copied into the staging project. |
| No staging build in the production Vercel project | Both Vercel projects integrate the same repository, so a GitHub push to `staging` is seen by both. The **production** project's custom Ignored Build Step cancels any new deployment whose `VERCEL_GIT_COMMIT_REF` is `staging` or `sentinel-staging-production-placeholder`, and fails closed (cancels) when that variable is empty (Section 6 step 3(b)); it only sees the variable if the project already exposes system environment variables, which must be read back. Verified by settings read-back and by a CANCELED record whenever a new record is created; when Vercel deduplicates an already-deployed commit SHA, no new record is created and no build runs. Without the gate, a `staging`-only SHA would build an unintended Preview there with the production project's Preview-scoped variables. |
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

- Authorized access to the Render workspace and the Vercel team that owns
  production (to create *separate* staging resources — never modify
  production variables, domains, deployments, services, or the Render
  Blueprint). There is **exactly one narrow exception**: the production
  Vercel project's **Ignored Build Step** must cancel builds whose
  `VERCEL_GIT_COMMIT_REF` is `staging` or
  `sentinel-staging-production-placeholder`, and must fail closed
  (cancel) when that variable is missing (Section 6 step 3(b)); it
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
  therefore **BLOCKED unless visually verified in the dashboard** (Route A
  in Section 5), and the procedure below does not depend on it: the branch
  URL is obtained from the first **successful** Preview deployment
  (Section 6, Route B) and always copied verbatim, never constructed
  (generated labels are truncated to the 63-character DNS limit by an
  undocumented shortening rule, and anti-phishing shortening can apply —
  with this project's long branch name, truncation is likely).

1. **Create a separate project.** Vercel dashboard → Add New Project → import
   `gm-prog/AI-PHISHING-DETECTOR`. This must be a *new* project, distinct
   from the production project. Suggested name: `sentinel-staging`
   (confirm availability; the exact name determines generated URLs).
2. **Root directory:** set to `frontend/`. Framework/build/output settings
   are pinned in-repo by `frontend/vercel.mjs` (`npm run build`, `dist`,
   Vite preset) — if the dashboard build settings disagree with
   `vercel.mjs`, the in-repo contract wins for the proxy routes; fix the
   dashboard values rather than editing `vercel.mjs` for staging.
3. **Do not set any environment variables yet**, in any scope, and do not
   copy any values from the production project. In particular: no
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
     ignored step is **separate** from the production project's
     `staging`-canceling step (Section 6 step 3(b)); neither substitutes
     for the other. “Only build pre-production” is correct **here**
     because every deployment this project should ever make is a Preview;
     never copy this preset to the production project — there it cancels
     `main` production builds and Section 6 step 3(b) marks it BLOCKED.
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
     commit — it does not exist in the repository today; see Section 6
     step 3). `staging` must be neither this project's placeholder
     production branch nor the production Vercel project's production
     branch. **Never push to `main` to trigger staging:** the explicit
     pin in `render.preview.yaml` is Render-side only — a push to `main`
     is also the production trigger (production `render.yaml` sets no
     `branch:`/`autoDeployTrigger:`, so it follows the default branch;
     the production Vercel project deploys Production from its
     production branch, which must read back as `main` — gate in
     Section 6 step 3), so it would deploy production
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
   Section 5 (Route A, only if the dashboard verifiably shows a branch
   URL for a Preview deployment) or Section 6 (Route B, from the first
   successful Preview deployment). It is the **Git branch URL**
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

### 5.1 Obtaining `STAGING_FRONTEND_ORIGIN` without a circular dependency

Render startup validates that `ALLOWED_ORIGINS` / `SENTINEL_FRONTEND_ORIGIN`
are bare origins, but the *correct* staging frontend origin is only known
once Vercel has produced a Preview deployment — while a successful Vercel
Preview build needs the Render origin (`SENTINEL_API_ORIGIN`). Break the
circle with one of two routes; Route B is the documented fallback and the
one this runbook relies on if Route A does not verifiably work:

- **Route A (optional shortcut — verify, else BLOCKED):** create the
  first Preview deployment record in the staging project from the
  dedicated `staging` branch with no `SENTINEL_*` variables set,
  staging-only as defined in Section 6 step 3 — **never by pushing to
  `main`**, which would deploy production. Use step 3(b) with its
  production-project gate; if that push produces no deployment
  automatically — a normal outcome when Vercel already deployed that
  commit SHA (SHA deduplication) — use the step 3(c) Git-reference
  fallback. The deployment
  fails closed in `vercel.mjs` validation,
  but it *is* a Preview deployment record. **Only if** the dashboard
  (Deployments/Overview or the deployment page) verifiably displays a
  copyable Git branch URL for that deployment, copy it exactly as
  `STAGING_FRONTEND_ORIGIN` and use it directly in step 4 below. Official
  docs do not confirm that a failed deployment publishes a branch URL, so
  if no branch URL is displayed: **do not guess or construct one** (label
  truncation/anti-phishing shortening make construction unreliable) —
  fall through to Route B.
- **Route B (bootstrap — relied upon):** in step 4, temporarily supply a
  syntactically valid bare https origin on the reserved `.invalid` TLD —
  `https://staging-bootstrap.invalid` — for both `ALLOWED_ORIGINS` and
  `SENTINEL_FRONTEND_ORIGIN`. Verified against the backend validators
  (`parse_allowed_origins` and `normalize_frontend_origin` in
  `backend/app/config.py` both accept it and return it unchanged): this
  passes startup validation, lets the staging service start, and
  authorizes no real browser origin (`.invalid` never resolves). It is
  replaced with the actual Vercel origin (the exact Git branch URL) in
  Section 6 step 4, from the first successful Preview deployment,
  **before** any browser testing in Section 7. Never use the production
  frontend origin, the production backend origin, a wildcard, or a
  production secret as the temporary value. If Route B's replacement is
  ever missed, Section 7 step 6 (real-browser CSRF/origin check) fails
  closed — treat that as a stop, not a workaround.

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
   - `ALLOWED_ORIGINS` — exactly `STAGING_FRONTEND_ORIGIN` (single entry)
     if Route A produced it; otherwise (Route B) the temporary bootstrap
     origin `https://staging-bootstrap.invalid`, to be replaced with the
     actual Vercel origin in Section 6 step 4 before browser testing.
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

## 6. Wire Vercel Preview variables and deploy (MANUAL)

1. In the **staging** Vercel project → Settings → Environment Variables, add
   **Preview scope only**, server-side (mark Sensitive where offered):
   - `SENTINEL_API_ORIGIN` = `STAGING_API_ORIGIN` (https bare origin, no
     trailing slash/path/credentials — `vercel.mjs` validation rejects
     anything else and fails the build).
   - `SENTINEL_PROXY_SHARED_SECRET` = the same staging secret from Section 5.
   Add nothing to Production scope. Add no `VITE_*` variable.
2. **Deployment Protection:** new projects inherit their team's defaults, so
   do not assume Standard Protection + Vercel Authentication was applied
   automatically. Verify in Project Settings → Deployment Protection and
   explicitly set **Standard Protection** with **Vercel Authentication**,
   which protects Preview/generated URLs. Both Standard Protection and
   Protection Bypass for Automation are available on the Hobby plan, so this
   staging setup does not require a paid Vercel plan. Effects:
   - Manual browser testing works for logged-in authorized team members.
   - Automated/API tests from outside a logged-in session receive a
     protection challenge/401 instead of the app — they never reach the
     proxy, which looks like an app failure.
   Recommended handling: with Standard Protection set as above, create a
   **Protection Bypass for Automation** secret (Project Settings →
   Deployment Protection) used only by your test harness / API client via
   the `x-vercel-protection-bypass` request **header** (prefer header over
   query parameter; URLs get logged). Store it in the harness's secret
   store, never in frontend env vars or git. Rotating/regenerating it
   invalidates prior values and requires a redeploy to take effect.
   Do **not** use a Deployment Protection Exception to make the whole
   staging deployment public unless you consciously accept that anyone who
   finds the URL can drive the staging app (the backend still requires the
   server-injected proxy secret, but quota/abuse and test-data exposure
   become public). Same-domain requests from within the deployment itself
   do not need a bypass secret.
3. **Create/redeploy the Preview deployment — staging-only trigger
   (never push to `main`).** Pushing a commit to `main` to trigger
   staging is prohibited: that same push is the *production* trigger.
   Verified against configuration: production `render.yaml` sets no
   `branch:` and no `autoDeployTrigger:`, so the production Render
   service follows the repository default branch (`main`); the
   production Vercel project deploys Production from its production
   branch (read-back gate below). In *this* project a `main` push would
   merely classify as Preview — that does not make it safe. Use exactly
   one of the following, in this order:

   **a. Redeploy an existing Preview deployment (preferred; no push at
   all).** Redeploy is only valid if a Preview deployment already
   exists in the staging project — e.g. the failed Route A Preview
   record from Section 5, or any earlier Preview deployment. Per
   Vercel's redeploy documentation, redeploy rebuilds an *existing*
   deployment and, with no environment override, redeploys it to the
   original deployment's environment (Preview stays Preview) using the
   latest environment variables. So: dashboard → staging project →
   Deployments → ⋯ on that existing **Preview** deployment → Redeploy
   (equivalently `vercel redeploy <preview-deployment-url>` with the
   CLI linked to the staging project only). **Never redeploy a Preview
   before one exists** — if no Preview deployment record exists, this
   path is unavailable; do not invent a redeploy, continue to (b).
   This path performs no Git push and targets only a deployment object
   inside the staging Vercel project, so it cannot trigger Render
   (staging service: `autoDeployTrigger: 'off'`; production service:
   deploys only on its default branch) or the production Vercel
   project (a different project; nothing acts on it).

   **b. Create the first Preview deployment from the dedicated
   `staging` branch (only if (a) is unavailable).** One-time setup,
   gated — all read-backs must pass first, else **STOP/BLOCKED** (do
   not fall back to pushing `main`):
   - Production Vercel project: Production Branch reads back as `main`.
     If it reads back as `staging`, any other value, or cannot be read:
     **BLOCKED** — a `staging` push could then classify as Production
     somewhere.
   - Production Vercel project → Settings → Build and Deployment →
     Ignored Build Step: make the `staging` branch **and** the
     placeholder name (`sentinel-staging-production-placeholder`, which
     should never exist) unbuildable **there** before creating `staging`
     or any such branch. This is the only production-project setting
     this runbook may change. Two preconditions, both read back:
     - **System environment variables are exposed.** Settings →
       Environment Variables → the **Enable access to System Environment
       Variables** checkbox (older label: “Automatically Expose System
       Environment Variables”) must be checked. Without it,
       `VERCEL_GIT_COMMIT_REF` is empty inside the ignored step. If it is
       unchecked, **BLOCKED** — do not tick it as part of this runbook;
       that would be a second production-project change and must be
       scoped deliberately.
     - **Read the current Ignored Build Step value** and choose exactly
       one:
       - **Automatic:** set the fail-closed command
         `if [ -z "${VERCEL_GIT_COMMIT_REF:-}" ]; then exit 0; elif [ "$VERCEL_GIT_COMMIT_REF" = "staging" ] || [ "$VERCEL_GIT_COMMIT_REF" = "sentinel-staging-production-placeholder" ]; then exit 0; else exit 1; fi`.
         It builds `main` and every other named ref, cancels both gated
         names, and **cancels rather than builds when the variable is
         missing** (for example if exposure is later disabled).
       - **Only build production:** change nothing — it already cancels
         every Preview build, including both names in this project.
         Just read the setting back.
       - **Only build pre-production** (older label “Only build
         preview”): **BLOCKED** — do not edit it. In this project it
         cancels every production (`main`) build and builds Preview
         deployments, which is the opposite of the intended production
         policy. Changing it here would be a production policy change
         (either keep `main` canceled or start building it), not a
         staging-setup step. Report it and let the operator resolve
         production's build policy deliberately.
       - **Don't build anything:** change nothing — it already cancels
         every deployment, including both names; preserve that behavior.
       - **Already cancels both names and also cancels when the ref is
         missing:** change nothing.
       - **Cancels both names but builds when the ref is missing:** add
         the empty-ref `exit 0` guard (or replace it with the fail-closed
         command if that leaves every other ref's behavior unchanged).
       - **Any other value:** compose a command that cancels both names,
         cancels when the ref is missing, and preserves the current
         behavior for every other ref; if that cannot be done
         confidently, **BLOCKED**. Do not change whether `main` builds.
     Exit 0 cancels the deployment as CANCELED; exit 1 lets it build.
     Presets and custom commands run in BUILDING state and can read
     build-time system variables such as `VERCEL_GIT_COMMIT_REF` and
     `VERCEL_ENV` **only when the exposure above is enabled**. Save,
     re-open the setting, and read back the exact value (preset or
     custom command). Never use a bare `exit 0`, and never make `main`
     newly unbuildable.
   - Staging Vercel project: production branch is still the
     non-existent placeholder (≠ `staging`), ignored build step is
     still “Only build pre-production”, and the failed/canceled
     first-deployment record from Section 4 step 4 still exists (else
     the next deployment would again be first/Production).
   - No `staging` branch exists in the repository today (verified at
     audit time). Create it once at the reviewed `main` commit that
     carries PR #17 and the proxy code, e.g.
     `git push origin <reviewed-main-commit>:refs/heads/staging`
     (a new-branch ref push — no commit is pushed *to* `main`). This
     push cannot deploy production Render (production service follows
     only the default branch; staging Render deploys are manual-only)
     and cannot create a Production deployment in either Vercel
     project (`staging` ≠ `main` in production project per gate above;
     ≠ placeholder here).
   - Immediately after the push, verify the **production** project's
     Deployments tab. Vercel deduplicates by commit SHA within a project,
     so there are two acceptable outcomes:
     - a new record for the `staging` branch that is **CANCELED by the
       ignored build step** (no app build log, no Ready URL); or
     - **no new record at all**, because that SHA was already deployed in
       this project (for example, the same commit is already the
       production deployment). In that case no new build ran; confirm the
       existing deployment was not rebuilt and production still serves the
       same deployment.

     In both cases the production deployment/domain must be unchanged.
     If a record for the placeholder name exists (it should not), it must
     be CANCELED as well. A canceled record counts toward deployment
     quotas and runs the ignore-step command, but it does not run the
     app build and never serves the app. If a new `staging` record built,
     is Ready, or serves traffic: **STOP/BLOCKED** — the production guard
     failed. Do not proceed, and do not “clean up” by deleting deployments
     in the staging project.
   - In the staging project, confirm the push created the first **new**
     Preview deployment record (which Route A in Section 5 relies on). No
     new record is a known Vercel outcome when the commit SHA was already
     deployed in this project (SHA deduplication); that is the expected
     reason to use (c) below. If it did **not** appear automatically, use
     (c) below.

   **c. Create the deployment from the Git reference (reliable fallback
   when (b) does not create the first Preview automatically).** In the
   **staging** project only: Deployments → **Create Deployment** →
   **Branch-Based Deployment** → enter the full branch name `staging`
   (not a constructed URL) → **Create Deployment**. If Vercel prompts to
   choose a branch configuration because the same commit also exists on
   `main`, choose `staging` so the deployment uses the staging branch's
   Preview configuration and branch URL. This is Vercel's
   documented path for deploying a Git reference when automatic
   deployments are interrupted or unavailable. Because it targets only
   the staging project, it creates no deployment in the production
   project; because it is a Git-source deployment, the Git branch URL
   should be generated — verify it is displayed (Section 6 step 4), and
   if it is not, **BLOCKED**. Apply the same gates as (b): production
   branch is still the non-existent placeholder, the Section 4 step 4
   first-deployment record still exists, and the production project shows
   either a CANCELED `staging`/placeholder record or no new record for
   that SHA. When this
   is used here in Section 6 (after the Preview variables exist), confirm
   the result is **Preview**, passes `vercel.mjs` validation, and is
   **Ready**. When it is used from the Route A bootstrap (before those
   variables exist), the build is expected to fail validation; there only
   the Preview classification (and a displayed branch URL) matters.
   **Do not use `vercel deploy`/CLI for
   this bootstrap:** CLI deployments are not Git-provider deployments,
   so they produce only a unique `<project>-<hash>-<scope>` URL, not the
   stable Git branch URL needed for `STAGING_FRONTEND_ORIGIN` (a custom
   domain would be required, which is out of scope here). If Create
   Deployment instead returns the existing failed/first record (SHA
   deduplication) or otherwise fails, **BLOCKED** — do not construct the
   URL, do not widen origins, and do not proceed on a CLI-only deployment.

   For the Section 6 use of (c) (variables present), confirm **all** of:
   the deployment's environment is **Preview** (not Production), the
   build passes `vercel.mjs` validation, and the deployment **succeeds**
   (Ready). A failed build in the Route A bootstrap reveals nothing
   reliably — see Section 4.

   Subsequent staging code updates likewise move only the `staging`
   branch to a reviewed `main` commit
   (`git push origin <reviewed-main-commit>:refs/heads/staging`).
   That is a fast-forward move while the target descends from the
   current `staging` commit; each push to a commit SHA not already
   deployed in the staging project creates a *new* Preview deployment
   (not a redeploy) — if the SHA was already deployed there, expect no
   new record and use (c). After the first Preview exists (a) remains
   available for a no-push rebuild.
   Verify the production project's `staging` record (and any placeholder
   record) is CANCELED or absent because of SHA deduplication, and never
   Ready/serving, each time. Only a deliberate backward move is
   non-fast-forward — use the lease form in the Section 7 rollback, never a
   plain `--force`.

4. **Obtain/replace `STAGING_FRONTEND_ORIGIN` (Route B completion; skip
   the replacement if Route A already supplied the exact value):** from
   the successful Preview deployment's Overview/Deployments views, copy
   the **Git branch URL** for the `staging` branch
   exactly as displayed (bare origin, no path/query/fragment/trailing
   slash) and record it as `STAGING_FRONTEND_ORIGIN`. **BLOCKED** if no
   branch URL is displayed for a successful Preview deployment: stop —
   do not construct it from the documented pattern (63-character label
   truncation and anti-phishing shortening make the dashboard the only
   authoritative source). Then, in the Render staging service, set both
   `ALLOWED_ORIGINS` and `SENTINEL_FRONTEND_ORIGIN` to exactly that value
   (identical, single entry — replacing any Route B temporary bootstrap
   origin), save, and **manually redeploy** the Render service; confirm
   it starts cleanly. No Vercel change is needed: the branch URL aliases
   to the latest deployment of the branch automatically.
5. **Production guard re-check:** the Section 4 step 4 failed/canceled
   first-deployment record still exists (never deleted all deployments),
   no Production deployment in this project is Ready/serving a domain,
   the ignored build step is still “Only build pre-production”, the
   production branch is still the non-existent placeholder (not `main`),
   and `SENTINEL_*` variables still exist only in Preview scope. Never set
   this project's production branch back to `main` or add production
   credentials to it — with the placeholder name, the preview-only
   build step, and Preview-scoped variables, a Production deployment
   here cannot succeed; keep it that way. Also confirm production itself
   is unchanged by the staging trigger: production Render and the
   production Vercel project's production deployment/domain show no new
   deployment from this sequence. In the **production** Vercel project,
   any `staging`/placeholder record must be **CANCELED by its ignored
   build step**, or absent because Vercel deduplicated an already-deployed
   SHA (no new build); no such record may be Ready or serve traffic. A
   built/Ready preview there means the guard failed — **STOP/BLOCKED**,
   do not delete deployments to hide it. Re-read the production project's
   Ignored Build Step and confirm it is still the same value you read back
   in step 3(b), still cancels both names, and still exits 0 when
   `VERCEL_GIT_COMMIT_REF` is empty; confirm the **Enable access to System
   Environment Variables** checkbox is still checked; confirm the `staging`
   branch is still not any project's production branch, and confirm no
   `staging` or placeholder deployment in the production project has a
   Ready URL.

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
   healthy; staging Render service shows `ENVIRONMENT=staging`, one
   instance, auto-deploy off (`autoDeployTrigger: 'off'`), service branch
   pinned to `main`, and the Blueprint's
   **Auto Sync reads back No** (Blueprint Settings page; if a Blueprint
   change was pushed to the linked branch during setup, confirm no sync
   occurred until Manual sync was clicked); no temporary Route B bootstrap
   origin remains in either Render origin variable, and both equal the
   copied branch URL exactly; staging database is a separate resource from
   production (different host/name in the dashboard); Vercel staging
   project shows the failed/canceled first-deployment record still
   present, no Ready Production deployment, ignored build step =
   “Only build pre-production”; the production Vercel project's Ignored
   Build Step still cancels both names and still exits 0 on an empty
   `VERCEL_GIT_COMMIT_REF` (same value read back in Section 6 step 3(b)),
   system environment variables are still exposed, and any
   `staging`/placeholder record is CANCELED or absent
   (SHA deduplication), with no Ready URL; no
   production secret value was reused
   (compare by fingerprint/length in your password manager, never by
   printing values into logs/tickets).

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
  deployment in the staging project (Section 6 step 3(a) — a redeploy keeps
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
  this runbook; normal forward updates (Section 6 step 3(b): `staging` → a
  later reviewed `main` commit) remain fast-forward while `main` history is
  not rewritten, and use the plain refspec. If `main` is ever force-pushed
  or rebased, treat every `staging` update as potentially non-fast-forward
  and stop to re-plan rather than forcing. Do **not** use a revert commit
  on `staging` as the rollback
  mechanism unless the team accepts that `staging` will then diverge from
  `main` and every later forward update also becomes non-fast-forward.
- **Never push a revert or force-push to `main`** to roll staging back —
  `main` is the production trigger (Section 6 step 3).

After either path, re-run the health, direct-rejection, and browser checks
above, and confirm the Git branch URL again serves the rolled-back build. A
`staging` force-push may create a new Preview deployment or none at all —
the target SHA was already deployed in the staging project, so SHA
deduplication can apply. Do not assume the branch URL moved; if it did not,
use the redeploy path. On the production side, verify the push produced
either a CANCELED `staging` record or no new record, and that production is
unchanged (Section 6 step 3(b)).

## 8. Preventing unintended Preview / Production deployments (summary)

- **Render:** staging service has `autoDeployTrigger: 'off'` (no code
  deploys on commits) **and** the Blueprint's Auto Sync is set to No
  (Section 5.0; no automatic application of Blueprint-file changes on
  pushes), and the Blueprint generates no previews. Only a manual
  dashboard deploy or a Manual sync changes staging. The production
  Blueprint/service is a separate instance with its own settings — this
  change does not alter it.
- **Vercel staging project:** Production Branch = the non-existent
  placeholder name (Section 4 step 5), so deployments from the dedicated
  `staging` branch classify as Preview deployments here (pushes to
  `main` are never used as a staging trigger — they deploy production,
  Section 6 step 3); Ignored Build Step = “Only build pre-production”
  (`VERCEL_ENV=preview` only; any Production-classified build is
  canceled before building); `SENTINEL_*` variables are Preview-scoped
  only, so a Production build that somehow ran would still fail closed
  during `vercel.mjs` validation. The project's first deployment was
  Production-by-definition and was consumed by a failed/canceled record
  that must never be deleted en masse (deleting all deployments resets
  first-deployment status). Deployments in this project can never reach
  the real production project, which is a different Vercel project with
  its own variables/domains. Vercel deduplicates deployments by commit
  SHA, so a branch push at an already-deployed SHA may create no new
  Preview at all; that is the expected reason to use the dashboard
  Git-reference fallback (Section 6 step 3(c)), not a CLI-only
  deployment.
- **Vercel production project (guard):** its **custom Ignored Build Step**
  cancels any deployment whose `VERCEL_GIT_COMMIT_REF` is `staging` or
  the placeholder name, and cancels (fail closed) when the variable is
  missing (Section 6 step 3(b)), so the shared-repository
  `staging` push cannot build or serve a Preview deployment there with
  the production project's Preview-scoped variables. It can only see the
  variable if the project's system environment variables are exposed;
  verify that checkbox and the command by read-back. If the current step
  is “Only build pre-production”, it cancels `main` production builds and
  the branch path is BLOCKED — this runbook does not re-policy it. Then
  verify after each push that a new `staging` record
  is CANCELED or that no new record was created because the SHA was
  already deployed there (deduplication — no new build either way). A
  built or Ready `staging` record means the guard failed — STOP. This is
  a provider-side setting and can be edited or reset, so re-verify it
  before every `staging` branch push. Canceled builds still count toward
  deployment quotas (they run the ignore-step command), but they never
  run the app build and never serve the app.
- **GitHub Actions is not a deploy control:** the repo workflow runs tests
  and audits only (no deployment jobs). That absence does not stop
  provider-side Git integrations — the dashboard controls above are the
  actual prevention mechanism and must be re-verified if project settings
  are ever edited.

## 9. Remaining operator setup requirements (not done by this change)

- [ ] Create the Render Blueprint instance from `render.preview.yaml`,
      with **Auto Sync = No verified on the Blueprint Settings page**
      before any push to the linked branch (Section 5.0 — BLOCKED if it
      cannot be set/read back); supply the three `sync: false` values
      (Section 5).
- [ ] Create the separate Vercel staging project; set root `frontend/`;
      let the first (Production) deployment fail/cancel and **keep its
      record** (never delete all deployments); then set the preview-only
      ignored build step and the non-existent placeholder production
      branch (Section 4 step 5).
- [ ] Production Vercel project: first read back that **Enable access to
      System Environment Variables** is checked (else **BLOCKED**), then
      read and, if needed, set the custom
      Ignored Build Step that cancels `VERCEL_GIT_COMMIT_REF = staging`
      or `sentinel-staging-production-placeholder`, also cancels when that
      variable is empty, and preserves the
      previous behavior for every other ref; read it back, then verify
      the first `staging` push is CANCELED there (or creates no record
      because that SHA was already deployed) before proceeding (Section 6
      step 3(b) — **BLOCKED** if it cannot be set or verified, or if the
      current step is “Only build pre-production”).
- [ ] If the `staging` push does not create the first Preview
      automatically — a normal outcome when Vercel already deployed that
      commit SHA — use the staging project's **Create Deployment →
      Branch-Based Deployment → `staging`** fallback; do not substitute a
      CLI-only deployment (Section 6 step 3(c)).
- [ ] Generate and vault the staging-only proxy secret; enter it in both
      providers.
- [ ] Copy the exact Git branch URL from Vercel's first **successful**
      Preview deployment (Route A only if verifiably displayed earlier);
      enter it (identically) as Render `ALLOWED_ORIGINS` +
      `SENTINEL_FRONTEND_ORIGIN`, replacing any Route B temporary
      bootstrap origin, and manually redeploy Render (Section 6 step 4).
- [ ] Enter the verified Render staging origin as Vercel Preview
      `SENTINEL_API_ORIGIN`; create a Protection Bypass for Automation
      secret if automated tests must reach Preview URLs.
- [ ] Run Section 7 end-to-end and record results.
- [ ] Branch discipline (verified at audit time): PR #16's proxy code is
      merged to `main` and this file lands on `main` with PR #17, so both
      the Blueprint source branch and the service `branch:` pin are
      `main`. If either is ever moved, update **both** in the same
      reviewed change, Manual-sync the Blueprint (Auto Sync still No),
      re-verify the target branch carries the proxy-aware code, and
      repeat Section 7. The Vercel staging project's production branch
      stays the non-existent placeholder, the production Vercel
      project's production branch stays `main` (≠ `staging`, read-back
      gate in Section 6 step 3(b)), and staging deployments originate
      only from the dedicated `staging` branch, its dashboard
      Git-reference fallback, or a redeploy of an existing staging
      Preview — never from a push to `main`. Rollback moves the branch
      only with `--force-with-lease` (Section 7); never force `main`.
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
2. **Stable branch URL:** docs confirm the Git branch URL stays the same
   across pushes and points at the branch's latest deployment, but do
   **not** confirm that a failed/canceled deployment publishes a copyable
   branch URL — hence Route A is verify-or-BLOCKED and Route B (copy from
   the first successful Preview deployment) is the relied-upon path
   (Sections 4–6). If the first Preview is not created automatically, use
   the dashboard Git-reference fallback (Section 6 step 3(c)); a CLI
   deployment does not generate the stable Git branch URL. Also verify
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
   guarantee.** The production Vercel project's custom Ignored Build Step
   (Section 6 step 3(b)) is the only thing stopping a `staging` (or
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
   be ignored.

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
- Vercel Deployment Protection and Protection Bypass for Automation:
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
