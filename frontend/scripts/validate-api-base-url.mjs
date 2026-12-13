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

/** IPv6 ranges that are never globally reachable. */
export const NON_PUBLIC_IPV6_RANGES = Object.freeze([
  { cidr: "::/128", code: "reserved", label: "unspecified address" },
  { cidr: "::1/128", code: "loopback", label: "loopback" },
  { cidr: "64:ff9b:1::/48", code: "private", label: "IPv4/IPv6 translation, local-use" },
  { cidr: "100::/64", code: "reserved", label: "discard-only" },
  { cidr: "2001:db8::/32", code: "documentation", label: "documentation" },
  { cidr: "2002::/16", code: "reserved", label: "6to4 (deprecated; embeds an IPv4 address)" },
  { cidr: "3fff::/20", code: "documentation", label: "documentation" },
  { cidr: "5f00::/16", code: "reserved", label: "SRv6 SIDs" },
  { cidr: "fc00::/7", code: "private", label: "unique-local (ULA)" },
  { cidr: "fe80::/10", code: "link-local", label: "link-local" },
  { cidr: "ff00::/8", code: "multicast", label: "multicast" },
]);

/** `::/8` is reserved by IANA apart from `::` and `::1`, both listed above. */
const IPV6_RESERVED_PREFIX = "::/8";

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
 * Classify an IP literal.
 *
 * Returns `null` when `host` is not an IP literal at all (a DNS name), and an
 * entry `{ version, code, label }` when it is — with `code: "public"` for a
 * globally routable address.
 *
 * @param {string} host Canonical hostname, without brackets.
 */
export function classifyIpLiteral(host) {
  const ipv4 = parseIpv4(host);
  if (ipv4) {
    const value = ipv4ToInt(ipv4);
    for (const range of NON_PUBLIC_IPV4_RANGES) {
      if (matchesCidr(value, parseIpv4Cidr(range.cidr))) {
        return { version: 4, code: range.code, label: range.label };
      }
    }
    return { version: 4, code: "public", label: "globally routable" };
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
    const embeddedValue = ipv4ToInt(embedded);
    for (const range of NON_PUBLIC_IPV4_RANGES) {
      if (matchesCidr(embeddedValue, parseIpv4Cidr(range.cidr))) {
        return {
          version: 6,
          code: range.code,
          label: `IPv4-mapped address embedding ${range.label} IPv4`,
        };
      }
    }
    return {
      version: 6,
      code: "public",
      label: "IPv4-mapped address embedding a globally routable IPv4 address",
    };
  }

  for (const range of NON_PUBLIC_IPV6_RANGES) {
    if (matchesCidr(value, parseIpv6Cidr(range.cidr))) {
      return { version: 6, code: range.code, label: range.label };
    }
  }

  if (matchesCidr(value, parseIpv6Cidr(IPV6_RESERVED_PREFIX))) {
    return { version: 6, code: "reserved", label: "reserved by IANA" };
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
