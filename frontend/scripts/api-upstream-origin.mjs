/**
 * SENTINEL AI — validation of the server-side API upstream origin.
 *
 * Why this is separate from `validate-api-base-url.mjs`
 * ----------------------------------------------------
 * Its predecessor validated `VITE_API_BASE_URL`, a **public** value that Vite
 * inlined into the browser bundle. Under the same-origin proxy architecture the
 * browser no longer knows any backend origin at all: every request goes to
 * `/api/*` on the app's own origin, and Vercel forwards it server-side.
 *
 * The upstream origin therefore moves to `SENTINEL_API_ORIGIN`, which is:
 *   * read only at Vercel configuration build time;
 *   * never prefixed `VITE_`, so Vite cannot inline it;
 *   * never referenced by application code.
 *
 * This module deliberately does **not** import the old validator. That module's
 * job was partly about *browser reachability* — which is meaningless for a
 * server-side rewrite — and it carries hundreds of lines of IPv4/IPv6
 * special-purpose-registry logic that is still needed for the local-development
 * build path. Keeping the two apart means this one can be strict and small, and
 * it cannot accidentally weaken or be weakened by the PR #12 hardening.
 *
 * Node built-ins only: no dependency, no DNS lookup, fully offline.
 */

/**
 * Hostnames that can never be a production backend.
 *
 * Note this is a *server-side* destination, so RFC1918/loopback are not merely
 * unreachable — a misconfiguration that pointed the proxy at them would make
 * every API call fail or, worse, turn the deployment into an open relay to an
 * internal service. All of them are rejected outright rather than warned about,
 * because there is no local-development mode for this value.
 */
const FORBIDDEN_HOST_PATTERNS = Object.freeze([
  "localhost",
  ".localhost",
  ".example",
  ".invalid",
  ".test",
  ".local",
]);

/** Placeholder text that indicates an unreplaced template value. */
const PLACEHOLDER_MARKERS = Object.freeze([
  "your-render-backend-url",
  "your-domain",
  "your-backend",
  "changeme",
  "change-me",
  "placeholder",
  "<",
  ">",
]);

const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** Non-globally-routable IPv4 blocks that must never be a proxy destination. */
const NON_PUBLIC_IPV4 = Object.freeze([
  ["0.0.0.0", 8, "this-network"],
  ["10.0.0.0", 8, "RFC1918 private"],
  ["100.64.0.0", 10, "shared address space (CGNAT)"],
  ["127.0.0.0", 8, "loopback"],
  ["169.254.0.0", 16, "link-local"],
  ["172.16.0.0", 12, "RFC1918 private"],
  ["192.0.0.0", 24, "IETF protocol assignments"],
  ["192.0.2.0", 24, "documentation"],
  ["192.88.99.0", 24, "6to4 relay anycast (deprecated)"],
  ["192.168.0.0", 16, "RFC1918 private"],
  ["198.18.0.0", 15, "benchmarking"],
  ["198.51.100.0", 24, "documentation"],
  ["203.0.113.0", 24, "documentation"],
  ["224.0.0.0", 4, "multicast"],
  ["240.0.0.0", 4, "reserved"],
]);

function ipv4ToInt(octets) {
  return ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;
}

function classifyIpv4(host) {
  const match = IPV4_PATTERN.exec(host);
  if (!match) return null;
  const octets = match.slice(1).map(Number);
  if (octets.some((octet) => octet > 255)) return null;

  const value = ipv4ToInt(octets);
  for (const [network, prefix, label] of NON_PUBLIC_IPV4) {
    const base = ipv4ToInt(network.split(".").map(Number));
    const shift = 32 - prefix;
    // >>> 0 keeps the comparison in unsigned 32-bit space.
    if (value >>> shift === base >>> shift) return label;
  }
  return null;
}

/**
 * Validate a configured upstream origin.
 *
 * Returns `{ ok: true, origin }` with a canonical origin, or
 * `{ ok: false, code, message }`. Never throws, so the caller decides how to
 * fail the build.
 *
 * @param {string | undefined | null} rawValue
 * @returns {{ ok: true, origin: string } | { ok: false, code: string, message: string }}
 */
export function validateApiUpstreamOrigin(rawValue) {
  const raw = typeof rawValue === "string" ? rawValue.trim() : "";

  if (raw === "") {
    return {
      ok: false,
      code: "missing",
      message:
        "SENTINEL_API_ORIGIN is not set. Set it to the backend origin this deployment's " +
        "/api/* requests should be proxied to (for example https://<service>.onrender.com).",
    };
  }

  const lowered = raw.toLowerCase();
  const marker = PLACEHOLDER_MARKERS.find((candidate) => lowered.includes(candidate));
  if (marker) {
    return {
      ok: false,
      code: "placeholder",
      message: `SENTINEL_API_ORIGIN still contains the placeholder text "${marker}". Set the real backend origin.`,
    };
  }

  // Reject a trailing slash before parsing: `new URL` tolerates it, but the
  // rewrite concatenates `/api/:path*`, so an origin ending in "/" can produce a
  // double slash in the proxied path.
  if (raw.endsWith("/")) {
    return {
      ok: false,
      code: "trailing-slash",
      message: "SENTINEL_API_ORIGIN must not end with a slash. Supply only scheme + host.",
    };
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return {
      ok: false,
      code: "malformed",
      message: `SENTINEL_API_ORIGIN is not an absolute URL: "${raw}".`,
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      code: "scheme",
      message: `SENTINEL_API_ORIGIN must use https, got "${parsed.protocol}". The proxy forwards credentials.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      code: "credentials",
      message: "SENTINEL_API_ORIGIN must not embed credentials.",
    };
  }

  if (parsed.pathname !== "/" || parsed.search !== "" || parsed.hash !== "") {
    return {
      ok: false,
      code: "not-an-origin",
      message:
        `SENTINEL_API_ORIGIN must be a bare origin, got path "${parsed.pathname}". ` +
        "The /api/* path is appended by the rewrite.",
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (FORBIDDEN_HOST_PATTERNS.some((suffix) => host === suffix.replace(/^\./, "") || host.endsWith(suffix))) {
    return {
      ok: false,
      code: "reserved-host",
      message: `SENTINEL_API_ORIGIN points at the reserved host "${host}", which cannot serve a real backend.`,
    };
  }

  const privateLabel = classifyIpv4(host);
  if (privateLabel) {
    return {
      ok: false,
      code: "non-public-ip",
      message: `SENTINEL_API_ORIGIN points at a ${privateLabel} address ("${host}").`,
    };
  }

  if (host.includes(":")) {
    // IPv6 literal. Only a global-unicast address is acceptable; loopback,
    // link-local, unique-local and multicast all live outside 2000::/3.
    const normalized = host.startsWith("[") ? host : `[${host}]`;
    let firstGroup = 0;
    const expanded = normalized.replace(/^\[|\]$/g, "");
    if (!/^[0-9a-f:]+$/i.test(expanded)) {
      return {
        ok: false,
        code: "malformed",
        message: `SENTINEL_API_ORIGIN has an unparseable IPv6 host "${host}".`,
      };
    }
    const head = expanded.split(":")[0];
    firstGroup = head === "" ? 0 : parseInt(head, 16);
    if ((firstGroup & 0xe000) !== 0x2000) {
      return {
        ok: false,
        code: "non-public-ip",
        message: `SENTINEL_API_ORIGIN points at "${host}", which is outside IPv6 global-unicast space (2000::/3).`,
      };
    }
  }

  // `URL.origin` drops the default port and lowercases the host, so the emitted
  // destination is canonical and cannot smuggle anything the parser normalised.
  return { ok: true, origin: parsed.origin };
}

/**
 * Validate the proxy shared secret.
 *
 * The value is never returned in messages and never included in the config
 * output beyond the opaque `$NAME` placeholder Vercel resolves at request time.
 *
 * @param {string | undefined | null} rawValue
 */
export function validateProxySecret(rawValue) {
  const secret = typeof rawValue === "string" ? rawValue : "";

  if (secret.trim() === "") {
    return {
      ok: false,
      code: "missing",
      message:
        "SENTINEL_PROXY_SHARED_SECRET is not set. The proxy cannot be identified to the " +
        "backend without it, so the deployment would be rejected by the backend anyway.",
    };
  }
  if (secret.length < 32) {
    return {
      ok: false,
      code: "too-short",
      message:
        "SENTINEL_PROXY_SHARED_SECRET must be at least 32 characters. Generate one with " +
        "`openssl rand -hex 32`.",
    };
  }
  if (/[\s]/.test(secret)) {
    return {
      ok: false,
      code: "whitespace",
      message: "SENTINEL_PROXY_SHARED_SECRET must not contain whitespace.",
    };
  }
  // Header values cannot contain control characters or non-ASCII bytes.
  if (!/^[\x21-\x7e]+$/.test(secret)) {
    return {
      ok: false,
      code: "charset",
      message: "SENTINEL_PROXY_SHARED_SECRET must be printable ASCII without spaces.",
    };
  }

  return { ok: true };
}
