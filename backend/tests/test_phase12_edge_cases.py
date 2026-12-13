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
