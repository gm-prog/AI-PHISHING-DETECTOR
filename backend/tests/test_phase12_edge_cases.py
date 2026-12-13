"""Phase 1.2 regression tests: proxy edge cases and deployment contract.

Covers four independently reviewed findings:

  A. A non-ASCII proxy-auth header must be rejected like any other bad
     credential. Comparing two `str` objects with `hmac.compare_digest()` raises
     `TypeError` when either side is non-ASCII, which surfaced as a 500 and let
     a caller distinguish "malformed" from "wrong".
  C. `SENTINEL_FRONTEND_ORIGIN` must normalize to a canonical bare origin, so a
     configured trailing slash cannot silently break the exact Origin check.
  D. An unhandled exception on `/api/*` is converted to a 500 by
     `ServerErrorMiddleware`, which sits outside the user middleware stack, so
     `api_cache_control` cannot decorate it. A 500/Exception handler now sets
     the same no-store contract and returns a generic body.

Finding B is frontend-only and lives in `frontend/scripts/vercel-route-table.test.mjs`.

Every test uses dummy values. No network access, no real secret, no production
database.
"""

import asyncio
import logging
import os

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("ENVIRONMENT", "test")

SECRET = "test-only-secret-0123456789abcdefghijklmnop"
PROXY_HEADER = "x-sentinel-proxy-auth"
FRONTEND_ORIGIN = "https://sentinel-preview.sentinel-app.test"
CSRF_COOKIE = "sentinel_csrf"
NO_STORE = ("Cache-Control", "CDN-Cache-Control", "Vercel-CDN-Cache-Control")


@pytest.fixture()
def proxied(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "SENTINEL_REQUIRE_PROXY_AUTH", True)
    monkeypatch.setattr(settings, "SENTINEL_PROXY_SHARED_SECRET", SECRET)
    monkeypatch.setattr(settings, "SENTINEL_FRONTEND_ORIGIN", FRONTEND_ORIGIN)
    return settings


def _assert_no_store(response, label):
    for header in NO_STORE:
        value = response.headers.get(header)
        assert value is not None, f"{label}: missing {header}"
        expected = "private, no-store" if header == "Cache-Control" else "no-store"
        assert value == expected, f"{label}: {header}={value!r}"


@pytest.fixture()
def isolated_db():
    """Own database, so login-path tests do not depend on test ordering.

    Other modules install a session-wide `get_db` override at import time.
    """
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    from app.db import Base, get_db
    from app.main import app

    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    previous = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = override_get_db
    try:
        yield
    finally:
        if previous is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = previous
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def call_with_raw_header(raw_value_bytes):
    """Drive the ASGI app with a raw header byte string, as a server would.

    `TestClient` encodes header values as ASCII and raises before the app runs,
    so it cannot express a malformed header that a real client can send. ASGI
    decodes header bytes as latin-1, so writing the scope directly is the only
    faithful way to reproduce the production input.
    """
    from app.main import app

    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": "/api/auth/me",
        "raw_path": b"/api/auth/me",
        "query_string": b"",
        "root_path": "",
        "headers": [
            (b"host", b"testserver"),
            (PROXY_HEADER.encode(), raw_value_bytes),
        ],
        "client": ("127.0.0.1", 1234),
        "server": ("testserver", 80),
    }
    messages = []

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        messages.append(message)

    asyncio.run(app(scope, receive, send))

    start = next(m for m in messages if m["type"] == "http.response.start")
    headers = {k.decode().lower(): v.decode() for k, v in start["headers"]}
    body = b"".join(
        m.get("body", b"") for m in messages if m["type"] == "http.response.body"
    )
    return start["status"], headers, body


# ---------------------------------------------------------------------------
# Finding A — non-ASCII proxy credentials
# ---------------------------------------------------------------------------


def test_correct_ascii_credential_is_accepted(proxied):
    from app.main import app

    response = TestClient(app).get("/api/auth/me", headers={PROXY_HEADER: SECRET})
    # Accepted by the proxy: the 401 is the absence of a session, not a rejection.
    assert response.status_code == 401
    assert "proxy" not in response.json().get("detail", "").lower()


def test_wrong_ascii_credential_is_rejected(proxied):
    from app.main import app

    response = TestClient(app).get(
        "/api/auth/me", headers={PROXY_HEADER: "x" * len(SECRET)}
    )
    assert response.status_code == 403
    _assert_no_store(response, "wrong ascii")


def test_missing_credential_is_rejected(proxied):
    from app.main import app

    response = TestClient(app).get("/api/auth/me")
    assert response.status_code == 403
    _assert_no_store(response, "missing")


@pytest.mark.parametrize(
    "label, raw",
    [
        ("latin-1 e-acute", b"caf\xe9"),
        ("latin-1 high byte", b"\xff\xfe"),
        ("utf-8 emoji", "\U0001f600".encode("utf-8")),
        ("utf-8 accented", "sécret".encode("utf-8")),
        ("valid prefix + utf-8 suffix", SECRET.encode() + "\u00e9".encode("utf-8")),
    ],
)
def test_non_ascii_credential_is_403_not_500(proxied, label, raw):
    """The defect case: a `str`-vs-`str` compare raised TypeError -> 500."""
    status, headers, body = call_with_raw_header(raw)

    assert status == 403, f"{label}: expected 403, got {status}"
    assert headers["cache-control"] == "private, no-store"
    assert headers["cdn-cache-control"] == "no-store"
    assert headers["vercel-cdn-cache-control"] == "no-store"
    assert b"Internal Server Error" not in body


def test_non_ascii_rejection_matches_wrong_secret_rejection(proxied):
    """A malformed credential must be indistinguishable from a wrong one."""
    bad_status, bad_headers, bad_body = call_with_raw_header(b"caf\xe9")
    wrong_status, wrong_headers, wrong_body = call_with_raw_header(b"definitely-wrong")

    assert bad_status == wrong_status == 403
    assert bad_body == wrong_body
    for header in NO_STORE:
        assert bad_headers[header.lower()] == wrong_headers[header.lower()]


@pytest.mark.parametrize(
    "label, raw",
    [
        ("empty", b""),
        ("single space", b" "),
        ("too short", b"abc"),
        ("extra length", SECRET.encode() + b"EXTRA"),
        ("secret minus one char", SECRET.encode()[:-1]),
        ("nul-ish control char", b"abc\x01def"),
        ("repeated header value", SECRET.encode() + b"," + SECRET.encode()),
    ],
)
def test_other_malformed_credentials_are_403(proxied, label, raw):
    status, headers, _ = call_with_raw_header(raw)
    assert status == 403, f"{label}: expected 403, got {status}"
    assert headers["cache-control"] == "private, no-store"


def test_rejection_never_echoes_the_credential(proxied):
    marker = "LEAK-MARKER-abcdef0123456789"
    status, headers, body = call_with_raw_header(marker.encode())

    assert status == 403
    assert marker.encode() not in body
    assert SECRET.encode() not in body
    for value in headers.values():
        assert marker not in value
        assert SECRET not in value


def test_rejection_logs_do_not_contain_the_credential(proxied, caplog):
    marker = "LEAK-MARKER-abcdef0123456789"
    with caplog.at_level(logging.DEBUG):
        call_with_raw_header(marker.encode())

    for record in caplog.records:
        message = record.getMessage()
        assert marker not in message
        assert SECRET not in message


# ---------------------------------------------------------------------------
# Finding C — frontend origin normalization
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("https://app.example.com", "https://app.example.com"),
        ("https://app.example.com/", "https://app.example.com"),
        ("https://App.Example.COM/", "https://app.example.com"),
        ("https://app.example.com:8443", "https://app.example.com:8443"),
        ("https://app.example.com:8443/", "https://app.example.com:8443"),
        ("http://localhost:5173", "http://localhost:5173"),
        ("  https://app.example.com/  ", "https://app.example.com"),
        ("", ""),
    ],
)
def test_frontend_origin_normalization(raw, expected):
    from app.config import normalize_frontend_origin

    assert normalize_frontend_origin(raw) == expected


@pytest.mark.parametrize(
    "raw",
    [
        "ftp://app.example.com",
        "javascript:alert(1)",
        "https://user:password@app.example.com",
        "https://user@app.example.com",
        "https://app.example.com/path",
        "https://app.example.com/api",
        "https://app.example.com/?q=1",
        "https://app.example.com?q=1",
        "https://app.example.com#fragment",
        "https://app.example.com/#fragment",
        "app.example.com",
    ],
)
def test_frontend_origin_rejects_non_origin_forms(raw):
    from app.config import normalize_frontend_origin

    with pytest.raises(RuntimeError):
        normalize_frontend_origin(raw)


@pytest.mark.parametrize(
    "raw",
    ["https://app.example.com", "https://app.example.com/", "https://APP.example.com/"],
)
def test_origin_matches_after_normalization(monkeypatch, proxied, isolated_db, raw):
    """A configured trailing slash must not break the exact comparison."""
    from app.config import normalize_frontend_origin

    monkeypatch.setattr(
        proxied, "SENTINEL_FRONTEND_ORIGIN", normalize_frontend_origin(raw)
    )
    from app.main import app

    token = "csrf-token-value"
    response = TestClient(app).post(
        "/api/auth/login",
        json={"email": "a@b.test", "password": "x"},
        headers={
            PROXY_HEADER: SECRET,
            "x-csrf-token": token,
            "origin": "https://app.example.com",
        },
        cookies={CSRF_COOKIE: token},
    )
    # Not a CSRF/origin rejection: it got through to authentication.
    assert "csrf" not in response.json().get("detail", "").lower()


@pytest.mark.parametrize(
    "origin",
    [
        "https://evil.example",
        "https://app.example.com.evil.example",
        "http://app.example.com",
        "https://app.example.com:9999",
        "null",
        "not-a-url",
        "",
    ],
)
def test_mismatched_or_malformed_origin_is_rejected(monkeypatch, proxied, isolated_db, origin):
    from app.main import app

    response = TestClient(app).post(
        "/api/auth/login",
        json={"email": "a@b.test", "password": "x"},
        headers={PROXY_HEADER: SECRET, "x-csrf-token": "t", "origin": origin},
        cookies={CSRF_COOKIE: "t"},
    )
    assert response.status_code == 403
    assert "csrf" in response.json()["detail"].lower()


@pytest.mark.parametrize(
    "referer",
    [
        "https://evil.example/steal",
        f"{FRONTEND_ORIGIN}/",
        f"{FRONTEND_ORIGIN}/history/42",
        "not-a-url",
        "javascript:alert(1)",
    ],
)
def test_referer_is_used_when_origin_absent_and_normalized(monkeypatch, proxied, isolated_db, referer):
    from app.main import app

    response = TestClient(app).post(
        "/api/auth/login",
        json={"email": "a@b.test", "password": "x"},
        headers={PROXY_HEADER: SECRET, "x-csrf-token": "t", "referer": referer},
        cookies={CSRF_COOKIE: "t"},
    )
    if referer.startswith(FRONTEND_ORIGIN):
        assert "csrf" not in response.json().get("detail", "").lower()
    else:
        assert response.status_code == 403


# ---------------------------------------------------------------------------
# Finding D — unhandled 500 responses
# ---------------------------------------------------------------------------


@pytest.fixture()
def boom_route(monkeypatch):
    """Register a route that raises, then remove it so it cannot leak into other tests."""
    from app.main import app

    marker = "INTERNAL-MARKER-must-not-leak"

    @app.get("/api/__phase12_boom")
    async def _boom():
        raise RuntimeError(marker)

    try:
        yield marker
    finally:
        app.router.routes[:] = [
            route
            for route in app.router.routes
            if getattr(route, "path", None) != "/api/__phase12_boom"
        ]


def test_unhandled_api_exception_returns_generic_500(proxied, boom_route):
    from app.main import app

    client = TestClient(app, raise_server_exceptions=False)
    response = client.get("/api/__phase12_boom", headers={PROXY_HEADER: SECRET})

    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error."}


def test_unhandled_api_exception_exposes_nothing_internal(proxied, boom_route):
    from app.main import app

    client = TestClient(app, raise_server_exceptions=False)
    response = client.get("/api/__phase12_boom", headers={PROXY_HEADER: SECRET})

    body = response.text
    assert boom_route not in body
    assert "RuntimeError" not in body
    assert "Traceback" not in body
    assert "app/main.py" not in body


def test_unhandled_api_exception_carries_no_store_headers(proxied, boom_route):
    """The gap: ServerErrorMiddleware sits outside the user middleware stack."""
    from app.main import app

    client = TestClient(app, raise_server_exceptions=False)
    _assert_no_store(client.get("/api/__phase12_boom"), "unhandled 500")


def test_unhandled_exception_is_still_logged(proxied, boom_route, caplog):
    """The handler must log, independently of global logging state.

    Another module runs an Alembic migration in a subprocess that calls
    `fileConfig(disable_existing_loggers=True)`, and an autouse fixture elsewhere
    only restores loggers for its own module. Sorting this module's tests after
    that one would otherwise see `sentinel.api` disabled, so the state is
    normalized here rather than relying on test ordering.
    """
    from app.main import app, logger as api_logger

    api_logger.disabled = False
    with caplog.at_level(logging.ERROR, logger=api_logger.name):
        TestClient(app, raise_server_exceptions=False).get(
            "/api/__phase12_boom", headers={PROXY_HEADER: SECRET}
        )

    assert any(
        record.name == api_logger.name and "event=unhandled_exception" in record.getMessage()
        for record in caplog.records
    )


def test_unhandled_exception_still_propagates_for_test_clients(proxied, boom_route):
    """ServerErrorMiddleware always re-raises; the handler must not swallow it."""
    from app.main import app

    with pytest.raises(RuntimeError, match="INTERNAL-MARKER-must-not-leak"):
        TestClient(app).get("/api/__phase12_boom", headers={PROXY_HEADER: SECRET})


def test_handled_errors_unchanged(proxied):
    from app.main import app

    response = TestClient(app).get("/api/does-not-exist", headers={PROXY_HEADER: SECRET})
    assert response.status_code == 404
    _assert_no_store(response, "handled 404")


def test_normal_response_unchanged(proxied):
    from app.main import app

    response = TestClient(app).get("/api/auth/me", headers={PROXY_HEADER: SECRET})
    assert response.status_code == 401
    _assert_no_store(response, "normal 401")


# ===========================================================================
# Phase 1.3 — canonical origin and default-port normalization
#
# Two residual defects from the Phase 1.2 review:
#   1. `normalize_frontend_origin()` preserved explicit default ports, so
#      `https://app.example.com:443` and `https://app.example.com` produced
#      different strings for the same origin.
#   2. `_canonical_origin()` treated an Origin header like a full URL. A real
#      `Origin` is a *serialized origin* with no path, so values such as
#      `https://app.example.com/` or `https://app.example.com/path` must be
#      rejected rather than silently reduced.
# ===========================================================================

_ORIGIN_HOST = "https://app.example.com"
_ALT_ORIGIN = "http://localhost:5173"


class TestConfiguredOriginDefaultPorts:
    """`normalize_frontend_origin` must drop ports implied by the scheme."""

    @pytest.mark.parametrize(
        "raw, expected",
        [
            # The required table, verbatim.
            ("https://app.example.com", "https://app.example.com"),
            ("https://app.example.com:443", "https://app.example.com"),
            ("https://app.example.com/", "https://app.example.com"),
            ("http://app.example.com:80", "http://app.example.com"),
            ("https://app.example.com:8443", "https://app.example.com:8443"),
            ("http://app.example.com:8080", "http://app.example.com:8080"),
            # Default port combined with the other normalization rules.
            ("https://APP.Example.COM:443/", "https://app.example.com"),
            ("HTTP://App.Example.com:80/", "http://app.example.com"),
            ("https://app.example.com:8443/", "https://app.example.com:8443"),
            # Non-default ports on the "wrong" scheme stay significant.
            ("https://app.example.com:80", "https://app.example.com:80"),
            ("http://app.example.com:443", "http://app.example.com:443"),
            # IPv6 literals keep their brackets; default ports still drop.
            ("https://[::1]", "https://[::1]"),
            ("https://[::1]:443", "https://[::1]"),
            ("https://[::1]:8443", "https://[::1]:8443"),
            ("http://[2001:db8::1]:80", "http://[2001:db8::1]"),
        ],
    )
    def test_normalization(self, raw, expected):
        from app.config import normalize_frontend_origin

        assert normalize_frontend_origin(raw) == expected

    @pytest.mark.parametrize(
        "raw",
        [
            "https://app.example.com:99999",  # above 65535
            "https://app.example.com:abc",  # not numeric
            "https://app.example.com:-1",  # negative
            "https://app.example.com:443:443",  # double port
        ],
    )
    def test_malformed_or_out_of_range_ports_are_rejected(self, raw):
        from app.config import normalize_frontend_origin

        with pytest.raises(RuntimeError):
            normalize_frontend_origin(raw)

    @pytest.mark.parametrize(
        "raw",
        [
            "https://user:pw@app.example.com:443",
            "https://app.example.com:443/path",
            "https://app.example.com:443?q=1",
            "https://app.example.com:443#f",
        ],
    )
    def test_still_rejects_credentials_paths_queries_fragments(self, raw):
        from app.config import normalize_frontend_origin

        with pytest.raises(RuntimeError):
            normalize_frontend_origin(raw)


class TestOriginHeaderValidation:
    """An `Origin` header is a serialized origin: no path, query or fragment."""

    @pytest.mark.parametrize(
        "raw, expected",
        [
            ("https://app.example.com", "https://app.example.com"),
            ("https://app.example.com:443", "https://app.example.com"),
            ("https://APP.example.com:443", "https://app.example.com"),
            ("http://localhost:5173", "http://localhost:5173"),
            ("https://app.example.com:8443", "https://app.example.com:8443"),
        ],
    )
    def test_valid_serialized_origins(self, raw, expected):
        from app.main import _canonical_origin_header

        assert _canonical_origin_header(raw) == expected

    @pytest.mark.parametrize(
        "raw",
        [
            "null",
            "NULL",
            "https://app.example.com/",  # a trailing slash is not a serialized origin
            "https://app.example.com/path",
            "https://app.example.com/?q=1",
            "https://app.example.com#f",
            "https://user:pw@app.example.com",
            "https://user@app.example.com",
            "https://app.example.com:99999",
            "https://app.example.com:abc",
            "https://app.example.com, https://evil.example",  # multiple origins
            "https://app.example.com https://evil.example",
            "ftp://app.example.com",
            "javascript:alert(1)",
            "",
            "   ",
            "app.example.com",
        ],
    )
    def test_rejected_origin_forms(self, raw):
        from app.main import _canonical_origin_header

        assert _canonical_origin_header(raw) == ""


class TestRefererValidation:
    """A `Referer` is a full URL: path, query and fragment are legitimate."""

    @pytest.mark.parametrize(
        "raw, expected",
        [
            ("https://app.example.com/", "https://app.example.com"),
            ("https://app.example.com/history/42", "https://app.example.com"),
            ("https://app.example.com:443/history/42", "https://app.example.com"),
            ("https://app.example.com:8443/scanner?source=history", "https://app.example.com:8443"),
            ("https://app.example.com/scanner#results", "https://app.example.com"),
            ("https://APP.example.com:443/Deep/Path?A=1#F", "https://app.example.com"),
        ],
    )
    def test_valid_referers(self, raw, expected):
        from app.main import _canonical_referer_origin

        assert _canonical_referer_origin(raw) == expected

    @pytest.mark.parametrize(
        "raw",
        [
            "https://user:pw@app.example.com/history",
            "not-a-url",
            "ftp://app.example.com/x",
            "javascript:alert(1)",
            "https://app.example.com:99999/x",
            "",
        ],
    )
    def test_rejected_referers(self, raw):
        from app.main import _canonical_referer_origin

        assert _canonical_referer_origin(raw) == ""


def _csrf_post(client, **extra_headers):
    """POST with a valid CSRF token pair, so only the origin check can reject."""
    token = "csrf-token-value"
    headers = {
        PROXY_HEADER: SECRET,
        "x-csrf-token": token,
        **extra_headers,
    }
    return client.post(
        "/api/auth/login",
        json={"email": "a@b.test", "password": "x"},
        headers=headers,
        cookies={CSRF_COOKIE: token},
    )


def _assert_not_origin_rejected(response):
    """The request passed the Origin check (it may still fail authentication)."""
    detail = response.json().get("detail", "").lower()
    assert "csrf" not in detail, f"unexpectedly rejected by the origin/CSRF check: {response.text}"


class TestOriginMatchingThroughAsgi:
    """Security-critical matching, exercised through the real ASGI app."""

    @pytest.mark.parametrize(
        "configured, incoming_origin",
        [
            # A configured default port must match a browser's bare origin.
            ("https://app.example.com:443", "https://app.example.com"),
            ("https://app.example.com", "https://app.example.com:443"),
            ("http://localhost:80", "http://localhost"),
            ("http://localhost", "http://localhost:80"),
            ("https://app.example.com", "https://app.example.com"),
            ("https://app.example.com:8443", "https://app.example.com:8443"),
            # Case is insignificant in both scheme and host.
            ("https://APP.EXAMPLE.COM", "https://app.example.com"),
            ("https://app.example.com", "https://APP.example.com"),
        ],
    )
    def test_default_ports_and_case_match(
        self, monkeypatch, proxied, isolated_db, configured, incoming_origin
    ):
        from app.config import normalize_frontend_origin
        from app.main import app

        monkeypatch.setattr(
            proxied, "SENTINEL_FRONTEND_ORIGIN", normalize_frontend_origin(configured)
        )
        response = _csrf_post(TestClient(app), origin=incoming_origin)
        _assert_not_origin_rejected(response)

    @pytest.mark.parametrize(
        "configured, incoming_origin",
        [
            # Non-default ports must match exactly.
            ("https://app.example.com:8443", "https://app.example.com"),
            ("https://app.example.com", "https://app.example.com:8443"),
            ("https://app.example.com:8443", "https://app.example.com:8444"),
            # A default port on the *other* scheme is not the default.
            ("https://app.example.com", "http://app.example.com"),
            # Malicious suffix / prefix hosts.
            ("https://app.example.com", "https://app.example.com.evil.example"),
            ("https://app.example.com", "https://evil-app.example.com"),
            ("https://app.example.com", "https://sub.app.example.com"),
        ],
    )
    def test_mismatches_are_rejected(
        self, monkeypatch, proxied, isolated_db, configured, incoming_origin
    ):
        from app.config import normalize_frontend_origin
        from app.main import app

        monkeypatch.setattr(
            proxied, "SENTINEL_FRONTEND_ORIGIN", normalize_frontend_origin(configured)
        )
        response = _csrf_post(TestClient(app), origin=incoming_origin)
        assert response.status_code == 403
        assert "csrf" in response.json()["detail"].lower()

    @pytest.mark.parametrize(
        "incoming_origin",
        [
            "null",
            "https://app.example.com/",
            "https://app.example.com/path",
            "https://app.example.com?q=1",
            "https://app.example.com#f",
            "https://user:pw@app.example.com",
            "https://app.example.com:99999",
            "https://app.example.com, https://evil.example",
            "not-a-url",
        ],
    )
    def test_malformed_origin_values_are_rejected(
        self, monkeypatch, proxied, isolated_db, incoming_origin
    ):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_HOST)
        response = _csrf_post(TestClient(app), origin=incoming_origin)
        assert response.status_code == 403


class TestRefererMatchingThroughAsgi:
    """Referer is used only when Origin is absent, and is canonicalized."""

    @pytest.mark.parametrize(
        "configured, referer",
        [
            ("https://app.example.com", "https://app.example.com/"),
            ("https://app.example.com", "https://app.example.com/history/42"),
            ("https://app.example.com", "https://app.example.com:443/history/42"),
            ("https://app.example.com:443", "https://app.example.com/history/42"),
            ("https://app.example.com", "https://app.example.com/scanner?source=history"),
            ("https://app.example.com:8443", "https://app.example.com:8443/scanner?source=history"),
        ],
    )
    def test_matching_referers_are_accepted(
        self, monkeypatch, proxied, isolated_db, configured, referer
    ):
        from app.config import normalize_frontend_origin
        from app.main import app

        monkeypatch.setattr(
            proxied, "SENTINEL_FRONTEND_ORIGIN", normalize_frontend_origin(configured)
        )
        response = _csrf_post(TestClient(app), referer=referer)
        _assert_not_origin_rejected(response)

    @pytest.mark.parametrize(
        "referer",
        [
            "https://evil.example/steal",  # mismatched origin
            "https://app.example.com.evil.example/history",  # suffix attack
            "https://app.example.com:8443/history",  # non-default port must match exactly
            "https://user:pw@app.example.com/history",  # credentials
            "not-a-url",
            "javascript:alert(1)",
            "ftp://app.example.com/x",
        ],
    )
    def test_rejected_referers(self, monkeypatch, proxied, isolated_db, referer):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_HOST)
        response = _csrf_post(TestClient(app), referer=referer)
        assert response.status_code == 403

    def test_origin_takes_precedence_over_referer(self, monkeypatch, proxied, isolated_db):
        """A valid Referer must not rescue a mismatched Origin."""
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_HOST)
        response = _csrf_post(
            TestClient(app),
            origin="https://evil.example",
            referer="https://app.example.com/history",
        )
        assert response.status_code == 403
        assert "csrf" in response.json()["detail"].lower()

    def test_both_headers_absent_keeps_existing_policy(self, monkeypatch, proxied, isolated_db):
        """No Origin and no Referer is permitted, as before (non-browser client)."""
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_HOST)
        response = _csrf_post(TestClient(app))
        _assert_not_origin_rejected(response)


# ===========================================================================
# Phase 1.3.1 — strict header cardinality and URL authority validation
#
# Two defects found in review of Phase 1.3:
#   A. `request.headers.get("origin")` returns only the FIRST field value. A
#      request carrying two Origin fields was silently judged on one of them and
#      the other ignored.
#   B. `urlsplit()` reports empty `query`/`fragment`/`port` for inputs that
#      *contain* the delimiter, so `https://host?`, `https://host#` and
#      `https://host:` were normalized into valid origins.
#
# Header tests send repeated fields as a list of tuples, which httpx transmits
# as genuine repeated ASGI header entries (verified: `getlist()` sees both).
# ===========================================================================

_ORIGIN_A = "https://app.example.com"
_ORIGIN_EVIL = "https://evil.example"


def _post_raw_headers(client, header_pairs, cookies=None):
    """POST with an explicit ordered header list, so duplicates survive."""
    token = "csrf-token-value"
    pairs = [
        (PROXY_HEADER, SECRET),
        ("x-csrf-token", token),
        *header_pairs,
    ]
    return client.post(
        "/api/auth/login",
        json={"email": "a@b.test", "password": "x"},
        headers=pairs,
        cookies=cookies if cookies is not None else {CSRF_COOKIE: token},
    )


def _is_origin_rejection(response):
    """True when the request was turned away by the origin/CSRF gate."""
    if response.status_code != 403:
        return False
    return "csrf" in response.json().get("detail", "").lower()


def _passed_origin_gate(response):
    """Gate passed *and* the request reached auth (not a 5xx mask)."""
    assert response.status_code < 500, response.text
    return not _is_origin_rejection(response)


class TestDuplicateOriginHeaders:
    """More than one Origin field must reject, never silently pick one."""

    def test_two_identical_origins_rejected(self, monkeypatch, proxied, isolated_db):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(
            TestClient(app), [("origin", _ORIGIN_A), ("origin", _ORIGIN_A)]
        )
        assert _is_origin_rejection(response), response.text

    def test_valid_then_malicious_origin_rejected(self, monkeypatch, proxied, isolated_db):
        """The defect: `get()` returns the valid first value and ignores the attack."""
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(
            TestClient(app), [("origin", _ORIGIN_A), ("origin", _ORIGIN_EVIL)]
        )
        assert _is_origin_rejection(response), response.text

    def test_malicious_then_valid_origin_rejected(self, monkeypatch, proxied, isolated_db):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(
            TestClient(app), [("origin", _ORIGIN_EVIL), ("origin", _ORIGIN_A)]
        )
        assert _is_origin_rejection(response), response.text

    def test_comma_combined_origin_values_rejected(self, monkeypatch, proxied, isolated_db):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(
            TestClient(app), [("origin", f"{_ORIGIN_A}, {_ORIGIN_EVIL}")]
        )
        assert _is_origin_rejection(response), response.text

    def test_empty_origin_field_rejected(self, monkeypatch, proxied, isolated_db):
        """An empty Origin is present-but-invalid, not absent."""
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(TestClient(app), [("origin", "")])
        assert _is_origin_rejection(response), response.text

    def test_empty_origin_does_not_fall_back_to_valid_referer(
        self, monkeypatch, proxied, isolated_db
    ):
        """A present-but-empty Origin must not silently defer to the Referer."""
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(
            TestClient(app),
            [("origin", ""), ("referer", f"{_ORIGIN_A}/history")],
        )
        assert _is_origin_rejection(response), response.text


class TestDuplicateRefererHeaders:
    """Referer is only consulted when Origin is absent, and must be unique."""

    def test_two_identical_referers_rejected(self, monkeypatch, proxied, isolated_db):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(
            TestClient(app),
            [("referer", f"{_ORIGIN_A}/a"), ("referer", f"{_ORIGIN_A}/a")],
        )
        assert _is_origin_rejection(response), response.text

    def test_conflicting_referers_rejected(self, monkeypatch, proxied, isolated_db):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(
            TestClient(app),
            [("referer", f"{_ORIGIN_A}/a"), ("referer", f"{_ORIGIN_EVIL}/a")],
        )
        assert _is_origin_rejection(response), response.text

    def test_empty_referer_rejected(self, monkeypatch, proxied, isolated_db):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(TestClient(app), [("referer", "")])
        assert _is_origin_rejection(response), response.text

    def test_valid_single_origin_beats_conflicting_referer(
        self, monkeypatch, proxied, isolated_db
    ):
        """Origin precedence is preserved: a bad Referer is irrelevant."""
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(
            TestClient(app),
            [("origin", _ORIGIN_A), ("referer", f"{_ORIGIN_EVIL}/a")],
        )
        assert _passed_origin_gate(response), response.text

    def test_no_origin_and_no_referer_keeps_existing_policy(
        self, monkeypatch, proxied, isolated_db
    ):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(TestClient(app), [])
        assert _passed_origin_gate(response), response.text


class TestEmptyUrlDelimitersConfiguredOrigin:
    """Configured origin must reject present-but-empty delimiters."""

    @pytest.mark.parametrize(
        "raw",
        [
            "https://app.example.com?",
            "https://app.example.com#",
            "https://app.example.com:",
            "http://app.example.com:",
            "https://[::1]:",
            "https://app.example.com:?",
            "https://app.example.com:#",
        ],
    )
    def test_rejected(self, raw):
        from app.config import normalize_frontend_origin

        with pytest.raises(RuntimeError):
            normalize_frontend_origin(raw)

    @pytest.mark.parametrize(
        "raw, expected",
        [
            ("https://app.example.com", "https://app.example.com"),
            ("https://app.example.com/", "https://app.example.com"),
            ("https://app.example.com:443", "https://app.example.com"),
            ("http://app.example.com:80", "http://app.example.com"),
            ("https://app.example.com:8443", "https://app.example.com:8443"),
            ("https://[::1]", "https://[::1]"),
            ("https://[::1]:443", "https://[::1]"),
            ("https://[::1]:8443", "https://[::1]:8443"),
            ("https://[2001:db8::1]", "https://[2001:db8::1]"),
        ],
    )
    def test_still_accepts_supported_forms(self, raw, expected):
        from app.config import normalize_frontend_origin

        assert normalize_frontend_origin(raw) == expected


class TestEmptyUrlDelimitersIncoming:
    """Incoming Origin/Referer must reject present-but-empty delimiters."""

    @pytest.mark.parametrize(
        "raw",
        [
            "https://app.example.com?",
            "https://app.example.com#",
            "https://app.example.com:",
            "https://[::1]:",
        ],
    )
    def test_origin_rejects_empty_delimiters(self, raw):
        from app.main import _canonical_origin_header

        assert _canonical_origin_header(raw) == ""

    @pytest.mark.parametrize(
        "raw",
        [
            "https://app.example.com:/history",
            "https://[::1]:/history",
            "http://app.example.com:/x?y=1#z",
        ],
    )
    def test_referer_rejects_empty_authority_port(self, raw):
        from app.main import _canonical_referer_origin

        assert _canonical_referer_origin(raw) == ""

    @pytest.mark.parametrize(
        "raw, expected",
        [
            # Legitimate full URLs keep working, including non-default ports.
            ("https://app.example.com/", "https://app.example.com"),
            ("https://app.example.com/a/b?c=1#d", "https://app.example.com"),
            ("https://app.example.com:8443/scanner?source=history", "https://app.example.com:8443"),
            ("https://app.example.com:443/x", "https://app.example.com"),
            ("https://app.example.com/?", "https://app.example.com"),
        ],
    )
    def test_referer_still_accepts_valid_urls(self, raw, expected):
        from app.main import _canonical_referer_origin

        assert _canonical_referer_origin(raw) == expected

    @pytest.mark.parametrize(
        "raw",
        [
            "https://app.example.com?",
            "https://app.example.com#",
            "https://app.example.com:",
        ],
    )
    def test_empty_delimiters_in_origin_rejected_through_asgi(
        self, monkeypatch, proxied, isolated_db, raw
    ):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(TestClient(app), [("origin", raw)])
        assert _is_origin_rejection(response), response.text

    def test_empty_port_in_referer_rejected_through_asgi(
        self, monkeypatch, proxied, isolated_db
    ):
        from app.main import app

        monkeypatch.setattr(proxied, "SENTINEL_FRONTEND_ORIGIN", _ORIGIN_A)
        response = _post_raw_headers(
            TestClient(app), [("referer", "https://app.example.com:/history")]
        )
        assert _is_origin_rejection(response), response.text


# ===========================================================================
# PR #16 remediation regressions (F3, F6)
# ===========================================================================


def _call_raw_asgi(method, path, header_pairs, body=b"{}"):
    """Drive the ASGI app with raw latin-1 header bytes; return (status, headers, body)."""
    from app.main import app

    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "query_string": b"",
        "root_path": "",
        "headers": [(b"host", b"testserver"), *header_pairs],
        "client": ("127.0.0.1", 1234),
        "server": ("testserver", 80),
    }
    messages = []

    async def receive():
        return {"type": "http.request", "body": body, "more_body": False}

    async def send(message):
        messages.append(message)

    asyncio.run(app(scope, receive, send))
    start = next(m for m in messages if m["type"] == "http.response.start")
    headers = {
        k.decode("latin-1"): v.decode("latin-1") for k, v in start["headers"]
    }
    resp_body = b"".join(
        m.get("body", b"") for m in messages if m["type"] == "http.response.body"
    )
    return start["status"], headers, resp_body


class TestNonAsciiCsrfToken:
    """F3: a non-ASCII CSRF token pair must be a plain 403, never a 500.

    `secrets.compare_digest` on non-ASCII `str` values raises TypeError,
    which previously surfaced as a 500 and let a caller distinguish
    "malformed" from "wrong". The comparison is now byte-safe.
    """

    def _login_headers(self, cookie_token, header_token, payload=b"{}"):
        return [
            (b"content-type", b"application/json"),
            (b"content-length", str(len(payload)).encode()),
            (PROXY_HEADER.encode(), SECRET.encode()),
            (b"cookie", b"sentinel_csrf=" + cookie_token),
            (b"x-csrf-token", header_token),
        ]

    def test_matching_non_ascii_tokens_do_not_500(self, proxied, isolated_db):
        payload = b'{"email":"a@b.test","password":"x"}'
        status, headers, body = _call_raw_asgi(
            "POST",
            "/api/auth/login",
            self._login_headers(b"\x80abc", b"\x80abc", payload),
            body=payload,
        )
        # Byte-safe comparison treats equal values as equal (the pair passes
        # the CSRF gate and fails only at credential authentication: 401).
        # The regression being pinned is the TypeError-turned-500; the
        # status must be a handled 4xx, never 500.
        assert status == 401, body
        assert b"Internal server error" not in body
        assert headers.get("cache-control") == "private, no-store"

    def test_mismatched_non_ascii_tokens_rejected_not_500(self, proxied):
        status, _, body = _call_raw_asgi(
            "POST",
            "/api/auth/login",
            self._login_headers(b"\x80abc", b"\x81xyz"),
        )
        assert status == 403, body

    def test_secret_safe_equal_tolerates_non_ascii(self):
        from app.main import secret_safe_equal

        assert secret_safe_equal("\x80abc", "\x80abc") is True
        assert secret_safe_equal("\x80abc", "\x80abd") is False


class TestBareApiCacheControl:
    """F6: no-store applies to `/api` itself, not only `/api/...`."""

    def test_is_api_path_boundaries(self):
        from app.main import _is_api_path

        assert _is_api_path("/api") is True
        assert _is_api_path("/api/") is True
        assert _is_api_path("/api/auth/me") is True
        assert _is_api_path("/apix") is False
        assert _is_api_path("/apiary") is False
        assert _is_api_path("/") is False

    @pytest.mark.parametrize("path", ["/api", "/api/"])
    def test_bare_api_404_has_no_store_headers(self, proxied, path):
        from app.main import app

        response = TestClient(app).get(path, headers={PROXY_HEADER: SECRET})
        assert response.status_code == 404
        _assert_no_store(response, f"bare api {path}")
