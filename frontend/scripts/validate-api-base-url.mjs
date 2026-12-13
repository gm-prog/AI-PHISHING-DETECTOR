/**
 * SENTINEL AI — build-time validation of `VITE_API_BASE_URL`.
 *
 * Why this exists
 * ---------------
 * The frontend resolves its API origin from a single build-time Vite variable,
 * `VITE_API_BASE_URL`, and appends concrete `/api/...` paths to it
 * (see `src/context/AuthContext.tsx`, `src/hooks/usePhishingScanner.ts`,
 * `src/components/Header.tsx`):
 *
 *     const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
 *     fetch(`${API_BASE}/api/health`)
 *
 * Vite inlines `import.meta.env.VITE_API_BASE_URL` as a string literal at build
 * time. Whenever the variable has a non-empty value the `||` fallback is dead
 * code, so *whatever* value is supplied is frozen into the bundle and used for
 * every request. A committed placeholder such as
 * `https://your-render-backend-url.onrender.com` therefore produces a bundle
 * that builds successfully but cannot reach any backend.
 *
 * This module makes that class of mistake observable:
 *
 *   - a *placeholder* or otherwise unusable origin fails the build everywhere;
 *   - a missing / loopback / non-HTTPS origin fails the build only when the
 *     build is known to be a deployment build (`VERCEL=1`, or
 *     `SENTINEL_REQUIRE_API_BASE_URL=1`), so local and CI builds that
 *     intentionally fall back to the loopback default keep working.
 *
 * The guard never guesses a production origin. When it cannot prove the
 * configured value is usable it stops the build and asks the operator to
 * supply one.
 */

/**
 * Substrings that indicate a value was never replaced with a real origin.
 * Matched case-insensitively against the whole configured value.
 */
export const PLACEHOLDER_MARKERS = Object.freeze([
  "your-render-backend-url",
  "your-backend-url",
  "your-backend",
  "your-domain",
  "your-deployment",
  "your-api",
  "change-me",
  "changeme",
  "replace-me",
  "placeholder",
  "todo:",
]);

/**
 * Reserved TLDs (RFC 2606 / RFC 6761) that can never resolve publicly.
 * `.localhost` is deliberately absent: it is classified as loopback below,
 * which is the more accurate and more actionable diagnosis.
 */
export const RESERVED_TLDS = Object.freeze([
  ".example",
  ".invalid",
  ".test",
]);

/** Hostnames that only ever resolve on the machine running the process. */
export const LOOPBACK_HOSTNAMES = Object.freeze(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

export const LEVEL_OK = "ok";
export const LEVEL_WARNING = "warning";
export const LEVEL_ERROR = "error";

function result(level, code, message) {
  return { level, code, message };
}

/**
 * Normalize a hostname for loopback comparison: URL keeps IPv6 hosts bracketed.
 */
function normalizeHostname(hostname) {
  // URL keeps IPv6 hosts bracketed. A trailing DNS dot is equivalent to the
  // same absolute hostname without the dot (including localhost special-use).
  return hostname.toLowerCase().replace(/^\[(.*)\]$/, "$1").replace(/\.+$/, "");
}

function isLoopback(hostname) {
  const host = normalizeHostname(hostname);
  if (LOOPBACK_HOSTNAMES.includes(host) || host === "localhost" || host.endsWith(".localhost")) {
    return true;
  }
  // 127.0.0.0/8 is entirely loopback. WHATWG URL parsing canonicalizes IPv4
  // numeric forms before this check.
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
}

/**
 * IP-literal classification
 * -------------------------
 * A public DNS name is the only usable deployment target. An IP literal can
 * only be reachable if it is globally routable, and most of the special-purpose
 * space never is: RFC1918 addresses, link-local, documentation and benchmarking
 * ranges, multicast and the unspecified address all resolve to nothing useful
 * from a browser on the public internet.
 *
 * Every table below is derived from the IANA special-purpose address registries
 * (IPv4: RFC 6890 / IANA "IPv4 Special-Purpose Address Registry",
 * IPv6: RFC 6890 / IANA "IPv6 Special-Purpose Address Registry"), restricted to
 * the entries that are NOT globally reachable. The classification is a pure
 * table lookup: no DNS, no network, no environment dependence, so the guard
 * stays deterministic and works offline.
 *
 * WHATWG URL parsing canonicalises every alternative IPv4 spelling (hex,
 * octal, integer, shortened forms such as `127.1` or `0x7f000001`) to a
 * dotted-quad before we see `parsed.hostname`, and canonicalises IPv6 to its
 * compressed lowercase form. Classification therefore runs on the canonical
 * value and alternative spellings cannot bypass it.
 */

/** IPv4 ranges that are never globally reachable. */
export const NON_PUBLIC_IPV4_RANGES = Object.freeze([
  { cidr: "0.0.0.0/8", code: "reserved", label: "this-network / unspecified" },
  { cidr: "10.0.0.0/8", code: "private", label: "RFC1918 private" },
  { cidr: "100.64.0.0/10", code: "shared", label: "shared address space (CGNAT)" },
  { cidr: "127.0.0.0/8", code: "loopback", label: "loopback" },
  { cidr: "169.254.0.0/16", code: "link-local", label: "link-local" },
  { cidr: "172.16.0.0/12", code: "private", label: "RFC1918 private" },
  { cidr: "192.0.0.0/24", code: "reserved", label: "IETF protocol assignments" },
  { cidr: "192.0.2.0/24", code: "documentation", label: "documentation (TEST-NET-1)" },
  { cidr: "192.88.99.0/24", code: "reserved", label: "6to4 relay anycast (deprecated)" },
  { cidr: "192.168.0.0/16", code: "private", label: "RFC1918 private" },
  { cidr: "198.18.0.0/15", code: "benchmarking", label: "benchmarking" },
  { cidr: "198.51.100.0/24", code: "documentation", label: "documentation (TEST-NET-2)" },
  { cidr: "203.0.113.0/24", code: "documentation", label: "documentation (TEST-NET-3)" },
  { cidr: "224.0.0.0/4", code: "multicast", label: "multicast" },
  { cidr: "240.0.0.0/4", code: "reserved", label: "reserved, including limited broadcast" },
]);

/**
 * Globally reachable special-purpose allocations, checked BEFORE the denial
 * tables below.
 *
 * IANA marks several more-specific allocations `Globally Reachable = True` even
 * though a broader parent prefix covering them is not globally reachable. The
 * parent that matters for IPv6 is `2001::/23`, which is explicitly
 * "non-globally-reachable unless allowed by a more specific allocation"; for
 * IPv4 it is `192.0.0.0/24`, whose `192.0.0.8/32` and `192.0.0.170/32` are
 * False while `192.0.0.9/32` and `192.0.0.10/32` are True. Listing the
 * exceptions first is what keeps a parent denial from swallowing an allocation
 * that the registry says is reachable.
 *
 * Note that `192.31.196.0/24`, `192.52.193.0/24` and `192.175.48.0/24` are not
 * subranges of `192.0.0.0/24` or `192.88.99.0/24`; they are standalone
 * allocations listed here for auditability. `192.88.99.2/32` is *not* globally
 * reachable in the registry and is deliberately absent.
 *
 * Source: IANA IPv4 Special-Purpose Address Registry (updated 2026-12-08),
 *         IANA IPv6 Special-Purpose Address Registry (updated 2025-10-09).
 */
export const GLOBALLY_REACHABLE_IPV4_EXCEPTIONS = Object.freeze([
  // More-specific entries that sit inside a denied parent block:
  // 192.0.0.0/24 is denied as a whole, but these two /32s are marked True.
  { cidr: "192.0.0.9/32", label: "Port Control Protocol Anycast" },
  { cidr: "192.0.0.10/32", label: "Traversal Using Relays around NAT Anycast" },
  // Independent top-level allocations, not subranges of any denied parent.
  // They would also fall through to `public`, but are listed explicitly so the
  // policy is auditable against the registry rather than relying on a default.
  { cidr: "192.31.196.0/24", label: "AS112-v4" },
  { cidr: "192.52.193.0/24", label: "AMT" },
  { cidr: "192.175.48.0/24", label: "Direct Delegation AS112 Service" },
]);

/** @see GLOBALLY_REACHABLE_IPV4_EXCEPTIONS */
export const GLOBALLY_REACHABLE_IPV6_EXCEPTIONS = Object.freeze([
  { cidr: "2001:1::1/128", label: "Port Control Protocol Anycast" },
  { cidr: "2001:1::2/128", label: "Traversal Using Relays around NAT Anycast" },
  { cidr: "2001:1::3/128", label: "DNS-SD Service Registration Protocol Anycast" },
  { cidr: "2001:3::/32", label: "AMT" },
  { cidr: "2001:4:112::/48", label: "AS112-v6" },
  { cidr: "2001:20::/28", label: "ORCHIDv2" },
  { cidr: "2001:30::/28", label: "Drone Remote ID Protocol Entity Tags (DETs) prefix" },
  { cidr: "2620:4f:8000::/48", label: "Direct Delegation AS112 Service" },
]);

/** IPv6 ranges that are never globally reachable. */
export const NON_PUBLIC_IPV6_RANGES = Object.freeze([
  { cidr: "::/128", code: "reserved", label: "unspecified address" },
  { cidr: "::1/128", code: "loopback", label: "loopback" },
  { cidr: "64:ff9b:1::/48", code: "private", label: "IPv4/IPv6 translation, local-use" },
  { cidr: "100::/64", code: "reserved", label: "discard-only" },
  { cidr: "100:0:0:1::/64", code: "reserved", label: "dummy IPv6 prefix (RFC 9780)" },
  // More-specific entries inside 2001::/23 come first so the diagnosis is precise.
  { cidr: "2001:2::/48", code: "benchmarking", label: "benchmarking" },
  { cidr: "2001:10::/28", code: "reserved", label: "deprecated (previously ORCHID)" },
  {
    cidr: "2001::/32",
    code: "reserved",
    label: "TEREDO, a transition mechanism with no globally reachable unicast semantics",
  },
  {
    cidr: "2001::/23",
    code: "reserved",
    label: "IETF protocol assignments (globally reachable only via a more specific allocation)",
  },
  { cidr: "2001:db8::/32", code: "documentation", label: "documentation" },
  {
    cidr: "2002::/16",
    code: "reserved",
    label: "6to4, a deprecated transition mechanism (embeds an IPv4 address)",
  },
  { cidr: "3fff::/20", code: "documentation", label: "documentation" },
  { cidr: "5f00::/16", code: "reserved", label: "SRv6 SIDs" },
  { cidr: "fc00::/7", code: "private", label: "unique-local (ULA)" },
  { cidr: "fe80::/10", code: "link-local", label: "link-local" },
  { cidr: "ff00::/8", code: "multicast", label: "multicast" },
]);

/** NAT64 well-known prefix (`64:ff9b::/96`); carries an IPv4 address in its low 32 bits. */
const NAT64_WELL_KNOWN_PREFIX = "64:ff9b::/96";

/** `::/8` is reserved by IANA apart from the entries listed above. */
const IPV6_RESERVED_PREFIX = "::/8";

/**
 * IPv6 global unicast is allocated from `2000::/3`. Anything outside it is not
 * global unicast, whatever the special-purpose registry says, so this acts as a
 * catch-all for reserved space the registry does not spell out (e.g. `4000::/3`,
 * `8000::/1`).
 */
const IPV6_GLOBAL_UNICAST_PREFIX = "2000::/3";

/** IPv4-mapped IPv6 addresses: `::ffff:0:0/96`. */
const IPV4_MAPPED_PREFIX = "::ffff:0:0/96";

/**
 * True when `host` is a canonical IPv4 literal as produced by WHATWG URL
 * parsing. Deliberately strict: exactly four decimal octets in range.
 */
function parseIpv4(host) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return null;
  const octets = match.slice(1).map(Number);
  if (octets.some((octet) => octet > 255)) return null;
  return octets;
}

/**
 * Expand a canonical IPv6 literal to eight 16-bit groups.
 * Handles `::` compression and a trailing dotted-quad (which URL parsing
 * normally removes, but the function stays correct either way).
 */
function parseIpv6(host) {
  if (!host.includes(":")) return null;

  let text = host;
  // Drop a zone identifier (`fe80::1%eth0`). URL parsing rejects those already.
  const zone = text.indexOf("%");
  if (zone !== -1) text = text.slice(0, zone);

  // A trailing dotted-quad contributes two groups.
  let tail = [];
  if (text.includes(".")) {
    const lastColon = text.lastIndexOf(":");
    const ipv4 = parseIpv4(text.slice(lastColon + 1));
    if (!ipv4) return null;
    tail = [(ipv4[0] << 8) | ipv4[1], (ipv4[2] << 8) | ipv4[3]];
    text = text.slice(0, lastColon + 1);
    if (text.endsWith(":") && !text.endsWith("::")) text = text.slice(0, -1);
  }

  const halves = text.split("::");
  if (halves.length > 2) return null;

  const parseGroups = (part) => {
    if (part === "") return [];
    const groups = [];
    for (const group of part.split(":")) {
      if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
      groups.push(parseInt(group, 16));
    }
    return groups;
  };

  const head = parseGroups(halves[0]);
  const rest = halves.length === 2 ? parseGroups(halves[1]) : [];
  if (head === null || rest === null) return null;

  const known = head.length + rest.length + tail.length;
  if (halves.length === 1) {
    if (known !== 8) return null;
    return [...head, ...tail];
  }
  if (known > 7) return null;
  return [...head, ...new Array(8 - known).fill(0), ...rest, ...tail];
}

function ipv4ToInt(octets) {
  return ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;
}

function ipv6ToBigInt(groups) {
  return groups.reduce((acc, group) => (acc << 16n) | BigInt(group), 0n);
}

/** Parse `a.b.c.d/len` into `{ value, prefix }` over 32 bits. */
function parseIpv4Cidr(cidr) {
  const [address, prefix] = cidr.split("/");
  const octets = parseIpv4(address);
  if (!octets) throw new Error(`Invalid IPv4 CIDR: ${cidr}`);
  return { value: ipv4ToInt(octets), prefix: Number(prefix), bits: 32 };
}

/** Parse `hex::hex/len` into `{ value, prefix }` over 128 bits. */
function parseIpv6Cidr(cidr) {
  const [address, prefix] = cidr.split("/");
  const groups = parseIpv6(address);
  if (!groups) throw new Error(`Invalid IPv6 CIDR: ${cidr}`);
  return { value: ipv6ToBigInt(groups), prefix: Number(prefix), bits: 128 };
}

function matchesCidr(hostValue, range) {
  if (range.prefix === 0) return true;
  const shift = BigInt(range.bits - range.prefix);
  // IPv4 ranges carry 32-bit Numbers, IPv6 ranges carry 128-bit BigInts. Widen
  // the IPv4 side so a single comparison helper serves both.
  const toBig = (n) => (typeof n === "bigint" ? n : BigInt(n));
  return toBig(hostValue) >> shift === toBig(range.value) >> shift;
}

/**
 * Classify an IPv4 value. Shared by the IPv4 path and by IPv4-mapped IPv6.
 *
 * @param {number} value 32-bit unsigned IPv4 value.
 * @param {4 | 6} version Version to report on the result.
 * @param {string} labelPrefix Prefix for the human-readable label.
 */
function classifyIpv4Value(value, version, labelPrefix) {
  for (const range of GLOBALLY_REACHABLE_IPV4_EXCEPTIONS) {
    if (matchesCidr(value, parseIpv4Cidr(range.cidr))) {
      return { version, code: "public", label: `${labelPrefix}globally reachable (${range.label})` };
    }
  }
  for (const range of NON_PUBLIC_IPV4_RANGES) {
    if (matchesCidr(value, parseIpv4Cidr(range.cidr))) {
      return { version, code: range.code, label: `${labelPrefix}${range.label} IPv4` };
    }
  }
  return { version, code: "public", label: `${labelPrefix}globally routable IPv4 address` };
}

/**
 * Classify an IP literal.
 *
 * Returns `null` when `host` is not an IP literal at all (a DNS name), and an
 * entry `{ version, code, label }` when it is — with `code: "public"` for a
 * globally routable address.
 *
 * @param {string} host Canonical hostname, without brackets.
 */
export function classifyIpLiteral(host) {
  const octets = parseIpv4(host);
  if (octets) {
    const value = ipv4ToInt(octets);
    return classifyIpv4Value(value, 4, "");
  }

  const groups = parseIpv6(host);
  if (!groups) return null;

  const value = ipv6ToBigInt(groups);

  // IPv4-mapped addresses must be judged by the embedded IPv4 address, not by
  // the `::ffff:0:0/96` wrapper, which is itself a documented transition range.
  const mapped = parseIpv6Cidr(IPV4_MAPPED_PREFIX);
  if (matchesCidr(value, mapped)) {
    const embedded = [
      Number((value >> 24n) & 0xffn),
      Number((value >> 16n) & 0xffn),
      Number((value >> 8n) & 0xffn),
      Number(value & 0xffn),
    ];
    const suffix = "IPv4-mapped address embedding ";
    const inner = classifyIpv4Value(ipv4ToInt(embedded), 6, suffix);
    return inner.code === "public"
      ? {
          version: 6,
          code: "public",
          label: `${suffix}a globally routable IPv4 address`,
        }
      : inner;
  }

  // NAT64 well-known prefix: RFC 6052 Section 3.1 states the Well-Known Prefix
  // "MUST NOT be used to represent non-global IPv4 addresses", and that
  // translators "MUST drop these packets". The last 32 bits carry the embedded
  // IPv4 address, so judge it with the same IPv4 policy rather than allowing the
  // whole /96. This is the published Standards Track RFC (October 2010).
  if (matchesCidr(value, parseIpv6Cidr(NAT64_WELL_KNOWN_PREFIX))) {
    const embedded = [
      Number((value >> 24n) & 0xffn),
      Number((value >> 16n) & 0xffn),
      Number((value >> 8n) & 0xffn),
      Number(value & 0xffn),
    ];
    const suffix = "NAT64 well-known-prefix address embedding ";
    const inner = classifyIpv4Value(ipv4ToInt(embedded), 6, suffix);
    if (inner.code !== "public") {
      return {
        version: 6,
        code: inner.code,
        label: `${inner.label}, which RFC 6052 Section 3.1 forbids the well-known prefix from representing`,
      };
    }
    return inner;
  }

  // More-specific globally reachable allocations win over broader denials.
  for (const range of GLOBALLY_REACHABLE_IPV6_EXCEPTIONS) {
    if (matchesCidr(value, parseIpv6Cidr(range.cidr))) {
      return { version: 6, code: "public", label: `globally reachable (${range.label})` };
    }
  }

  for (const range of NON_PUBLIC_IPV6_RANGES) {
    if (matchesCidr(value, parseIpv6Cidr(range.cidr))) {
      return { version: 6, code: range.code, label: range.label };
    }
  }

  if (matchesCidr(value, parseIpv6Cidr(IPV6_RESERVED_PREFIX))) {
    return { version: 6, code: "reserved", label: "reserved by IANA" };
  }

  // Not global unicast: `2000::/3` is the only block allocated for it.
  if (!matchesCidr(value, parseIpv6Cidr(IPV6_GLOBAL_UNICAST_PREFIX))) {
    return { version: 6, code: "reserved", label: "outside IPv6 global-unicast space (2000::/3)" };
  }

  return { version: 6, code: "public", label: "globally routable" };
}

/**
 * Validate the configured API base origin.
 *
 * @param {string | undefined | null} rawValue Value of `VITE_API_BASE_URL` as
 *   Vite will inline it. `undefined` means the variable is not configured.
 * @param {{ deployment?: boolean }} [options] `deployment: true` marks a build
 *   that is intended to be published; it escalates missing/loopback/plain-HTTP
 *   origins from warning to error.
 * @returns {{ level: "ok" | "warning" | "error", code: string, message: string }}
 */
export function validateApiBaseUrl(rawValue, options = {}) {
  const deployment = options.deployment === true;
  const raw = typeof rawValue === "string" ? rawValue.trim() : "";

  // 1. Not configured at all -> the `||` fallback in the app is live.
  if (raw === "") {
    if (deployment) {
      return result(
        LEVEL_ERROR,
        "missing",
        "VITE_API_BASE_URL is not set for this deployment build. The bundle would fall back to " +
          "http://127.0.0.1:8000 and every API call would fail. Set VITE_API_BASE_URL to the " +
          "public backend origin (scheme + host, no path).",
      );
    }
    return result(
      LEVEL_WARNING,
      "missing",
      "VITE_API_BASE_URL is not set. The bundle will fall back to http://127.0.0.1:8000, which is " +
        "only usable for local development. This build is NOT deployable.",
    );
  }

  // 2. Structural checks.
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return result(
      LEVEL_ERROR,
      "malformed",
      `VITE_API_BASE_URL is not an absolute URL: "${raw}". Expected an absolute scheme + host origin.`,
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return result(LEVEL_ERROR, "scheme", `VITE_API_BASE_URL must use http or https, got "${parsed.protocol}"`);
  }

  if (parsed.username || parsed.password) {
    return result(
      LEVEL_ERROR,
      "credentials",
      "VITE_API_BASE_URL must not embed credentials. Every VITE_* value is compiled into the public " +
        "browser bundle and is not secret.",
    );
  }

  // 3. Shape checks: the app builds URLs as `${base}/api/...`, so a base with a
  //    path would produce doubled or wrong prefixes (e.g. /api/api/health).
  const path = parsed.pathname.replace(/\/+$/, "");
  if (path !== "") {
    return result(
      LEVEL_ERROR,
      "path",
      `VITE_API_BASE_URL must be a bare origin without a path, got path "${parsed.pathname}". ` +
        "The client already appends /api/..., so a path here produces a wrong request URL.",
    );
  }

  if (parsed.search !== "" || parsed.hash !== "") {
    return result(
      LEVEL_ERROR,
      "query",
      "VITE_API_BASE_URL must not contain a query string or fragment.",
    );
  }

  // URL.pathname is "/" for both a bare origin and an explicitly supplied
  // trailing slash. The frontend appends "/api/..." verbatim, so reject the
  // explicit slash instead of approving a base that can yield "//api/..." URLs.
  if (raw.endsWith("/")) {
    return result(
      LEVEL_ERROR,
      "trailing-slash",
      "VITE_API_BASE_URL must not end with a slash. Supply only scheme + host; the client appends /api/...",
    );
  }

  const hostname = normalizeHostname(parsed.hostname);

  // 4. Unreplaced placeholder values.
  const loweredRaw = raw.toLowerCase();
  const marker = PLACEHOLDER_MARKERS.find((candidate) => loweredRaw.includes(candidate));
  if (marker) {
    return result(
      LEVEL_ERROR,
      "placeholder",
      `VITE_API_BASE_URL still contains the placeholder text "${marker}". Set it to the real public ` +
        "backend origin before building.",
    );
  }

  const reservedTld = RESERVED_TLDS.find((tld) => hostname === tld.slice(1) || hostname.endsWith(tld));
  if (reservedTld || hostname === "example.com" || hostname.endsWith(".example.com")) {
    return result(
      LEVEL_ERROR,
      "placeholder",
      `VITE_API_BASE_URL points at the reserved host "${hostname}", which can never serve a real backend.`,
    );
  }

  // 5. Loopback: fine for local preview builds, never for a deployment.
  if (isLoopback(parsed.hostname)) {
    if (deployment) {
      return result(
        LEVEL_ERROR,
        "loopback",
        `VITE_API_BASE_URL points at loopback ("${parsed.host}"): a deployed bundle cannot reach the ` +
          "visitor's own machine. Set the public backend origin.",
      );
    }
    return result(
      LEVEL_WARNING,
      "loopback",
      `VITE_API_BASE_URL points at loopback ("${parsed.host}"). Expected for local development; ` +
        "this build is NOT deployable as-is.",
    );
  }

  // 6. Non-globally-routable IP literals.
  //
  // A literal address is only usable from a deployed browser if it is globally
  // routable. Loopback was handled above (it keeps its established `loopback`
  // diagnosis); everything else in the IANA special-purpose registries is
  // rejected here so the operator gets a precise reason instead of a build that
  // succeeds and then cannot reach anything.
  const ipClass = classifyIpLiteral(hostname);
  if (ipClass && ipClass.code !== "public") {
    // RFC1918 addresses are the realistic local-development choice, so they stay
    // usable locally with a warning and fail only a deployment build. Every
    // other non-public range can never serve a real backend in any mode.
    const localPrivate = ipClass.code === "private" && ipClass.version === 4;
    if (deployment || !localPrivate) {
      return result(
        LEVEL_ERROR,
        ipClass.code,
        `VITE_API_BASE_URL points at the non-public IP address "${parsed.host}" ` +
          `(${ipClass.label}). A deployed browser cannot reach this address. ` +
          "Set VITE_API_BASE_URL to the public backend origin.",
      );
    }
    return result(
      LEVEL_WARNING,
      ipClass.code,
      `VITE_API_BASE_URL points at a ${ipClass.label} address ("${parsed.host}"). ` +
        "Expected for local development; this build is NOT deployable as-is.",
    );
  }

  // 7. A deployed HTTPS frontend cannot call a plain-HTTP backend (mixed content).
  if (deployment && parsed.protocol !== "https:") {
    return result(
      LEVEL_ERROR,
      "insecure",
      "VITE_API_BASE_URL must use https for a deployment build; browsers block mixed-content " +
        "requests from an https frontend to an http backend.",
    );
  }

  return result(LEVEL_OK, "ok", `VITE_API_BASE_URL resolves to ${parsed.protocol}//${parsed.host}`);
}

/**
 * True when this build is known to be a published deployment build.
 *
 * @param {Record<string, string | undefined>} env
 */
export function isDeploymentBuild(env = {}) {
  return env.VERCEL === "1" || env.SENTINEL_REQUIRE_API_BASE_URL === "1";
}

/**
 * Vite plugin that runs {@link validateApiBaseUrl} before the bundle is written.
 *
 * @param {{
 *   value?: string | undefined,
 *   env?: Record<string, string | undefined>,
 * }} [options]
 */
export function apiBaseUrlGuard(options = {}) {
  const env = options.env ?? {};
  const value = options.value;

  return {
    name: "sentinel:api-base-url-guard",
    apply: "build",
    buildStart() {
      const deployment = isDeploymentBuild(env);
      const outcome = validateApiBaseUrl(value, { deployment });
      if (outcome.level === LEVEL_ERROR) {
        this.error(outcome.message);
      } else if (outcome.level === LEVEL_WARNING) {
        this.warn(outcome.message);
      }
    },
  };
}

/**
 * Forbidden patterns for a browser-reachable absolute API origin.
 *
 * Under the same-origin proxy architecture the browser must never be told a
 * backend hostname, so a *deployment* build that still embeds one is a
 * misconfiguration. These patterns detect one without needing to parse the
 * build output.
 */
const BROWSER_ABSOLUTE_API_PATTERNS = Object.freeze([
  /^\s*https?:\/\//i,
]);

/**
 * Vite plugin enforcing the same-origin API invariant on a deployment build.
 *
 * This replaces {@link apiBaseUrlGuard} for the proxied architecture. The old
 * guard existed because `VITE_API_BASE_URL` had to be a public origin; now the
 * variable must be absent, because `/api/*` is same-origin. The PR #12 validator
 * is deliberately kept intact above — its IP-literal classifications are still
 * exercised by this file's own tests and remain the reference implementation for
 * any future direct-origin deployment — but it no longer gates the build.
 *
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   isBuild?: boolean,
 * }} [options]
 */
export function sameOriginOnly(options = {}) {
  const env = options.env ?? {};
  const isBuild = options.isBuild !== false;

  return {
    name: "sentinel:same-origin-api-guard",
    apply: "build",
    configResolved() {
      if (!isBuild) return;

      const legacy = env.VITE_API_BASE_URL;
      if (typeof legacy === "string" && legacy.trim() !== "") {
        const looksAbsolute = BROWSER_ABSOLUTE_API_PATTERNS.some((pattern) =>
          pattern.test(legacy),
        );
        // A relative value such as "/api" is harmless but pointless: every call
        // site already uses an API_PATHS constant.
        throw new Error(
          "VITE_API_BASE_URL must not be set for a deployment build. The browser reaches the " +
            "API through its own origin at /api/*, which Vercel proxies to the backend. " +
            (looksAbsolute
              ? "The configured value is an absolute URL, so it would embed the backend " +
                "hostname in the browser bundle. "
              : "") +
            "Configure the backend origin in Vercel as SENTINEL_API_ORIGIN instead.",
        );
      }
    },
  };
}
