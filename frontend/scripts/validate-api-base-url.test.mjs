import assert from "node:assert/strict";
import test from "node:test";

import {
  GLOBALLY_REACHABLE_IPV4_EXCEPTIONS,
  GLOBALLY_REACHABLE_IPV6_EXCEPTIONS,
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

// ---------------------------------------------------------------------------
// IPv6 global-unicast policy
//
// IANA IPv6 Special-Purpose Address Registry, updated 2025-10-09.
// `2001::/23` is `Globally Reachable = False` with the footnote "Unless allowed
// by a more specific allocation", so its globally reachable more-specifics are
// modelled as explicit exceptions rather than by rejecting the parent outright.
// ---------------------------------------------------------------------------

const NON_GLOBALLY_REACHABLE_IPV6 = [
  // The three addresses this remediation was raised for.
  ["https://[2001:2::1]", "benchmarking", "2001:2::/48 benchmarking"],
  ["https://[100:0:0:1::1]", "reserved", "100:0:0:1::/64 dummy prefix"],
  ["https://[4000::1]", "reserved", "outside 2000::/3"],
  ["https://[8000::1]", "reserved", "outside 2000::/3"],
  // Rest of the 2000::/3 reserved and transition space.
  ["https://[2001:10::1]", "reserved", "2001:10::/28 deprecated ORCHID"],
  ["https://[2001::1]", "reserved", "2001::/32 TEREDO"],
  ["https://[2001:0:5ef5::1]", "reserved", "2001::/23 parent range"],
  ["https://[2001:1:2:3::1]", "reserved", "2001::/23 parent range"],
  ["https://[2001:2:1::1]", "reserved", "2001::/23 parent range"],
  ["https://[2001:db8::1]", "documentation", "documentation"],
  ["https://[3fff::1]", "documentation", "documentation"],
  ["https://[2002::1]", "reserved", "6to4"],
  ["https://[5f00::1]", "reserved", "SRv6 SIDs"],
  // Outside 2000::/3 entirely.
  ["https://[100::1]", "reserved", "discard-only"],
  ["https://[64:ff9b:1::1]", "private", "local-use translation"],
  ["https://[fe80::1]", "link-local", "link-local"],
  ["https://[fc00::1]", "private", "unique-local"],
  ["https://[ff02::1]", "multicast", "multicast"],
  ["https://[::1]", "loopback", "loopback"],
  ["https://[::]", "reserved", "unspecified"],
  ["https://[::ffff:10.0.0.5]", "private", "IPv4-mapped RFC1918"],
];

test("every non-globally-reachable IPv6 literal fails a deployment build", () => {
  for (const [value, expectedCode, why] of NON_GLOBALLY_REACHABLE_IPV6) {
    const res = validateApiBaseUrl(value, { deployment: true });
    assert.equal(res.level, "error", `${value} (${why}) must fail a deployment build`);
    assert.equal(res.code, expectedCode, `${value} (${why})`);
  }
});

test("the specific addresses reported as accepted are now rejected", () => {
  // Regression guard for the original report: these returned `ok` before.
  for (const value of ["https://[2001:2::1]", "https://[100:0:0:1::1]", "https://[4000::1]"]) {
    const res = validateApiBaseUrl(value, { deployment: true });
    assert.equal(res.level, "error", `${value} must not be accepted`);
  }
});

test("globally reachable more-specific exceptions of 2001::/23 are allowed", () => {
  // IANA: 2001::/23 is non-globally-reachable "unless allowed by a more
  // specific allocation"; each of these is individually marked True.
  const allowed = [
    "https://[2001:1::1]",
    "https://[2001:1::2]",
    "https://[2001:1::3]",
    "https://[2001:3::1]",
    "https://[2001:4:112::1]",
    "https://[2001:20::1]",
    "https://[2001:30::1]",
  ];
  for (const value of allowed) {
    const res = validateApiBaseUrl(value, { deployment: true });
    assert.equal(res.level, "ok", `${value} must be allowed as a documented exception`);
  }
});

test("every registered globally reachable exception is actually allowed", () => {
  // Data-driven so the tables cannot drift from the tests. The network address
  // of each exception lies inside its own block, so it must classify public.
  for (const range of GLOBALLY_REACHABLE_IPV6_EXCEPTIONS) {
    const address = range.cidr.split("/")[0];
    const cls = classifyIpLiteral(address);
    assert.ok(cls, `${range.cidr} network address ${address} must parse as IPv6`);
    assert.equal(cls.code, "public", `${range.cidr} (${range.label}) must be allowed`);
    assert.equal(
      validateApiBaseUrl(`https://[${address}]`, { deployment: true }).level,
      "ok",
      `${range.cidr} (${range.label}) must pass deployment validation`,
    );
  }
  for (const range of GLOBALLY_REACHABLE_IPV4_EXCEPTIONS) {
    const address = range.cidr.split("/")[0];
    const cls = classifyIpLiteral(address);
    assert.ok(cls, `${range.cidr} must parse as IPv4`);
    assert.equal(cls.code, "public", `${range.cidr} (${range.label}) must be allowed`);
    assert.equal(
      validateApiBaseUrl(`https://${address}`, { deployment: true }).level,
      "ok",
      `${range.cidr} (${range.label}) must pass deployment validation`,
    );
  }
});

test("192.88.99.2 is rejected: IANA marks it Globally Reachable = FALSE", () => {
  // Regression for a wrong allowlist entry. The registry row is
  // `192.88.99.2/32 | 6a44-relay anycast address | Source True | Destination
  // True | Forwardable True | Globally Reachable FALSE`, so it must never sit in
  // the exceptions table. Asserted literally, not from the table under test.
  const res = validateApiBaseUrl("https://192.88.99.2", { deployment: true });
  assert.equal(res.level, "error");
  assert.equal(res.code, "reserved");
});

test("the IPv4 allowlist contains exactly the registry-True entries", () => {
  // Pinned literally so removing a legitimate exception fails loudly, and so a
  // non-reachable entry cannot be re-added without editing this list.
  assert.deepEqual(
    GLOBALLY_REACHABLE_IPV4_EXCEPTIONS.map((range) => range.cidr),
    [
      "192.0.0.9/32",
      "192.0.0.10/32",
      "192.31.196.0/24",
      "192.52.193.0/24",
      "192.175.48.0/24",
    ],
  );
  assert.ok(
    !GLOBALLY_REACHABLE_IPV4_EXCEPTIONS.some((range) => range.cidr === "192.88.99.2/32"),
    "192.88.99.2/32 is not globally reachable and must not be allowlisted",
  );
});

test("each legitimate IPv4 exception is accepted in a deployment build", () => {
  for (const value of [
    "https://192.0.0.9",
    "https://192.0.0.10",
    "https://192.31.196.1",
    "https://192.52.193.1",
    "https://192.175.48.1",
  ]) {
    const res = validateApiBaseUrl(value, { deployment: true });
    assert.equal(res.level, "ok", `${value} must stay accepted`);
  }
});

test("non-exception neighbours of the IPv4 exceptions stay rejected", () => {
  for (const value of [
    "https://192.0.0.8",
    "https://192.0.0.170",
    "https://192.0.0.171",
    "https://192.88.99.1",
    "https://192.88.99.2",
    "https://192.0.2.1",
  ]) {
    assert.equal(validateApiBaseUrl(value, { deployment: true }).level, "error", value);
  }
});

// ---------------------------------------------------------------------------
// NAT64 well-known prefix (RFC 6052 Section 3.1)
//
// "The Well-Known Prefix MUST NOT be used to represent non-global IPv4
// addresses... translators MUST NOT translate packets in which an address is
// composed of the Well-Known Prefix and a non-global IPv4 address; they MUST
// drop these packets." The low 32 bits carry the embedded IPv4 address.
// ---------------------------------------------------------------------------

test("NAT64 addresses are judged by their embedded IPv4 address", () => {
  const cases = [
    ["https://[64:ff9b::808:808]", "8.8.8.8", "ok"],
    ["https://[64:ff9b::a00:5]", "10.0.0.5", "error"],
    ["https://[64:ff9b::c000:201]", "192.0.2.1", "error"],
    ["https://[64:ff9b::7f00:1]", "127.0.0.1", "error"],
    ["https://[64:ff9b::6440:1]", "100.64.0.1", "error"],
  ];
  for (const [value, embedded, expected] of cases) {
    const res = validateApiBaseUrl(value, { deployment: true });
    assert.equal(res.level, expected, `${value} embeds ${embedded}`);
  }
});

test("NAT64 rejection reports the embedded IPv4 reason, not a generic one", () => {
  const codes = [
    ["https://[64:ff9b::a00:5]", "private"],
    ["https://[64:ff9b::c000:201]", "documentation"],
    ["https://[64:ff9b::7f00:1]", "loopback"],
    ["https://[64:ff9b::6440:1]", "shared"],
    ["https://[64:ff9b::c0a8:101]", "private"],
  ];
  for (const [value, code] of codes) {
    assert.equal(validateApiBaseUrl(value, { deployment: true }).code, code, value);
  }
});

test("NAT64 addresses with non-public IPv4 fail locally too", () => {
  // These can never be a working origin, so there is no local-dev exception.
  for (const value of ["http://[64:ff9b::a00:5]", "http://[64:ff9b::7f00:1]"]) {
    assert.equal(validateApiBaseUrl(value, { deployment: false }).level, "error", value);
  }
});

test("the local-use translation prefix is still rejected separately", () => {
  // 64:ff9b:1::/48 is a different allocation (RFC 8215), not the NAT64 /96.
  assert.equal(validateApiBaseUrl("https://[64:ff9b:1::8:8:8:8]", { deployment: true }).level, "error");
});

test("IPv4-mapped IPv6 behaviour is unchanged by the NAT64 change", () => {
  for (const [value, expected] of [
    ["https://[::ffff:8.8.8.8]", "ok"],
    ["https://[::ffff:10.0.0.5]", "error"],
    ["https://[::ffff:192.0.2.1]", "error"],
  ]) {
    assert.equal(validateApiBaseUrl(value, { deployment: true }).level, expected, value);
  }
});

test("valid public IPv6 literals are still accepted", () => {
  for (const value of [
    "https://[2606:4700:4700::1111]",
    "https://[2001:4860:4860::8888]",
    "https://[2a00:1450:4001::200e]",
    "https://[::ffff:8.8.8.8]",
  ]) {
    assert.equal(validateApiBaseUrl(value, { deployment: true }).level, "ok", value);
  }
});

test("IPv6 reserved space is rejected locally too, not just in deployment", () => {
  // None of these can ever serve a real backend, so there is no local-dev
  // convenience to preserve for them.
  for (const value of ["http://[2001:2::1]", "http://[4000::1]", "http://[100:0:0:1::1]"]) {
    assert.equal(validateApiBaseUrl(value, { deployment: false }).level, "error", value);
  }
});
test("valid public IPv6 literals are still accepted", () => {
  for (const value of [
    "https://[2606:4700:4700::1111]",
    "https://[2001:4860:4860::8888]",
    "https://[2a00:1450:4001::200e]",
    "https://[::ffff:8.8.8.8]",
  ]) {
    assert.equal(validateApiBaseUrl(value, { deployment: true }).level, "ok", value);
  }
});

test("IPv6 reserved space is rejected locally too, not just in deployment", () => {
  // None of these can ever serve a real backend, so there is no local-dev
  // convenience to preserve for them.
  for (const value of ["http://[2001:2::1]", "http://[4000::1]", "http://[100:0:0:1::1]"]) {
    assert.equal(validateApiBaseUrl(value, { deployment: false }).level, "error", value);
  }
});
