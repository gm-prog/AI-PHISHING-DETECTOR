import os
from urllib.parse import urlsplit
from dotenv import load_dotenv
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError

load_dotenv()

LOCAL_ORIGINS = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000"

# ================= DATABASE CONFIGURATION CONTRACT =================
#
# Environment matrix:
#   development -> SQLite fallback allowed when DATABASE_URL is not supplied
#   test        -> SQLite fallback allowed when DATABASE_URL is not supplied
#   staging     -> explicit PostgreSQL DATABASE_URL required (fail closed)
#   production  -> explicit PostgreSQL DATABASE_URL required (fail closed)
#
# Production/staging MUST NEVER silently fall back to SQLite.

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SQLITE_PATH = os.path.join(BACKEND_DIR, "phishing_detector.db")
DEFAULT_SQLITE_URL = f"sqlite:///{DEFAULT_SQLITE_PATH}"

# One deliberate driver architecture: this project installs psycopg2
# (via psycopg2-binary) as its ONLY PostgreSQL DBAPI. Note that SQLAlchemy
# 2.1+ resolves the bare "postgresql://" dialect to psycopg 3 by default,
# which is NOT installed here; normalize_database_url() therefore rewrites
# PostgreSQL URLs to the explicit "postgresql+psycopg2://" spelling so the
# SQLAlchemy URL scheme always matches the installed driver. Both spellings
# below are accepted as *input*; the normalized form is what the engine uses.
SUPPORTED_POSTGRES_DRIVERNAMES = {"postgresql", "postgresql+psycopg2"}
SQLITE_FALLBACK_ENVIRONMENTS = {"development", "test"}


def normalize_database_url(raw_url: str) -> str:
    """
    Deterministically normalize a database URL.

    - Translates the legacy "postgres://" scheme (still emitted by some
      managed-database providers, e.g. Heroku/older Render databases) and
      the generic "postgresql://" scheme into the project's single
      deliberate driver spelling "postgresql+psycopg2://". This pins the
      installed psycopg2 DBAPI regardless of the SQLAlchemy default
      (SQLAlchemy 2.1+ otherwise resolves bare "postgresql://" to the
      uninstalled psycopg 3 driver).
    - Preserves username, password (including percent-encoded characters),
      hostname, port, database name, and every query/SSL parameter, because
      only the scheme token before "://" is ever rewritten.

    The returned value may contain credentials and MUST never be logged.
    """
    if raw_url is None:
        return ""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg2://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg2://" + url[len("postgresql://"):]
    return url


def validate_database_url(raw_url: str, environment: str) -> str:
    """
    Validate the DATABASE_URL contract for the given environment and return
    the normalized URL. Fails closed with RuntimeError on violations.

    Error messages intentionally never echo the raw URL or its password.
    """
    environment = (environment or "").lower()
    url = normalize_database_url(raw_url)

    if not url:
        if environment in SQLITE_FALLBACK_ENVIRONMENTS:
            # Deterministic local SQLite fallback for development/test only.
            return DEFAULT_SQLITE_URL
        raise RuntimeError(
            "DATABASE_URL must be explicitly configured in "
            f"{environment or 'production'}. Refusing to fall back to SQLite."
        )

    try:
        parsed = make_url(url)
    except (ArgumentError, ValueError) as exc:
        # Never include the raw URL (it may embed credentials).
        raise RuntimeError(
            "DATABASE_URL is malformed and cannot be parsed as a SQLAlchemy "
            "database URL. Check the configured value; it was not echoed "
            "here to avoid leaking credentials."
        ) from exc

    backend = parsed.get_backend_name()

    if environment in SQLITE_FALLBACK_ENVIRONMENTS:
        if backend == "sqlite":
            return url
        if parsed.drivername in SUPPORTED_POSTGRES_DRIVERNAMES:
            return url
        raise RuntimeError(
            f"DATABASE_URL scheme '{parsed.drivername}' is not supported. "
            "Supported schemes: sqlite (development/test only), "
            "postgresql, postgresql+psycopg2."
        )

    # staging / production: PostgreSQL only, fail closed.
    if backend == "sqlite":
        raise RuntimeError(
            f"DATABASE_URL must not point to SQLite in {environment}. "
            "Provision a PostgreSQL database and configure its URL."
        )
    if parsed.drivername not in SUPPORTED_POSTGRES_DRIVERNAMES:
        raise RuntimeError(
            f"DATABASE_URL scheme '{parsed.drivername}' is not supported in "
            f"{environment}. Use 'postgresql://' (psycopg2 driver)."
        )
    if not parsed.host:
        raise RuntimeError(
            f"DATABASE_URL is missing a hostname; it cannot be used to make "
            f"a reliable PostgreSQL connection in {environment}."
        )
    if not parsed.database:
        raise RuntimeError(
            f"DATABASE_URL is missing a database name; it cannot be used to "
            f"make a reliable PostgreSQL connection in {environment}."
        )
    return url


def resolve_database_url(environment: str | None = None, raw_url: str | None = None) -> str:
    """
    Resolve the effective database URL for the application:
    the validated DATABASE_URL when supplied, otherwise the deterministic
    SQLite fallback in development/test, otherwise fail closed.
    """
    env = (environment if environment is not None else os.getenv("ENVIRONMENT", "development")).lower()
    raw = raw_url if raw_url is not None else os.getenv("DATABASE_URL", "")
    return validate_database_url(raw, env)


def parse_allowed_origins(raw: str, production: bool = False) -> list[str]:
    origins = [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]
    if not origins:
        raise RuntimeError("ALLOWED_ORIGINS must contain at least one explicit origin.")

    for origin in origins:
        if origin == "*":
            raise RuntimeError("Wildcard CORS origins are not permitted.")
        parsed = urlsplit(origin)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise RuntimeError("ALLOWED_ORIGINS entries must be absolute http(s) origins.")
        if parsed.path not in {"", "/"} or parsed.query or parsed.fragment:
            raise RuntimeError("ALLOWED_ORIGINS entries must contain only scheme and host/port.")
        if production and parsed.hostname in {"localhost", "127.0.0.1", "::1"}:
            raise RuntimeError("Loopback CORS origins are not permitted in production.")

    return origins


class Settings:
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development").lower()
    DATABASE_URL: str = os.getenv("DATABASE_URL", "")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    VIRUSTOTAL_API_KEY: str = os.getenv("VIRUSTOTAL_API_KEY", "")
    GOOGLE_WEB_RISK_API_KEY: str = os.getenv("GOOGLE_WEB_RISK_API_KEY", "")
    ALLOWED_ORIGINS: str = os.getenv("ALLOWED_ORIGINS", LOCAL_ORIGINS)
    LLM_MAX_INPUT_CHARS: int = int(os.getenv("LLM_MAX_INPUT_CHARS", "12000"))
    MAX_REQUEST_BODY_BYTES: int = int(os.getenv("MAX_REQUEST_BODY_BYTES", "65536"))
    MAX_EXTRACTED_URLS: int = int(os.getenv("MAX_EXTRACTED_URLS", "25"))
    RATE_LIMIT_STORAGE_URI: str = os.getenv("RATE_LIMIT_STORAGE_URI", "memory://").strip()

    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

    AUTH_COOKIE_NAME: str = os.getenv("AUTH_COOKIE_NAME", "sentinel_session")
    CSRF_COOKIE_NAME: str = os.getenv("CSRF_COOKIE_NAME", "sentinel_csrf")
    GUEST_COOKIE_NAME: str = os.getenv("GUEST_COOKIE_NAME", "sentinel_guest")
    AUTH_COOKIE_SECURE: bool = os.getenv("AUTH_COOKIE_SECURE", "false").lower() == "true"
    AUTH_COOKIE_SAMESITE: str = os.getenv("AUTH_COOKIE_SAMESITE", "lax").lower()

    # ---- Same-origin API proxy authentication -----------------------------
    # The browser never talks to this service directly once the Vercel proxy is
    # in front of it. `SENTINEL_REQUIRE_PROXY_AUTH=1` makes the app accept only
    # requests that carry the shared secret Vercel injects server-side, so a
    # direct call to the public Render hostname is refused. It is opt-in and is
    # intended to be enabled ONLY on the isolated Preview backend.
    # Accepts the same truthy spellings as the frontend build guard
    # (`SENTINEL_REQUIRE_API_BASE_URL=1`), so operators do not have to remember a
    # different convention per service.
    SENTINEL_REQUIRE_PROXY_AUTH: bool = (
        os.getenv("SENTINEL_REQUIRE_PROXY_AUTH", "false").strip().lower()
        in {"1", "true", "yes", "on"}
    )
    SENTINEL_PROXY_SHARED_SECRET: str = os.getenv("SENTINEL_PROXY_SHARED_SECRET", "")

    # Exact frontend origin permitted on unsafe requests (defence in depth on top
    # of the double-submit CSRF token). Empty disables the check.
    SENTINEL_FRONTEND_ORIGIN: str = os.getenv("SENTINEL_FRONTEND_ORIGIN", "").strip()

    # ---- Client IP attribution behind the proxy ---------------------------
    # DISABLED by default and must remain disabled until an authorized Preview
    # proves how Vercel populates the forwarding headers for an external rewrite
    # (see docs/deployment.md). `request.client.host` is the only source used
    # while this is off, which is the pre-existing behaviour for every route.
    #
    # When enabled, forwarded values are honoured ONLY on requests that already
    # passed proxy authentication, so a direct caller cannot spoof them.
    SENTINEL_TRUST_PROXY_CLIENT_IP: bool = (
        os.getenv("SENTINEL_TRUST_PROXY_CLIENT_IP", "false").strip().lower()
        in {"1", "true", "yes", "on"}
    )

    # Comma-separated list of trusted Authentication-Results authserv-id hostnames/domains
    TRUSTED_AUTHSERV_IDS: str = os.getenv("TRUSTED_AUTHSERV_IDS", "")

    # Threat Intelligence Feed Ingestion Settings
    PHISHTANK_API_KEY: str = os.getenv("PHISHTANK_API_KEY", "")
    PHISHTANK_FEED_URL: str = os.getenv("PHISHTANK_FEED_URL", "http://data.phishtank.com/data/online-valid.json.bz2")
    OPENPHISH_FEED_URL: str = os.getenv("OPENPHISH_FEED_URL", "https://openphish.com/feed.txt")
    MISP_SERVER_URL: str = os.getenv("MISP_SERVER_URL", "")
    MISP_API_KEY: str = os.getenv("MISP_API_KEY", "")
    THREAT_FEED_MAX_RECORDS: int = int(os.getenv("THREAT_FEED_MAX_RECORDS", "10000"))
    THREAT_FEED_MAX_RESPONSE_BYTES: int = int(os.getenv("THREAT_FEED_MAX_RESPONSE_BYTES", "33554432"))  # 32MB max
    THREAT_FEED_MAX_DECOMPRESSED_BYTES: int = int(os.getenv("THREAT_FEED_MAX_DECOMPRESSED_BYTES", "67108864"))  # 64MB max decompressed
    THREAT_FEED_TIMEOUT_SECONDS: float = float(os.getenv("THREAT_FEED_TIMEOUT_SECONDS", "10.0"))
    THREAT_FEED_MAX_CONCURRENT_FETCHES: int = int(os.getenv("THREAT_FEED_MAX_CONCURRENT_FETCHES", "2"))

    HOST: str = os.getenv("HOST", "127.0.0.1")
    PORT: int = int(os.getenv("PORT", "8000"))

    @property
    def trusted_authserv_ids_set(self) -> set[str]:
        if not self.TRUSTED_AUTHSERV_IDS:
            return set()
        return {x.strip().lower() for x in self.TRUSTED_AUTHSERV_IDS.split(",") if x.strip()}


settings = Settings()

if settings.ENVIRONMENT not in {"development", "test", "staging", "production"}:
    raise RuntimeError("ENVIRONMENT must be one of: development, test, staging, production")

if settings.ENVIRONMENT == "production" and not os.getenv("ALLOWED_ORIGINS", "").strip():
    raise RuntimeError("ALLOWED_ORIGINS must be explicitly configured in production.")

if settings.ENVIRONMENT == "production" and not settings.RATE_LIMIT_STORAGE_URI.startswith(("redis://", "rediss://")):
    raise RuntimeError("RATE_LIMIT_STORAGE_URI must use Redis in production.")

# Fail closed at import time when the database configuration contract is
# violated (e.g. missing/blank/SQLite/unsupported DATABASE_URL in production).
DATABASE_URL_RESOLVED: str = validate_database_url(settings.DATABASE_URL, settings.ENVIRONMENT)

parse_allowed_origins(
    settings.ALLOWED_ORIGINS,
    production=settings.ENVIRONMENT == "production",
)

if settings.AUTH_COOKIE_SAMESITE not in {"lax", "strict", "none"}:
    raise RuntimeError("AUTH_COOKIE_SAMESITE must be one of: lax, strict, none")

if settings.AUTH_COOKIE_SAMESITE == "none" and not settings.AUTH_COOKIE_SECURE:
    raise RuntimeError("AUTH_COOKIE_SECURE must be true when AUTH_COOKIE_SAMESITE is none")

# Proxy authentication must fail closed: enabling it without a secret would make
# every request indistinguishable from an unauthenticated one.
if settings.SENTINEL_REQUIRE_PROXY_AUTH and not settings.SENTINEL_PROXY_SHARED_SECRET.strip():
    raise RuntimeError(
        "SENTINEL_PROXY_SHARED_SECRET must be set when SENTINEL_REQUIRE_PROXY_AUTH is enabled."
    )

if settings.SENTINEL_PROXY_SHARED_SECRET and len(settings.SENTINEL_PROXY_SHARED_SECRET) < 32:
    raise RuntimeError("SENTINEL_PROXY_SHARED_SECRET must be at least 32 characters.")

# Mirrors `validateProxySecret()` in frontend/scripts/api-upstream-origin.mjs.
# The secret is transmitted in an HTTP header, which cannot carry non-ASCII or
# control characters, so a secret outside printable ASCII can never authenticate
# a real proxy request. Rejecting it at startup turns a silent "every request is
# rejected" into an actionable build/rollout failure.
if settings.SENTINEL_PROXY_SHARED_SECRET and not all(
    "\x21" <= character <= "\x7e" for character in settings.SENTINEL_PROXY_SHARED_SECRET
):
    raise RuntimeError(
        "SENTINEL_PROXY_SHARED_SECRET must be printable ASCII without spaces. "
        "Generate one with `openssl rand -hex 32`."
    )

if settings.SENTINEL_TRUST_PROXY_CLIENT_IP and not settings.SENTINEL_REQUIRE_PROXY_AUTH:
    raise RuntimeError(
        "SENTINEL_TRUST_PROXY_CLIENT_IP requires SENTINEL_REQUIRE_PROXY_AUTH, because "
        "forwarded client IPs are only trustworthy on requests proven to come through the proxy."
    )

# Default ports are implied by the scheme and are never serialized by a browser
# in an `Origin` header. An operator writing `https://app.example.com:443` means
# exactly the same origin as `https://app.example.com`, so the explicit default
# is dropped during canonicalization. Non-default ports are significant and are
# always preserved.
DEFAULT_PORTS_BY_SCHEME = {"http": 80, "https": 443}


def authority_has_empty_port(netloc: str) -> bool:
    """True when the authority ends with a bare `:` and no port.

    `urlsplit()` reports `port=None` for both `https://host` and `https://host:`,
    so the parsed fields cannot distinguish "absent" from "present but empty".
    The authority text can: a trailing colon means the port delimiter was
    supplied with nothing after it. Works unchanged for bracketed IPv6
    (`[::1]:`) because the colon is outside the closing bracket.
    """
    return netloc.endswith(":")


def has_query_or_fragment_delimiter(raw_value: str) -> bool:
    """True when the input contains a `?` or `#` at all.

    `parsed.query` and `parsed.fragment` are empty strings both when the
    delimiter is absent and when it is present with an empty value, so
    `https://host?` and `https://host` were indistinguishable. Since neither
    character can legally appear in a scheme or a host, their mere presence
    means a query or fragment was explicitly supplied.
    """
    return "?" in raw_value or "#" in raw_value


def canonical_origin(
    scheme: str,
    hostname: str,
    port: int | None,
) -> str:
    """Build the canonical `scheme://host[:port]` string.

    Single source of truth for both the configured origin and every incoming
    `Origin`/`Referer` value, so the two can never drift apart.

    Rules:
      * scheme and hostname are lowercased (both are case-insensitive);
      * a port equal to the scheme's default is omitted;
      * a non-default port is appended verbatim;
      * IPv6 literals are re-wrapped in brackets, since `urlsplit().hostname`
        strips them and an unbracketed literal is not a valid authority.
    """
    scheme = scheme.lower()
    host = hostname.lower()
    if ":" in host:
        host = f"[{host}]"
    if port is not None and port != DEFAULT_PORTS_BY_SCHEME.get(scheme):
        host = f"{host}:{port}"
    return f"{scheme}://{host}"


def normalize_frontend_origin(raw_value: str) -> str:
    """Return the canonical bare origin for `SENTINEL_FRONTEND_ORIGIN`.

    Policy: accept exactly one optional trailing slash and normalize it away.

    Browsers serialize `Origin` without a trailing slash, so an operator who sets
    `https://app.example.com/` would otherwise configure a value that can never
    match and every unsafe request would be rejected. Rejecting the slash
    outright would be safe but hostile; normalizing it keeps the comparison
    exact while accepting the obvious intent.

    Everything else that is not a bare origin is a hard startup error:
    credentials, any path other than "" or "/", query strings, fragments,
    non-http(s) schemes, malformed or out-of-range ports, and unparseable
    values. A port equal to the scheme default is normalized away so that
    `https://app.example.com:443` and `https://app.example.com` are the same
    configured origin.
    """
    value = (raw_value or "").strip()
    if not value:
        return ""

    try:
        parsed = urlsplit(value)
    except ValueError as error:
        raise RuntimeError(
            "SENTINEL_FRONTEND_ORIGIN is not a parseable URL. "
            "Use a bare http(s) origin, e.g. https://app.example.com"
        ) from error

    if parsed.scheme.lower() not in DEFAULT_PORTS_BY_SCHEME:
        raise RuntimeError(
            "SENTINEL_FRONTEND_ORIGIN must use the http or https scheme, "
            "e.g. https://app.example.com"
        )
    if "@" in parsed.netloc or parsed.username is not None or parsed.password is not None:
        raise RuntimeError(
            "SENTINEL_FRONTEND_ORIGIN must not contain embedded credentials."
        )
    if not parsed.hostname:
        raise RuntimeError(
            "SENTINEL_FRONTEND_ORIGIN must include a hostname, e.g. https://app.example.com"
        )
    if parsed.hostname != parsed.hostname.strip():
        raise RuntimeError(
            "SENTINEL_FRONTEND_ORIGIN hostname must not contain whitespace."
        )
    if parsed.path not in {"", "/"}:
        raise RuntimeError(
            "SENTINEL_FRONTEND_ORIGIN must not contain a path. "
            "Use a bare origin, e.g. https://app.example.com"
        )
    if has_query_or_fragment_delimiter(value):
        # Catches an explicitly empty delimiter such as `https://host?`, which
        # leaves `parsed.query` empty and would otherwise pass.
        raise RuntimeError(
            "SENTINEL_FRONTEND_ORIGIN must not contain a query string or fragment."
        )
    if authority_has_empty_port(parsed.netloc):
        raise RuntimeError(
            "SENTINEL_FRONTEND_ORIGIN has an empty port. Remove the trailing "
            "colon, e.g. https://app.example.com"
        )

    try:
        port = parsed.port
    except ValueError as error:
        raise RuntimeError(
            "SENTINEL_FRONTEND_ORIGIN has a malformed or out-of-range port."
        ) from error

    return canonical_origin(parsed.scheme, parsed.hostname, port)


settings.SENTINEL_FRONTEND_ORIGIN = normalize_frontend_origin(
    settings.SENTINEL_FRONTEND_ORIGIN
)
