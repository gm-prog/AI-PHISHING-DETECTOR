# SENTINEL AI — Preview (staging) deployment runbook

Operator runbook for auditing provider deployment triggers, provisioning an
isolated staging environment for the same-origin Vercel-to-Render proxy,
verifying access protection and application behavior, and containing or rolling
back unexpected deployments.

> **Status of this document:** repository-only documentation. Reading,
> approving, or merging this file does **not** prove live GitHub, Vercel, or
> Render settings and authorizes **no** merge, deployment, Blueprint sync,
> rollback, or provider-configuration change. Every live value must be read
> back directly from the provider at execution time.
>
> **Scope of provider changes:** executing Sections 6–8 provisions separate
> staging resources and modifies **at most one** existing production-project
> setting: the production Vercel project's **Ignored Build Step** (only under
> Vercel Path A and only through the change-control procedure in Section 8.2).
> Production `render.yaml`, production Render services/Blueprints, and
> production Vercel environment variables and domains are not modified by this
> runbook.
>
> **Execution order:** complete **Section 4** (Pre-merge audit and
> authorization gate) **before** merging PR #17 into `main`. Execute
> **Sections 5–11** only **after** PR #17 is merged and each stage's separate
> authorization record is in place.

## Contents

- [1. Roles, decision definitions, and execution rules](#1-roles-decision-definitions-and-execution-rules)
- [2. Evidence bundle, freshness, and invalidation](#2-evidence-bundle-freshness-and-invalidation)
- [3. Architecture, isolation boundaries, and estimated cost](#3-architecture-isolation-boundaries-and-estimated-cost)
- [4. Pre-merge audit and authorization gate (before merging PR #17)](#4-pre-merge-audit-and-authorization-gate-before-merging-pr-17)
- [5. Prerequisites and production-resource topology (post-merge)](#5-prerequisites-and-production-resource-topology-post-merge)
- [6. Create and protect the Vercel staging project (API-first, protection before Git)](#6-create-and-protect-the-vercel-staging-project-api-first-protection-before-git)
- [7. Create the Render staging Blueprint and backend (post-merge, manual)](#7-create-the-render-staging-blueprint-and-backend-post-merge-manual)
- [8. Staging-branch push controls, production guard change control, and first Preview](#8-staging-branch-push-controls-production-guard-change-control-and-first-preview)
- [9. Verification sequence (deployment state, accessibility, and functional checks)](#9-verification-sequence-deployment-state-accessibility-and-functional-checks)
- [10. Incident containment and rollback procedures](#10-incident-containment-and-rollback-procedures)
- [11. Preventive control summary, operator checklist, and teardown](#11-preventive-control-summary-operator-checklist-and-teardown)
- [12. Security risks and unresolved assumptions](#12-security-risks-and-unresolved-assumptions)
- [13. Sources and verified in-repo contracts](#13-sources-and-verified-in-repo-contracts)

---

## 1. Roles, decision definitions, and execution rules

### 1.1 Accountable roles

This runbook assigns accountability by role rather than personal name. Record
the real actor identity mapped to each role in the evidence bundle
(Section 2.2). **If the organization has not assigned a required role, every
action gated by that role remains `BLOCKED`.**

| Role | Accountable responsibility | Actions gated |
| --- | --- | --- |
| **Inventory operator** | Enumerates provider accounts/teams/workspaces, projects, services, Blueprints, and repository overrides; collects non-secret read-back evidence. | Sections 4.1, 4.2, 8.3 |
| **Completeness attestor** | Signs the completeness attestation confirming all known accounts/teams/workspaces and resources were accounted for (including inaccessible ones). | Section 4.1.1, Section 2.4 |
| **Deployment authorization approver** | Grants one-time, scoped, expiring approval for any merge-triggered or manual deployment consequence surfaced by the audit. | Section 4.3, Section 4.5, Section 8.3 |
| **Production configuration change approver** | Approves any edit to an existing production resource (specifically the production Vercel Ignored Build Step, or restoring its prior value). | Section 8.2 |
| **Blueprint initial-sync approver** | Approves the one-time initial sync of a Render Blueprint transitioning from `status: created`, and any subsequent manual sync. | Section 7.2 |
| **Merge authority** | Merges PR #17 into `main` only after Decisions 1–3 (Sections 4.1–4.3) pass with fresh evidence bound to the exact committed head SHA. | Section 4.4 |
| **Incident stop/containment authority** | Declares an unintended deployment incident, orders immediate cancellation and trigger suppression, and invokes the hold-from-normal-use state. | Section 10.1, Section 10.2 |
| **Rollback approver/operator** | Inspects and approves any rollback target before activation and executes the authorized rollback procedure. | Section 10.4, Section 10.5, Section 10.6 |
| **Verification owner** | Executes functional, security, isolation, unauthenticated-access, and post-rollback checks and records pass/fail evidence. | Section 9, Section 10.7 |
| **Hold-release authority** | Lifts a hold-from-normal-use state after post-rollback verification passes and evidence is complete. | Section 10.7 |
| **Teardown authority** | Approves and confirms deletion of staging resources and archiving of the final evidence bundle. | Section 11.3 |

One person may hold multiple roles only if permitted by the organization's
segregation-of-duties policy; record that policy check explicitly. Passing a
read-only audit role check never grants merge, deployment, configuration-change,
initial-sync, or rollback authority.

### 1.2 Controlled decision definitions

Use only these four status values across every gate, matrix cell, verification
check, and record template:

| Status | Precise meaning | Permitted next action | Required evidence |
| --- | --- | --- | --- |
| **`PASS`** | All preconditions, read-backs, authorization records, and objective acceptance criteria for the step are satisfied with fresh, non-secret evidence bound to the exact commit SHA. | Proceed to the next dependent step (does **not** authorize later separately gated actions). | Timestamped UTC record with actor, role, resource ID, observed value/result, and evidence reference. |
| **`FAIL`** | An observed check contradicted an expected safety, security, functional, or isolation condition (for example, a `staging` push built Ready in the production project, or an unauthenticated request reached protected app content). | Stop immediately. Do not proceed. Invoke incident containment (Section 10) if an unintended deployment or exposure exists. | Timestamped UTC record describing expected vs observed result, affected resource, and containment trigger. |
| **`BLOCKED`** | A required input, role assignment, provider access, read-back, authorization record, approved storage policy, rollback target inspection, or freshness condition is missing, inaccessible, stale, ambiguous, or unapproved. | Stop. Resolve the missing prerequisite through normal authorized channels and repeat the affected check. Never work around `BLOCKED` by weakening controls or assuming defaults. | Timestamped UTC record naming the exact missing/stale/unverified condition and the role required to resolve it. |
| **`NOT APPLICABLE`** (`N/A`) | The step does not apply because a verified prerequisite established absence of the target resource (for example, zero relevant production Vercel projects under Path B) or an optional feature is unused. | Continue past the non-applicable step; all remaining applicable steps still apply in full. | Explicit zero-resource evidence (Section 2.4) or verified scope proof plus completeness attestation. |

### 1.3 Ground rules

- **Read-only during audits.** During Sections 4.1, 4.2, and 8.3, inspect
  dashboards and read-only API endpoints only. Do not trigger deployments,
  redeploys, builds, or Blueprint syncs; do not edit provider settings, push
  branches, merge PRs, delete projects, or rotate secrets.
- **No assumed account completeness.** Never assume the currently signed-in
  browser session, CLI login, API token scope, or connected tool represents the
  complete inventory of Vercel accounts/teams or Render accounts/workspaces.
  Reconcile provider visibility against known ownership records and GitHub
  integration evidence.
- **Observed live state only.** Repository files (`render.yaml`,
  `render.preview.yaml`, `frontend/vercel.mjs`, `.github/workflows/security.yml`)
  define desired contracts only. Never infer live provider settings from YAML,
  code, comments, or branch names.
- **Non-secret evidence only.** Record account/team/workspace names, slugs, and
  IDs, resource IDs, non-secret URLs, setting keys/states, boolean presence
  flags, commit SHAs, UTC timestamps, actor identities, and roles. **Never**
  record API tokens, passwords, `SENTINEL_PROXY_SHARED_SECRET`, `DATABASE_URL`
  or connection strings, bypass secret values, authenticated browser cookies,
  or environment-variable values in evidence, PR comments, tickets, chat, or
  shell history.
- **Fail closed.** Unknown, inaccessible, partially paginated, conflicting
  UI/API, or stale state is **`BLOCKED`**, never assumed safe and never
  recorded as zero resources. Do not disable provider automation, edit YAML,
  delete deployments, or upgrade plans to force a `PASS`.

### 1.4 Shell, CLI, and dashboard conventions

Every action step is labeled with its execution surface:

- **`[Dashboard]`** — performed in the provider's web UI.
- **`[CLI]`** — performed with a provider CLI (`vercel`, `render`) or `gh`.
- **`[API]`** — performed via documented HTTPS REST API calls (read-only unless
  explicitly marked as a state-changing mutation).
- **`[Git]`** — performed with `git`.
- **`[POSIX sh]`** — POSIX shell syntax (`sh`, Bash, zsh, Git Bash, WSL).
- **`[PowerShell]`** — Windows PowerShell syntax (`pwsh` / Windows PowerShell).

**POSIX and PowerShell commands are not interchangeable:**

- PowerShell does **not** use `\` for line continuation (it uses backtick `` ` ``,
  or run each command on one line).
- PowerShell does **not** support `VAR=value command` inline prefixing,
  `$(...)` word-splitting identically to `sh`, or `[ -z "${VAR:-}" ]` test
  syntax.
- On Windows, run POSIX test commands (such as the Ignored Build Step check in
  Section 8.2) explicitly inside `sh` (Git Bash or WSL), not PowerShell.
- On Windows, `openssl` may not be installed by default; Section 7.2 provides a
  native PowerShell CSPRNG alternative.

---

## 2. Evidence bundle, freshness, and invalidation

### 2.1 Storage location, naming, and retention prerequisite

This runbook does **not** invent an organizational storage location, naming
scheme, or retention period. Before executing Section 4, confirm that an
approved repository or project policy defines:

1. **Durable storage location** (non-secret, access-controlled, immutable or
   version-tracked audit repository, ticketing system, or release store).
2. **Naming convention** linking each bundle to `PR-17`, exact committed SHA,
   environment (`prod-audit` / `staging`), and ISO-8601 UTC date.
3. **Retention period** and access controls (read-only archival after release
   or teardown).

**If no approved storage location, naming rule, or retention policy exists,
record it as a missing prerequisite (`BLOCKED`)** until the responsible owner
designates one. Do not store sensitive values or unredacted API dumps in the
Git repository.

### 2.2 Evidence bundle record categories

Organize every release evidence bundle into six separated categories so facts,
assumptions, approvals, and decisions are never conflated:

| Category | Contents | Minimum required fields |
| --- | --- | --- |
| **1. Observed provider facts** | Direct read-backs from Vercel and Render dashboards/APIs, including zero-resource proofs and redacted access/bypass policies. | Provider, account/team/workspace ID, resource ID, API/UI surface inspected, pagination status, observed value (non-secret), UTC ISO-8601 timestamp, operator identity & role, evidence reference. |
| **2. Repository facts** | Exact committed revision checks, file inspections, and local test outputs. | Repo (`gm-prog/AI-PHISHING-DETECTOR`), branch, exact full 40-char committed head SHA (never an uncommitted working tree), file path, SHA-256 fingerprint (for doc/evidence artifacts), command & exit code, UTC timestamp, operator identity & role. |
| **3. Assumptions and unresolved items** | Explicitly tracked gaps (for example, cookie propagation untested, workspace lock UI-only, missing TTL policy, or stale YAML comments). | Item ID, description, impact on safety, owning role, resolution condition, status (`OPEN` / `BLOCKED` / `RESOLVED`). |
| **4. Authorizations** | Scoped, one-time, expiring approvals for merge-triggered deploys, production config changes, Blueprint initial syncs, manual deploys, or rollbacks. | Approver identity & role, exact PR/action, committed head SHA, provider/account/team/workspace/resource ID, consequence & environment, explicit acknowledgment, one-time scope, expiry (UTC or event boundary), ISO-8601 UTC timestamp, durable approval reference. |
| **5. Go/no-go decisions** | Formal gate outcomes referencing categories 1–4. | Gate ID, decision (`PASS` / `FAIL` / `BLOCKED` / `N/A`), decision owner identity & role, committed head SHA, references to fresh fact and authorization records, UTC timestamp. |
| **6. Containment and rollback records** | Incident timeline, cancellations, trigger suppression, pre-/post-rollback snapshots, verification outputs, and hold release. | Incident ID, stop/rollback/hold-release actors & roles, before/after deployment IDs & SHAs, config/env fingerprint comparison (non-secret), DB revision, trigger/auto-deploy/cron states, verification results, UTC timestamps. |

**Revision binding:** every evidence bundle must bind to an **exact immutable
committed SHA**. Evidence gathered against an uncommitted working tree or
unstaged edit cannot satisfy Section 4.

### 2.3 Freshness and immediate invalidation rules

This runbook enforces **event-based freshness and immediate invalidation**. It
does **not** invent an arbitrary time-to-live (TTL).

**Mandatory re-read points** — repeat the affected provider read-backs
immediately before:

1. Issuing merge authorization (Section 4.3) and executing merge (Section 4.4).
2. Connecting Git or initiating the first deployment on the staging Vercel
   project (Section 6).
3. Modifying the production Vercel Ignored Build Step (Section 8.2).
4. Creating, pushing, or force-pushing the `staging` branch (Sections 8.3,
   10.6).
5. Approving any Render Blueprint initial sync or manual sync (Section 7.2).

**Immediate invalidation triggers** — any of the following invalidates affected
read-back evidence immediately upon occurrence:

- Account, team, workspace, or ownership/access change.
- Repository Git integration connected, disconnected, or changed.
- Vercel project, Custom Environment, Render service, or Render Blueprint
  created, deleted, renamed, transferred, or suspended/resumed.
- Branch change (Vercel Production Branch, Custom Environment matcher, Render
  service `branch`, Render Blueprint `branch`, or repository default branch).
- Deployment Protection, access list, access request approval, Shareable Link,
  Automation Bypass secret, Trusted Source, Trusted IP, Exception, or OPTIONS
  Allowlist change.
- Trigger change (Vercel Ignored Build Step, `autoExposeSystemEnvs`, Deploy
  Hook, `deploymentPolicy`, Render `autoDeployTrigger`, `buildFilter`,
  `rootDir`, `previews.generation`, Blueprint `autoSync`, or workspace lock).
- Change to a repository-level config file (`frontend/vercel.mjs`,
  `vercel.json`, `vercel.ts`, `render.yaml`, `render.preview.yaml`, or
  `.github/workflows/*`) or a new commit on the PR/target branch.

**Hard maximum age (TTL):** if the organization requires a numeric maximum age
between read-back and execution, record that threshold as an **owner-approved
organization policy** in the evidence bundle. Until such a policy is approved,
rely strictly on the mandatory re-read points and immediate invalidation rules
above.

**Failure outcome:** if any required evidence is stale, invalidated,
inaccessible, incomplete, or outside an approved TTL policy, mark the gate
**`BLOCKED`** and repeat the affected verification before continuing.

### 2.4 Zero-resource inventory evidence rules

A zero-resource finding is valid **only** when distinguished from an incomplete
or inaccessible inventory:

1. Record an explicit count of `0` per provider, account/team/workspace, and
   resource category (Vercel projects; Render services; Render Blueprints;
   relevant databases where inspected).
2. Record the exact inventory surface inspected (`[Dashboard]` page and/or
   `[API]` endpoint with query parameters) and the UTC ISO-8601 timestamp.
3. Confirm full enumeration across **all pages** (follow pagination cursors
   until exhausted; record final page/cursor state).
4. **Never** interpret HTTP `401`/`403`/`404`/`429`/`5xx`, missing token
   scopes, inaccessible accounts, partial pagination, or unavailable surfaces
   as zero resources. Mark them **`BLOCKED`**.
5. Cross-check API listings against the dashboard whenever permissions,
   early-access features, or API omissions could hide a category (for example,
   confirming Render Blueprints across all workspaces, noting Section 4.1.4's
   exact API contract).
6. Do **not** fabricate settings rows for absent resources; record verified
   absence and mark settings-specific checks **`NOT APPLICABLE`**.
7. A zero-resource result still requires the **Completeness attestation**
   (Section 2.5).

### 2.5 Record templates

Copy these templates into the approved durable evidence store (Section 2.1). Do
**not** paste secret values into any field.

#### Template A — Completeness attestation

```markdown
### Completeness Attestation
- Bundle / PR: PR #17 — exact committed SHA: `<40-char SHA>`
- UTC timestamp: `<YYYY-MM-DDTHH:MM:SSZ>`
- Completeness attestor (identity / role): `<name or ID> / Completeness attestor`
- Vercel accounts/teams enumerated: `<list of non-secret names/slugs/IDs>`
- Render accounts/workspaces enumerated: `<list of non-secret names/slugs/IDs>`
- Known inaccessible or unverified accounts/teams/workspaces: `<none OR list -> BLOCKED>`
- Zero-resource scopes (if any, citing Section 2.4 proof): `<none OR refs>`

Attestation: I attest that, to the best of my knowledge, the provider-account
inventory above is complete: every Vercel account/team and Render
account/workspace known to own, configure, or deploy
`gm-prog/AI-PHISHING-DETECTOR` has been identified and recorded (with any
inaccessible scope explicitly marked BLOCKED), and every relevant project,
Custom Environment, service, and Blueprint has been read back as recorded in
this bundle.
```

#### Template B — Merge-triggered deployment authorization record

```markdown
### Merge-Triggered Deployment Authorization
- Decision status: `<PASS | BLOCKED>`
- Approver identity and role: `<identity> / Deployment authorization approver`
- PR number and exact committed head SHA: `PR #17 / <40-char SHA>`
- Affected provider: `<Vercel | Render>`
- Account / team / workspace ID: `<non-secret ID and name>`
- Affected resource identity: `<project / Custom Env / service / Blueprint name and ID>`
- Deployment consequence and environment: `<Production deployment | Preview deployment | Custom Environment deployment | Render service deploy | Blueprint sync> — <env>`
- Explicit acknowledgment: `I acknowledge that merging PR #17 commit <SHA> into main can trigger the deployment consequence named above on the resource named above.`
- One-time scope: `Valid ONLY for merging PR #17 at commit <40-char SHA> into main; covers no later commits, pushes, manual deploys, or Blueprint syncs.`
- Expiry: `<YYYY-MM-DDTHH:MM:SSZ OR immediately upon PR #17 merge/close/new commit>`
- ISO-8601 UTC timestamp: `<YYYY-MM-DDTHH:MM:SSZ>`
- Durable approval evidence reference: `<ticket/PR approval URL or immutable archive ref>`
- Freshness check ref (Decision 1 read-back UTC): `<timestamp and evidence ref>`
```

#### Template C — Production Ignored Build Step change-control record

```markdown
### Production Vercel Ignored Build Step Change Control
- Approver identity and role: `<identity> / Production configuration change approver`
- Project name / ID / team ID: `<non-secret IDs>`
- Target commit SHA checked for repo `ignoreCommand`: `<40-char SHA>` (`<none found | found -> BLOCKED>`)
- `autoExposeSystemEnvs` read-back before edit: `<true | false -> BLOCKED>`
- Exact previous value (preset or command string): `<verbatim value>`
- Exact new value (`<= 256` chars): `<verbatim command; length N chars>`
- Local POSIX `sh` test results (exit codes): unset=`<rc>`, `""`=`<rc>`, `staging`=`<rc>`, `sentinel-staging-production-placeholder`=`<rc>`, `main`=`<rc>`, `feature/test`=`<rc>`
- Availability risk acknowledged (missing `VERCEL_GIT_COMMIT_REF` cancels `main` builds): `<yes/no>`
- Post-save read-back matches exact new value: `<yes/no>`
- Restoration value and owner: `<previous value> / <role>`
- ISO-8601 UTC timestamp & durable evidence ref: `<timestamp> / <ref>`
```

#### Template D — Render Blueprint initial-sync authorization record

```markdown
### Render Blueprint Initial-Sync Authorization
- Approver identity and role: `<identity> / Blueprint initial-sync approver`
- Workspace name / ownerId: `<non-secret IDs>`
- Blueprint name / ID: `<name> / <exs-...>`
- Repo / Blueprint branch / file path: `gm-prog/AI-PHISHING-DETECTOR / <branch> / render.preview.yaml`
- Exact committed SHA reviewed on sync plan: `<40-char SHA>`
- Pre-sync `status` and `autoSync`: `created / <true|false>`
- Workspace lock state (dashboard read-back): `<unlocked | locked | unknown -> BLOCKED>`
- New resources reviewed on plan screen (names, paid plans, region, DB ref): `<list>`
- Estimated cost confirmed on plan screen: `<amount/month>`
- One-time scope: `Initial sync transition ONLY for Blueprint <exs-...> at commit <SHA>; Auto Sync must read back false before subsequent pushes.`
- Expiry & ISO-8601 UTC timestamp: `<expiry> / <YYYY-MM-DDTHH:MM:SSZ>`
- Durable approval evidence reference: `<ref>`
```

---

## 3. Architecture, isolation boundaries, and estimated cost

### 3.1 Target staging architecture

```text
Browser ──/api/*──> Vercel STAGING project (Preview deployment)
                      │  server-side rewrite injects x-sentinel-proxy-auth
                      ▼
                    Render STAGING backend ──> Render STAGING Postgres
                    (ai-phishing-detector-backend-staging)
```

Every isolation guarantee below holds **only when both the repository contract
and the live provider read-back confirm it**:

| Boundary | Repository contract | Live provider verification required |
| --- | --- | --- |
| Separate Render resources | `render.preview.yaml` (on PR #17 branch `36430a3`) defines `ai-phishing-detector-backend-staging` and `ai-phishing-detector-db-staging` separately from `render.yaml`. | Separate Blueprint instance pointing at `render.preview.yaml`; production Blueprint (if any) unchanged. |
| Separate database | `DATABASE_URL` uses `fromDatabase` referencing `ai-phishing-detector-db-staging`; `backend/alembic/env.py` resolves `DATABASE_URL` (after programmatic override, before `app.db` default). | Confirm staging service references the staging DB ID/host, never production. |
| No SQLite fallback | `ENVIRONMENT=staging` in `backend/app/config.py` fails closed at startup if `DATABASE_URL` is missing, blank, SQLite, or malformed. | Confirm `ENVIRONMENT=staging` live on service; never downgrade to `development`/`test`. |
| Separate proxy secret | `SENTINEL_PROXY_SHARED_SECRET` is `sync: false`; `backend/app/config.py` and `frontend/scripts/api-upstream-origin.mjs` enforce `>= 32` printable-ASCII chars with no whitespace. | Distinct from any production secret (verified by length/fingerprint in password manager, never printed). |
| Direct access refused | `SENTINEL_REQUIRE_PROXY_AUTH=true`; `backend/app/main.py` exempts only `GET`/`HEAD` on `/api/health` and `/api/ready`, returning HTTP `403` when `x-sentinel-proxy-auth` is missing/invalid. | Verified by negative direct test (Section 9.2, Check 3). |
| Manual-only Render deploys | `render.preview.yaml` sets `autoDeployTrigger: 'off'` and top-level `previews.generation: 'off'` (no service-level `previews` block). | Confirm live `autoDeployTrigger`, Blueprint `autoSync: false`, and workspace lock state (Section 7.1–7.2). |
| Explicit branch pin | `render.preview.yaml` pins service `branch: main`. Blueprint source branch is a **separate** provider setting (chosen when creating the Blueprint). | Confirm both Blueprint source branch and service effective branch live (Section 4.1.3–4.1.4). |
| Preview-scoped Vercel vars | `frontend/vercel.mjs` reads `SENTINEL_API_ORIGIN` and emits `deploymentEnv("SENTINEL_PROXY_SHARED_SECRET")`; throws at build time if missing/invalid. `frontend/.env.production` has no active `VITE_API_BASE_URL`. | Confirm `SENTINEL_*` exist only in staging project Preview scope; zero `VITE_API_BASE_URL` in any scope. |
| Production Vercel staging-ref guard (Path A only) | Repository `frontend/vercel.mjs` defines no `ignoreCommand` or `git.deploymentEnabled` (at `a76a1b5`). | Confirm repo overrides at target SHA and live Ignored Build Step + `autoExposeSystemEnvs` (Section 8.2). |
| Private DB ingress | `render.preview.yaml` sets `ipAllowList: []` (private network only, region `oregon`). | Confirm live DB `ipAllowList` is empty unless a temporary operator CIDR is approved. |
| Forwarded IPs untrusted | `SENTINEL_TRUST_PROXY_CLIENT_IP=false` (`backend/app/config.py` defaults `false` and requires `SENTINEL_REQUIRE_PROXY_AUTH`). | Confirm live value remains `false` until Preview header behavior is measured. |

**Note on `render.preview.yaml` comments:** at PR #17 commit `36430a3`, inline
comments in `render.preview.yaml` simplify Render's branch-inheritance rule and
imply Auto Sync can be toggled before the initial sync. Section 7.1 states the
exact current Render documentation; do **not** treat YAML comments as live
provider behavior.

### 3.2 Rate limiting, cookies, and unverified runtime behaviors

- **Rate limiting:** `backend/app/config.py` requires Redis only when
  `ENVIRONMENT == "production"`. Staging uses `RATE_LIMIT_STORAGE_URI=memory://`
  with `numInstances: 1`, so per-process limits stay coherent within one
  container and reset on restart/redeploy. Do not scale above 1 instance without
  configuring shared Redis.
- **Cookies:** behind the same-origin proxy, API cookies are first-party to the
  Vercel staging origin, so staging sets `AUTH_COOKIE_SAMESITE=lax` and
  `AUTH_COOKIE_SECURE=true` (whereas `render.yaml` production uses `none` with
  `true`). Live `Set-Cookie` propagation through Vercel's external rewrite is
  **unverified** until Section 9.2, Check 6 passes in a real browser.
- **Client IP:** `SENTINEL_TRUST_PROXY_CLIENT_IP=false` means rate limits key on
  the direct peer seen by Render, which behind Vercel may group multiple users.

### 3.3 Estimated Render resource cost

Recorded from `render.preview.yaml` (PR #17 commit `36430a3`; pricing noted as
verified `2026-12-14` against `https://render.com/pricing`, **not re-verified
live during the `2026-12-16` documentation remediation**). Re-confirm every
plan ID and price on the Blueprint sync review screen before approving creation:

| Resource | Plan ID | Sizing | Recorded estimate |
| --- | --- | --- | --- |
| Web service `ai-phishing-detector-backend-staging` | `0.5c-512mb` (paid required for `preDeployCommand`) | 0.5 CPU / 512 MB | $7/month |
| Postgres `ai-phishing-detector-db-staging` | `0.1c-256mb` (deliberately not `free`) | 0.1 CPU / 256 MB / 100 connections | $6/month |
| Postgres storage | `diskSizeGB: 5` | 1 GB included + 4 GB × $0.30/GB/mo | $1.20/month |
| Pipeline minutes (build + preDeploy) | Workspace allotment | Overage billed by Render | Confirm live in dashboard |

- **Estimated subtotal:** ~$14.20/month ($13 compute + $1.20 storage) excluding
  pipeline overages. Delete staging resources when testing completes
  (Section 11.3).
- **Why not `free` Postgres:** Render free Postgres databases expire 30 days
  after creation (followed by a grace period and deletion).
- **Vercel cost:** verify team plan allowances, deployment quotas, and
  concurrent build limits live in the Vercel dashboard (canceled Ignored Build
  Step runs still consume quotas and build slots — Section 9.1).

---

## 4. Pre-merge audit and authorization gate (before merging PR #17)

**This gate must complete before PR #17 is merged into `main`.** It separates
five independent decisions. Passing Decision 1 or Decision 2 **never**
authorizes a merge, deployment, Blueprint sync, or provider-setting change.

| Decision | Gate question | Required role | Can satisfy later decisions? |
| --- | --- | --- | --- |
| **4.1** | Are all provider accounts, resources, triggers, and repo overrides read back with fresh evidence? | Inventory operator + Completeness attestor | **No** |
| **4.2** | What exact consequence does each Git/manual/sync event have on every discovered resource? | Inventory operator | **No** |
| **4.3** | Is any merge-triggered deployment explicitly authorized before merge? | Deployment authorization approver | **No** |
| **4.4** | Is merging PR #17 at the exact committed head SHA approved? | Merge authority | **No** |
| **4.5** | Are post-merge manual deploys, config changes, or Blueprint syncs authorized? | Relevant role per action | Separate gate per action |

### 4.1 Decision 1 — Provider inventory and configuration read-back

- **Preconditions:** Approved evidence store confirmed (Section 2.1); target is
  the **exact committed PR #17 head SHA**; roles assigned (Section 1.1).
- **Mode:** Strictly read-only.

#### 4.1.1 Account, team, and workspace enumeration

- **Role:** Inventory operator; signed by Completeness attestor.
- **Action (`[Dashboard]` / `[API]`):**
  1. List every Vercel account/team and every Render account/workspace known to
     own, configure, or deploy `gm-prog/AI-PHISHING-DETECTOR` (personal, team,
     org, legacy, delegated, and prior integration accounts).
  2. Cross-check against GitHub App / integration installations and repository
     deployment history where accessible.
  3. Record any known account/team/workspace that is inaccessible or lacks
     read permission.
  4. Apply Section 2.4 for any account/team/workspace with `0` relevant
     resources.
  5. Complete and sign **Template A** (Section 2.5).
- **Expected observable result:** Complete, attested list of non-secret
  account/team/workspace IDs with zero uninspected known scopes.
- **Failure outcome:** Any inaccessible known account, missing permission, or
  unsigned attestation => **`BLOCKED`**.

#### 4.1.2 Vercel project and trigger read-back

- **Role:** Inventory operator.
- **Action (`[API]` + `[Dashboard]`):**
  1. For each enumerated Vercel account/team, call
     `GET /v10/projects` (follow pagination to exhaustion) or inspect the
     dashboard projects list to find **every** project linked to
     `gm-prog/AI-PHISHING-DETECTOR` (production, staging, duplicate, archived,
     or test projects).
  2. For each linked project, call `GET /v9/projects/{idOrName}` (with `teamId`
     or `slug` where applicable) and cross-check Dashboard **Settings**. Record
     non-secret values only:
     - Team/account name, slug, ID; project name and ID.
     - Git link: repository, `link.productionBranch`, `link.deployHooks`
       (presence, name, target branch/ref — **never** the hook URL secret).
     - **Production Branch** (`Settings → Environments → Production → Branch Tracking`).
     - **Custom Environments** (`customEnvironments`: slug, branch matcher,
       domains, linked triggers).
     - **Ignored Build Step** (`commandForIgnoringBuildStep` or dashboard
       preset) and **`autoExposeSystemEnvs`** (`Settings → Environment Variables →
       Enable access to System Environment Variables`).
     - **`deploymentPolicy`** and `previewDeploymentsDisabled`, if present.
     - **Deployment Protection** (`ssoProtection.deploymentType`,
       `passwordProtection` enabled state only, `trustedIps` enabled/mode,
       `trustedSources`, `protectionBypass` presence/scope only — **never**
       secret values), plus dashboard **Access / Requests**, **Shareable Links**,
       **Deployment Protection Exceptions**, and **OPTIONS Allowlist**.
  3. Record exact UTC timestamp for each project read-back.
- **Expected observable result:** Every linked project accounted for with
  direct live read-backs and zero pagination gaps.
- **Failure outcome:** Failed API call, missing field where behavior cannot be
  established, inaccessible project, or UI/API conflict => **`BLOCKED`**.

#### 4.1.3 Render service read-back

- **Role:** Inventory operator.
- **Action (`[API]` + `[Dashboard]`):**
  1. For each enumerated Render workspace, call `GET /v1/services` with
     `includePreviews=true` (pass `ownerId`, follow `cursor` until exhausted)
     and cross-check the dashboard. Include **all** service types: web
     services, private services, background workers, cron jobs, static sites,
     and any other Git-linked service type.
  2. For each service linked to `gm-prog/AI-PHISHING-DETECTOR`, record:
     - Workspace `ownerId`/name, service ID, name, service type, `environmentId`,
       and `suspended` state.
     - Linked repository (`repo`) — note whether it is the same repo as any
       managing Blueprint or a different repo.
     - Effective deployment **`branch`** and **branch source**: explicitly set
       on the service/YAML, or inherited. **Render branch-inheritance rule:**
       - **Same repository as the Blueprint:** an omitted service `branch`
         inherits the **Blueprint source branch**.
       - **Different repository from the Blueprint:** an omitted service
         `branch` follows **that repository's default branch**.
     - Live **`autoDeploy`** and **`autoDeployTrigger`** values (exact value
       shown; **never** infer `'off'` from an omitted YAML or API field).
     - **`rootDir`**, **`buildFilter`** (`paths` / `ignoredPaths` — note:
       omitting `buildFilter` in a Blueprint clears existing filters on sync,
       and Blueprint YAML changes/syncs always ignore `buildFilter`), and
       `buildSourceId` if present.
     - Preview behavior (`previews.generation` / PR preview configuration).
     - Deploy hook presence (do **not** record secret hook URLs) and whether
       `[skip render]` / `[render skip]` commit/PR-title behavior applies.
  3. Record exact UTC timestamp for each service read-back.
- **Expected observable result:** Every Git-linked Render service recorded with
  effective branch, branch source, live trigger, filters, and preview state.
- **Failure outcome:** UI/API disagreement, unreadable branch/trigger, or
  incomplete pagination => **`BLOCKED`**.

#### 4.1.4 Render Blueprint inventory and initial-sync read-back

Use the exact authoritative Render Blueprint API contracts — do **not** confuse
the Blueprint listing endpoint with the sync-list endpoint:

| Endpoint | Purpose | Critical contract nuance |
| --- | --- | --- |
| `GET /v1/blueprints` (`ownerId`, `cursor`, `limit`) | List Blueprints across workspaces (or all accessible if `ownerId` omitted). | Returns `status` enum including **`created`**. **Does NOT exclude unapproved `created` Blueprints** (still cross-check dashboard for token-scope or visibility gaps). |
| `GET /v1/blueprints/{blueprintId}` | Retrieve one Blueprint (`exs-...`). | Returns `id`, `ownerId`, `name`, `status`, `autoSync`, `repo`, `branch`, `path`, `lastSync`, `resources`. Does **not** return workspace lock state. |
| `GET /v1/blueprints/{blueprintId}/syncs` (`cursor`, `limit`) | List sync history for one Blueprint. | **This endpoint excludes planned syncs not yet approved (in the `created` state).** Returns `sync.id`, `sync.commit.id`, `sync.startedAt`, `sync.completedAt`, `sync.state` (`created`, `pending`, `running`, `error`, `success`). |
| `PATCH /v1/blueprints/{blueprintId}` | **Mutation only — DO NOT call during audit.** | Updates `name`, `autoSync`, `path`, or `branch` (early access; updating `branch` does not plan a sync). |

**Blueprint `status` and `autoSync` semantics (Render OpenAPI spec):**

- `status: created` means the Blueprint's **first sync has not yet been
  approved**. Even when `autoSync: true`, **`autoSync` does NOT apply while
  `status` is `created`**.
- **Other conditions, such as a locked workspace, can also prevent automatic
  syncing** even when `autoSync: true`. Inspect workspace lock state in the
  Render dashboard (not exposed in the Blueprint GET schema).
- **Never approve an initial Blueprint sync merely to observe behavior.** An
  initial sync is a separately authorized state transition (Section 7.2).

For **every** Render Blueprint linked to `gm-prog/AI-PHISHING-DETECTOR`, record:

| Required Blueprint field | Source |
| --- | --- |
| Workspace (`ownerId` / name) | `GET /v1/blueprints` + Dashboard |
| Blueprint name and ID (`exs-...`) | `GET /v1/blueprints/{blueprintId}` |
| Repository, source `branch`, and `path` | `GET /v1/blueprints/{blueprintId}` |
| Managed resources (`id`, `name`, `type`) | `GET /v1/blueprints/{blueprintId}` |
| `status` (`created` / `paused` / `in_sync` / `syncing` / `error`) | `GET /v1/blueprints/{blueprintId}` |
| `autoSync` (`true` / `false`) | `GET /v1/blueprints/{blueprintId}` + Dashboard |
| `lastSync` (ISO-8601 UTC, or absent) | `GET /v1/blueprints/{blueprintId}` |
| Initial-sync approval state (`unapproved` if `status: created`, else `approved` / `unknown`) | `status` + Dashboard confirmation |
| Initial-sync actor and UTC timestamp (when available) | Dashboard activity/audit log (mark `unavailable` if not exposed) |
| Latest sync ID (`exe-...`) and commit SHA (when available) | `GET /v1/blueprints/{blueprintId}/syncs` + Dashboard |
| Workspace lock state (`unlocked` / `locked` / `unknown`) | Dashboard (API does not expose this field) |

- **Failure outcome:** Unreadable Blueprint, unknown `autoSync`, unknown
  `status`, or unknown workspace lock state where a push could sync =>
  **`BLOCKED`**. If `status: created`, record `unapproved` and do **not** treat
  its `syncs` list returning empty as proof of no planned sync.

#### 4.1.5 Repository-level override check

- **Role:** Inventory operator.
- **Action (`[Git]` / read-only file inspection at exact committed SHA):**
  1. Check `frontend/vercel.mjs`, and verify whether `frontend/vercel.json`,
     `frontend/vercel.ts`, root `vercel.json`, or root `vercel.ts` exist. Look
     specifically for `ignoreCommand` (overrides Project Settings Ignored Build
     Step) and `git.deploymentEnabled` (controls per-branch auto-deployments).
  2. Inspect `render.yaml`, `render.preview.yaml`, and
     `.github/workflows/security.yml` at the exact committed SHA to confirm
     desired config and absence/presence of CI deploy jobs.
  3. Record SHA-256 of `docs/preview-deployment.md` if binding an audit to the
     runbook revision.
- **Expected observable result:** Repository overrides documented and bound to
  the exact 40-char commit SHA. (On `main` `a76a1b5`, `frontend/vercel.mjs`
  sets neither `ignoreCommand` nor `git.deploymentEnabled`; `.github/workflows/security.yml`
  runs tests/audits only with no deploy jobs. Always re-verify at the target SHA.)
- **Failure outcome:** Uncommitted changes or mismatched SHA => **`BLOCKED`**.

### 4.2 Decision 2 — Cross-provider push-impact matrix

Consolidate **every** discovered linked Vercel project, Vercel Custom
Environment, Render service, and Render Blueprint into **one** release view. Do
**not** split Vercel and Render into unrelated checklists when deciding go/no-go.

**Allowed consequence classifications (exact strings only):**

- `Production deployment`
- `Preview deployment`
- `Custom Environment deployment`
- `Render service deploy`
- `Blueprint sync`
- `No deployment`
- `BLOCKED`

**Trigger and override inputs that must support each row** (omit unrelated API
fields; capture only inputs affecting whether an event deploys):

- **Vercel rows:** Production Branch; Custom Environment branch matcher;
  Ignored Build Step; `autoExposeSystemEnvs`; repo-level `ignoreCommand` and
  `git.deploymentEnabled`; Deploy Hooks (presence/branch); `deploymentPolicy`;
  `previewDeploymentsDisabled`.
- **Render service rows:** repo match (same vs different from Blueprint);
  effective `branch` + branch source; `autoDeploy` / `autoDeployTrigger`;
  `rootDir`; `buildFilter` (plus note that Blueprint YAML changes bypass
  `buildFilter`); `previews.generation`; Deploy Hooks; `[skip render]` /
  `[render skip]` skip-phrase behavior (note: `[skip render]` in a PR title
  copied to the merge commit skips the deploy).
- **Render Blueprint rows:** `repo`; source `branch`; `path`; `status`;
  `autoSync`; workspace lock state; managed resource list.

**Unified cross-provider push-impact matrix (complete one row per resource):**

| Provider & resource type | Account / team / workspace ID | Resource name & ID | Key trigger / override summary (live read-back + SHA) | Merge or push to `main` | Push to `staging` | Push to `sentinel-staging-production-placeholder` | Relevant PR events | Manual deploy / deploy hooks | Blueprint Auto Sync events | Evidence ref & UTC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vercel project (example: prod) | `<id>` | `<name / id>` | `prodBranch=<val>; ignoreStep=<val>; sysEnv=<bool>; repoOverrides=<val>; hooks=<yes/no>; policy=<val>` | `<class>` | `<class>` | `<class>` | `<class>` | `<class>` | `N/A` | `<ref / UTC>` |
| Vercel project (example: staging) | `<id>` | `<name / id>` | `prodBranch=<val>; ignoreStep=<val>; sysEnv=<bool>; repoOverrides=<val>; hooks=<yes/no>; policy=<val>` | `<class>` | `<class>` | `<class>` | `<class>` | `<class>` | `N/A` | `<ref / UTC>` |
| Vercel Custom Environment | `<id>` | `<project / env slug>` | `branchMatcher=<val>; ignoreStep=<val>; policy=<val>` | `<class>` | `<class>` | `<class>` | `<class>` | `<class>` | `N/A` | `<ref / UTC>` |
| Render service (all types) | `<ownerId>` | `<name / id / type>` | `repo=<match>; branch=<val> (<source>); trigger=<val>; rootDir=<val>; buildFilter=<val>; previews=<val>; skipPhrase=<note>` | `<class>` | `<class>` | `<class>` | `<class>` | `<class>` | `<class>` | `<ref / UTC>` |
| Render Blueprint | `<ownerId>` | `<name / exs-...>` | `repo=<val>; branch=<val>; path=<val>; status=<val>; autoSync=<bool>; lock=<val>` | `<class>` | `<class>` | `<class>` | `<class>` | `N/A (manual sync)` | `<class>` | `<ref / UTC>` |

**Go/no-go rule for Decision 2:**

- **`PASS`** only if every discovered resource has a completed row with fresh
  UTC read-back and zero `BLOCKED` cells, and every zero-resource provider scope
  cites verified Section 2.4 proof.
- **`BLOCKED`** if any resource is unknown, inaccessible, unlisted, partially
  verified, conflicting between UI and API, or produces an unexplained
  consequence. A single `BLOCKED` cell prevents Decision 2 from passing.
- Do **not** assume `main` is or is not the production trigger, and do **not**
  assume `staging` cannot trigger Render or a second Vercel project. Read the
  matrix cell populated from live evidence.

### 4.3 Decision 3 — Explicit authorization for any merge-triggered deployment

- **Role:** Deployment authorization approver.
- **Preconditions:** Decisions 1 and 2 are **`PASS`** with fresh evidence bound
  to the exact committed head SHA.
- **Action:** Inspect the **`Merge or push to main`** column of the Decision 2
  matrix:
  - If **every** row is `No deployment` (or verified zero-resource `N/A`),
    record `NOT APPLICABLE — verified no merge-triggered deployment`.
  - If **any** row is `Production deployment`, `Preview deployment`,
    `Custom Environment deployment`, `Render service deploy`, or `Blueprint sync`,
    complete **Template B** (Section 2.5) with **one record per affected
    resource** before merge: approver identity & role, exact PR #17 & committed
    head SHA, provider/account/team/workspace/resource ID, consequence &
    environment, explicit acknowledgment, one-time scope & expiry, ISO-8601 UTC
    timestamp, and durable approval evidence reference.
  - If any consequence is unexpected or exceeds approved scope, stop with
    **`BLOCKED`** until resolved through an explicitly authorized change.
- **Expected observable result:** Either verified `No deployment` on all rows, or
  complete signed Template B record(s) covering every affected resource.
- **Failure outcome:** Missing approver, missing Template B field, expired
  approval, mismatched SHA, or stale Decision 1/2 evidence => **`BLOCKED`**.

### 4.4 Decision 4 — Merge permission (distinct from deployment authorization)

- **Role:** Merge authority.
- **Preconditions:**
  1. Decisions 1, 2, and 3 are **`PASS`** (or Decision 3 verified `N/A`).
  2. Re-read trigger-critical settings immediately before merge (Section 2.3).
  3. Confirm PR #17 targets the **exact committed head SHA** named in
     Decisions 1–3 (no new commits pushed after review/approval; no reliance on
     uncommitted local files).
  4. Required CI checks and independent PR review on that immutable commit SHA
     have completed.
- **Rule:** **GitHub permission to merge does NOT satisfy Decision 3.** If a
  Deployment authorization approver record is missing, the Merge authority must
  not merge PR #17 even when GitHub's Merge button is enabled.
- **Failure outcome:** Any failed precondition or stale read-back => **`BLOCKED`**.

### 4.5 Decision 5 — Post-merge manual execution authorization

Merging PR #17 grants **zero** authorization to execute Sections 6–11. Each of
the following remains separately gated:

- Creating/linking the Vercel staging project (Section 6) — Inventory operator
  read-back + Deployment authorization approver for any deployment triggered by
  Git linking.
- Approving the Render Blueprint initial sync (Section 7.2) — Blueprint
  initial-sync approver (Template D).
- Editing the production Vercel project's Ignored Build Step (Section 8.2) —
  Production configuration change approver (Template C).
- Pushing or force-pushing `staging` (Sections 8.3, 10.6) — fresh matrix audit
  + Deployment authorization approver if any non-target resource is affected.
- Manual Render deploys or Blueprint syncs — Deployment authorization approver
  / Blueprint initial-sync approver.

---

## 5. Prerequisites and production-resource topology (post-merge)

Execute Sections 5–11 **only after** PR #17 is merged into `main`.

### 5.1 Execution prerequisites

- [ ] PR #17 is merged to `main`; confirm `render.preview.yaml` and
  `frontend/vercel.mjs` exist on `main` at the reviewed commit SHA (`[Git]`).
  **`BLOCKED`** if `render.preview.yaml` is not on `main`.
- [ ] All required roles (Section 1.1) are assigned and recorded.
- [ ] Approved durable evidence storage location, naming rule, and retention
  policy are confirmed (Section 2.1).
- [ ] Secret-generation tool available locally (`openssl` on POSIX/macOS/Linux,
  or .NET `RandomNumberGenerator` in PowerShell — Section 7.2). Never paste
  generated secrets into Git, PRs, tickets, chat, or shell history.
- [ ] Independent topology decision recorded for Vercel and Render (Section 5.2).

### 5.2 Independent production-resource topology (Path A vs Path B)

Assess Vercel and Render **independently** using the verified Decision 1/2
inventory (Section 4). **Unknown is never absent:** any inaccessible account,
incomplete pagination, or missing permission stays **`BLOCKED`**, not Path B.

| Vercel | Render | Required runbook behavior |
| --- | --- | --- |
| Production project exists (**Path A**) | Production service/Blueprint exists (**Path A**) | Execute Section 8.2 prod Vercel guard AND inspect all Render resources in Section 8.3. |
| Verified zero production projects (**Path B**) | Production service/Blueprint exists (**Path A**) | Record Vercel zero-resource proof (Section 2.4); Section 8.2 is `N/A`; inspect all Render resources in Section 8.3. |
| Production project exists (**Path A**) | Verified zero production resources (**Path B**) | Execute Section 8.2 prod Vercel guard; record Render zero-resource proof (Section 2.4); production Render checks are `N/A`. |
| Verified zero production projects (**Path B**) | Verified zero production resources (**Path B**) | Record both zero-resource proofs; Section 8.2 is `N/A`; proceed independently with staging setup (Sections 6–7). |

Note: Path B removes **only** production-resource checks for that provider. All
staging isolation, protection, verification, and freshness rules in Sections
6–10 still apply in full.

---

## 6. Create and protect the Vercel staging project (API-first, protection before Git)

### 6.1 Vercel first-deployment behavior (verified facts)

Per current official Vercel documentation (`environments`, `generated-urls`,
`git`):

- The **first deployment of a new project is always a Production deployment**
  — even when imported from a non-production branch or created with
  `vercel deploy --target=preview` — and builds with **Production** environment
  variables (Preview-scoped variables are unavailable to it).
- A failed, errored, or canceled first deployment **still consumes**
  first-deployment status. **Deleting all deployments resets** that status so
  the next deployment is Production again.
- Production domains serve nothing until a Production deployment succeeds.
- Generated URLs are public **unless** Deployment Protection is enabled.
  **Standard Protection** does **not** protect production domains; **All
  Deployments** with **Vercel Authentication** protects both Preview and
  Production URLs (documented as available on **all plans** at no extra cost;
  still verify live in the dashboard before relying on it).

### 6.2 Mandatory deployment-free creation sequence (replaces dashboard-import-first)

Do **not** start with dashboard Git import, because Vercel's import flow does
not document a pre-deploy Deployment Protection selector. Follow this exact
sequence:

1. **`[API]` Create the project without `gitRepository`.**
   - Preconditions: authorized team ID/slug; project name confirmed available
     (suggested: `sentinel-staging`); API token kept in memory/env only (never
     logged or committed); `gitRepository` **omitted**.
   - Action: call `POST /v11/projects` (optionally with `?teamId=<id>` or
     `?slug=<slug>`), supplying `name`, `rootDirectory: "frontend"`, and
     `ssoProtection: { "deploymentType": "all" }`.
     *(Alternative: create an unlinked project with `name` only via
     `POST /v11/projects` or `[CLI]` `vercel project create`, then immediately
     call `PATCH /v9/projects/{idOrName}` with
     `{ "ssoProtection": { "deploymentType": "all" } }` before linking Git. Do
     **not** assume `vercel project protection enable --sso` sets All
     Deployments scope — the CLI docs document no scope flag.)*
   - Note: `POST /v11/projects` and `PATCH /v9/projects/{idOrName}` schemas do
     not document a top-level `productionBranch` parameter; configure
     Production Branch after step 6 (step 8).
   - Expected observable result: HTTP `200` returning new project `id` and
     `name` with no Git link.
   - Evidence: redacted request summary (no token), HTTP status, project `id`,
     `name`, UTC timestamp.
   - Failure outcome: API unavailable, permission denied, or error =>
     **`BLOCKED`** (do **not** fall back to dashboard import).

2. **`[API]` Read back the newly created project.**
   - Action: call `GET /v9/projects/{idOrName}` (`teamId`/`slug` if team).
   - Expected observable result: confirm `ssoProtection.deploymentType` equals
     `"all"`, `rootDirectory` equals `"frontend"`, and `link` is absent/`null`.
   - Evidence: redacted field read-back + UTC timestamp.
   - Failure outcome: read-back unavailable or `ssoProtection.deploymentType`
     is not `"all"` => **`BLOCKED`**.

3. **`[Dashboard]` + `[API]` Confirm effective All Deployments + Vercel Authentication.**
   - Action: open Project Settings → **Deployment Protection** and verify
     saved scope = **All Deployments** and method = **Vercel Authentication**.
   - Note: do not upgrade plans or accept new charges. If the dashboard does
     not offer All Deployments + Vercel Authentication without an upgrade, stop
     with **`BLOCKED`**. Never substitute Standard Protection.
   - Evidence: non-secret dashboard screenshot/export ref + UTC timestamp.
   - Failure outcome: scope/method mismatch or unavailable => **`BLOCKED`**.

4. **`[API]` / `[Dashboard]` Confirm zero deployments exist.**
   - Action: inspect the project's **Deployments** tab (or list deployments API
     for this `projectId`).
   - Expected observable result: `0` deployments created.
   - Failure outcome: unexpected deployment exists => **`FAIL`**; inspect
     exposure and invoke Section 10 containment immediately.

5. **`[Dashboard]` + `[API]` Inspect all access and bypass mechanisms against approved policy.**
   - **Policy rule:** this runbook does **not** require every mechanism below
     to be empty. It requires an **explicit, documented, approved access
     policy** and **zero unexplained or unauthorized bypasses**. **Never**
     record secret bypass values — record presence, scope, intended use, and
     authorization only.
   - Inspect and record each mechanism:

   | Access / bypass mechanism | Where to inspect | Required non-secret record |
   | --- | --- | --- |
   | Team & project members / access groups | Team & Project Settings → Members / Access Groups | Approved roles (note: Viewer+ can access Vercel Auth deployments). |
   | Granted access & pending access requests | Settings → Deployment Protection → **Access** and **Requests** | Existing granted accounts (Hobby allows 1 external user), pending requests, approval ref. |
   | Shareable Links | Settings → Deployment Protection / deployment share modal | Presence, target branches, revocation owner, approval ref. |
   | Protection Bypass for Automation | Settings → Deployment Protection; API `protectionBypass` | **Presence/enabled boolean only**, scope, intended test harness, rotation owner, approval ref (**never** the secret value). Note: bypass secret also skips Firewall system mitigations & Bot protection; rotation requires redeploy. |
   | Trusted Sources | Settings → Deployment Protection; API `trustedSources` | Same-team Vercel projects / external OIDC IdPs, environment rules, approval ref. |
   | Trusted IPs (Enterprise only) | Settings → Deployment Protection; API `trustedIps` | Enabled state, scope, CIDR count/purpose, approval ref. |
   | Deployment Protection Exceptions | Settings → Deployment Protection | Any exempted preview domains (exemptions make domains **public**!), approval ref. |
   | OPTIONS Allowlist | Settings → Deployment Protection | Any path prefixes unprotected for `OPTIONS` CORS preflight, approval ref. |

   - **Security note on re-enabling:** disabling Vercel Authentication makes
     existing deployments unprotected; re-enabling it keeps access for users
     who already hold a valid single-URL auth cookie. Never disable it to
     simplify testing.
   - Failure outcome: unexplained/unauthorized bypass, public exception, or no
     approved access policy => **`BLOCKED`**.

6. **`[Dashboard]` / `[API]` Connect Git repository `gm-prog/AI-PHISHING-DETECTOR` (only after steps 1–5 PASS).**
   - Preconditions: steps 1–5 are fresh **`PASS`** records (re-verify per
     Section 2.3 if any setting changed in the interim).
   - **Important:** do **not** assume connecting Git either does or does not
     immediately trigger a deployment. Verify live behavior immediately after
     linking; protection read-back **must** precede Git integration regardless.
   - Leave **all** environment variables unset (zero Production variables, zero
     Preview variables yet, **zero `VITE_API_BASE_URL`** in any scope).
   - Evidence: linked repo confirmation, UTC timestamp, immediate observation
     of whether linking queued/started a deployment.

7. **`[Dashboard]` Verify build settings and deployment #1 outcome.**
   - Confirm Root Directory = `frontend/`. (`frontend/vercel.mjs` sets build
     command `npm run build`, output directory `dist`, framework `vite`; fix
     dashboard settings rather than editing `vercel.mjs` if they differ.)
   - **If a first (Production-classified) deployment runs:** with no
     `SENTINEL_API_ORIGIN` / `SENTINEL_PROXY_SHARED_SECRET` set, it either
     fails in `frontend/vercel.mjs` validation or is canceled if a preview-only
     Ignored Build Step is already active. **Keep that failed/canceled record
     in place — never delete all deployments** (deleting all resets
     first-deployment status).
   - If no deployment was triggered by linking Git, record that explicitly; the
     very next deployment triggered on this project will still be Production
     (consume it fail-closed with zero Production env vars before adding
     Preview variables in Section 8.1, or verify the first deployment outcome
     immediately).
   - **Never treat a failed, errored, or canceled deployment as proof that its
     URL is inaccessible** — confirm protection and unauthenticated behavior
     per Section 9.1.
   - **`FAIL` / Stop:** if deployment #1 succeeded as **Ready**, Production
     variables were unexpectedly present — invoke Section 10 containment and
     investigate before proceeding.

8. **`[Dashboard]` Configure Preview-only behavior (after deployment #1 is consumed and retained).**
   - **Ignored Build Step:** Settings → Build and Deployment → Ignored Build
     Step → select **“Only build pre-production”** (builds only when
     `VERCEL_ENV` is `preview`). Never copy this preset to an existing
     production Vercel project.
   - **Production Branch:** Settings → Environments → Production → Branch
     Tracking → set to **`sentinel-staging-production-placeholder`** and Save.
     **Never create that branch.** If the dashboard refuses to save a
     non-existent branch name, stop with **`BLOCKED`**.
   - Re-read **both** settings plus `All Deployments` + `Vercel Authentication`
     and confirm deployment #1's record is still retained.
   - **Do not record `STAGING_FRONTEND_ORIGIN` yet** — obtain it only from the
     first Ready Preview (Section 8.5).

### 6.3 Hard `BLOCKED` condition for Section 6

If API access or `GET /v9/projects/{idOrName}` read-back is unavailable, or if
`All Deployments` + `Vercel Authentication` protection cannot be verified
**before** connecting Git, **terminate Section 6 with `BLOCKED`**. Do **not**
silently fall back to dashboard import and claim deployment #1 is protected.

---

## 7. Create the Render staging Blueprint and backend (post-merge, manual)

### 7.1 Blueprint Auto Sync, service `autoDeployTrigger`, and branch inheritance

Keep these three Render mechanisms completely separate:

| Control | Location | Governs | Required staging value |
| --- | --- | --- | --- |
| **Blueprint Auto Sync** (`autoSync`) | Blueprint Settings / API (`PATCH /v1/blueprints/{id}`) | Automatically applying Blueprint YAML changes on pushes to the Blueprint's source branch. Inactive while `status: created` or workspace is locked. | **`false` (No)** — manual sync only |
| **Service `autoDeployTrigger`** | `render.preview.yaml` + live Service Settings | Automatically deploying service code on commits to the service's deployment branch. Never infer `'off'` from an omitted field. | **`'off'`** — manual deploy only |
| **Blueprint source branch vs service `branch`** | Source: Blueprint Settings; service: `branch:` field / Service Settings | Source: branch Render reads `render.preview.yaml` from. Service: branch whose code the service builds and deploys. | Both **`main`** (change both deliberately and re-verify if moved) |

**Exact Render branch-inheritance rule (`blueprint-spec`):**

- **Same repository as the Blueprint:** omitting service `branch` inherits the
  **Blueprint source branch**.
- **Different repository from the Blueprint:** omitting service `branch`
  follows **that repository's default branch**.

**Additional verified Render behaviors:**

- **Build filters:** omitting `buildFilter` in a Blueprint clears existing
  filters on sync. Blueprint YAML changes and Blueprint syncs **always ignore**
  `buildFilter`.
- **Previews:** `render.preview.yaml` sets top-level `previews.generation: 'off'`
  and omits the service-level `previews` block. Verify live.
- **Deploys and `preDeployCommand`:** `preDeployCommand` runs on a separate
  instance, requires a paid plan, and has no disk access. Default timeouts:
  build 120 min, pre-deploy 30 min, start 15 min. Specific-commit deploys
  disable auto-deploys in Dashboard/hook only (**not** CLI/API).
- **Skip phrases:** `[skip render]` / `[render skip]` skip deploys (note:
  `[skip render]` in a PR title copied to the merge commit can skip the merge
  deploy).
- **Creation UI/CLI caveat:** Render's documented dashboard Blueprint creation
  flow ends at **Deploy Blueprint** with no documented pre-deploy Auto Sync
  toggle. The Render CLI `--auto-sync` flag defaults to `true`. `sync: false`
  in YAML is accepted only at Blueprint creation (for env vars).

### 7.2 Initial-sync authorization and provisioning steps

Treat Blueprint lifecycle states separately: (1) Blueprint exists -> (2)
`status: created` (initial sync unapproved; `autoSync` inactive) -> (3)
`autoSync` configuration saved/read back -> (4) separately authorized initial
sync approval -> (5) subsequent syncs (manual only when `autoSync: false`).
**Never approve an initial sync merely to test behavior.**

1. **Generate the staging proxy secret locally (do not print to logs/history).**
   - `[POSIX sh]`:
     ```sh
     openssl rand -hex 32
     ```
   - `[PowerShell]` (if `openssl` is unavailable):
     ```powershell
     $bytes = New-Object byte[] 32
     [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
     ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
     ```
   - Store immediately in the password manager as a staging-only credential
     (64 hex chars; meets `>= 32` printable-ASCII, no-space contract in
     `backend/app/config.py` and `frontend/scripts/api-upstream-origin.mjs`).
     Clear clipboard/terminal after entering.

2. **`[Dashboard]` Create the separate staging Blueprint pointing at `render.preview.yaml`.**
   - Preconditions: PR #17 merged to `main`; Blueprint initial-sync approver
     assigned.
   - Select **New → Blueprint**, repository `gm-prog/AI-PHISHING-DETECTOR`,
     **Blueprint source branch** `main`, **Blueprint path** `render.preview.yaml`
     (never `render.yaml`).
   - On the review screen, verify **before** clicking deploy/approve:
     - Only **new** staging resources (`ai-phishing-detector-backend-staging`,
       `ai-phishing-detector-db-staging`) are listed — zero existing production
       resources adopted or modified.
     - Plans are paid (`0.5c-512mb` / `0.1c-256mb`; **`BLOCKED`** if `free`
       Postgres appears) and price matches budget confirmation (Section 3.3).
     - `DATABASE_URL` uses `fromDatabase` referencing the new staging DB (never
       a literal connection string).
     - Service branch displays `main`.
   - Supply only the three `sync: false` staging values:
     - `SENTINEL_PROXY_SHARED_SECRET`: the staging-only value from step 1.
     - `ALLOWED_ORIGINS`: temporary `https://staging-bootstrap.invalid`
       (verified accepted by `parse_allowed_origins(..., production=False)` in
       `backend/app/config.py`; rejected by frontend `api-upstream-origin.mjs`,
       so never enter `.invalid` in Vercel).
     - `SENTINEL_FRONTEND_ORIGIN`: identical `https://staging-bootstrap.invalid`
       (verified accepted by `normalize_frontend_origin` in
       `backend/app/config.py`).
     - Leave all Blueprint-defined values unchanged (`ENVIRONMENT=staging`,
       `RATE_LIMIT_STORAGE_URI=memory://`, `SENTINEL_REQUIRE_PROXY_AUTH=true`,
       `SENTINEL_TRUST_PROXY_CLIENT_IP=false`, `AUTH_COOKIE_SECURE=true`,
       `AUTH_COOKIE_SAMESITE=lax`).

3. **`[Role gate]` Obtain Template D initial-sync authorization (Section 2.5).**
   - Before approving the initial sync (or clicking **Deploy Blueprint** if that
     action approves initial sync), complete **Template D** signed by the
     **Blueprint initial-sync approver** with exact Blueprint ID (if already
     created in `created` state), reviewed commit SHA, workspace lock state,
     new resource list, and cost confirmation.
   - **Failure outcome:** missing Template D approval => **`BLOCKED`**.

4. **`[Dashboard]` / `[API]` Set and verify `Auto Sync = No` (`autoSync: false`).**
   - Immediately after the Blueprint exists — and **before any subsequent push**
     to its linked source branch — open Blueprint **Settings**, set **Auto Sync
     = No** (or, only if authorized, `PATCH /v1/blueprints/{blueprintId}` with
     `{ "autoSync": false }`).
   - Read back with `GET /v1/blueprints/{blueprintId}` **and** Dashboard
     Settings; also check Dashboard workspace lock state.
   - **Failure outcome:** cannot find, set, or read back `autoSync: false` =>
     **`BLOCKED`** (do not push to the Blueprint's linked branch).

5. **`[API]` / `[Dashboard]` Confirm initial sync and manual deploy completion.**
   - Read back `GET /v1/blueprints/{blueprintId}` (record `status`, `autoSync`,
     `lastSync`, `resources`) and `GET /v1/blueprints/{blueprintId}/syncs`
     (record `sync.id`, `sync.commit.id`, `sync.state`, timestamps). Remember
     `/syncs` omits unapproved `created` syncs.
   - With `autoDeployTrigger: 'off'`, trigger a **manual deploy** in the
     dashboard if the initial sync did not start one. Confirm in deploy logs:
     - `preDeployCommand` ran `alembic upgrade head` against the **staging**
       database before app start.
     - Service booted cleanly without config/DB/secret/origin errors (never
       change `ENVIRONMENT` to `development` to bypass fail-closed checks).
   - Record the verified public HTTPS origin (scheme + host only) from the
     dashboard as `STAGING_API_ORIGIN` (verify verbatim — do not assume).

---

## 8. Staging-branch push controls, production guard change control, and first Preview

### 8.1 Stage A — Wire Vercel staging Preview environment variables

- **Preconditions:** Section 6 complete (staging project unlinked -> protected
  -> read back -> Git linked -> deploy #1 consumed & retained -> Preview-only
  settings read back); Section 7.2 healthy with `STAGING_API_ORIGIN` recorded.
- **Action (`[Dashboard]`):** in the **staging** Vercel project → **Settings →
  Environment Variables**, add **Preview scope only** (mark Sensitive where
  offered):
  - `SENTINEL_API_ORIGIN` = exact `STAGING_API_ORIGIN` (bare `https://` origin,
    no trailing slash/path/query/fragment/credentials).
  - `SENTINEL_PROXY_SHARED_SECRET` = exact staging secret from Section 7.2.
- Confirm **zero** variables in Production scope and **zero** `VITE_*` API
  origin variables in any scope. Read back variable names and scopes only (no
  values).
- **Failure outcome:** wrong scope, missing Sensitive option without approval,
  or `.invalid` entered in `SENTINEL_API_ORIGIN` => **`BLOCKED`**.

### 8.2 Stage B — Production Vercel Ignored Build Step change control (Path A only)

Under **Vercel Path B** (verified zero production projects per Section 2.4),
mark this entire subsection **`NOT APPLICABLE`** and skip to Section 8.3.

Under **Vercel Path A**, this is the **only** production-project setting this
runbook may modify. Execute every step in order before creating `staging`:

1. **Authorization:** obtain signed **Template C** (Section 2.5) from the
   **Production configuration change approver**. Missing approval =>
   **`BLOCKED`**.
2. **Preserve exact prior state:** read back and record the exact current
   **Ignored Build Step** preset/command (`commandForIgnoringBuildStep`) and
   `autoExposeSystemEnvs` (`Settings → Environment Variables → Enable access to
   System Environment Variables`) via Dashboard + `GET /v9/projects/{idOrName}`.
3. **Check repository-level override:** inspect `frontend/vercel.mjs` and check
   for `vercel.json`/`vercel.ts` at the exact target commit SHA. If an
   `ignoreCommand` exists in-repo, it **overrides** the dashboard setting —
   stop with **`BLOCKED`** until reconciled by reviewed PR.
4. **Verify system-env exposure:** `autoExposeSystemEnvs` must already read
   back `true`. **If `false`, stop with `BLOCKED`** — do **not** flip that
   checkbox under this runbook.
5. **Select action from current Ignored Build Step value:**

   | Current observed value | Required action |
   | --- | --- |
   | **Automatic** | Set the 204-char fail-closed command in step 6. |
   | **Only build production** | Change nothing (already cancels all Preview builds, including both names). Read back. |
   | **Only build pre-production** (legacy: “Only build preview”) | **`BLOCKED`** — do not edit it (cancels `main` production builds; requires separate production policy resolution). |
   | **Don't build anything** | Change nothing (already cancels all deployments). Read back. |
   | Already cancels both names **and** exits `0` when ref is empty | Change nothing. Read back. |
   | Cancels both names but builds when ref is empty | Add empty-ref `exit 0` guard (or use step 6 command if other refs behave identically). |
   | Any other custom command | Compose a command that cancels both names and empty ref while preserving every other ref; if uncertain, **`BLOCKED`**. |

6. **Test the exact command in POSIX `sh` before saving (length = 204 chars; API max = 256 chars):**
   Command string:
   ```sh
   if [ -z "${VERCEL_GIT_COMMIT_REF:-}" ]; then exit 0; elif [ "$VERCEL_GIT_COMMIT_REF" = "staging" ] || [ "$VERCEL_GIT_COMMIT_REF" = "sentinel-staging-production-placeholder" ]; then exit 0; else exit 1; fi
   ```
   - **`[POSIX sh]`** test (must print `len=204` and exit codes `0, 0, 0, 0, 1, 1`):
     ```sh
     CMD='if [ -z "${VERCEL_GIT_COMMIT_REF:-}" ]; then exit 0; elif [ "$VERCEL_GIT_COMMIT_REF" = "staging" ] || [ "$VERCEL_GIT_COMMIT_REF" = "sentinel-staging-production-placeholder" ]; then exit 0; else exit 1; fi'
     echo "len=${#CMD}"
     env -u VERCEL_GIT_COMMIT_REF sh -c "$CMD"; echo "UNSET -> exit $?"
     VERCEL_GIT_COMMIT_REF="" sh -c "$CMD"; echo "EMPTY -> exit $?"
     VERCEL_GIT_COMMIT_REF="staging" sh -c "$CMD"; echo "staging -> exit $?"
     VERCEL_GIT_COMMIT_REF="sentinel-staging-production-placeholder" sh -c "$CMD"; echo "placeholder -> exit $?"
     VERCEL_GIT_COMMIT_REF="main" sh -c "$CMD"; echo "main -> exit $?"
     VERCEL_GIT_COMMIT_REF="feature/test" sh -c "$CMD"; echo "feature/test -> exit $?"
     ```
   - **`[PowerShell]`:** do **not** run the POSIX snippet above directly in
     PowerShell. Invoke Git Bash / WSL `sh` explicitly, or verify length via
     `$cmd.Length` (must be `<= 256`) and pass `$cmd` to `sh -c`.
   - Record all six exit codes and character length in Template C.

7. **Availability consequence (mandatory awareness):** because this command
   fails closed (`exit 0` cancels the build) whenever `VERCEL_GIT_COMMIT_REF`
   is unset or empty, **if `autoExposeSystemEnvs` is ever disabled later,
   legitimate production (`main`) builds will also be canceled.** Never weaken
   the guard just to make a deployment pass; investigate missing system-env
   exposure instead.
8. **Save and read back exact effective value:** save in Dashboard (or, if
   authorized via API, `PATCH /v9/projects/{idOrName}` with
   `commandForIgnoringBuildStep` `<= 256` chars), then reopen Dashboard **and**
   call `GET /v9/projects/{idOrName}` to verify the saved string matches
   character-for-character.
9. **Restoration procedure (if reverting the guard is authorized):** obtain
   Production configuration change approver sign-off, restore the **exact
   previous value** recorded in Template C step 2 (re-selecting the prior
   preset or setting `commandForIgnoringBuildStep` back to the saved string or
   `null` for Automatic as recorded), read back via Dashboard + `GET`, and
   re-evaluate the Section 4.2 push-impact matrix (restoring an unguarded
   setting invalidates staging-push safety).

### 8.3 Stage C — Freshness re-read and cross-provider `staging`-push gate

**Immediately before** creating or updating `staging` (freshness rule,
Section 2.3):

1. Re-run **Sections 4.1.2–4.1.5** and refresh the **single consolidated
   cross-provider push-impact matrix** (Section 4.2) for the exact target
   commit SHA.
2. Verify **every** row in the **`Push to staging`** column:
   - **Designated staging Vercel project:** `Preview deployment` (expected).
   - **Production Vercel project (Path A):** verified guard yielding canceled
     before build or SHA deduplication (no build). **`staging` must never be
     configured as the Production Branch of any Vercel project in the audited
     scope.**
   - **Every other linked Vercel project or Custom Environment:** must be
     `No deployment` (or verified canceled with no unintended build). **Any**
     second Vercel project with a Custom Environment tracking `staging` (or
     producing an unexpected Preview/Production deployment) is **`BLOCKED`**
     unless explicitly intended and separately authorized.
   - **Every Render service (all types):** must be `No deployment` unless
     explicitly intended and separately authorized. A service tracking
     `staging` (explicitly or via Blueprint inheritance) with auto-deploy on is
     **`BLOCKED`**.
   - **Every Render Blueprint:** a Blueprint sourced from `staging` with
     `autoSync: true` (and active, i.e., not `status: created` and not locked)
     is **`BLOCKED`** unless explicitly intended and separately authorized. Any
     unknown `autoSync` or workspace lock state is **`BLOCKED`**.
3. Re-verify staging Vercel project invariants: Production Branch =
   `sentinel-staging-production-placeholder`; Ignored Build Step = “Only build
   pre-production”; Deployment Protection = `All Deployments` + `Vercel
   Authentication` with approved access/bypass policy; deploy #1 record intact.

**Go/no-go:** if **any** cell in the `Push to staging` column is `BLOCKED`,
unknown, or an unintended deployment/sync, **DO NOT push `staging`**.

### 8.4 Stage D — Push `staging` and create the first Ready Preview

1. **`[Git]` Push the `staging` branch once from the reviewed `main` commit.**
   Never push *to* `main` to trigger staging.
   - **`[POSIX sh]`** / **`[PowerShell]`** (single line works in both):
     ```text
     git push origin <reviewed-main-commit-sha>:refs/heads/staging
     ```
   - **Do NOT assume Render or any secondary Vercel project is unaffected** by
     branch name alone — verify every resource predicted by the fresh Stage C
     matrix.
2. **`[Dashboard]` Verify production Vercel project (Path A only; Path B `N/A`).**
   - Acceptable outcomes: (a) a new `staging` record marked **`CANCELED`** by
     the Ignored Build Step (note: canceled records **count toward deployment
     quotas and concurrent build slots**, run no app build, and are **not**
     proof that any URL is inaccessible — see Section 9.1), **or** (b) no new
     record because Vercel deduplicated an already-deployed SHA (confirm
     existing production deployment was not rebuilt).
   - **`FAIL` / Stop:** any `staging` or placeholder record that built, is
     `READY`, or serves traffic => invoke Section 10 containment immediately.
3. **`[Dashboard]` Obtain a Ready `Preview` deployment on the staging Vercel project.**
   - If the push created a Ready **Preview**, use it (do not duplicate).
   - If a **Preview** record exists but failed due to incomplete Preview/Render
     setup, fix the prerequisite and click **Redeploy** on that existing
     Preview (**note:** Vercel Redeploy rebuilds with **latest** project
     settings and environment variables unless `--prebuilt`; keep environment =
     `Preview` and do **not** uncheck “Use project's Ignore Build Step”).
   - If no new Preview appeared (SHA deduplication): **Deployments → Create
     Deployment → Branch-Based Deployment** → enter exact branch `staging` →
     **Create Deployment**. If Vercel prompts to choose a branch configuration
     because the SHA exists on multiple branches, select **`staging`**
     explicitly.
   - Do **not** use a CLI-only deployment (`vercel deploy`) when the stable Git
     branch URL is required, and do **not** create dummy commits, force-pushes,
     or temporary Production deployments to bypass deduplication.
   - **Failure outcome:** cannot produce a `READY` Preview classified as
     `Preview` for branch `staging` => **`BLOCKED`**.

### 8.5 Stage E — Record `STAGING_FRONTEND_ORIGIN` and close the bootstrap

1. **`[Dashboard]`** Copy the exact Git branch URL displayed on the **Ready
   Preview** (never from a failed/canceled deployment, and never constructed by
   hand — Vercel truncates labels to 63 chars and applies anti-phishing
   shortening). Store bare origin (scheme + host only, no trailing slash) as
   `STAGING_FRONTEND_ORIGIN`. Missing branch URL => **`BLOCKED`**.
2. **`[Dashboard]`** On the Render staging service, replace
   `https://staging-bootstrap.invalid` in **both** `ALLOWED_ORIGINS` and
   `SENTINEL_FRONTEND_ORIGIN` with exact `STAGING_FRONTEND_ORIGIN` (identical
   single entry), save, read both back, and **manually redeploy** the Render
   service. Confirm clean startup.
3. **`[Dashboard]` + `[API]`** Re-confirm all staging invariants, Path A
   production Vercel guard (unchanged `commandForIgnoringBuildStep` and
   `autoExposeSystemEnvs`, zero Ready `staging`/placeholder deployments), or
   Path B zero-resource record, and Render `autoSync: false` /
   `autoDeployTrigger: 'off'`.

---

## 9. Verification sequence (deployment state, accessibility, and functional checks)

### 9.1 Mandatory separation: build state vs domain serving vs URL existence vs protection vs access

**Never treat `CANCELED`, `ERROR`, a failed build, or the absence of a Ready
URL as proof that a generated deployment URL is inaccessible.** Keep these five
dimensions separate in every verification record:

| Dimension | What it measures | Authoritative evidence | Common false assumption to avoid |
| --- | --- | --- | --- |
| **1. Build / deployment state** | Lifecycle state (`QUEUED`, `BUILDING`, `READY`, `ERROR`, `CANCELED`). | Vercel Deployments UI / API `readyState`. | Assuming `CANCELED` or `ERROR` means no URL exists or no access is possible. |
| **2. Production-domain serving & aliases** | Whether production domains or custom aliases route to the deployment. | Domain/alias read-back + live response check. | Assuming a canceled first deploy is serving prod, or conflating preview URL with prod alias (prod domains serve nothing until a Prod deploy succeeds). |
| **3. Generated deployment URL existence** | Whether a `*.vercel.app` URL was assigned (note: Vercel API documents `url` is populated on `CANCELED`; `url: null` applies only to incomplete uploads; non-ready URLs may return HTTP `303` `DEPLOYMENT_NOT_READY_REDIRECTING`). | Deployment object `url` field + dashboard. | Assuming "no Ready URL" equals "URL does not exist". |
| **4. Effective Deployment Protection** | Saved scope, method, and approved access/bypass policy (`ssoProtection.deploymentType = "all"` + Section 6.2 step 5 table). | `GET /v9/projects/{idOrName}` + Dashboard access/bypass tabs. | Assuming Ignored Build Step cancellation protects a URL — **it does not** (it runs during `BUILDING` and still consumes **quotas and concurrent build slots**). |
| **5. Actual unauthenticated access behavior** | What an anonymous client with **no** cookies, tokens, bypass headers, or query params actually receives on the URL. | Clean HTTP status code + `Location` header + non-secret body classification (never cookies/tokens). | Assuming protection toggle alone proves no bypass/exception exposes content. |

**Required proof before claiming unauthorized users cannot access a deployment:**
(a) effective `All Deployments` + `Vercel Authentication` read-back, **AND**
(b) approved access/bypass policy review (zero unexplained/unauthorized
bypasses or public Exceptions), **AND** (c) clean unauthenticated HTTP test
result recorded below.

### 9.2 Ordered verification checks (all applicable checks must `PASS`)

Run in order; **Role:** Verification owner (except where noted). Do not record
credentials, bypass secret values, or authenticated browser cookies.

| # | Check & mode | Preconditions & action | Expected observable result | Failure outcome |
| --- | --- | --- | --- | --- |
| **1** | **Unauthenticated access test** (`[POSIX sh]` `curl -sS -o /dev/null -D -` / `[PowerShell]` `Invoke-WebRequest -MaximumRedirection 0`) | Clean client (no cookies, no token, no `x-vercel-protection-bypass`). Request `<STAGING_FRONTEND_ORIGIN>` and any `CANCELED`/non-Ready generated URL under review. | Auth challenge / redirect to Vercel login / `401` (or documented `303` non-ready redirect for non-Ready URL); **zero** app HTML/JSON served. Do not paste auth cookies or full query tokens into logs. | **`FAIL`** (invoke Section 10 if app content exposed). |
| **2** | **Backend direct — health exempt** (`[POSIX sh]` / `[PowerShell]`) | `GET <STAGING_API_ORIGIN>/api/health` and `GET <STAGING_API_ORIGIN>/api/ready`. | HTTP `200` (`{"status":"healthy",...}` and ready with DB available). | **`FAIL`** (staging backend unhealthy). |
| **3** | **Backend direct — protected route refused** (`[POSIX sh]` / `[PowerShell]`) | `GET <STAGING_API_ORIGIN>/api/auth/me` with **no** `x-sentinel-proxy-auth` header. | HTTP `403` proxy error. | **`FAIL`** (direct public backend reachable). |
| **4** | **Through the proxy** (`[POSIX sh]` / `[PowerShell]`, harness bypass secret in **header only** if configured — never URL, never logged) | `GET <STAGING_FRONTEND_ORIGIN>/api/health` and `GET <STAGING_FRONTEND_ORIGIN>/api/auth/me` (with approved session/bypass only in memory). | `/api/health` → `200`; `/api/auth/me` → `401` (not `403`, not SPA HTML). | **`FAIL`** (check secret mismatch, rewrite, or bypass header). |
| **5** | **Unknown API path & cache headers** | `GET <STAGING_FRONTEND_ORIGIN>/api/does-not-exist`. | Backend `404` JSON with `Cache-Control: private, no-store` (never `index.html`). | **`FAIL`**. |
| **6** | **Real-browser smoke test** (`[Dashboard]` / browser logged in via Vercel Auth) | Open `<STAGING_FRONTEND_ORIGIN>`: load app, health indicator connected, register/login, reload page, run authenticated flow (e.g., scan/history), logout. | Session sticks across reload; `SameSite=lax; Secure` cookies work through external rewrite. Record pass/fail only — **no cookie values**. | **`FAIL`** (stop; investigate cookie attributes). |
| **7** | **CSRF / origin enforcement** | Unsafe request (e.g., scan submit) from real UI; repeat cross-origin or missing CSRF pair. | Real UI request succeeds; cross-origin / missing CSRF rejected with HTTP `403`. | **`FAIL`** (verify `SENTINEL_FRONTEND_ORIGIN` exact match). |
| **8** | **Built bundle hygiene** | Inspect deployed JS assets fetched via authorized session. | Zero references to `onrender.com` (staging or prod), zero proxy secret, zero `VITE_API_BASE_URL` value. | **`FAIL`** (secret/origin leak). |
| **9** | **Final isolation & freshness spot-checks** (`[API]` + `[Dashboard]`) | Re-read Render staging (`ENVIRONMENT=staging`, `numInstances: 1`, `autoDeployTrigger: 'off'`, `branch: main`, Blueprint `autoSync: false`, lock state, zero `.invalid` origin, separate DB ID), Vercel staging (deploy #1 retained, zero Ready Prod, placeholder branch, “Only build pre-production”, `Preview` `Ready`, `All Deployments` + Vercel Auth, approved access/bypass policy), Path A prod Vercel guard (or Path B `N/A`), and confirm staging vs prod secret distinctness by **password-manager fingerprint/length only**. | Every invariant matches Sections 3, 6, 7, 8 with fresh UTC timestamp. | **`FAIL`** or **`BLOCKED`** (do not mark staging usable). |

*(Note: staging is **not** declared usable until Checks 1–9 are all **`PASS`**,
or verified `N/A` where explicitly allowed under Path B.)*

---

## 10. Incident containment and rollback procedures

### 10.1 Roles, stop authority, and hold-from-normal-use rule

- **Incident stop/containment authority** may halt in-progress deployments,
  suppress further triggers, and place the affected environment in
  **HOLD-FROM-NORMAL-USE** immediately upon any unexpected deployment,
  protection failure, or `FAIL` check.
- **Rollback approver/operator** executes a rollback **only after** completing
  the pre-rollback inspection gate (Section 10.4).
- **Hold rule:** once invoked, the environment stays on **HOLD-FROM-NORMAL-USE**
  (no normal traffic reliance, no further staging pushes, no PR merges into the
  affected branch) until **Verification owner** passes the relevant Section 9
  checks **and** **Hold-release authority** records written sign-off.

### 10.2 Immediate containment: cancel active deploys and suppress re-triggers

1. **Cancel in-progress Vercel deployment:**
   - `[Dashboard]` Project → **Deployments** → affected deployment → **Cancel**.
   - `[API]` `PATCH /v12/deployments/{id}/cancel` (`teamId`/`slug` if team).
   - **Documented limitations:** returns HTTP **`400`** if already `READY`,
     `ERROR`, or `CANCELED`; returns `readyState: 'CANCELED'` on success.
     Cancellation stops the build only — it does **not** prove the generated
     URL is inaccessible (verify per Section 9.1).
2. **Cancel in-progress Render deploy:**
   - `[Dashboard]` Service → **Deploys** → affected deploy → **Cancel**.
   - `[API]` `POST /v1/services/{serviceId}/deploys/{deployId}/cancel`.
   - **Documented limitations:** **not supported for cron jobs.** Confirm final
     status (`canceled`, `live`, `update_failed`, etc.).
3. **Suppress further triggering events (authorized containment only):**
   - **GitHub:** freeze merges/pushes on the affected branch immediately. Never
     force-push `main`.
   - **Render service:** disable auto-deploys via Dashboard Settings or
     `PATCH /v1/services/{serviceId}` (`autoDeploy: "no"`); audit/disable
     relevant deploy hooks under incident authority.
   - **Render Blueprint:** verify/set `autoSync: false` via Dashboard or
     `PATCH /v1/blueprints/{blueprintId}`; inspect workspace lock state.
   - **Vercel project:** note that **Instant Rollback** automatically disables
     `autoAssignCustomDomains` until re-promoted; if containment requires
     stopping builds without rolling back, record any authorized change to
     `git.deploymentEnabled` or Git integration and invalidate Section 4
     evidence immediately (Section 2.3).

### 10.3 Production versus staging recovery

| Dimension | Production incident | Staging recovery |
| --- | --- | --- |
| Scope & priority | Protect live users, data integrity, and secrets first; preserve forensic evidence; freeze `main` merges. | Do **not** touch `main` or production resources; staging data is disposable (never restore prod dumps into staging). |
| Preferred rollback action | Inspected Vercel **Instant Rollback** (if previously aliased Prod deploy eligible) and/or Render **Dashboard Rollback** (disables auto-deploys) after Section 10.4 passes. | Render staging **Dashboard Rollback** or **Deploy a specific commit**; Vercel staging **Redeploy** of an inspected existing Preview (or Section 10.6 branch move). |
| Auto-redeploy protection | Explicitly verify Vercel `autoAssignCustomDomains: false` (after Instant Rollback) and Render `autoDeploy: "no"` (mandatory after **API** rollback!). | Confirm `autoDeployTrigger: 'off'` and Blueprint `autoSync: false`. |

### 10.4 Pre-rollback target inspection gate (mandatory before activation)

**Do NOT prescribe or activate any rollback target until every item below is
inspected and recorded as safe:**

- [ ] **Target commit SHA & diff:** confirm exact commit SHA, branch, and
  security fixes present (do not re-introduce a patched vulnerability).
- [ ] **Environment variables, secrets, and origins:** compare target vs
  current env/secret fingerprints (never print values!). **Check specifically
  for obsolete/rotated secrets or `https://staging-bootstrap.invalid`.**
  **NEVER reactivate an obsolete secret or bootstrap origin merely to restore
  an earlier deployment.** If the target carries one, mark that target
  **`BLOCKED`** and choose a safe forward fix / fresh-env redeploy instead.
- [ ] **Artifact availability:** confirm target build artifact is still
  retained (Render build retention window; Vercel deployment retention and
  eligibility).
- [ ] **Database migration compatibility:** inspect current Alembic revision vs
  the target commit's migrations. **Neither Render nor Vercel rollback reverts
  database migrations.** If current schema is incompatible with older code,
  mark rollback **`BLOCKED`** and execute a forward fix (or separately approved
  DB recovery plan).
- [ ] **`preDeployCommand` / cron / external dependencies:** confirm whether
  target defines cron jobs, env-group references (deleted groups are dropped on
  Render rollback), or external API assumptions that differ from current state.
- [ ] **Authorization:** confirm **Rollback approver/operator** approval
  referencing the completed inspection above.

**Failure outcome:** any failed or unverified item => **`BLOCKED`** (do not
roll back to an unsafe or uninspected target).

### 10.5 Rollback scope matrix (no rollback restores complete application state)

| State layer | Render Dashboard Rollback | Render API Rollback (`POST /v1/services/{id}/rollback`) | Vercel Instant Rollback | Vercel Redeploy |
| --- | --- | --- | --- | --- |
| **Application code / artifact** | Reuses target build artifact (no rebuild); skips build step. | Reuses target build artifact (no rebuild). | Restores previously aliased **production** deploy only (Hobby: immediately previous; Pro/Ent: any retained eligible). | **Rebuilds** existing deploy from target commit (unless `--prebuilt`). |
| **Provider service/project config** | **Partial drift:** start cmd, health check path, instance count from target; **disks, compute plan, custom domains, static redirects/headers stay CURRENT.** | Same partial drift as Dashboard Rollback. | Target config may be stale; custom aliases **not** included unless present on target. | Uses **CURRENT** project settings. |
| **Environment variables** | Reuses target deploy's env vars (**env-group values NOT reverted**; which groups attach may change). | Same as Dashboard Rollback. | **Keeps target deploy's env vars** (project-settings edits ignored). | Uses **CURRENT** environment variables (unless `--prebuilt`). |
| **Database schema / data** | **NOT reverted** (disks & Alembic migrations persist). | **NOT reverted.** | **NOT reverted.** | **NOT reverted.** |
| **Domains / aliases** | Current custom domains retained. | Current custom domains retained. | Reverts production domains; **disables `autoAssignCustomDomains`** until undone via Promote (`vercel promote` / Dashboard Manage). | Keeps original deployment's environment unless overridden. |
| **Deployment triggers / auto-deploy** | **Disables** service auto-deploys as safeguard. | **Does NOT disable auto-deploys!** Call Update Service (`autoDeploy: "no"`) separately or pushes may reintroduce bad code. | Auto-assignment disabled until Promote (undo rollback). | Does not disable Git triggers; watch “Use project's Ignore Build Step” checkbox. |
| **Cron jobs** | Platform-managed schedules unchanged. | Platform-managed schedules unchanged. | Restores target cron definitions; **`Disable Cron Jobs` persists** across rollbacks and promotions. | Rebuilt with current/target cron config. |

*(Additional Render note: deploying a specific commit via **Manual Deploy →
Deploy a specific commit** disables auto-deploys only via Dashboard/deploy hook,
**not** via CLI or API.)*

### 10.6 Staging branch rollback (`--force-with-lease`; never `main`)

Prefer **Vercel Redeploy** of an inspected existing Preview (Section 10.5) so no
branch rewrite is needed. If the `staging` branch itself must move back:

1. **Re-run the full cross-provider impact audit (Section 8.3)** immediately
   before the force-push. Any unexpected effect => **`BLOCKED`**.
2. Confirm Section 10.4 target inspection passed for `<previous-commit-sha>`.
3. Execute the **only** permitted non-fast-forward push in this runbook (never
   retry a rejection with plain `--force`; never force-push or revert `main`):
   - **`[POSIX sh]`:**
     ```sh
     git fetch origin
     expected="$(git rev-parse --verify refs/remotes/origin/staging)"
     git push --force-with-lease=refs/heads/staging:"$expected" \
       origin <previous-commit-sha>:refs/heads/staging
     ```
   - **`[PowerShell]`** (run each command separately; no `\` continuation):
     ```powershell
     git fetch origin
     $expected = git rev-parse --verify refs/remotes/origin/staging
     if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($expected)) { throw "Failed to resolve origin/staging" }
     git push "--force-with-lease=refs/heads/staging:$expected" origin "<previous-commit-sha>:refs/heads/staging"
     ```
4. If rejected (concurrent ref change), re-fetch, compare, and re-decide — never
   use plain `--force`. If branch protection blocks force pushes, use Vercel
   Redeploy or stop with **`BLOCKED`**; do not disable branch protection.
5. Check outcomes: because `<previous-commit-sha>` was previously deployed,
   Vercel SHA deduplication may produce no new Preview (if branch URL did not
   move, use Redeploy). Re-check Path A production Vercel guard (canceled or
   deduplicated, zero Ready `staging` deploy) or Path B zero-resource record.
   Note: avoid revert commits on `staging` unless the team accepts permanent
   divergence from `main`.

### 10.7 Post-rollback verification, hold release, and before/after evidence

Record both **pre-rollback** and **post-rollback** snapshots in evidence
category 6 (Section 2.2):

| Evidence field | Pre-rollback value | Post-rollback value |
| --- | --- | --- |
| Incident ID & UTC timestamp | `<id / UTC>` | `<id / UTC>` |
| Actors & roles (stop, rollback, verify, hold-release) | `<identities / roles>` | `<identities / roles>` |
| Environment & affected resource IDs | `<ids>` | `<ids>` |
| Deployment ID, commit SHA, trigger type | `<id / SHA / trigger>` | `<id / SHA / trigger>` |
| Build state + URL existence + Protection + unauth access | `<4 separate values>` | `<4 separate values>` |
| Secret/env fingerprint comparison (NO values) | `<match / rotated / ref>` | `<match / rotated / ref>` |
| DB Alembic revision (and compatibility note) | `<rev>` | `<rev / verified compatible>` |
| Render `autoDeploy` / Blueprint `autoSync` / lock | `<values>` | `<values>` |
| Vercel `autoAssignCustomDomains` / `Disable Cron Jobs` | `<values>` | `<values>` |
| Section 9 verification checks re-run | `N/A` | `<Check 1–9 results + refs>` |
| Hold-from-normal-use status | `HOLD ACTIVE` | `<HOLD ACTIVE / RELEASED by role + UTC>` |

---

## 11. Preventive control summary, operator checklist, and teardown

### 11.1 Preventive control summary (effective only when verified live)

- **Render:** staging isolation depends on live-verified
  `autoDeployTrigger: 'off'`, Blueprint `autoSync: false` (and workspace lock
  awareness), `previews.generation: 'off'`, explicit `branch: main` pin,
  separate staging DB, and `ENVIRONMENT=staging`. Production Render resources
  (Path A) remain separate; Path B relies on verified zero-resource evidence.
- **Vercel staging project:** isolation depends on API-first creation with
  `ssoProtection.deploymentType = "all"` read back **before** Git linking,
  approved access/bypass policy, retained failed/canceled deploy #1,
  `sentinel-staging-production-placeholder` Production Branch, “Only build
  pre-production” Ignored Build Step, and Preview-only `SENTINEL_*` vars.
- **Vercel production project (Path A only):** protection against `staging`
  pushes depends on `autoExposeSystemEnvs: true`, no overriding in-repo
  `ignoreCommand`, the exact fail-closed Ignored Build Step read back before
  every push, and post-push verification (`CANCELED` or SHA deduplication;
  note `CANCELED` consumes quotas/build slots and does not prove URL
  inaccessibility).
- **GitHub Actions is not a deploy control:** `.github/workflows/security.yml`
  runs tests, audits, and secret scans only (no deploy jobs). Provider-side
  integrations must be controlled and audited directly.

### 11.2 Remaining operator setup checklist

- [ ] Confirm approved evidence storage location, naming rule, and retention
  policy (Section 2.1) and assign all Section 1.1 roles.
- [ ] Complete pre-merge Decisions 1–3 on the exact committed PR #17 head SHA
  (Sections 4.1–4.3), including Template A and Template B (if merge triggers
  any deployment/sync).
- [ ] Execute Decision 4 merge only after Decisions 1–3 are fresh **`PASS`**
  (Section 4.4); never treat GitHub merge permission as deploy approval.
- [ ] Confirm independent Vercel and Render Path A / Path B topology (Section 5).
- [ ] Create and protect Vercel staging project **API-first before Git link**,
  verify zero deployments, inspect all 8 access/bypass mechanisms against
  approved policy, then link Git and retain deploy #1 (Section 6).
- [ ] Generate staging-only proxy secret; create separate Render Blueprint from
  `render.preview.yaml`; obtain Template D approval before initial sync; verify
  `autoSync: false` + lock state + `/syncs` state; record `STAGING_API_ORIGIN`
  (Section 7).
- [ ] Wire staging Vercel Preview env vars (Section 8.1).
- [ ] Under Vercel Path A, complete Template C change control, POSIX `sh` test
  (6 exit codes, `<= 256` chars), and read-back for prod Ignored Build Step
  (Section 8.2). Under Path B, record `N/A`.
- [ ] Re-run freshness read-backs and unified `staging`-push matrix
  (Section 8.3); push `staging` and produce a Ready Preview (Section 8.4).
- [ ] Copy exact Git branch URL as `STAGING_FRONTEND_ORIGIN`; replace
  `https://staging-bootstrap.invalid` on Render; manually redeploy (Section 8.5).
- [ ] Pass Section 9 Checks 1–9 (including unauthenticated access test) and
  archive the evidence bundle.
- [ ] Set a teardown date and record **Teardown authority** (Section 11.3).

### 11.3 Teardown procedure

- **Role:** Teardown authority.
- **Preconditions:** testing complete; evidence bundle archived per approved
  retention policy (Section 2.1).
- **Action (`[Dashboard]`):** delete the staging Render Blueprint, staging
  Render web service, staging Render Postgres database, and staging Vercel
  project. Revoke/delete staging-only secrets (including any Automation Bypass
  secret) from the password manager/secret store. Confirm zero staging
  resources remain (Section 2.4). Note that costs accrue until deletion is
  verified.
- **Do not** delete production resources or modify `main` during teardown.

---

## 12. Security risks and unresolved assumptions

1. **First Vercel deployment is always Production:** mitigated by API-first
   `All Deployments` + `Vercel Authentication` before Git linking, zero
   Production env vars, and retaining the failed/canceled deploy #1 record
   (never delete all deployments).
2. **Git-linking trigger behavior:** do not assume connecting Git either does
   or does not immediately start a deployment; protection read-back must
   precede Git linking regardless (Section 6.2).
3. **Stable branch URL truncation and failed deploys:** generated labels are
   truncated at 63 chars with undocumented/anti-phishing shortening, and failed
   or canceled deploys are not guaranteed to expose a copyable stable alias.
   Always copy verbatim from a Ready Preview (Section 8.5).
4. **Canceled build quota/slot impact & non-proof of protection:** Ignored
   Build Step runs in `BUILDING` state, consumes quotas and concurrent build
   slots, and does **not** protect generated URLs (Section 9.1).
5. **Cookie propagation unverified:** `AUTH_COOKIE_SAMESITE=lax` through
   Vercel's external rewrite is untested until Section 9.2 Check 6 passes.
6. **Forwarded client IP untrusted (`false`):** rate-limit bucketing behind
   Vercel is not representative of a final production design.
7. **Private database ingress (`ipAllowList: []`):** blocks external `psql`
   debugging unless a narrow temporary operator CIDR is explicitly approved.
8. **Plan IDs, prices, and UI labels drift:** pricing ($14.20/mo estimate) was
   recorded `2026-12-14` in `render.preview.yaml` and must be re-confirmed live
   on the sync review screen; never fall back to `free` Postgres for >30 days.
9. **Single-instance staging backend:** `memory://` rate limits reset on
   restart; never scale above 1 instance without shared Redis.
10. **Manual secret entry & bypass secrets:** proxy secret mismatch causes
    `403` through proxy while direct health checks pass. Automation Bypass
    secrets also bypass Firewall system mitigations and Bot protection; rotation
    requires a redeploy.
11. **Production Ignored Build Step drift & fail-closed availability risk:** a
    repo `ignoreCommand` overrides dashboard settings, admins can reset the
    setting, and disabling `autoExposeSystemEnvs` causes the fail-closed
    command to cancel legitimate `main` builds (Section 8.2).
12. **Vercel Deployment Protection live confirmation:** current official docs
    (`2026-09-15`) and changelog (`2026-09-09`) confirm `All Deployments` +
    `Vercel Authentication` on all plans at no extra cost; verify live in the
    dashboard without upgrading plans or substituting Standard Protection.
13. **Render API visibility gap (workspace lock & unapproved syncs):**
    `GET /v1/blueprints/{id}/syncs` omits `created` syncs, and Blueprint GET
    does not expose workspace lock state — always pair API calls with dashboard
    read-back (Section 4.1.4).
14. **Missing organizational policy definitions:** evidence storage location,
    naming convention, retention period, and any optional numeric TTL must be
    designated by owners rather than assumed (Sections 2.1, 2.3).
15. **`render.preview.yaml` inline comments:** comments at PR #17 commit
    `36430a3` simplify branch inheritance and pre-sync Auto Sync UI wording;
    this runbook supersedes those comments with verified Render docs.

---

## 13. Sources and verified in-repo contracts

### 13.1 Official Vercel documentation and REST API

| Source | Key behavior relied on | Verified (UTC) |
| --- | --- | --- |
| <https://vercel.com/docs/rest-api/projects/create-a-new-project> | `POST /v11/projects`: only `name` required; `gitRepository` optional; accepts `ssoProtection: { deploymentType: "all" }`, `commandForIgnoringBuildStep` (`maxLength: 256`). | `2026-12-16` (doc/search) |
| <https://vercel.com/docs/rest-api/projects/find-a-project-by-id-or-name> | `GET /v9/projects/{idOrName}`: exposes `ssoProtection`, `protectionBypass`, `trustedSources`, `trustedIps`, `autoExposeSystemEnvs`, `autoAssignCustomDomains`, `customEnvironments`, `deploymentPolicy`, `link`. | `2026-12-16` (doc/search) |
| <https://vercel.com/docs/rest-api/projects/update-an-existing-project> | `PATCH /v9/projects/{idOrName}`: updates `ssoProtection`, `commandForIgnoringBuildStep` (`maxLength: 256`), `autoExposeSystemEnvs`, etc.; no documented `productionBranch` field. | `2026-12-16` (doc/search) |
| <https://vercel.com/docs/rest-api/projects/retrieve-a-list-of-projects> | `GET /v10/projects`: paginated project inventory across account/team. | `2026-12-16` (search) |
| <https://vercel.com/docs/rest-api/deployments/cancel-a-deployment> | `PATCH /v12/deployments/{id}/cancel`: `400` if `READY`/`ERROR`/`CANCELED`; returns `readyState: 'CANCELED'`; `url` field populated on `CANCELED`. | `2026-12-16` |
| <https://vercel.com/docs/deployment-protection> | All Deployments + Vercel Authentication available on **all plans** (last updated `2026-09-15`); Standard Protection excludes prod domains; Password Protection Pro $20/mo/project; Trusted IPs Enterprise-only. | `2026-12-16` |
| <https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan> | `2026-09-09` announcement confirming free All Deployments Vercel Authentication on every plan. | `2026-12-16` (search) |
| <https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication> | Access list (team/project Viewer+, access groups, granted access, Shareable Links, bypass header); disabling exposes existing deploys; re-enabling keeps prior single-URL cookies; Hobby 1 external user. | `2026-12-16` |
| <https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection> | Overview of all 5 bypasses (all plans): Trusted Sources (OIDC), Protection Bypass for Automation, OPTIONS Allowlist, Deployment Protection Exceptions (public preview domains), Shareable Links. | `2026-12-16` |
| <https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation> | `x-vercel-protection-bypass` header vs query param; skips Firewall system mitigations & Bot protection; rotation requires redeploy. | `2026-12-16` |
| <https://vercel.com/docs/deployments/environments> | First deployment always Production (failed/errored/canceled count; deleting all resets); prod domains serve nothing until Prod succeeds; Custom Environments (Pro/Ent). | `2026-12-16` |
| <https://vercel.com/docs/deployments/generated-urls> | Public by default without protection; stable Git branch URLs; 63-char truncation and anti-phishing shortening. | `2026-12-16` |
| <https://vercel.com/docs/git> | Git integration import flow; `Create Deployment → Branch-Based Deployment` fallback and multi-branch SHA prompt. | `2026-12-16` |
| <https://vercel.com/docs/project-configuration/project-settings> | Ignored Build Step runs in `BUILDING` (`0`=`CANCELED`, `1`=build); canceled builds count toward **quotas and concurrent build slots**; “Only build pre-production”; Redeploy Ignore Build Step checkbox. | `2026-12-16` |
| <https://vercel.com/docs/project-configuration/git-configuration> | `git.deploymentEnabled` controls branch auto-deployments; `github.autoAlias`. | `2026-12-16` |
| <https://vercel.com/docs/project-configuration/vercel-ts> | Programmatic `vercel.ts`/`vercel.mjs` `ignoreCommand` overrides Project Settings. | `2026-12-16` |
| <https://vercel.com/docs/environment-variables/system-environment-variables> | `VERCEL_ENV`, `VERCEL_TARGET_ENV`, `VERCEL_GIT_COMMIT_REF`, and `Enable access to System Environment Variables`. | `2026-12-16` |
| <https://vercel.com/docs/cli/project> | `vercel project create` creates unlinked project; `protection enable --sso` documents no scope flag. | `2026-12-16` |
| <https://vercel.com/docs/cli/redeploy> | Rebuilds existing deployment with **latest** env vars/settings unless `--prebuilt`. | `2026-12-16` |
| <https://vercel.com/docs/instant-rollback> | Previously aliased Prod deploys only (Hobby: previous only); keeps target env vars; disables `autoAssignCustomDomains` until Promote; `Disable Cron Jobs` persists; custom aliases omitted unless on target. | `2026-12-16` |

### 13.2 Official Render documentation and REST API

| Source | Key behavior relied on | Verified (UTC) |
| --- | --- | --- |
| <https://render.com/docs/blueprint-spec> | Omitted service `branch` inherits Blueprint branch (same repo) or repo default branch (different repo); `autoDeployTrigger`; `previews.generation`; omitting `buildFilter` clears filters on sync. | `2026-12-16` |
| <https://render.com/docs/infrastructure-as-code> | Auto Sync / Manual sync; dashboard creation flow ends at **Deploy Blueprint**; CLI `--auto-sync` defaults `true`; `sync: false` creation-only. | `2026-12-16` |
| <https://render.com/docs/deploys> | Specific-commit deploy disables auto-deploys in Dashboard/hook only (not CLI/API); `[skip render]`/`[render skip]`; timeouts (120m/30m/15m); `preDeployCommand` paid only, separate instance, no disk. | `2026-12-16` |
| <https://render.com/docs/monorepo-support> | Blueprint YAML changes and syncs ignore `buildFilter`. | `2026-12-16` |
| <https://render.com/docs/rollbacks> | Reuses artifact, env vars, start cmd, health check, instance count; does **not** overwrite current service config or revert disks/plan/domains/static rules/env-group values; Dashboard disables auto-deploys, API does not. | `2026-12-16` |
| <https://api-docs.render.com/reference/list-blueprints> | `GET /v1/blueprints`: returns `status` enum including `created` (does **not** exclude unapproved Blueprints). | `2026-12-16` |
| <https://api-docs.render.com/reference/retrieve-blueprint> | `GET /v1/blueprints/{blueprintId}`: `id`, `ownerId`, `name`, `status`, `autoSync`, `repo`, `branch`, `path`, `lastSync`, `resources`. | `2026-12-16` |
| <https://api-docs.render.com/reference/update-blueprint> | `PATCH /v1/blueprints/{blueprintId}`: `autoSync` inactive while `status: created` or workspace locked; `branch` early access, does not plan sync. | `2026-12-16` |
| <https://api-docs.render.com/reference/list-blueprint-syncs> | `GET /v1/blueprints/{blueprintId}/syncs`: **excludes unapproved `created` syncs**. | `2026-12-16` |
| <https://api-docs.render.com/reference/list-services> | `GET /v1/services` (`includePreviews` default `true`, `ownerId`, cursor pagination): `branch`, `autoDeploy`, `autoDeployTrigger`, `rootDir`, `buildFilter`, `suspended`, `environmentId`, `buildSourceId`. | `2026-12-16` |
| <https://api-docs.render.com/reference/cancel-deploy> | `POST /v1/services/{serviceId}/deploys/{deployId}/cancel`: unsupported for cron jobs. | `2026-12-16` |
| <https://api-docs.render.com/reference/rollback-deploy> | `POST /v1/services/{serviceId}/rollback`: **does NOT disable auto-deploys**. | `2026-12-16` |
| <https://render.com/pricing> | Plan IDs (`0.5c-512mb`, `0.1c-256mb`) and storage pricing recorded in `render.preview.yaml` (re-confirm live on sync review screen). | `2026-12-14` (carried; not re-fetched `2026-12-16`) |

### 13.3 In-repo contracts referenced

| File | Verified contract | Branch / commit inspected |
| --- | --- | --- |
| `backend/app/config.py` | Environment matrix, fail-closed staging PostgreSQL, `memory://` allowed in staging, proxy-auth & secret rules (`>= 32` printable ASCII, no spaces), `parse_allowed_origins` / `normalize_frontend_origin`, `SENTINEL_TRUST_PROXY_CLIENT_IP` default `false`. | `main` (`a76a1b5`) |
| `backend/alembic/env.py` | URL resolution order: programmatic override → normalized `DATABASE_URL` → `SQLALCHEMY_DATABASE_URL`. | `main` (`a76a1b5`) |
| `backend/app/main.py` | `GET`/`HEAD` `/api/health` and `/api/ready` exempt from proxy auth; protected routes return HTTP `403` on missing/wrong `x-sentinel-proxy-auth`. | `main` (`a76a1b5`) |
| `frontend/vercel.mjs` | Build contract (`npm run build`, `dist`, `vite`), `x-sentinel-proxy-auth` transform via `deploymentEnv`, no-store API headers, no `ignoreCommand` or `git.deploymentEnabled`. | `main` (`a76a1b5`) |
| `frontend/scripts/api-upstream-origin.mjs` | Rejects `.invalid`, loopback, private IPs, trailing slash, non-https; validates `SENTINEL_PROXY_SHARED_SECRET`. | `main` (`a76a1b5`) |
| `frontend/.env.production` | Commented example only; no active `VITE_API_BASE_URL` assignment. | `main` (`a76a1b5`) |
| `.github/workflows/security.yml` | Tests, Bandit, pip-audit, Postgres integration, frontend lint/test/build/audit, Gitleaks; no deployment jobs. | `main` (`a76a1b5`) |
| `render.yaml` | Production service `ai-phishing-detector-backend`; omits `branch:` and `autoDeployTrigger:` (never infer live settings from it). | `main` (`a76a1b5`) |
| `render.preview.yaml` | Isolated staging Blueprint (`branch: main`, `autoDeployTrigger: 'off'`, `previews.generation: 'off'`, `numInstances: 1`, `ipAllowList: []`, `sync: false` vars). | `feat/phase-2-1-preview-infrastructure` (`36430a3`) |
| `docs/deployment.md` §10.5 | Same-origin API proxy architecture and unresolved client-IP risk. | `main` (`a76a1b5`) |
