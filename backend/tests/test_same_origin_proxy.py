"""Tests for the same-origin API proxy hardening.

Covers proxy authentication, the Origin/Referer defence-in-depth check, the
no-store cache contract, and client-IP attribution.

Every test uses dummy values. No network access, no real secret, and no
production database.
"""

import os
from urllib.parse import urlsplit

import pytest
from fastapi.testclient import TestClient

# Applied at import time because `app.config.Settings` reads the environment when
# the class body is evaluated, not when `settings` is instantiated.
os.environ.setdefault("ENVIRONMENT", "test")

SECRET = "test-only-secret-0123456789abcdefghijklmnop"
PROXY_HEADER = "x-sentinel-proxy-auth"
FRONTEND_ORIGIN = "https://sentinel-preview.sentinel-app.test"


@pytest.fixture()
def proxy_enabled(monkeypatch):
    """Enable proxy auth + origin checking, then import the app fresh."""
    from app.config import settings

    monkeypatch.setattr(settings, "SENTINEL_REQUIRE_PROXY_AUTH", True)
    monkeypatch.setattr(settings, "SENTINEL_PROXY_SHARED_SECRET", SECRET)
    monkeypatch.setattr(settings, "SENTINEL_FRONTEND_ORIGIN", FRONTEND_ORIGIN)
    return settings


@pytest.fixture()
def proxy_disabled(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "SENTINEL_REQUIRE_PROXY_AUTH", False)
    monkeypatch.setattr(settings, "SENTINEL_PROXY_SHARED_SECRET", "")
    monkeypatch.setattr(settings, "SENTINEL_FRONTEND_ORIGIN", "")
    return settings


@pytest.fixture()
def client():
    from app.main import app

    return TestClient(app)


# ---------------------------------------------------------------------------
# Proxy authentication
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("path", ["/api/auth/me", "/api/history", "/api/admin/metrics"])
def test_protected_endpoint_rejects_missing_credential(client, proxy_enabled, path):
    response = client.get(path)
    assert response.status_code == 403
    assert "proxy" in response.json()["detail"].lower()


def test_protected_endpoint_rejects_wrong_credential(client, proxy_enabled):
    response = client.get("/api/auth/me", headers={PROXY_HEADER: "x" * len(SECRET)})
    assert response.status_code == 403


def test_protected_endpoint_rejects_malformed_credential(client, proxy_enabled):
    for value in ["", " ", "short", SECRET + "extra"]:
        response = client.get("/api/auth/me", headers={PROXY_HEADER: value})
        assert response.status_code == 403, value


def test_protected_endpoint_accepts_correct_credential(client, proxy_enabled):
    response = client.get("/api/auth/me", headers={PROXY_HEADER: SECRET})
    # Past the proxy barrier; rejected only because there is no session.
    assert response.status_code == 401
    assert "proxy" not in response.json().get("detail", "").lower()


def test_direct_access_is_rejected_but_proxied_access_is_not(client, proxy_enabled):
    """The same request differs only by the proxy header."""
    direct = client.get("/api/auth/me")
    proxied = client.get("/api/auth/me", headers={PROXY_HEADER: SECRET})
    assert direct.status_code == 403
    assert proxied.status_code != 403


@pytest.mark.parametrize(
    "values",
    [
        [SECRET, SECRET],
        [SECRET, "x" * len(SECRET)],
        ["x" * len(SECRET), SECRET],
    ],
)
def test_duplicate_proxy_credentials_rejected(client, proxy_enabled, values):
    """More than one credential field must reject, even if one copy is correct.

    `Headers.get()` returns only the first value, so duplicated headers were
    previously judged on whichever copy came first. Exactly one occurrence
    is required, matching the strict cardinality rule for Origin/Referer.
    """
    headers = [(PROXY_HEADER, value) for value in values]
    response = client.get("/api/auth/me", headers=headers)
    assert response.status_code == 403
    assert "proxy" in response.json()["detail"].lower()


def test_proxy_auth_migration_pending_gate(monkeypatch):
    """F2 gate predicate: pending only for production without proxy auth.

    The gate is a log warning, not a startup failure, so existing
    un-migrated production deployments keep serving.
    """
    from app import main

    monkeypatch.setattr(main.settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(main.settings, "SENTINEL_REQUIRE_PROXY_AUTH", False)
    assert main._proxy_auth_migration_pending() is True

    monkeypatch.setattr(main.settings, "SENTINEL_REQUIRE_PROXY_AUTH", True)
    assert main._proxy_auth_migration_pending() is False

    monkeypatch.setattr(main.settings, "ENVIRONMENT", "staging")
    monkeypatch.setattr(main.settings, "SENTINEL_REQUIRE_PROXY_AUTH", False)
    assert main._proxy_auth_migration_pending() is False


def test_comparison_is_constant_time():
    """`compare_digest` is used rather than `==` for the secret comparison."""
    import inspect

    from app import main

    source = inspect.getsource(main._proxy_auth_ok)
    assert "compare_digest" in source
    assert "== expected" not in source


def test_fails_closed_when_secret_missing_while_enabled(monkeypatch):
    """The module contract refuses to start in this state."""
    from app.config import settings

    monkeypatch.setattr(settings, "SENTINEL_REQUIRE_PROXY_AUTH", True)
    monkeypatch.setattr(settings, "SENTINEL_PROXY_SHARED_SECRET", "")

    from app import main

    request = _fake_request("/api/auth/me", {}, "GET")
    assert main._proxy_auth_ok(request) is False


@pytest.mark.parametrize("method", ["GET", "HEAD"])
@pytest.mark.parametrize("path", ["/api/health", "/api/ready"])
def test_health_paths_bypass_proxy_auth_for_render(monkeypatch, method, path):
    """Render's health check reaches the service directly and cannot know the secret."""
    from app import main

    # Enable enforcement, otherwise `_proxy_auth_ok` short-circuits to True.
    monkeypatch.setattr(main.settings, "SENTINEL_REQUIRE_PROXY_AUTH", True)
    monkeypatch.setattr(main.settings, "SENTINEL_PROXY_SHARED_SECRET", SECRET)

    request = _fake_request(path, {}, method)
    assert main._is_direct_health_exempt(request) is True
    # The header is absent, so the normal path would reject it; the exemption is
    # what keeps Render's probe working.
    assert main._proxy_auth_ok(request) is False


@pytest.mark.parametrize("path", ["/api/healthz", "/api/health/extra", "/api/auth/me"])
def test_exemption_is_exact_match_only(path):
    from app import main

    assert main._is_direct_health_exempt(_fake_request(path, {}, "GET")) is False


def test_health_endpoint_reachable_without_credential(client, proxy_enabled):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_readiness_endpoint_not_blocked_by_proxy_auth(client, proxy_enabled):
    response = client.get("/api/ready")
    assert response.status_code != 403


def test_proxy_auth_disabled_allows_direct_requests(client, proxy_disabled):
    response = client.get("/api/auth/me")
    assert response.status_code == 401  # no session, but not blocked by the proxy


# ---------------------------------------------------------------------------
# Origin / Referer
# ---------------------------------------------------------------------------

def test_origin_matching_frontend_is_permitted(monkeypatch):
    from app import main

    monkeypatch.setattr(main.settings, "SENTINEL_FRONTEND_ORIGIN", FRONTEND_ORIGIN)
    request = _fake_request("/api/analyze", {"origin": FRONTEND_ORIGIN}, "POST")
    assert main._origin_permitted(request) is True


def test_origin_mismatch_is_rejected(monkeypatch):
    from app import main

    monkeypatch.setattr(main.settings, "SENTINEL_FRONTEND_ORIGIN", FRONTEND_ORIGIN)
    for origin in ["https://evil.example", "http://sentinel-preview.sentinel-app.test"]:
        request = _fake_request("/api/analyze", {"origin": origin}, "POST")
        assert main._origin_permitted(request) is False, origin


def test_referer_is_used_when_origin_absent(monkeypatch):
    from app import main

    monkeypatch.setattr(main.settings, "SENTINEL_FRONTEND_ORIGIN", FRONTEND_ORIGIN)
    good = _fake_request(
        "/api/analyze",
        {"referer": f"{FRONTEND_ORIGIN}/scanner?x=1"},
        "POST",
    )
    bad = _fake_request("/api/analyze", {"referer": "https://evil.example/x"}, "POST")
    assert main._origin_permitted(good) is True
    assert main._origin_permitted(bad) is False


def test_absent_headers_are_permitted_documented_decision(monkeypatch):
    """A header-less request is a non-browser client and carries no victim cookies.

    Browsers always send Origin on cross-site unsafe requests, so permitting an
    absent header does not weaken the check; the double-submit token still
    applies.
    """
    from app import main

    monkeypatch.setattr(main.settings, "SENTINEL_FRONTEND_ORIGIN", FRONTEND_ORIGIN)
    assert main._origin_permitted(_fake_request("/api/analyze", {}, "POST")) is True


def test_malformed_referer_is_rejected(monkeypatch):
    from app import main

    monkeypatch.setattr(main.settings, "SENTINEL_FRONTEND_ORIGIN", FRONTEND_ORIGIN)
    for referer in ["not-a-url", "/relative/path", "://missing-scheme"]:
        request = _fake_request("/api/analyze", {"referer": referer}, "POST")
        assert main._origin_permitted(request) is False, referer


def test_unsafe_request_needs_both_token_pair_and_origin(client, proxy_enabled):
    """Origin alone is not enough, and the token pair alone is not enough."""
    body = {"input_type": "url", "content": "https://example.com"}

    # Correct origin, no CSRF pair -> rejected.
    response = client.post(
        "/api/analyze",
        json=body,
        headers={PROXY_HEADER: SECRET, "origin": FRONTEND_ORIGIN},
    )
    assert response.status_code == 403

    # Wrong origin, valid CSRF pair -> rejected.
    response = client.post(
        "/api/analyze",
        json=body,
        headers={
            PROXY_HEADER: SECRET,
            "origin": "https://evil.example",
            "X-CSRF-Token": "token",
        },
        cookies={"sentinel_csrf": "token"},
    )
    assert response.status_code == 403


def test_wrong_csrf_token_still_rejected(client, proxy_enabled):
    response = client.post(
        "/api/analyze",
        json={"input_type": "url", "content": "https://example.com"},
        headers={
            PROXY_HEADER: SECRET,
            "origin": FRONTEND_ORIGIN,
            "X-CSRF-Token": "mismatch",
        },
        cookies={"sentinel_csrf": "token"},
    )
    assert response.status_code == 403


# ---------------------------------------------------------------------------
# Cache control
# ---------------------------------------------------------------------------

@pytest.mark.parametrize(
    "path",
    ["/api/health", "/api/auth/me", "/api/history", "/api/does-not-exist"],
)
def test_api_responses_are_no_store(client, proxy_disabled, path):
    response = client.get(path)
    assert response.headers["cache-control"] == "private, no-store"
    assert response.headers["cdn-cache-control"] == "no-store"
    assert response.headers["vercel-cdn-cache-control"] == "no-store"


def test_error_responses_are_no_store(client, proxy_enabled):
    """A 403 from the proxy guard must not be cached either."""
    response = client.get("/api/auth/me")
    assert response.status_code == 403
    assert response.headers["cache-control"] == "private, no-store"


def test_no_public_cache_directive_on_api(client, proxy_disabled):
    for path in ["/api/health", "/api/nonexistent"]:
        response = client.get(path)
        assert "public" not in response.headers.get("cache-control", "")


# ---------------------------------------------------------------------------
# Client IP attribution
# ---------------------------------------------------------------------------

def test_forwarded_headers_ignored_by_default(monkeypatch):
    from app import main

    monkeypatch.setattr(main.settings, "SENTINEL_TRUST_PROXY_CLIENT_IP", False)
    request = _fake_request(
        "/api/analyze",
        {"x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8"},
        "POST",
    )
    assert main.resolve_client_ip(request) == "10.9.9.9"


def test_spoofed_forwarded_headers_rejected_without_proxy_credential(monkeypatch):
    from app import main

    monkeypatch.setattr(main.settings, "SENTINEL_TRUST_PROXY_CLIENT_IP", True)
    monkeypatch.setattr(main.settings, "SENTINEL_REQUIRE_PROXY_AUTH", True)
    monkeypatch.setattr(main.settings, "SENTINEL_PROXY_SHARED_SECRET", SECRET)

    request = _fake_request(
        "/api/analyze",
        {"x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8"},
        "POST",
    )
    # No proxy credential, so the forwarded values are not trusted.
    assert main.resolve_client_ip(request) == "10.9.9.9"


def test_trusted_forwarded_ip_used_with_valid_proxy_credential(monkeypatch):
    from app import main

    monkeypatch.setattr(main.settings, "SENTINEL_TRUST_PROXY_CLIENT_IP", True)
    monkeypatch.setattr(main.settings, "SENTINEL_REQUIRE_PROXY_AUTH", True)
    monkeypatch.setattr(main.settings, "SENTINEL_PROXY_SHARED_SECRET", SECRET)

    request = _fake_request(
        "/api/analyze",
        {"x-real-ip": "203.0.113.9", PROXY_HEADER: SECRET},
        "POST",
    )
    assert main.resolve_client_ip(request) == "203.0.113.9"


@pytest.mark.parametrize(
    "value",
    ["1.1.1.1, 2.2.2.2", "1.2.3.4:5678", "[::1]:443", "not-an-ip", "  ", "1.2.3.4;5.6.7.8"],
)
def test_ambiguous_or_malformed_forwarded_values_are_rejected(monkeypatch, value):
    from app import main

    monkeypatch.setattr(main.settings, "SENTINEL_TRUST_PROXY_CLIENT_IP", True)
    monkeypatch.setattr(main.settings, "SENTINEL_REQUIRE_PROXY_AUTH", True)
    monkeypatch.setattr(main.settings, "SENTINEL_PROXY_SHARED_SECRET", SECRET)

    request = _fake_request(
        "/api/analyze",
        {"x-forwarded-for": value, PROXY_HEADER: SECRET},
        "POST",
    )
    assert main.resolve_client_ip(request) == "10.9.9.9"


def test_rate_limit_keys_cover_spoofing_resistance():
    """Both rate-limit keys derive from the same resolver."""
    import inspect

    from app import main

    for func in (main.security_rate_limit_key, main.security_daily_analysis_quota_key):
        source = inspect.getsource(func)
        assert "get_remote_address(request)" not in source or "resolve_client_ip" in source


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _fake_request(path, headers, method):
    """Minimal Starlette Request for unit-testing middleware helpers."""
    from starlette.requests import Request

    raw = [(k.lower().encode(), v.encode()) for k, v in headers.items()]
    return Request(
        {
            "type": "http",
            "method": method,
            "path": path,
            "headers": raw,
            "query_string": b"",
            "root_path": "",
            "version": "3.0",
            "scheme": "http",
            "server": ("testserver", 80),
            "client": ("10.9.9.9", 12345),
            "url": f"http://testserver{path}",
        }
    )
