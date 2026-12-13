import assert from "node:assert/strict";
import test from "node:test";

import {
  apiBaseUrlGuard,
  classifyIpLiteral,
  isDeploymentBuild,
  validateApiBaseUrl,
} from "./validate-api-base-url.mjs";

/** The exact value that used to be committed in `frontend/.env.production`. */
const HISTORICAL_PLACEHOLDER = "https://your-render-backend-url.onrender.com";

test("accepts a real https backend origin", () => {
  const res = validateApiBaseUrl("https://ai-phishing-detector-backend.onrender.com");
  assert.equal(res.level, "ok");
  assert.equal(res.code, "ok");
});

test("rejects a trailing slash so request paths cannot become double-slash URLs", () => {
  const res = validateApiBaseUrl("https://api.sentinel-defense.com/");
  assert.equal(res.level, "error");
  assert.equal(res.code, "trailing-slash");
});

test("rejects the historical committed placeholder in every build mode", () => {
  for (const deployment of [false, true]) {
    const res = validateApiBaseUrl(HISTORICAL_PLACEHOLDER, { deployment });
    assert.equal(res.level, "error", `deployment=${deployment}`);
    assert.equal(res.code, "placeholder");
  }
});

test("rejects other unreplaced placeholder shapes", () => {
  for (const value of [
    "https://your-domain.example",
    "https://backend.changeme",
    "https://api.example.com",
    "https://sentinel.invalid",
    "https://sentinel.test",
  ]) {
    assert.equal(validateApiBaseUrl(value).level, "error", value);
  }
});

test("an unset variable warns for local builds and fails a deployment build", () => {
  for (const value of [undefined, null, "", "   "]) {
    const local = validateApiBaseUrl(value, { deployment: false });
    assert.equal(local.level, "warning");
    assert.equal(local.code, "missing");

    const deployed = validateApiBaseUrl(value, { deployment: true });
    assert.equal(deployed.level, "error");
    assert.equal(deployed.code, "missing");
  }
});

test("loopback is a warning locally but blocks a deployment build", () => {
  for (const value of [
    "http://127.0.0.1:8000",
    "http://localhost:8000",
    "http://127.0.1.5:8000",
    "http://[::1]:8000",
  ]) {
    const local = validateApiBaseUrl(value, { deployment: false });
    assert.equal(local.level, "warning", value);
    assert.equal(local.code, "loopback");

    const deployed = validateApiBaseUrl(value, { deployment: true });
    assert.equal(deployed.level, "error", value);
    assert.equal(deployed.code, "loopback");
  }
});

test("localhost subdomains and trailing-dot localhost are blocked in deployment builds", () => {
  for (const value of [
    "https://api.localhost",
    "https://localhost.",
    "https://api.localhost.",
  ]) {
    const deployed = validateApiBaseUrl(value, { deployment: true });
    assert.equal(deployed.level, "error", value);
    assert.equal(deployed.code, "loopback", value);
  }
});

test("rejects a path in the base URL because the client appends /api/...", () => {
  const res = validateApiBaseUrl("https://api.sentinel-defense.com/api");
  assert.equal(res.level, "error");
  assert.equal(res.code, "path");
});

test("rejects query strings and fragments", () => {
  assert.equal(validateApiBaseUrl("https://api.sentinel-defense.com?x=1").code, "query");
  assert.equal(validateApiBaseUrl("https://api.sentinel-defense.com#f").code, "query");
});

test("rejects malformed, non-http and credentialed values", () => {
  assert.equal(validateApiBaseUrl("not-a-url").code, "malformed");
  assert.equal(validateApiBaseUrl("api.sentinel-defense.com").code, "malformed");
  assert.equal(validateApiBaseUrl("ftp://api.sentinel-defense.com").code, "scheme");
  assert.equal(validateApiBaseUrl("https://user:pass@api.sentinel-defense.com").code, "credentials");
});

test("plain http is allowed locally but rejected for a deployment build", () => {
  const local = validateApiBaseUrl("http://api.sentinel-defense.com", { deployment: false });
  assert.equal(local.level, "ok");

  const deployed = validateApiBaseUrl("http://api.sentinel-defense.com", { deployment: true });
  assert.equal(deployed.level, "error");
  assert.equal(deployed.code, "insecure");
});

test("deployment builds are detected from the environment, not assumed", () => {
  assert.equal(isDeploymentBuild({}), false);
  assert.equal(isDeploymentBuild({ VERCEL: "1" }), true);
  assert.equal(isDeploymentBuild({ VERCEL: "0" }), false);
  assert.equal(isDeploymentBuild({ SENTINEL_REQUIRE_API_BASE_URL: "1" }), true);
});

function runGuard(value, env = {}) {
  const contexts = [];
  const plugin = apiBaseUrlGuard({ value, env });
  const context = {
    error(message) {
      contexts.push({ kind: "error", message });
      throw new Error(message);
    },
    warn(message) {
      contexts.push({ kind: "warning", message });
    },
  };
  assert.equal(plugin.name, "sentinel:api-base-url-guard");
  assert.equal(plugin.apply, "build");
  let thrown;
  try {
    plugin.buildStart.call(context);
  } catch (err) {
    thrown = err;
  }
  return { contexts, thrown };
}

test("guard fails a deployment build that still holds the placeholder", () => {
  const { contexts, thrown } = runGuard(HISTORICAL_PLACEHOLDER, { VERCEL: "1" });
  assert.ok(thrown, "build must abort");
  assert.equal(contexts[0].kind, "error");
  assert.match(contexts[0].message, /placeholder/i);
});

test("guard only warns a local build without a configured origin", () => {
  const { contexts, thrown } = runGuard(undefined, {});
  assert.equal(thrown, undefined);
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].kind, "warning");
});

test("guard stays silent for a valid configured origin", () => {
  const { contexts, thrown } = runGuard("https://api.sentinel-defense.com", { VERCEL: "1" });
  assert.equal(thrown, undefined);
  assert.deepEqual(contexts, []);
});

// ---------------------------------------------------------------------------
// IP-literal classification (IANA special-purpose registries)
// ---------------------------------------------------------------------------

/**
 * Non-globally-routable literals, with the diagnosis each must produce.
 * Ranges follow the IANA IPv4/IPv6 Special-Purpose Address Registries.
 */
const NON_PUBLIC_IP_LITERALS = [
  // IPv4
  ["https://10.0.0.5", "private", "RFC1918 10/8"],
  ["https://172.16.0.1", "private", "RFC1918 172.16/12"],
  ["https://192.168.1.10", "private", "RFC1918 192.168/16"],
  ["https://100.64.0.1", "shared", "CGNAT 100.64/10"],
  ["https://169.254.1.1", "link-local", "link-local 169.254/16"],
  ["https://192.0.2.1", "documentation", "TEST-NET-1"],
  ["https://198.51.100.1", "documentation", "TEST-NET-2"],
  ["https://203.0.113.1", "documentation", "TEST-NET-3"],
  ["https://224.0.0.1", "multicast", "multicast 224/4"],
  ["https://198.18.0.1", "benchmarking", "benchmarking 198.18/15"],
  ["https://255.255.255.255", "reserved", "limited broadcast"],
  ["https://0.0.0.0", "loopback", "unspecified/this-network", "reserved"],
  // IPv6
  ["https://[fc00::1]", "private", "unique-local"],
  ["https://[fd12:3456::1]", "private", "unique-local"],
  ["https://[fe80::1]", "link-local", "IPv6 link-local"],
  ["https://[2001:db8::1]", "documentation", "IPv6 documentation"],
  ["https://[ff02::1]", "multicast", "IPv6 multicast"],
  ["https://[::ffff:10.0.0.5]", "private", "IPv4-mapped RFC1918"],
];

test("every non-public IP literal fails a deployment build", () => {
  for (const [value, expectedCode, why] of NON_PUBLIC_IP_LITERALS) {
    const res = validateApiBaseUrl(value, { deployment: true });
    assert.equal(res.level, "error", `${value} (${why}) must fail deployment validation`);
    assert.equal(res.code, expectedCode, `${value} (${why})`);
  }
});

test("non-public IP literals classify to the expected range", () => {
  for (const [value, , why, classifierCode] of NON_PUBLIC_IP_LITERALS) {
    const host = new URL(value).hostname.replace(/^\[(.*)\]$/, "$1");
    const cls = classifyIpLiteral(host);
    assert.ok(cls, `${value} must parse as an IP literal`);
    assert.notEqual(cls.code, "public", `${value} (${why}) must not classify public`);
    if (classifierCode) {
      // 0.0.0.0 keeps the legacy `loopback` code one layer up; the classifier
      // itself reports `reserved` from 0.0.0.0/8.
      assert.equal(cls.code, classifierCode, `${value} (${why})`);
    }
  }
});

test("private RFC1918 origins remain usable locally with a warning only", () => {
  for (const value of ["http://10.0.0.5:8000", "http://172.16.0.1:8000", "https://192.168.1.10"]) {
    const local = validateApiBaseUrl(value, { deployment: false });
    assert.equal(local.level, "warning", value);
    assert.equal(local.code, "private");
  }
});

test("non-RFC1918 non-public ranges fail even for a local build", () => {
  // These can never serve a real backend, so they are not a local-dev convenience.
  for (const [value, expectedCode] of [
    ["http://169.254.1.1", "link-local"],
    ["http://192.0.2.1", "documentation"],
    ["http://[fe80::1]", "link-local"],
    ["http://[2001:db8::1]", "documentation"],
  ]) {
    const local = validateApiBaseUrl(value, { deployment: false });
    assert.equal(local.level, "error", value);
    assert.equal(local.code, expectedCode, value);
  }
});

test("globally routable IP literals are accepted in a deployment build", () => {
  for (const value of [
    "https://8.8.8.8",
    "https://1.1.1.1",
    "https://[2606:4700:4700::1111]",
    "https://[2001:4860:4860::8888]",
    "https://[::ffff:8.8.8.8]",
  ]) {
    const res = validateApiBaseUrl(value, { deployment: true });
    assert.equal(res.level, "ok", `${value} must be accepted`);
    assert.equal(res.code, "ok");
  }
});

test("URL canonicalisation cannot smuggle a non-public address past the check", () => {
  // WHATWG URL parsing rewrites hex / octal / integer / shortened IPv4 forms to
  // dotted-quad, so classification always sees the canonical address.
  const bypasses = [
    "https://0x7f.0.0.1",
    "https://2130706433",
    "https://0x7f000001",
    "https://127.1",
    "https://0177.0.0.1",
    "https://0x0a.0.0.5",
    "https://167772165",
    "https://192.168.257",
    "https://10.1",
  ];
  for (const value of bypasses) {
    const res = validateApiBaseUrl(value, { deployment: true });
    assert.equal(res.level, "error", `${value} must not bypass classification`);
    assert.ok(
      res.code === "loopback" || res.code === "private",
      `${value} classified as ${res.code}`,
    );
  }
});

test("hostnames are not mistaken for IP literals", () => {
  for (const host of ["api.sentinel-defense.com", "8.8.8.8.8", "not-an-ip", "example.org"]) {
    assert.equal(classifyIpLiteral(host), null, host);
  }
});

test("0.0.0.0 keeps its established loopback diagnosis", () => {
  // Backward compatibility: the unspecified address is listed in
  // LOOPBACK_HOSTNAMES and is caught before IP classification runs, so its code
  // and message stay exactly as they were.
  const deployed = validateApiBaseUrl("https://0.0.0.0", { deployment: true });
  assert.equal(deployed.level, "error");
  assert.equal(deployed.code, "loopback");
});
