/**
 * SENTINEL AI — Vercel project configuration (programmatic).
 *
 * Why `vercel.mjs` instead of `vercel.json`
 * -----------------------------------------
 * The Content-Security-Policy has to name the backend origin, and that origin is
 * a per-environment build-time value (`VITE_API_BASE_URL`). A static
 * `vercel.json` cannot read it, so the previous JSON configuration has been
 * migrated here in full and deleted — Vercel accepts only one configuration file.
 *
 * Everything the old `vercel.json` described is preserved: build command, Vite
 * framework preset, `dist` output directory, the SPA catch-all rewrite, and the
 * five security headers. The old `env` block remains absent: it used a
 * `@vite_api_base_url` reference that never resolved, and Project Settings is the
 * source of truth for the variable (see `docs/deployment.md`).
 *
 * Failure behaviour
 * -----------------
 * Importing this module runs validation. If `VITE_API_BASE_URL` is missing,
 * malformed, plain HTTP, a placeholder, loopback, or otherwise not a public
 * origin, the import throws and the deployment build stops. That is intentional:
 * a CSP with a guessed or wildcarded `connect-src` is not a control.
 *
 * Note: this file only *describes* headers to Vercel. Changing it does not modify
 * Project Settings, environment variables, domains, or any deployed project.
 */

import { buildContentSecurityPolicy } from "./scripts/content-security-policy.mjs";

const { policy } = buildContentSecurityPolicy(process.env.VITE_API_BASE_URL);

/**
 * Headers that were already present in `vercel.json`, unchanged.
 */
const EXISTING_SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
];

/**
 * @typedef {import("@vercel/config/v1").VercelConfig} VercelConfig
 */

/**
 * @type {VercelConfig}
 */
export const config = {
  buildCommand: "npm run build",
  outputDirectory: "dist",
  framework: "vite",

  rewrites: [
    {
      source: "/(.*)",
      destination: "/index.html",
    },
  ],

  headers: [
    {
      source: "/(.*)",
      headers: [
        // Delivered as an HTTP response header, which is the only way
        // `frame-ancestors` is honoured.
        { key: "Content-Security-Policy", value: policy },
        ...EXISTING_SECURITY_HEADERS,
      ],
    },
  ],
};

export default config;
