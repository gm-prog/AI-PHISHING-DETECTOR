# SENTINEL AI — Deployment & Persistence Contract

This document is the authoritative description of how SENTINEL AI is
configured, migrated, verified, and deployed across environments.

---

## 1. Environment matrix

| Environment   | Database                | `DATABASE_URL` required | Fallback |
| ------------- | ----------------------- | ----------------------- | -------- |
| `development` | SQLite (default) or PostgreSQL | No               | `backend/phishing_detector.db` (absolute, deterministic) |
| `test`        | SQLite (default) or PostgreSQL | No               | `backend/phishing_detector.db` (absolute, deterministic) |
| `staging`     | PostgreSQL only         | **Yes — fail closed**   | None |
| `production`  | PostgreSQL only         | **Yes — fail closed**   | None |

The environment is selected with `ENVIRONMENT`
(`development` | `test` | `staging` | `production`).

## 2. DATABASE_URL behavior

`backend/app/config.py` implements the configuration contract:

- **`normalize_database_url()`** — deterministic normalization:
  - legacy `postgres://…` and generic `postgresql://…` are rewritten to the
    project's single deliberate driver spelling `postgresql+psycopg2://…`
    (the installed DBAPI is psycopg2 via `psycopg2-binary`);
  - username, password (including percent-encoded characters), hostname,
    port, database name, and all query/SSL parameters (`sslmode`,
    `sslrootcert`, `connect_timeout`, …) are preserved verbatim — only the
    scheme token before `://` is ever rewritten;
  - normalized URLs may contain credentials and are **never logged**.
- **`validate_database_url(url, environment)`** — fail-closed validation:
  - in `production`/`staging` the application **refuses to start** when
    `DATABASE_URL` is missing, blank, points to SQLite, uses an unsupported
    scheme/driver (e.g. `mysql://`, `postgresql+asyncpg://`), is malformed,
    or lacks a hostname or database name;
  - in `development`/`test` an absent `DATABASE_URL` resolves to the
    deterministic local SQLite fallback;
  - validation error messages never echo the raw URL or credentials.
- Validation runs **at import time** (`app.config`), so a misconfigured
  production process dies immediately — there is no code path that silently
  substitutes SQLite in production.

## 3. Migration lifecycle (schema is migration-driven only)

Schema creation and mutation happen **exclusively** through Alembic:

```bash
cd backend
alembic upgrade head        # applies a1b2c3d4e5f6 -> b4a49925f0e5
```

- Authoritative Alembic head: **`b4a49925f0e5`**.
- `backend/alembic/env.py` resolves the migration URL from a single source
  of truth, in priority order:
  1. a programmatic override (test harnesses calling
     `Config.set_main_option("sqlalchemy.url", …)`),
  2. the `DATABASE_URL` environment variable (normalized exactly like the
     application),
  3. the application's resolved URL from `app.db` (which applies the
     environment contract above).
  Alembic therefore always migrates the same database the application
  connects to.
- Migrations are portable across SQLite and PostgreSQL: boolean server
  defaults use dialect-correct rendering, data backfills bind timestamps/
  booleans as parameters instead of SQLite-only SQL functions, and
  constraint rewrites use a table recreate only on SQLite (native `ALTER`
  on PostgreSQL).

## 4. Runtime schema verification (strictly read-only)

At startup (FastAPI lifespan) the application calls
`verify_schema_invariants()` (`backend/app/db.py`), which:

- is **dialect-aware** — implemented with SQLAlchemy inspection (no
  `sqlite3`/`PRAGMA`/`sqlite_master` internals), so the same invariants are
  enforced on SQLite and PostgreSQL;
- is **strictly read-only and enforced at the database layer**: SQLite
  targets are opened via a `mode=ro` URI and PostgreSQL sessions run with
  `default_transaction_read_only=on`; the verifier performs only inspector
  operations and `SELECT`s — never `CREATE`/`ALTER`/`DROP`/`INSERT`/
  `UPDATE`/`DELETE`, never `Base.metadata.create_all()`, never implicit
  repair, never migration execution;
- fails closed with an actionable `RuntimeError` ("run `alembic upgrade
  head`") when any invariant is violated:
  - required tables: `users`, `user_sessions`, `scan_history`,
    `threat_indicators`, `threat_feed_states`, `alembic_version`;
  - exactly one `alembic_version` row equal to `b4a49925f0e5` (empty,
    multiple, or wrong revisions fail closed);
  - required columns on `users`, `user_sessions`, `scan_history`,
    `threat_feed_states`;
  - ownership indexes `ix_scan_history_user_id`,
    `ix_scan_history_guest_session_hash`;
  - `threat_indicators.generation_id` present and `NOT NULL`;
  - `uq_source_gen_type_indicator` present and legacy
    `uq_source_type_indicator` absent;
  - all six required `threat_indicators` indexes.

Test fixtures that build throwaway schemas (e.g. `Base.metadata.create_all`
inside `backend/tests/…`) are test-only and are never executed by
application startup.

## 5. Render deployment contract (`render.yaml`)

| Contract item     | Value |
| ----------------- | ----- |
| `preDeployCommand`| `cd backend && alembic upgrade head` — migrations run **before** the new version starts (requires a paid instance type, hence `plan: starter`) |
| `startCommand`    | `cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT` — binds `0.0.0.0` and Render's dynamic `$PORT` |
| `healthCheckPath` | `/api/health` — public, requires no authenticated session state |
| `DATABASE_URL`    | `sync: false` — supplied externally by the infrastructure operator |

**PostgreSQL provisioning responsibility:** the repository defines the
application contract only. The operator provisions the production
PostgreSQL instance (e.g. a Render PostgreSQL resource) and supplies its
connection string as `DATABASE_URL` (either `postgres://…` or
`postgresql://…` — both are normalized). No database resource is declared
in the Blueprint and no credentials are committed to the repository.

Runtime startup never performs migrations; if the pre-deploy migration did
not run, startup fails closed via the read-only verifier.

## 6. Local development setup

```bash
cd backend
python -m venv venv && source venv/bin/activate   # or venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head                               # creates/updates the SQLite dev DB
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

No `DATABASE_URL` is needed locally; the deterministic SQLite fallback
(`backend/phishing_detector.db`) is used. To develop against PostgreSQL,
export `DATABASE_URL=postgresql://user:pass@localhost:5432/sentinel` before
running the commands above.

## 7. Test commands

```bash
cd backend
PYTHONPATH=. pytest -q                 # full suite (SQLite fixtures)

# Real-PostgreSQL integration (used by CI; any reachable PG works locally):
export SENTINEL_TEST_POSTGRES_URL=postgresql://user:pass@localhost:5432/sentinel_test
PYTHONPATH=. pytest -q tests/test_database.py
```

CI (`.github/workflows/security.yml`) runs:

- `backend` — full regression suite on SQLite + Bandit + pip-audit;
- `backend-postgres` — a real `postgres:16-alpine` service container:
  `alembic upgrade head` against PostgreSQL, read-only schema invariant
  verification against PostgreSQL, then the database tests and the full
  backend regression suite with the PostgreSQL integration tests enabled;
- `frontend` — type-check/build + `npm audit`;
- `secret-scan` — Gitleaks.

## 8. Live verification

`backend/tests/verify_live.py` verifies a running deployment using the
actual authentication architecture (HttpOnly session cookie + double-submit
CSRF via `X-CSRF-Token`; no JWT/Bearer anywhere):

```bash
BASE_URL=https://your-deployment python tests/verify_live.py
# optional admin RBAC check (operator-supplied, never hardcoded):
ADMIN_EMAIL=… ADMIN_PASSWORD=… BASE_URL=… python tests/verify_live.py
```

The harness bootstraps CSRF state from `/api/health`, registers throwaway
users, exercises authenticated analysis/history/IDOR/admin-lock paths, and
never prints cookies, tokens, passwords, or secrets.

## 9. Operational intelligence (Task 3.4)

### Liveness versus readiness

- `GET /api/health` is cheap **liveness**, HTTP 200 with the unchanged
  `status`, `api_active`, `version`, and `message` fields. It performs no DB
  query or external-provider request, even when a session cookie is supplied.
  CSRF bootstrap cookies and security/CORS middleware remain in place.
- `GET /api/ready` is public **database connectivity readiness**. A short-lived
  connection from the existing engine executes `SELECT 1` and closes. HTTP 200:
  `{"status":"ready","database":"available"}`; HTTP 503:
  `{"status":"not_ready","database":"unavailable"}`. Driver messages, hostnames
  and credentials are never returned. No provider checks, schema repair or migrations.
  This is not a deep schema/permissions/replica-lag check. Configure a bounded
  PostgreSQL `connect_timeout` in the externally supplied URL; existing engine
  pool/driver timeout semantics still apply.
- Render **continues to use `/api/health`**. The `starter` web service,
  pre-deploy migration and external PostgreSQL contracts are unchanged.
  Reference: https://render.com/docs/health-checks.

### Optional OpenTelemetry export

`app/telemetry.py` uses the OTel Python API/SDK and explicit ASGI/provider spans,
not automatic request/header/outbound HTTP/SQL instrumentation. No public scrape
endpoint exists. With no explicit endpoint configured, no SDK workers or exporters
are started; scans still work. Operators must supply a collector/backend separately:

```bash
# Set these externally; do not commit collector addresses or authentication values.
OTEL_EXPORTER_OTLP_ENDPOINT=https://your-collector.example
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
# Optional credentials: OTEL_EXPORTER_OTLP_HEADERS (operator secret configuration)
OTEL_TRACES_EXPORTER=otlp
OTEL_METRICS_EXPORTER=otlp
OTEL_TRACES_SAMPLER=parentbased_traceidratio
OTEL_TRACES_SAMPLER_ARG=0.1
```

Supported SDK/HTTP-exporter settings include signal-specific
`OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` / `METRICS_ENDPOINT` (full signal URLs),
`OTEL_EXPORTER_OTLP_TRACES_HEADERS` / `METRICS_HEADERS`, and TLS certificate
settings supported by the HTTP exporter. The generic endpoint appends `/v1/traces`
and `/v1/metrics`. A signal without an endpoint is not exported. `none` disables
that signal; `OTEL_SDK_DISABLED=true` disables both. Only `otlp`/`none` exporters
and `http/protobuf` are supported here; unsupported configuration fails open with
sanitized diagnostics, **not** a console exporter. Export destination/TLS validity
must be checked by the operator; a running API does not prove telemetry delivery.

Service identity is fixed to `sentinel-ai-api` (web) or `sentinel-ai-feed-job`
(job), plus validated `deployment.environment.name`. Arbitrary `OTEL_RESOURCE_ATTRIBUTES`
and resource detectors are deliberately not imported. Providers are lifecycle-owned,
not installed repeatedly into OTel's write-once global registry. Lifespan shutdown
and one-shot job completion flush/shutdown their own providers. Do not also launch
this service with automatic instrumentation/provider bootstrap.

Spans use a bounded batch queue (512 spans, batches of 128, 5-second interval).
Metric export occurs every 60 seconds; HTTP histogram boundaries follow the stable
HTTP convention (0.005 through 10 seconds). HTTP exporter network timeout is fixed
at 3 seconds, reader/export budgets at 4 seconds, rather than trusting unbounded
operator timeout settings. A full queue drops telemetry rather than blocking a scan.
Exporter failures do not change scan results. SDK/exporter diagnostic records are
replaced by `event=telemetry_export_failed`, without raw exception or response text.
No logs exporter, collector, vendor account or Render resource is provisioned.

### Privacy, correlation and spans

Allowed dimensions are finite input type, verdict, provider/source, outcome, error
category, cache result, feed freshness, HTTP method/scheme, registered route template,
and bounded HTTP status/status class. Unknown providers/sources collapse to `unknown`;
unexpected provider outcomes collapse to `error`. Unmatched/rejected-before-routing
requests use `unmatched`, never their raw path. HTTP method names outside the standard
finite set become `_OTHER`.

**Excluded:** payloads, raw submitted URLs/domains, email bodies/headers, query strings,
cookies, Authorization, passwords, API keys, session/user IDs, database URLs,
exception messages/stacks, provider responses, cache keys and generation IDs.
Only a validated W3C `traceparent` is accepted for correlation; baggage and tracestate
are ignored. Generated trace/span IDs appear in structured operational logs, not
metric dimensions (SDK trace exemplars may link a measurement to a trace).
Do not attach user data via collector enrichment. Configure infrastructure/access
logging separately to avoid raw query strings; this module does not sanitize an
operator's reverse-proxy or Uvicorn access logs.

Spans: `HTTP` renamed to `METHOD route-template`, `analysis`, `analysis.heuristic`,
`threat_intelligence.local_lookup`, `provider.lookup` (VT/URLhaus/Web Risk),
`provider.gemini`, `analysis.persistence`, and `threat_feed.refresh`.
No automatic exception recording. Stable structured events include
`analysis_completed`, `provider_call_completed`, `llm_fallback`,
`feed_refresh_completed`, `scan_persistence_failed`, `readiness_failed`,
`feed_job_started`, `feed_job_source_completed`, `feed_job_completed`,
`feed_job_failed`, and telemetry initialization/export/shutdown failures.
Completion events carry bounded outcomes and monotonic `duration_ms` where applicable.
Scan completion no longer logs user IDs.

References consulted: [OTel Python instrumentation](https://opentelemetry.io/docs/languages/python/instrumentation/),
[HTTP metrics conventions](https://opentelemetry.io/docs/specs/semconv/http/http-metrics/),
and [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
(official GitHub source mirrors used where direct outbound access is restricted).

### Metric catalog

All `*.duration` and `*.queue_wait` histograms use **seconds**, not milliseconds.
Counts are monotonic counters; `last_success` is a gauge. No dimension contains
an identifier or arbitrary exception string.

| Instrument | Unit | Dimensions | Interpretation |
|---|---|---|---|
| `http.server.request.duration` | s | `http.request.method`, `url.scheme`, `http.route`, `http.response.status_code`, `status_class`, bounded `error.type` on server errors | Full ASGI request lifetime, including rejection/security middleware |
| `sentinel.http.requests` | `{request}` | Same as HTTP duration | Completed HTTP requests |
| `sentinel.analysis.count` | `{analysis}` | `input_type`, `verdict` | Started analysis that reaches completion/error; validation/rate-limit rejection belongs to HTTP metrics |
| `sentinel.analysis.duration` | s | `input_type`, `verdict` | Analysis function, including heuristics/providers/persistence, excluding auth/rate-limit/serialization |
| `sentinel.provider.calls` | `{call}` | `provider`, `outcome` | Guarded lookup attempts, including queue exhaustion; outer cache hits do not call a provider |
| `sentinel.provider.duration` | s | `provider`, `outcome` | Guarded operation including queue wait; Gemini includes cache recheck/write |
| `sentinel.provider.execution.duration` | s | `provider` | Time holding acquired provider capacity; Gemini includes cache recheck/write, no sample if acquisition failed |
| `sentinel.provider.queue_wait` | s | `provider` | Time waiting for provider semaphore, including failed acquisition; no private semaphore state |
| `sentinel.provider.errors` | `{error}` | `provider`, `outcome` | Non-success excluding intentional skipped/disabled/not_modified |
| `sentinel.provider.exhaustion` | `{error}` | `provider`, `outcome` | `timeout` or `queue_exhausted` subset of errors |
| `sentinel.llm.fallbacks` | `{fallback}` | `reason` | `unconfigured`, `queue_exhausted`, `timeout`, `provider_error`, `invalid_output` |
| `sentinel.cache.accesses` | `{access}` | `provider`, `cache.result` | `hit`/`miss` per existing cache access, including Gemini's existing double-checks, not per HTTP request |
| `sentinel.cache.removals` | `{entry}` | `provider`, `cache.result` | Lazy `expired` removals or capacity `evicted` entries; no cache key |
| `sentinel.feed.attempts` | `{refresh}` | `source` | Refresh entry, including disabled sources |
| `sentinel.feed.outcomes` | `{refresh}` | `source`, `outcome`, `error.type`, `freshness` | Normalized existing refresh result or unexpected failure |
| `sentinel.feed.duration` | s | Same as feed outcomes | Whole refresh, including local lock/queue/fetch/DB phases |
| `sentinel.feed.records` | `{record}` | `source`, `record.type` | `processed`/`inserted` from refresh results |
| `sentinel.feed.last_success` | s | `source` | Unix epoch at observed successful completion/304 in this process; not emitted until success |

LLM fallback counters record newly generated fallbacks consumed by the awaiting
analysis service, once per attempt. Invalid JSON/schema output is `invalid_output`,
not provider success. Cached fallback replay does not increment this counter.
A synchronous worker finishing after its caller times out does not add an
`invalid_output` fallback on top of the already recorded `timeout`.

`input_type`: `url`, `email_text`, `email_header`. `verdict`: `safe`, `warning`,
`danger`, `error`. Providers: `gemini`, `virustotal`, `urlhaus`, `webrisk`,
`threat_feed`, `unknown`. Sources: `phishtank`, `openphish`, `misp`, `unknown`.
Outcomes: `success`, `error`, `failed`, `timeout`, `queue_exhausted`, `skipped`,
`disabled`, `not_modified`, `rate_limited`, `provider_unavailable`, `cancelled`.
Error categories reuse the finite feed validation/network/auth/timeout/DB codes
in `telemetry.ERRORS`; unmapped errors become `unexpected`. Freshness uses the
existing `fresh`, `stale`, `expired`, `never_synced`, `failed`, `disabled` states.
Metric data is process-local and resets on restart. Persistent authoritative feed
freshness/last-success remains in `ThreatFeedState` and the admin feed-state API;
telemetry adds no tables or polling DB callbacks.

### One-shot feed runner — scheduling is NOT deployed

From `backend/`, with the same externally supplied configuration as the web service:

```bash
python -m app.jobs.refresh_threat_feeds
```

The job performs read-only schema verification, opens/closes the existing session
factory, obtains registered providers, and calls the existing sequential refresh-all
orchestrator. Bounded fetch, validation, conditional caching, generation activation
and previous-generation preservation remain unchanged. Manual admin refresh remains
available with the same auth/CSRF/RBAC/rate limit.

Exit **0** means all source results were `success`, `not_modified`, or intentionally
`disabled` (e.g. unconfigured MISP). Exit **1** means any material source failure,
unexpected result, invalid configuration/schema or unreliable overall completion.
An unexpected source error rolls back the session and permits later sources to run;
a failed rollback aborts rather than reusing a broken session. Per-source and final
structured events contain no indicators, URLs or raw exceptions. Shutdown exports
are best effort and do not turn a successful refresh into a data-plane failure.

The refresh-all command attempts **every registered provider on every invocation**
(disabled providers report `disabled`); it has no per-source due-time policy.
Current provider defaults and age-based freshness boundaries are:

| Source | Refresh interval | Fresh through | Stale through | Expired after |
|---|---:|---:|---:|---:|
| PhishTank | 2h | 4h | 8h | 8h |
| OpenPhish | 6h | 12h | 24h | 24h |
| MISP | 24h | 48h | 96h | 96h |

Age is measured since the last successful refresh (including `not_modified`).
`compute_freshness()` reports fresh at age <= 2× interval, stale at
2× interval < age <= 4× interval, and expired above 4× interval. Feed-state reporting
uses the persisted interval when present, otherwise the provider default. Disabled
sources report `disabled`. Enabled sources without a successful sync report
`never_synced`, or `failed` when an error exists. A later error does not reset the age of an earlier success.

**There is no universally suitable source-specific cadence in this runner.** A daily
refresh lets PhishTank expire and OpenPhish become stale; it is not guidance for
keeping all sources fresh. Running refresh-all every two hours instead attempts
OpenPhish and MISP more frequently than their configured intervals. Operators must
explicitly accept that freshness-versus-provider-load tradeoff and verify provider
limits, or defer automated scheduling until source-aware due-time orchestration is
implemented and tested. That orchestration is **not** implemented here.

Existing locks/semaphores are **in-process only**, not distributed locks. Any later
operator-managed scheduling must avoid overlapping web/manual/job refreshes for a
source and separately approve cost, credentials, retention and failure alerts.
**No scheduler or Cron service is configured or provisioned in `render.yaml`.**

## 10. Frontend build & API origin contract

The frontend is a pure static Vite build. It has **no runtime configuration
file**. Under the current architecture (§10.5) the browser talks only to its
own origin and `/api/*` is proxied server-side to the backend, so **no backend
origin is compiled into the bundle at all**. The direct-origin
(`VITE_API_BASE_URL`) mode described in earlier revisions applies only to
pre-migration builds used for rollback (§11.2 rollback), never to a new
deployment.

### 10.1 How the API origin is resolved (same-origin)

Every call site uses a relative `API_PATHS` constant from
`frontend/src/context/csrfHeaders.js` — there is no `VITE_API_BASE_URL` lookup
and no loopback fallback in application code. In production the Vercel
`/api/*` external rewrite forwards to `SENTINEL_API_ORIGIN` and injects the
proxy secret as a server-side request-header transform (§10.5.2). In local
development the Vite dev server proxies `/api` to `SENTINEL_DEV_API_ORIGIN`
(default `http://127.0.0.1:8000`), read only by `vite.config.ts` and never
exposed to the browser (§10.5.8). The legacy resolution (per-call-site
`import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"`, with Vite's
`.env.production` loading order) survives only inside already-built
pre-migration artifacts; the table below lists the same call sites:

| File | Request |
| --- | --- |
| `frontend/src/context/AuthContext.tsx` | `GET /api/health` (CSRF bootstrap), `GET /api/auth/me`, `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/logout` |
| `frontend/src/hooks/usePhishingScanner.ts` | `GET /api/history`, `POST /api/analyze`, `DELETE /api/history`, `DELETE /api/history/{id}` |
| `frontend/src/components/Header.tsx` | `GET /api/health` (polled every 10 s) |

Pre-migration builds wrote each site as:

```ts
const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";
```

That pattern no longer exists in application code.

In those legacy builds, because `import.meta.env.VITE_API_BASE_URL` was
**substituted with a literal string**, a configured value made the
`|| "http://127.0.0.1:8000"` fallback dead code: whatever value was configured
is what every request used. No current code path reads the variable, and a
deployment build that still sets it fails closed (§10.2).

Legacy loading order (pre-migration builds only): Vite loaded
`frontend/.env.production` for `vite build` (mode `production`), and real
environment variables took precedence over `.env` files. Loading order for
the browser value was therefore:

1. a `VITE_API_BASE_URL` environment variable present in the build environment
   (e.g. the hosting provider's build variables) — **wins**;
2. otherwise a `VITE_API_BASE_URL` assignment in `frontend/.env.production`;
3. otherwise `undefined`, and the application falls back to
   `http://127.0.0.1:8000`.

The same-origin proxy mode (§10.5) is now the only deployment architecture in
the code: the frontend and backend are joined by the Vercel `/api/*` rewrite
plus the backend's proxy-auth and origin checks, not by a browser-visible
backend origin or the CORS allowlist (CORS remains relevant only for
direct-to-backend access and pre-migration rollback builds).

### 10.2 Placeholder protection (build-time fail-fast)

The build-time guard now enforces the same-origin invariant instead of
validating a browser-visible backend origin. `frontend/vite.config.ts` registers
`sameOriginOnly` from `frontend/scripts/validate-api-base-url.mjs`
(`sentinel:same-origin-api-guard`) for every non-dev-server build. It **fails
the build** if `VITE_API_BASE_URL` is set to any non-empty value in
`process.env` — absolute or relative — because no current code path reads it and
an absolute value would embed the backend hostname in the browser bundle.
Remove the variable from the deployment environment; configure the backend
origin server-side as `SENTINEL_API_ORIGIN` instead (§10.5.2).

Separately, importing `frontend/vercel.mjs` validates the server-side proxy
configuration and throws — failing the Vercel build — if `SENTINEL_API_ORIGIN`
or `SENTINEL_PROXY_SHARED_SECRET` is missing or invalid (§10.5.2).

The legacy `apiBaseUrlGuard`/`validateApiBaseUrl` implementation and its
IP-literal policy below are retained as the reference implementation for any
future direct-origin (rollback) deployment and remain exercised by their unit
tests, but they no longer gate the build: no Vite configuration registers
`sentinel:api-base-url-guard`.

#### IP-literal policy (retained legacy validator — no longer gates the build)

A literal address is accepted only when the IANA registries mark it globally
reachable. Classification uses Node built-ins against the
[IPv4](https://www.iana.org/assignments/iana-ipv4-special-registry) and
[IPv6](https://www.iana.org/assignments/iana-ipv6-special-registry)
special-purpose registries (IPv4 updated 2026-12-08, IPv6 updated 2025-10-09),
so validation is deterministic and offline — **no DNS lookups** are performed
and the check is unaffected by resolver state.

Loopback keeps its own `loopback` diagnosis (`localhost`, subdomains of
`.localhost`, `127.0.0.0/8`, `::1`, and `0.0.0.0`, which has historically been
grouped with loopback). Every other literal is classified as follows.

**IPv6.** Global unicast is allocated only from `2000::/3`, so a literal outside
that block is rejected as reserved regardless of its special-purpose status.
Within `2000::/3` the denied ranges are: `2001::/23` IETF protocol assignments,
`2001::/32` TEREDO, `2001:2::/48` benchmarking, `2001:10::/28` deprecated
ORCHID, `2001:db8::/32` and `3fff::/20` documentation, `2002::/16` 6to4,
`5f00::/16` SRv6 SIDs. Outside it: `::/128` unspecified, `::1/128` loopback,
`100::/64` discard-only, `100:0:0:1::/64` dummy prefix, `64:ff9b:1::/48`
local-use translation, `fc00::/7` unique-local, `fe80::/10` link-local and
`ff00::/8` multicast. `::/8` is reserved apart from the entries above.

`2001::/23` is marked *not* globally reachable with the footnote "unless allowed
by a more specific allocation". Rather than reject the parent outright, these
individually-reachable more-specifics are modelled as explicit exceptions and
allowed: `2001:1::1/128`, `2001:1::2/128`, `2001:1::3/128`, `2001:3::/32`
(AMT), `2001:4:112::/48` (AS112-v6), `2001:20::/28` (ORCHIDv2) and
`2001:30::/28` (Drone Remote ID) and `2620:4f:8000::/48` (Direct Delegation
AS112) are likewise allowed.

The NAT64 well-known prefix `64:ff9b::/96` is **not** allowed as a whole. RFC
6052 Section 3.1 (Standards Track, October 2010) says the Well-Known Prefix
"MUST NOT be used to represent non-global IPv4 addresses" and that translators
"MUST drop these packets", so the low 32 bits are extracted and judged by the
same IPv4 policy used everywhere else:

| Address | Embedded IPv4 | Result |
| --- | --- | --- |
| `64:ff9b::808:808` | `8.8.8.8` | accepted |
| `64:ff9b::a00:5` | `10.0.0.5` | rejected (`private`) |
| `64:ff9b::c000:201` | `192.0.2.1` | rejected (`documentation`) |
| `64:ff9b::7f00:1` | `127.0.0.1` | rejected (`loopback`) |
| `64:ff9b::6440:1` | `100.64.0.1` | rejected (`shared`) |

The related `64:ff9b:1::/48` local-use translation prefix (RFC 8215) remains
rejected outright as `private`.

IPv4-mapped addresses (`::ffff:0:0/96`) are judged by the embedded IPv4 address
on the same basis, so `::ffff:10.0.0.5` is rejected and `::ffff:8.8.8.8` is
accepted.

**IPv4.** Denied: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10` (CGNAT),
`127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.0.0.0/24`,
`192.0.2.0/24`, `192.88.99.0/24`, `192.168.0.0/16`, `198.18.0.0/15`,
`198.51.100.0/24`, `203.0.113.0/24`, `224.0.0.0/4` and `240.0.0.0/4`
(including limited broadcast).

`192.0.0.0/24` is denied as a parent, but it contains entries the registry marks
globally reachable, so `192.0.0.9/32` (Port Control Protocol Anycast) and
`192.0.0.10/32` (TURN Anycast) are allowed explicitly. Its other dedicated
entries stay denied, including `192.0.0.8/32` (IPv4 dummy address) and
`192.0.0.170/32`/`192.0.0.171/32` (NAT64/DNS64 Discovery).

Critically, **`192.88.99.2/32` is *not* globally reachable** — the registry lists
it as `Source True`, `Destination True`, `Forwardable True`, `Globally
Reachable False` — so it is rejected along with the deprecated `192.88.99.0/24`
parent. It must not be allowlisted.

`192.31.196.0/24` (AS112-v4), `192.52.193.0/24` (AMT) and `192.175.48.0/24`
(Direct Delegation AS112 Service) are also globally reachable. They are **not**
subranges of `192.0.0.0/24` or `192.88.99.0/24`, so they are treated as
standalone allocations rather than exceptions to those parents; they are listed
explicitly in the allowlist for auditability.

**Deliberate conservative rejections.** Two transition allocations are not
plainly `True` in the registry and are refused, because their reachability
depends on an embedded IPv4 path rather than on unicast routing to the address:

| Range | Registry status | Why refused |
| --- | --- | --- |
| `2001::/32` TEREDO | `N/A` — determined by RFC 4380 §5 | An IPv4-embedded transition mechanism, not a unicast endpoint serving an API |
| `2002::/16` 6to4 | `N/A` — determined by RFC 3056 | Deprecated transition mechanism whose reachability depends on the embedded IPv4 path |

No range is rejected solely because it sits under a non-reachable parent; every
refusal above is either individually non-reachable in the registry or justified
in this table.

**Local development.** RFC1918 IPv4 origins (`10/8`, `172.16/12`, `192.168/16`)
warn locally and fail a deployment build, so a developer can point at a LAN
backend while a published bundle cannot ship a private origin. Every other
non-public range fails in *both* modes, since none can serve a real backend even
locally. The WHATWG URL parser canonicalises hex, octal, integer and shortened
IPv4 forms (`2130706433`, `0x0a.0.0.5`, `10.1`) to dotted-quad before
classification, so those forms cannot bypass the check.

```bash
cd frontend
npm test                 # includes scripts/validate-api-base-url.test.mjs
npm run test:build-guard # guard unit tests only
```

### 10.3 Verifying the built bundle

Under the same-origin architecture the bundle must contain **no** backend origin
at all: call sites use relative `/api/...` paths and the upstream is resolved
server-side by the Vercel rewrite. Check the artifact:

```bash
cd frontend
npm run build
# These must print nothing — no backend hostname, loopback default, legacy
# placeholder, or proxy-secret placeholder may reach the browser bundle:
grep -o "onrender\.com" dist/assets/*.js
grep -o "your-render-backend-url" dist/assets/*.js
grep -o "127\.0\.0\.1:8000" dist/assets/*.js
grep -o "SENTINEL_PROXY_SHARED_SECRET" dist/assets/*.js
# Call sites must be relative same-origin paths:
grep -o "/api/auth/me" dist/assets/*.js | head -1
```

Never infer the deployment shape from `.env.production` alone — a provider build
variable may override it, and the build guard (§10.2) fails rather than shipping
a bundle built with `VITE_API_BASE_URL` set. Confirm the backend origin from the
hosting provider's server-side `SENTINEL_API_ORIGIN` setting — not from the
bundle, which by design does not contain it.

### 10.4 Session cookies (same-origin)

The session, CSRF, and guest cookies are issued by the backend but reach the
browser through the Vercel `/api/*` rewrite, so against the frontend origin they
are **first-party**: set `AUTH_COOKIE_SAMESITE=lax` and `AUTH_COOKIE_SECURE=true`
for the same-origin deployment. `backend/app/config.py` only enforces
`Secure` at import when `SameSite=None`, so for `lax` the operator must set
`AUTH_COOKIE_SECURE=true` explicitly (§11.3) — do not rely on the startup check.

The legacy cross-site arrangement — a `*.vercel.app` frontend calling a
`*.onrender.com` backend directly, requiring `SameSite=None; Secure` because the
cookies are third-party — applies only to pre-migration builds and the §11.2
rollback path. Third-party cookie restrictions in some browsers can drop those
cookies and break authenticated flows, which is precisely what the same-origin
proxy (§10.5) removes.

## 10.5 Same-origin API proxy (spike branch — NOT deployed)

> **Status: code-only spike.** Nothing in this section has been deployed. The
> live `Set-Cookie` propagation and browser-cookie behaviour through a Vercel
> external rewrite remain **UNVERIFIED** until an authorized Preview deployment
> is tested. See 10.5.7.

### 10.5.1 Architecture

The browser talks only to its own origin. Vercel proxies `/api/*` to Render
server-side, so no backend hostname ever reaches JavaScript.

```text
Browser ──/api/*──> Vercel (same origin) ──authenticated rewrite──> Render ──> PostgreSQL
```

Consequences:

| Property | Split-site (before) | Same-origin proxy (this spike) |
| --- | --- | --- |
| API cookie party | third-party | **first-party** |
| `SameSite` | `none` (required) | **`lax`** |
| CORS | required | not required |
| `document.cookie` sees the CSRF token | **no** | **yes** |
| Backend hostname in browser | yes | **never** |
| SPA fallback vs API | n/a | rewrite order matters |

### 10.5.2 Vercel configuration

`frontend/vercel.json` is replaced by `frontend/vercel.mjs`, because two things
need code: the CSP value and the request-header transform carrying the proxy
secret. Vercel accepts only one configuration file.

Two **server-side** variables are required. Neither is `VITE_*`, so neither can
be inlined into the bundle:

| Variable | Purpose |
| --- | --- |
| `SENTINEL_API_ORIGIN` | Backend origin the proxy forwards to |
| `SENTINEL_PROXY_SHARED_SECRET` | Secret injected as `X-Sentinel-Proxy-Auth` |

Importing `vercel.mjs` validates both and **throws** if either is missing or
invalid, so a bad configuration fails the Vercel build rather than deploying a
proxy pointed at the wrong place. Validation rejects non-HTTPS schemes,
credentials, paths, queries, fragments, trailing slashes, placeholder text,
reserved hostnames and non-public IP literals.

Emitted route order is significant — Vercel applies the first match:

1. Global security headers (the original five, plus the CSP), `continue: true`.
2. `/api/*` no-store cache headers, `continue: true`.
3. `handle: "filesystem"` — serve real built files before any terminal rewrite.
4. `/api/:path*` → `SENTINEL_API_ORIGIN/api/:path*`, with a
   `request.headers` transform setting `X-Sentinel-Proxy-Auth` to
   `$SENTINEL_PROXY_SHARED_SECRET`. The transform uses `set`, so a
   client-supplied copy of the header is **overwritten**, not appended.
   Terminal: it does not continue.
5. SPA fallback, anchored as `^((?!\/api(?:\/|$)).*)$` so `/api` and `/api/...`
   never return the HTML shell. Terminal: it does not continue.

A bare `/((?!api/).*)` fallback is **wrong** here: it is unanchored, so it
matches the suffix of `/api/health` and would serve `index.html` for unmatched
API requests. Tests assert the anchored shape.

### 10.5.3 Client

`frontend/src/context/csrfHeaders.js` centralises every API path and the
double-submit header construction. All call sites use relative `/api/...` paths;
`VITE_API_BASE_URL` is no longer read anywhere in `src/`.

A deployment build **fails** if `VITE_API_BASE_URL` is set at all, via the
`sameOriginOnly` Vite plugin. The PR #12 validator remains in place and its 40
tests are unchanged; it is retained as the reference implementation for any
future direct-origin deployment.

### 10.5.4 Cache isolation

Vercel began honouring upstream `cache-control` on external rewrites by default
for projects created on or after 2026-04-06, so an API response can be stored on
the CDN unless told otherwise. Three things are set:

* `Cache-Control: private, no-store` on every API response — bare `/api` as
  well as `/api/*` — including errors and short-circuit responses.
* `CDN-Cache-Control` and `Vercel-CDN-Cache-Control: no-store`.
* `x-vercel-enable-rewrite-caching: 0`, plus
  `respectOriginCacheControl: false` on the rewrite itself.

### 10.5.5 Backend proxy authentication

| Variable | Default | Effect |
| --- | --- | --- |
| `SENTINEL_REQUIRE_PROXY_AUTH` | `false` | Reject requests lacking the proxy secret |
| `SENTINEL_PROXY_SHARED_SECRET` | — | Value compared with `hmac.compare_digest` |
| `SENTINEL_FRONTEND_ORIGIN` | — | Canonical frontend origin that presented `Origin`/`Referer` headers on unsafe requests must match (see below) |

Fail-closed rules enforced at import time: enabling proxy auth without a secret
is a startup error, and a secret shorter than 32 characters is a startup error.

**Production migration gate (fail-closed, procedural).** Proxy auth stays off
by default so an existing, un-migrated production deployment keeps serving —
making it a startup failure would break live deployments that have not yet set
the secret. Instead the gate is procedural, and production is **not**
proxy-authenticated until every step in §11.2 is complete, including verifying
that direct requests to the backend hostname are rejected. As a tripwire, when
`ENVIRONMENT=production` and `SENTINEL_REQUIRE_PROXY_AUTH` is disabled the
backend logs `event=proxy_auth_not_enforced_in_production` at startup. Treat
that warning as a release blocker: do not declare the production migration done
while it appears.

**`SENTINEL_FRONTEND_ORIGIN` semantics.** On unsafe methods the CSRF check
requires the double-submit token; when an `Origin` (or fallback `Referer`)
header is present it must canonicalize to `SENTINEL_FRONTEND_ORIGIN`. Absent
headers are allowed for non-browser clients — the CSRF token is still required
— so this variable is defence-in-depth, not a standalone authentication control.
Do not describe it as an origin that is "required" on every unsafe request.

`GET`/`HEAD` on `/api/health` and `/api/ready` are exempt by **exact path match**,
because Render's health check reaches the service directly and cannot know the
secret. Everything else requires the secret when enabled.

The middleware order places `proxy_auth_guard` before the CSRF, auth-context and
route handlers, so an unauthenticated direct request never reaches a route
handler. Response headers are attached by `api_cache_control`, which wraps the
whole chain and therefore covers the 403 the guard itself returns.

**Observed behaviour:** FastAPI registers the health routes for `GET` only, so
`HEAD /api/health` returns `405` rather than `200`. The exemption logic itself
does accept `HEAD`; the 405 comes from the route declaration and is unchanged
from `main`.

### 10.5.6 Client IP and rate limiting — UNRESOLVED RISK

`security_rate_limit_key()` and `security_daily_analysis_quota_key()` derive
from `request.client.host`. Behind any proxy that is the proxy's address, so
every visitor shares one bucket. `render.yaml` does not set
`--forwarded-allow-ips`, and there is no `ProxyHeadersMiddleware`, so today
`client.host` is Render's edge peer.

`resolve_client_ip()` was added as a **default-off** hook:

* Default (`SENTINEL_TRUST_PROXY_CLIENT_IP` unset): returns
  `get_remote_address(request)` exactly as before. No behaviour change.
* Enabled **and** the request passed proxy authentication: uses `x-real-ip`,
  then `x-vercel-forwarded-for`, then `x-forwarded-for`.
* Enabled without the proxy credential: forwarded headers are ignored, so a
  direct caller cannot spoof them.
* Malformed, multi-valued (`a, b`) and `host:port` forms are rejected, falling
  back to the TCP peer.
* Enabling it without `SENTINEL_REQUIRE_PROXY_AUTH` is a startup error.

**Why it is off:** Vercel documents that it overwrites `x-forwarded-for` for
Functions, but the overwrite semantics for an **external rewrite** to a
third-party origin are not documented and could not be verified without a
deployment. Whether the header arrives as a single value, whether the client's
own copy is replaced, and whether Render's edge appends a hop are all unknown.
Enabling this without that evidence would risk either collapsing every user into
one bucket or trusting an attacker-controlled value. **This must be resolved by
measurement in an authorized Preview, not by inference.**

### 10.5.7 What still requires an authorized Preview

These cannot be verified by local tests and are **not** claimed to pass:

1. `Set-Cookie` from Render surviving the Vercel rewrite to the browser.
2. `sentinel_csrf` being stored against the Vercel Preview host and readable by
   `document.cookie`.
3. `sentinel_session` / `sentinel_guest` being `HttpOnly` in the browser.
4. Full register → login → `/auth/me` → history read/delete → logout flow.
5. Cross-site unsafe request rejection end to end.
6. Direct Render access rejection with proxy auth enabled.
7. Actual `x-forwarded-for` / `x-real-ip` values arriving at Render, and whether
   spoofed copies survive (10.5.6).
8. Real cache behaviour of `/api/*` responses at the CDN.
9. `405` vs `200` for `HEAD` health probes from Render's checker.

### 10.5.8 Local development

`vite.config.ts` proxies `/api` to `SENTINEL_DEV_API_ORIGIN`, defaulting to
`http://127.0.0.1:8000`. The variable is read with a `SENTINEL_DEV_` prefix, so
`loadEnv` does not expose it and it cannot reach `import.meta.env`.

## 11. Production configuration matrix & release checklist

### 11.1 Variable and configuration matrix

Names only — no values. "Verified" describes how the *contract* was checked, not
whether the live provider has the value set.

| Name | Scope | Kind | Requirement | Read by | Fail-closed behavior |
| --- | --- | --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Frontend build | Build-time, **public** | **Must NOT be set** for a same-origin deployment build (legacy direct-origin variable; no code path reads it) | `frontend/vite.config.ts` (`sameOriginOnly` guard only) | Any non-empty value in `process.env` fails the deployment build |
| `SENTINEL_API_ORIGIN` | Vercel configuration generation | Build-time, server-side (never inlined into the bundle; not a `VITE_*` variable) | **Required** for the `/api/*` proxy rewrite | `frontend/vercel.mjs` (`buildVercelConfig`, read once when the configuration is generated) | Missing/invalid throws during configuration generation and fails the Vercel build (fail-closed); the value appears only as the rewrite destination, consumed by Vercel's routing layer — it is not shipped to the browser |
| `SENTINEL_PROXY_SHARED_SECRET` | Vercel deployment environment (server-side) + backend runtime | **Secret**, ≥32 chars printable ASCII; stays server-side at all times | **Required**, identical value on Vercel and backend | `frontend/vercel.mjs` (validated for presence/shape only at configuration generation; the emitted transform carries the `$SENTINEL_PROXY_SHARED_SECRET` placeholder, which Vercel resolves **at request time** from the deployment's server-side environment), `backend/app/main.py`, `backend/app/config.py` | Missing/short fails configuration generation; backend refuses proxy-auth enablement without a valid secret. The value itself is never emitted into the generated configuration JSON, the client bundle, or logs |
| `SENTINEL_REQUIRE_PROXY_AUTH` | Backend runtime | Runtime | **Required `1` in production after migration (§11.2 gate)**; off only pre-migration/rollback | `backend/app/config.py`, `backend/app/main.py` | When on: requests without the secret get 403. When off in production: startup warning `event=proxy_auth_not_enforced_in_production` — a release blocker, not a startup failure |
| `SENTINEL_FRONTEND_ORIGIN` | Backend runtime | Runtime | **Required in production** (exact canonical frontend origin) | `backend/app/config.py`, `backend/app/main.py` | Presented `Origin`/`Referer` on unsafe requests must match; absent headers allowed for non-browser clients (CSRF token still required) |
| `SENTINEL_TRUST_PROXY_CLIENT_IP` | Backend runtime | Runtime | **Must remain unset/off** until Preview measurement (§10.5.6) | `backend/app/config.py`, `backend/app/main.py` | Enabling without `SENTINEL_REQUIRE_PROXY_AUTH` is a startup error; forwarded-IP trust stays default-off |
| `ENVIRONMENT` | Backend runtime | Runtime | Required (`production`) | `app/config.py` | Unknown values raise at import |
| `DATABASE_URL` | Backend runtime | Runtime, **secret** | Required in production | `app/config.py`, `app/db.py`, `alembic/env.py` | Import fails when missing/blank/SQLite/malformed/no host |
| `ALLOWED_ORIGINS` | Backend runtime | Runtime | Required in production | `app/config.py`, `app/main.py` | Import fails when missing, empty, `*`, non-absolute, or loopback |
| `RATE_LIMIT_STORAGE_URI` | Backend runtime | Runtime, **secret** (contains creds) | Required in production | `app/config.py`, `app/main.py` | Import fails unless `redis://` or `rediss://` |
| `AUTH_COOKIE_SECURE` | Backend runtime | Runtime | **Required `true` in production**; not enforced at import | `app/config.py`, `app/main.py` | Only enforced when `AUTH_COOKIE_SAMESITE=none`; see 11.3 |
| `AUTH_COOKIE_SAMESITE` | Backend runtime | Runtime | `lax` for the same-origin proxy (first-party cookies); `none`+`Secure` only for the legacy direct-origin rollback (§11.2 rollback) | `app/config.py`, `app/main.py` | Import fails for values outside `lax/strict/none`, and for `none` without `AUTH_COOKIE_SECURE` |
| `AUTH_COOKIE_NAME` / `CSRF_COOKIE_NAME` / `GUEST_COOKIE_NAME` | Backend runtime | Runtime | Optional (defaults exist) | `app/config.py` | Defaults |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Backend runtime | Runtime | Optional (default `1440`) | `app/config.py` | Default |
| `GEMINI_API_KEY` | Backend runtime | Runtime, **secret** | Optional — enables Gemini when a scan opts in | `app/config.py`, `app/services/llm_service.py` | Absent ⇒ local-only analysis |
| `VIRUSTOTAL_API_KEY` | Backend runtime | Runtime, **secret** | Optional | `app/config.py` | Absent ⇒ provider skipped |
| `GOOGLE_WEB_RISK_API_KEY` | Backend runtime | Runtime, **secret** | Optional | `app/config.py` | Absent ⇒ provider skipped |
| `PHISHTANK_API_KEY` / `MISP_SERVER_URL` / `MISP_API_KEY` | Backend runtime | Runtime, **secret** | Optional | `app/config.py` | Absent ⇒ source reports `disabled` |
| `TRUSTED_AUTHSERV_IDS` | Backend runtime | Runtime | Optional | `app/config.py` | Empty set |
| `MAX_REQUEST_BODY_BYTES`, `MAX_EXTRACTED_URLS`, `LLM_MAX_INPUT_CHARS` | Backend runtime | Runtime | Optional | `app/config.py` | Defaults |
| `THREAT_FEED_*` | Backend runtime / job | Runtime | Optional | `app/config.py` | Defaults |
| `OTEL_*` | Backend runtime | Runtime | Optional | `app/telemetry.py` | Telemetry stays disabled unless configured |
| `PORT` | Backend runtime | Injected by host | Provided by Render | `render.yaml` `startCommand` | — |

`render.yaml` declares `DATABASE_URL`, `ALLOWED_ORIGINS`,
`RATE_LIMIT_STORAGE_URI`, and `VIRUSTOTAL_API_KEY` as `sync: false`, meaning the
operator supplies them in the Render dashboard. It does **not** declare the
proxy variables (`SENTINEL_REQUIRE_PROXY_AUTH`, `SENTINEL_PROXY_SHARED_SECRET`,
`SENTINEL_FRONTEND_ORIGIN`), `GEMINI_API_KEY`, `GOOGLE_WEB_RISK_API_KEY`,
`PHISHTANK_API_KEY`, or `MISP_*`; those must be added by the operator if the
corresponding capability is wanted. Note `render.yaml` still pins
`AUTH_COOKIE_SAMESITE=none` for the legacy direct-origin topology — a
same-origin production deployment must override it to `lax` (§11.2 — timing
depends on the path: see Path A step 1 and Path B step 4);
changing the blueprint is out of scope for the migration checklist.

### 11.2 Ordered release checklist — same-origin proxy migration (for the authorised operator)

None of the steps below were performed by the repository change that introduced
this section. The correct order depends on whether a live frontend already
exists, because the two sides are compatible in only one direction:

- With `SENTINEL_REQUIRE_PROXY_AUTH` **off**, the backend ignores the
  `X-Sentinel-Proxy-Auth` header entirely (`_proxy_auth_ok` returns true), so
  the new proxy frontend works against an un-enforced backend — and the old
  direct frontend keeps working too.
- With proxy auth **on**, a request without the secret is rejected (403). The
  old direct frontend sends no secret, so its users break until they load the
  new proxy bundle.
- `AUTH_COOKIE_SAMESITE=lax` is only safe once requests arrive first-party
  through the proxy; flipping a live cross-site deployment to `lax` early
  drops its third-party session cookies.

**Path A — first deployment (no live frontend yet): backend first.** There are
no users to break, so enforce on the backend before the frontend exists.

1. **Backend environment.** In the verified backend service (Render: the web
   service built from `render.yaml`), set `ENVIRONMENT=production`,
   `DATABASE_URL` (PostgreSQL), `ALLOWED_ORIGINS` (the exact production
   frontend origin, scheme + host, https, no wildcard, no loopback — retained
   so a direct-origin rollback keeps working), `RATE_LIMIT_STORAGE_URI`
   (`redis://`/`rediss://`), `AUTH_COOKIE_SECURE=true`,
   `AUTH_COOKIE_SAMESITE=lax` (override the blueprint's legacy `none`),
   `SENTINEL_PROXY_SHARED_SECRET` (≥32 printable-ASCII characters, generated
   and stored as a secret), `SENTINEL_REQUIRE_PROXY_AUTH=1`, and
   `SENTINEL_FRONTEND_ORIGIN=https://<production-frontend-origin>`. Leave
   `SENTINEL_TRUST_PROXY_CLIENT_IP` unset (§10.5.6). Confirm the backend's real
   public origin from the provider — do not infer it; record `scheme://host`.
2. **Deploy the backend and verify health.**
   `GET {backend-origin}/api/health` returns 200 and
   `GET {backend-origin}/api/ready` returns 200 with
   `{"status":"ready","database":"available"}` (503 means the database is not
   reachable). These exact paths are exempt from proxy auth by design, because
   the provider health check cannot present the secret. Confirm the startup
   log no longer contains `event=proxy_auth_not_enforced_in_production`.
3. **F2 gate — verify direct access is rejected before the frontend exists.**
   Against the backend hostname directly: `GET /api/auth/me` without the secret
   header → 403; with a wrong secret → 403; with
   `X-Sentinel-Proxy-Auth: <secret>` → 401 (credential accepted, no session).
   **Stop here if any of these differ.** Until this gate passes, production
   must not be treated as proxy-authenticated.
4. **Frontend environment and build.** In Vercel Project Settings →
   Environment Variables (Production), set `SENTINEL_API_ORIGIN` (the step-1
   backend origin, scheme + host only, no path or trailing slash — consumed by
   `vercel.mjs` during configuration generation, §11.1) and
   `SENTINEL_PROXY_SHARED_SECRET` (the identical secret; it stays server-side
   and is resolved by Vercel at request time). Ensure `VITE_API_BASE_URL` is
   **absent** — any non-empty value fails the deployment build (§10.2). Trigger
   a fresh production build; `vercel.mjs` fails configuration generation if
   either server-side variable is missing or invalid. Verify the bundle
   (§10.3), then smoke-test in a browser through the frontend origin: health
   badge connected, registration/login set first-party cookies, authenticated
   history works, logout clears the session. Spot-check an `/api` response for
   `Cache-Control: private, no-store`.

**Path B — migrating an existing live frontend: frontend first, enforce last.**
Reversing Path A's order against a live deployment would 403 every existing
user. Instead, prepare credentials, deploy and prove the proxy frontend while
the backend still ignores the secret, then enable enforcement.

1. **Prepare credentials — do not enforce yet.** Generate the shared secret
   (≥32 printable-ASCII characters). On the backend, set
   `SENTINEL_PROXY_SHARED_SECRET` and
   `SENTINEL_FRONTEND_ORIGIN=https://<production-frontend-origin>`, but leave
   `SENTINEL_REQUIRE_PROXY_AUTH=0` (the
   `event=proxy_auth_not_enforced_in_production` warning is expected during
   this window) and leave `AUTH_COOKIE_SAMESITE=none` unchanged so the live
   cross-site frontend keeps its third-party cookies. Confirm `ALLOWED_ORIGINS`
   still lists the exact frontend origin. In the Vercel Production environment,
   set `SENTINEL_API_ORIGIN` (the verified backend origin) and the identical
   `SENTINEL_PROXY_SHARED_SECRET`, and ensure `VITE_API_BASE_URL` will be
   absent from the new build. **Double-check the two secret values match**
   (compare out-of-band; never log either value): while enforcement is off a
   mismatch is indistinguishable from success, so it would only surface at
   step 4 — plan step 4 for a low-traffic window with rollback ready.
2. **Deploy and verify the proxy frontend.** Build and promote the new
   frontend. Configuration generation fails closed if `SENTINEL_API_ORIGIN` or
   the secret is missing/invalid. Verify the bundle (§10.3) and smoke-test in a
   browser through the frontend origin (health, login/session persistence,
   history, logout). Compatibility in this phase: the backend ignores the
   injected secret header, so proxy clients work; already-open tabs running
   the old bundle keep calling the backend directly and also work. **Risk:**
   direct access to the backend hostname remains open throughout — this is the
   pre-existing exposure, unchanged, not yet hardened — so keep this phase
   short.
3. **Re-verify the credential pairing before enabling.** Confirm the backend
   and Vercel secret values are the intended, identical generation (for
   example by comparing lengths/fingerprints out-of-band). There is no
   earlier signal that proves the pairing, because step 2 ran with enforcement
   off; a mismatch will present at step 4 as 403 on every proxied API call.
4. **Enable backend proxy authentication and flip cookies together.** In one
   backend redeploy set `SENTINEL_REQUIRE_PROXY_AUTH=1` and
   `AUTH_COOKIE_SAMESITE=lax` (with `AUTH_COOKIE_SECURE=true` already set).
   `lax` is safe only now that the proxy frontend is live. **Do not promise
   zero downtime:** the redeploy restarts the backend, and users still running
   a cached pre-migration bundle will get 403s on direct calls until they
   reload and pick up the proxy bundle. Then run the F2 gate from Path A step
   3 (direct no/wrong secret → 403, correct secret → 401, health exempt,
   startup warning gone) and repeat the browser smoke test. If every proxied
   call 403s, treat it as a secret mismatch and roll back immediately (below).

**Rollback — both paths, backend first.** (a) Set
`SENTINEL_REQUIRE_PROXY_AUTH=0` on the backend and redeploy/restart it: a
pre-migration frontend sends no proxy secret, so leaving auth enforced would
403 every API call. This briefly re-opens direct access — expected during
rollback, and the reason the window should be short. (If rolling back Path B
before step 4, auth was never enabled: skip this step and only redeploy the
previous frontend.) (b) In the same backend change, restore the cookie
configuration the frontend being restored expects — `AUTH_COOKIE_SAMESITE=none`
with `AUTH_COOKIE_SECURE=true` for a direct-origin frontend, `lax` for a proxy
frontend — and confirm `ALLOWED_ORIGINS` still lists the exact frontend origin.
(c) Redeploy the previous frontend artifact (Path B: the pre-migration build
with its baked-in direct backend origin; Path A: the prior artifact, or take
the new frontend out of service) and re-verify health, CORS where applicable,
and browser login. Rebuilding an old frontend without its original
`VITE_API_BASE_URL` value reproduces the legacy local-default failure — roll
forward to the recorded artifact, not a fresh build, unless the original value
is restored in that build environment.

### 11.3 Known configuration gaps (documented, not changed here)

- **`AUTH_COOKIE_SECURE` is not enforced at startup for `AUTH_COOKIE_SAMESITE`
  values other than `none`.** This matters for the same-origin deployment,
  which uses `lax`: in production without the variable set, the application
  starts with `AUTH_COOKIE_SECURE=False` and `AUTH_COOKIE_SAMESITE=lax` and
  issues session cookies without the `Secure` flag. The §11.2 checklist
  therefore requires setting `AUTH_COOKIE_SECURE=true` explicitly — do not rely
  on the startup check to catch its absence. (`render.yaml` sets `true`, but
  also pins the legacy `AUTH_COOKIE_SAMESITE=none`.) Enforcing this at import
  time would change a startup contract that existing tests assert, so it is
  tracked as separate work rather than bundled here.
- **Proxy auth is opt-in, with a procedural production gate.** With
  `SENTINEL_REQUIRE_PROXY_AUTH` unset the backend accepts direct requests and
  only logs `event=proxy_auth_not_enforced_in_production`; it deliberately does
  not refuse to start, so un-migrated production deployments keep serving.
  Production is proxy-authenticated only after the §11.2 F2 gate passes
  (Path A step 3 / Path B step 4). See §10.5.5.

### 10.6 Review remediation (phase 1.1)

Two confirmed defects from independent review were corrected on branch
`fix/phase-1-proxy-review-findings`. Nothing here was deployed or merged.

#### 10.6.1 Vercel route table: continuation and filesystem phase

In Vercel's `routes` format the **first matching entry terminates routing unless
it sets `continue: true`**; the higher-level `headers` property instead applies
every match by default. The spike's first configuration converted header rules
into `routes` entries without `continue`, and omitted the implicit filesystem
phase that `rewrites` performs automatically. Consequences, reproduced by
`scripts/vercel-route-table.test.mjs` against the emitted table:

| Request | Before | After |
| --- | --- | --- |
| `/` | stopped at the header rule (no CSP applied), page never served | CSP + 5 headers applied, then served `index.html` |
| `/dashboard` | same | served `index.html` with headers |
| `/assets/index-abc123.js` | rewritten to `index.html` — app would not boot | served the real asset |
| `/api/health` | proxied, but the no-store header rule was never reached | proxied **and** no-store applied |
| `/api/auth/login` | proxied, no no-store | proxied and no-store |
| `/api/unknown` | proxied (correct), no no-store | proxied, no-store, never the shell |

Emitted order (outermost concerns first, matching a request's traversal):

1. `^/(.*)$` — CSP + existing security headers, `continue: true`
2. `^\/api(?:\/(.*))?$` — `Cache-Control: private, no-store`,
   `CDN-Cache-Control: no-store`, `Vercel-CDN-Cache-Control: no-store`,
   `x-vercel-enable-rewrite-caching: 0`, `continue: true`
3. `{ "handle": "filesystem" }`
4. `^\/api(?:\/((?:[^\/]+?)(?:\/(?:[^\/]+?))*))?$` → `${SENTINEL_API_ORIGIN}/api/$1`,
   with the `x-sentinel-proxy-auth` request transform (`op: "set"`), terminal
   and `respectOriginCacheControl: false`
5. `^((?!\/api(?:\/|$)).*)$` → `/index.html`, terminal

`src` is a PCRE-style regex, and Vercel matches it case-insensitively when the
configuration uses only `routes`, so `src` is written in escaped-regex form.

`handle` is a deprecated-but-supported route property. It is required here
because `rewrites` (which performs the filesystem check) cannot carry the
request-header transform the proxy needs, and `routes` cannot be mixed with
`rewrites`. `Router#route()` refuses a bare `{handle}` entry, so the entry is
placed into the emitted table at the exact position it must occupy.

#### 10.6.2 FastAPI middleware order

`Starlette.add_middleware()` does `user_middleware.insert(0, ...)`, so the *last*
registration is the *outermost* layer. The spike registered everything with
`@app.middleware("http")`, which produced this order (outermost first):

`RequestTelemetry → add_security_headers → CORS → csrf_protection →
auth_context_middleware → request_size_guard → api_cache_control → proxy_auth_guard`

`proxy_auth_guard` was therefore **innermost**: a direct, uncredentialed request
reached database-backed session resolution and CSRF evaluation before being
rejected, and the 403 it returned carried **no** `Cache-Control` headers.
Corrected order (declared outermost-first in one place, `MIDDLEWARE_STACK`):

`RequestTelemetry → add_security_headers → api_cache_control → proxy_auth_guard →
CORS → csrf_protection → auth_context_middleware → request_size_guard`

`api_cache_control` now sits outside every short-circuit (proxy auth, CORS
preflight, CSRF, size limit) so their responses all carry the no-store contract,
while remaining inside `add_security_headers` so the API values are applied last
and cannot be overwritten. Measured effect on short-circuit responses:

| Response | Before | After |
| --- | --- | --- |
| proxy-auth rejection | no cache headers | `private, no-store` + both CDN headers |
| CSRF rejection | no cache headers | same |
| request-size rejection | no cache headers | same |
| handled 404 | covered | covered |

Note: a genuinely *unhandled* exception is converted to a 500 by
`ServerErrorMiddleware`, which sits outside the entire user middleware stack, so
no user middleware can decorate that response. The deployment-level
`x-vercel-enable-rewrite-caching: 0`, `respectOriginCacheControl: false` and the
proxy's own no-store transform remain the backstop for that case.

#### 10.6.3 Separate follow-up finding — IPv6 documentation range accepted

`validateApiUpstreamOrigin()` restricts IPv6 hosts to global unicast
(`2000::/3`), which correctly rejects loopback, link-local, unique-local and
multicast. It does **not** exclude `2001:db8::/32`, the RFC 3849
documentation range, so `https://[2001:db8::1]` is accepted as a valid upstream.
Analogous IPv4 documentation ranges are already rejected via the IANA table.

Impact is low: a documentation-range host does not resolve, so the failure is a
build-configuration error rather than a security hole. Recorded as a **separate
follow-up**, deliberately not fixed here to keep this remediation's scope to the
two confirmed findings.

### 10.7 Phase 1.2 — proxy edge cases and deployment contract

Four independently reviewed findings. Local source verification only; nothing
deployed or merged.

#### 10.7.1 Proxy credential is now byte-compared

`_proxy_auth_ok()` previously called `hmac.compare_digest(provided, expected)`
on two `str` objects. ASGI decodes header values as **latin-1**, so a raw
non-ASCII byte arrives as a `str` containing code points ≥ 0x80. Comparing two
`str` objects in that case raises `TypeError` — not a mismatch — which surfaced
as an HTTP 500. That let a caller distinguish "malformed header" from "wrong
credential", and produced an error path that bypassed the normal rejection.

Both sides are now encoded to bytes and compared with `hmac.compare_digest`,
which accepts arbitrary byte strings and remains constant-time for equal-length
inputs. A secret that cannot be encoded as ASCII, or a header that cannot be
represented as bytes, returns `False` — indistinguishable from a mismatch.

Startup validation now also requires `SENTINEL_PROXY_SHARED_SECRET` to be
printable ASCII without whitespace, mirroring `validateProxySecret()` in the
frontend. A header cannot carry non-ASCII bytes, so such a secret could never
authenticate a real request; failing at startup turns a silent "everything is
rejected" into an actionable error.

#### 10.7.2 Build contract preserved

The superseded `vercel.json` pinned `buildCommand`, `outputDirectory` and
`framework`. The programmatic configuration initially omitted them, which would
have handed build control back to the dashboard's Project Settings. They are now
exported as `BUILD_CONTRACT` and merged into the emitted config:

```js
{ buildCommand: "npm run build", outputDirectory: "dist", framework: "vite" }
```

All three are top-level `VercelConfig` fields in `@vercel/config@0.16.0`
(`buildCommand?: string | null`, `outputDirectory?: string | null`,
`framework?: Framework`). `@vercel/config validate` reports them back, so the
tooling accepts them rather than silently ignoring them.

#### 10.7.3 `SENTINEL_FRONTEND_ORIGIN` configuration contract

**Policy: normalize, do not reject.** Exactly one optional trailing slash is
accepted and removed. Browsers never serialize a trailing slash in `Origin`, so
an operator writing `https://app.example.com/` would otherwise configure a value
that can never match and every unsafe request would fail the Origin check.

Canonical form is always `scheme://host[:port]` with scheme and host lowercased.

| Input | Result |
| --- | --- |
| `https://app.example.com` | `https://app.example.com` |
| `https://app.example.com/` | `https://app.example.com` |
| `https://App.Example.COM/` | `https://app.example.com` |
| `https://app.example.com:8443` | `https://app.example.com:8443` |
| `https://user:pw@app.example.com` | **startup error** (credentials) |
| `https://app.example.com/path` | **startup error** (path) |
| `https://app.example.com?q=1` | **startup error** (query) |
| `https://app.example.com#f` | **startup error** (fragment) |
| `ftp://app.example.com` | **startup error** (scheme) |
| `app.example.com` | **startup error** (no scheme/host) |

Incoming `Origin` and `Referer` values are reduced by the same rules
(`_canonical_origin`) before an **exact** string comparison. Unparseable input
yields `""`, which never matches, so malformed headers fail closed. The
comparison is not loosened: both sides go through identical normalization.

#### 10.7.4 Unhandled API 500 responses

`Starlette.build_middleware_stack()` places `ServerErrorMiddleware` **outside**
`user_middleware`, so an unhandled exception is converted to a 500 above every
layer including `api_cache_control`. Measured before the fix: the served 500
carried no `Cache-Control`, `CDN-Cache-Control` or `Vercel-CDN-Cache-Control`.

The supported extension point is a 500/`Exception` handler: `ServerErrorMiddleware`
calls it to build the response and **always re-raises** afterwards, so server-side
logging and test-client propagation are unchanged. `_unhandled_exception_response`
logs `event=unhandled_exception` with the path, method and exception *type* only
(never the message or traceback), and returns a generic
`{"detail": "Internal server error."}` with the no-store contract applied to
`/api/*`.

This closes the gap for the application boundary. It does **not** prove Vercel's
CDN behaviour for external rewrites — see 10.7.5.

#### 10.7.5 Still requiring Preview verification (unchanged)

1. IPv6 documentation range `2001:db8::/32` is still accepted by
   `validateApiUpstreamOrigin()`; recorded as a separate follow-up, not fixed.
2. Real Vercel external-rewrite filesystem (`handle: "filesystem"`) and
   header-transform behaviour.
3. Upstream `Set-Cookie` propagation and the full browser auth flow.
4. Forwarded client-IP trust — remains **disabled** until measured.

A route-table simulation is not evidence of real CDN caching behaviour. The
no-store contract must be observed on an authorized Preview before it can be
claimed.

#### 10.8 Phase 1.3 — canonical origin and default-port normalization

Two residual defects from the Phase 1.2 review. Behaviour only; no frontend or
schema change.

**Default ports.** `normalize_frontend_origin()` previously preserved an
explicit port verbatim, so `https://app.example.com:443` and
`https://app.example.com` — the same origin — produced different strings. A
browser never serializes a default port in `Origin`, so a configuration carrying
one could never match and every unsafe request would be rejected.

A port equal to the scheme default (`http` 80, `https` 443) is now dropped during
canonicalization; non-default ports are always preserved.

| Input | Canonical |
| --- | --- |
| `https://app.example.com` | `https://app.example.com` |
| `https://app.example.com:443` | `https://app.example.com` |
| `https://app.example.com/` | `https://app.example.com` |
| `http://app.example.com:80` | `http://app.example.com` |
| `https://app.example.com:8443` | `https://app.example.com:8443` |
| `http://app.example.com:8080` | `http://app.example.com:8080` |

Note `https://app.example.com:80` keeps its port: 80 is not the default for
`https`. Malformed and out-of-range ports (`:abc`, `:99999`, `:-1`) are startup
errors.

**Origin versus Referer.** Both headers previously went through one helper that
reduced any URL to an origin. They are now parsed by one shared routine with one
difference in strictness:

- `Origin` is a *serialized origin* — `scheme://host[:port]`, no path. A trailing
  slash, any path, a query, a fragment, `null`, credentials, a malformed port, or
  multiple comma/space-separated values all reject the request. Previously
  `https://app.example.com/path` was silently accepted by reduction to its
  origin; it is now rejected, because a real browser never sends it.
- `Referer` is a full URL, so paths, queries and fragments are legitimate; only
  the origin is extracted and compared.

Shared rules: scheme and host lowercased, IPv6 brackets preserved, default ports
normalized, credentials and unparseable values rejected. Matching remains exact
string equality after canonicalization — no wildcards, suffix matching or
relaxed host comparison. `Origin` is preferred when present, `Referer` is used
only when it is absent, and the both-absent policy is unchanged (permitted, as a
non-browser client cannot be carrying a victim's cookies).

Both the configured value and every incoming header flow through the same
`canonical_origin()` primitive, so the two sides cannot drift apart.
