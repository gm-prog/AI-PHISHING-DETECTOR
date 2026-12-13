/**
 * Tests for the server-side API upstream origin validator.
 *
 * Uses only dummy hostnames. Nothing here contacts a network or references a
 * real provider host.
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  validateApiUpstreamOrigin,
  validateProxySecret,
} from "./api-upstream-origin.mjs";

const VALID_ORIGIN = "https://sentinel-api.backend-infra.net";

test("accepts a well-formed https origin", () => {
  const outcome = validateApiUpstreamOrigin(VALID_ORIGIN);
  assert.equal(outcome.ok, true);
  assert.equal(outcome.origin, VALID_ORIGIN);
});

test("accepts an origin with an explicit port", () => {
  const outcome = validateApiUpstreamOrigin("https://api.example-backend.net:8443");
  assert.equal(outcome.ok, true);
  assert.equal(outcome.origin, "https://api.example-backend.net:8443");
});

test("rejects a missing value", () => {
  for (const value of [undefined, null, "", "   "]) {
    const outcome = validateApiUpstreamOrigin(value);
    assert.equal(outcome.ok, false);
    assert.equal(outcome.code, "missing");
  }
});

test("rejects plain http, because the proxy forwards credentials", () => {
  const outcome = validateApiUpstreamOrigin("http://sentinel-api.backend-infra.net");
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "scheme");
});

test("rejects embedded credentials", () => {
  const outcome = validateApiUpstreamOrigin("https://user:pass@backend-infra.net");
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "credentials");
});

test("rejects a path, query or fragment", () => {
  for (const value of [
    "https://backend-infra.net/api",
    "https://backend-infra.net/?x=1",
    "https://backend-infra.net/#frag",
  ]) {
    const outcome = validateApiUpstreamOrigin(value);
    assert.equal(outcome.ok, false, value);
    assert.equal(outcome.code, "not-an-origin", value);
  }
});

test("rejects a trailing slash", () => {
  const outcome = validateApiUpstreamOrigin("https://backend-infra.net/");
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "trailing-slash");
});

test("rejects placeholder text", () => {
  for (const value of [
    "https://your-render-backend-url.onrender.example",
    "https://changeme.backend.net",
    "https://<backend>.net",
  ]) {
    const outcome = validateApiUpstreamOrigin(value);
    assert.equal(outcome.ok, false, value);
    assert.equal(outcome.code, "placeholder", value);
  }
});

test("rejects loopback and reserved hostnames", () => {
  for (const value of [
    "https://localhost",
    "https://api.localhost",
    "https://example.test",
    "https://service.invalid",
    "https://backend.local",
  ]) {
    const outcome = validateApiUpstreamOrigin(value);
    assert.equal(outcome.ok, false, value);
    assert.equal(outcome.code, "reserved-host", value);
  }
});

test("rejects non-public IPv4 literals", () => {
  const cases = [
    ["https://10.0.0.5", "RFC1918 private"],
    ["https://172.16.3.4", "RFC1918 private"],
    ["https://192.168.1.10", "RFC1918 private"],
    ["https://127.0.0.1", "loopback"],
    ["https://100.64.0.1", "shared address space (CGNAT)"],
    ["https://169.254.1.1", "link-local"],
    ["https://192.0.2.1", "documentation"],
    ["https://224.0.0.1", "multicast"],
  ];
  for (const [value, label] of cases) {
    const outcome = validateApiUpstreamOrigin(value);
    assert.equal(outcome.ok, false, value);
    assert.equal(outcome.code, "non-public-ip", value);
    assert.match(outcome.message, new RegExp(label.replace(/[()]/g, "\\$&")), value);
  }
});

test("accepts a public IPv4 literal", () => {
  const outcome = validateApiUpstreamOrigin("https://8.8.8.8");
  assert.equal(outcome.ok, true);
});

test("rejects IPv6 literals outside global unicast", () => {
  for (const value of [
    "https://[::1]",
    "https://[fe80::1]",
    "https://[fc00::1]",
    "https://[ff02::1]",
    "https://[4000::1]",
  ]) {
    const outcome = validateApiUpstreamOrigin(value);
    assert.equal(outcome.ok, false, value);
    assert.equal(outcome.code, "non-public-ip", value);
  }
});

test("accepts a global-unicast IPv6 literal", () => {
  const outcome = validateApiUpstreamOrigin("https://[2606:4700:4700::1111]");
  assert.equal(outcome.ok, true);
});

test("rejects a malformed value", () => {
  const outcome = validateApiUpstreamOrigin("not a url");
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "malformed");
});

test("secret must be present, long enough and header-safe", () => {
  const longEnough = "a".repeat(48);
  assert.equal(validateProxySecret(longEnough).ok, true);

  assert.equal(validateProxySecret(undefined).code, "missing");
  assert.equal(validateProxySecret("   ").code, "missing");
  assert.equal(validateProxySecret("short").code, "too-short");
  assert.equal(validateProxySecret(`${"a".repeat(40)} b`).code, "whitespace");
  assert.equal(validateProxySecret(`${"a".repeat(40)}é`).code, "charset");
});

test("the secret is never echoed in a failure message", () => {
  const secret = "s".repeat(10); // too short, so it fails
  const outcome = validateProxySecret(secret);
  assert.equal(outcome.ok, false);
  assert.ok(!outcome.message.includes(secret), "message must not contain the secret");
});
