"""Regression tests for middleware ordering and cache-control coverage.

These tests exercise the real ASGI application. They do not assert on source
text or on `app.user_middleware` alone: ordering is proven by *observable
behaviour* — which layer short-circuits, and whether a database session is
opened before the proxy credential is checked.

The defect these lock down: `proxy_auth_guard` was registered with
`@app.middleware("http")`, and because Starlette's `add_middleware()` does
`user_middleware.insert(0, ...)`, it became the INNERMOST layer. A direct,
uncredentialed request therefore reached `auth_context_middleware` — which
opens a database session and resolves a session cookie — before being rejected.

Every test uses dummy values. No network access, no real secret, no production
database.
"""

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
    """Proxy auth on, with a known dummy secret."""
    from app.config import settings

    monkeypatch.setattr(settings, "SENTINEL_REQUIRE_PROXY_AUTH", True)
    monkeypatch.setattr(settings, "SENTINEL_PROXY_SHARED_SECRET", SECRET)
    monkeypatch.setattr(settings, "SENTINEL_FRONTEND_ORIGIN", FRONTEND_ORIGIN)
    return settings


@pytest.fixture()
def client():
    from app.main import app

    return TestClient(app)


@pytest.fixture()
def isolated_db():
    """Give this module its own database so it never depends on test order.

    Other modules install a session-wide `get_db` override at import time; this
    fixture keeps the login-path test deterministic regardless of what ran first.
    """
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    from app.db import Base, get_db
    from app.main import app

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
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


def _assert_no_store(response, label):
    for header in NO_STORE:
        value = response.headers.get(header)
        assert value is not None, f"{label}: missing {header} on a {response.status_code} response"
        if header == "Cache-Control":
            assert value == "private, no-store", f"{label}: {header}={value!r}"
        else:
            assert value == "no-store", f"{label}: {header}={value!r}"


# ---------------------------------------------------------------------------
# Ordering: proxy auth is an outer gate
# ---------------------------------------------------------------------------


def test_outermost_middleware_order_is_pinned():
    """Pin the layer order so a future `add_middleware` cannot displace it.

    `user_middleware[0]` is outermost. This complements the behavioural tests
    below rather than replacing them: it fails loudly on an accidental reorder,
    while the behaviour tests prove the security consequence.
    """
    from app.main import app

    layers = []
    for middleware in app.user_middleware:
        dispatch = middleware.kwargs.get("dispatch")
        layers.append(getattr(dispatch, "__name__", middleware.cls.__name__))

    assert layers.index("proxy_auth_guard") < layers.index("auth_context_middleware"), (
        "proxy auth must be outside database-backed session resolution"
    )
    assert layers.index("proxy_auth_guard") < layers.index("csrf_protection")
    assert layers.index("api_cache_control") < layers.index("proxy_auth_guard")
    assert layers.index("add_security_headers") < layers.index("api_cache_control")


def test_direct_request_rejected_before_session_resolution(proxied, monkeypatch):
    """A direct request must not cause a session lookup or a DB call.

    This is the security property, not just the ordering: if the guard ran after
    `auth_context_middleware`, a session cookie would be resolved (a database
    round trip) for a request that is about to be rejected.
    """
    import app.main as main

    calls = {"session_lookups": 0}
    original = main.get_user_id_from_session

    def counting_lookup(token, db):
        calls["session_lookups"] += 1
        return original(token, db)

    monkeypatch.setattr(main, "get_user_id_from_session", counting_lookup)

    from app.main import app

    client = TestClient(app)
    response = client.get("/api/auth/me", cookies={"sentinel_session": "a" * 43})

    assert response.status_code == 403
    assert calls["session_lookups"] == 0, (
        "session resolution ran for an uncredentialed direct request — "
        "proxy auth is not an outer gate"
    )


def test_direct_unsafe_request_never_reaches_csrf(proxied):
    """Without a proxy credential the response must be the proxy's, not CSRF's.

    The two rejections are distinguishable by their detail message, which is how
    this test proves the proxy layer short-circuited first.
    """
    from app.main import app

    client = TestClient(app)
    response = client.post("/api/auth/login", json={"email": "a@b.test", "password": "x"})

    assert response.status_code == 403
    assert "proxy" in response.json()["detail"].lower()


def test_valid_proxy_credential_reaches_the_next_layer(proxied):
    """A correct credential must pass through to the route (401 = no session)."""
    from app.main import app

    client = TestClient(app)
    response = client.get("/api/auth/me", headers={PROXY_HEADER: SECRET})

    assert response.status_code == 401
    assert "proxy" not in response.json().get("detail", "").lower()


def test_wrong_proxy_credential_is_indistinguishable_from_missing(proxied):
    from app.main import app

    client = TestClient(app)
    missing = client.get("/api/auth/me")
    wrong = client.get("/api/auth/me", headers={PROXY_HEADER: "x" * len(SECRET)})

    assert missing.status_code == wrong.status_code == 403
    assert missing.json() == wrong.json()


# ---------------------------------------------------------------------------
# Cache-control coverage of short-circuit responses
# ---------------------------------------------------------------------------


def test_proxy_auth_rejection_has_no_store_headers(proxied):
    from app.main import app

    client = TestClient(app)
    for path in ("/api/auth/me", "/api/history", "/api/analyze"):
        _assert_no_store(client.get(path), f"proxy rejection {path}")


def test_csrf_rejection_has_no_store_headers(proxied):
    """CSRF rejects after proxy auth passes, so this exercises the inner path."""
    from app.main import app

    client = TestClient(app)
    response = client.post(
        "/api/auth/login",
        json={"email": "a@b.test", "password": "x"},
        headers={PROXY_HEADER: SECRET},
    )
    assert response.status_code == 403
    assert "csrf" in response.json()["detail"].lower()
    _assert_no_store(response, "csrf rejection")


def test_origin_mismatch_rejection_has_no_store_headers(proxied):
    from app.main import app

    client = TestClient(app)
    response = client.post(
        "/api/auth/login",
        json={"email": "a@b.test", "password": "x"},
        headers={PROXY_HEADER: SECRET, "origin": "https://evil.example"},
    )
    assert response.status_code == 403
    _assert_no_store(response, "origin rejection")


def test_request_size_rejection_has_no_store_headers(proxied):
    from app.main import app

    client = TestClient(app)
    response = client.post(
        "/api/analyze",
        content=b"{}",
        headers={
            PROXY_HEADER: SECRET,
            "content-type": "application/json",
            "content-length": "9999999",
            "x-csrf-token": "t",
            "origin": FRONTEND_ORIGIN,
        },
        cookies={CSRF_COOKIE: "t"},
    )
    assert response.status_code == 413
    _assert_no_store(response, "size rejection")


def test_handled_error_has_no_store_headers(proxied):
    """A 404 raised inside the app is still covered by the cache layer."""
    from app.main import app

    client = TestClient(app)
    response = client.get("/api/does-not-exist", headers={PROXY_HEADER: SECRET})
    assert response.status_code == 404
    _assert_no_store(response, "handled 404")


def test_normal_response_has_no_store_headers(proxied):
    from app.main import app

    client = TestClient(app)
    _assert_no_store(client.get("/api/auth/me", headers={PROXY_HEADER: SECRET}), "normal 401")


# ---------------------------------------------------------------------------
# Exemptions and preserved behaviour
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("path", ["/api/health", "/api/ready"])
def test_health_and_readiness_exempt_without_credential(proxied, path):
    from app.main import app

    client = TestClient(app)
    response = client.get(path)
    assert response.status_code in (200, 503), f"{path} must be reachable without a credential"
    assert "proxy" not in response.text.lower()


@pytest.mark.parametrize(
    "path",
    [
        "/api/health/../auth/me",
        "/api/health/extra",
        "/api/ready/../auth/me",
        "/api/readyz",
        "/api/healthz",
    ],
)
def test_exemptions_are_exact_not_prefix(proxied, path):
    """Only the two literal probes are exempt; anything near them is not."""
    from app.main import app

    client = TestClient(app)
    response = client.get(path)
    assert response.status_code == 403, f"{path} must not be exempt"


def test_security_headers_still_present(proxied):
    from app.main import app

    client = TestClient(app)
    response = client.get("/api/health", headers={PROXY_HEADER: SECRET})
    for header in (
        "X-Content-Type-Options",
        "X-Frame-Options",
        "Referrer-Policy",
        "Permissions-Policy",
    ):
        assert header in response.headers, f"security header {header} lost"


def test_csrf_double_submit_still_enforced(proxied, isolated_db):
    """A valid token pair plus a matching Origin must get past CSRF."""
    from app.main import app

    client = TestClient(app)
    token = "csrf-token-value"
    response = client.post(
        "/api/auth/login",
        json={"email": "a@b.test", "password": "definitely-wrong"},
        headers={
            PROXY_HEADER: SECRET,
            "x-csrf-token": token,
            "origin": FRONTEND_ORIGIN,
        },
        cookies={CSRF_COOKIE: token},
    )
    # Passed CSRF: the failure is now authentication, not CSRF.
    assert response.status_code != 403 or "csrf" not in response.json().get("detail", "").lower()


def test_trusted_client_ip_is_still_off_by_default(proxied):
    from app.config import settings

    assert settings.SENTINEL_TRUST_PROXY_CLIENT_IP is False, (
        "trusted forwarded client IPs must remain disabled by default"
    )
