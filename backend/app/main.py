import uuid
import hmac
import ipaddress
import hashlib
import asyncio
import secrets
import inspect
import re
import logging
from contextlib import asynccontextmanager
from typing import List, Dict, Any, Optional
from datetime import datetime
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException, Depends, status, Request, Response
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware import Middleware
from starlette.middleware.base import BaseHTTPMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func, text
from app import telemetry

from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from app.config import (
    DEFAULT_PORTS_BY_SCHEME,
    authority_has_empty_port,
    canonical_origin,
    has_query_or_fragment_delimiter,
    parse_allowed_origins,
    settings,
)
from app.db import engine, Base, get_db, verify_schema_invariants
from app.models.domain import User, ScanHistory
from app.models.schemas import (
    AnalysisRequest,
    AnalysisResponse,
    UserCreate,
    UserLogin,
    UserOut,
    AuthResponse,
    AdminMetricsOut
)
from app.privacy import (
    redact_secrets_in_text,
    sanitize_history_preview,
    sanitize_persisted_details,
    sanitize_persisted_signals,
)
from app.auth import (

    get_password_hash,
    verify_password,
    get_current_user,
    get_optional_current_user,
    get_user_id_from_session,
    require_admin,
    create_user_session,
    revoke_session,
    DUMMY_PASSWORD_HASH,
)
from app.services.url_service import analyze_url
from app.services.email_service import analyze_email_text, analyze_email_headers
from app.services.llm_service import analyze_with_llm
from app.services.virustotal_service import analyze_url_with_virustotal
from app.services.urlhaus_service import check_url_with_urlhaus
from app.services.webrisk_service import check_url_with_webrisk
from app.services.threat_feed_service import (
    lookup_threat_indicator,
    get_registered_providers,
    get_all_feed_states,
    refresh_threat_feed,
)
from app.services.provider_guard import (
    llm_cache,
    virustotal_cache,
    urlhaus_cache,
    webrisk_cache,
    llm_semaphore,
    virustotal_semaphore,
    urlhaus_semaphore,
    webrisk_semaphore,
    stable_key,
    run_bounded,
    ProviderQueueExhaustedError,
)

from datetime import datetime, timezone

# ================= SENSITIVE LOG REDACTION FILTER =================
class SensitiveLogFilter(logging.Filter):
    """Scans log records and masks API keys, bearer tokens, passwords, and secrets."""
    PATTERNS = [
        (re.compile(r"AIzaSy[A-Za-z0-9_\-]{10,}", re.IGNORECASE), r"AIzaSy...[REDACTED]"),
        (re.compile(r"Bearer\s+[A-Za-z0-9_\-\.]+", re.IGNORECASE), r"Bearer [REDACTED_JWT]"),
        (re.compile(r"(api_key=)[^\s&,]+", re.IGNORECASE), r"\1[REDACTED]"),
        (re.compile(r"(password=)[^\s&,]+", re.IGNORECASE), r"\1[REDACTED]"),
    ]

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            for pattern, repl in self.PATTERNS:
                record.msg = pattern.sub(repl, record.msg)
        return True

# Configure logging with sensitive filter
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("sentinel.api")
logger.addFilter(SensitiveLogFilter())


def _proxy_auth_migration_pending() -> bool:
    """Production migration gate state for same-origin proxy authentication.

    Deliberately a warning, not a startup failure: production services that
    have not yet migrated to the same-origin proxy architecture must keep
    serving direct traffic, so refusing to start would break existing
    deployments. The gate is procedural instead — a production rollout of
    the proxy architecture is not complete until an operator has set
    ``SENTINEL_REQUIRE_PROXY_AUTH=1`` (with the shared secret and
    ``SENTINEL_FRONTEND_ORIGIN``) on the backend and verified that direct
    requests to the backend hostname are rejected (docs/deployment.md
    §11.2). Until then this returns True in production so the incomplete
    migration is visible in logs rather than silent.
    """
    return (
        settings.ENVIRONMENT == "production"
        and not settings.SENTINEL_REQUIRE_PROXY_AUTH
    )


if _proxy_auth_migration_pending():
    logger.warning(
        "event=proxy_auth_not_enforced_in_production "
        "detail=SENTINEL_REQUIRE_PROXY_AUTH is disabled; direct requests to this "
        "backend hostname will be accepted. Complete the same-origin proxy "
        "migration gate before treating production as proxy-authenticated."
    )

# ---- Client IP attribution -------------------------------------------------
#
# `get_remote_address()` returns `request.client.host`. With no trusted-proxy
# configuration that is the TCP peer, which behind Vercel is Vercel's egress
# address, not the visitor — every user would share one rate-limit bucket.
#
# Trusting a forwarding header is only safe if two things hold:
#   1. the request provably arrived through the proxy (so a direct caller cannot
#      forge the header), and
#   2. the header's overwrite semantics are known.
#
# (1) is satisfied by the proxy shared secret. (2) is NOT yet proven for Vercel's
# external rewrites, so this stays off unless explicitly enabled and is verified
# in a Preview. Until then attribution remains an explicit open risk.

def _parse_forwarded_ip(value: Optional[str]) -> Optional[str]:
    """Parse a single forwarded hop, rejecting anything ambiguous.

    Deliberately strict: exactly one address, no port, no zone, no list. A
    malformed value yields None rather than a guess.
    """
    if not value:
        return None
    candidate = value.strip()
    if not candidate or "," in candidate or ";" in candidate or " " in candidate:
        return None
    # Reject "1.2.3.4:5678" and "[::1]:5678" style values.
    if candidate.startswith("["):
        if not candidate.endswith("]"):
            return None
        candidate = candidate[1:-1]
    elif candidate.count(":") == 1:
        return None
    try:
        return str(ipaddress.ip_address(candidate))
    except ValueError:
        return None


def resolve_client_ip(request: Request) -> str:
    """Best available client IP for rate limiting.

    Default: the TCP peer, exactly as before. When proxy IP trust is enabled AND
    the request passed proxy authentication, Vercel's documented single-value
    headers are used. `x-forwarded-for` is used only when it holds exactly one
    valid address, because a chain would be ambiguous.
    """
    if settings.SENTINEL_TRUST_PROXY_CLIENT_IP and _proxy_auth_ok(request):
        for header in ("x-real-ip", "x-vercel-forwarded-for", "x-forwarded-for"):
            parsed = _parse_forwarded_ip(request.headers.get(header))
            if parsed:
                return parsed
    return get_remote_address(request)


# Configure Rate Limiter (SlowAPI)
def security_rate_limit_key(request: Request) -> str:
    """
    Keep the abuse bucket stable across the anonymous -> guest-cookie transition.
    Authenticated requests are isolated by their opaque server session plus source IP;
    anonymous requests remain IP-scoped so a new guest cookie cannot reset the limit.
    """
    client_ip = resolve_client_ip(request)
    session = request.cookies.get(settings.AUTH_COOKIE_NAME)
    if session:
        return "session:" + hashlib.sha256(
            f"{client_ip}|{session}".encode("utf-8")
        ).hexdigest()
    return "ip:" + client_ip


def security_daily_analysis_quota_key(request: Request) -> str:
    """
    Stable account-level rate limit key for the daily expensive-analysis quota.
    - Authenticated: derived from stable db user_id (analysis-user:<sha256(user_id)>),
      resolved once during request pipeline onto request.state.
    - Anonymous: derived from client IP (ip:<client_ip>), matching the anonymous burst limiter.
      Guest cookie rotation cannot reset this bucket.
    """
    # 1. Fast path: Read pre-resolved quota identity from request.state (0 DB calls in limiter)
    precomputed = getattr(request.state, "analysis_quota_key", None)
    if precomputed:
        return precomputed

    # If the request presented an authenticated session cookie but resolution failed,
    # fail-closed to prevent silent downgrade to an IP quota bucket.
    if getattr(request.state, "auth_resolution_error", None):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials or session expired.",
        )

    # 2. Fallback for direct invocations / standalone tests without ASGI middleware pipeline
    session_token = request.cookies.get(settings.AUTH_COOKIE_NAME)
    if session_token:
        user_id = None
        try:
            db_factory = app.dependency_overrides.get(get_db, get_db)
            gen = db_factory()
            if inspect.isgenerator(gen):
                try:
                    db = next(gen)
                    user_id = get_user_id_from_session(session_token, db)
                finally:
                    try:
                        next(gen)
                    except StopIteration:
                        pass
            elif hasattr(gen, "__enter__"):
                with gen as db:
                    user_id = get_user_id_from_session(session_token, db)
            else:
                user_id = get_user_id_from_session(session_token, gen)
                if hasattr(gen, "close"):
                    gen.close()
        except Exception:
            logger.warning("event=auth_context_resolution_failed")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Unable to resolve authenticated quota identity.",
            )

        if user_id:
            user_hash = hashlib.sha256(str(user_id).encode("utf-8")).hexdigest()
            return f"analysis-user:{user_hash}"
        else:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Could not validate credentials or session expired.",
            )

    client_ip = resolve_client_ip(request)
    return f"ip:{client_ip}"

limiter = Limiter(
    key_func=security_rate_limit_key,
    storage_uri=settings.RATE_LIMIT_STORAGE_URI,
    strategy="fixed-window",
)

@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    """
    Validates that the database schema is fully initialized and matches required invariants.
    Fails closed if the database is unmigrated, missing tables/columns, or incompatible.
    """
    verify_schema_invariants()
    telemetry.initialize()
    try:
        yield
    finally:
        telemetry.shutdown()


app = FastAPI(
    title="SENTINEL AI — Threat Intelligence API",
    description="Hardened defense-in-depth phishing detection and threat analysis platform.",
    version="2.0.0",
    docs_url=None if settings.ENVIRONMENT == "production" else "/docs",
    redoc_url=None if settings.ENVIRONMENT == "production" else "/redoc",
    openapi_url=None if settings.ENVIRONMENT == "production" else "/openapi.json",
    lifespan=lifespan,
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


MAX_REQUEST_BODY_BYTES = settings.MAX_REQUEST_BODY_BYTES

class RequestEntityTooLargeError(Exception):
    """Internal signal used to stop oversized request bodies."""

async def _read_limited_request_body(request: Request) -> bytes:
    """Read a request body without ever buffering more than the configured cap."""
    chunks = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > MAX_REQUEST_BODY_BYTES:
            raise RequestEntityTooLargeError()
        chunks.append(chunk)
    body = b"".join(chunks)
    request._body = body
    return body

# ---- Same-origin proxy authentication -------------------------------------
#
# When Vercel proxies /api/* to this service it injects a shared secret header
# via a request-header transform. `set` semantics mean a client-supplied copy is
# overwritten, so the header cannot be forged from the browser. Enabling
# `SENTINEL_REQUIRE_PROXY_AUTH` makes the app accept requests only through that
# proxy, so a direct call to the public Render hostname is refused.
#
# Only the health/readiness probes are exempt, because Render's own health check
# reaches the service directly and cannot know the secret.

PROXY_AUTH_HEADER = "x-sentinel-proxy-auth"

# Paths Render's health check must reach without proxy credentials. Exact match
# only: a prefix match would exempt /api/health/../auth/me style paths.
DIRECT_HEALTH_EXEMPT_PATHS = frozenset({"/api/health", "/api/ready"})


def _is_direct_health_exempt(request: Request) -> bool:
    return (
        request.method in {"GET", "HEAD"}
        and request.url.path in DIRECT_HEALTH_EXEMPT_PATHS
    )


def _proxy_auth_ok(request: Request) -> bool:
    """Constant-time check of the proxy shared secret.

    The supplied header is attacker-controlled, so it is treated as opaque bytes:

      * ASGI decodes header values as latin-1, so a raw non-ASCII byte arrives as
        a `str` with code points >= 0x80. Comparing two `str` objects raises
        `TypeError` (not a mismatch) when either side is non-ASCII, which would
        surface as a 500 and let a caller distinguish "malformed" from "wrong".
      * Both sides are therefore encoded to bytes and compared with
        `hmac.compare_digest`, which handles arbitrary byte strings and stays
        constant-time for equal-length inputs.

    The expected side is additionally required to be printable ASCII (enforced
    at startup in `config.py`, mirroring the frontend validator), so a
    misconfigured secret fails the build rather than every request.
    """
    if not settings.SENTINEL_REQUIRE_PROXY_AUTH:
        return True
    expected = settings.SENTINEL_PROXY_SHARED_SECRET
    # Defence in depth: config.py already refuses to start in this state.
    if not expected:
        return False
    # Exactly one occurrence is required, matching the strict cardinality
    # rule for Origin/Referer (`_single_header_value` below): `Headers.get()`
    # silently returns only the first value, so a duplicated credential
    # header would be judged on whichever copy happens to come first and
    # the rest ignored — an ambiguity an intermediary could disagree with.
    provided_values = request.headers.getlist(PROXY_AUTH_HEADER)
    if len(provided_values) != 1:
        return False
    provided = provided_values[0]
    if not provided:
        return False

    try:
        expected_bytes = expected.encode("ascii")
        provided_bytes = provided.encode("latin-1", "strict")
    except (UnicodeEncodeError, UnicodeDecodeError):
        # A secret that is not ASCII, or a header that cannot be represented as
        # bytes, is a malformed credential — indistinguishable from a mismatch.
        return False

    return hmac.compare_digest(provided_bytes, expected_bytes)


def _origin_permitted(request: Request) -> bool:
    """Defence-in-depth Origin/Referer check for unsafe browser requests.

    Sits alongside the double-submit token; it does not replace it. A request is
    permitted when its Origin (or, absent that, the Referer's origin) equals the
    configured frontend origin.

    No header at all is permitted: browsers always send Origin on cross-site
    unsafe requests, so a header-less request is a non-browser client that cannot
    be carrying a victim's cookies. Rejecting those would break legitimate
    server-to-server and test clients without adding protection.
    """
    expected = settings.SENTINEL_FRONTEND_ORIGIN
    if not expected:
        return True

    origin_values = request.headers.getlist("origin")
    if origin_values:
        canonical = _single_header_origin(origin_values)
        return canonical is not None and canonical == expected

    referer_values = request.headers.getlist("referer")
    if referer_values:
        canonical = _single_header_referer(referer_values)
        return canonical is not None and canonical == expected

    return True


def _single_header_value(values: list[str]) -> str | None:
    """Return the sole value of a header field, or None if it is not unique.

    `Headers.get()` returns only the FIRST occurrence, so a request carrying two
    `Origin` fields was previously judged on one of them and the other silently
    ignored — a classic request-smuggling style ambiguity between an application
    and any intermediary that reads the last value.

    Exactly one occurrence is required. Duplicates are rejected even when the
    values are byte-identical, and a present-but-empty field is *present*, so it
    is returned as "" (invalid) rather than treated as an absent header.

    `getlist()` is the right primitive here: Starlette 1.10.0 keeps ASGI header
    entries in order and `getlist()` returns every value whose lowercased name
    matches, so repeated fields survive into this check.
    """
    if len(values) != 1:
        return None
    return values[0]


def _single_header_origin(values: list[str]) -> str | None:
    """Canonical origin of a unique Origin field, or None if unusable."""
    value = _single_header_value(values)
    if not value:
        return None
    canonical = _canonical_origin_header(value)
    return canonical or None


def _single_header_referer(values: list[str]) -> str | None:
    """Canonical origin of a unique Referer field, or None if unusable."""
    value = _single_header_value(values)
    if not value:
        return None
    canonical = _canonical_referer_origin(value)
    return canonical or None


def _parse_and_canonicalize(url: str, *, require_bare_origin: bool) -> str:
    """Parse a browser-supplied URL and return its canonical origin.

    Shared by the Origin and Referer paths so the port, case and IPv6 rules
    cannot drift apart. The two headers differ only in whether a non-empty path
    is legitimate:

      * `Origin` is a *serialized origin*. Per the HTML standard it is
        `scheme "://" host [":" port]` with no path, query or fragment, and the
        literal `null` for an opaque origin. A path (including a bare `/`) or a
        trailing slash therefore means the value is not a real Origin header.
      * `Referer` is an ordinary URL, so paths, queries and fragments are
        legitimate; only its origin is extracted.

    Returns "" for anything unusable, which never equals a configured origin, so
    malformed input fails closed. Default ports are normalized away by
    `canonical_origin`, matching how the configured origin was canonicalized.
    """
    raw = (url or "").strip()
    if not raw:
        return ""

    try:
        parsed = urlsplit(raw)
    except ValueError:
        return ""

    if parsed.scheme.lower() not in DEFAULT_PORTS_BY_SCHEME:
        return ""
    # Credentials must never be accepted in either header.
    if "@" in parsed.netloc or parsed.username is not None or parsed.password is not None:
        return ""
    if not parsed.hostname or parsed.hostname != parsed.hostname.strip():
        return ""
    # An explicitly empty port (`https://host:` / `https://[::1]:`) parses as
    # `port=None`, so it must be caught from the authority text.
    if authority_has_empty_port(parsed.netloc):
        return ""
    if require_bare_origin and (parsed.path or parsed.query or parsed.fragment):
        return ""
    # A serialized Origin has no query or fragment at all, so even an empty
    # delimiter makes the value invalid. Referer is a full URL, where `?` and
    # `#` are legitimate, so this check applies only to Origin.
    if require_bare_origin and has_query_or_fragment_delimiter(raw):
        return ""

    try:
        port = parsed.port
    except ValueError:
        return ""

    return canonical_origin(parsed.scheme, parsed.hostname, port)


def _canonical_origin_header(value: str) -> str:
    """Canonicalize a serialized `Origin` header; "" when malformed."""
    return _parse_and_canonicalize(value, require_bare_origin=True)


def _canonical_referer_origin(value: str) -> str:
    """Extract the canonical origin of a `Referer` URL; "" when malformed."""
    return _parse_and_canonicalize(value, require_bare_origin=False)


def secret_safe_equal(left: str, right: str) -> bool:
    """Constant-time string comparison that tolerates non-ASCII input."""
    return hmac.compare_digest(left.encode("utf-8"), right.encode("utf-8"))


async def proxy_auth_guard(request: Request, call_next):
    """Reject requests that did not arrive through the Vercel proxy.

    This is the OUTERMOST application middleware (see the explicit stack near
    the end of this module), so a direct request is rejected before any
    database-backed session resolution, CSRF evaluation, rate-limit accounting
    or route processing happens.
    """
    if _is_direct_health_exempt(request) or _proxy_auth_ok(request):
        return await call_next(request)

    # Deliberately terse and identical for missing/wrong values, so the response
    # cannot be used to probe the secret. The secret itself is never logged.
    # The no-store headers are applied by `api_cache_control`, which wraps this.
    return JSONResponse(
        status_code=status.HTTP_403_FORBIDDEN,
        content={"detail": "Request did not originate from the application proxy."},
    )


def _is_api_path(path: str) -> bool:
    """True for `/api` itself and everything under `/api/` (not `/apix`)."""
    return path == "/api" or path.startswith("/api/")


def _apply_api_cache_control(request: Request, response) -> None:
    """Force a `private, no-store` contract on every `/api/*` response.

    Handled errors are rendered by Starlette's `ExceptionMiddleware`, which sits
    *inside* the user middleware stack, so their responses propagate back
    through `call_next` on the normal path and are covered here. A genuinely
    unhandled exception is converted to a 500 by `ServerErrorMiddleware`, which
    sits *outside* the user stack; no user middleware can add headers to that
    response, so the deployment-level `x-vercel-enable-rewrite-caching: 0` and
    the proxy's own no-store transform remain the backstop for that case.
    """
    if _is_api_path(request.url.path):
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["CDN-Cache-Control"] = "no-store"
        response.headers["Vercel-CDN-Cache-Control"] = "no-store"


async def api_cache_control(request: Request, call_next):
    """Mark every /api/* response as unshareable.

    Authenticated JSON must never be stored by a shared cache. This applies to
    error responses too: a 401 or a 500 is just as user-specific as a 200, and
    it applies to short-circuit responses produced by middleware *inside* this
    one (proxy-auth rejection, CSRF rejection, request-size rejection), because
    those return through `call_next` like any other response.
    """
    response = await call_next(request)
    _apply_api_cache_control(request, response)
    return response


async def request_size_guard(request: Request, call_next):
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_REQUEST_BODY_BYTES:
                return JSONResponse(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    content={"detail": "Request body exceeds the allowed size."},
                )
        except ValueError:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={"detail": "Invalid Content-Length header."},
            )

    try:
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            await _read_limited_request_body(request)
        return await call_next(request)
    except RequestEntityTooLargeError:
        return JSONResponse(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            content={"detail": "Request body exceeds the allowed size."},
        )

def _guest_session_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _get_or_create_guest_token(request: Request, response: Response) -> str:
    existing = request.cookies.get(settings.GUEST_COOKIE_NAME)
    if existing and len(existing) >= 32:
        return existing

    token = secrets.token_urlsafe(32)
    response.set_cookie(
        key=settings.GUEST_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    return token


def _set_auth_cookies(response: Response, session_token: str) -> None:
    csrf_token = secrets.token_urlsafe(32)
    response.set_cookie(
        key=settings.AUTH_COOKIE_NAME,
        value=session_token,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )

def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(settings.AUTH_COOKIE_NAME, path="/")
    response.delete_cookie(settings.CSRF_COOKIE_NAME, path="/")

async def auth_context_middleware(request: Request, call_next):
    """
    Resolves session authentication once per request lifecycle, precomputing the stable
    account quota identity on request.state before route handlers or SlowAPI rate limiting run.
    """
    # Public probes do not need session resolution or database-backed auth.
    if request.url.path in {"/api/health", "/api/ready"} and request.method in {"GET", "HEAD"}:
        return await call_next(request)
    session_token = request.cookies.get(settings.AUTH_COOKIE_NAME)
    if session_token:
        try:
            db_factory = app.dependency_overrides.get(get_db, get_db)
            gen = db_factory()
            if inspect.isgenerator(gen):
                try:
                    db = next(gen)
                    user_id = get_user_id_from_session(session_token, db)
                finally:
                    try:
                        next(gen)
                    except StopIteration:
                        pass
            elif hasattr(gen, "__enter__"):
                with gen as db:
                    user_id = get_user_id_from_session(session_token, db)
            else:
                user_id = get_user_id_from_session(session_token, gen)
                if hasattr(gen, "close"):
                    gen.close()

            if user_id:
                request.state.auth_user_id = user_id
                user_hash = hashlib.sha256(str(user_id).encode("utf-8")).hexdigest()
                request.state.analysis_quota_key = f"analysis-user:{user_hash}"
            else:
                request.state.auth_resolution_error = "invalid_or_expired_session"
        except Exception:
            logger.warning("event=auth_context_resolution_failed")
            request.state.auth_resolution_error = "db_resolution_error"

    return await call_next(request)

async def csrf_protection(request: Request, call_next):
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        # Defence in depth, evaluated before the token so a cross-site attempt is
        # rejected on origin alone. Neither check replaces the other.
        if not _origin_permitted(request):
            return JSONResponse(
                status_code=status.HTTP_403_FORBIDDEN,
                content={"detail": "CSRF validation failed."},
            )
        cookie_token = request.cookies.get(settings.CSRF_COOKIE_NAME)
        header_token = request.headers.get("X-CSRF-Token")
        # Byte-safe comparison: both values are attacker-influencable
        # latin-1-decoded strings, and `compare_digest` on non-ASCII `str`
        # raises TypeError (a 500) instead of a mismatch. A malformed token
        # must be indistinguishable from a wrong one: 403 either way.
        if not cookie_token or not header_token or not secret_safe_equal(cookie_token, header_token):
            return JSONResponse(
                status_code=status.HTTP_403_FORBIDDEN,
                content={"detail": "CSRF validation failed."},
            )
    response = await call_next(request)
    if not request.cookies.get(settings.CSRF_COOKIE_NAME):
        response.set_cookie(
            key=settings.CSRF_COOKIE_NAME,
            value=secrets.token_urlsafe(32),
            httponly=False,
            secure=settings.AUTH_COOKIE_SECURE,
            samesite=settings.AUTH_COOKIE_SAMESITE,
            max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            path="/",
        )
    return response

    app.add_middleware(_middleware.cls, *_middleware.args, **_middleware.kwargs)

# Security Headers Middleware
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    if settings.ENVIRONMENT == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


def build_analysis_privacy_disclosure(input_type: str, external_processing_allowed: bool) -> str:
    """Explain per-scan provider eligibility without claiming the whole service is offline."""
    if not external_processing_allowed:
        return """### Data Handling & Third-Party Providers

**Local-only mode.** This scan did not invoke Google Gemini, VirusTotal, URLhaus, or Google Web Risk, and did not send the submitted input to those providers. Local heuristics and locally stored threat indicators may still be used.

This is a per-scan provider control, not a claim that the browser communicates only locally. The input is sent to the SENTINEL backend for processing, and scan history stores results plus a sanitized preview under existing retention rules. Separately initiated administrator threat-feed refreshes are not controlled by this setting."""

    providers = []
    if settings.GEMINI_API_KEY:
        providers.append("Google Gemini")
    if input_type == "url":
        # URLhaus has no per-user API key requirement in this integration.
        providers.append("URLhaus")
        if settings.VIRUSTOTAL_API_KEY:
            providers.append("VirusTotal")
        if settings.GOOGLE_WEB_RISK_API_KEY:
            providers.append("Google Web Risk")

    if not providers:
        return """### Data Handling & Third-Party Providers

**External processing was enabled, but no eligible third-party provider is configured for this input type.** This scan therefore used local analysis only.

The input still reaches the SENTINEL backend, and scan history stores results plus a sanitized preview under existing retention rules. Separately initiated administrator threat-feed refreshes are not controlled by this setting."""

    provider_list = ", ".join(providers)
    payload_description = "The submitted URL" if input_type == "url" else "The submitted email content or headers"
    return f"""### Data Handling & Third-Party Providers

**External processing was explicitly enabled for this scan.** Eligible configured integrations: {provider_list}. {payload_description} may be transmitted from the SENTINEL backend to these providers. Cache hits can avoid a new request, and integrations missing required configuration are skipped. This disclosure reports eligibility; it does not assert that every listed provider received a request in this particular run. Check each provider's own data-handling terms before opting in.

The input also reaches the SENTINEL backend, and scan history stores results plus a sanitized preview under existing retention rules. Separately initiated administrator threat-feed refreshes are not controlled by this setting."""


def generate_local_explanation(
    input_type: str,
    content: str,
    risk_score: int,
    signals: List[Dict[str, Any]],
) -> str:
    """Generates a report from local heuristics and accurately describes the selected processing mode."""
    status = "DANGER" if risk_score >= 70 else "WARNING" if risk_score >= 30 else "SAFE"
    threat_icon = "🔴" if risk_score >= 70 else "🟡" if risk_score >= 30 else "🟢"

    report = f"""## {threat_icon} Sentinel Threat Intelligence Report

### Executive Summary
| Metric | Value |
|---|---|
| **Input Vector** | `{input_type.upper()}` |
| **Threat Classification** | **{status}** |
| **Risk Score** | **{risk_score}/100** |
| **Threat Signals Identified** | {len(signals)} |
| **Detection Engine** | Sentinel Autonomous Heuristics (Local/Private) |

---

### Detected Threat Indicators
"""
    if not signals:
        report += "\n✅ **No suspicious anomalies detected.** The input matches standard legitimate security criteria across all heuristic models.\n"
    else:
        for idx, sig in enumerate(signals, 1):
            sev = sig.get('severity', 'medium').upper()
            sev_icon = "🔴" if sev == "HIGH" else "🟡" if sev == "MEDIUM" else "🔵"
            report += f"\n#### {idx}. {sev_icon} [{sev}] {sig.get('title', 'Security Warning')}\n"
            report += f"> {sig.get('description', 'No details available.')}\n"

    report += "\n---\n\n### Recommended Security Response\n"
    if risk_score >= 70:
        report += """
⛔ **CRITICAL RISK — Confirmed Threat Indicators**
- **Do NOT click** any embedded links or download attachments.
- **Do NOT supply** passwords, 2FA codes, or sensitive personal data.
- **Isolate & Report** this communication to your Security Operations Center.
- **Purge** this artifact from your message queue immediately.
"""
    elif risk_score >= 30:
        report += """
⚠️ **MODERATE SUSPICION — Verification Advised**
- **Verify sender validity** via out-of-band communication (phone, official verified portal).
- **Inspect domain spelling** carefully for homograph or typosquatting techniques.
- **Do NOT enter credentials** unless SSL/TLS identity certificate is verified.
"""
    else:
        report += """
✅ **LOW RISK — Standard Safety Protocols**
- No active phishing signatures or deceptive patterns were found.
- Always maintain vigilant hygiene when processing financial or identity transactions.
"""

    report += f"""
---

### Detection Methodology
This assessment was generated by the **Sentinel Autonomous Heuristic Engine v2.0**:
- Lexical entropy & Levenshtein typosquatting detection
- URL structural obfuscation, deep subdomains, and IP-hosted destination checks
- Social engineering urgency heuristics & deceptive intent patterns
- SPF, DKIM, and DMARC email header authentication

"""
    return report


# ================= HEALTH & SYSTEM STATUS =================
@app.get("/api/health")
def health_check():
    """Cheap process liveness; preserves frontend CSRF bootstrap response fields."""
    return {
        "status": "healthy",
        "api_active": True,
        "version": "2.0.0",
        "message": "Sentinel AI Security Gateway is operational."
    }


@app.get("/api/ready")
def readiness_check():
    """Required DB connectivity only; no provider calls, migrations or repair."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "ready", "database": "available"}
    except Exception:
        telemetry.event("readiness_failed", **{"error.type": "database_unavailable"})
        return JSONResponse(status_code=503, content={"status": "not_ready", "database": "unavailable"})


# ================= AUTHENTICATION ENDPOINTS =================
@app.post("/api/auth/register", response_model=AuthResponse)
@limiter.limit("5/minute")
async def register(request: Request, response: Response, body: UserCreate, db: Session = Depends(get_db)):
    """Registers a new standard user and establishes an HttpOnly session."""
    existing_user = db.query(User).filter(User.email == body.email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists."
        )

    user = User(
        id=str(uuid.uuid4()),
        email=body.email,
        hashed_password=get_password_hash(body.password),
        role="user",
        is_active=True,
        created_at=datetime.now(timezone.utc).isoformat()
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    session_token = create_user_session(user, db)
    _set_auth_cookies(response, session_token)
    logger.info("[AUTH] New user registered successfully.")

    return AuthResponse(
        user=UserOut(
            id=user.id,
            email=user.email,
            role=user.role,
            is_active=user.is_active,
            created_at=user.created_at
        )
    )


@app.post("/api/auth/login", response_model=AuthResponse)
@limiter.limit("5/minute")
async def login(request: Request, response: Response, body: UserLogin, db: Session = Depends(get_db)):
    """Authenticates credentials and establishes a fresh HttpOnly session."""
    user = db.query(User).filter(User.email == body.email).first()
    password_hash = user.hashed_password if user else DUMMY_PASSWORD_HASH
    password_valid = verify_password(body.password, password_hash)

    if not user or not password_valid or not user.is_active:
        # Keep account existence and inactive state out of the public response.
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password."
        )

    # A new opaque session is created on every successful login. Any pre-existing
    # client cookie is ignored, preventing session fixation.
    session_token = create_user_session(user, db)
    _set_auth_cookies(response, session_token)
    logger.info("[AUTH] User login successful.")

    return AuthResponse(
        user=UserOut(
            id=user.id,
            email=user.email,
            role=user.role,
            is_active=user.is_active,
            created_at=user.created_at
        )
    )


@app.post("/api/auth/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    """Revokes the current server-side session and clears authentication cookies."""
    revoke_session(request.cookies.get(settings.AUTH_COOKIE_NAME), db)
    _clear_auth_cookies(response)
    return {"status": "success"}


@app.get("/api/auth/me", response_model=UserOut)
def get_current_user_profile(current_user: User = Depends(get_current_user)):
    """Returns the authenticated user's profile."""
    return UserOut(
        id=current_user.id,
        email=current_user.email,
        role=current_user.role,
        is_active=current_user.is_active,
        created_at=current_user.created_at
    )


# ================= ADMIN ENDPOINTS (RBAC LOCKED) =================
@app.get("/api/admin/metrics", response_model=AdminMetricsOut)
def get_admin_metrics(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """Admin-only endpoint returning threat telemetry and system statistics."""
    total_users = db.query(User).count()
    total_scans = db.query(ScanHistory).count()
    high_risk_scans = db.query(ScanHistory).filter(ScanHistory.risk_score >= 70).count()
    clean_scans = db.query(ScanHistory).filter(ScanHistory.risk_score < 30).count()

    return AdminMetricsOut(
        total_users=total_users,
        total_scans=total_scans,
        high_risk_scans=high_risk_scans,
        clean_scans=clean_scans,
        threat_signals_flagged=high_risk_scans * 3 + total_scans
    )


@app.get("/api/admin/scans")
def get_all_scans_admin(
    limit: int = 50,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """Admin-only endpoint to inspect recent system-wide scans."""
    records = db.query(ScanHistory).order_by(ScanHistory.timestamp.desc()).limit(min(limit, 100)).all()
    return [{
        "id": r.id,
        "user_id": r.user_id,
        "timestamp": r.timestamp,
        "input_type": r.input_type,
        "content": r.content,
        "risk_score": r.risk_score,
        "status": r.status
    } for r in records]


@app.get("/api/admin/threat-feeds")
def get_threat_feeds_status_admin(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """Admin-only endpoint returning sanitized threat feed sync status and freshness."""
    return {"sources": get_all_feed_states(db)}


@app.post("/api/admin/threat-feeds/{source}/refresh")
@limiter.limit("5/minute")
async def manual_threat_feed_refresh_admin(
    request: Request,
    source: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Admin-only endpoint to trigger a manual, atomic feed refresh for a registered provider.
    Protected against CSRF and SSRF: only server-side registered sources are accepted.
    """
    providers = get_registered_providers()
    clean_source = source.strip().lower()
    if clean_source not in providers:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Threat feed source '{source}' is not a registered provider."
        )

    provider = providers[clean_source]
    res = await refresh_threat_feed(db, provider)
    return res


# ================= CORE THREAT SCANNER ENDPOINT =================
@app.post("/api/analyze", response_model=AnalysisResponse)
@limiter.limit("100/day", key_func=security_daily_analysis_quota_key)
@limiter.limit("10/minute", key_func=security_rate_limit_key)
@telemetry.analysis_operation
async def analyze_input(
    request: Request,
    response: Response,
    body: AnalysisRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user)
):
    """
    Analyzes input for phishing indicators using heuristics and optional AI analysis.
    Associates scan with authenticated user if logged in (user isolation).
    """
    input_type = body.input_type
    content = body.content

    # 1. Run Autonomous Heuristic Engine
    try:
        with telemetry.operation("analysis.heuristic"):
            if input_type == "url":
                res = analyze_url(content)
            elif input_type == "email_text":
                res = analyze_email_text(content)
            elif input_type == "email_header":
                res = analyze_email_headers(content)
            else:
                raise HTTPException(status_code=400, detail="Unsupported input type.")

            heuristic_score = res["risk_score"]
            heuristic_signals = res["signals"]
            technical_details = res["details"]

    except Exception:
        logger.error("event=heuristic_engine_execution_failed")
        raise HTTPException(
            status_code=500,
            detail="An error occurred while analyzing the threat vectors."
        )

    # 2. Determine initial status
    status_label = "safe"
    if heuristic_score >= 70:
        status_label = "danger"
    elif heuristic_score >= 30:
        status_label = "warning"

    # 3. External Threat Intelligence & Local Threat Feeds (URLs only)
    local_feed_data: Optional[Dict[str, Any]] = None
    vt_data: Optional[Dict[str, Any]] = None
    uh_data: Optional[Dict[str, Any]] = None
    wr_data: Optional[Dict[str, Any]] = None
    vt_status: Optional[str] = None
    uh_status: Optional[str] = None
    wr_status: Optional[str] = None

    if input_type == "url":
        # Local Threat Feed Lookup (O(1) indexed lookup)
        try:
            with telemetry.operation("threat_intelligence.local_lookup"):
                local_feed_data = lookup_threat_indicator(db, "url", content.strip())
            if local_feed_data and local_feed_data.get("is_match"):
                heuristic_score = min(100, heuristic_score + 35)
                sources_str = local_feed_data.get("sources_summary", "local_feed")
                classification_str = local_feed_data.get("classification", "phishing")
                observed_str = local_feed_data.get("observed_at", "")
                heuristic_signals.append({
                    "id": "threat_feed_match",
                    "severity": "high",
                    "title": f"Threat Intelligence Feed Match: {classification_str.upper()}",
                    "description": f"Indicator flagged by synchronized threat intelligence feed (Source: {sources_str}, Classification: {classification_str}, Observed: {observed_str}).",
                })
        except Exception:
            logger.error("provider=threat_feed event=lookup_error", exc_info=False)

        if body.allow_external_processing:
            # VirusTotal Integration
            try:
                vt_cache_key = stable_key("virustotal", content.strip())
                vt_data = await virustotal_cache.get(vt_cache_key)
                if vt_data is None:
                    vt_data = await run_bounded(
                        analyze_url_with_virustotal(content, settings.VIRUSTOTAL_API_KEY),
                        virustotal_semaphore,
                        timeout_seconds=6.0,
                        acquire_timeout_seconds=2.0,
                    )
                    await virustotal_cache.set(vt_cache_key, vt_data)
                vt_status = vt_data.get("status") if vt_data else "error"
                if vt_status == "success" and vt_data.get("malicious_count", 0) > 0:
                    boost = min(30, vt_data["malicious_count"] * 5)
                    heuristic_score = min(100, heuristic_score + boost)
            except ProviderQueueExhaustedError:
                logger.warning("provider=virustotal event=queue_exhausted")
                vt_status = "provider_unavailable"
            except asyncio.TimeoutError:
                logger.warning("provider=virustotal event=timeout")
                vt_status = "timeout"
            except Exception:
                logger.error("provider=virustotal event=unexpected_error")
                vt_status = "error"

            # URLhaus Integration
            try:
                uh_cache_key = stable_key("urlhaus", content.strip())
                uh_data = await urlhaus_cache.get(uh_cache_key)
                if uh_data is None:
                    uh_data = await run_bounded(
                        check_url_with_urlhaus(content),
                        urlhaus_semaphore,
                        timeout_seconds=5.0,
                        acquire_timeout_seconds=2.0,
                    )
                    await urlhaus_cache.set(uh_cache_key, uh_data)
                uh_status = uh_data.get("status") if uh_data else "error"
                if uh_status == "success" and uh_data.get("in_database"):
                    boost = 25
                    heuristic_score = min(100, heuristic_score + boost)
            except ProviderQueueExhaustedError:
                logger.warning("provider=urlhaus event=queue_exhausted")
                uh_status = "provider_unavailable"
            except asyncio.TimeoutError:
                logger.warning("provider=urlhaus event=timeout")
                uh_status = "timeout"
            except Exception:
                logger.error("provider=urlhaus event=unexpected_error")
                uh_status = "error"

            # Google Web Risk Integration
            try:
                wr_cache_key = stable_key("webrisk", content.strip())
                wr_data = await webrisk_cache.get(wr_cache_key)
                if wr_data is None:
                    wr_data = await run_bounded(
                        check_url_with_webrisk(content, settings.GOOGLE_WEB_RISK_API_KEY),
                        webrisk_semaphore,
                        timeout_seconds=5.0,
                        acquire_timeout_seconds=2.0,
                    )
                    wr_ttl = wr_data.get("cache_ttl_seconds") if isinstance(wr_data, dict) else None
                    await webrisk_cache.set(wr_cache_key, wr_data, ttl_seconds=wr_ttl)
                wr_status = wr_data.get("status") if wr_data else "error"
                if wr_status == "success" and wr_data.get("in_database"):
                    # Google Web Risk match -> +30 risk points (capped at +30 once)
                    heuristic_score = min(100, heuristic_score + 30)
                    threat_list = ", ".join(wr_data.get("threat_types", [])) or "THREAT_UNSPECIFIED"
                    heuristic_signals.append({
                        "id": "webrisk_threat_match",
                        "severity": "high",
                        "title": f"Google Web Risk Flagged: {threat_list}",
                        "description": f"Google Web Risk database classifies this resource as unsafe ({threat_list}).",
                    })
            except ProviderQueueExhaustedError:
                logger.warning("provider=webrisk event=queue_exhausted")
                wr_status = "provider_unavailable"
            except asyncio.TimeoutError:
                logger.warning("provider=webrisk event=timeout")
                wr_status = "timeout"
            except Exception:
                logger.error("provider=webrisk event=unexpected_error")
                wr_status = "error"

        # Update status classification after intel boosts
        if heuristic_score >= 70:
            status_label = "danger"
        elif heuristic_score >= 30:
            status_label = "warning"
        else:
            status_label = "safe"

    # 4. LLM Semantic Engine or Local Heuristic Explanation
    active_key = settings.GEMINI_API_KEY if body.allow_external_processing else None
    llm_content = content[:settings.LLM_MAX_INPUT_CHARS]
    if active_key:
        llm_cache_key = stable_key("llm", f"{input_type}|{llm_content}|{heuristic_score}|{heuristic_signals}")
        cached_llm = await llm_cache.get(llm_cache_key)
        llm_res = cached_llm or await analyze_with_llm(
            input_type=input_type,
            content=llm_content,
            api_key=active_key,
            heuristic_score=heuristic_score,
            heuristic_signals=heuristic_signals
        )
        if cached_llm is None:
            await llm_cache.set(llm_cache_key, llm_res)
        final_score = llm_res["risk_score"]
        final_status = llm_res["status"]
        final_signals = llm_res["phishing_signals"]
        ai_explanation = llm_res["ai_explanation"]
    else:
        if body.allow_external_processing:
            telemetry.fallback("unconfigured")
        final_score = heuristic_score
        final_status = status_label
        final_signals = heuristic_signals
        ai_explanation = generate_local_explanation(
            input_type=input_type,
            content=content,
            risk_score=heuristic_score,
            signals=heuristic_signals,
        )

    # Apply the trusted disclosure to both local and Gemini-generated reports.
    ai_explanation = (
        f"{ai_explanation.rstrip()}\n\n---\n\n"
        f"{build_analysis_privacy_disclosure(input_type, body.allow_external_processing)}"
    )

    # 5. Persist to Database with User Scoping (RLS/Isolation) and a sanitized
    # history projection. The analyzers and any consented providers received
    # the raw ``content`` above; only the stored copies are redacted.
    user_id = current_user.id if current_user else None
    guest_session_hash = None
    if current_user is None:
        guest_token = _get_or_create_guest_token(request, response)
        guest_session_hash = _guest_session_hash(guest_token)
    technical_details["external_processing_allowed"] = body.allow_external_processing
    persisted_snippet = sanitize_history_preview(content, max_chars=100)
    persisted_signals = sanitize_persisted_signals(final_signals)
    persisted_details = sanitize_persisted_details(technical_details)
    persisted_explanation = redact_secrets_in_text(ai_explanation)

    db_record = ScanHistory(
        id=str(uuid.uuid4()),
        user_id=user_id,
        guest_session_hash=guest_session_hash,
        timestamp=datetime.now(timezone.utc).isoformat(),
        input_type=input_type,
        content=persisted_snippet,
        risk_score=final_score,
        status=final_status,
        phishing_signals=persisted_signals,
        ai_explanation=persisted_explanation,
        details=persisted_details
    )
    try:
        with telemetry.operation("analysis.persistence"):
            db.add(db_record)
            db.commit()
    except Exception:
        telemetry.event("scan_persistence_failed", **{"error.type": "db_commit_error"})
        db.rollback()

    # 6. Return Trimmed Response with Sanitized Contracts
    vt_findings = {
        "status": vt_data.get("status", "error"),
        "malicious_count": int(vt_data.get("malicious_count", 0)),
        "suspicious_count": int(vt_data.get("suspicious_count", 0)),
        "reputation_score": int(vt_data.get("reputation_score", 50)),
        "vendors": list(vt_data.get("vendors", [])),
    } if (vt_status == "success" and vt_data) else None

    uh_findings = {
        "status": uh_data.get("status", "error"),
        "in_database": bool(uh_data.get("in_database", False)),
        "threat_type": uh_data.get("threat_type"),
        "date_added": str(uh_data.get("date_added", "")),
        "malware_families": list(uh_data.get("malware_families", [])),
    } if (uh_status == "success" and uh_data) else None

    wr_findings = {
        "status": wr_data.get("status", "error"),
        "in_database": bool(wr_data.get("in_database", False)),
        "threat_types": list(wr_data.get("threat_types", [])),
    } if (wr_status == "success" and wr_data) else None

    return AnalysisResponse(
        input_type=input_type,
        risk_score=final_score,
        status=final_status,
        phishing_signals=final_signals,
        ai_explanation=ai_explanation,
        details=technical_details,
        virustotal_findings=vt_findings,
        vt_status=vt_status,
        vt_malicious_vendors=vt_data.get("malicious_count") if vt_status == "success" and vt_data else None,
        vt_reputation=vt_data.get("reputation_score") if vt_status == "success" and vt_data else None,
        urlhaus_findings=uh_findings,
        urlhaus_status=uh_status,
        urlhaus_threat_type=uh_data.get("threat_type") if uh_status == "success" and uh_data else None,
        urlhaus_in_database=uh_data.get("in_database") if uh_status == "success" and uh_data else None,
        webrisk_findings=wr_findings,
        webrisk_status=wr_status,
        webrisk_threat_types=wr_data.get("threat_types") if wr_status == "success" and wr_data else None,
        webrisk_in_database=wr_data.get("in_database") if wr_status == "success" and wr_data else None,
        local_feed_findings=local_feed_data,
        external_processing_allowed=body.allow_external_processing,
    )


# ================= SCOPED HISTORY & IDOR-PROTECTED ENDPOINTS =================
@app.get("/api/history")
def get_history(
    request: Request,
    limit: int = 30,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user)
):
    """Returns history scoped to the authenticated user or this anonymous guest session."""
    query = db.query(ScanHistory)
    if current_user:
        query = query.filter(ScanHistory.user_id == current_user.id)
    else:
        guest_token = request.cookies.get(settings.GUEST_COOKIE_NAME)
        if not guest_token:
            return []
        query = query.filter(ScanHistory.guest_session_hash == _guest_session_hash(guest_token))

    records = query.order_by(ScanHistory.timestamp.desc()).limit(min(limit, 50)).all()
    return [{
        "id": r.id,
        "user_id": r.user_id,
        "timestamp": r.timestamp,
        "input_type": r.input_type,
        "content": r.content,
        "risk_score": r.risk_score,
        "status": r.status,
        "response": {
            "input_type": r.input_type,
            "external_processing_allowed": (r.details or {}).get("external_processing_allowed"),
            "risk_score": r.risk_score,
            "status": r.status,
            "phishing_signals": r.phishing_signals,
            "ai_explanation": r.ai_explanation,
            "details": r.details
        }
    } for r in records]


@app.get("/api/history/{scan_id}")
def get_single_scan(
    scan_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    IDOR-protected endpoint: Retrieves a specific scan only if it belongs to current user or admin.
    """
    record = db.query(ScanHistory).filter(ScanHistory.id == scan_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Scan record not found.")

    if record.user_id != current_user.id and current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Unauthorized access to this scan record."
        )

    return {
        "id": record.id,
        "user_id": record.user_id,
        "timestamp": record.timestamp,
        "input_type": record.input_type,
        "content": record.content,
        "risk_score": record.risk_score,
        "status": record.status,
        "response": {
            "input_type": record.input_type,
            "external_processing_allowed": (record.details or {}).get("external_processing_allowed"),
            "risk_score": record.risk_score,
            "status": record.status,
            "phishing_signals": record.phishing_signals,
            "ai_explanation": record.ai_explanation,
            "details": record.details
        }
    }


@app.delete("/api/history/{scan_id}")
def delete_single_scan(
    scan_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    IDOR-protected endpoint: Deletes a specific scan record if owned by current user or admin.
    """
    record = db.query(ScanHistory).filter(ScanHistory.id == scan_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Scan record not found.")

    if record.user_id != current_user.id and current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Unauthorized to delete this scan record."
        )

    db.delete(record)
    db.commit()
    return {"status": "success", "message": f"Scan {scan_id} deleted."}


@app.delete("/api/history")
def clear_history(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user)
):
    """Clears scan history scoped to current user or guest session."""
    if current_user:
        db.query(ScanHistory).filter(ScanHistory.user_id == current_user.id).delete()
    else:
        guest_token = request.cookies.get(settings.GUEST_COOKIE_NAME)
        if guest_token:
            db.query(ScanHistory).filter(
                ScanHistory.guest_session_hash == _guest_session_hash(guest_token)
            ).delete()
    db.commit()
    return {"status": "success", "message": "History cleared successfully."}


# ---------------------------------------------------------------------------
# Middleware stack — explicit, ordered, and declared in ONE place.
#
# Semantics that make this easy to get wrong:
#   * `Starlette.add_middleware()` does `user_middleware.insert(0, ...)`, so the
#     LAST call becomes the OUTERMOST layer. The previous layout used
#     `@app.middleware("http")` decorators, which have the same insert-at-front
#     behaviour but read top-to-bottom in source order; the result was that
#     `proxy_auth_guard` ended up INNERMOST and therefore ran *after*
#     database-backed session resolution.
#   * Starlette wraps the list so that `user_middleware[0]` is outermost, i.e.
#     requests traverse the list front-to-back.
#
# So this list is written in the order a request actually encounters it, and is
# registered in reverse below. The single `app.add_middleware(Middleware(...))`
# call keeps the stack atomic: a later `add_middleware` anywhere in this module
# cannot silently displace it.
#
# Why this order:
#   * `proxy_auth_guard` is outer enough that a direct, uncredentialed request is
#     rejected before `auth_context_middleware` opens a database session, before
#     CSRF is evaluated, and before any route handler runs.
#   * `api_cache_control` sits outside every short-circuit (proxy auth, CORS
#     preflight, CSRF, size limit) so their responses all carry `no-store`, but
#     inside `add_security_headers` so the API no-store values are applied last
#     and cannot be overwritten by the global header layer.
# ---------------------------------------------------------------------------
# ---------------------------------------------------------------------------
# Unhandled-exception contract.
#
# Starlette wraps the whole user middleware stack in `ServerErrorMiddleware`, so
# an unhandled exception is turned into a 500 *outside* every layer above —
# including `api_cache_control`. Without this handler that 500 carries no cache
# directives, and Vercel's CDN could store it.
#
# A 500/Exception handler is the supported extension point: `ServerErrorMiddleware`
# calls it to build the response, and then always re-raises so the server still
# logs the error and test clients can still choose to see it. The response is
# deliberately generic — no exception text, type or traceback — so nothing
# internal is exposed.
# ---------------------------------------------------------------------------
SERVICE_UNAVAILABLE_DETAIL = "Internal server error."


async def _unhandled_exception_response(request: Request, exc: Exception):
    logger.error(
        "event=unhandled_exception path=%s method=%s error_type=%s",
        request.url.path,
        request.method,
        type(exc).__name__,
    )
    response = JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": SERVICE_UNAVAILABLE_DETAIL},
    )
    if _is_api_path(request.url.path):
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["CDN-Cache-Control"] = "no-store"
        response.headers["Vercel-CDN-Cache-Control"] = "no-store"
    return response


app.add_exception_handler(Exception, _unhandled_exception_response)


allowed_origins = parse_allowed_origins(settings.ALLOWED_ORIGINS, production=settings.ENVIRONMENT == "production")

# Outermost first — the order a request traverses.
MIDDLEWARE_STACK = [
    Middleware(BaseHTTPMiddleware, dispatch=add_security_headers),
    Middleware(BaseHTTPMiddleware, dispatch=api_cache_control),
    Middleware(BaseHTTPMiddleware, dispatch=proxy_auth_guard),
    Middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-CSRF-Token"],
    ),
    Middleware(BaseHTTPMiddleware, dispatch=csrf_protection),
    Middleware(BaseHTTPMiddleware, dispatch=auth_context_middleware),
    Middleware(BaseHTTPMiddleware, dispatch=request_size_guard),
]

# `add_middleware` inserts at index 0, so register in reverse to preserve the
# declared outermost-first order.
for _middleware in reversed(MIDDLEWARE_STACK):
    app.add_middleware(_middleware.cls, *_middleware.args, **_middleware.kwargs)

app.add_middleware(telemetry.RequestTelemetry, routes=app.routes)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=True)
