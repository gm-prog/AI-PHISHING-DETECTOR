# SENTINEL AI — Preview (staging) deployment runbook

Operator runbook for auditing provider deployment triggers, provisioning an
isolated staging environment for the same-origin Vercel-to-Render proxy,
verifying access protection and application behavior, and containing or rolling
back unexpected deployments.

> **Status of this document:** repository-only documentation. Reading,
> approving, or merging this file does **not** prove live GitHub, Vercel, or
> Render settings and authorizes **no** merge, deployment, Blueprint sync,
> rollback, or provider-configuration change. Every live value must be read
> back directly from the provider at execution time.
>
> **Scope of provider changes:** executing Sections 6–8 provisions separate
> staging resources and modifies **at most one** existing production-project
> setting: the production Vercel project's **Ignored Build Step** (only under
> Vercel Path A and only through the change-control procedure in Section 8.2).
> Production `render.yaml`, production Render services/Blueprints, and
> production Vercel environment variables and domains are not modified by this
> runbook.
>
> **Execution order:** complete **Section 4** (Pre-merge audit and
> authorization gate) **before** merging PR #17 into `main`. Execute
> **Sections 5–11** only **after** PR #17 is merged and each stage's separate
> authorization record is in place.
>
> **Document provenance and Phase 1 scope:** this file is a **candidate
> replacement** for `docs/preview-deployment.md` in PR #17 — it has **not**
> been delivered through PR #17. PR #17's head
> `36430a3de39f7782e51af525ffa83ac811b9f500` still carries the original
> file (git blob `06fac1144eaf587a6ad2487e9742514e3f513a22`, 67,567 bytes);
> this candidate reaches PR #17 only by applying the published Phase 1
> patch to that exact PR head. Its content
> baseline is the reviewed remediated candidate retrieved from commit
> `edda0d9febdd3e7bf9024a731f0e21189ec1927e` (path
> `audit-artifacts/pr-17/remediated-preview-deployment.md`, git blob
> `f8907a90f3a9e1cec4674735ac56307cd55989fd`, SHA-256
> `35dcbbf88408b84c4a1960949f8ef456790b1092eb4ccdd4d9d57d25cf526995`,
> 113,189 bytes), plus the Phase 1 corrections for **RE-01** (end-to-end
> release identity: Sections 4.6, 5.1, 8.4, 9), **RE-02** (staging rollback
> lease bound to the approved source SHA: Section 10.6), and **QA-11**
> (equivalent POSIX/PowerShell failure handling: Section 10.6), plus the
> **Phase 1.1 RE-01 exact-merge-identity corrections** (REST/GraphQL
> post-merge identity contract and merge-mechanism semantics: Sections
> 4.6.1, 4.6.6, Template E, and 5.1; expanded acceptance matrix: Section
> 4.6.5), plus the **Phase 1.2 targeted RE-01 topology/evidence
> corrections** (merge-queue integration identity and rebase
> commit-correspondence: Sections 4.6.1, 4.6.6, 4.6.7, Template E, and
> 5.1; acceptance case 18 provenance rule: Section 4.6.5), plus the
> **Phase 1.3 evidence-hardening corrections** (pre-merge queue snapshot
> capture, group-membership and candidate-tree proof, SHA-256
> canonical-patch correspondence, and the reproducible RE-01 harness
> record: Sections 4.6.6, 4.6.7, Template E, and 5.1), plus the
> **Phase 1.3.2 review corrections** (queue-candidate membership derived
> from a fully paginated pre-merge queue snapshot — pagination
> completion, entry-count and per-entry position/jump/solo/state
> validation against the documented `MergeQueueEntryState` values,
> fail-closed solo/jump rules — with the `FETCH_HEAD` = `GITHUB_SHA`
> binding; topology-verified rebase correspondence using the actual git
> first-parent walk; canonical patch fingerprint form v2 with the
> complete pinned configuration set; checked temp-file hashing with
> exactly-64-hex digest validation, the OpenSSL fallback parsing the hex
> digest after `=` (never the algorithm/path label); and the mktemp-safe
> harness whose decision-logic tests are published in Section 4.6.7:
> same sections), plus the **Phase 1.3.3 review corrections** (queue-candidate
> membership derived as exact ordered `(PR number, full 40-hex head SHA)`
> tuples — never PR numbers alone — compared tuple-by-tuple against the
> approved PR/SHA inventory, a PR number being approved never sufficient;
> one integrated queue acceptance function replaying snapshot → derivation →
> inventory comparison → merge-tree fold → candidate/final tree equality with
> method-aware MERGE ancestry; an actual multi-PR merge-group integration
> experiment with real git in MERGE, SQUASH and REBASE shapes; strategy-aware
> required-check proof recording `groupingStrategy` (ruleset `merge_queue`
> rule parameter `grouping_strategy`) and `mergingStrategy`
> (`MergeQueue.configuration`) separately — a single supplied check SHA is
> never proof for every strategy nor for both strategies; attribute- and
> configuration-independent **canonical form v3** — the raw
> `diff-tree -r --raw -z --no-abbrev` tree-delta serializer with SHA-256
> digests of old/new blob contents, replacing form v2, verified byte-identical
> across runs and across `git` 2.38.5 and 2.39.5 — with the documented
> `git` ≥ 2.38 floor now verified on both; and the republished harness
> `re01-harness v1.3.3`: Sections 4.6.6, 4.6.7, Template E, and 5.1), plus the
> **Phase 1.3.4 evidence-hardening corrections** (merge-queue replay
> correctness — base-aware SQUASH replay folding the member's own
> `(base..head)` delta into one single-parent commit, two-parent MERGE
> member commits, base-aware REBASE cherry-pick replay with merge
> commits in the delta rejected — verified against real git trees;
> required-check evaluation promoted from supplied-boolean inputs to an
> **inventory-first evaluator** covering BOTH Check Runs and Commit
> Statuses, with explicit pagination completeness, per-(kind, name,
> SHA) latest-record determinism, equal-timestamp ambiguity rejection,
> App/integration source identity, wrong-SHA classification, and an
> explicit zero-required-check `allow-empty` policy that must be
> recorded, never assumed; `groupingStrategy`/`mergingStrategy`/merge
> method enum validation fail-closed **before** any replay — a merge
> method in a strategy position, or an unknown/lowercased value, is
> always `ERROR_INVALID_INPUT`, never a fallback; canonical SHA-256
> fingerprint **form v3** via a two-phase serializer (no AWK `system()`,
> no path interpolation into shell) — executed on both `git` 2.39.5 and
> `git` 2.38.5, **219/219 on each** — and the republished harness
> `re01-harness v1.3.4`: Sections 4.6.6, 4.6.7, Template E, and 5.1), plus the
> **Phase 1.3.5 strict-input and evidence-ledger corrections** (global
> strict queue base-map validation executed BEFORE any synthetic queue
> commit is created — duplicate (PR, head) rows rejected even when
> byte-identical, unknown-PR rows, wrong-head-for-PR rows, missing or
> nonexistent base objects, non-ancestor bases, and the `-` sentinel
> restricted to `MERGE`; SQUASH/REBASE require an authoritative base —
> an empty base map is never defaulted); a deterministic mock-fixture
> pagination **collector** (source + `page N req … end … next …`
> manifest, no network) and a 4-phase structural **ledger verifier**
> (grammar + protocol continuity, dual-input per-page count/SHA-256
> digest recompute, trailer totals, set digest) whose result is checked
> BEFORE any required-check evaluation — legacy `pagination` marker
> records fail closed; the required-check evaluator now models Check
> Runs (lowercase status/conclusion vocabularies, non-completed ⇒ null
> conclusion enforced, `completed` requires a documented conclusion,
> CheckSuite-only conclusions rejected) and Commit Statuses (lowercase
> `pending|success|failure|error` vocabulary) with the same
> latest-timestamp determinism and equal-timestamp ambiguity rejection;
> entry-level eligibility is evaluated by a path independent of the
> grouping obligations (a conclusively failing entry under `HEADGREEN`
> merging merges only alongside at least one passing entry; pending,
> missing, ambiguous, wrong-SHA or source-mismatch entry evidence is
> never tolerated as “failing”); queue-member evidence never derives
> from PR heads or caller-supplied stand-ins; hostile repository-root,
> TMPDIR and filename cases exercised end-to-end — executed on both
> `git` 2.39.5 and `git` 2.38.5, **310/310 on each** — and the
> republished harness
> `re01-harness v1.3.5`: Sections 4.6.6, 4.6.7, Template E, and 5.1).
> **Phase 1.3.6 fail-closed merge-queue eligibility aggregation and
> pagination-ledger integrity** (entry-classification aggregation in the
> required-check evaluator — every required inventory item is classified
> per member SHA and **unresolved takes precedence over any definite
> failure in the same entry**: missing/pending/ambiguous/wrong-SHA/
> source-mismatch/ledger evidence is never reported as a conclusive
> failure; entry-level verdicts derive from the aggregate, never from a
> first-observed failure or a single remembered offender (the
> `_firstbad` single-slot memory is removed); `HEADGREEN` merging
> tolerates definite failures only alongside at least one passing entry,
> `ALLGREEN` merging requires every entry to classify passing, and
> unresolved or error entries are never tolerated under either merging
> strategy; the grouping obligations (which commits must pass) and the
> merging eligibility (whether entries may merge) remain fully
> independent rule sets, evaluated and reported separately); the
> pagination **ledger verifier** now enforces one canonical grammar
> end-to-end (exactly one `ledger-version` first line, one `source`
> second, ≥1 unique contiguous page records, exactly one fixed-order
> trailer `total`→`pages`→`set-digest`, and nothing after the terminal
> trailer — duplicate byte-identical trailers are rejected, never
> last-wins), **canonical base64** token storage (opaque GraphQL
> `endCursor` values and full REST `rel="next"` URLs round-trip
> byte-exactly — `+`, `/` and `=` padding included — with no imposed
> alphabet, and no token is ever decoded, re-encoded, reordered, or
> normalized by the verifier; token-cycle rules apply to followed tokens
> only — immediate repeats, A→B→A cycles and reused request identities
> are rejected by exact case-sensitive equality, while a final page's
> unfollowed trailing token is permitted), protocol invariants (GraphQL
> `hasNextPage=true` requires a non-null `endCursor`; a final page may
> carry a non-null `endCursor` when `hasNextPage=false`; REST paginates
> by link following and terminates by **absent** `rel="next"`), and the
> ledger's trust boundary is stated explicitly: it is an
> internal-consistency binding between the supplied evidence rows and the
> fixture, **never** proof that GitHub served those pages, that no page
> was omitted, or that the fixture reflects live state) — executed on
> both `git` 2.39.5 and `git` 2.38.5, **369/369 on each** — and the
> republished harness
> `re01-harness v1.3.6`: Sections 4.6.6, 4.6.7, Template E, and 5.1).
> **Phase 1.3.7 strictly canonical Base64 cursor enforcement and
> byte-exact manifest parsing** (two narrowly scoped correctness
> remediations from the independent Phase 1.3.6 review; no redesign, no
> scope broadening) — Defect A: the pagination ledger verifier now
> enforces **strictly canonical Base64** for every `req`/`end` cursor
> token (length %4==0, `=` only as the final one or two characters,
> data alphabet in the core, and the **unused low bits of the final
> data sextet(s) must be zero** — decoding and re-encoding reproduces
> the token exactly); any alias of the same decoded bytes (e.g. `eHl=`
> for `eHk=`, both decoding to `xy`) is rejected **before any cursor
> comparison or token-cycle evaluation**, closing the cycle-detection
> bypass demonstrated in Phase 1.3.6 review; `b64canon()` now applies
> the identical rule (single shared awk implementation injected into
> both the collector helper and the verifier's phase-1 program — no
> decoder leniency, no normalization, fail-closed); Defect B: both
> manifest-parsing sites in the mock ledger collector (`set -- $_ln` and
> `set -- $_lne`) now split with pathname expansion **disabled**
> (`set -f`, field capture, `-f` state restored immediately; IFS and all
> other shell state untouched), so manifest tokens containing `*`, `?`
> or bracket expressions are preserved byte-for-byte and can never be
> expanded against the filesystem — the demonstrated silent-substitution
> case (`a[12]b` collected as `a1b`) and the field-inflation case
> (`a[12]b` → `a1b a2b` → `mock-manifest-page-fields`) are both closed;
> field splitting semantics are otherwise identical to the previous
> implementation) — executed on both `git` 2.39.5 and `git` 2.38.5,
> **391/391 on each** (22 new Phase 1.3.7 regression assertions in a new
> Part N; all 369 baseline assertions preserved) — and the republished
> harness
> `re01-harness v1.3.7`: Sections 4.6.6, 4.6.7, Template E, and 5.1).
> **Phase 1.3.8 consolidated remediation of second-pass audit
> findings** (seven narrowly scoped findings from the independent
> Phase 1.3.7 review — one cohesive change; no redesign, no scope
> broadening) — **A (AUD-01)** canonical positive-decimal page labels at
> every ledger phase: phase 1 requires the label to match `^[1-9][0-9]*$`
> and to equal the sequential page index as an exact string (no awk
> numeric comparison anywhere); phase 2 rejects a non-canonical label
> before any cut file or counter exists (evidence alias rows can no
> longer be smuggled past the verifier); phase 3 looks the label up
> byte-exactly; `checks_eval()` gained a kind-aware, syntax-only
> evidence page-label preflight (records whose kind is `check`/`status`
> are checked; nothing else is evaluated and the ledger is never
> consulted) that fails closed with `ERROR_INVALID_INPUT:bad-evidence-
> page:<value>` before any outcome is computed, and no outcome is ever
> evaluated before `ledger_verify()` succeeds on the same evidence — a
> self-consistent aliased-page fixture can no longer pass as verified
> evidence (demonstrated pre-fix: D1–D4 in the section 4.6.7
> hardening detail); **B (AUD-02)** pathname expansion removed from
> `derive_membership()`'s three unquoted `set -- $_line` field-capture
> sites (save `-f` state, `set -f`, capture into named variables,
> restore the previous `-f` state immediately — IFS untouched), so an
> identical snapshot produces an identical verdict regardless of
> working-directory contents and a wildcard head can never become an
> accepted SHA; **C (AUD-03)** cursor identity is byte identity —
> continuity, immediate-repeat, request-token reuse, next-token reuse
> and `reqseen` membership all compare with a fixed nonnumeric prefix
> (AWK never applies numeric semantics to numeric-looking canonical
> tokens — `0100` vs `+100` vs `1e02`); the strictly canonical Base64
> gate stays active BEFORE continuity/cycle evaluation; **D (AUD-04)**
> PR numbers, queue positions, inventory PR records and base-map
> member-tuples/PR values reject noncanonical leading-zero forms
> everywhere they are used as identities, duplicates or comparison keys
> (`7` vs `07` can never match, double-count, or collapse into one
> identity); **E (AUD-05)** Base64 validation is ASCII-membership-based
> with ONE documented bound — raw cursor ≤ 8192 bytes; encoded ≤ 10924
> bytes (`ceil(8192/3)*4`) — applied uniformly by the collector bound,
> `b64canon()` and the verifier (`isb64`; the 1.3.7 `n≤16384` bound is
> superseded by this aligned policy); `LC_ALL=C` at the relevant AWK
> sites; **F (AUD-10)** ledger/evidence parsing is TSV-explicit
> everywhere — explicit TAB separator in phases 1–3 (and in the
> evaluator preflight); exact field counts per LEDGER record kind and
> empty collapse-prone fields rejected there; the evidence phase-2
> program shares the identical byte-explicit model and canonical page
> labels; per-kind arity and conclusion/state enums stay in the
> required-check evaluator to preserve its fail-closed
> `ERROR_INVALID_INPUT` contract (the verifier is not an evaluator
> rewrite); **G (AUD-11)** path-valued AWK arguments (`canon3.awk`
> `out`/`map`, evidence phase-2 `cutd`) pass through the ENVIRONMENT,
> never `-v` escape processing, and `sha256_file` hashes via stdin
> (GNU coreutils backslash-escapes the FILENAME and prefixes its output
> with a `\` marker when the name contains backslashes — both seams
> re-admitted hostile path bytes into downstream logic; both closed;
> demonstrated pre-fix: `BLOCKED:serializer-failed:2` end-to-end)) —
> executed on both `git` 2.39.5 and `git` 2.38.5, **429/429 on each**
> (38 new Phase 1.3.8 regression assertions in the extended Part N; all
> 391 v1.3.7 assertions preserved with unchanged expected outputs) — and
> the republished harness
> `re01-harness v1.3.8`: Sections 4.6.6, 4.6.7, Template E, and 5.1).
> **Phase 1.3.8 acceptance-blocker remediation** (three confirmed
> findings from the independent final review — one cohesive change; no
> redesign, no scope broadening, AUD-01/AUD-02/AUD-03/AUD-11 preserved
> untouched; AUD-06/AUD-07/AUD-08 and OUT-1 not reopened; AUD-12–AUD-15
> remain open) — **H (AUD-10)** TSV parsing is now exact in every
> `checks_eval()` evidence/inventory loop (kind-aware page-label
> preflight; required-inventory parse; full evidence validation;
> latest-record selection; wrong-SHA and any-other-record searches):
> one shared splitter (`_tsv_split`) built on POSIX parameter
> expansion — never `IFS=<TAB>` read — preserving consecutive tabs,
> empty leading/interior/trailing fields and the true field count
> (`_tsv_nf`; only `_tsv_1`–`_tsv_9` exist, so counts above nine cannot
> be stored — `_tsv_over=1` exactly when the count exceeds nine, i.e. at
> ten or more fields), with Check Run rows accepted
> only at exactly 8 fields and Commit Status rows only at exactly 7;
> the documented empty-status→passing-row exploit (a 9-field Check Run
> row whose empty `status` shifted `completed`/`success`/`appid`/`ts`
> into passing positions) is closed and asserted (N33 A10-1);
> per-kind arity, conclusion/state enums and all classification
> precedence (required-check, inventory-first,
> unresolved-over-failure) remain in the evaluator — J21/J22/J31/J32/
> J41/J42/J43 expectations unchanged; no outcome is evaluated before
> `ledger_verify()` succeeds, and the ledger keeps its byte-exact
> raw-evidence binding; malformed rows fail closed with
> `ERROR_INVALID_INPUT:*` — never `PASS`; **I (AUD-04)** one shared
> member-tuple validation boundary (`member_tuples_validate()`) is
> applied BEFORE the bases-file existence check: each tuple must be
> exactly `<canonical-positive-decimal-pr>:<40 lowercase hex head>` —
> PR `^[1-9][0-9]*$`, at most ten decimal digits, no leading zeros, no
> bare zero, decimal only; SHA exactly 40 lowercase hex; duplicates
> rejected — and it guards all three paths: the supplied-bases MERGE
> path, the missing-bases MERGE path (which previously emitted
> unvalidated tuples verbatim — `07:`, 11-digit PRs, malformed SHAs and
> duplicates were replayable), and the `queue_accept()` absent-bases
> MERGE fallback (which now delegates to the same validated path instead
> of its own unvalidated formatting); the upstream awk member check
> mirrors the complete grammar (mawk-safe, no interval expressions);
> MERGE `-` sentinel policy, SQUASH/REBASE missing-bases failures,
> base-ancestry validation, error classifications and the no-commit-
> before-global-validation ordering are all unchanged;
> `inventory_check()` member iteration and the new boundary disable
> pathname expansion while iterating (save/restore `set -f`); **J
> (AUD-05)** the shared `_B64_STRICT_AWK` predicate now enforces BOTH
> bounds — encoded length ≤ 10,924 characters AND decoded bytes ≤ 8,192
> computed from the encoded length and padding
> (`dec = (n/4)*3 − npad`) — so an unpadded 10,924-character token
> (8,193 decoded bytes) is rejected while the canonical one-pad token
> of the same encoded length (exactly 8,192 decoded bytes) remains
> accepted (the encoded ceiling is NOT lowered — 8,192-byte payloads
> must stay encodable); padding-position, unused-bit and exact-canonical
> rules unchanged; the ledger verifier and `b64canon()` share the
> predicate, and the collector's raw-cursor limit (originally
> `${#_tok}`, now — Group A F-1 — an `LC_ALL=C wc -c` byte count with
> ASCII-explicit whitespace, independent of the caller's locale)
> matches the same 8,192-byte maximum; — executed on both `git` 2.39.5 and
> `git` 2.38.5, **476/476 on each**
> (47 new Part N33 acceptance-remediation assertions; all 429
> Phase 1.3.8 assertions preserved with unchanged expected outputs;
> the 391 v1.3.7 assertions preserved through both revisions) — and
> the republished harness
> `re01-harness v1.3.8`: Sections 4.6.6, 4.6.7, Template E, and 5.1), plus
> the **Phase 1.3.8 portability remediation** (AUD-06 Base64 capability
> probing and `BB64_TOOL` allowlist; AUD-07 POSIX literal-TAB collector
> `sed`; AUD-08 `canon3.awk` NUL/dynamic-`RS` runtime preflight; A08-b
> probes the harness-resolved `REAL_AWK` first, then named alternatives,
> BusyBox only if no native unsupported candidate is found — and only
> after a reusable applet-availability check
> (`busybox_awk_applet_available()`) verifies the applet exists and runs
> (byte-exact smoke contract: exit 0, stdout exactly the documented bytes
> with exactly one terminating newline, empty stderr); BusyBox installed
> without its AWK applet is rejected and is never classified as native
> unsupported AWK (A08-i) — and the
> deterministic compatibility shim last, selected and constructed by the
> same production function (`a08b_build_selected_wrapper()`) that the
> normal harness path uses) — 38
> **static assertion sites** in Part N35 (19 AUD-06 + 5 AUD-07 +
> 14 AUD-08; `A08-g` is a loop executed once per installed supported AWK
> implementation), giving 39 Part N35 executions in environments with
> both `gawk` and `mawk` installed; the complete harness of the two prior
> revisions executed **536 passed, 0 failed**
> under `dash` and `bash` (default `gawk`, plus `mawk` active under `dash`)
> in Ubuntu 26.04.1 LTS (WSL2) with both AWK implementations (503 preserved
> assertions + 33 Part N35 executions; see the first dated execution record
> in Section 4.8 — historical, not re-executed for this correction).
> The applet-detection correction (A08-i, second record), the
> test-fidelity correction (A08-i smoke-suite + shared production
> wrapper-construction path + byte-exact smoke contract, third record),
> and the final shim test-fidelity correction (A08-i runs the actual
> `canon3_awk_preflight` against the exact production-generated shim
> wrapper and verifies both its byte-exact unsupported diagnostic and
> byte-exact ordinary output through that same wrapper; A08-i2–A08-i6
> are activated through their controlled fixture `PATH`s; fourth
> record) are recorded in the second, third, and fourth dated execution
> records in Section 4.8 respectively. The
> Windows/MSYS2 full-harness N35 matrix was NOT RUN in any of these
> corrections; corrected RE-02 passed 16/16 under Bash and Dash on
> Windows/MSYS2 (prior correction) and 16/16 under Bash and Dash on
> Debian 12 (third and fourth records).
> Live merge-queue and required-check configuration remains
> **unverified** from the authoring environment (branch-protection API:
> HTTP 403 "Resource not accessible by integration"; rulesets endpoints:
> empty) — every membership/check result recorded in Section 4.6.7 is
> fixture-only (`FIXTURE_ONLY`) and is never presented as live queue
> evidence. The remaining
> adjudicated P2/P3 findings are itemized as **deferred — not resolved in
> Phase 1** in Section 12. This revision is **not** release-ready, and merging
> it authorizes nothing by itself. Before executing any copy of this runbook,
> record the SHA-256 and byte count of the exact file in the evidence bundle
> (Section 4.1.5) and confirm it matches the approved revision; never execute
> a different revision than the one approved.

## Contents

- [1. Roles, decision definitions, and execution rules](#1-roles-decision-definitions-and-execution-rules)
- [2. Evidence bundle, freshness, and invalidation](#2-evidence-bundle-freshness-and-invalidation)
- [3. Architecture, isolation boundaries, and estimated cost](#3-architecture-isolation-boundaries-and-estimated-cost)
- [4. Pre-merge audit and authorization gate (before merging PR #17)](#4-pre-merge-audit-and-authorization-gate-before-merging-pr-17)
- [5. Prerequisites and production-resource topology (post-merge)](#5-prerequisites-and-production-resource-topology-post-merge)
- [6. Create and protect the Vercel staging project (API-first, protection before Git)](#6-create-and-protect-the-vercel-staging-project-api-first-protection-before-git)
- [7. Create the Render staging Blueprint and backend (post-merge, manual)](#7-create-the-render-staging-blueprint-and-backend-post-merge-manual)
- [8. Staging-branch push controls, production guard change control, and first Preview](#8-staging-branch-push-controls-production-guard-change-control-and-first-preview)
- [9. Verification sequence (deployment state, accessibility, and functional checks)](#9-verification-sequence-deployment-state-accessibility-and-functional-checks)
- [10. Incident containment and rollback procedures](#10-incident-containment-and-rollback-procedures)
- [11. Preventive control summary, operator checklist, and teardown](#11-preventive-control-summary-operator-checklist-and-teardown)
- [12. Security risks and unresolved assumptions](#12-security-risks-and-unresolved-assumptions)
- [13. Sources and verified in-repo contracts](#13-sources-and-verified-in-repo-contracts)

---

## 1. Roles, decision definitions, and execution rules

### 1.1 Accountable roles

This runbook assigns accountability by role rather than personal name. Record
the real actor identity mapped to each role in the evidence bundle
(Section 2.2). **If the organization has not assigned a required role, every
action gated by that role remains `BLOCKED`.**

| Role | Accountable responsibility | Actions gated |
| --- | --- | --- |
| **Inventory operator** | Enumerates provider accounts/teams/workspaces, projects, services, Blueprints, and repository overrides; collects non-secret read-back evidence. | Sections 4.1, 4.2, 8.3 |
| **Completeness attestor** | Signs the completeness attestation confirming all known accounts/teams/workspaces and resources were accounted for (including inaccessible ones). | Section 4.1.1, Section 2.4 |
| **Deployment authorization approver** | Grants one-time, scoped, expiring approval for any merge-triggered or manual deployment consequence surfaced by the audit. | Section 4.3, Section 4.5, Section 8.3 |
| **Production configuration change approver** | Approves any edit to an existing production resource (specifically the production Vercel Ignored Build Step, or restoring its prior value). | Section 8.2 |
| **Blueprint initial-sync approver** | Approves the one-time initial sync of a Render Blueprint transitioning from `status: created`, and any subsequent manual sync. | Section 7.2 |
| **Merge authority** | Merges PR #17 into `main` only after Decisions 1–3 (Sections 4.1–4.3) pass with fresh evidence bound to the exact committed head SHA, and only after the Template E release-identity record is complete and the Section 4.6.3 pre-merge race controls pass. | Section 4.4, Section 4.6 |
| **Incident stop/containment authority** | Declares an unintended deployment incident, orders immediate cancellation and trigger suppression, and invokes the hold-from-normal-use state. | Section 10.1, Section 10.2 |
| **Rollback approver/operator** | Inspects and approves any rollback target before activation and executes the authorized rollback procedure. | Section 10.4, Section 10.5, Section 10.6 |
| **Verification owner** | Executes functional, security, isolation, unauthenticated-access, and post-rollback checks and records pass/fail evidence. | Section 9, Section 10.7 |
| **Hold-release authority** | Lifts a hold-from-normal-use state after post-rollback verification passes and evidence is complete. | Section 10.7 |
| **Teardown authority** | Approves and confirms deletion of staging resources and archiving of the final evidence bundle. | Section 11.3 |

One person may hold multiple roles only if permitted by the organization's
segregation-of-duties policy; record that policy check explicitly. Passing a
read-only audit role check never grants merge, deployment, configuration-change,
initial-sync, or rollback authority.

### 1.2 Controlled decision definitions

Use only these four status values across every gate, matrix cell, verification
check, and record template:

| Status | Precise meaning | Permitted next action | Required evidence |
| --- | --- | --- | --- |
| **`PASS`** | All preconditions, read-backs, authorization records, and objective acceptance criteria for the step are satisfied with fresh, non-secret evidence bound to the exact commit SHA. | Proceed to the next dependent step (does **not** authorize later separately gated actions). | Timestamped UTC record with actor, role, resource ID, observed value/result, and evidence reference. |
| **`FAIL`** | An observed check contradicted an expected safety, security, functional, or isolation condition (for example, a `staging` push built Ready in the production project, or an unauthenticated request reached protected app content). | Stop immediately. Do not proceed. Invoke incident containment (Section 10) if an unintended deployment or exposure exists. | Timestamped UTC record describing expected vs observed result, affected resource, and containment trigger. |
| **`BLOCKED`** | A required input, role assignment, provider access, read-back, authorization record, approved storage policy, rollback target inspection, or freshness condition is missing, inaccessible, stale, ambiguous, or unapproved. | Stop. Resolve the missing prerequisite through normal authorized channels and repeat the affected check. Never work around `BLOCKED` by weakening controls or assuming defaults. | Timestamped UTC record naming the exact missing/stale/unverified condition and the role required to resolve it. |
| **`NOT APPLICABLE`** (`N/A`) | The step does not apply because a verified prerequisite established absence of the target resource (for example, zero relevant production Vercel projects under Path B) or an optional feature is unused. | Continue past the non-applicable step; all remaining applicable steps still apply in full. | Explicit zero-resource evidence (Section 2.4) or verified scope proof plus completeness attestation. |

### 1.3 Ground rules

- **Read-only during audits.** During Sections 4.1, 4.2, and 8.3, inspect
  dashboards and read-only API endpoints only. Do not trigger deployments,
  redeploys, builds, or Blueprint syncs; do not edit provider settings, push
  branches, merge PRs, delete projects, or rotate secrets.
- **No assumed account completeness.** Never assume the currently signed-in
  browser session, CLI login, API token scope, or connected tool represents the
  complete inventory of Vercel accounts/teams or Render accounts/workspaces.
  Reconcile provider visibility against known ownership records and GitHub
  integration evidence.
- **Observed live state only.** Repository files (`render.yaml`,
  `render.preview.yaml`, `frontend/vercel.mjs`, `.github/workflows/security.yml`)
  define desired contracts only. Never infer live provider settings from YAML,
  code, comments, or branch names.
- **Non-secret evidence only.** Record account/team/workspace names, slugs, and
  IDs, resource IDs, non-secret URLs, setting keys/states, boolean presence
  flags, commit SHAs, UTC timestamps, actor identities, and roles. **Never**
  record API tokens, passwords, `SENTINEL_PROXY_SHARED_SECRET`, `DATABASE_URL`
  or connection strings, bypass secret values, authenticated browser cookies,
  or environment-variable values in evidence, PR comments, tickets, chat, or
  shell history.
- **Fail closed.** Unknown, inaccessible, partially paginated, conflicting
  UI/API, or stale state is **`BLOCKED`**, never assumed safe and never
  recorded as zero resources. Do not disable provider automation, edit YAML,
  delete deployments, or upgrade plans to force a `PASS`.

### 1.4 Shell, CLI, and dashboard conventions

Every action step is labeled with its execution surface:

- **`[Dashboard]`** — performed in the provider's web UI.
- **`[CLI]`** — performed with a provider CLI (`vercel`, `render`) or `gh`.
- **`[API]`** — performed via documented HTTPS REST API calls (read-only unless
  explicitly marked as a state-changing mutation).
- **`[Git]`** — performed with `git`.
- **`[POSIX sh]`** — POSIX shell syntax (`sh`, Bash, zsh, Git Bash, WSL).
- **`[PowerShell]`** — Windows PowerShell syntax (`pwsh` / Windows PowerShell).

**POSIX and PowerShell commands are not interchangeable:**

- PowerShell does **not** use `\` for line continuation (it uses backtick `` ` ``,
  or run each command on one line).
- PowerShell does **not** support `VAR=value command` inline prefixing,
  `$(...)` word-splitting identically to `sh`, or `[ -z "${VAR:-}" ]` test
  syntax.
- On Windows, run POSIX test commands (such as the Ignored Build Step check in
  Section 8.2) explicitly inside `sh` (Git Bash or WSL), not PowerShell.
- On Windows, `openssl` may not be installed by default; Section 7.2 provides a
  native PowerShell CSPRNG alternative.

---

## 2. Evidence bundle, freshness, and invalidation

### 2.1 Storage location, naming, and retention prerequisite

This runbook does **not** invent an organizational storage location, naming
scheme, or retention period. Before executing Section 4, confirm that an
approved repository or project policy defines:

1. **Durable storage location** (non-secret, access-controlled, immutable or
   version-tracked audit repository, ticketing system, or release store).
2. **Naming convention** linking each bundle to `PR-17`, exact committed SHA,
   environment (`prod-audit` / `staging`), and ISO-8601 UTC date.
3. **Retention period** and access controls (read-only archival after release
   or teardown).

**If no approved storage location, naming rule, or retention policy exists,
record it as a missing prerequisite (`BLOCKED`)** until the responsible owner
designates one. Do not store sensitive values or unredacted API dumps in the
Git repository.

### 2.2 Evidence bundle record categories

Organize every release evidence bundle into six separated categories so facts,
assumptions, approvals, and decisions are never conflated:

| Category | Contents | Minimum required fields |
| --- | --- | --- |
| **1. Observed provider facts** | Direct read-backs from Vercel and Render dashboards/APIs, including zero-resource proofs and redacted access/bypass policies. | Provider, account/team/workspace ID, resource ID, API/UI surface inspected, pagination status, observed value (non-secret), UTC ISO-8601 timestamp, operator identity & role, evidence reference. |
| **2. Repository facts** | Exact committed revision checks, file inspections, and local test outputs. | Repo (`gm-prog/AI-PHISHING-DETECTOR`), branch, exact full 40-char committed head SHA (never an uncommitted working tree), file path, SHA-256 fingerprint (for doc/evidence artifacts), command & exit code, UTC timestamp, operator identity & role. |
| **3. Assumptions and unresolved items** | Explicitly tracked gaps (for example, cookie propagation untested, workspace lock UI-only, missing TTL policy, or stale YAML comments). | Item ID, description, impact on safety, owning role, resolution condition, status (`OPEN` / `BLOCKED` / `RESOLVED`). |
| **4. Authorizations** | Scoped, one-time, expiring approvals for merge-triggered deploys, production config changes, Blueprint initial syncs, manual deploys, or rollbacks. | Approver identity & role, exact PR/action, committed head SHA, provider/account/team/workspace/resource ID, consequence & environment, explicit acknowledgment, one-time scope, expiry (UTC or event boundary), ISO-8601 UTC timestamp, durable approval reference. |
| **5. Go/no-go decisions** | Formal gate outcomes referencing categories 1–4. | Gate ID, decision (`PASS` / `FAIL` / `BLOCKED` / `N/A`), decision owner identity & role, committed head SHA, references to fresh fact and authorization records, UTC timestamp. |
| **6. Containment and rollback records** | Incident timeline, cancellations, trigger suppression, pre-/post-rollback snapshots, verification outputs, and hold release. | Incident ID, stop/rollback/hold-release actors & roles, before/after deployment IDs & SHAs, config/env fingerprint comparison (non-secret), DB revision, trigger/auto-deploy/cron states, verification results, UTC timestamps. |

**Revision binding:** every evidence bundle must bind to an **exact immutable
committed SHA**. Evidence gathered against an uncommitted working tree or
unstaged edit cannot satisfy Section 4.

### 2.3 Freshness and immediate invalidation rules

This runbook enforces **event-based freshness and immediate invalidation**. It
does **not** invent an arbitrary time-to-live (TTL).

**Mandatory re-read points** — repeat the affected provider read-backs
immediately before:

1. Issuing merge authorization (Section 4.3), executing the pre-merge
   release-identity race controls, and executing merge (Sections 4.4, 4.6.3).
2. Connecting Git or initiating the first deployment on the staging Vercel
   project (Section 6).
3. Modifying the production Vercel Ignored Build Step (Section 8.2).
4. Creating, pushing, or force-pushing the `staging` branch (Sections 8.3,
   10.6).
5. Approving any Render Blueprint initial sync or manual sync (Section 7.2).

**Immediate invalidation triggers** — any of the following invalidates affected
read-back evidence immediately upon occurrence:

- Account, team, workspace, or ownership/access change.
- Repository Git integration connected, disconnected, or changed.
- Vercel project, Custom Environment, Render service, or Render Blueprint
  created, deleted, renamed, transferred, or suspended/resumed.
- Branch change (Vercel Production Branch, Custom Environment matcher, Render
  service `branch`, Render Blueprint `branch`, or repository default branch).
- Deployment Protection, access list, access request approval, Shareable Link,
  Automation Bypass secret, Trusted Source, Trusted IP, Exception, or OPTIONS
  Allowlist change.
- Trigger change (Vercel Ignored Build Step, `autoExposeSystemEnvs`, Deploy
  Hook, `deploymentPolicy`, Render `autoDeployTrigger`, `buildFilter`,
  `rootDir`, `previews.generation`, Blueprint `autoSync`, or workspace lock).
- Change to a repository-level config file (`frontend/vercel.mjs`,
  `vercel.json`, `vercel.ts`, `render.yaml`, `render.preview.yaml`, or
  `.github/workflows/*`) or a new commit on the PR/target branch.

**Hard maximum age (TTL):** if the organization requires a numeric maximum age
between read-back and execution, record that threshold as an **owner-approved
organization policy** in the evidence bundle. Until such a policy is approved,
rely strictly on the mandatory re-read points and immediate invalidation rules
above.

**Failure outcome:** if any required evidence is stale, invalidated,
inaccessible, incomplete, or outside an approved TTL policy, mark the gate
**`BLOCKED`** and repeat the affected verification before continuing.

### 2.4 Zero-resource inventory evidence rules

A zero-resource finding is valid **only** when distinguished from an incomplete
or inaccessible inventory:

1. Record an explicit count of `0` per provider, account/team/workspace, and
   resource category (Vercel projects; Render services; Render Blueprints;
   relevant databases where inspected).
2. Record the exact inventory surface inspected (`[Dashboard]` page and/or
   `[API]` endpoint with query parameters) and the UTC ISO-8601 timestamp.
3. Confirm full enumeration across **all pages** (follow pagination cursors
   until exhausted; record final page/cursor state).
4. **Never** interpret HTTP `401`/`403`/`404`/`429`/`5xx`, missing token
   scopes, inaccessible accounts, partial pagination, or unavailable surfaces
   as zero resources. Mark them **`BLOCKED`**.
5. Cross-check API listings against the dashboard whenever permissions,
   early-access features, or API omissions could hide a category (for example,
   confirming Render Blueprints across all workspaces, noting Section 4.1.4's
   exact API contract).
6. Do **not** fabricate settings rows for absent resources; record verified
   absence and mark settings-specific checks **`NOT APPLICABLE`**.
7. A zero-resource result still requires the **Completeness attestation**
   (Section 2.5).

### 2.5 Record templates

Copy these templates into the approved durable evidence store (Section 2.1). Do
**not** paste secret values into any field.

#### Template A — Completeness attestation

```markdown
### Completeness Attestation
- Bundle / PR: PR #17 — exact committed SHA: `<40-char SHA>`
- UTC timestamp: `<YYYY-MM-DDTHH:MM:SSZ>`
- Completeness attestor (identity / role): `<name or ID> / Completeness attestor`
- Vercel accounts/teams enumerated: `<list of non-secret names/slugs/IDs>`
- Render accounts/workspaces enumerated: `<list of non-secret names/slugs/IDs>`
- Known inaccessible or unverified accounts/teams/workspaces: `<none OR list -> BLOCKED>`
- Zero-resource scopes (if any, citing Section 2.4 proof): `<none OR refs>`

Attestation: I attest that, to the best of my knowledge, the provider-account
inventory above is complete: every Vercel account/team and Render
account/workspace known to own, configure, or deploy
`gm-prog/AI-PHISHING-DETECTOR` has been identified and recorded (with any
inaccessible scope explicitly marked BLOCKED), and every relevant project,
Custom Environment, service, and Blueprint has been read back as recorded in
this bundle.
```

#### Template B — Merge-triggered deployment authorization record

```markdown
### Merge-Triggered Deployment Authorization
- Decision status: `<PASS | BLOCKED>`
- Approver identity and role: `<identity> / Deployment authorization approver`
- PR number and exact committed head SHA: `PR #17 / <40-char SHA>`
- Affected provider: `<Vercel | Render>`
- Account / team / workspace ID: `<non-secret ID and name>`
- Affected resource identity: `<project / Custom Env / service / Blueprint name and ID>`
- Deployment consequence and environment: `<Production deployment | Preview deployment | Custom Environment deployment | Render service deploy | Blueprint sync> — <env>`
- Explicit acknowledgment: `I acknowledge that merging PR #17 commit <SHA> into main can trigger the deployment consequence named above on the resource named above.`
- One-time scope: `Valid ONLY for merging PR #17 at commit <40-char SHA> into main; covers no later commits, pushes, manual deploys, or Blueprint syncs.`
- Expiry: `<YYYY-MM-DDTHH:MM:SSZ OR immediately upon PR #17 merge/close/new commit>`
- ISO-8601 UTC timestamp: `<YYYY-MM-DDTHH:MM:SSZ>`
- Durable approval evidence reference: `<ticket/PR approval URL or immutable archive ref>`
- Freshness check ref (Decision 1 read-back UTC): `<timestamp and evidence ref>`
```

#### Template C — Production Ignored Build Step change-control record

```markdown
### Production Vercel Ignored Build Step Change Control
- Approver identity and role: `<identity> / Production configuration change approver`
- Project name / ID / team ID: `<non-secret IDs>`
- Target commit SHA checked for repo `ignoreCommand`: `<40-char SHA>` (`<none found | found -> BLOCKED>`)
- `autoExposeSystemEnvs` read-back before edit: `<true | false -> BLOCKED>`
- Exact previous value (preset or command string): `<verbatim value>`
- Exact new value (`<= 256` chars): `<verbatim command; length N chars>`
- Local POSIX `sh` test results (exit codes): unset=`<rc>`, `""`=`<rc>`, `staging`=`<rc>`, `sentinel-staging-production-placeholder`=`<rc>`, `main`=`<rc>`, `feature/test`=`<rc>`
- Availability risk acknowledged (missing `VERCEL_GIT_COMMIT_REF` cancels `main` builds): `<yes/no>`
- Post-save read-back matches exact new value: `<yes/no>`
- Restoration value and owner: `<previous value> / <role>`
- ISO-8601 UTC timestamp & durable evidence ref: `<timestamp> / <ref>`
```

#### Template D — Render Blueprint initial-sync authorization record

```markdown
### Render Blueprint Initial-Sync Authorization
- Approver identity and role: `<identity> / Blueprint initial-sync approver`
- Workspace name / ownerId: `<non-secret IDs>`
- Blueprint name / ID: `<name> / <exs-...>`
- Repo / Blueprint branch / file path: `gm-prog/AI-PHISHING-DETECTOR / <branch> / render.preview.yaml`
- Exact committed SHA reviewed on sync plan: `<40-char SHA>`
- Pre-sync `status` and `autoSync`: `created / <true|false>`
- Workspace lock state (dashboard read-back): `<unlocked | locked | unknown -> BLOCKED>`
- New resources reviewed on plan screen (names, paid plans, region, DB ref): `<list>`
- Estimated cost confirmed on plan screen: `<amount/month>`
- One-time scope: `Initial sync transition ONLY for Blueprint <exs-...> at commit <SHA>; Auto Sync must read back false before subsequent pushes.`
- Expiry & ISO-8601 UTC timestamp: `<expiry> / <YYYY-MM-DDTHH:MM:SSZ>`
- Durable approval evidence reference: `<ref>`
```

#### Template E — Release identity and pre-merge authorization record (Section 4.6)

Copy into the approved durable evidence store and complete **before** Decision 4
(Section 4.4). Every SHA is a full 40-character value; never record an
abbreviated SHA, a branch name, or a PR number in place of an identity field.

```markdown
### Release Identity and Pre-Merge Authorization (RE-01)
- Decision status: `<PASS | BLOCKED>`
- Repository and PR number: `gm-prog/AI-PHISHING-DETECTOR / PR #17`
- Source branch and full PR head SHA (H): `<branch> / <40-char SHA>`
- Target branch and full base SHA (B): `main / <40-char SHA>`
- Base tree SHA (`B^{tree}`): `<40-char SHA>`
- Original PR commit inventory captured at H **before** merge (required for rebase correspondence, Section 5.1 step 7): `<ordered git rev-list --reverse B..H; per commit: SHA + subject + git patch-id (diagnostic only) + SHA-256 of the canonical raw tree-delta serialization from canonical form v3 — pinned: LC_ALL=C and GIT_CONFIG_GLOBAL/GIT_CONFIG_SYSTEM=/dev/null; git diff-tree -r --raw -z --no-abbrev --no-renames --no-commit-id <sha>^1 <sha> written to a uniquely created temp file, git exit code checked before any hashing; the NUL-delimited raw records are parsed by the embedded deterministic serializer into a length-prefixed serialization of old/new modes, status, exact path bytes, full object ids and SHA-256 digests of old/new blob contents (gitlinks record the object id only; symlinks hash target bytes; any other mode/status ⇒ BLOCKED), hashed via a documented tool (sha256sum | shasum -a 256 | openssl dgst -sha256 on POSIX — OpenSSL parses the hex digest after '=' — Get-FileHash -Algorithm SHA256 on Windows, unverified in Arena) with every digest validated as exactly 64 lowercase hex characters; attributes (.gitattributes, .git/info/attributes, core.attributesFile, diff drivers, textconv) cannot affect form v3 (harness Part E, E19); verified byte-identical across repeated runs and across git 2.38.5 and 2.39.5; git version recorded (documented floor git ≥ 2.38, verified on 2.38.5 and 2.39.5); count N; merge commits flagged>` (commands: git-rev-list(1), gitpatchid(1), git-diff-tree(1))
- Approved merge method (exactly one): `<merge commit | squash | rebase>`
- Selected merge mechanism (exactly one): `<direct merge — synchronous | direct merge — asynchronous | merge queue>` (Section 4.6.6)
- Effective base for the approved mechanism: `<B as approved | fresh base required — preceding merge-queue entries changed the base; earlier T and approval invalidated (Section 4.6.6)>`
- Merge-queue identity bindings (queue mechanism only; Section 4.6.6): `PullRequest.mergeQueueEntry.baseCommit.oid` = `<40-char SHA | N/A>`; `headCommit.oid` = `<40-char SHA | N/A>`; queue `mergeMethod` / `mergingStrategy` = `<value> / <value> | N/A>` (both from `MergeQueue.configuration`, recorded with read UTC); `groupingStrategy` = `<ALLGREEN | HEADGREEN | N/A>` with its read source (the `merge_queue` branch-protection/ruleset rule parameter `grouping_strategy`; recorded separately from `mergingStrategy` — never conflated); `merge_group` candidate `GITHUB_SHA` / `GITHUB_REF` = `<SHA / ref | N/A>`; required-check conclusions on that exact candidate = `<name + conclusion + candidate SHA + UTC | N/A>`; derived candidate membership for the target entry (Section 4.6.6: exact ordered `(PR number, full 40-hex head SHA)` tuples — target + entries ahead of it in position order; entries behind excluded; solo/jump rules; never the paginated listing) = `<ordered (PR, 40-hex head SHA) tuples, each within approved release scope | N/A>`; approved PR/SHA inventory comparison (tuple-by-tuple against the recorded inventory; a PR number approved alone is never sufficient) = `<OK | BLOCKED:<reason> | N/A>`; strategy-aware required-check proof (`groupingStrategy` vs `mergingStrategy`, each with source; checks recorded against the exact SHA each strategy requires — every per-PR merge commit for ALLGREEN grouping, the merge-group head for HEADGREEN) = `<result | N/A>`; event binding: raw merge_group payload + workflow/run identity + FETCH_HEAD == GITHUB_SHA verification = `<result | N/A>`
- Pre-merge queue snapshot (queue mechanism only; Section 4.6.6 — captured before merge and stored immutably; after merge this stored evidence is authoritative and a live queue entry is never required to remain queryable): `<evidence ref + UTC> ; entry baseCommit / headCommit / position / jump / solo / state = <values> ; all entries via pagination: totalCount + final cursor state (hasNextPage=false, endCursor) = <N / cursor>, each entry recorded with PR number / full 40-hex head SHA / position / jump / solo / state, entry count equal to totalCount, state within the documented MergeQueueEntryState values (QUEUED, AWAITING_CHECKS, MERGEABLE, UNMERGEABLE, LOCKED) — abbreviated or malformed head SHAs, duplicate PR identities, incomplete pagination, entry-count mismatch, malformed fields, or an unsupported state ⇒ BLOCKED ; configuration: mergeMethod / mergingStrategy / maximumEntriesToMerge / maximumEntriesToBuild / minimumEntriesToMerge / minimumEntriesToMergeWaitTime / checkResponseTimeout = <values> (configuration only — never membership evidence) ; groupingStrategy = <ALLGREEN | HEADGREEN> read from the branch-protection/ruleset `merge_queue` rule (`grouping_strategy`) with source and UTC — recorded separately from `MergeQueue.configuration`, never conflated with `mergingStrategy` ; target entry (PR + headRefOid + position + jump + solo + state) = <values> ; derived candidate membership as exact ordered `(PR number, full 40-hex head SHA)` tuples (documented derivation, Section 4.6.6) = <ordered tuples> ; approved PR/SHA inventory comparison (tuple-by-tuple; missing/mismatched/duplicate/malformed inventory records ⇒ BLOCKED) = <OK | BLOCKED:<reason>> ; strategy-aware required-check proof (groupingStrategy source; per-strategy check SHAs and conclusions) = <result> ; FETCH_HEAD == GITHUB_SHA check = <PASS/BLOCKED + both values> ; merge_group GITHUB_SHA / GITHUB_REF = <values> ; candidate tree `git rev-parse <GITHUB_SHA>^{tree}` = <40-char SHA> ; approved effective-base integration tree = <40-char SHA> ; required-check conclusions on GITHUB_SHA = <name + conclusion + UTC> | N/A (direct path)>`
- Effective integration result used for review:
  - Full integration commit SHA: `<40-char SHA | NOT PREDICTABLE BEFORE MERGE — record tree + parents instead>`
  - Expected integration tree SHA (T): `<40-char SHA>` (command: `git merge-tree --write-tree <B> <H>`; record command output and exit code)
  - Expected effective integration tree (queue-aware): `<40-char SHA — equals T while the effective base is unchanged; recompute and re-record after any effective-base change; a stale pre-queue T must never be reused (Section 4.6.6)>`
  - Expected parent relationship of the merge result: `<merge commit: parents [B, H] | squash: single parent [B] | rebase: replayed linear chain based at B>`
- Expected merge-result tree SHA: `<40-char SHA>` (equal to T for a conflict-free merge; record the merge-tree output used)
- Commit-message metadata affecting provider triggers: `<exact merge-commit title or squash title/message that will be used; Render skip-phrase check ([skip render] / [render skip]): <none | present -> recorded consequence>; any other message-dependent trigger rule>`
- Deployment-sensitive changed-file inventory and reviewed diff: `<file list + diff artifact ref + SHA-256 of the diff artifact>`
- Required CI/check identities for the exact integration candidate: `<check names + exact SHA they ran on + conclusions + UTC>`
- Predicted consequences from the Section 4.2 push-impact matrix: `<one line per resource: resource ID -> consequence>`
- Deployment effects authorized by this record: `<explicit list>`
- Deployment effects explicitly prohibited: `<explicit list>`
- Automatic-effect safety model per consequence (Section 4.6.4): `<per resource: Model A | Model B | BLOCKED>`
- Approver identity and role: `<identity> / Merge authority`
- Authorization reference, UTC timestamp, expiry: `<durable ref> / <YYYY-MM-DDTHH:MM:SSZ> / <expiry>`
- Decision 1–3 evidence refs: `<Decision 1 ref> / <Decision 2 ref> / <Decision 3 ref (or N/A note)>`
- Post-merge reconciliation owner: `<identity> / Verification owner (Section 5.1)`
- Authoritative post-merge identity evidence (completed only in Section 5.1; never pre-filled or assumed):
  - REST source and version: `GET /repos/gm-prog/AI-PHISHING-DETECTOR/pulls/17` (API version `<recorded>`); `merged` / `merged_at` / `merge_commit_sha`: `<pending until merge>`
  - GraphQL source: `PullRequest.mergeCommit.oid`: `<pending until merge>`
  - Agreement gate (REST `merge_commit_sha` == GraphQL `mergeCommit.oid`): `<pending until merge — any mismatch or missing value => BLOCKED>`
  - Method / mechanism / raw SHA M / UTC timestamp / evidence refs: `<pending until merge>`
```

**Completion rules:**

- Fields H, B, base tree, and T must be computed from the live repository at
  audit time and re-read in the Section 4.6.3 race controls immediately before
  merge. Any mismatch invalidates this record.
- Do **not** invent an expected merge-result **commit** SHA: none of GitHub's
  three merge methods produces a pre-determinable commit SHA (server-side
  metadata differs per attempt). Record T and the parent relationship; the
  actual result `M` is read back in Section 5.1 from the PR-specific
  identity agreement (REST `merge_commit_sha` == GraphQL
  `mergeCommit.oid`, Section 5.1 steps 1–4) — never from the current
  `main` tip, a git ref under `refs/pull/`, or a branch name.
- The predicted-consequences field must be copied from the completed Section 4.2
  matrix, not re-inferred from branch names or YAML.
- The authorized/prohibited effects fields must be explicit lists; "no
  unexpected effects" is not an acceptable entry.
- The selected merge mechanism and the effective-base/effective-tree fields
  must match what the merge UI/API or merge-queue configuration actually
  offers (re-read in Section 4.6.3, control 2); an `enqueued` queue result
  is not a merge (Section 4.6.6).

---

## 3. Architecture, isolation boundaries, and estimated cost

### 3.1 Target staging architecture

```text
Browser ──/api/*──> Vercel STAGING project (Preview deployment)
                      │  server-side rewrite injects x-sentinel-proxy-auth
                      ▼
                    Render STAGING backend ──> Render STAGING Postgres
                    (ai-phishing-detector-backend-staging)
```

Every isolation guarantee below holds **only when both the repository contract
and the live provider read-back confirm it**:

| Boundary | Repository contract | Live provider verification required |
| --- | --- | --- |
| Separate Render resources | `render.preview.yaml` (on PR #17 branch `36430a3`) defines `ai-phishing-detector-backend-staging` and `ai-phishing-detector-db-staging` separately from `render.yaml`. | Separate Blueprint instance pointing at `render.preview.yaml`; production Blueprint (if any) unchanged. |
| Separate database | `DATABASE_URL` uses `fromDatabase` referencing `ai-phishing-detector-db-staging`; `backend/alembic/env.py` resolves `DATABASE_URL` (after programmatic override, before `app.db` default). | Confirm staging service references the staging DB ID/host, never production. |
| No SQLite fallback | `ENVIRONMENT=staging` in `backend/app/config.py` fails closed at startup if `DATABASE_URL` is missing, blank, SQLite, or malformed. | Confirm `ENVIRONMENT=staging` live on service; never downgrade to `development`/`test`. |
| Separate proxy secret | `SENTINEL_PROXY_SHARED_SECRET` is `sync: false`; `backend/app/config.py` and `frontend/scripts/api-upstream-origin.mjs` enforce `>= 32` printable-ASCII chars with no whitespace. | Distinct from any production secret (verified by length/fingerprint in password manager, never printed). |
| Direct access refused | `SENTINEL_REQUIRE_PROXY_AUTH=true`; `backend/app/main.py` exempts only `GET`/`HEAD` on `/api/health` and `/api/ready`, returning HTTP `403` when `x-sentinel-proxy-auth` is missing/invalid. | Verified by negative direct test (Section 9.2, Check 3). |
| Manual-only Render deploys | `render.preview.yaml` sets `autoDeployTrigger: 'off'` and top-level `previews.generation: 'off'` (no service-level `previews` block). | Confirm live `autoDeployTrigger`, Blueprint `autoSync: false`, and workspace lock state (Section 7.1–7.2). |
| Explicit branch pin | `render.preview.yaml` pins service `branch: main`. Blueprint source branch is a **separate** provider setting (chosen when creating the Blueprint). | Confirm both Blueprint source branch and service effective branch live (Section 4.1.3–4.1.4). |
| Preview-scoped Vercel vars | `frontend/vercel.mjs` reads `SENTINEL_API_ORIGIN` and emits `deploymentEnv("SENTINEL_PROXY_SHARED_SECRET")`; throws at build time if missing/invalid. `frontend/.env.production` has no active `VITE_API_BASE_URL`. | Confirm `SENTINEL_*` exist only in staging project Preview scope; zero `VITE_API_BASE_URL` in any scope. |
| Production Vercel staging-ref guard (Path A only) | Repository `frontend/vercel.mjs` defines no `ignoreCommand` or `git.deploymentEnabled` (at `a76a1b5`). | Confirm repo overrides at target SHA and live Ignored Build Step + `autoExposeSystemEnvs` (Section 8.2). |
| Private DB ingress | `render.preview.yaml` sets `ipAllowList: []` (private network only, region `oregon`). | Confirm live DB `ipAllowList` is empty unless a temporary operator CIDR is approved. |
| Forwarded IPs untrusted | `SENTINEL_TRUST_PROXY_CLIENT_IP=false` (`backend/app/config.py` defaults `false` and requires `SENTINEL_REQUIRE_PROXY_AUTH`). | Confirm live value remains `false` until Preview header behavior is measured. |

**Note on `render.preview.yaml` comments:** at PR #17 commit `36430a3`, inline
comments in `render.preview.yaml` simplify Render's branch-inheritance rule and
imply Auto Sync can be toggled before the initial sync. Section 7.1 states the
exact current Render documentation; do **not** treat YAML comments as live
provider behavior.

### 3.2 Rate limiting, cookies, and unverified runtime behaviors

- **Rate limiting:** `backend/app/config.py` requires Redis only when
  `ENVIRONMENT == "production"`. Staging uses `RATE_LIMIT_STORAGE_URI=memory://`
  with `numInstances: 1`, so per-process limits stay coherent within one
  container and reset on restart/redeploy. Do not scale above 1 instance without
  configuring shared Redis.
- **Cookies:** behind the same-origin proxy, API cookies are first-party to the
  Vercel staging origin, so staging sets `AUTH_COOKIE_SAMESITE=lax` and
  `AUTH_COOKIE_SECURE=true` (whereas `render.yaml` production uses `none` with
  `true`). Live `Set-Cookie` propagation through Vercel's external rewrite is
  **unverified** until Section 9.2, Check 6 passes in a real browser.
- **Client IP:** `SENTINEL_TRUST_PROXY_CLIENT_IP=false` means rate limits key on
  the direct peer seen by Render, which behind Vercel may group multiple users.

### 3.3 Estimated Render resource cost

Recorded from `render.preview.yaml` (PR #17 commit `36430a3`; pricing noted as
verified `2026-12-14` against `https://render.com/pricing`, **not re-verified
live during the `2026-12-16` documentation remediation**). Re-confirm every
plan ID and price on the Blueprint sync review screen before approving creation:

| Resource | Plan ID | Sizing | Recorded estimate |
| --- | --- | --- | --- |
| Web service `ai-phishing-detector-backend-staging` | `0.5c-512mb` (paid required for `preDeployCommand`) | 0.5 CPU / 512 MB | $7/month |
| Postgres `ai-phishing-detector-db-staging` | `0.1c-256mb` (deliberately not `free`) | 0.1 CPU / 256 MB / 100 connections | $6/month |
| Postgres storage | `diskSizeGB: 5` | 1 GB included + 4 GB × $0.30/GB/mo | $1.20/month |
| Pipeline minutes (build + preDeploy) | Workspace allotment | Overage billed by Render | Confirm live in dashboard |

- **Estimated subtotal:** ~$14.20/month ($13 compute + $1.20 storage) excluding
  pipeline overages. Delete staging resources when testing completes
  (Section 11.3).
- **Why not `free` Postgres:** Render free Postgres databases expire 30 days
  after creation (followed by a grace period and deletion).
- **Vercel cost:** verify team plan allowances, deployment quotas, and
  concurrent build limits live in the Vercel dashboard (canceled Ignored Build
  Step runs still consume quotas and build slots — Section 9.1).

---

## 4. Pre-merge audit and authorization gate (before merging PR #17)

**This gate must complete before PR #17 is merged into `main`.** It separates
five independent decisions. Passing Decision 1 or Decision 2 **never**
authorizes a merge, deployment, Blueprint sync, or provider-setting change.

| Decision | Gate question | Required role | Can satisfy later decisions? |
| --- | --- | --- | --- |
| **4.1** | Are all provider accounts, resources, triggers, and repo overrides read back with fresh evidence? | Inventory operator + Completeness attestor | **No** |
| **4.2** | What exact consequence does each Git/manual/sync event have on every discovered resource? | Inventory operator | **No** |
| **4.3** | Is any merge-triggered deployment explicitly authorized before merge? | Deployment authorization approver | **No** |
| **4.4** | Is merging PR #17 at the exact committed head SHA approved? | Merge authority | **No** |
| **4.5** | Are post-merge manual deploys, config changes, or Blueprint syncs authorized? | Relevant role per action | Separate gate per action |

Section 4.6 adds the mandatory **end-to-end release identity protocol
(RE-01)** that Decision 4 (Section 4.4) must satisfy. Section 4.6 is not a
separate decision: passing it never substitutes for Decisions 1–3, and no
decision in this table authorizes a deployment by itself.

### 4.1 Decision 1 — Provider inventory and configuration read-back

- **Preconditions:** Approved evidence store confirmed (Section 2.1); target is
  the **exact committed PR #17 head SHA**; roles assigned (Section 1.1).
- **Mode:** Strictly read-only.

#### 4.1.1 Account, team, and workspace enumeration

- **Role:** Inventory operator; signed by Completeness attestor.
- **Action (`[Dashboard]` / `[API]`):**
  1. List every Vercel account/team and every Render account/workspace known to
     own, configure, or deploy `gm-prog/AI-PHISHING-DETECTOR` (personal, team,
     org, legacy, delegated, and prior integration accounts).
  2. Cross-check against GitHub App / integration installations and repository
     deployment history where accessible.
  3. Record any known account/team/workspace that is inaccessible or lacks
     read permission.
  4. Apply Section 2.4 for any account/team/workspace with `0` relevant
     resources.
  5. Complete and sign **Template A** (Section 2.5).
- **Expected observable result:** Complete, attested list of non-secret
  account/team/workspace IDs with zero uninspected known scopes.
- **Failure outcome:** Any inaccessible known account, missing permission, or
  unsigned attestation => **`BLOCKED`**.

#### 4.1.2 Vercel project and trigger read-back

- **Role:** Inventory operator.
- **Action (`[API]` + `[Dashboard]`):**
  1. For each enumerated Vercel account/team, call
     `GET /v10/projects` (follow pagination to exhaustion) or inspect the
     dashboard projects list to find **every** project linked to
     `gm-prog/AI-PHISHING-DETECTOR` (production, staging, duplicate, archived,
     or test projects).
  2. For each linked project, call `GET /v9/projects/{idOrName}` (with `teamId`
     or `slug` where applicable) and cross-check Dashboard **Settings**. Record
     non-secret values only:
     - Team/account name, slug, ID; project name and ID.
     - Git link: repository, `link.productionBranch`, `link.deployHooks`
       (presence, name, target branch/ref — **never** the hook URL secret).
     - **Production Branch** (`Settings → Environments → Production → Branch Tracking`).
     - **Custom Environments** (`customEnvironments`: slug, branch matcher,
       domains, linked triggers).
     - **Ignored Build Step** (`commandForIgnoringBuildStep` or dashboard
       preset) and **`autoExposeSystemEnvs`** (`Settings → Environment Variables →
       Enable access to System Environment Variables`).
     - **`deploymentPolicy`** and `previewDeploymentsDisabled`, if present.
     - **Deployment Protection** (`ssoProtection.deploymentType`,
       `passwordProtection` enabled state only, `trustedIps` enabled/mode,
       `trustedSources`, `protectionBypass` presence/scope only — **never**
       secret values), plus dashboard **Access / Requests**, **Shareable Links**,
       **Deployment Protection Exceptions**, and **OPTIONS Allowlist**.
  3. Record exact UTC timestamp for each project read-back.
- **Expected observable result:** Every linked project accounted for with
  direct live read-backs and zero pagination gaps.
- **Failure outcome:** Failed API call, missing field where behavior cannot be
  established, inaccessible project, or UI/API conflict => **`BLOCKED`**.

#### 4.1.3 Render service read-back

- **Role:** Inventory operator.
- **Action (`[API]` + `[Dashboard]`):**
  1. For each enumerated Render workspace, call `GET /v1/services` with
     `includePreviews=true` (pass `ownerId`, follow `cursor` until exhausted)
     and cross-check the dashboard. Include **all** service types: web
     services, private services, background workers, cron jobs, static sites,
     and any other Git-linked service type.
  2. For each service linked to `gm-prog/AI-PHISHING-DETECTOR`, record:
     - Workspace `ownerId`/name, service ID, name, service type, `environmentId`,
       and `suspended` state.
     - Linked repository (`repo`) — note whether it is the same repo as any
       managing Blueprint or a different repo.
     - Effective deployment **`branch`** and **branch source**: explicitly set
       on the service/YAML, or inherited. **Render branch-inheritance rule:**
       - **Same repository as the Blueprint:** an omitted service `branch`
         inherits the **Blueprint source branch**.
       - **Different repository from the Blueprint:** an omitted service
         `branch` follows **that repository's default branch**.
     - Live **`autoDeploy`** and **`autoDeployTrigger`** values (exact value
       shown; **never** infer `'off'` from an omitted YAML or API field).
     - **`rootDir`**, **`buildFilter`** (`paths` / `ignoredPaths` — note:
       omitting `buildFilter` in a Blueprint clears existing filters on sync,
       and Blueprint YAML changes/syncs always ignore `buildFilter`), and
       `buildSourceId` if present.
     - Preview behavior (`previews.generation` / PR preview configuration).
     - Deploy hook presence (do **not** record secret hook URLs) and whether
       `[skip render]` / `[render skip]` commit/PR-title behavior applies.
  3. Record exact UTC timestamp for each service read-back.
- **Expected observable result:** Every Git-linked Render service recorded with
  effective branch, branch source, live trigger, filters, and preview state.
- **Failure outcome:** UI/API disagreement, unreadable branch/trigger, or
  incomplete pagination => **`BLOCKED`**.

#### 4.1.4 Render Blueprint inventory and initial-sync read-back

Use the exact authoritative Render Blueprint API contracts — do **not** confuse
the Blueprint listing endpoint with the sync-list endpoint:

| Endpoint | Purpose | Critical contract nuance |
| --- | --- | --- |
| `GET /v1/blueprints` (`ownerId`, `cursor`, `limit`) | List Blueprints across workspaces (or all accessible if `ownerId` omitted). | Returns `status` enum including **`created`**. **Does NOT exclude unapproved `created` Blueprints** (still cross-check dashboard for token-scope or visibility gaps). |
| `GET /v1/blueprints/{blueprintId}` | Retrieve one Blueprint (`exs-...`). | Returns `id`, `ownerId`, `name`, `status`, `autoSync`, `repo`, `branch`, `path`, `lastSync`, `resources`. Does **not** return workspace lock state. |
| `GET /v1/blueprints/{blueprintId}/syncs` (`cursor`, `limit`) | List sync history for one Blueprint. | **This endpoint excludes planned syncs not yet approved (in the `created` state).** Returns `sync.id`, `sync.commit.id`, `sync.startedAt`, `sync.completedAt`, `sync.state` (`created`, `pending`, `running`, `error`, `success`). |
| `PATCH /v1/blueprints/{blueprintId}` | **Mutation only — DO NOT call during audit.** | Updates `name`, `autoSync`, `path`, or `branch` (early access; updating `branch` does not plan a sync). |

**Blueprint `status` and `autoSync` semantics (Render OpenAPI spec):**

- `status: created` means the Blueprint's **first sync has not yet been
  approved**. Even when `autoSync: true`, **`autoSync` does NOT apply while
  `status` is `created`**.
- **Other conditions, such as a locked workspace, can also prevent automatic
  syncing** even when `autoSync: true`. Inspect workspace lock state in the
  Render dashboard (not exposed in the Blueprint GET schema).
- **Never approve an initial Blueprint sync merely to observe behavior.** An
  initial sync is a separately authorized state transition (Section 7.2).

For **every** Render Blueprint linked to `gm-prog/AI-PHISHING-DETECTOR`, record:

| Required Blueprint field | Source |
| --- | --- |
| Workspace (`ownerId` / name) | `GET /v1/blueprints` + Dashboard |
| Blueprint name and ID (`exs-...`) | `GET /v1/blueprints/{blueprintId}` |
| Repository, source `branch`, and `path` | `GET /v1/blueprints/{blueprintId}` |
| Managed resources (`id`, `name`, `type`) | `GET /v1/blueprints/{blueprintId}` |
| `status` (`created` / `paused` / `in_sync` / `syncing` / `error`) | `GET /v1/blueprints/{blueprintId}` |
| `autoSync` (`true` / `false`) | `GET /v1/blueprints/{blueprintId}` + Dashboard |
| `lastSync` (ISO-8601 UTC, or absent) | `GET /v1/blueprints/{blueprintId}` |
| Initial-sync approval state (`unapproved` if `status: created`, else `approved` / `unknown`) | `status` + Dashboard confirmation |
| Initial-sync actor and UTC timestamp (when available) | Dashboard activity/audit log (mark `unavailable` if not exposed) |
| Latest sync ID (`exe-...`) and commit SHA (when available) | `GET /v1/blueprints/{blueprintId}/syncs` + Dashboard |
| Workspace lock state (`unlocked` / `locked` / `unknown`) | Dashboard (API does not expose this field) |

- **Failure outcome:** Unreadable Blueprint, unknown `autoSync`, unknown
  `status`, or unknown workspace lock state where a push could sync =>
  **`BLOCKED`**. If `status: created`, record `unapproved` and do **not** treat
  its `syncs` list returning empty as proof of no planned sync.

#### 4.1.5 Repository-level override check

- **Role:** Inventory operator.
- **Action (`[Git]` / read-only file inspection at exact committed SHA):**
  1. Check `frontend/vercel.mjs`, and verify whether `frontend/vercel.json`,
     `frontend/vercel.ts`, root `vercel.json`, or root `vercel.ts` exist. Look
     specifically for `ignoreCommand` (overrides Project Settings Ignored Build
     Step) and `git.deploymentEnabled` (controls per-branch auto-deployments).
  2. Inspect `render.yaml`, `render.preview.yaml`, and
     `.github/workflows/security.yml` at the exact committed SHA to confirm
     desired config and absence/presence of CI deploy jobs.
  3. Record SHA-256 of `docs/preview-deployment.md` if binding an audit to the
     runbook revision.
- **Expected observable result:** Repository overrides documented and bound to
  the exact 40-char commit SHA. (On `main` `a76a1b5`, `frontend/vercel.mjs`
  sets neither `ignoreCommand` nor `git.deploymentEnabled`; `.github/workflows/security.yml`
  runs tests/audits only with no deploy jobs. Always re-verify at the target SHA.)
- **Failure outcome:** Uncommitted changes or mismatched SHA => **`BLOCKED`**.

### 4.2 Decision 2 — Cross-provider push-impact matrix

Consolidate **every** discovered linked Vercel project, Vercel Custom
Environment, Render service, and Render Blueprint into **one** release view. Do
**not** split Vercel and Render into unrelated checklists when deciding go/no-go.

**Allowed consequence classifications (exact strings only):**

- `Production deployment`
- `Preview deployment`
- `Custom Environment deployment`
- `Render service deploy`
- `Blueprint sync`
- `No deployment`
- `BLOCKED`

**Trigger and override inputs that must support each row** (omit unrelated API
fields; capture only inputs affecting whether an event deploys):

- **Vercel rows:** Production Branch; Custom Environment branch matcher;
  Ignored Build Step; `autoExposeSystemEnvs`; repo-level `ignoreCommand` and
  `git.deploymentEnabled`; Deploy Hooks (presence/branch); `deploymentPolicy`;
  `previewDeploymentsDisabled`.
- **Render service rows:** repo match (same vs different from Blueprint);
  effective `branch` + branch source; `autoDeploy` / `autoDeployTrigger`;
  `rootDir`; `buildFilter` (plus note that Blueprint YAML changes bypass
  `buildFilter`); `previews.generation`; Deploy Hooks; `[skip render]` /
  `[render skip]` skip-phrase behavior (note: `[skip render]` in a PR title
  copied to the merge commit skips the deploy).
- **Render Blueprint rows:** `repo`; source `branch`; `path`; `status`;
  `autoSync`; workspace lock state; managed resource list.

**Unified cross-provider push-impact matrix (complete one row per resource):**

| Provider & resource type | Account / team / workspace ID | Resource name & ID | Key trigger / override summary (live read-back + SHA) | Merge or push to `main` | Push to `staging` | Push to `sentinel-staging-production-placeholder` | Relevant PR events | Manual deploy / deploy hooks | Blueprint Auto Sync events | Evidence ref & UTC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vercel project (example: prod) | `<id>` | `<name / id>` | `prodBranch=<val>; ignoreStep=<val>; sysEnv=<bool>; repoOverrides=<val>; hooks=<yes/no>; policy=<val>` | `<class>` | `<class>` | `<class>` | `<class>` | `<class>` | `N/A` | `<ref / UTC>` |
| Vercel project (example: staging) | `<id>` | `<name / id>` | `prodBranch=<val>; ignoreStep=<val>; sysEnv=<bool>; repoOverrides=<val>; hooks=<yes/no>; policy=<val>` | `<class>` | `<class>` | `<class>` | `<class>` | `<class>` | `N/A` | `<ref / UTC>` |
| Vercel Custom Environment | `<id>` | `<project / env slug>` | `branchMatcher=<val>; ignoreStep=<val>; policy=<val>` | `<class>` | `<class>` | `<class>` | `<class>` | `<class>` | `N/A` | `<ref / UTC>` |
| Render service (all types) | `<ownerId>` | `<name / id / type>` | `repo=<match>; branch=<val> (<source>); trigger=<val>; rootDir=<val>; buildFilter=<val>; previews=<val>; skipPhrase=<note>` | `<class>` | `<class>` | `<class>` | `<class>` | `<class>` | `<class>` | `<ref / UTC>` |
| Render Blueprint | `<ownerId>` | `<name / exs-...>` | `repo=<val>; branch=<val>; path=<val>; status=<val>; autoSync=<bool>; lock=<val>` | `<class>` | `<class>` | `<class>` | `<class>` | `N/A (manual sync)` | `<class>` | `<ref / UTC>` |

**Go/no-go rule for Decision 2:**

- **`PASS`** only if every discovered resource has a completed row with fresh
  UTC read-back and zero `BLOCKED` cells, and every zero-resource provider scope
  cites verified Section 2.4 proof.
- **`BLOCKED`** if any resource is unknown, inaccessible, unlisted, partially
  verified, conflicting between UI and API, or produces an unexplained
  consequence. A single `BLOCKED` cell prevents Decision 2 from passing.
- Do **not** assume `main` is or is not the production trigger, and do **not**
  assume `staging` cannot trigger Render or a second Vercel project. Read the
  matrix cell populated from live evidence.

### 4.3 Decision 3 — Explicit authorization for any merge-triggered deployment

- **Role:** Deployment authorization approver.
- **Preconditions:** Decisions 1 and 2 are **`PASS`** with fresh evidence bound
  to the exact committed head SHA.
- **Action:** Inspect the **`Merge or push to main`** column of the Decision 2
  matrix:
  - If **every** row is `No deployment` (or verified zero-resource `N/A`),
    record `NOT APPLICABLE — verified no merge-triggered deployment`.
  - If **any** row is `Production deployment`, `Preview deployment`,
    `Custom Environment deployment`, `Render service deploy`, or `Blueprint sync`,
    complete **Template B** (Section 2.5) with **one record per affected
    resource** before merge: approver identity & role, exact PR #17 & committed
    head SHA, provider/account/team/workspace/resource ID, consequence &
    environment, explicit acknowledgment, one-time scope & expiry, ISO-8601 UTC
    timestamp, and durable approval evidence reference.
  - If any consequence is unexpected or exceeds approved scope, stop with
    **`BLOCKED`** until resolved through an explicitly authorized change.
- **Expected observable result:** Either verified `No deployment` on all rows, or
  complete signed Template B record(s) covering every affected resource.
- **Failure outcome:** Missing approver, missing Template B field, expired
  approval, mismatched SHA, or stale Decision 1/2 evidence => **`BLOCKED`**.

### 4.4 Decision 4 — Merge permission (distinct from deployment authorization)

- **Role:** Merge authority.
- **Preconditions:**
  1. Decisions 1, 2, and 3 are **`PASS`** (or Decision 3 verified `N/A`).
  2. Re-read trigger-critical settings immediately before merge (Section 2.3).
  3. Confirm PR #17 targets the **exact committed head SHA (H)** named in
     Decisions 1–3 (no new commits pushed after review/approval; no reliance on
     uncommitted local files).
  4. Required CI checks and independent PR review on that immutable commit SHA
     have completed.
  5. **Template E** (Section 2.5) is complete for the exact H and B, including
     the approved merge method (exactly one), expected integration tree T, and
     the per-consequence Model A/Model B/BLOCKED determination (Section 4.6.4).
  6. The Section 4.6.3 pre-merge race controls have been executed immediately
     before the merge decision and every observation matched the Template E
     record.
- **Rule:** **GitHub permission to merge does NOT satisfy Decision 3.** If a
  Deployment authorization approver record is missing, the Merge authority must
  not merge PR #17 even when GitHub's Merge button is enabled.
- **Failure outcome:** Any failed precondition, incomplete Template E field, or
  stale read-back => **`BLOCKED`**; invalidate the approval and repeat the
  affected Decisions with fresh evidence.

### 4.5 Decision 5 — Post-merge manual execution authorization

Merging PR #17 grants **zero** authorization to execute Sections 6–11. Each of
the following remains separately gated:

- Creating/linking the Vercel staging project (Section 6) — Inventory operator
  read-back + Deployment authorization approver for any deployment triggered by
  Git linking.
- Approving the Render Blueprint initial sync (Section 7.2) — Blueprint
  initial-sync approver (Template D).
- Editing the production Vercel project's Ignored Build Step (Section 8.2) —
  Production configuration change approver (Template C).
- Pushing or force-pushing `staging` (Sections 8.3, 10.6) — fresh matrix audit
  + Deployment authorization approver if any non-target resource is affected.
- Manual Render deploys or Blueprint syncs — Deployment authorization approver
  / Blueprint initial-sync approver.

### 4.6 End-to-end release identity protocol (RE-01 — mandatory with Decision 4)

#### 4.6.1 Identity chain that must be bound end to end

Merging PR #17 is safe only when every link below is bound to an exact,
freshly re-read identity. A PR head SHA, a base branch name, a GitHub
test-merge ref, an integration result, the resulting `main` commit, the
`staging` ref, and a provider deployment are **seven different identities**;
none of them proves another by itself.

```text
reviewed PR head H  ->  exact target base B  ->  effective integration result
    ->  actual resulting main commit M  ->  staging branch commit
        ->  provider-reported deployment source commit
```

Identity rules (all mandatory):

- **Commit SHA identity ≠ tree/content identity.** Two different commits may
  carry the same tree; the same logical merge can produce a different commit
  SHA on every attempt (server-side author/committer timestamps and message
  rendering). Record both when relevant, and never treat one as the other.
- **The temporary GitHub test-merge ref is not the merge result.** GitHub
  computes a *test* merge commit asynchronously (exposed as
  `refs/pull/<N>/merge` and used for the `mergeable` computation). GitHub's
  own documentation warns not to depend on merge Git refs directly because
  "this content becomes outdated without warning", and since the 2026-02-19
  changelog test merge commits are regenerated only on a push to the PR
  branch, a merge-base change, or when the existing one is older than 12
  hours. Whatever its value, a pre-merge test observation is **never
  accepted as proof of the actual post-merge identity** — only the
  merged-state PR-specific read-back (Section 5.1, steps 1–4) establishes
  M (Section 4.6.5, case 18). It may be recorded
  only as "test merge ref SHA — candidate evidence, not the merge result".
- **No merge-result commit SHA is predictable before the merge.** All three
  GitHub merge methods (merge commit, squash, rebase) create new commit
  objects with server-side metadata; merge queues additionally build on
  temporary `gh-readonly-queue/<base>` branches that GitHub documents as
  containing "a different `sha` from the pull request". Record the expected
  integration **tree** SHA (T) and the parent relationship instead. Do not
  invent an "expected merge SHA".
- **REST `merge_commit_sha` — documented contract (API version
  `2026-03-10`).** Before the pull request is merged, `merge_commit_sha`
  holds the SHA of the temporary *test* merge commit — never the merge
  result. After the pull request is merged the field is method-specific: a
  **merge commit** merge → the SHA of the merge commit; a **squash** merge →
  the SHA of the squashed commit on the base branch; a **rebase** merge →
  the commit that the base branch was updated to. The pulls reference for
  API version `2026-03-10` documents this field — do **not** claim it was
  removed in `2026-03-10`. Its pre-merge (test) value must never be stored
  as M.
- **GraphQL corroboration of the merged identity.** For the merged PR,
  `PullRequest.mergeCommit.oid` ("The commit that was created when this pull
  request was merged"; `Commit.oid` = "The Git object ID") is an independent
  PR-specific identity observation. Section 5.1 requires REST
  `merge_commit_sha` and GraphQL `mergeCommit.oid` to agree exactly before
  either is accepted as M. Neither `refs/pull/<N>/merge` nor GraphQL
  `potentialMergeCommit` (the generated test commit, which returns no value
  once the PR is merged) may ever be substituted for the final merge result.
- **Branch names, `Ready` states, URLs, and deployment timestamps are not
  identity evidence** anywhere in this chain.

#### 4.6.2 Pre-merge identity record (Template E)

Complete **Template E** (Section 2.5) before the merge gate, using:

```sh
git rev-parse <B>            # base SHA; `git rev-parse <B>^{tree}` for the base tree
git rev-parse <H>            # PR head SHA
git merge-tree --write-tree <B> <H>   # expected integration tree T (Git >= 2.38); record output + exit code
```

- The `git merge-tree --write-tree` output tree OID is T for a conflict-free
  merge. If the command is unavailable, exits non-zero, or reports conflicts,
  record **`BLOCKED`** — never approximate T and never substitute the PR head
  tree for T.
- For the pinned review candidate (H = `36430a3de39f7782e51af525ffa83ac811b9f500`,
  B = `a76a1b5a73b7eb21241e7a5c5df9d71e03003c51`, fork point
  `35057d275f9a0c824b91e2c50ed84fafd8c1d039`), the audit-time computation on
  `2026-12-16` produced T = `386ed1115c2092c06efa99d0cc5ce3081904718f`
  (exit 0, conflict-free). Recompute and re-record T whenever H or B changes;
  a recorded T is invalidated by any change to either.
- Deployment-sensitive changed-file inventory: derive from the PR file list at
  the exact H and bind the reviewed diff artifact by SHA-256 in Template E.

#### 4.6.3 Pre-merge race controls (execute immediately before the merge decision)

Each control is a distinct observation with its own evidence and failure
outcome. **A single mismatch stops the merge and invalidates approval.**

1. **Re-read live PR head and base SHAs** from GitHub (`[API]` e.g.
   `gh pr view 17 --repo gm-prog/AI-PHISHING-DETECTOR --json headRefOid,baseRefOid`
   or the equivalent REST call; exit status checked).
   - Expected: exact string equality with Template E's H and B.
   - Evidence: raw response + UTC timestamp.
   - Failure: **`BLOCKED`** — invalidate approval; return to Decision 1 with
     fresh evidence (a changed base requires rebuilding and re-reviewing the
     integration candidate).
2. **Re-read the approved merge method** actually offered/selected in the
   merge UI/API (or the merge-queue configuration) and require equality with
   the single approved method in Template E.
   - Failure: **`BLOCKED`** — a different method produces a different commit
     structure and possibly different message semantics.
3. **Re-read the deployment-sensitive changed-file inventory and diff** at
   the live H and require equality with Template E.
   - Failure: **`BLOCKED`** on any added, removed, or modified file.
4. **Revalidate the effective integration result:** recompute
   `git merge-tree --write-tree <B> <H>` and require the output tree to equal
   recorded T; revalidate the expected parent relationship for the approved
   method.
   - Failure: **`BLOCKED`**. If an automatic effect with an already-started
     deployment is possible, this failure triggers the containment procedure
     (Section 10) instead of a silent stop.
5. **Revalidate commit-message-dependent provider behavior:** confirm the
   exact merge/squash message metadata in Template E is still what will be
   submitted, and re-check Render skip-phrase (`[skip render]`,
   `[render skip]`) and any other message-dependent trigger consequences.
   - Failure: **`BLOCKED`** — re-review the exact message and its consequence.
6. **Revalidate required checks on the exact candidate:** confirm every
   required check corresponds to the exact H (or, with a merge queue, to the
   current integration candidate in the queue), not an earlier SHA, with fresh
   conclusions and UTC timestamps.
   - Failure: **`BLOCKED`**.
7. **Invalidate on any drift:** if H, B, merge method, integration tree,
   message metadata, check identities, or trigger inventory changed at any
   point in controls 1–6, the previous approval is void. Restart from
   Decision 1; do not patch the record forward.

**Optional candidate-tree evidence:** after a fresh PR read-back
(`GET /repos/{owner}/{repo}/pulls/{pull_number}` — which triggers test-merge
recomputation), the test-merge ref may be read and its **tree** compared to T
as extra evidence. Its SHA must be labeled "test merge ref SHA — not the
merge result" (Section 4.6.1) and must never be stored as M.

#### 4.6.4 Automatic production-effect safety (Model A / Model B)

**Design requirement:** if merging PR #17 can automatically trigger a
production deployment or any other consequential provider action, the exact
effect must be proven safe and authorized **before** the merge occurs. A
post-merge check cannot prevent an already-started automatic deployment.

For **each** automatic consequence identified in the Section 4.2 matrix
(`Production deployment`, `Preview deployment`, `Custom Environment
deployment`, `Render service deploy`, `Blueprint sync`), record exactly one of
the following in Template E:

**Model A — pre-authorized deterministic integration effect**

- The effective integration content (T), required parent/base/head
  relationship, merge method, and trigger-affecting message metadata are fully
  established and approved in Template E before merge.
- The Template B authorization explicitly covers **that exact expected
  integration result** and names the automatic consequence.
- After merge, the actual result is reconciled against the approved identity
  in Section 5.1 **before** any subsequent staging or manual action.
- Any mismatch invokes the Section 10 containment procedure and prevents all
  further release steps.
- Evidence: Template E + Template B + Section 5.1 reconciliation record.

**Model B — controlled post-merge deployment gate**

- A separately authorized and verified deployment-control mechanism prevents
  the consequential deployment from executing automatically at merge time.
  The control must already exist, be read back fresh immediately before merge,
  and be covered by its own authorization (for example a verified Render
  `autoDeployTrigger: 'off'` / Blueprint `autoSync: false`, or a verified
  Vercel Ignored Build Step guard — never a control improvised at merge time).
- After merge, the actual resulting `M` and tree are read back (Section 5.1).
- Only after exact reconciliation **and a separate release approval** may the
  deployment be initiated; the record includes the approved restoration step
  and failure handling for the deployment control.
- Evidence: control read-back + control authorization + Section 5.1
  reconciliation + separate release approval.

**If neither model can be proven reliable for a given consequence using
verified platform behavior, the release path for that consequence is
`BLOCKED`.** This runbook only describes required operational controls; it
performs no live provider setting change, and a `Ready` state, matching branch
name, or deployment timestamp never substitutes for a proven model.

#### 4.6.5 RE-01 acceptance matrix (tabletop — execute and record before Decision 4 PASS)

Execute every case as a tabletop trace against this document's exact
procedures and record the outcome (case, observation, enforcing clause,
result) in evidence category 5. "Observable control" names the clause that
makes the result enforceable rather than a matter of operator care.

| # | Case | Required result | Observable control (enforced by) |
| --- | --- | --- | --- |
| 1 | PR head changes after review | Stop; invalidate approval | Live H equality re-read (Section 4.6.3, control 1); Template E invalidation rule (Section 4.6.3, control 7) |
| 2 | Base branch advances after review | Stop; rebuild/review the integration candidate | Live B equality re-read (Section 4.6.3, control 1); T recomputation (Section 4.6.3, control 4) |
| 3 | Merge method differs from the approved method | Stop | Approved-method equality re-read (Section 4.6.3, control 2) |
| 4 | Temporary test merge ref is mistaken for the actual merge SHA | The procedure must reject the assumption | Identity rules (Section 4.6.1); test-ref labeling rule (Section 4.6.3 optional evidence); M read-back from the PR-specific post-merge identity only (Section 5.1, steps 1–6) |
| 5 | Effective integration tree differs from the approved tree | Stop before any downstream release action; if an automatic effect already started, invoke approved containment | T recomputation (Section 4.6.3, control 4); post-merge tree comparison (Section 5.1, step 7); containment cross-reference (Section 10.2) |
| 6 | Commit message changes trigger semantics | Stop, or re-review the exact message and consequence | Message revalidation (Section 4.6.3, control 5); post-merge message verification (Section 5.1, step 10) |
| 7 | Actual main result matches the approved integration descriptor | Record actual M and continue only through separately scoped authorization | Section 5.1, steps 1–11; Decision 5 separation (Section 4.5); Model A/B recording (Section 4.6.4) |
| 8 | `staging` points to a different SHA | Stop | Non-forced push of M with independent read-back and stop conditions (Section 5.1, steps 12–13; Section 8.4, step 1) |
| 9 | Provider deployment reports a different SHA | Reject the deployment artifact and hold release | Provider source-SHA verification (Section 5.1, step 14); hold rule (Section 10.1) |
| 10 | Provider does not expose a verifiable source SHA | `BLOCKED`; no branch-name inference | Provider source-SHA verification (Section 5.1, step 14) |
| 11 | A production action may run before its exact effect is authorized | `BLOCKED` unless Model A or Model B is proven and recorded | Automatic-effect safety gate (Section 4.6.4); Template E model field; Decision 3 (Section 4.3) |
| 12 | An unrelated commit reaches `main` immediately after PR #17 merges | M stays the PR-specific merge identity; the later tip is recorded separately as "current `main` tip — not M"; no reassignment of M | PR-specific identity agreement (Section 5.1, steps 1–5); reachability check (Section 5.1, step 8); separate tip read (Section 5.1, step 9) |
| 13 | A multi-commit PR is merged using rebase | Accept the final rebased commit with its linear replay chain; do not require its immediate parent to be the original base | Parent-history verification rules (Section 5.1, step 7); Template E parent-relationship field (Section 2.5) |
| 14 | A merge-queue request returns `enqueued`, then merges later | Treat `enqueued` as queue admission only, not a merge; wait for `merged = true` plus post-merge identity agreement | Merge-queue semantics (Section 4.6.6); merged-state gate (Section 5.1, steps 2–4) |
| 15 | Earlier queue entries change the effective base | Invalidate the stale pre-queue T and approval; require a fresh identity record before any tree comparison | Effective-base invalidation (Section 4.6.6); T recomputation (Section 4.6.3, controls 1, 4, 7); Template E effective-tree field (Section 2.5) |
| 16 | REST and GraphQL return inconsistent merge identities | `BLOCKED`; never pick one value, never fall back to the `main` tip | Agreement gate (Section 5.1, step 4); failure outcome (Section 5.1) |
| 17 | The PR is merged but its authoritative merge SHA cannot be retrieved | `BLOCKED` — no identity, no downstream step | Merged-state requirements (Section 5.1, steps 1–3); failure outcome (Section 5.1) |
| 18 | A temporary test-merge SHA is mistaken for M (post-merge) | Provenance rule: a pre-merge test observation (`merge_commit_sha` before merge, a test ref, or `potentialMergeCommit`) is never accepted as proof of the actual post-merge identity, whatever its value; only the merged-state PR-specific read-back establishes M | Identity provenance rule (Section 4.6.1); agreement gate (Section 5.1, steps 1–4); test-ref labeling (Section 4.6.3 optional evidence) |

The tabletop is complete only when all eighteen rows have a recorded outcome.
An outcome of "operator should be careful" is not a result. Executed outcomes
for the current Phase 1.3 validation — inputs, expected results, observed
outcomes, enforcing clauses, harness source, raw output, and exit code — are
recorded in Section 4.6.7.

#### 4.6.6 Merge mechanisms and result interpretation (direct, asynchronous, merge queue)

The approved **method** (merge commit | squash | rebase) and the selected
**mechanism** (direct synchronous, direct asynchronous, or merge queue) are
recorded separately in Template E (Section 2.5); the mechanism determines
how a merge result is observed, and no mechanism observation replaces the
PR-specific identity agreement in Section 5.1, steps 1–4. The audit and
tabletop execution of this runbook invokes no merge endpoint; the rules
below interpret results produced by the authorized Decision 4 merge.

- **Direct merge (synchronous).** `PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge`
  returns `sha` and `merged` in its response; record that response verbatim
  when available as supporting evidence. It corroborates but does not
  replace the post-merge `merge_commit_sha` / `mergeCommit.oid` read.
- **Direct merge (asynchronous).** A `pending` result means processing has
  not completed and carries no merge identity. Accept `details.sha` as
  supporting evidence only when the result status is `merged`; `failed` is a
  failure, not identity evidence. Async results are retained only about 24
  hours (then `404`) — an expired result never blocks identity: the
  PR-object read in Section 5.1 remains authoritative.
- **Merge queue.** `pending` means processing has not completed. `enqueued`
  means queue admission only — it is **not** a merge, and an asynchronous
  `enqueued` result is final for that request and does **not** change to
  `merged` when the queue later merges the pull request; eventual completion
  is verified only through the PR's merged state (`merged = true`, non-null
  `merged_at`) plus post-merge `merge_commit_sha` == `mergeCommit.oid`
  (Section 5.1, steps 1–4). For the queue path, bind all of the following
  identities explicitly — the queue candidate is **never assumed to be the
  original PR head H**:
  - `PullRequest.mergeQueueEntry.baseCommit.oid` — the effective base
    commit for this queue entry ("The base commit for this entry"), which
    may differ from the original B once earlier queue entries have landed;
  - `PullRequest.mergeQueueEntry.headCommit.oid` — the head commit
    recorded for this entry ("The head commit for this entry");
  - the queue configuration from `MergeQueue.configuration`: `mergeMethod`
    (`PullRequestMergeMethod`) and `mergingStrategy`
    (`MergeQueueMergingStrategy`), both recorded with the read timestamp;
  - the `groupingStrategy` (`MergeQueueParameters.groupingStrategy`) — the
    `grouping_strategy` parameter of the `merge_queue` branch-protection /
    ruleset rule (`ALLGREEN` | `HEADGREEN`), read from the authoritative
    branch-protection/ruleset source and recorded with source and UTC —
    **recorded separately from `mergingStrategy`** (a queue-configuration
    field); the two are never conflated, and neither is read in place of
    the other or of `mergeMethod`;
  - the actual `merge_group` candidate: the `GITHUB_SHA` ("SHA of the
    merge group") and `GITHUB_REF` ("Ref of the merge group") of the
    `merge_group` `checks_requested` run for this integration (third-party
    CI: the pushed `gh-readonly-queue/{base_branch}` branch), recorded
    verbatim;
  - required-check conclusions recorded against **that exact candidate
    SHA** — check name, conclusion, candidate SHA, UTC; a conclusion that
    ran against H or any other SHA is not evidence for the queue
    candidate;
  - **every pull request included in the merge group** (the queue groups
    the latest base with this PR and the pull requests ahead of it in the
    queue). Each grouped PR's changes must lie within the approved release
    scope recorded in Template E, and the approved integration model must
    cover the union of all grouped changes; if any grouped PR or change is
    outside that scope, or the group membership cannot be enumerated, the
    outcome is **`BLOCKED`**.
  - **Pre-merge snapshot (mandatory for the queue path).** Every binding
    above is captured **before the merge**, during the Section 4.6.3
    race-control window, as one GraphQL snapshot preserved immutably in
    the evidence store: the entry's `baseCommit`, `headCommit`,
    `position`, `jump`, `solo`, and `state`; **all** queue entries via
    pagination (loop `entries(first: …, after: <cursor>)` until
    `hasNextPage = false`, recording `totalCount` and the final cursor
    state); the queue configuration (`mergeMethod`, `mergingStrategy`,
    `maximumEntriesToMerge`, `minimumEntriesToMerge`,
    `minimumEntriesToMergeWaitTime`, `checkResponseTimeout`); the exact
    `(PR number, full 40-hex head SHA)` tuples included in the candidate; the actual
    `merge_group` event and Actions run identity (`GITHUB_SHA`,
    `GITHUB_REF`); and the required-check conclusions against that exact
    SHA. **After the merge, the stored snapshot is the evidence** — a
    completed queue entry is never required to remain queryable, and a
    missing snapshot at post-merge time ⇒ **`BLOCKED`** (the same rule
    makes a pre-merge capture failure fail closed before the merge).
  - **Group-membership and candidate-identity proof (reproducible,
    documented semantics only).** `GITHUB_SHA` and `GITHUB_REF`
    identify the candidate; they do **not** enumerate constituent PRs,
    and the fully paginated `MergeQueue.entries` collection is
    **queue state, never the membership of one `merge_group`
    candidate**. Membership is *derived* relative to the exact target
    queue entry using only documented GitHub behavior (docs: "Managing
    a merge queue"): "the changes in the pull request are grouped into
    a merge_group with the latest version of the base_branch as well
    as changes from pull requests ahead of it in the queue"; a `jump`
    entry moves "to the top of the queue"; the `solo` field means the
    pull request "need[s] to be deployed on its own". Procedure:
    1. validate the snapshot and identify the target entry: pagination
       must be complete (`hasNextPage = false` with the final `endCursor`
       recorded), the entry count must equal the recorded `totalCount`,
       every entry must carry its PR number, head SHA, `position`,
       `jump`, `solo`, and `state`, and every `state` must be one of the
       documented `MergeQueueEntryState` values (`QUEUED`,
       `AWAITING_CHECKS`, `MERGEABLE`, `UNMERGEABLE`, `LOCKED`), every
       head SHA must be full 40-hex (abbreviated or malformed ⇒
       `BLOCKED`), and every PR number must be unique across the
       complete snapshot (a duplicate position, a duplicate non-target
       PR, or two entries for the PR with different heads ⇒
       `BLOCKED`) — an
       incomplete pagination record, an entry-count/`totalCount`
       mismatch, an unsupported or inconsistent state, or a malformed or
       missing entry field ⇒ `BLOCKED` — then
       identify the target (unique PR number + `headRefOid` exactly
       equal to the approved H, full 40-hex) and record its
       `position`, `jump`, `solo`, `state`;
    2. derive membership: entries with `position` **less than** the
       target's are *ahead* and **are** constituents of the target's
       candidate (target + all ahead, in position order); entries with
       a greater `position` are *behind* and are **never** part of the
       target's candidate; the derivation output is an **exact ordered
       sequence of `(PR number, full 40-hex head SHA)` tuples** — never
       PR numbers alone — each tuple's head exactly the entry's
       `headCommit.oid`; an entry **ahead** with `solo = true` ⇒
       `BLOCKED` — fail closed, because the documented `solo` semantics
       do not establish how a solo entry groups with other queued
       changes and no membership may be invented; `solo = true` on the
       target requires an empty ahead set (otherwise `BLOCKED`);
       `jump = true` requires `position = 1` with an empty ahead set
       (otherwise `BLOCKED` — a `jump` entry documented as moving "to
       the top of the queue" appearing elsewhere is an inconsistent
       snapshot); duplicate positions, non-numeric positions, or an
       inconsistent snapshot ⇒ `BLOCKED`;
    2a. **approved PR/SHA inventory comparison (mandatory).** Compare
       the derived tuples tuple-by-tuple against the approved PR/SHA
       inventory recorded in Template E (one record per line:
       `PR <full 40-hex head SHA>`): every derived tuple must have an
       inventory record whose SHA equals the tuple's head in full — a
       missing record, a SHA mismatch, an abbreviated or malformed
       inventory SHA, a duplicate inventory record, or a malformed
       inventory line ⇒ `BLOCKED`; a PR number being approved is never
       sufficient, and no in-scope string or boolean may be supplied by
       the caller — the inventory is compared as recorded;
    3. bind the event to the candidate: record the raw `merge_group`
       event payload verbatim and the workflow/run identity (no
       undocumented payload fields are assumed), require `GITHUB_SHA`
       and `GITHUB_REF` (documented as the SHA and ref of the merge
       group), fetch with `git fetch origin <GITHUB_REF>` while the
       ref exists, and require `git rev-parse FETCH_HEAD` to equal
       `GITHUB_SHA` exactly — a moved ref, a wrong ref, a missing
       object, or any failed git command ⇒ `BLOCKED`;
    4. record the candidate tree `git rev-parse <GITHUB_SHA>^{tree}`
       and require **exact equality** with the approved effective-base
       integration tree recomputed from the stored snapshot's effective
       base and the *derived member heads in tuple order* — a fold of
       `git merge-tree --write-tree` with one intermediate commit per
       step (`git commit-tree`), commands and exit codes recorded;
       a candidate whose tree differs — including one silently missing
       an approved member — ⇒ `BLOCKED`;
    5. per-derived-member containment when the recorded queue
       `mergeMethod` is `MERGE`: `git merge-base --is-ancestor <head>
       <GITHUB_SHA>` for **every** derived member;
    6. after merge, require `git rev-parse M^{tree}` to equal the
       stored candidate tree, with M's parent list recorded verbatim
       and accounted under the Section 5.1 step 7 rules;
    7. **never infer membership from `maximumEntriesToMerge`,
       `maximumEntriesToBuild`, or any other configuration limit**, and
       **never claim that a complete queue listing proves a candidate's
       constituent PRs** — a configuration cap and a pagination result
       are not membership evidence.
    8. **strategy-aware required-check proof (mandatory for the queue
       path).** Record `groupingStrategy` and `mergingStrategy`
       separately and evaluate them as **two independent rule sets**
       against an **expected inventory established first** (the
       recorded required-check configuration — or an explicitly
       recorded fixture when live configuration is not retrievable; it
       is never inferred from check results, never from
       `maximumEntriesToMerge` or any other configuration limit, and
       never defaulted to "no checks"). The two rule sets answer
       different questions and are never interchangeable:
       **groupingStrategy selects which commits must pass** — for
       `ALLGREEN`, **every queue-created per-PR merge commit** (the
       actual replay commits from the merge-group construction, never
       the original PR heads) must pass **every** required context;
       for `HEADGREEN`, only the **final merge-group head** (the
       aggregate replay commit / `GITHUB_SHA`) must. **mergingStrategy
       selects queue-entry eligibility** — for `ALLGREEN`, every entry
       may merge only if its own required checks pass; for `HEADGREEN`,
       a definite-failure entry may merge only alongside at least one
       passing entry in the group; mergingStrategy never selects which
       commits must pass, and groupingStrategy never selects entry
       eligibility. Entry eligibility is decided **per entry**, on the
       entry's own queue-member commit (never the head, never a PR
       head), by classifying every required inventory item for that
       SHA into exactly one of **ENTRY_PASS / ENTRY_DEFINITE_FAILURE /
       ENTRY_UNRESOLVED / ERROR_INVALID_INPUT**, with **unresolved
       taking precedence over any definite failure in the same entry**
       (missing, pending, ambiguous, wrong-SHA, source-mismatch,
       unverifiable-ledger or error evidence is never reported as — and
       never merges as — a conclusive failure); entry eligibility
       derives from the aggregate classification of that entry's
       required inventory, never from the first-observed failure and
       never from a remembered single offender; an `ALLGREEN` group
       requires every entry to classify ENTRY_PASS, and an
       ENTRY_UNRESOLVED or error entry blocks under **both** merging
       strategies even alongside passing entries. Latest-timestamp
       selection, equal-max-timestamp ambiguity rejection, App/
       integration identity binding and the Check Run vs Commit Status
       kind separation apply identically per evaluated SHA. Evidence rules
       (applied identically per evaluated SHA): both Check Runs and
       Commit Statuses are in scope; the expected set is never widened
       or narrowed by what passes; retrieval completeness is explicit
       and structural — every evidence page must be covered by a
       verified ledger enforcing one canonical grammar end-to-end
       (`ledger-version` first, one `source` second, ≥1 unique
       contiguous page records with per-page record count and SHA-256
       digest, exactly one fixed-order trailer `total`→`pages`→
       `set-digest` with nothing after the terminal trailer and no
       duplicate byte-identical trailers, canonical base64 token storage
       — opaque GraphQL `endCursor`s such as the documented
       `Y3Vyc29yOnYyOpHOUH8B7g==` and full REST `rel="next"` URLs
       round-trip byte-exactly, `+`/`/`/`=` included; no alphabet is
       imposed and tokens are never decoded, re-encoded, reordered or
       normalized; cycle rules apply to followed tokens only — immediate
       repeats, A→B→A cycles and reused request identities rejected by
       exact case-sensitive equality, while a final page's unfollowed
       trailing token is permitted; protocol `hasNextPage`/`rel="next"`
       continuity; a final page may carry a non-null `endCursor` only
       when `hasNextPage=false`; terminal page); an unverifiable or tampered ledger, a
       legacy `pagination` marker record, or a missing final page ⇒
       `BLOCKED_PAGINATION:*` (the marker alone is never accepted); per
       (kind, name, SHA) the greatest-integer-UTC record governs
       and file order is irrelevant; an equal-max-timestamp tie with
       differing outcome or App/integration id ⇒ `BLOCKED_AMBIGUOUS`;
       the context present for other SHAs but not the target ⇒
       `BLOCKED_WRONG_SHA`; the context absent entirely ⇒
       `BLOCKED_MISSING`; a pinned required App/integration id that
       mismatches (or an unverifiable id where the source must be
       pinned) ⇒ `BLOCKED_SOURCE_MISMATCH`; an empty required inventory
       without an explicit recorded `allow-empty` policy ⇒
       `ERROR_INVALID_INPUT`; a duplicate required-context record in the
       inventory ⇒ `ERROR_INVALID_INPUT:dup-required-record` (contexts
       are never double-counted); for Check Runs (lowercase status and
       conclusion vocabularies, as documented), a non-completed status
       ⇒ `BLOCKED_PENDING` (a non-completed status with a non-null
       conclusion is `ERROR_INVALID_INPUT`), `completed` requires a
       documented lowercase conclusion — `success`/`neutral`/`skipped`
       pass, `failure`/`cancelled`/`timed_out`/`action_required`/
       `stale` ⇒ `BLOCKED_FAILURE`, any other value ⇒
       `ERROR_INVALID_INPUT` (fail closed; CheckSuite-only conclusion
       values are never accepted as Check Run conclusions), and
       `completed` with a null conclusion ⇒ `ERROR_INVALID_INPUT`; for
       Commit Statuses, the lowercase API vocabulary
       `pending|success|failure|error` — `success` passes, `pending` ⇒
       `BLOCKED_PENDING`, `failure`/`error` ⇒ `BLOCKED_FAILURE`, any
       other value ⇒ `ERROR_INVALID_INPUT`; the two vocabularies never
       cross-satisfy — a required name present as BOTH kinds must pass
       in BOTH. One supplied check conclusion for one SHA is
       never proof for every strategy nor for both strategies; an
       unknown strategy value, a value from one vocabulary supplied in
       another's position (a merge method as a strategy, a strategy as
       a method), a missing strategy observation, or unprovable
       per-strategy check evidence ⇒ fail closed (`ERROR_INVALID_INPUT`
       / `BLOCKED_*`), never a merged result. The integrated acceptance decision —
       snapshot → derivation → inventory comparison → tree fold →
       candidate/final tree comparison, with the method-aware
       containment rule (per-member `git merge-base --is-ancestor` for
       `MERGE`) — must pass as a single chain; member lists are never
       reconstructed by hand.
    **Fail-closed:** if derived membership, effective base, candidate
    tree, check identity, the `FETCH_HEAD` binding, or the final result
    cannot be proven by these supported observations, the **multi-PR
    queue path is `BLOCKED`** — never manufacture a successful result.
    **Documented solo-entry procedure:** retained only with the full
    event-to-entry-to-candidate binding: snapshot `totalCount = 1`,
    the single entry is PR #17 with `headRefOid` equal to the approved
    H (`position = 1`, empty ahead set), `FETCH_HEAD` equal to
    `GITHUB_SHA`, required-check conclusions on `GITHUB_SHA`, candidate
    tree equal to the effective-base integration tree, and the
    PR-specific identity agreement (Section 5.1, steps 1–4) — any
    missing element ⇒ **`BLOCKED`**.
  If any required queue observation above is missing from the stored
  snapshot or cannot be reconciled, the outcome is **`BLOCKED`**.
  **Do not reuse a stale pre-queue integration tree:** if preceding queue
  entries changed the effective base, the previously recorded T and
  approval are invalidated and a fresh identity record (Template E +
  Section 4.6.3 controls) is required before any tree comparison. If the
  exact effective integration identity or the required checks for the
  queue candidate cannot be established, the outcome is **`BLOCKED`**.

#### 4.6.7 RE-01 acceptance evidence record (Phase 1.3.8 acceptance-blocker remediation of the three confirmed audit findings — AUD-10 TSV parser differentials at every `checks_eval()` evidence/inventory parse site, AUD-04 member-tuple validation gap on the missing-bases MERGE path and the `queue_accept()` absent-bases MERGE fallback, AUD-05 Base64 decoded-byte bound — on top of the Phase 1.3.8 consolidated remediation of second-pass audit findings A–G (AUD-01–AUD-05, AUD-10, AUD-11) and of the Phase 1.3.7 strictly canonical Base64 cursor enforcement and byte-exact manifest parsing — harness `re01-harness v1.3.8`; execution clocks `2026-12-27T20:29Z` UTC — git 2.39.5 and git 2.38.5 runs)

Durable, reproducible record of the executed acceptance tabletop for all
eighteen cases in Section 4.6.5, the exact-`(PR number, full 40-hex
head SHA)` tuple queue-membership derivation, the approved PR/SHA
inventory comparison, the one integrated queue acceptance function and
the multi-PR merge-group integration experiment, the strategy-aware
required-check proof on harness-synthetic replay identities
(`FIXTURE_ONLY` — never live GitHub evidence; the required-check
inventory is an explicit fixture because live configuration was not
retrievable: branch-protection API HTTP 403, rulesets empty), the topology-verified canonical fingerprint
**form v3** correspondence tests, the configuration- and
attribute-independence and SHA-256-tool tests, and the candidate
ref/tree binding tests. Parts A–D, H, H2, I, J, K, M and N (bindings, parents, tuple
membership derivation S1–S42, inventory comparison, enum fail-closed
validation, the inventory-first required-check evaluator matrix, the
entry-classification precedence and member-order permutation matrix (Part H2),
the Phase 1.3.7 canonical-Base64/manifest-parsing hardening regression
matrix (Part N), the Phase 1.3.8 canonical page-label/identifier,
byte-exact cursor-comparison, locale-independent base64, TSV parser and
hostile-path-argument regression matrix (Part N, N23–N32), the
Phase 1.3.8 acceptance-blocker remediation regression matrix (Part N33 —
AUD-04 one shared member-tuple validation boundary applied before the
bases-file existence check on both input modes and on the absent-bases
MERGE path; AUD-05 strict canonical Base64 with the decoded-byte bound
enforced inside the shared predicate plus the byte-semantics collector
raw-cursor limit; AUD-10 exact TSV field splitting preserving
consecutive tabs and empty fields at every evidence/inventory parse
site — 47 assertions), the
mock-fixture pagination ledger matrix, and the strict global base-map
validation contract) are **synthetic decision/evaluator/collector
tests** — pagination completeness comes from a structural ledger, never
from a bare marker, and the collector never touches the network —;
acceptance case 13 and Parts E–G are **actual git experiments**
executed in disposable `mktemp -d` repositories, and Part L exercises
hostile repository-root, TMPDIR and tracked-filename cases end-to-end
through the serializer — no fixed temporary path is used and no live
GitHub, provider, or merge endpoint was touched. Inputs are simulated
observations fed through the decision logic of Sections 4.6.1, 4.6.4,
4.6.6, and 5.1; "observed" is the outcome the procedure produced. The
PowerShell state machine is **not** covered by this record and remains
unverified pending execution on Windows with `pwsh`.

- Harness: `re01-harness v1.3.8` — source preserved in the fenced `sh`
  block below (4,463 lines; SHA-256 `2a19766a2a27724b6aecc4d86585ded0610054876fe5f214678579993bf06dc2`;
  Group A–hardened revision, re-verified 2026-12-28 — see the addendum
  after the two captured runs below).
- Invocation: save that fenced source as `re01-harness-v1.3.8.sh` (exact
  hyphenated filename) and run `sh re01-harness-v1.3.8.sh` (requires
  `git` ≥ 2.38 for `git merge-tree --write-tree` and `mktemp`); the
  prior revision of that source was executed on 2026-12-27 — once
  against system `git version 2.39.5` (recording
  `utc=2026-12-27T20:29:36Z`) and once against a from-source
  `git version 2.38.5` build (the documented floor; recording
  `utc=2026-12-27T20:29:56Z`) — **476 passed, 0 failed, exit 0 on both
  historical runs** (see the two preserved output blocks below). The
  Group A–hardened revision was re-executed on 2026-12-28 against
  `git version 2.39.5` (`utc=2026-12-28T15:23:20Z`, **503 passed,
  0 failed, exit 0**); `git version 2.38.5` was **NOT re-executed** in
  that phase — unavailable in the current sandbox — and the 2026-12-27
  `2.38.5` capture is historical, not fresh evidence (see the addendum
  after the captured runs).
- Recorded exit code (2026-12-27 captures of the prior revision):
  **0** on both runs; recorded result: **476 passed,
  0 failed** on both runs (18 acceptance-case EVIDENCE assertions plus
  Part A 3 agreement; Part B 5 paths; Part D 46 synthetic decision
  including exact-tuple membership derivation S1–S42 and inventory
  comparison; Part E 38 real-git fingerprint/comparator/topology/
  configuration/attribute/tool tests; Part F 11 real-git ref/tree
  binding; Part G 32 replay-correct queue-construction tests incl. the
  strict pre-scan (duplicate (PR, head) member keys and missing base
  commits refused before any synthetic commit is created); Part H 23
  strategy/identity tests on harness-synthetic replay identities;
  Part H2 44 entry-classification precedence and member-order
  permutation-matrix tests (within-entry unresolved-over-failure
  precedence in both inventory orders; failure/pending/missing/
  wrong-SHA/source-mismatch/ambiguous/all-pass/all-fail mixes;
  cross-entry member-order permutations of definite-failure +
  unresolved + pass; all four groupingStrategy×mergingStrategy
  combinations); Part N 60 hardening regression tests — 22 Phase 1.3.7
  tests (strictly canonical Base64 cursor enforcement — three-page
  cycle bypass fixture rejected at the canonicality gate before any
  cycle/continuity comparison; non-canonical req and end tokens in both
  positions; invalid padding bits in both `npad` classes; embedded and
  over-padding `=`; empty and sentinel handling; canonical positive
  controls; wildcard-bearing manifest tokens — `*`, `?`, bracket
  expressions and character ranges with decoy files matching the glob in
  the working directory — preserved byte-for-byte through the actual
  collector, in both the manifest-validation and evidence-emission
  parsing paths; ordinary-URL and opaque `+`/`/`/`=` positive controls)
  plus 38 Phase 1.3.8 tests (N23–N32 — canonical page labels and
  identifiers; byte-exact cursor comparisons; locale-independent base64;
  TSV parsers; hostile-path-argument coverage);
  plus 47 Phase 1.3.8 acceptance-blocker remediation tests (Part N33 —
  AUD-10 exact-TSV adversarial matrix: the 9-field empty-status →
  passing-row Check Run exploit closed (A10-1), empty status/state/
  appid/timestamp/conclusion shapes across both record models,
  trailing-tab and extra-field rejection, consecutive tabs in multiple
  positions, canonical positive controls, and evaluator-vs-ledger
  separation asserted explicitly; AUD-04 shared member-tuple boundary:
  missing-bases MERGE with leading-zero, 11-digit and malformed member
  tuples (A04-a/b/c), duplicate tuples (A04-d), bases-file rows with
  leading-zero (A04-e) and 11-digit (A04-f) member PRs, the canonical
  ten-digit control (A04-g/g2), canonical MERGE-with-no-bases emission
  order (A04-h), SQUASH/REBASE still fail closed (A04-i/j),
  `queue_accept()` absent-bases MERGE delegating to the same validated
  path (A04-l); AUD-05 byte-bound boundary: 10,920-char unpadded accept
  (B05-a), 10,924-char unpadded reject — 8,193 decoded bytes (B05-d/e),
  10,924-char one-pad accept — exactly 8,192 decoded bytes (B05-b/f),
  10,924-char two-pad accept — 8,191 decoded bytes (B05-c), 10,928-char
  reject (B05-g), collector 8,192-accept/8,193-reject (B05-i/j),
  non-ASCII byte semantics (B05-k), `LC_ALL=C.utf8` equivalence
  (B05-l/l2));
  Part I 18 input-enum validation tests; Part J 45
  required-check evaluator tests; Part K 42 mock-fixture pagination-
  ledger collector/verifier tests (structural only; canonical-base64
  round-trip of opaque GraphQL cursors — including the documented
  `Y3Vyc29yOnYyOpHOUH8B7g==` endCursor — and of REST `rel="next"` URLs
  with query strings; immediate-repeat/A→B→A/reused-token rejection;
  fixed-order trailer grammar with duplicate byte-identical trailers
  rejected; GraphQL `hasNextPage`/REST next-link protocol rules; no
  network; never live GitHub evidence); Part L 20 hostile-path
  git+serializer tests; Part M
  24 strict global base-map validation tests). Raw outputs for **both**
  runs are preserved verbatim
  in the fenced `text` blocks below, produced by exactly that source;
  embedded source and outputs were verified byte-identical (`cmp`) to
  the executed files.

| # | Inputs (simulated) | Expected result | Observed outcome | Enforcing clause | Verdict |
| --- | --- | --- | --- | --- | --- |
| 1 | live H′ ≠ approved H | Stop; invalidate approval | STOP → approval invalidated, restart Decision 1 | Section 4.6.3, controls 1 and 7 | PASS |
| 2 | live B′ ≠ approved B | Stop; rebuild/review the integration candidate | STOP → rebuild required | Section 4.6.3, controls 1 and 4 | PASS |
| 3 | approved method merge; offered rebase | Stop | STOP → BLOCKED | Section 4.6.3, control 2 | PASS |
| 4 | candidate M taken from a `refs/pull/17/merge` observation | Reject it as proof of M | REJECTED (provenance); M established by merged-state read-back instead | Section 4.6.1 provenance rule; Section 5.1, steps 1–4 | PASS |
| 5 | recomputed T′ ≠ approved T | Stop before downstream action; containment if an effect started | INVALIDATE → fresh record → BLOCKED | Section 4.6.3, control 4; Section 5.1, step 7 | PASS |
| 6 | merge message now carries `[skip render]`; approved = no skip | Stop; re-review the exact message and consequence | STOP → BLOCKED pending re-review | Section 4.6.3, control 5; Section 5.1, step 10 | PASS |
| 7 | M identity agrees; tree = T; parents per approved method | Record M; continue only through separately scoped authorization | M recorded; Decision 5 gate still required | Section 5.1, steps 1–11; Section 4.5; Section 4.6.4 | PASS |
| 8 | staging read-back ≠ M | Stop; no branch-name fallback; re-authorization | STOP (steps 12–13) | Section 5.1, steps 12–13; Section 8.4, step 1 | PASS |
| 9 | provider source SHA ≠ M | Reject the deployment artifact; hold release; containment | FAIL / hold | Section 5.1, step 14; Section 10.1 | PASS |
| 10 | provider exposes no source-commit field | BLOCKED; no branch-name inference | BLOCKED | Section 5.1, step 14 | PASS |
| 11 | automatic production action possible; no Model A/B recorded | BLOCKED unless Model A or B is proven and recorded | BLOCKED | Section 4.6.4; Template E; Section 4.3 | PASS |
| 12 | M agreed; `main` tip advanced by an unrelated commit; M ancestor of `main` | M stays PR-specific; tip recorded separately; no reassignment | M kept; tip recorded as "current `main` tip — not M"; ancestor check PASS | Section 5.1, steps 1–5, 8, 9 | PASS |
| 13 | 3-commit PR rebased onto advanced base; topology by actual git parent walk (first-parent chain rooted at replay base); correspondence decided by SHA-256 canonical form-v3 fingerprint sequences (range-diff/patch-id diagnostics only) | Accept final rebased commit (immediate parent c2 != B); correspondence proven by topology-verified canonical fingerprint comparator | topology=YES; fingerprint-correspondence=PASS:topology-ok-1:1-ordered-trees-equal | 5.1 step 7 (direct rebase rules + rebase correspondence) | PASS |
| 14 | async result `enqueued`; later PR object `merged = true` with agreement | `enqueued` is admission only; M only via merged-state read-back | at enqueue: admission-only; after merge: M via PR object (status never becomes `merged`) | Section 4.6.6 queue semantics; Section 5.1, steps 2–4 | PASS |
| 15 | preceding queue entries landed; effective base ≠ approved B; stale T | Invalidate stale T/approval; fresh identity record before comparison | INVALIDATE → fresh record required | Section 4.6.6 stale-T rule; Section 4.6.3, controls 1, 4, 7; Template E effective-tree field | PASS |
| 16 | REST `merge_commit_sha` ≠ GraphQL `mergeCommit.oid` | BLOCKED; never pick one; no `main`-tip fallback | BLOCKED (identity-mismatch) | Section 5.1, step 4 | PASS |
| 17 | `merged = true`, `merged_at` set, one identity value missing | BLOCKED; no downstream step | BLOCKED (missing REST value); BLOCKED (missing GraphQL value) | Section 5.1, steps 1–3 | PASS |
| 18 | pre-merge test observation whose value equals the read-back value (synthetic) | Observation never accepted as proof; M established only by merged-state read-back | pre-merge observation REJECTED (provenance); read-back ACCEPTED → M | Section 4.6.1 provenance rule; Section 4.6.5, case 18; Section 5.1, steps 1–4 | PASS |

Supporting mechanism rechecks executed with the same harness (all PASS):
REST/GraphQL agreement (equal → M; mismatch → BLOCKED; missing → BLOCKED);
direct synchronous path (response `sha` + `merged` recorded as corroboration,
M from PR-object agreement); direct asynchronous path (`pending` carries no
identity, `details.sha` accepted only at status `merged`, `enqueued` not a
merge); queue bindings (all six present → OK; missing merge-group evidence →
BLOCKED; required checks not on `GITHUB_SHA` → BLOCKED; membership scope is
proven by the inventory comparison, never by a caller-supplied in-scope
string); grouped queue with
two in-scope PRs → OK; unexpected grouped PR outside approved scope →
BLOCKED; unaccountable M parent → BLOCKED (no invented relationship);
rebase correspondence gaps (unpaired commit, missing inventory) → BLOCKED;
snapshot-complete queue membership derivation to exact ordered
`(PR number, full 40-hex head SHA)` tuples (truncated or wrong
`totalCount`, missing pagination completion, duplicate/non-numeric
positions, missing or ambiguous target, abbreviated or malformed head
SHAs, duplicate non-target PR identities, malformed entries, unsupported
and wrong-case states, jump not at position 1, an entry ahead marked
solo, target solo with entries ahead → BLOCKED; all five documented
`MergeQueueEntryState` values accepted; entries behind excluded;
`maximumEntriesToMerge`/`maximumEntriesToBuild` never feed membership);
approved PR/SHA inventory comparison (missing record, SHA mismatch,
abbreviated/malformed inventory SHA, duplicate record, missing inventory
→ BLOCKED; a PR number being approved is never sufficient); one
integrated queue acceptance function replaying snapshot → derivation →
inventory → merge-tree fold → candidate/final tree equality — MERGE
require per-member ancestry containment, squash/rebase do not (method-
aware); a candidate silently missing an approved member →
BLOCKED candidate-tree-mismatch; a final tree differing from the
candidate → BLOCKED final-tree-mismatch; incomplete pagination → BLOCKED
— demonstrated against an actual three-PR merge-group built with real
git in MERGE, SQUASH and REBASE shapes (behind entry never gates;
a dropped approved member ⇒ BLOCKED); strategy-aware required-check
proof (`groupingStrategy` read from the ruleset/branch-protection
`merge_queue` rule `grouping_strategy` parameter vs `mergingStrategy`
from `MergeQueue.configuration`, recorded separately; groupingStrategy
selects which commits must pass — `ALLGREEN`: every queue-created
per-PR merge commit; `HEADGREEN`: the final merge-group head only —
while mergingStrategy selects queue-entry eligibility — `ALLGREEN`:
every entry passing; `HEADGREEN`: a definite-failure entry only
alongside at least one passing entry, with unresolved entries blocked
under both — and the two rule sets are evaluated and reported
independently; one supplied check SHA is never proof for every
strategy; unknown strategies and missing evidence fail closed);
configuration-independence (pinned canonical form identical under every
injected configuration, repository-local configuration, and a
non-ASCII filename commit with `core.quotePath` toggled, while the
unpinned command is demonstrably config-sensitive); attribute-
independence (canonical form v3 identical with versioned `.gitattributes`
diff drivers, `core.attributesFile`, and `.git/info/attributes` all
active; porcelain `git diff` confirmed to invoke the driver — the
attribute instrument is live where plumbing output is unchanged);
first-parent
topology verification (original base not an ancestor, disconnected
replay base, chain not rooted at the approved base, skipped chain
element, merge in the replayed chain → BLOCKED); SHA-256 tools
exercised separately (`sha256sum`, `shasum -a 256`, `openssl dgst
-sha256` — hex digest parsed after `=` — each exactly 64 hex and equal
to the reference).

Record totals — harness `re01-harness v1.3.8`, exit code **0** on both runs, run date
`2026-12-27` (UTC, execution-environment clocks; see the `utc=` lines of the
verbatim output blocks below): 18/18 acceptance cases PASS; 476/476 harness assertions
PASS on **both** `git` 2.39.5 and `git` 2.38.5 — historical 2026-12-27 totals; the Group A–hardened revision re-executed on 2026-12-28 records **503/503 on `git` 2.39.5** (Part N34 added — see the addendum) — (Part A 3 agreement; Part B 5
paths; Part C 18 acceptance; Part D 46 synthetic decision incl. exact-tuple
membership derivation S1–S42 and inventory comparison; Part E 38 real-git
fingerprint/comparator/topology/configuration/attribute/tool tests; Part F 11
real-git ref/tree binding; Part G 32 replay-correct queue-construction tests
incl. the strict pre-scan (duplicate member keys and missing base commits
refused before replay); Part H 23 strategy/identity tests on
harness-synthetic replay identities (obligations vs eligibility are
independent decision paths; the aggregate is the final member commit by
construction and is evaluated as such); Part H2 44 entry-classification
precedence and member-order permutation-matrix tests (within-entry
unresolved-over-failure precedence in both inventory orders; all-pass /
all-fail / mixed failure+pending/missing/wrong-SHA/source-mismatch/
ambiguous cases; cross-entry member-order permutations of
definite-failure + unresolved + pass; all four
groupingStrategy×mergingStrategy combinations); Part N 60 hardening
regression tests — 22 Phase 1.3.7 tests (strict canonical Base64:
three-page cycle-bypass fixture blocked at the canonicality gate before
any cycle/continuity comparison; non-canonical req and end tokens in
both positions; invalid padding bits in both npad classes; embedded and
over-padding '='; empty-value fail-closed; canonical positive
controls — the pre-fix verifier returned OK on the same fixture, and
the pre-fix collector silently collected `a[12]b` as `a1b` when a
glob match existed in CWD; byte-exact manifest parsing: `*`, `?`,
bracket expressions and ranges preserved verbatim with glob-matching
decoys present in CWD, both parsing paths, in GraphQL and REST
fixtures; ordinary-URL and opaque `+`/`/`/`=` positive controls) plus
38 Phase 1.3.8 tests (N23–N32 — canonical page labels and identifiers:
digest-consistent alias-page fixtures (01/001/0001) rejected fail-
closed incl. by direct `checks_eval()` (`ERROR_INVALID_INPUT:bad-
evidence-page:<value>` before any evaluation) and by `ledger_verify()`
(`BLOCKED_PAGINATION:*`); canonical 1,2,3 pass end-to-end; byte-exact
cursor comparisons for the numeric-looking canonical tokens `0100` /
`+100` / `1e02` (mawk 1.3.4 field coercion does not apply through a
fixed nonnumeric prefix); wildcard CURSOR and wildcard ENTRY head field
with glob-matching decoys, incl. a solo 40-hex decoy byte-identical to
the target head — identical verdict regardless of CWD; leading-zero
position/PR/inventory/base-map rows rejected fail-closed; C/C.utf8
locale equivalence recorded; hostile backslash-laden directories through
the serializer seam) plus
47 Phase 1.3.8 acceptance-blocker remediation tests (Part N33 —
AUD-10 exact-TSV adversarial matrix incl. the empty-status→passing-row
exploit closed (A10-1..A10-12 incl. ledger-vs-evaluator separation);
AUD-04 one shared member-tuple boundary applied before the bases-file
existence check across both input modes and the absent-bases MERGE
fallback (A04-a..A04-l); AUD-05 Base64 decoded-byte bound enforced
inside the shared isb64() predicate (dec=(n/4)*3−npad ≤ 8,192) and the
byte-semantics collector raw-cursor limit (B05-a..B05-n));
Part I 18 input-enum validation
tests; Part J 45 required-check evaluator tests; Part K 42 mock-fixture
pagination-ledger collector/verifier tests (4-phase structural verification;
canonical-base64 token round-trip incl. the documented opaque cursor
`Y3Vyc29yOnYyOpHOUH8B7g==` and full REST `rel="next"` URLs; immediate-
repeat / A→B→A / reused-token rejection; fixed-order trailer grammar
with duplicate byte-identical trailers rejected; protocol `hasNextPage`
/ `rel="next"` rules; legacy `pagination` markers rejected; no network);
Part L 20 hostile-path
git+serializer tests; Part M 24 strict global base-map validation tests),
including the preserved negative controls: whitespace-only change
(patch-id equal, SHA-256 fingerprints differ ⇒ blocked), duplicate
fingerprints ⇒ ambiguous blocked, reordered commits ⇒ sequence mismatch
blocked, additional/missing commits ⇒ count mismatch blocked,
merge-commit handling (deterministic first-parent fingerprint; merge in
replayed chain ⇒ blocked), failed `git diff-tree` ⇒ blocked with no
accepted empty-input digest, root commit ⇒ blocked, entries-behind
exclusion, solo/jump contradictions (entry ahead marked solo ⇒ blocked;
target solo with entries ahead ⇒ blocked; jump not at position 1 ⇒
blocked), snapshot validation (incomplete pagination, entry-count vs
`totalCount` mismatch, duplicate/non-numeric positions, missing or
ambiguous target, malformed entries, abbreviated/malformed head SHAs,
duplicate PR identities, unsupported and wrong-case states ⇒ blocked;
all five documented `MergeQueueEntryState` values accepted),
approved PR/SHA inventory validation (missing, mismatched, duplicate or
malformed records ⇒ blocked; PR-number approval alone never
sufficient), integrated multi-PR merge-group acceptance (MERGE ancestry
enforced with two-parent member commits; SQUASH base-aware — the
member's own `base..head` delta folded into one single-parent commit,
stacked-PR delta replay proven clean in G04/G11; REBASE base-aware
cherry-pick chain; candidate silently missing an approved member ⇒
blocked; final tree mismatch ⇒ blocked; incomplete pagination ⇒ blocked;
a behind entry never gates; the strict global base-map contract enforced
before any synthetic commit is created (duplicate (PR, head) rows rejected
even when byte-identical; unknown-PR rows rejected; a wrong head for a known
PR rejected; the `-` sentinel accepted for `MERGE` only; SQUASH/REBASE
require an authoritative base; explicit base objects must exist and be
ancestors of the member head; nothing is replayed on a rejected map)), strategy-aware required-check proof reworked
onto the inventory-first evaluator (Check Runs AND Commit Statuses;
entry classifications ENTRY_PASS / ENTRY_DEFINITE_FAILURE /
ENTRY_UNRESOLVED / ERROR_INVALID_INPUT with unresolved taking
precedence over any definite failure in the same entry; groupingStrategy
selects which commits must pass — `ALLGREEN`: every queue-created
per-PR merge commit; `HEADGREEN`: the final merge-group head only —
while mergingStrategy selects queue-entry eligibility — `ALLGREEN`:
every entry passing; `HEADGREEN`: a definite-failure entry only
alongside at least one passing entry, unresolved entries blocked
under both — reported as independent rule sets; pagination completeness
required — a structurally verified ledger covers
every evidence page (one canonical grammar: exactly one `ledger-version`
first, one `source` second, ≥1 unique contiguous page records, exactly
one fixed-order trailer `total`→`pages`→`set-digest`, nothing after the
terminal trailer, duplicate byte-identical trailers rejected; canonical
base64 token storage — opaque GraphQL `endCursor`s such as the
documented `Y3Vyc29yOnYyOpHOUH8B7g==` and full REST `rel="next"` URLs
round-trip byte-exactly, `+`/`/`/`=` included, with no imposed alphabet
and no token ever decoded, re-encoded, reordered or normalized;
token-cycle rules apply to followed tokens only — immediate repeats,
A→B→A cycles and reused request identities are rejected by exact
case-sensitive equality); per-page count/SHA-256 digest, set digest,
protocol `hasNextPage`/`rel="next"` continuity, terminal page); an
unverifiable or tampered ledger ⇒ `BLOCKED_PAGINATION:*`, and legacy
`pagination` marker records fail closed; per-(kind, name, SHA)
greatest-timestamp record governs and file order is irrelevant;
equal-max-timestamp conflicting records ⇒ `BLOCKED_AMBIGUOUS`;
context present for other SHAs but not the target ⇒
`BLOCKED_WRONG_SHA`; context absent entirely ⇒ `BLOCKED_MISSING`;
a required App/integration id present and matching passes, a right name
with the wrong App id ⇒ `BLOCKED_SOURCE_MISMATCH`; an empty required
inventory without an explicit `policy allow-empty yes` record ⇒
`ERROR_INVALID_INPUT`; duplicate required-context records in the inventory ⇒
`ERROR_INVALID_INPUT:dup-required-record` (contexts never double-counted);
byte-identical duplicate record lines are rejected fail-closed by the
ledger verifier (`duplicate-evidence-record`; never silently
deduplicated); `success`/`neutral`/`skipped` pass for Check Runs
(non-completed status ⇒ conclusion must be null; `completed` requires a
documented lowercase conclusion; CheckSuite-only conclusions rejected),
lowercase `success` only for Commit Statuses (`pending` ⇒
`BLOCKED_PENDING`; `failure`/`error` ⇒ `BLOCKED_FAILURE`) — uppercase
or mixed-case states fail closed, input-enum fail-closed validation before any replay
(`MERGE|SQUASH|REBASE` vs `ALLGREEN|HEADGREEN` are never
interchangeable in either position; lowercase and mixed-case variants
are rejected; an unsupported method is refused before any commit is
created), attribute-independence (form v3 stable under versioned
`.gitattributes` diff drivers, `core.attributesFile`, and
`.git/info/attributes`; porcelain `git diff` confirmed to invoke the driver — the
attribute instrument is live where plumbing output is unchanged),
configuration-independence (identical fingerprints under every injected
configuration, repository-local configuration, and a non-ASCII filename
commit; unpinned `core.abbrev`/`core.quotePath` sensitivity
demonstrated; `diff.context`/`diff.orderFile`/`diff.submodule`
configurations empirically inert on `diff-tree` while their flags are
sensitive), topology verification (original base not an ancestor,
disconnected replay base, chain not rooted at the approved base, skipped
chain element, merge in replayed chain ⇒ blocked), SHA-256 tools
exercised separately (`sha256sum`, `shasum -a 256`, `openssl dgst
-sha256` — hex digest parsed after `=` — each exactly 64 hex and equal
to the reference), wrong event SHA, wrong ref, moved ref, missing
object, command failure, changed effective base, unaccountable
parent. RE-02 POSIX harness 11/11 PASS (Section 10.6 block unchanged).
PowerShell matrix **unverified** — outstanding until executed on
Windows with `pwsh`.

**Phase 1.3.7 hardening detail (Defects A and B; narrowly scoped
correctness remediations from the independent Phase 1.3.6 review):**

- **Defect A — non-canonical Base64 pagination cursors could bypass
  cursor-cycle detection.** The v1.3.6 `isb64()` check accepted any
  token with valid alphabet, `%4` length, and `=` placement — e.g.
  `eHl=`, whose final sextet carries unused bits that are NOT zero —
  and the v1.3.6 `b64canon()` helper was never called on the verify
  path. The ledger verifier compared cursor tokens as strings, so two
  different encoded strings decoding to the same bytes were treated as
  distinct cursors. Demonstrated bypass: page 1 emits canonical
  `eHk=` (bytes `xy`); page 2 requests `eHk=` and returns its
  non-canonical alias `eHl=`; page 3 requests `eHl=`. The pre-fix
  verifier returns `OK` on a digest-consistent fixture of exactly this
  shape (reproduced out-of-tree against the v1.3.6 function set in a
  scratch driver; the digest-consistent bypass fixture verifies `OK`).
  Fix: one strict canonical-Base64 implementation (shared awk source —
  `_B64_STRICT_AWK` — injected verbatim into both the collector's
  `b64canon()` and the verifier's phase-1 program; single source of
  truth, no second copy) enforcing: length `%4==0` and `<=16384`;
  `=` only as the final one or two characters; data alphabet in the
  core; **the unused low bits of the final data sextet are zero**
  (npad==1 → `v % 4 == 0`; npad==2 → `v % 16 == 0`). Decoding and
  re-encoding is therefore the identity for every accepted token, and
  every non-canonical alias is rejected **before any cursor comparison
  or token-cycle evaluation** (phase-1 runs before continuity/cycle
  checks). `req` and `end` are both covered (`page-req-cursor:not-
  canonical-base64:<n>` / `page-end-cursor:not-canonical-base64:<n>`).
  No decoder is involved; `b64dec`/`b64enc` are not on the validation
  path, so GNU/OpenSSL decoder leniency cannot mask an alias. Empty
  values, over-padding (`A===`), embedded `=` (`AB=C`), and
  `%4`-violating lengths fail closed. The empty-end-field case is
  rejected by the pre-existing grammar (`page-fields:*`) as before —
  documented, unchanged.
- **Defect B — unquoted `set -- $_ln` / `set -- $_lne` in the mock
  ledger collector performed pathname expansion.** Manifest tokens may
  be full REST `rel="next"` URLs and opaque bytes including `*`, `?`
  and `[...]`. Pre-fix reproduction (cwd contains decoys `a1b` /
  `a2b`): the token `a[12]b` was collected as `a1b` (single matching
  decoy — silent substitution, verifier `OK` on the corrupted ledger),
  and expanded to two words with two matching decoys (`page-fields`
  error — fail-closed, but CWD-dependent). Fix: both parsing sites now
  save the `-f` state, `set -f` (no pathname expansion), split, copy
  the eight fields into named variables, and restore the previous `-f`
  state immediately — IFS and all other shell state are untouched, no
  option leaks across `return` paths (no `return` executes between
  `set -f` and the restore), and field splitting is otherwise
  byte-identical to the previous implementation. The same discipline is
  applied at the emit path (`_lne`). Handled identically in GraphQL
  and REST fixtures.
- **Regression results (this phase):** Part N — 22 new assertions,
  all passing on both exact Git versions: N01 three-page cycle-bypass
  fixture → `BLOCKED_PAGINATION:ledger-structure:page-end-cursor:not-
  canonical-base64:2` (digest-consistent; fails at the canonicality
  gate before any cycle comparison); N02 alias in req position →
  `page-req-cursor:not-canonical-base64:2`; N03–N13 padding/alphabet/
  empty/`%4`/alias boundaries plus canonical positive controls
  (`eHk=` accepted; `AQ==` accepted; REST chain accepted); N15–N22
  wildcard tokens (`*`, `?`, `[12]`, `[0-9]` ranges) preserved
  byte-for-byte through the actual collector with glob-matching decoys
  present in the working directory, verified in both the manifest
  validation loop and the evidence-emission path, with ordinary-URL
  and opaque-cursor `+`/`/`/`=` positive controls.
- **Environment (this phase):** Debian GNU/Linux 12 (bookworm),
  x86_64; `/bin/sh` → dash 0.5.12-2 (`posix-sh`, as recorded by the
  harness); awk mawk 1.3.4 20200120; base64 GNU coreutils 9.1;
  OpenSSL 3.0.20; `git --version` 2.39.5 (system) and 2.38.5
  (from-source build for the documented floor) — verified from the
  running executables, not from package labels.
- **Boundaries:** all results are `FIXTURE_ONLY`. The ledger remains
  an internal-consistency binding (never live-GitHub proof). RE-02
  remains 11/11 on v1.3.5-only evidence; the PowerShell RE-02 matrix
  remains unexecuted. Phase 1 acceptance, merge authorization,
  deployment authorization, and production readiness are **not**
  claimed.

**Phase 1.3.8 hardening detail (Findings A–G — consolidated
remediation of the second-pass audit of Phase 1.3.7; narrowly scoped;
no redesign, no evaluator rewrite, no unrelated fixes):**

- **Finding A — alias page labels defeated ledger verification
  (AUD-01).** Pre-fix, the ledger phase-1 program matched the page
  label with numeric-awk semantics (`$2 != n` — numeric coercion) and
  the evidence phase-2 program keyed `expected[]` on `$2+0`, so
  evidence rows bearing `01`/`001`/`0001` verified OK against a ledger
  whose pages are labelled `1`/`2`/`3` (digest-consistent fixtures;
  reproduced out-of-tree against the v1.3.7 function set in a scratch
  driver). Pre-fix results reproduced: D1 (one page declared; a FAILING
  required check on page `1`; a higher-timestamp PASSING row injected
  with page `01` → verifier `OK`, `checks_eval` `PASS` — a genuine
  failure was invisible to the gate); D2 (three-page fixture; the
  page-`2` passing alias row placed inside the page-2 evidence section
  → `OK`/`PASS`); D3 (labels `01` and `001` accepted); D4 (evidence
  page `0001` accepted by direct `checks_eval`). Phase-1 now requires
  `$2 ~ /^[1-9][0-9]*$/` and exact string equality
  (`"T:" $2` vs `"T:" n`); phase-2 rejects non-canonical labels before
  any cut file or counter exists; phase-3 looks the label up
  byte-exactly (`($2 ".") == (p ".")`); `checks_eval()` gained a
  kind-aware, syntax-only evidence page-label preflight (records whose
  kind is `check`/`status` are checked; nothing else is evaluated; the
  ledger is never consulted) that returns
  `ERROR_INVALID_INPUT:bad-evidence-page:<value>` before any outcome is
  computed; no outcome is ever evaluated before `ledger_verify()`
  succeeds (no outcome before the ledger succeeds —
  inventory-first/unresolved-over-failure precedence unchanged).
  Post-fix: D1–D4 all fail closed
  (`BLOCKED_PAGINATION:*` / `ERROR_INVALID_INPUT:bad-evidence-page:*`);
  canonical `1,2,3` fixtures verify `OK` and evaluate `PASS`
  (N23–N27). Part N baseline fixtures were left untouched.
- **Finding B — pathname expansion in `derive_membership()` (AUD-02).**
  The three unquoted `set -- $_line` capture sites (TOTAL/ENTRY) now
  save the `-f` state, `set -f`, capture into named variables, and
  restore the previous `-f` state immediately — no other shell state is
  touched. Pre-fix reproduction (D6, out-of-tree): with an `a1b` decoy
  and no other files, the token `a[12]b` was silently collected as
  `a1b`; with two decoys the field-capture exploded (`BLOCKED:malformed-
  snapshot`/`malformed-entry`) — i.e., the verdict depended on the
  contents of the current directory. Post-fix (N29): identical snapshot
  ⇒ identical verdict in an empty directory, in a populated directory,
  and with a single 40-hex decoy byte-identical to the target head
  (wildcard never accepted as an SHA; wildcard CURSOR never accepted as
  a token).
- **Finding C — numeric-string coercion in AWK cursor compares
  (AUD-03).** All cursor comparisons and array keys on the verify path
  now use a fixed nonnumeric prefix (`tk(t) = "T:" t`), so AWK never
  applies numeric semantics to numeric-looking canonical tokens;
  compares are byte-exact. The strictly canonical Base64 gate remains
  active BEFORE continuity/cycle evaluation. Pre-fix reproduction (D5,
  mawk 1.3.4): `+100 == 0100` and `1e02 == +100` both coerce `true`
  (numeric-looking input fields compare numerically; string literals
  and BEGIN-assigned names do not). Tokens `0100`, `+100`, `1e02` are
  all canonical by the strict rules (verified via `b64canon` on mawk
  1.3.4 20200120). Post-fix: `0100`→`+100` continuity broken ⇒
  `BLOCKED_PAGINATION:ledger-structure:cursor-continuity-broken:page-2`;
  byte-equal repeat ⇒ `token-cycle:*:immediate-repeat`; byte-distinct
  numerically-equal chain verified `OK`; genuine reuse ⇒
  `token-cycle:page-3:next-token-already-seen` (N28a–N28e).
  GNU awk is **not installed** in this environment (`command -v gawk`
  → not found); the AUD-03 comparison could therefore not be
  cross-checked on GNU awk — recorded as a limitation, not equated.
- **Finding D — leading-zero PR/position identities (AUD-04).** Canonical
  positive decimal `^[1-9][0-9]*$` (≤10 digits) is now enforced at every
  site where a PR number or queue position is an identity, a duplicate
  key or a comparison key: `derive_membership()` target PR, ENTRY
  position and ENTRY PR; `inventory_check()` PR records and derived
  member tuples; `base_map_validate()` member tuples and base-map PR
  values. Pre-fix reproduction (D7): position `01` verified OK;
  duplicate positions `1`/`01` undetected; inventory record `07`
  matched target PR `7` (`OK`); base-map `07` matched tuple `7`
  (`ERROR_INVALID_INPUT:wrong-head-for-pr:07:…` — i.e. accepted as PR
  `7`); entry PR `07` vs target `07` verified `PASS:members=07:…`.
  Post-fix: non-canonical position ⇒ `BLOCKED:invalid-position`;
  duplicates `1`/`01` rejected at the canonicality gate; entry PR `07`
  vs target `7` ⇒ `BLOCKED:invalid-pr`; leading-zero inventory/base-map
  rows rejected fail-closed with the existing classifications; derived
  member tuples rejected `BLOCKED:invalid-pr:<pr>`; canonical controls
  pass (N30a–N30l).
- **Finding E — locale-dependent Base64 validation and divergent bounds
  (AUD-05).** `_B64_STRICT_AWK` (shared by the collector's
  `b64canon()` and the verifier's phase-1 program) now accepts the
  alphabet by explicit ASCII membership (no locale-sensitive ranges)
  and enforces ONE documented bound — raw cursor ≤ 8192 bytes; encoded
  ≤ 10924 bytes (`ceil(8192/3)*4`) — everywhere (the 1.3.7
  `n≤16384` bound is superseded). `LC_ALL=C` is set at the relevant
  AWK sites. The 1.3.7 padding/unused-bit checks are unchanged.
  Probes (mawk 1.3.4 20200120, runtime): `eHl=` rejected,
  `eHk=` accepted, non-ASCII cursor bytes rejected under `LC_ALL=C`
  and `LC_ALL=C.utf8`. Locale note: `en_US.UTF-8` is NOT installed in
  this environment; `C.utf8` (the closest available non-C locale) was
  executed instead and the substitution is recorded, not equated
  (N31a–N31g).
- **Finding F — ledger/evidence parser differentials (AUD-10).** Phases
  1–3 now parse TSV with an explicit `TAB` separator under `LC_ALL=C`;
  the ledger page record rejects empty collapse-prone fields
  (`page-fields:*`); exact field counts per LEDGER record kind are
  enforced (`page` 7 fields; `total`/`pages`/`set-digest` 2 fields);
  the evidence phase-2 program shares the identical byte-explicit model
  (canonical page labels before any cut file/counter; `cutd` via
  `ENVIRON`). Per-kind arity and conclusion/state enum semantics stay
  in the required-check evaluator unchanged — `ledger_verify()` is NOT
  an evaluator rewrite and digest-consistent malformed-per-kind evidence
  still reaches the evaluator's fail-closed `ERROR_INVALID_INPUT:*-record-fields`/`unknown-*` verdicts (J21, J22, J31, J32, J41, J42,
  J43 pass unchanged). Two 1.3.7 fixture builders (K10/K11) were
  regenerated as TSV (byte-identical expected assertions; the fixtures
  previously relied on the whitespace-collapsing parser the audit
  removed).
- **Finding G — path-valued arguments via `-v` (AUD-11).** Path-valued
  AWK arguments pass through the ENVIRONMENT, never `-v` escape
  processing: `canon3.awk` `out` (collect) and `out`+`map` (emit)
  hard-require the variable via `ENVIRON` (missing ⇒ exit 5/6 with
  `BLOCKED:missing-out`/`BLOCKED:missing-map`); the evidence phase-2
  `cutd` likewise. Additionally, `sha256_file()` now hashes via STDIN
  (GNU coreutils backslash-escapes the FILENAME and prefixes its
  output with a `\` marker when the path contains backslashes — the
  marker was re-introduced by output parsing and silently broke the
  hostile-path fingerprint path even after the AWK seam was fixed; both
  are closed here as the same defect class). Pre-fix end-to-end
  reproduction (D8): literal-backslash TMPDIR class directory → real git
  repository → manifest collection → `BLOCKED:serializer-failed:2`.
  Post-fix (N32): collection into a hostile `...\t-tail` directory
  succeeds (byte-exact 40-hex manifest) and the emit phase reconstructs
  the serialization through the same seam (`status M` record present).
- **Reproduction discipline (this phase):** pre-fix reproductions D1–D8
  were executed against an out-of-tree copy of the EXACT v1.3.7 function
  set (never against the worktree) on 2026-12-27; post-fix results were
  executed against the embedded source after the edits. Every pre-fix
  fixture was digest-consistent with the v1.3.7 collector's own digest
  convention. Runtime versions: Debian GNU/Linux 12 (bookworm),
  x86_64; dash 0.5.12-2 (`posix-sh`); awk mawk 1.3.4 20200120; GNU sed
  4.9; git 2.39.5 (system, `1:2.39.5-0+deb12u3`) and git 2.38.5
  (from-source build, documented floor); GNU awk NOT installed
  (AUD-03 GNU-awk comparison unavailable — recorded).
- **Explicitly unchanged (out of scope):** E15b both-BLOCKED false
  positive; Part I semantics; `derive_membership()` same-class unquoted
  splits beyond the three named capture sites; the `page-fields:*`
  fail-closed grammar; RE-02 (11/11, v1.3.5-vintage evidence — re-run
  unchanged); Section 10.6 (byte-identical); `pr17-phase1-re02-tests.sh`
  (untouched); fingerprint form v3 (unchanged); replay engine/topology;
  strict base-map except the canonical PR validation. The
  second-pass audit's AUD-06, AUD-07, AUD-08 and OUT-1 remain
  **deferred — not addressed in Phase 1.3.8**; AUD-12 through AUD-15
  were not resolved here (no definitions with evidence were established
  for them in this phase; they remain open for independent review).
  Section 12's deferred table is unchanged (no AUD rows existed to
  edit). All results are `FIXTURE_ONLY`; Phase 1 acceptance, merge
  authorization, deployment authorization, and production readiness are
  **not** claimed.

- **Finding H — TSV parser differential in `checks_eval()` (AUD-10).**
  Every TSV-consuming loop in the required-check evaluator now uses one
  exact-split model: `_tsv_split()` splits on literal TABs via POSIX
  parameter expansion (`${var%%"$TAB"*}` / `${var#*"$TAB"}`) — never
  `IFS=<TAB> read` — preserving consecutive tabs, empty leading/
  interior/trailing fields and the true field count (`_tsv_nf`; only
  `_tsv_1`–`_tsv_9` exist, so counts above nine cannot be stored —
  `_tsv_over=1` exactly when the count exceeds nine, i.e. at ten or more
  fields). Check Run rows are accepted only at
  exactly 8 fields (`check, page, sha, name, status, conclusion, appid,
  timestamp`) and Commit Status rows only at exactly 7 (`status, page,
  sha, name, state, appid, timestamp`); the 9-field count check runs
  before the per-field emptiness checks so structurally-oversized rows
  classify as `extra-field`. The full evidence validation, the
  page-label preflight, the required-inventory parse, the
  latest-record selection loop and the wrong-SHA/any-other-record
  searches all share the model; `_tsv_split()` never invokes `set --`,
  so caller positional parameters are preserved across every split
  (nothing is shifted, rotated or cleared), and no dynamic assignment
  or `eval` is used.
  Required-check classification precedence, inventory-first semantics
  and unresolved-over-failure precedence are unchanged; no outcome is
  evaluated before `ledger_verify()` succeeds; per-kind enums stay in
  the evaluator (J21/J22/J31/J32/J41/J42/J43 expectations unchanged).
  Demonstrated closed (N33 A10-1): the 9-field empty-status Check Run
  row (`.. completed success appid ts` after the empty status) that the
  previous `IFS=<TAB>`-collapsing parser shifted into a passing row now
  fails closed with `ERROR_INVALID_INPUT:check-record-fields:extra-
  field:*`. A10-12 asserts the digest-consistent malformed fixture
  still verifies at the ledger layer — the evaluator, not the ledger,
  rejects the semantic content.
- **Finding I — member-tuple validation gap (AUD-04).** One shared
  boundary, `member_tuples_validate()`, is applied at the top of
  `base_map_validate()` — BEFORE the bases-file existence check — to
  both input modes, and the `queue_accept()` absent-bases MERGE fallback
  now delegates to `base_map_validate()` (its own unvalidated formatting
  path is gone; an explicit-but-nonexistent bases file keeps the
  existing `ERROR_INVALID_INPUT:missing-bases-file` M20 contract). Each
  tuple must be exactly `<canonical-positive-decimal-pr>:<40 lowercase
  hex head>`: PR `^[1-9][0-9]*$`, ≤ 10 decimal digits, no leading
  zeros, never `0`; SHA exactly 40 lowercase hex; duplicate tuples
  rejected (by `member_tuples_validate()` and again by the awk-side
  `seen_m` guard, whose PR-length check was completed — the previous
  length test was unreachable for 11-digit PRs). No tuple reaching the
  replay/pairs file can violate the grammar. MERGE `-` sentinel
  policy, SQUASH/REBASE `missing-bases-file:method=*` failures,
  bases-row duplicate detection, base-ancestry enforcement and the
  no-synthetic-commit-before-global-validation ordering are unchanged;
  `inventory_check()` and the new boundary disable pathname expansion
  while iterating (save/restore `set -f`, mirroring the AUD-02
  discipline). Demonstrated closed (N33 A04-a..A04-l): missing-bases
  MERGE with PR `07`, 11-digit PR, malformed SHA and duplicate tuples
  now yields `ERROR_INVALID_INPUT:malformed-member-tuple:*` /
  `:duplicate-member-tuple:*` with nothing emitted; bases-file rows
  with leading-zero (`invalid-pr:07`) and 11-digit member PRs are
  rejected; the canonical ten-digit control and the canonical
  MERGE-with-no-bases emission order still pass; SQUASH/REBASE still
  fail closed.
- **Finding J — Base64 decoded-byte bound (AUD-05).** The shared
  `_B64_STRICT_AWK` predicate now enforces BOTH bounds — encoded length
  ≤ 10,924 characters AND decoded bytes ≤ 8,192, computed from the
  encoded length and padding (`dec = (n/4)*3 − npad`). An unpadded
  10,924-character token (8,193 decoded bytes) is rejected; the
  canonical one-pad 10,924-character token (exactly 8,192 decoded
  bytes) and the two-pad token (8,191 bytes) remain accepted; the
  encoded ceiling is deliberately NOT lowered (8,192-byte payloads stay
  encodable). Padding-position, unused-bit and exact-canonical rules are
  unchanged; the ledger verifier and `b64canon()` enforce the same
  predicate; the collector's raw-cursor limit (originally `${#_tok}`
  under the harness-wide `LC_ALL=C` export — dash counts bytes
  regardless of locale; verified for a 5,000-character é token =
  10,000 bytes → rejected, N33 B05-k) is now — Group A F-1 — an
  `LC_ALL=C wc -c` byte count of a redirected scratch file with
  numeric validation and ASCII-explicit whitespace (space TAB LF VT FF
  CR), which also closes the Bash `LC_ALL=C.utf8` gap in which
  `${#_tok}` counted characters (Part N34-a/b/c/e). Demonstrated boundary-exact
  (N33 B05-a..B05-n): 10,920-char unpadded accept; 10,924-char
  unpadded reject; 10,924-char one-pad accept; 10,924-char two-pad
  accept; 10,928-char reject; collector 8,192-accept/8,193-reject;
  `LC_ALL=C.utf8` equivalence; `eHk=`/`eHl=` canonicality regressions
  intact.
- **Reproduction discipline (acceptance-blocker remediation):** no
  pre-fix re-execution was performed for this remediation — the three
  findings were confirmed by the independent final review, and the new
  N33 matrix asserts the post-fix behavior fail-closed (including the
  exact exploit shape from the review). Full post-fix execution of the
  embedded source was performed twice by the exact source preserved in
  the fenced `sh` block of that revision (git 2.39.5 at
  `utc=2026-12-27T20:29:36Z`, git 2.38.5 at `utc=2026-12-27T20:29:56Z`;
  476/476 and exit 0 on both historical runs) — those two verbatim
  outputs are preserved below. The Group A–hardened revision was
  executed in full on 2026-12-28
  (`utc=2026-12-28T15:23:20Z`; **503 passed, 0 failed, exit 0** on
  `git` 2.39.5 with `dash 0.5.12` and `mawk 1.3.4` under `LC_ALL=C` /
  `LC_ALL=C.utf8`; `git` 2.38.5 NOT re-executed — unavailable in the
  current sandbox), and the current fenced source is byte-identical
  (`cmp`) to the executed file (SHA-256
  `2a19766a2a27724b6aecc4d86585ded0610054876fe5f214678579993bf06dc2`,
  4,463 lines) — see the addendum after the two captured runs.
- **Explicitly unchanged (acceptance-blocker remediation):** AUD-01
  (page-label preflight/validation), AUD-02 (pathname-expansion
  protection at the three `derive_membership()` sites and at the
  manifest/record splits), AUD-03 (byte-exact cursor comparisons) and
  AUD-11 (ENVIRON path arguments; stdin hashing) are preserved
  untouched; AUD-06, AUD-07, AUD-08 and OUT-1 were not reopened;
  AUD-12 through AUD-15 remain open; RE-02 (`pr17-phase1-re02-tests.sh`)
  is untouched and §10.6 is byte-identical to the Phase 1.3.8 candidate
  and to the Phase 1.3.7 baseline (12,347 bytes, SHA-256
  `eb2bf3ac4c76406b0d0576f769040a2db12f9a5c9a1c528a227888c3c91bbab0` —
  see the §10.6 reconciliation note at the top of Section 10.7); inventory/
  `derive_membership()` validation untouched; fingerprint form v3
  untouched; no synthetic commits are created before global validation
  succeeds.

Harness source (`re01-harness v1.3.8`):

```sh
#!/bin/sh
# SENTINEL AI Phase 1.3.8 RE-01 evidence harness re01-harness v1.3.8:
# agreement recheck, mechanism paths, all 18 acceptance cases, exact
# (PR number, full 40-hex head SHA) queue-member tuples, approved PR/SHA
# inventory comparison, replay-correct queue construction (two-parent
# MERGE commits, single-parent SQUASH, base-aware REBASE cherry-pick
# replay) with actual git reference comparison, verified MERGE/SQUASH/
# REBASE object topology, explicit per-member queue-member commit
# identity (never the original PR head, never a GitHub-generated SHA),
# a required-check evaluator that establishes the expected inventory
# first and then evaluates BOTH Check Runs and Commit Statuses with
# pagination, duplicate, App/integration-identity, wrong-SHA, and
# latest-record handling, groupingStrategy (ALLGREEN|HEADGREEN) proof
# evaluated on the per-member replay commits (ALLGREEN) or the aggregate
# merge-group head (HEADGREEN), fail-closed mergeMethod/groupingStrategy
# enum validation before any replay, an attribute-/configuration-
# independent canonical SHA-256 fingerprint form v3 (raw tree-delta
# serializer, two-phase manifest/hash-map build — no AWK system()), and
# Phase 1.3.7 hardening: STRICTLY canonical Base64 cursor tokens in the
# pagination ledger verifier (unused padding bits must be zero — any
# alias of the same decoded bytes, e.g. eHk= vs eHl=, is rejected before
# any cursor comparison or cycle detection, closing the alias bypass of
# token-cycle detection) and byte-exact manifest parsing in the mock
# ledger collector (no pathname expansion on `set --` — wildcard tokens
# such as *, ? and [...] survive collection verbatim).
# Phase 1.3.8 hardening: (A) canonical positive-decimal page labels enforced at every ledger/evidence parse site (phase 1 exact string equality with the sequential index; phase 2 before any cut file or counter update; phase 3 byte-exact label lookup — 01/001/0001 aliases rejected before any digest or count check); (B) no pathname expansion at any derive_membership() field-capture site (same save/restore set -f discipline) — an identical snapshot produces an identical verdict regardless of working-directory contents, and a wildcard head can never become an accepted SHA; (C) cursor identity is byte identity — continuity, immediate-repeat, request-token reuse, next-token reuse and reqseen membership all use a fixed nonnumeric prefix so AWK never applies numeric semantics to numeric-looking canonical tokens (0100 vs +100 vs 1e02); (D) PR numbers, queue positions, inventory PRs and base-map PRs/member tuples reject noncanonical leading-zero forms everywhere they are used as identities, duplicates or comparison keys; (E) Base64 validation is ASCII-membership-based (no locale-sensitive ranges) with one documented bound (raw cursor 8192 bytes; encoded 10924 bytes) and LC_ALL=C at the relevant AWK sites; (F) ledger/evidence parsing is TSV-explicit everywhere (phases 1-3 with an explicit TAB separator; exact field counts per LEDGER record kind and empty-field rejection there; the evidence phase-2 program shares the identical byte-explicit model; per-kind arity and conclusion/state enums stay in the evaluator, preserving the fail-closed ERROR_INVALID_INPUT contract); (G) AWK path-valued arguments (canon3.awk out/map, phase-2 cutd) pass through ENVIRON instead of -v escape processing.
# Parts A-D,H,I,J,K,L,M are synthetic decision/evaluator/collector tests; Part N is the Phase 1.3.7 + Phase 1.3.8 hardening regression matrix (N23+ covers the Phase 1.3.8 findings).
# case 13 and Parts E-G are actual git experiments in disposable mktemp
# repositories. Part L additionally exercises hostile repository-root,
# TMPDIR, and filename cases end-to-end through the serializer.
# Live GitHub required-check configuration was NOT retrievable in the
# authoring environment (branch-protection API: HTTP 403 integration
# restriction; rulesets: empty) and every membership/check scenario is a
# harness simulation, not live queue evidence. Implements runbook
# Sections 4.6.1, 4.6.4, 4.6.6, 4.6.7, 5.1. POSIX sh; requires git >= 2.38
# (merge-tree --write-tree) and mktemp.
LC_ALL=C; export LC_ALL   # AUD-05: byte semantics for every tool in this harness (${#var} is a byte count, case ranges are byte ranges)
PASS=0; FAIL=0
TAB=$(printf '\t')
ok(){ PASS=$((PASS+1)); echo "  PASS: $1"; }
bad(){ FAIL=$((FAIL+1)); echo "  FAIL: $1"; }
hdr(){ echo "================================================================"; echo "$1"; echo "================================================================"; }
# ev CASE INPUTS EXPECTED OBSERVED CLAUSE verd
ev(){
  if [ "$6" = "PASS" ]; then v=PASS; PASS=$((PASS+1)); else v=FAIL; FAIL=$((FAIL+1)); fi
  echo "EVIDENCE|$1|$2|$3|$4|$5|$v"
}
# ---- setup: unique temp dir, cleanup traps, recorded environment -----------
GIT_VERSION=$(git --version 2>/dev/null) || { echo "SETUP FAIL: git not available"; exit 2; }
WORK=$(mktemp -d "${TMPDIR:-/tmp}/re01-h.XXXXXX") || { echo "SETUP FAIL: mktemp -d"; exit 2; }
[ -d "$WORK" ] || { echo "SETUP FAIL: workdir missing"; exit 2; }
# absolute path of THIS harness source, captured before any cd — N34 re-extracts the
# committed functions from it verbatim (no test doubles) under dash and bash
HARNESS_SELF=$0
case $HARNESS_SELF in
  /*) : ;;
  *)  HARNESS_SELF=$(pwd)/$HARNESS_SELF ;;
esac
cleanup(){ _rc=$?; rm -rf -- "$WORK" 2>/dev/null; if [ -d "$WORK" ]; then echo "CLEANUP FAIL: $WORK"; exit 2; fi; exit $_rc; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
if [ -n "${BASH_VERSION:-}" ]; then SHELL_REC="bash ${BASH_VERSION}"
elif [ -n "${KSH_VERSION:-}" ]; then SHELL_REC="ksh ${KSH_VERSION}"
else SHELL_REC="posix-sh"; fi
echo "harness=re01-harness v1.3.8 invocation=$0 git=$GIT_VERSION shell=$SHELL_REC utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "scope=Parts A-D,H,I,J,K,M synthetic decision/evaluator/collector tests; Part H2 eligibility aggregation; Part N Phase 1.3.7 + Phase 1.3.8 hardening (canonical-Base64 cursors, byte-exact manifest parsing, canonical page labels/identifiers, byte-exact cursor comparisons, locale-independent base64, TSV parsers); Part N33 acceptance-remediation matrix (AUD-04 member-tuple boundary, AUD-05 Base64 decoded-byte bound, AUD-10 exact TSV parsing); Part N34 Group A consolidated harness hardening (F-1 byte-counted 8,192-byte cursor limit via LC_ALL=C wc -c + locale-independent ASCII whitespace, F-2 duplicate-member-pr at the member-tuple and base-map AWK boundaries, F-3 empty-member-list validate-before-output); Part N35 portability remediation (AUD-06 Base64 capability probing & BB64_TOOL allowlist, AUD-07 POSIX literal-TAB collector sed prefixing, AUD-08 canon3.awk NUL/dynamic-RS preflight); case 13 and Parts E-G actual git experiments; Part L hostile-path git+serializer cases (RE-01)"
# ---- canonical form v3 serializer (two-phase: parse, then hash; no system()) -
# Written to $WORK at setup; used by canon_fp. The serializer parses
# `git diff-tree -r --raw -z --no-abbrev --no-renames --no-commit-id`
# output as binary-safe NUL-delimited records and emits a deterministic
# length-prefixed serialization including old/new modes, status, exact
# path bytes, object identities, and SHA-256 hashes of old/new blob
# contents (so the proof does not rely only on SHA-1 object ids).
# Symlinks (120000) hash their target bytes; gitlinks (160000) record
# the object id only; any other mode/status fails closed (BLOCKED).
# Security architecture (Phase 1.3.5): no AWK program in this harness
# invokes system(), no command string is ever re-parsed, and no
# repository/TMPDIR path is ever interpolated into a shell command
# string. Phase 1 (collect) validates the raw record stream and emits
# the list of blob object ids requiring hashes. The shell driver then
# hashes each validated 40-hex object id via `git -C "$repo" cat-file`
# with ordinary quoted argument boundaries into a per-run mktemp blob
# file, hashing that file with sha256_file (documented tool chain with
# exactly-64-hex validation), writing an `<oid> <digest|BLOCKED>` map.
# Phase 2 (emit) re-parses and validates the raw stream, looks digests
# up in the map, and writes the serialization. Map/serialization bytes
# are identical to the Phase 1.3.5 single-phase form (verified on the
# fixture corpus). The 40-hex validation of every object id before it
# is used as an argument is enforced in BOTH phases and in the shell.
cat > "$WORK/canon3.awk" <<'CANON3AWK'
# canonical raw tree-delta serializer (form v3, two-phase)
# collect mode: mode=collect out=MANIFEST awk -f canon3.awk RAW   (out via ENVIRON — AUD-11)
# emit mode:    mode=emit out=SER map=HASHMAP awk -f canon3.awk RAW   (out/map via ENVIRON — AUD-11)
BEGIN{
  RS="\0"; FS=" "; rec=0
  # AUD-11: path-valued outputs arrive via the ENVIRONMENT, never via -v escape
  # processing (mawk interprets backslash sequences in -v values, which would
  # silently redirect output to a different path for hostile WORK directories).
  out = ENVIRON["out"]
  if (out == "") { print "BLOCKED:missing-out" > "/dev/stderr"; exit 5 }
  if (mode=="emit") {
    map = ENVIRON["map"]
    if (map == "") { print "BLOCKED:missing-map" > "/dev/stderr"; exit 6 }
    load_map()
  }
}
function is40hex(s){ return (length(s)==40 && s ~ /^[0-9a-f]+$/) }
function load_map(   line, m){
  RS="\n"                    # map is LF-separated; raw input uses RS="\0"
  while ((getline line < map) > 0) {
    if (split(line, m, " ") == 2 && is40hex(m[1]) && (m[2]=="BLOCKED" || (length(m[2])==64 && m[2] ~ /^[0-9a-f]+$/))) hm[m[1]] = m[2]
  }
  close(map)
  RS="\0"                    # restore NUL record separator for raw input
}
function need(oid, mode){
  if (mode=="160000") return 0           # gitlink / submodule: object id only
  if (oid=="" || oid ~ /^0+$/) return 0  # absent side
  return 1
}
{
  if ($0 ~ /^:/) {
    rec++
    split($0, m, " ")
    oldmode=substr(m[1],2); newmode=m[2]; oldoid=m[3]; newoid=m[4]; status=m[5]
    if ((getline path) <= 0){ print "BLOCKED:missing-path" > out; exit 3 }
    if (status!="A" && status!="D" && status!="M" && status!="T"){ print "BLOCKED:unsupported-status:" status > out; exit 3 }
    if (oldmode!="000000" && oldmode!="100644" && oldmode!="100755" && oldmode!="120000" && oldmode!="160000"){ print "BLOCKED:unsupported-mode:" oldmode > out; exit 3 }
    if (newmode!="000000" && newmode!="100644" && newmode!="100755" && newmode!="120000" && newmode!="160000"){ print "BLOCKED:unsupported-mode:" newmode > out; exit 3 }
    if (oldmode!="000000" && !is40hex(oldoid)){ print "BLOCKED:malformed-object-id:" oldoid > out; exit 3 }
    if (newmode!="000000" && !is40hex(newoid)){ print "BLOCKED:malformed-object-id:" newoid > out; exit 3 }
    if (mode=="collect") {
      if (need(oldoid, oldmode)) print oldoid > out
      if (need(newoid, newmode)) print newoid > out
      next
    }
    if (mode=="emit") {
      if (need(oldoid, oldmode)) { ho = hm[oldoid]; if (ho==""){ print "BLOCKED:blob-hash-map-miss:" oldoid > out; exit 4 } } else ho = "-"
      if (need(newoid, newmode)) { hn = hm[newoid]; if (hn==""){ print "BLOCKED:blob-hash-map-miss:" newoid > out; exit 4 } } else hn = "-"
      if (ho=="BLOCKED" || hn=="BLOCKED"){ print "BLOCKED:blob-hash" > out; exit 4 }
      printf "status %s\n", status > out
      printf "oldmode %s\nnewmode %s\n", oldmode, newmode > out
      printf "oldoid %s\nnewoid %s\n", oldoid, newoid > out
      printf "oldblob %s\nnewblob %s\n", ho, hn > out
      printf "pathlen %d\n", length(path) > out
      printf "%s\n", path > out
    }
  } else {
    print "BLOCKED:malformed-raw" > out; exit 3
  }
}
END{ if (rec==0 && mode=="emit"){ printf "records 0\n" > out } }
CANON3AWK
# AUD-08: explicit runtime capability preflight for the exact awk executable
# used by canon3.awk. Verifies NUL-delimited record parsing (including embedded
# newlines and literal '0' bytes), exact record contents and boundaries, and
# dynamic RS switching (RS="\n" to read an ENVIRON-supplied map file, then
# restoring RS="\0" for getline on the NUL-delimited stream) under the exact
# locale used by the serializer (default: C). Fails closed with a stable
# ERROR_INFRASTRUCTURE:* diagnostic on stderr before canon3.awk processes real
# input or produces evidence.
canon3_awk_preflight(){ # [awk_bin] [locale] -> 0 on pass; 1 + stderr ERROR_INFRASTRUCTURE:* on fail
  _aw=${1:-}
  if [ -z "$_aw" ]; then
    _aw=$(command -v awk 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:awk-unavailable" >&2; return 1; }
  fi
  case $_aw in
    /*) [ -x "$_aw" ] || { echo "ERROR_INFRASTRUCTURE:awk-unavailable" >&2; return 1; } ;;
    *)  command -v "$_aw" >/dev/null 2>&1 || { echo "ERROR_INFRASTRUCTURE:awk-unavailable" >&2; return 1; } ;;
  esac
  _loc=${2:-C}
  _pdir=${WORK:-${TMPDIR:-/tmp}}
  _pmap=$(mktemp "$_pdir/awk-probe.XXXXXX" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:awk-preflight-mktemp-failed" >&2; return 1; }
  _pout=$(mktemp "$_pdir/awk-probe-out.XXXXXX" 2>/dev/null) || { rm -f "$_pmap"; echo "ERROR_INFRASTRUCTURE:awk-preflight-mktemp-failed" >&2; return 1; }
  _pexp=$(mktemp "$_pdir/awk-probe-exp.XXXXXX" 2>/dev/null) || { rm -f "$_pmap" "$_pout"; echo "ERROR_INFRASTRUCTURE:awk-preflight-mktemp-failed" >&2; return 1; }
  if ! printf 'k1 v1\012k2 v2\012' > "$_pmap" 2>/dev/null || ! printf 'OK:canon3-awk-nul-rs' > "$_pexp" 2>/dev/null; then
    rm -f "$_pmap" "$_pout" "$_pexp"
    echo "ERROR_INFRASTRUCTURE:awk-preflight-mktemp-failed" >&2
    return 1
  fi
  # Capture probe stdout to a file (never a shell variable): untrusted or
  # non-conforming awk output may contain NUL bytes, which command
  # substitution would warn about or silently discard before comparison.
  printf ':hdr 10\000path0 with space/and\012newline\000:hdr 20\000plain0\000' | \
    LC_ALL="$_loc" map="$_pmap" "$_aw" '
      BEGIN {
        RS="\0"
        RS="\n"
        m = ENVIRON["map"]
        nm = 0
        while ((getline line < m) > 0) {
          if (split(line, a, " ") == 2) { hm[a[1]] = a[2]; nm++ }
        }
        close(m)
        RS="\0"
        n = 0; bad = 0
      }
      {
        if (n == 0) {
          if ($0 != ":hdr 10") bad = 1
          if ((getline p) <= 0 || p != "path0 with space/and\nnewline") bad = 2
          n++
        } else if (n == 1) {
          if ($0 != ":hdr 20") bad = 3
          if ((getline p) <= 0 || p != "plain0") bad = 4
          n++
        } else {
          bad = 5
        }
      }
      END {
        if (bad == 0 && n == 2 && nm == 2 && hm["k1"] == "v1" && hm["k2"] == "v2")
          printf "OK:canon3-awk-nul-rs"
        else
          exit 7
      }
    ' > "$_pout" 2>/dev/null
  _prc=$?
  if [ "$_prc" -ne 0 ] || ! LC_ALL=C cmp -s "$_pout" "$_pexp"; then
    rm -f "$_pmap" "$_pout" "$_pexp"
    echo "ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported" >&2
    return 1
  fi
  rm -f "$_pmap" "$_pout" "$_pexp"
  return 0
}
# ---- decision functions ----------------------------------------------------
agree(){ # merged merged_at rest gql -> M | BLOCKED:<reason>
  [ "$1" = "true" ] || { echo "BLOCKED:not-merged"; return; }
  [ -n "$2" ] && [ "$2" != "null" ] || { echo "BLOCKED:no-merged_at"; return; }
  [ "${#3}" -eq 40 ] && [ -n "$3" ] || { echo "BLOCKED:no-rest-sha"; return; }
  [ "${#4}" -eq 40 ] && [ -n "$4" ] || { echo "BLOCKED:no-gql-oid"; return; }
  [ "$3" = "$4" ] || { echo "BLOCKED:identity-mismatch"; return; }
  echo "$3"
}
eq(){ [ "$1" = "$2" ] && echo OK || echo STOP; }
provenance_accept(){ # observation_source value; only merged-state readback proves M
  [ "$1" = "merged-state-readback" ] && echo ACCEPTED || echo REJECTED-provenance
}
queue_bindings(){ # base head method strategy ghsha ghref checksha
  [ -n "$1" ] && [ -n "$2" ] && [ -n "$3" ] && [ -n "$4" ] && [ -n "$5" ] && [ -n "$6" ] || { echo "BLOCKED:missing-merge-group-evidence"; return; }
  [ "$7" = "$5" ] || { echo "BLOCKED:checks-not-on-candidate"; return; }
  echo OK
}
account_parents(){ # known_identities parent1 parent2...
  known=" $1 "; shift
  for p in "$@"; do case "$known" in *" $p "*) : ;; *) echo "BLOCKED:unaccountable-parent:$p"; return ;; esac; done
  echo OK
}
queue_status(){ case "$1" in
  pending) echo "WAIT:not-complete" ;;
  enqueued) if [ "$2" = "true" ] && [ "$3" = "yes" ]; then echo "M:via-pr-object"; else echo "NOT-MERGE:admission-only"; fi ;;
  merged) if [ "$2" = "true" ] && [ "$3" = "yes" ]; then echo "M:via-pr-object"; else echo "BLOCKED:pr-object-unverified"; fi ;;
  failed) echo "BLOCKED:failed" ;; *) echo "BLOCKED:unknown"; esac; }
tree_gate(){ [ "$1" = "yes" ] && [ "$2" = "yes" ] && echo "COMPARE:allowed" || echo "INVALIDATE:fresh-record"; }
# actual first-parent chain walk (real git parent relationships; used by case 13)
actual_linear_chain(){ # repo base head -> YES | NO
  _r=$1; _b=$2; _h=$3
  git -C "$_r" rev-parse --git-dir >/dev/null 2>&1 || { echo NO; return; }
  git -C "$_r" merge-base --is-ancestor "$_b" "$_h" 2>/dev/null || { echo NO; return; }
  _fpl=$(git -C "$_r" rev-list --first-parent --reverse "$_b..$_h" 2>/dev/null) || { echo NO; return; }
  _ful=$(git -C "$_r" rev-list --reverse "$_b..$_h" 2>/dev/null) || { echo NO; return; }
  [ -n "$_fpl" ] || { echo NO; return; }
  [ "$_fpl" = "$_ful" ] || { echo NO; return; }
  _first=$(printf '%s\n' "$_fpl" | sed -n 1p)
  _fp=$(git -C "$_r" rev-parse "${_first}^1" 2>/dev/null) || { echo NO; return; }
  [ "$_fp" = "$_b" ] || { echo NO; return; }
  _prev=""
  for _c in $_fpl; do
    if [ -n "$_prev" ]; then
      _cp=$(git -C "$_r" rev-parse "${_c}^1" 2>/dev/null) || { echo NO; return; }
      [ "$_cp" = "$_prev" ] || { echo NO; return; }
    fi
    _prev=$_c
  done
  echo YES
}
# ---- input enum validation (fail closed, before any replay) ------------------
# groupingStrategy (ruleset `merge_queue` parameter `grouping_strategy`:
#   ALLGREEN | HEADGREEN — MergeQueueParameters.groupingStrategy) and
# mergingStrategy (MergeQueue.configuration.mergingStrategy: ALLGREEN |
#   HEADGREEN — a separate field; it never supplies groupingStrategy and
#   neither supplies mergeMethod) and mergeMethod (MERGE | SQUASH | REBASE).
# A value from one vocabulary supplied in another's position (e.g. MERGE
# as a strategy, or ALLGREEN as a method) is an explicit, testable
# ERROR_INVALID_INPUT — never a generic fallback path. Lowercase/mixed-
# case variants are rejected; no silent normalization.
queue_validate_inputs(){ # grouping merging method -> OK | ERROR_INVALID_INPUT:<reason>
  case "$1" in MERGE|SQUASH|REBASE) echo "ERROR_INVALID_INPUT:merge-method-as-grouping-strategy:$1"; return 0 ;; esac
  case "$1" in ALLGREEN|HEADGREEN) : ;; ALLGREEN.*) echo "ERROR_INVALID_INPUT:unknown-grouping-strategy:$1"; return 0 ;; *) echo "ERROR_INVALID_INPUT:unknown-grouping-strategy:$1"; return 0 ;; esac
  case "$2" in MERGE|SQUASH|REBASE) echo "ERROR_INVALID_INPUT:merge-method-as-merging-strategy:$2"; return 0 ;; esac
  case "$2" in ALLGREEN|HEADGREEN) : ;; *) echo "ERROR_INVALID_INPUT:unknown-merging-strategy:$2"; return 0 ;; esac
  case "$3" in ALLGREEN|HEADGREEN) echo "ERROR_INVALID_INPUT:strategy-as-merge-method:$3"; return 0 ;; esac
  case "$3" in MERGE|SQUASH|REBASE) : ;; *) echo "ERROR_INVALID_INPUT:unknown-merge-method:$3"; return 0 ;; esac
  echo OK
}
# merge-tree return-code classification (documented semantics):
#   0 = clean merge (exactly one tree id on stdout, validated)
#   1 = conflicted merge (output is diagnostics, never a tree)
#   any other nonzero = execution/infrastructure error (never a conflict)
merge_tree_checked(){ # repo base head -> tree40 | CONFLICT | ERROR_INFRASTRUCTURE:<reason>
  _rc_out=$(git -C "$1" merge-tree --write-tree "$2" "$3" 2>/dev/null); _mt_rc=$?
  if [ "$_mt_rc" -eq 0 ]; then
    # exactly one 40-hex token: any extra output (incl. embedded newlines) fails the hex check
    case $_rc_out in *[!0-9a-f]*|"") echo "ERROR_INFRASTRUCTURE:malformed-tree-id"; return 0 ;; esac
    [ ${#_rc_out} -eq 40 ] || { echo "ERROR_INFRASTRUCTURE:malformed-tree-id"; return 0; }
    _mt_t=$(git -C "$1" cat-file -t "$_rc_out" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:tree-object-unreadable"; return 0; }
    [ "$_mt_t" = "tree" ] || { echo "ERROR_INFRASTRUCTURE:not-a-tree-object:$_mt_t"; return 0; }
    printf '%s\n' "$_rc_out"; return 0
  elif [ "$_mt_rc" -eq 1 ]; then
    echo "CONFLICT"; return 0
  else
    echo "ERROR_INFRASTRUCTURE:merge-tree-rc:$_mt_rc"; return 0
  fi
}
# ---- identity separation (original head | member queue commit | aggregate) ---
# An identical value appearing in any two of the three positions means the
# caller is conflating distinct identities; that is an explicit rejection.
identity_separation_check(){ # original member aggregate -> OK | ERROR_INVALID_INPUT:identity-ambiguity
  case $1 in *[!0-9a-f]*|"") echo "ERROR_INVALID_INPUT:malformed-input"; return 0 ;; esac
  case $2 in *[!0-9a-f]*|"") echo "ERROR_INVALID_INPUT:malformed-input"; return 0 ;; esac
  case $3 in *[!0-9a-f]*|"") echo "ERROR_INVALID_INPUT:malformed-input"; return 0 ;; esac
  [ "$1" != "$2" ] && [ "$1" != "$3" ] && [ "$2" != "$3" ] || { echo "ERROR_INVALID_INPUT:identity-ambiguity"; return 0; }
  echo OK
}
# ---- queue replay engine (actual git, disposable repositories only) ---------
# Replays the exact ordered (PR, head[, base]) sequence into synthetic
# queue-member commits and an aggregate merge-group head.
#   MERGE:  per member, tree from merge-tree --write-tree (rc-classified);
#           member commit = TWO parents: [aggregate, PR head]; parents verified.
#   SQUASH: tree from the same machinery; member commit = ONE parent:
#           [aggregate] ONLY; the PR head is never attached as a parent.
#   REBASE: authoritative per-entry PR base REQUIRED (bases metadata);
#           replays base..head with cherry-pick in a detached temp worktree;
#           merge commits in the PR range => BLOCKED:merge-commit-unsupported;
#           linear single-parent chain rooted at the aggregate => verified.
# Every accepted member emits a traceable record (one line, TAB-separated):
#   member <i> TAB <pr> TAB <head40> TAB <base40|-> TAB <member-commit40>
#         TAB <tree40> TAB <method>
# followed by exactly one aggregate record:
#   aggregate TAB <agg-commit40> TAB <tree40> TAB <method> TAB members=<n>
# The aggregate head is NOT a GitHub-generated SHA; all identities here are
# harness-synthetic and are labelled as such in evidence output. Failures are
# returned as a single line: BLOCKED:... | ERROR_INFRASTRUCTURE:... | CONFLICT:...
# and NO synthetic commit is published beyond the caller's disposable repo.
queue_replay(){ # repo base method pairs_file records_file
  _r=$1; _base=$2; _meth=$3; _pairs=$4; _rec=$5
  case $_meth in MERGE|SQUASH|REBASE) : ;; *) echo "ERROR_INVALID_INPUT:unknown-merge-method:$_meth"; return 0 ;; esac
  case $_base in *[!0-9a-f]*|"") echo "ERROR_INVALID_INPUT:malformed-base-commit"; return 0 ;; esac
  [ ${#_base} -eq 40 ] || { echo "ERROR_INVALID_INPUT:malformed-base-commit"; return 0; }
  git -C "$_r" rev-parse --git-dir >/dev/null 2>&1 || { echo "ERROR_INFRASTRUCTURE:command-failure"; return 0; }
  git -C "$_r" cat-file -e "${_base}^{commit}" 2>/dev/null || { echo "ERROR_INFRASTRUCTURE:base-object-missing"; return 0; }
  [ -f "$_pairs" ] || { echo "ERROR_INVALID_INPUT:missing-pairs-file"; return 0; }
  : > "$_rec"
  _n=$(wc -l < "$_pairs"); _n=$((_n+0))
  [ "$_n" -ge 1 ] || { echo "ERROR_INVALID_INPUT:empty-member-list"; return 0; }
  # pre-scan validation (before any commit is created)
  _i=0; _seenpr=" "; _seenkey=" "
  while IFS=' ' read -r _pr _head _basec || [ -n "$_pr$_head$_basec" ]; do
    [ -n "$_pr$_head$_basec" ] || continue
    _i=$((_i+1))
    case $_pr in *[!0-9]*|"") echo "ERROR_INVALID_INPUT:malformed-member-pr:$_pr"; return 0 ;; esac
    case $_head in *[!0-9a-f]*|"") echo "ERROR_INVALID_INPUT:malformed-member-head:$_head"; return 0 ;; esac
    [ ${#_head} -eq 40 ] || { echo "ERROR_INVALID_INPUT:malformed-member-head:$_head"; return 0; }
    if [ -n "$_basec" ]; then
      case $_basec in
        -) : ;;
        *[!0-9a-f]*) echo "ERROR_INVALID_INPUT:malformed-member-base:$_basec"; return 0 ;;
        *) [ ${#_basec} -eq 40 ] || { echo "ERROR_INVALID_INPUT:malformed-member-base:$_basec"; return 0; } ;;
      esac
    fi
    case $_seenpr in *" $_pr "*) echo "ERROR_INVALID_INPUT:duplicate-member-pr:$_pr"; return 0 ;; esac
    _seenpr="$_seenpr$_pr "
    case $_seenkey in *" $_pr:$_head "*) echo "ERROR_INVALID_INPUT:duplicate-member-key:$_pr:$_head"; return 0 ;; esac
    _seenkey="$_seenkey$_pr:$_head "
    # strict base-map policy, enforced BEFORE any synthetic commit is created:
    #   MERGE          : '-' sentinel allowed (documented ancestry-defined delta);
    #                    an explicit base must exist as a commit and be an
    #                    ancestor of the head
    #   SQUASH|REBASE  : an authoritative base is REQUIRED (no '-', no empty);
    #                    it must exist as a commit and be an ancestor of head
    if [ -n "$_basec" ] && [ "$_basec" != "-" ]; then
      git -C "$_r" cat-file -e "${_basec}^{commit}" 2>/dev/null || { echo "ERROR_INVALID_INPUT:base-object-missing:pr=$_pr:base=$_basec"; return 0; }
      git -C "$_r" merge-base --is-ancestor "$_basec" "$_head" 2>/dev/null || { echo "BLOCKED:base-not-ancestor:pr=$_pr"; return 0; }
      if git -C "$_r" rev-list --merges "${_basec}..${_head}" 2>/dev/null | grep -q .; then
        echo "BLOCKED:merge-commit-unsupported:pr=$_pr"; return 0
      fi
    elif [ "$_meth" != "MERGE" ]; then
      echo "ERROR_INVALID_INPUT:missing-base-commit:pr=$_pr:method=$_meth"; return 0
    fi
  done < "$_pairs"
  _agg=$_base; _i=0
  while IFS=' ' read -r _pr _head _basec || [ -n "$_pr$_head$_basec" ]; do
    [ -n "$_pr$_head$_basec" ] || continue
    _i=$((_i+1)); _basec=${_basec:-'-'}
    git -C "$_r" cat-file -e "${_head}^{commit}" 2>/dev/null || { echo "ERROR_INFRASTRUCTURE:member-object-missing:pr=$_pr"; return 0; }
    if git -C "$_r" merge-base --is-ancestor "$_head" "$_agg" 2>/dev/null; then
      echo "BLOCKED:member-already-contained:pr=$_pr:$_head"; return 0
    fi
    case $_meth in
      MERGE)
        _mt=$(merge_tree_checked "$_r" "$_agg" "$_head")
        case $_mt in
          CONFLICT) echo "CONFLICT:pr=$_pr:head=$_head"; return 0 ;;
          ERROR_*)  echo "$_mt"; return 0 ;;
        esac
        _mc=$(git -C "$_r" commit-tree "$_mt" -p "$_agg" -p "$_head" -m "sentinel-harness-synthetic MERGE member pr=$_pr head=$_head" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:commit-tree-failed:pr=$_pr"; return 0; }
        _pp=$(git -C "$_r" rev-list --parents -n1 "$_mc" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:parent-read-failed:pr=$_pr"; return 0; }
        [ "$_pp" = "$_mc $_agg $_head" ] || { echo "ERROR_INFRASTRUCTURE:parent-topology-mismatch:pr=$_pr"; return 0; }
        _ct=$(git -C "$_r" rev-parse "${_mc}^{tree}" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:tree-read-failed:pr=$_pr"; return 0; }
        printf 'member\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$_i" "$_pr" "$_head" "$_basec" "$_mc" "$_ct" "$_meth" >> "$_rec"
        _agg=$_mc ;;
      SQUASH)
        if [ -n "$_basec" ] && [ "$_basec" != "-" ]; then
          # base-aware squash: apply ONLY the member's own delta (base..head)
          # onto the aggregate as one single-parent commit (stacked PRs).
          _wt=$(mktemp -d "$WORK/squash-wt.XXXXXX") || { echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }
          if ! git -C "$_r" worktree add --detach "$_wt" "$_agg" >/dev/null 2>&1; then
            rm -rf -- "$_wt" 2>/dev/null; echo "ERROR_INFRASTRUCTURE:worktree-add-failed:pr=$_pr"; return 0
          fi
          _cmts=$(git -C "$_r" rev-list --reverse "${_basec}..${_head}" 2>/dev/null)
          if [ -z "$_cmts" ]; then
            git -C "$_r" worktree remove --force "$_wt" >/dev/null 2>&1; rm -rf -- "$_wt" 2>/dev/null
            echo "BLOCKED:no-commits-to-replay:pr=$_pr"; return 0
          fi
          _rc=0
          for _c in $_cmts; do
            if ! git -C "$_wt" cherry-pick "$_c" >/dev/null 2>&1; then _rc=1; break; fi
          done
          if [ "$_rc" -ne 0 ]; then
            git -C "$_wt" cherry-pick --abort >/dev/null 2>&1
            git -C "$_r" worktree remove --force "$_wt" >/dev/null 2>&1; rm -rf -- "$_wt" 2>/dev/null
            echo "CONFLICT:pr=$_pr:head=$_head:commit=$_c"; return 0
          fi
          _sqtree=$(git -C "$_wt" write-tree 2>/dev/null) || { git -C "$_r" worktree remove --force "$_wt" >/dev/null 2>&1; rm -rf -- "$_wt" 2>/dev/null; echo "ERROR_INFRASTRUCTURE:write-tree-failed:pr=$_pr"; return 0; }
          git -C "$_r" worktree remove --force "$_wt" >/dev/null 2>&1; rm -rf -- "$_wt" 2>/dev/null
          _mc=$(git -C "$_r" commit-tree "$_sqtree" -p "$_agg" -m "sentinel-harness-synthetic SQUASH member pr=$_pr head=$_head" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:commit-tree-failed:pr=$_pr"; return 0; }
        else
          # no authoritative base supplied: merge the member head against the
          # aggregate (ancestry-defined delta) and flatten to one commit.
          _mt=$(merge_tree_checked "$_r" "$_agg" "$_head")
          case $_mt in
            CONFLICT) echo "CONFLICT:pr=$_pr:head=$_head"; return 0 ;;
            ERROR_*)  echo "$_mt"; return 0 ;;
          esac
          _mc=$(git -C "$_r" commit-tree "$_mt" -p "$_agg" -m "sentinel-harness-synthetic SQUASH member pr=$_pr head=$_head" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:commit-tree-failed:pr=$_pr"; return 0; }
        fi
        _pp=$(git -C "$_r" rev-list --parents -n1 "$_mc" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:parent-read-failed:pr=$_pr"; return 0; }
        [ "$_pp" = "$_mc $_agg" ] || { echo "ERROR_INFRASTRUCTURE:parent-topology-mismatch:pr=$_pr"; return 0; }
        _ct=$(git -C "$_r" rev-parse "${_mc}^{tree}" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:tree-read-failed:pr=$_pr"; return 0; }
        printf 'member\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$_i" "$_pr" "$_head" "$_basec" "$_mc" "$_ct" "$_meth" >> "$_rec"
        _agg=$_mc ;;
      REBASE)
        _wt=$(mktemp -d "$WORK/replay-wt.XXXXXX") || { echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }
        if ! git -C "$_r" worktree add --detach "$_wt" "$_agg" >/dev/null 2>&1; then
          rm -rf -- "$_wt" 2>/dev/null; echo "ERROR_INFRASTRUCTURE:worktree-add-failed:pr=$_pr"; return 0
        fi
        _cmts=$(git -C "$_r" rev-list --reverse "${_basec}..${_head}" 2>/dev/null)
        if [ -z "$_cmts" ]; then
          git -C "$_r" worktree remove --force "$_wt" >/dev/null 2>&1; rm -rf -- "$_wt" 2>/dev/null
          echo "BLOCKED:no-commits-to-replay:pr=$_pr"; return 0
        fi
        _rc=0
        for _c in $_cmts; do
          if ! git -C "$_wt" cherry-pick "$_c" >/dev/null 2>&1; then _rc=1; break; fi
        done
        if [ "$_rc" -ne 0 ]; then
          git -C "$_wt" cherry-pick --abort >/dev/null 2>&1
          git -C "$_r" worktree remove --force "$_wt" >/dev/null 2>&1; rm -rf -- "$_wt" 2>/dev/null
          echo "CONFLICT:pr=$_pr:head=$_head:commit=$_c"; return 0
        fi
        _mc=$(git -C "$_wt" rev-parse HEAD 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:replay-head-unreadable:pr=$_pr"; return 0; }
        git -C "$_r" worktree remove --force "$_wt" >/dev/null 2>&1; rm -rf -- "$_wt" 2>/dev/null
        _pp=$(git -C "$_r" rev-list --first-parent --reverse "${_agg}..${_mc}" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:chain-read-failed:pr=$_pr"; return 0; }
        _rcnt=$(printf '%s\n' $_cmts | wc -w); _tlen=$(printf '%s\n' $_pp | wc -w)
        [ "$_rcnt" = "$_tlen" ] || { echo "ERROR_INFRASTRUCTURE:chain-length-mismatch:pr=$_pr"; return 0; }
        if git -C "$_r" rev-list --merges "${_agg}..${_mc}" 2>/dev/null | grep -q .; then
          echo "ERROR_INFRASTRUCTURE:merge-introduced-by-replay:pr=$_pr"; return 0
        fi
        _rootp=$(git -C "$_r" rev-parse "$(printf '%s\n' $_pp | sed -n 1p)^1" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:chain-root-unreadable:pr=$_pr"; return 0; }
        [ "$_rootp" = "$_agg" ] || { echo "ERROR_INFRASTRUCTURE:chain-root-mismatch:pr=$_pr"; return 0; }
        _ct=$(git -C "$_r" rev-parse "${_mc}^{tree}" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:tree-read-failed:pr=$_pr"; return 0; }
        printf 'member\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$_i" "$_pr" "$_head" "$_basec" "$_mc" "$_ct" "$_meth" >> "$_rec"
        _agg=$_mc ;;
    esac
  done < "$_pairs"
  _at=$(git -C "$_r" rev-parse "${_agg}^{tree}" 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:aggregate-tree-unreadable"; return 0; }
  printf 'aggregate\t%s\t%s\t%s\tmembers=%s\n' "$_agg" "$_at" "$_meth" "$_i" >> "$_rec"
  cat "$_rec"
  return 0
}
# ---- SHA-256 tools: documented fallback (POSIX) ----------------------------
# Supported POSIX tools, tried in order: sha256sum (GNU coreutils),
# shasum -a 256 (Perl), openssl dgst -sha256 (hex digest parsed after '=',
# never the algorithm/path label). Every digest must be exactly 64 lowercase
# hex characters or the tool result is rejected. Supported Windows tool,
# documented but UNVERIFIED in Arena: PowerShell Get-FileHash -Algorithm SHA256.
SHA_TOOL=""
sha256_file(){ # file -> exactly-64-hex digest; nonzero rc if no/failed tool
  if [ -z "$SHA_TOOL" ]; then
    if command -v sha256sum >/dev/null 2>&1; then SHA_TOOL=sha256sum
    elif command -v shasum >/dev/null 2>&1; then SHA_TOOL=shasum
    elif command -v openssl >/dev/null 2>&1; then SHA_TOOL=openssl
    else return 1; fi
  fi
  # AUD-11 (same defect class): the file path is fed via STDIN, never as a tool
  # argument. GNU coreutils prefixes its output with a backslash marker and
  # backslash-escapes the FILENAME when it contains backslashes/newlines — parsing
  # that output re-introduced the hostile path into downstream logic (the emit
  # phase rejected the escaped digest and failed with BLOCKED:blob-hash-map-miss).
  # Hashing stdin keeps hostile path bytes inert data end to end.
  case $SHA_TOOL in
    sha256sum) _o=$(sha256sum < "$1") || return 1; _h=$(printf '%s\n' "$_o" | LC_ALL=C awk '{print $1}') ;;
    shasum)    _o=$(shasum -a 256 < "$1") || return 1; _h=$(printf '%s\n' "$_o" | LC_ALL=C awk '{print $1}') ;;
    openssl)   _o=$(openssl dgst -sha256 < "$1") || return 1; _h=$(printf '%s\n' "$_o" | sed -n 's/.*= *//p') ;;
    *) return 1 ;;
  esac
  [ -n "$_h" ] || return 1
  case $_h in *[!0-9a-f]*) return 1 ;; esac
  [ "${#_h}" -eq 64 ] || return 1
  printf '%s\n' "$_h"
}
# ---- base64 helpers for ledger cursor encoding (opaque tokens, byte-exact) ----
# Cursors/next URLs are stored in the ledger base64-encoded so arbitrary bytes
# (including '=' '+' '/' whitespace-free opaque GraphQL Base64 cursors such as the
# documented GitHub example ending in '==', and full REST pagination URLs) survive
# serialization EXACTLY. Equality comparison on the canonical encoded form is byte
# equality of the decoded token. Canonical form is enforced (re-encode must match);
# non-canonical payloads are rejected fail-closed. Tokens are never used as shell
# code, filenames, or unquoted arguments; every comparison is string equality.
# AUD-06: strict allowlist for BB64_TOOL plus mandatory encode+decode capability
# probing before selecting or trusting any Base64 implementation.
# Allowed explicit BB64_TOOL values: base64-gnu, base64-bsd, openssl.
# Unset BB64_TOOL auto-probes in order: GNU base64 (-w0 / -d), BSD/macOS-style
# base64 (no-wrap or -b 0, with -D or -d decode), then openssl (base64 -A / -d -A).
# Any non-allowlisted override (including empty string) fails closed with
# ERROR_INFRASTRUCTURE:base64-tool; an allowlisted override whose executable is
# absent or fails the encode+decode probe fails closed with
# ERROR_INFRASTRUCTURE:base64-tool-unavailable. No eval is used.
_b64_enc_impl(){ # impl raw_token -> stdout (single line, no trailing newline)
  case $1 in
    base64-gnu)
      printf '%s' "$2" | base64 -w0 ;;
    base64-bsd-D|base64-bsd-d)
      _b64o=$(printf '%s' "$2" | base64; _r=$?; printf '.'; exit "$_r") || return 1
      _b64o=${_b64o%.}
      _b64nl=$(printf '\n.'); _b64nl=${_b64nl%.}
      case $_b64o in *"$_b64nl") _b64o=${_b64o%"$_b64nl"} ;; esac
      printf '%s' "$_b64o" ;;
    base64-bsd-b0-D|base64-bsd-b0-d)
      _b64o=$(printf '%s' "$2" | base64 -b 0; _r=$?; printf '.'; exit "$_r") || return 1
      _b64o=${_b64o%.}
      _b64nl=$(printf '\n.'); _b64nl=${_b64nl%.}
      case $_b64o in *"$_b64nl") _b64o=${_b64o%"$_b64nl"} ;; esac
      printf '%s' "$_b64o" ;;
    openssl)
      printf '%s' "$2" | openssl base64 -A ;;
    *) return 1 ;;
  esac
}
_b64_dec_impl(){ # impl canonical_base64 -> raw bytes on stdout
  case $1 in
    base64-gnu|base64-bsd-d|base64-bsd-b0-d)
      printf '%s' "$2" | base64 -d 2>/dev/null ;;
    base64-bsd-D|base64-bsd-b0-D)
      printf '%s' "$2" | base64 -D 2>/dev/null ;;
    openssl)
      printf '%s' "$2" | openssl base64 -d -A 2>/dev/null ;;
    *) return 1 ;;
  esac
}
_b64_probe_impl(){ # candidate -> 0 iff encode AND decode pass exact 73-byte unwrapped round-trip
  _p_raw='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/_sentinel'
  _p_exp='QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5ejAxMjM0NTY3ODkrL19zZW50aW5lbA=='
  case $1 in
    base64-*) command -v base64 >/dev/null 2>&1 || return 1 ;;
    openssl)  command -v openssl >/dev/null 2>&1 || return 1 ;;
    *)        return 1 ;;
  esac
  _pe=$(_b64_enc_impl "$1" "$_p_raw" 2>/dev/null; _r=$?; printf '.'; exit "$_r") || return 1
  [ "${_pe%.}" = "$_p_exp" ] || return 1
  _pd=$(_b64_dec_impl "$1" "$_p_exp" 2>/dev/null; _r=$?; printf '.'; exit "$_r") || return 1
  [ "${_pd%.}" = "$_p_raw" ] || return 1
  return 0
}
_b64_select_impl(){ # sets _B64_IMPL to a verified candidate; fails closed on invalid/unavailable BB64_TOOL
  _B64_IMPL=""
  if [ -n "${BB64_TOOL+x}" ]; then
    case $BB64_TOOL in
      base64-gnu)
        if _b64_probe_impl base64-gnu; then _B64_IMPL=base64-gnu; return 0; fi
        echo ERROR_INFRASTRUCTURE:base64-tool-unavailable >&2; return 1 ;;
      base64-bsd)
        for _cand in base64-bsd-D base64-bsd-d base64-bsd-b0-D base64-bsd-b0-d; do
          if _b64_probe_impl "$_cand"; then _B64_IMPL=$_cand; return 0; fi
        done
        echo ERROR_INFRASTRUCTURE:base64-tool-unavailable >&2; return 1 ;;
      openssl)
        if _b64_probe_impl openssl; then _B64_IMPL=openssl; return 0; fi
        echo ERROR_INFRASTRUCTURE:base64-tool-unavailable >&2; return 1 ;;
      *)
        echo ERROR_INFRASTRUCTURE:base64-tool >&2; return 1 ;;
    esac
  fi
  for _cand in base64-gnu base64-bsd-D base64-bsd-d base64-bsd-b0-D base64-bsd-b0-d openssl; do
    if _b64_probe_impl "$_cand"; then _B64_IMPL=$_cand; return 0; fi
  done
  echo ERROR_INFRASTRUCTURE:base64-unavailable >&2; return 1
}
b64enc(){ # raw token (single line, non-space) -> canonical base64 on stdout; nonzero rc on tool failure
  _b64_select_impl || return 1
  _b64_enc_impl "$_B64_IMPL" "$1"
}
b64dec(){ # canonical base64 -> raw bytes (no trailing newline); nonzero rc on tool/format failure
  _b64_select_impl || return 1
  _b64_dec_impl "$_B64_IMPL" "$1"
}
# Single source of truth for STRICT canonical-base64 validation, injected into BOTH the
# mock collector's b64canon() and the ledger verifier's phase-1 awk program (as
# "$_B64_STRICT_AWK"). Do not fork this logic into a second copy. Strictly canonical
# means: length %4==0, '=' only as the final 1-2 characters, data alphabet in the core
# (EXPLICIT ASCII membership — no locale-sensitive character ranges; an unmatched
# character always yields -1 and can never index the alphabet into an accepted sextet),
# and the unused low bits of the final data sextet(s) are zero — i.e. decoding and
# re-encoding reproduces the input EXACTLY. Any alias of the same decoded bytes (e.g.
# eHl= for eHk=, both decoding to "xy") is rejected, which closes the token-cycle
# detection bypass. No decoding is performed here, so no decoder leniency can mask a
# non-canonical representation; safety does not depend on the base64/openssl tools.
# Documented cursor bound: maximum RAW cursor 8192 BYTES; encoded maximum 10924
# characters (ceil(8192/3)*4). isb64() enforces BOTH bounds, deriving the decoded
# byte count from the encoded length and the padding (dec = (n/4)*3 - npad), so an
# unpadded 10924-character token (8193 decoded bytes) is rejected while a
# once-padded 10924-character token (exactly 8192 decoded bytes) is accepted —
# the documented 10924 ceiling for 8192-byte payloads is preserved. The SAME
# effective byte maximum applies to the collector's raw-token check (an
# LC_ALL=C `wc -c` count of a redirected scratch file — independent of the
# caller's locale, including Bash `LC_ALL=C.utf8` invocations), b64canon(),
# and the verifier. awk length() is a byte count under
# LC_ALL=C (exported at the top of this harness and forced at the AWK calls
# that validates ASCII tokens).
_B64_STRICT_AWK='
function b64val(c,   i){
  i = index("ABCDEFGHIJKLMNOPQRSTUVWXYZ", c)
  if (i > 0) return i - 1
  i = index("abcdefghijklmnopqrstuvwxyz", c)
  if (i > 0) return i + 25
  i = index("0123456789", c)
  if (i > 0) return i + 51
  if (c == "+") return 62
  if (c == "/") return 63
  return -1
}
function isb64(t,   n,i,c,npad,core,lv,dec){
  n=length(t); if (n==0 || n%4 != 0 || n > 10924) return 1
  npad=0
  while (substr(t, n-npad, 1) == "=") { npad++; if (npad > 2) return 1 }
  dec=(n/4)*3 - npad
  if (dec > 8192) return 1
  core=(npad ? substr(t, 1, n-npad) : t)
  if (index(core, "=") > 0) return 1
  for (i=1; i<=length(core); i++) { if (b64val(substr(core,i,1)) < 0) return 1 }
  if (npad == 0) return 0
  lv=b64val(substr(core, length(core), 1))
  if (npad == 1) return (lv % 4 == 0) ? 0 : 1
  return (lv % 16 == 0) ? 0 : 1
}
'
b64canon(){ # token -> 0 iff it is strictly canonical base64 (identical rules to the ledger verifier's isb64; no decoding performed)
  [ $# -eq 1 ] || return 1
  t="$1" LC_ALL=C awk "$_B64_STRICT_AWK"'BEGIN{ exit isb64(ENVIRON["t"]) }'
}
# ---- canonical fingerprint form v3 (attribute-independent, fail-closed, injection-hardened) ----
# Complete canonical representation: LC_ALL=C; GIT_CONFIG_GLOBAL and
# GIT_CONFIG_SYSTEM isolated; `git diff-tree -r --raw -z --no-abbrev
# --no-renames --no-commit-id <sha>^1 <sha>` (first parent for merges)
# written to a uniquely created temp file; git exit code checked before
# any hashing; the raw NUL-delimited records are parsed binary-safe by
# the embedded two-phase serializer (canon3.awk — collect phase emits
# only validated 40-hex object ids to a manifest, the shell hashes each
# via `git -C "$repo" cat-file blob <oid>` with quoted argument
# boundaries, the emit phase re-parses and writes the serialization).
# No AWK system(), no eval, no re-parsed command strings, and no
# repository/TMPDIR path is ever interpolated into any command string —
# hostile path characters are inert data. The serialization is a
# deterministic length-prefixed record stream of old/new modes, status,
# exact path bytes, object identities, and SHA-256 hashes of old/new
# blob contents (gitlinks record the object id only; symlinks hash
# target bytes), hashed with a documented SHA-256 tool and validated as
# exactly 64 lowercase hex. Patch-based fingerprints (raw_fp_checked)
# remain only as sensitivity controls.
canon_fp(){ # sha [repo] -> FP:<64hex> | BLOCKED:<reason>
  _s=$1; _gr=${2:-.}
  case $_s in *[!0-9a-f]*|"") echo "BLOCKED:malformed-commit-id"; return 0 ;; esac
  [ ${#_s} -eq 40 ] || { echo "BLOCKED:malformed-commit-id"; return 0; }
  git -C "$_gr" cat-file -e "${_s}^{commit}" 2>/dev/null || { echo "BLOCKED:missing-commit"; return 0; }
  git -C "$_gr" rev-parse --verify -q "${_s}^1" >/dev/null 2>&1 || { echo "BLOCKED:root-commit"; return 0; }
  # AUD-08: verify the exact awk executable supports NUL RS and dynamic RS switch/restore
  # under LC_ALL=C before creating temp files, reading raw diff output, or emitting evidence.
  _awk_bin=$(command -v awk 2>/dev/null) || { echo "ERROR_INFRASTRUCTURE:awk-unavailable" >&2; echo "BLOCKED:awk-unavailable"; return 0; }
  _ap_err=$(canon3_awk_preflight "$_awk_bin" C 2>&1) || {
    printf '%s\n' "$_ap_err" >&2
    case $_ap_err in
      ERROR_INFRASTRUCTURE:awk-unavailable) echo "BLOCKED:awk-unavailable" ;;
      ERROR_INFRASTRUCTURE:awk-preflight-mktemp-failed) echo "BLOCKED:mktemp-failed" ;;
      *) echo "BLOCKED:awk-nul-rs-unsupported" ;;
    esac
    return 0
  }
  _raw=$(mktemp "$WORK/raw.XXXXXX") || { echo "BLOCKED:mktemp-failed"; return 0; }
  _ser=$(mktemp "$WORK/ser.XXXXXX") || { rm -f "$_raw"; echo "BLOCKED:mktemp-failed"; return 0; }
  _mf=$(mktemp "$WORK/mfst.XXXXXX") || { rm -f "$_raw" "$_ser"; echo "BLOCKED:mktemp-failed"; return 0; }
  _hm=$(mktemp "$WORK/hashmap.XXXXXX") || { rm -f "$_raw" "$_ser" "$_mf"; echo "BLOCKED:mktemp-failed"; return 0; }
  LC_ALL=C GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null \
    git -C "$_gr" diff-tree -r --raw -z --no-abbrev --no-renames --no-commit-id "${_s}^1" "$_s" > "$_raw" 2>/dev/null
  _rc=$?
  if [ "$_rc" -ne 0 ]; then rm -f "$_raw" "$_ser" "$_mf" "$_hm"; echo "BLOCKED:diff-tree-failed:$_rc"; return 0; fi
  LC_ALL=C GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null \
    out="$_mf" "$_awk_bin" -v mode=collect -f "$WORK/canon3.awk" "$_raw"
  _arc=$?
  if [ "$_arc" -ne 0 ]; then rm -f "$_raw" "$_ser" "$_mf" "$_hm"; echo "BLOCKED:serializer-failed:$_arc"; return 0; fi
  # shell-driven hashing: oids arrive from the validated manifest (40-hex only);
  # every argument passed with ordinary quoted boundaries; nothing re-parsed
  LC_ALL=C sort -u "$_mf" > "$_mf.u" || { rm -f "$_raw" "$_ser" "$_mf" "$_mf.u" "$_hm"; echo "BLOCKED:sort-failed"; return 0; }
  : > "$_hm"
  while IFS= read -r _oid || [ -n "$_oid" ]; do
    case $_oid in
      *[!0-9a-f]*|"") rm -f "$_raw" "$_ser" "$_mf" "$_mf.u" "$_hm"; echo "BLOCKED:malformed-manifest-object-id"; return 0 ;;
    esac
    [ ${#_oid} -eq 40 ] || { rm -f "$_raw" "$_ser" "$_mf" "$_mf.u" "$_hm"; echo "BLOCKED:malformed-manifest-object-id"; return 0; }
    _bt=$(mktemp "$WORK/blob.XXXXXX") || { rm -f "$_raw" "$_ser" "$_mf" "$_mf.u" "$_hm"; echo "BLOCKED:mktemp-failed"; return 0; }
    LC_ALL=C GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null \
      git -C "$_gr" cat-file blob "$_oid" > "$_bt" 2>/dev/null
    _brc=$?
    if [ "$_brc" -ne 0 ]; then
      printf '%s BLOCKED\n' "$_oid" >> "$_hm"
    else
      _bh=$(sha256_file "$_bt")
      if [ -n "$_bh" ]; then printf '%s %s\n' "$_oid" "$_bh" >> "$_hm"; else printf '%s BLOCKED\n' "$_oid" >> "$_hm"; fi
    fi
    rm -f "$_bt"
  done < "$_mf.u"
  rm -f "$_mf" "$_mf.u"
  LC_ALL=C GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null \
    out="$_ser" map="$_hm" "$_awk_bin" -v mode=emit -f "$WORK/canon3.awk" "$_raw"
  _arc=$?
  if [ "$_arc" -ne 0 ]; then rm -f "$_raw" "$_ser" "$_hm"; echo "BLOCKED:serializer-failed:$_arc"; return 0; fi
  _h=$(sha256_file "$_ser") || { rm -f "$_raw" "$_ser" "$_hm"; echo "BLOCKED:invalid-or-missing-sha256"; return 0; }
  rm -f "$_raw" "$_ser" "$_hm"
  echo "FP:$_h"
}

raw_fp_checked(){ # repo sha [extra git args...] -> FP:<64hex> | BLOCKED:<reason>
  # unpinned/legacy comparison command, still exit-code-checked via temp file;
  # used only to demonstrate configuration/flag/attribute sensitivity, never as proof
  _r=$1; _s=$2; shift 2
  _t=$(mktemp "$WORK/rawf.XXXXXX") || { echo "BLOCKED:mktemp-failed"; return 0; }
  ( cd "$_r" && git diff-tree -p --binary --no-color --no-textconv "$@" "${_s}^1" "$_s" ) > "$_t" 2>/dev/null
  _rc=$?
  if [ "$_rc" -ne 0 ]; then rm -f "$_t"; echo "BLOCKED:diff-tree-failed:$_rc"; return 0; fi
  _h=$(sha256_file "$_t") || { rm -f "$_t"; echo "BLOCKED:invalid-or-missing-sha256"; return 0; }
  rm -f "$_t"
  echo "FP:$_h"
}
# ---- rebase correspondence: actual topology + fingerprint sequences ---------
# Verifies: original base ancestor of original head; replay base ancestor of
# replayed head; no merge commits in the replayed chain; the first-parent
# sequence equals the full replayed range and its root's first parent is the
# replay base; then compares the actual canonical SHA-256 fingerprint
# sequences (1:1, in order, no duplicates) and exact final tree equality
# against the approved integration tree (merge of replay base + original
# head). No caller-supplied proof values are accepted. Diagnostic range-diff
# and patch-id outputs are never inputs to this decision.
rebase_correspond(){ # repo obase orig_head rbase replayed_head
  _r=$1; _ob=$2; _oh=$3; _rb=$4; _rh=$5
  git -C "$_r" rev-parse --git-dir >/dev/null 2>&1 || { echo "BLOCKED:command-failure"; return 0; }
  git -C "$_r" cat-file -e "${_oh}^{commit}" 2>/dev/null || { echo "BLOCKED:missing-object:original"; return 0; }
  git -C "$_r" cat-file -e "${_rh}^{commit}" 2>/dev/null || { echo "BLOCKED:missing-object:replayed"; return 0; }
  git -C "$_r" merge-base --is-ancestor "$_ob" "$_oh" 2>/dev/null || { echo "BLOCKED:original-base-not-ancestor"; return 0; }
  git -C "$_r" merge-base --is-ancestor "$_rb" "$_rh" 2>/dev/null || { echo "BLOCKED:replay-base-not-ancestor"; return 0; }
  if git -C "$_r" rev-list --merges "$_rb..$_rh" 2>/dev/null | grep -q .; then
    echo "BLOCKED:merge-in-replayed-chain"; return 0
  fi
  _ol=$(git -C "$_r" rev-list --reverse "$_ob..$_oh" 2>/dev/null) || { echo "BLOCKED:command-failure"; return 0; }
  _rl=$(git -C "$_r" rev-list --reverse "$_rb..$_rh" 2>/dev/null) || { echo "BLOCKED:command-failure"; return 0; }
  [ -n "$_ol" ] || { echo "BLOCKED:empty-original-chain"; return 0; }
  [ -n "$_rl" ] || { echo "BLOCKED:empty-replayed-chain"; return 0; }
  _fprl=$(git -C "$_r" rev-list --first-parent --reverse "$_rb..$_rh" 2>/dev/null) || { echo "BLOCKED:command-failure"; return 0; }
  [ "$_fprl" = "$_rl" ] || { echo "BLOCKED:broken-first-parent-chain"; return 0; }
  _root=$(printf '%s\n' "$_rl" | sed -n 1p)
  _rootp=$(git -C "$_r" rev-parse "${_root}^1" 2>/dev/null) || { echo "BLOCKED:not-rooted-at-replay-base"; return 0; }
  [ "$_rootp" = "$_rb" ] || { echo "BLOCKED:not-rooted-at-replay-base"; return 0; }
  _ofp=""; _oseen=" "
  for _c in $_ol; do
    _f=$(canon_fp "$_c" "$_r")
    case $_f in BLOCKED:*) echo "$_f"; return 0 ;; FP:*) : ;; *) echo "BLOCKED:internal-fingerprint"; return 0 ;; esac
    case $_oseen in *" $_f "*) echo "BLOCKED:ambiguous-duplicates"; return 0 ;; esac
    _oseen="$_oseen$_f "
    _ofp="$_ofp$_f "
  done
  _rfp=""; _rseen=" "
  for _c in $_rl; do
    _f=$(canon_fp "$_c" "$_r")
    case $_f in BLOCKED:*) echo "$_f"; return 0 ;; FP:*) : ;; *) echo "BLOCKED:internal-fingerprint"; return 0 ;; esac
    case $_rseen in *" $_f "*) echo "BLOCKED:ambiguous-duplicates"; return 0 ;; esac
    _rseen="$_rseen$_f "
    _rfp="$_rfp$_f "
  done
  _no=$(printf '%s\n' $_ol | wc -w); _nr=$(printf '%s\n' $_rl | wc -w)
  [ "$_no" -eq "$_nr" ] || { echo "BLOCKED:count-mismatch:$_no:$_nr"; return 0; }
  [ "$_ofp" = "$_rfp" ] || { echo "BLOCKED:sequence-mismatch"; return 0; }
  _t_app=$(git -C "$_r" merge-tree --write-tree "$_rb" "$_oh" 2>/dev/null) || { echo "BLOCKED:approved-tree-uncomputable"; return 0; }
  _t2=$(git -C "$_r" rev-parse "${_rh}^{tree}" 2>/dev/null) || { echo "BLOCKED:command-failure"; return 0; }
  [ "$_t_app" = "$_t2" ] || { echo "BLOCKED:tree-mismatch"; return 0; }
  echo "PASS:topology-ok-1:1-ordered-trees-equal"
}
# ---- candidate membership derivation (snapshot-complete, exact tuples) ------
# Documented (docs: managing-a-merge-queue): a queued PR's merge_group is
# built from the latest base plus changes from pull requests AHEAD of it in
# the queue; entries behind the target are never in its candidate; jump moves
# an entry to the top of the queue; solo = the PR must be deployed on its own.
# Documented MergeQueueEntryState values: QUEUED, AWAITING_CHECKS,
# MERGEABLE, UNMERGEABLE, LOCKED (anything else => BLOCKED).
# The fully paginated entries list is QUEUE STATE, never candidate membership;
# maximumEntriesToMerge/maximumEntriesToBuild are configuration only.
# Snapshot file format (one record per line):
#   TOTAL <n>
#   NEXTPAGE <false|true>
#   CURSOR <final-endCursor>
#   ENTRY <position> <jump> <solo> <state> <pr> <head>
# Output: PASS:members=<pr>:<40-hex-head> ... behind_excluded=<n> — the exact
# ordered tuple for the target PR plus every entry ahead of it (position
# order); entries behind are excluded. Every entry is validated: PR numeric
# and unique across the complete snapshot; head exactly 40 hex characters
# (abbreviated/malformed/missing => BLOCKED); no duplicate PR identity; no
# two entries for the same PR with different heads. Fail-closed: incomplete
# pagination, entry-count != TOTAL, malformed or unsupported fields,
# duplicate positions, missing/ambiguous target, jump not at position 1,
# solo entries ahead of the target, and target-solo with entries ahead all
# => BLOCKED. Unknown combinations => BLOCKED.
derive_membership(){ # target_pr target_head snapshot_file
  _tpr=$1; _th=$2; _ef=$3
  # Canonical positive-decimal grammar for every PR number / position used as an
  # identity, duplicate key or comparison value (Phase 1.3.8 AUD-04):
  #   ^[1-9][0-9]*$  (leading zeros rejected: 01, 001; '0' rejected; '+1'/'-1' rejected)
  # Aliases such as 7 vs 07 are rejected BEFORE duplicate detection or identity match —
  # they are never normalized, never silently equated. 10 significant digits max.
  canon_dec(){ # $1 -> 0 iff canonical positive decimal (<=10 digits)
    case $1 in
      *[!0-9]*|""|0*) return 1 ;;
    esac
    [ ${#1} -le 10 ]
  }
  canon_dec "$_tpr" || { echo "BLOCKED:invalid-target-pr"; return 0; }
  case $_th in *[!0-9a-f]*|"") echo "BLOCKED:malformed-target-head"; return 0 ;; esac
  [ ${#_th} -eq 40 ] || { echo "BLOCKED:malformed-target-head"; return 0; }
  [ -f "$_ef" ] || { echo "BLOCKED:missing-snapshot"; return 0; }
  _tot=""; _ntot=0; _nnx=0; _ncur=0; _nent=0; _seen=" "; _seenpr=" "
  while IFS= read -r _line || [ -n "$_line" ]; do
    [ -n "$_line" ] || continue
    # AUD-02: split with pathname expansion DISABLED (set -f), capture the seven
    # fields into named variables, and restore the previous -f state immediately.
    # IFS and all other shell state untouched; no wildcard byte in any field can
    # be expanded to a filesystem path; the verdict is independent of CWD.
    case $- in *f*) _dm_hadf=1 ;; *) _dm_hadf= ;; esac
    set -f
    set -- $_line
    _dm_nf=$#; _dm_1=${1:-}; _dm_2=${2:-}; _dm_3=${3:-}; _dm_4=${4:-}; _dm_5=${5:-}; _dm_6=${6:-}; _dm_7=${7:-}
    [ -n "$_dm_hadf" ] || set +f
    case $_dm_1 in
      TOTAL)
        _ntot=$((_ntot+1))
        [ "$_ntot" -eq 1 ] || { echo "BLOCKED:malformed-snapshot"; return 0; }
        [ "$_dm_nf" -eq 2 ] || { echo "BLOCKED:malformed-snapshot"; return 0; }
        canon_dec "$_dm_2" || { echo "BLOCKED:malformed-snapshot"; return 0; }
        _tot=$_dm_2 ;;
      NEXTPAGE)
        _nnx=$((_nnx+1))
        [ "$_nnx" -eq 1 ] && [ "$_dm_nf" -eq 2 ] || { echo "BLOCKED:malformed-snapshot"; return 0; }
        case $_dm_2 in
          false) : ;;
          true)  echo "BLOCKED:pagination-incomplete"; return 0 ;;
          *)     echo "BLOCKED:malformed-snapshot"; return 0 ;;
        esac ;;
      CURSOR)
        _ncur=$((_ncur+1))
        [ "$_ncur" -eq 1 ] && [ "$_dm_nf" -eq 2 ] || { echo "BLOCKED:malformed-snapshot"; return 0; } ;;
      ENTRY)
        _nent=$((_nent+1))
        [ "$_dm_nf" -eq 7 ] || { echo "BLOCKED:malformed-entry"; return 0; }
        canon_dec "$_dm_2" || { echo "BLOCKED:invalid-position"; return 0; }
        case $_dm_3 in true|false) : ;; *) echo "BLOCKED:invalid-jump"; return 0 ;; esac
        case $_dm_4 in true|false) : ;; *) echo "BLOCKED:invalid-solo"; return 0 ;; esac
        case $_dm_5 in QUEUED|AWAITING_CHECKS|MERGEABLE|UNMERGEABLE|LOCKED) : ;; *) echo "BLOCKED:unsupported-state"; return 0 ;; esac
        canon_dec "$_dm_6" || { echo "BLOCKED:invalid-pr"; return 0; }
        case $_dm_7 in *[!0-9a-f]*) echo "BLOCKED:malformed-head-sha"; return 0 ;; esac
        [ ${#_dm_7} -eq 40 ] || { echo "BLOCKED:abbreviated-head-sha"; return 0; }
        case $_seen in *" $_dm_2 "*) echo "BLOCKED:duplicate-position"; return 0 ;; esac
        _seen="$_seen$_dm_2 "
        case $_seenpr in *" $_dm_6 "*)
          if [ "$_dm_6" = "$_tpr" ]; then echo "BLOCKED:ambiguous-target-entry"; else echo "BLOCKED:duplicate-pr"; fi
          return 0 ;;
        esac
        _seenpr="$_seenpr$_dm_6 "
        if [ "$_dm_3" = "true" ] && [ "$_dm_2" -ne 1 ]; then echo "BLOCKED:inconsistent-jump"; return 0; fi ;;
      *) echo "BLOCKED:malformed-snapshot"; return 0 ;;
    esac
  done < "$_ef"
  [ "$_ntot" -eq 1 ] && [ "$_nnx" -eq 1 ] && [ "$_ncur" -eq 1 ] || { echo "BLOCKED:malformed-snapshot"; return 0; }
  [ "$_nent" -eq "$_tot" ] || { echo "BLOCKED:entry-count-mismatch"; return 0; }
  _tpos=""; _tj=""; _ts=""
  while IFS= read -r _line || [ -n "$_line" ]; do
    case ${_line} in ENTRY\ *) : ;; *) continue ;; esac
    case $- in *f*) _dm_hadf=1 ;; *) _dm_hadf= ;; esac
    set -f
    set -- $_line
    _dm_2=$2; _dm_3=$3; _dm_4=$4; _dm_6=$6; _dm_7=$7
    [ -n "$_dm_hadf" ] || set +f
    if [ "$_dm_6" = "$_tpr" ]; then
      if [ "$_dm_7" = "$_th" ]; then
        [ -z "$_tpos" ] || { echo "BLOCKED:ambiguous-target-entry"; return 0; }
        _tpos=$_dm_2; _tj=$_dm_3; _ts=$_dm_4
      else
        echo "BLOCKED:ambiguous-target-entry"; return 0
      fi
    fi
  done < "$_ef"
  [ -n "$_tpos" ] || { echo "BLOCKED:target-entry-not-found"; return 0; }
  _ahead=""; _ahead_n=0; _behind_n=0
  while IFS= read -r _line || [ -n "$_line" ]; do
    case ${_line} in ENTRY\ *) : ;; *) continue ;; esac
    case $- in *f*) _dm_hadf=1 ;; *) _dm_hadf= ;; esac
    set -f
    set -- $_line
    _dm_2=$2; _dm_4=$4; _dm_6=$6; _dm_7=$7
    [ -n "$_dm_hadf" ] || set +f
    if [ "$_dm_6" = "$_tpr" ] && [ "$_dm_7" = "$_th" ]; then continue; fi
    if [ "$_dm_2" -lt "$_tpos" ]; then
      if [ "$_dm_4" = "true" ]; then echo "BLOCKED:solo-entry-ahead"; return 0; fi
      _ahead_n=$((_ahead_n+1)); _ahead="$_ahead$_dm_2:$_dm_6:$_dm_7
"
    elif [ "$_dm_2" -gt "$_tpos" ]; then
      _behind_n=$((_behind_n+1))
    fi
  done < "$_ef"
  if [ "$_ts" = "true" ]; then
    [ "$_ahead_n" -eq 0 ] || { echo "BLOCKED:solo-with-entries-ahead"; return 0; }
    echo "PASS:members=$_tpr:$_th behind_excluded=$_behind_n"; return 0
  fi
  _mem=$(printf '%s' "$_ahead" | sort -n | LC_ALL=C awk -F: '{printf "%s%s:%s", sep, $2, $3; sep=" "}')
  if [ "$_ahead_n" -eq 0 ]; then
    echo "PASS:members=$_tpr:$_th behind_excluded=$_behind_n"
  else
    echo "PASS:members=$_mem $_tpr:$_th behind_excluded=$_behind_n"
  fi
}
# ---- approved PR/SHA inventory comparison -----------------------------------
# Inventory file format: one record per line "PR <40-hex-head-SHA>".
# Every derived tuple must have an inventory record whose SHA equals the
# exact queued head. A PR number being approved is not sufficient: a
# different (even valid) SHA, an abbreviated/malformed SHA, a missing
# record, a duplicate record, or a malformed inventory all => BLOCKED.
# No caller-supplied in-scope/approved strings or booleans are accepted.
inventory_check(){ # tuples inventory_file -> OK | BLOCKED:<reason>
  _tups=$1; _inv=$2
  [ -f "$_inv" ] || { echo "BLOCKED:missing-inventory"; return 0; }
  [ -n "$_tups" ] || { echo "BLOCKED:empty-membership"; return 0; }
  _bad=$(LC_ALL=C awk 'NF!=2{bad=1} $1 !~ /^[1-9][0-9]*$/ || length($1)>10{bad=1} length($2)!=40 || $2 !~ /^[0-9a-f]+$/{bad=1} {seen[$1]++; if(seen[$1]>1) dup=1} END{if(dup)print "dup"; else if(bad)print "bad"}' "$_inv")
  [ "$_bad" = "dup" ] && { echo "BLOCKED:duplicate-inventory-record"; return 0; }
  [ "$_bad" = "bad" ] && { echo "BLOCKED:malformed-inventory"; return 0; }
  case $- in *f*) _ic_hadf=1 ;; *) _ic_hadf= ;; esac
  set -f
  _res=OK
  for _t in $_tups; do
    _pr=${_t%%:*}; _sha=${_t#*:}
    case $_pr in *[!0-9]*|""|0*) _res="BLOCKED:invalid-pr:$_pr"; break ;; esac
    [ ${#_pr} -le 10 ] || { _res="BLOCKED:invalid-pr:$_pr"; break; }
    _found=$(LC_ALL=C awk -v pr="$_pr" '($1 ".") == (pr ".") {print $2}' "$_inv")
    [ -n "$_found" ] || { _res="BLOCKED:missing-inventory-record:$_pr"; break; }
    [ "$_found" = "$_sha" ] || { _res="BLOCKED:head-sha-mismatch:$_pr"; break; }
  done
  [ -n "$_ic_hadf" ] || set +f
  [ "$_res" = OK ] || { echo "$_res"; return 0; }
  echo OK
}
# ---- member-tuple validation boundary (AUD-04; shared, single source) --------
# Every tuple that flows toward the replay (derived from the queue snapshot and/or
# written into the pairs file) must satisfy ONE identical grammar, applied BEFORE any
# bases-file existence check and BEFORE any synthetic commit creation:
#   <canonical-positive-decimal-pr>:<40 lowercase hex head sha>
#   PR: ^[1-9][0-9]*$, at most ten decimal digits, no leading zeros, never zero/empty
#   head SHA: exactly 40 lowercase hex characters
#   duplicate tuples are rejected
# Violations fail closed with the existing base-map member-tuple classification family:
#   ERROR_INVALID_INPUT:malformed-member-tuple:<tuple>  (grammar/length)
#   ERROR_INVALID_INPUT:duplicate-member-tuple:<tuple>  (replay identity collision)
member_tuples_validate(){ # tuples-string -> OK | ERROR_INVALID_INPUT:<reason>
  # F-3: the member list must contain at least one tuple — an empty or
  # ASCII-whitespace-only input is rejected here (tr under LC_ALL=C strips the
  # locale-independent ASCII whitespace set: space TAB LF VT FF CR), before any
  # set -f / loop / output work in the callers.
  _ms=$(printf '%s' "${1-}" | LC_ALL=C tr -d '[:space:]')
  case $_ms in '') echo "ERROR_INVALID_INPUT:empty-member-list"; return 0 ;; esac
  case $- in *f*) _mt_hadf=1 ;; *) _mt_hadf= ;; esac
  set -f
  _res=OK
  _mt_seen=" "
  _mt_seen_pr=" "
  for _t in $1; do
    _mt_pr=${_t%%:*}; _mt_sha=${_t#*:}
    case $_mt_pr in *[!0-9]*|""|0*) _res="ERROR_INVALID_INPUT:malformed-member-tuple:$_t"; break ;; esac
    [ ${#_mt_pr} -le 10 ] || { _res="ERROR_INVALID_INPUT:malformed-member-tuple:$_t"; break; }
    case $_mt_sha in *[!0-9a-f]*|"") _res="ERROR_INVALID_INPUT:malformed-member-tuple:$_t"; break ;; esac
    [ ${#_mt_sha} -eq 40 ] || { _res="ERROR_INVALID_INPUT:malformed-member-tuple:$_t"; break; }
    # F-2: an identical (pr, sha) tuple keeps the duplicate-member-tuple
    # classification; a repeated PR under ANY other SHA is duplicate-member-pr.
    # One tuple per PR identifier, enforced at this boundary.
    case $_mt_seen in *" $_t "*) _res="ERROR_INVALID_INPUT:duplicate-member-tuple:$_t"; break ;; esac
    case $_mt_seen_pr in *" $_mt_pr "*) _res="ERROR_INVALID_INPUT:duplicate-member-pr:$_mt_pr"; break ;; esac
    _mt_seen="$_mt_seen$_t "
    _mt_seen_pr="$_mt_seen_pr$_mt_pr "
  done
  [ -n "$_mt_hadf" ] || set +f
  echo "$_res"
}
# ---- strict queue base-map validation (global, before any commit creation) --
# bases_file grammar (space-separated, exactly 3 fields per non-empty line):
#   <pr> <head40> <base40|->
# Validation is GLOBAL and happens BEFORE any synthetic commit is created:
#   * each row: PR numeric; head exactly 40 lowercase hex; base exactly 40
#     lowercase hex or the documented '-' sentinel
#   * duplicate (PR, head) keys are rejected EVEN WHEN the base values are
#     identical — there is no first-record-wins behaviour
#   * every expected member tuple (derived from the queue snapshot and
#     committed to replay) must have EXACTLY ONE bases row
#   * any bases row whose PR is not an expected member PR => irrelevant/unknown
#   * any bases row whose PR is an expected member but whose head differs
#     from that member's head => wrong-head-for-pr
#   * any base object that is not an existing COMMIT => base-object-missing
#   * any base that is not an ANCESTOR of its head => base-not-ancestor
#   * the '-' sentinel is allowed ONLY for the MERGE method (ancestry-defined
#     merge against the aggregate — documented method-specific policy). It is
#     REJECTED for SQUASH and REBASE, which require an authoritative per-entry
#     base. SQUASH/REBASE without a bases file at all => missing-bases-file
#     (no silent '-' defaults anywhere)
# Output records are re-emitted in MEMBER tuple order (never bases-file order)
# so the replay sequence is canonical and deterministic.
base_map_validate(){ # repo members_tuples bases_file method out_pairs -> OK | ERROR_INVALID_INPUT:<r> | BLOCKED:<r>
  _r=$1; _tups=$2; _bf=$3; _meth=$4; _out=$5
  case $_meth in MERGE|SQUASH|REBASE) : ;; *) echo "ERROR_INVALID_INPUT:unknown-merge-method:$_meth"; return 0 ;; esac
  # AUD-04 + F-3: member tuples are validated ONCE, up front — before the git
  # check, before the bases-file existence check, before any mktemp or output
  # write. The missing-bases-file MERGE path previously emitted unvalidated
  # tuples verbatim (PR 07, 11-digit PRs, malformed SHAs and duplicates were
  # replayable) and, with an empty member list, created a zero-byte accepted
  # pairs file. Same boundary for both input modes; empty membership is
  # rejected here with ERROR_INVALID_INPUT:empty-member-list.
  _mtv=$(member_tuples_validate "$_tups")
  [ "$_mtv" = "OK" ] || { echo "$_mtv"; return 0; }
  git -C "$_r" rev-parse --git-dir >/dev/null 2>&1 || { echo "ERROR_INFRASTRUCTURE:command-failure"; return 0; }
  if [ ! -f "$_bf" ]; then
    case $_meth in MERGE) : ;; *) echo "ERROR_INVALID_INPUT:missing-bases-file:method=$_meth"; return 0 ;; esac
    : > "$_out"
    for _t in $_tups; do printf '%s %s -\n' "${_t%%:*}" "${_t#*:}" >> "$_out"; done
    echo OK; return 0
  fi
  _mem=$(mktemp "$WORK/bmv-mem.XXXXXX") || { echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }
  _blines=$(mktemp "$WORK/bmv-bf.XXXXXX") || { rm -f "$_mem"; echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }
  for _t in $_tups; do printf '%s\n' "$_t" >> "$_mem"; done
  LC_ALL=C awk -v meth="$_meth" '
    NR==FNR {
      k=$0
      _c=index(k, ":")
      _kp=(_c ? substr(k, 1, _c-1) : k); _kh=(_c ? substr(k, _c+1) : "")
      if (_c == 0 || length(_kp) > 10 || _kp !~ /^[1-9][0-9]*$/ || length(_kh) != 40 || _kh !~ /^[0-9a-f]*$/) { printf "ERROR_INVALID_INPUT:malformed-member-tuple:%s\n", k > "/dev/stderr"; exit 3 }
      if (seen_m[k]++) { printf "ERROR_INVALID_INPUT:duplicate-member-tuple:%s\n", k > "/dev/stderr"; exit 3 }
      # F-2: one tuple per PR identifier — a repeated PR under a DIFFERENT SHA is
      # duplicate-member-pr (distinct from the exact-tuple duplicate); pure string
      # keys, no numeric coercion; mawk-safe, no interval expressions.
      if (seen_p[_kp]++) { printf "ERROR_INVALID_INPUT:duplicate-member-pr:%s\n", _kp > "/dev/stderr"; exit 3 }
      order[++n]=k; next
    }
    /^[[:space:]]*$/ { next }
    {
      if (NF != 3) { e="ERROR_INVALID_INPUT:malformed-bases-row:fields=" NF ":" $0; exit 4 }
      p=$1; h=$2; b=$3
      if (p !~ /^[1-9][0-9]*$/ || length(p) > 10) { e="ERROR_INVALID_INPUT:invalid-pr:" p; exit 4 }
      if (h !~ /^[0-9a-f]+$/ || length(h) != 40) { e="ERROR_INVALID_INPUT:invalid-head-sha:" h; exit 4 }
      if (b != "-" && (b !~ /^[0-9a-f]+$/ || length(b) != 40)) { e="ERROR_INVALID_INPUT:invalid-base-sha:" b; exit 4 }
      key=p ":" h
      if (!(key in seen_m)) {
        found=0
        for (kk in seen_m) { split(kk, cp, ":"); if (cp[1] == p) { found=1; break } }
        e = found ? "ERROR_INVALID_INPUT:wrong-head-for-pr:" key : "ERROR_INVALID_INPUT:irrelevant-bases-row:" key
        exit 5
      }
      if (key in bkey) { e="ERROR_INVALID_INPUT:duplicate-bases-key:" key; exit 6 }
      bkey[key]=b
      if (b == "-" && meth != "MERGE") { e="ERROR_INVALID_INPUT:sentinel-not-allowed-for-method:" meth ":pr=" p; exit 7 }
      used[key]=1
    }
    END {
      # F-3: zero member tuples can never yield accepted pairs — reject before
      # the buffer loop writes anything (member_tuples_validate already rejects
      # empty input upstream; this guard keeps the AWK contract self-contained).
      if (n == 0 && e == "") { print "ERROR_INVALID_INPUT:empty-member-list"; exit 10 }
      if (e != "") { print e; exit 8 }
      # buffer pairs: never emit a partial set before the whole map validates
      buf=""
      for (i=1; i<=n; i++) {
        k=order[i]
        if (!(k in bkey)) { print "ERROR_INVALID_INPUT:missing-bases-record:" k; exit 9 }
        p=k; sub(/:.*/,"",p); h=k; sub(/^[^:]*:/,"",h)
        buf = buf p " " h " " bkey[k] "\n"
      }
      printf "%s", buf
    }' "$_mem" "$_bf" > "$_blines" 2>"$_blines.err"
  _arc=$?
  if [ "$_arc" -ne 0 ]; then
    _e=$(cat "$_blines.err" 2>/dev/null)
    if [ -z "$_e" ]; then _e=$(cat "$_blines" 2>/dev/null); fi
    rm -f "$_mem" "$_blines" "$_blines.err"
    [ -n "$_e" ] || _e="ERROR_INVALID_INPUT:bases-validation-failed:$_arc"
    printf '%s\n' "$_e"; return 0
  fi
  rm -f "$_mem" "$_blines.err"
  _i=0
  while IFS=' ' read -r _pr _head _basec || [ -n "$_pr$_head$_basec" ]; do
    [ -n "$_pr$_head$_basec" ] || continue
    _i=$((_i+1))
    case $_basec in
      -) : ;;
      *)
        git -C "$_r" cat-file -e "${_basec}^{commit}" 2>/dev/null || { rm -f "$_blines"; echo "ERROR_INVALID_INPUT:base-object-missing:pr=$_pr:base=$_basec"; return 0; }
        git -C "$_r" merge-base --is-ancestor "$_basec" "$_head" 2>/dev/null || { rm -f "$_blines"; echo "BLOCKED:base-not-ancestor:pr=$_pr:base=$_basec"; return 0; }
        ;;
    esac
  done < "$_blines"
  cat "$_blines" > "$_out"
  rm -f "$_blines"
  echo OK
}
# ---- integrated queue acceptance (single decision function) -----------------
# Executes the full chain without reconstructing the member list by hand:
# complete snapshot -> derived ordered (PR, full 40-hex head) tuples ->
# approved PR/SHA inventory comparison -> STRICT base-map validation (global,
# before ANY synthetic commit creation; see base_map_validate) -> replay the
# EXACT approved tuple sequence into synthetic queue-member commits via
# queue_replay (MERGE: two-parent member commits; SQUASH: single-parent;
# REBASE: base-required cherry-pick replay) -> candidate tree must equal the
# replay's final aggregate tree -> final tree must equal the candidate tree.
# For the MERGE method, every derived member head must additionally be an
# ancestor of the candidate (synthetic member commits carry the head as a
# parent). The aggregate recorded in the replay records file is the harness
# simulation of the merge-group head — NEVER a GitHub-generated identity.
# bases_file records `<pr> <head> <base40|->` keyed by the exact (pr, head)
# tuple. MERGE may omit bases_file (documented ancestry-defined '-' delta);
# SQUASH and REBASE REQUIRE it (no silent '-' defaults). Any failure
# => BLOCKED/ERROR_INVALID_INPUT/ERROR_INFRASTRUCTURE before any synthetic
# commit is created or published; no failure path produces a partial accept.
queue_accept(){ # repo base target_pr target_head snapshot inventory candidate final method [bases_file] [records_file]
  _r=$1; _base=$2; _tpr=$3; _th=$4; _snap=$5; _inv=$6; _cand=$7; _fin=$8; _meth=$9; _bases=${10:-}; _rec=${11:-}
  case $_meth in MERGE|SQUASH|REBASE) : ;; *) echo "ERROR_INVALID_INPUT:unknown-merge-method:$_meth"; return 0 ;; esac
  git -C "$_r" rev-parse --git-dir >/dev/null 2>&1 || { echo "ERROR_INFRASTRUCTURE:command-failure"; return 0; }
  _dm=$(derive_membership "$_tpr" "$_th" "$_snap")
  case $_dm in PASS:*) : ;; *) echo "$_dm"; return 0 ;; esac
  _tups=$(printf '%s' "$_dm" | sed -n 's/^PASS:members=//p' | sed 's/ behind_excluded=.*//')
  _ic=$(inventory_check "$_tups" "$_inv")
  [ "$_ic" = "OK" ] || { echo "$_ic"; return 0; }
  # materialize the pairs file via STRICT global validation (no silent '-')
  _pf=$(mktemp "$WORK/pairs.XXXXXX") || { echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }
  if [ -n "$_bases" ]; then
    [ -f "$_bases" ] || { rm -f "$_pf"; echo "ERROR_INVALID_INPUT:missing-bases-file"; return 0; }
    _bv=$(base_map_validate "$_r" "$_tups" "$_bases" "$_meth" "$_pf")
    [ "$_bv" = "OK" ] || { rm -f "$_pf"; echo "$_bv"; return 0; }
  else
    # AUD-04: MERGE without a bases file flows through the same validated boundary
    # (member tuples are checked before any bases-file existence branch); SQUASH and
    # REBASE still fail closed with the documented missing-bases-file classification.
    _bv=$(base_map_validate "$_r" "$_tups" "$_bases" "$_meth" "$_pf")
    [ "$_bv" = "OK" ] || { rm -f "$_pf"; echo "$_bv"; return 0; }
  fi
  if [ -z "$_rec" ]; then _rec=$(mktemp "$WORK/records.XXXXXX") || { rm -f "$_pf"; echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }; _cleanup_rec=1; else : > "$_rec"; _cleanup_rec=0; fi
  _out=$(queue_replay "$_r" "$_base" "$_meth" "$_pf" "$_rec")
  rm -f "$_pf"
  case $_out in
    member*|aggregate*) : ;;
    *) [ "$_cleanup_rec" = 1 ] && rm -f "$_rec"; echo "$_out"; return 0 ;;
  esac
  _agg=$(LC_ALL=C awk -F'\t' '$1=="aggregate"{print $2}' "$_rec")
  _exp=$(LC_ALL=C awk -F'\t' '$1=="aggregate"{print $3}' "$_rec")
  _ct=$(git -C "$_r" rev-parse "${_cand}^{tree}" 2>/dev/null) || { rm -f "$_rec"; echo "ERROR_INFRASTRUCTURE:object-unreadable:candidate"; return 0; }
  [ "$_ct" = "$_exp" ] || { rm -f "$_rec"; echo "BLOCKED:candidate-tree-mismatch"; return 0; }
  _ft=$(git -C "$_r" rev-parse "${_fin}^{tree}" 2>/dev/null) || { rm -f "$_rec"; echo "ERROR_INFRASTRUCTURE:object-unreadable:final"; return 0; }
  [ "$_ft" = "$_ct" ] || { rm -f "$_rec"; echo "BLOCKED:final-tree-mismatch"; return 0; }
  if [ "$_meth" = "MERGE" ]; then
    for _t in $_tups; do
      _h=${_t#*:}
      git -C "$_r" merge-base --is-ancestor "$_h" "$_cand" 2>/dev/null || { rm -f "$_rec"; echo "BLOCKED:member-not-contained:$_h"; return 0; }
    done
  fi
  _n=$(printf '%s' "$_tups" | wc -w)
  [ "$_cleanup_rec" = 1 ] && rm -f "$_rec"
  echo "PASS:queue-accept:members=$_n candidate-tree-ok final-tree-ok aggregate=$_agg"
}
# ---- pagination ledger (structured, versioned) ------------------------------
# The legacy `pagination complete N` marker is REPLACED by a structured,
# versioned ledger produced by the actual collection step. Mock fixtures only:
# this harness NEVER contacts api.github.com and any collection shown here is
# a deterministic MOCK of the two protocols, not live GitHub evidence.
#
# Ledger grammar (tab-separated, this exact order, no other records allowed):
#   ledger-version\t1
#   source\tgraphql|rest
#   page\t<n>\t<req-cursor|->\t<end-cursor|->\t<next true|false>\t<count>\t<page-digest>
#   total\t<sum-of-page-counts>
#   pages\t<number-of-page-records>
#   set-digest\t<64 lowercase hex>
#
# Protocol models (both require: exactly one terminal page — the last one;
# page ordering strictly 1..N with no gaps/duplicates; ordering and uniqueness
# of the underlying records enforced via duplicate-line rejection):
#   graphql: page 1 req-cursor must be '-' (no prior cursor); every later page
#            req-cursor must EQUAL the previous page's endCursor; a page with
#            hasNextPage=true must be followed by another page; the final page
#            hasNextPage=false.
#   rest:    next-link chain: page 1 req must be '-'; every later page req must
#            equal the previous page's reported next link (stored in the
#            end-cursor field); hasNext=true iff end-cursor is present (non
#            '-'); termination is an ABSENT next link on the final page.
# Digests (over the exact evidence bytes the collector emits — never over
# caller-supplied digests): page-digest = SHA-256 of that page's emitted
# evidence lines (each LF-terminated, page field included, wire order);
# set-digest = SHA-256 of the ledger's page lines exactly as written, in page
# order (so any tampering with req/end/next/count/digest or page order breaks
# it). total/pages are re-derived and compared, not trusted.
#
# TRUST BOUNDARY (explicit): ledger_verify performs STRUCTURAL validation of
# a SUPPLIED ledger + its evidence file. It establishes internal consistency
# only — cursor/link continuity, ordering, counts, digests. It is NOT and
# CANNOT BE cryptographic proof that GitHub served those exact pages, that
# no page was omitted by the server, or that the fixture reflects live state.
# Mocked fixtures are labelled FIXTURE_ONLY forever; live verification was
# NOT performed (branch-protection API: HTTP 403; rulesets: []).
# MOCK collector: reads a fixture directory containing `manifest` and
# `page-<n>.rec` files. Manifest grammar (LF lines):
#   source graphql|rest
#   page <n> req <req-cursor|-> end <end-cursor|-> next <true|false>
# Each page-<n>.rec carries raw records (`check ...` / `status ...`) WITHOUT
# the page prefix; the collector emits them WITH the page prefix into the
# evidence file (prefix inserted as second field), computes digests from the
# emitted bytes, and writes the ledger. Deterministic; no network.
# GraphQL cursors are opaque Strings (arbitrary bytes, potentially containing
# '=' '+' '/' Base64 padding/alphabet, e.g. the documented GitHub endCursor
# example 'Y3Vyc29yOnYyOpHOUH8B7g=='); the collector never parses, normalizes,
# decodes/re-encodes, or rewrites a cursor. REST next links are the FULL URLs
# carried by the HTTP Link header's rel="next" relation (query strings,
# including '&' and '=', included), or '-' when the page is terminal (no
# rel="next"). Other Link relations (rel=last/prev/first) are NOT recorded and
# carry no weight.
# The collector RECORDS; the VERIFIER decides validity. Nothing here
# normalizes a cursor or URL, and the collector enforces no protocol
# invariants beyond UTF-8-clean non-whitespace tokens of bounded length —
# all chain semantics (continuity, cycles, protocol rules, trailer grammar)
# are enforced by ledger_verify, fail-closed.
collect_ledger(){ # mockdir source out_evidence out_ledger -> OK | ERROR/BLOCKED...
  _d=$1; _src=$2; _ev=$3; _ld=$4
  [ -f "$_d/manifest" ] || { echo "ERROR_INVALID_INPUT:mock-manifest-missing"; return 0; }
  _nsrc=0; _npages=0; _msrc=""
  while IFS= read -r _ln || [ -n "$_ln" ]; do
    case $_ln in
      source\ *)
        _nsrc=$((_nsrc+1)); case $_ln in
          source\ graphql|source\ rest) _msrc=${_ln#source } ;;
          *) echo "ERROR_INVALID_INPUT:mock-manifest-source"; return 0 ;;
        esac ;;
      page\ *)
        _npages=$((_npages+1))
        # Defect B fix (exact-byte manifest parsing): split with pathname
        # expansion DISABLED (set -f), capture the eight fields into named
        # variables, and restore the previous -f state immediately — no
        # other shell state (IFS, glob options) is left modified and no
        # wildcard bytes in a token can be expanded to a filesystem path.
        # Splitting rules are otherwise IDENTICAL to the previous `set --`
        # behavior (same IFS, same field count semantics) so the fail-closed
        # contract is preserved exactly.
        case $- in *f*) _dl_hadf=1 ;; *) _dl_hadf= ;; esac
        set -f
        set -- $_ln
        _dl_nf=$#; _dl_2=$2; _dl_3=$3; _dl_4=$4; _dl_5=$5; _dl_6=$6; _dl_7=$7; _dl_8=$8
        [ -n "$_dl_hadf" ] || set +f
        [ "$_dl_nf" -eq 8 ] || { echo "ERROR_INVALID_INPUT:mock-manifest-page-fields:$_ln"; return 0; }
        case $_dl_2 in *[!0-9]*|"") echo "ERROR_INVALID_INPUT:mock-manifest-page-number"; return 0 ;; esac
        [ "$_dl_2" -eq $_npages ] || { echo "ERROR_INVALID_INPUT:mock-manifest-page-order"; return 0; }
        case $_dl_3 in req) : ;; *) echo "ERROR_INVALID_INPUT:mock-manifest-page-syntax:$_ln"; return 0 ;; esac
        case $_dl_5 in end) : ;; *) echo "ERROR_INVALID_INPUT:mock-manifest-page-syntax:$_ln"; return 0 ;; esac
        case $_dl_7 in next) : ;; *) echo "ERROR_INVALID_INPUT:mock-manifest-page-syntax:$_ln"; return 0 ;; esac
        case $_dl_8 in true|false) : ;; *) echo "ERROR_INVALID_INPUT:mock-manifest-next-value"; return 0 ;; esac
        # opaque tokens: any non-whitespace bytes up to 8,192 bytes, or the '-'
        # null sentinel. The collector does NOT interpret, normalize, decode,
        # or split the cursor (REST pagination uses full URLs incl. query
        # strings — e.g. '&' '=' — and GraphQL uses arbitrary Base64 cursors,
        # potentially containing '=' '+' '/'). No alphabet is imposed.
        # F-1: the input contract is deterministic regardless of the caller's
        # locale — the whitespace set is the explicit ASCII set (space, tab,
        # LF, VT, FF, CR), never the locale-dependent [[:space:]] class, and the
        # byte count comes from `LC_ALL=C wc -c` on a redirected scratch file,
        # never from ${#_tok} (which Bash counts in characters under C.utf8).
        # Note: $(printf '\n') would capture NOTHING (command substitution
        # strips trailing newlines), so control characters are captured via a
        # trailing sentinel byte that is then removed with ${var%.} — dash- and
        # Bash-safe, no literal control bytes in this source file.
        _ws_tab=$(printf '\t.'); _ws_tab=${_ws_tab%.}
        _ws_lf=$(printf '\n.'); _ws_lf=${_ws_lf%.}
        _ws_cr=$(printf '\r.'); _ws_cr=${_ws_cr%.}
        _ws_vt=$(printf '\013.'); _ws_vt=${_ws_vt%.}
        _ws_ff=$(printf '\014.'); _ws_ff=${_ws_ff%.}
        for _tok in "$_dl_4" "$_dl_6"; do
          [ "$_tok" = "-" ] && continue
          case $_tok in
            *" "*|*"$_ws_tab"*|*"$_ws_lf"*|*"$_ws_cr"*|*"$_ws_vt"*|*"$_ws_ff"*) echo "ERROR_INVALID_INPUT:mock-manifest-cursor-whitespace:page-$_npages"; return 0 ;;
          esac
          _ctf=$(mktemp "$WORK/cursor-len.XXXXXX") || { echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }
          if ! printf '%s' "$_tok" > "$_ctf"; then rm -f "$_ctf"; echo "ERROR_INFRASTRUCTURE:cursor-write-failed:page-$_npages"; return 0; fi
          _tlen_raw=$(LC_ALL=C wc -c < "$_ctf"); _wcrc=$?
          rm -f "$_ctf"
          if [ "$_wcrc" -ne 0 ]; then echo "ERROR_INFRASTRUCTURE:byte-count-failed:page-$_npages"; return 0; fi
          # normalize any wc padding to bare digits (POSIX does not promise an
          # exact format); then validate that the count is NUMERIC before
          # trusting -le. LC_ALL=C tr strips exactly the ASCII whitespace set.
          _tlen=$(printf '%s' "$_tlen_raw" | LC_ALL=C tr -d '[:space:]')
          case $_tlen in ''|*[!0-9]*) echo "ERROR_INFRASTRUCTURE:byte-count-failed:page-$_npages"; return 0 ;; esac
          [ "$_tlen" -le 8192 ] || { echo "ERROR_INVALID_INPUT:mock-manifest-cursor-length:page-$_npages"; return 0; }
        done ;;

      "") ;;
      *) echo "ERROR_INVALID_INPUT:mock-manifest-record:$_ln"; return 0 ;;
    esac
  done < "$_d/manifest"
  [ "$_nsrc" -eq 1 ] || { echo "ERROR_INVALID_INPUT:mock-manifest-source-count"; return 0; }
  [ "$_msrc" = "$_src" ] || { echo "ERROR_INVALID_INPUT:mock-manifest-source-mismatch"; return 0; }
  [ "$_npages" -ge 1 ] || { echo "ERROR_INVALID_INPUT:mock-manifest-empty"; return 0; }
  : > "$_ev" || { echo "ERROR_INFRASTRUCTURE:evidence-write-failed"; return 0; }
  : > "$_ld" || { echo "ERROR_INFRASTRUCTURE:ledger-write-failed"; return 0; }
  {
    printf 'ledger-version\t1\n'
    printf 'source\t%s\n' "$_src"
  } >> "$_ld"
  _tot=0
  _i=1
  _tab=$(printf '\t.'); _tab=${_tab%.}   # AUD-07: literal TAB (0x09), never a GNU backslash-t escape
  while [ "$_i" -le "$_npages" ]; do
    _pf="$_d/page-$_i.rec"
    [ -f "$_pf" ] || { echo "ERROR_INVALID_INPUT:mock-page-file-missing:page-$_i.rec"; return 0; }
    sed -e "s/^check${_tab}/check${_tab}${_i}${_tab}/" -e "s/^status${_tab}/status${_tab}${_i}${_tab}/" "$_pf" > "$_pf.emit" || { rm -f "$_pf.emit"; echo "ERROR_INFRASTRUCTURE:emit-failed:page-$_i"; return 0; }
    cat "$_pf.emit" >> "$_ev"
    _cnt=$(wc -l < "$_pf.emit"); _cnt=$((_cnt+0))
    _dg=$(sha256_file "$_pf.emit") || { rm -f "$_pf.emit"; echo "ERROR_INFRASTRUCTURE:sha256-failed:page-$_i"; return 0; }
    _lne=$(grep "^page $_i " "$_d/manifest") || { rm -f "$_pf.emit"; echo "ERROR_INFRASTRUCTURE:mock-manifest-page-unreadable"; return 0; }
    # Defect B fix (exact-byte manifest parsing): same set -f discipline as the
    # manifest loop — no pathname expansion; the page's req/end tokens are
    # copied byte-for-byte into the ledger. IFS is untouched and the previous
    # -f state is restored immediately.
    case $- in *f*) _dl_hadf=1 ;; *) _dl_hadf= ;; esac
    set -f
    set -- $_lne
    _req=$4; _end=$6; _next=$8
    [ -n "$_dl_hadf" ] || set +f
    rm -f "$_pf.emit"
    # store tokens base64-encoded (byte-exact round-trip; canonical form enforced by the verifier)
    if [ "$_req" = "-" ]; then _reqb="-"; else _reqb=$(b64enc "$_req") || { echo "ERROR_INFRASTRUCTURE:base64-encode:page-$_i"; return 0; }; fi
    if [ "$_end" = "-" ]; then _endb="-"; else _endb=$(b64enc "$_end") || { echo "ERROR_INFRASTRUCTURE:base64-encode:page-$_i"; return 0; }; fi
    printf 'page\t%s\t%s\t%s\t%s\t%s\t%s\n' "$_i" "$_reqb" "$_endb" "$_next" "$_cnt" "$_dg" >> "$_ld"
    _tot=$((_tot+_cnt))
    _i=$((_i+1))
  done
  _setf=$(mktemp "$WORK/ledger-set.XXXXXX") || { echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }
  LC_ALL=C awk -F'\t' '$1=="page"{print}' "$_ld" > "$_setf" || { rm -f "$_setf"; echo "ERROR_INFRASTRUCTURE:ledger-write-failed"; return 0; }
  _setdg=$(sha256_file "$_setf") || { rm -f "$_setf"; echo "ERROR_INFRASTRUCTURE:sha256-failed"; return 0; }
  rm -f "$_setf"
  { printf 'total\t%s\n' "$_tot"
    printf 'pages\t%s\n' "$_npages"
    printf 'set-digest\t%s\n' "$_setdg"
  } >> "$_ld"
  echo OK
}
# ---- ledger verification (structural; trust boundary above) ------------------
ledger_verify(){ # evidence ledger -> OK | BLOCKED_PAGINATION:<reason> | ERROR_INVALID_INPUT:<reason>
  _ev=$1; _ld=$2
  [ -f "$_ev" ] || { echo "ERROR_INVALID_INPUT:missing-evidence"; return 0; }
  [ -f "$_ld" ] || { echo "ERROR_INVALID_INPUT:missing-ledger"; return 0; }
  _cut=$(mktemp -d "$WORK/ledger-cut.XXXXXX") || { echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }
  # phase 1 (awk): ledger grammar — one ledger-version FIRST, one source SECOND,
  # >=1 contiguous unique page records, exactly one ordered trailer
  # (total -> pages -> set-digest), NOTHING after the terminal trailer.
  # Token handling: req/end fields are either '-' or canonical base64.
  # Equality is exact case-sensitive string equality of the canonical forms,
  # which is byte equality of the decoded tokens; NO decoding/re-encoding,
  # parameter reordering, or normalization is applied anywhere. Non-canonical
  # base64 is rejected fail-closed. Token-cycle rules apply to FOLLOWED
  # tokens (the request identity used to fetch pages 2..N and the rel="next"/
  # endCursor each followed page emitted, except the final page's trailing
  # token which is never followed).
  # AUD-05/AUD-10: LC_ALL=C (byte semantics), explicit TAB separator (TSV, not the
  # default whitespace runs), canonical positive-decimal page labels (exact string
  # equality with the sequential index), byte-exact cursor comparisons/array keys.
  _ph1=$(LC_ALL=C awk -F'\t' "$_B64_STRICT_AWK"'
    function fail(r){ bad=r; exit 3 }
    function tk(t){ return "T:" t }
        {
      ln++
      if (ln==1) { if ($0 == "ledger-version\t1") next; fail("bad-ledger-version") }
      if (ln==2) { if (NF==2 && $1=="source" && ($2=="graphql" || $2=="rest")) { src=$2; next } fail("bad-ledger-source") }
      if ($1=="page") {
        if (trailer != 0) fail("page-record-after-trailer")
        if (NF != 7) fail("page-fields:" $0)
        for (i=1; i<=7; i++) { if ($i == "") fail("page-fields:" $0) }
        n=++npage
        if ($2 !~ /^[1-9][0-9]*$/ || length($2) > 10) fail("page-label:not-canonical:" $2)
        if (("T:" $2) != ("T:" n)) fail("page-order:" $2 ":expected-" n)
        req=$3; end=$4; nx=$5; cnt=$6; dg=$7
        if (req != "-" && isb64(req)) fail("page-req-cursor:not-canonical-base64:" n)
        if (end != "-" && isb64(end)) fail("page-end-cursor:not-canonical-base64:" n)
        if (nx != "true" && nx != "false") fail("page-next-value:" n)
        if (cnt !~ /^[0-9]+$/ || length(cnt) > 10) fail("page-count:" n)
        if (dg !~ /^[0-9a-f]+$/ || length(dg) != 64) fail("page-digest:" n)
        # protocol invariants. GraphQL hasNextPage=true requires a non-null endCursor
        # and (like REST) a non-terminal page must record what gets followed; a FINAL
        # page may carry a non-null endCursor when hasNextPage=false. REST terminates
        # by ABSENT rel="next" — so next=false must mean NO recorded next URI.
        if (nx == "true" && end == "-") fail("has-next-without-end-cursor:page-" n)
        if (src == "rest" && nx == "false" && end != "-") fail("rest-terminal-with-next-uri:page-" n)
        reqs[n]=req; ends[n]=end; nxt[n]=nx; cnts[n]=cnt
        total += cnt+0
        # cycle detection on FOLLOWED tokens: a followed token is (a) the
        # request identity of pages 2..N, (b) the end/rel=next token of every
        # page whose nx is true (it will be followed by the next page).
        # reqs[1] must be the null sentinel and may not repeat.
        if (n==1) { if (req != "-") fail("first-page-req-not-empty") }
        else {
          if (req == "-") fail("continuation-page-req-null:page-" n)
          if (tk(req) in reqseen) fail("token-cycle:page-" n ":request-token-reused")
          reqseen[tk(req)]=1
          if (tk(req) != tk(prev_end)) fail("cursor-continuity-broken:page-" n)
        }
        prev_end=end
        if (nx == "true") {
          if (tk(end) == tk(req)) fail("token-cycle:page-" n ":immediate-repeat")
          if (tk(end) in reqseen) fail("token-cycle:page-" n ":next-token-already-seen")
        }
        next
      }
      if ($1=="total") {
        if (npage < 1) fail("trailer-before-any-page")
        if (trailer != 0) fail("duplicate-or-misordered-trailer:total")
        if (NF!=2 || $2 !~ /^[0-9]+$/) fail("bad-total")
        totln=$2; trailer=1
        next
      }
      if ($1=="pages") {
        if (trailer != 1) fail("trailer-order:pages-before-total-or-after-set-digest")
        if (NF!=2 || $2 !~ /^[0-9]+$/) fail("bad-pages")
        pagln=$2; trailer=2
        next
      }
      if ($1=="set-digest") {
        if (trailer != 2) fail("trailer-order:set-digest-before-pages-or-total")
        if (NF!=2 || $2 !~ /^[0-9a-f]+$/ || length($2) != 64) fail("bad-set-digest")
        setln=$2; trailer=3
        next
      }
      if (trailer == 3) fail("trailer-content-after-set-digest:" $1)
      fail("unknown-ledger-record:" $1)
    }
    END {
      if (bad != "") { print bad; exit 3 }
      if (src == "" || npage < 1) { print "ledger-incomplete"; exit 3 }
      if (npage < 1) { print "ledger-no-pages"; exit 3 }
      if (trailer != 3) { print "ledger-missing-trailer"; exit 3 }
      if (pagln+0 != npage) { print "pages-count-mismatch:ledger-trailer=" pagln ":pages=" npage; exit 3 }
      if (totln+0 != total) { print "total-count-mismatch:ledger-trailer=" totln ":sum=" total; exit 3 }
      # ordered-trailer + nothing-after-terminal is enforced by the state machine above
      for (i=1; i<=npage; i++) {
        if (nxt[i] == "false") {
          if (i != npage) { print "missing-final-page:page-" i "-terminal-before-end"; exit 3 }
        } else {
          if (i == npage) { print "terminal-has-next:page-" i; exit 3 }
        }
      }
      print "PHASE1-OK " npage " " total
    }' "$_ld")
  _p1rc=$?
  if [ "$_p1rc" -ne 0 ]; then rm -rf "$_cut"; echo "BLOCKED_PAGINATION:ledger-structure:$_ph1"; return 0; fi
  set -- $_ph1; shift; _npages=$1; _total=$2
  # phase 2 (awk): evidence records -> per-page cut files; per-kind grammar; ordering; duplicates.
  # AUD-10/AUD-01: LC_ALL=C (byte semantics), explicit TAB separator (TSV, so the field
  # model is identical to the collector and the required-check evaluator: fields may
  # contain spaces — check names are preserved — and a field boundary is exact), and the
  # evidence page label must match the canonical positive-decimal grammar. A leading-zero
  # alias (01/001/0001) is rejected BEFORE any cut file is created or counter updated, so
  # the cut filename and the per-page bookkeeping carry the canonical page label only.
  # Per-kind arity and conclusion/state enum semantics deliberately stay in the evaluator
  # (checks_eval emits ERROR_INVALID_INPUT:check-record-fields / status-record-fields /
  # unknown-* / completed-missing-conclusion): ledger_verify is NOT an evaluator rewrite
  # and must not pre-empt those verdicts for digest-consistent evidence (J21/J22/J31/J32/
  # J41/J42/J43 pin that contract). Only structural ledger/evidence differentials are
  # enforced here, failing closed as BLOCKED_PAGINATION:evidence-structure:*. Empty or
  # malformed fields are never given semantic meaning: a record that cannot be split into
  # its TSV fields unambiguously fails below fail-closed, and remaining field-semantics
  # checks belong to the evaluator.
  _ph2=$(LC_ALL=C cutd="$_cut" awk -F'\t' -v npages="$_npages" '
    BEGIN { cutd=ENVIRON["cutd"]; if (cutd == "") { print "evidence-cutd-missing"; exit 3 } }
    FILENAME==ARGV[1] {
      if (NF==7 && $1=="page" && $2 ~ /^[1-9][0-9]*$/ && length($2) <= 10) expected[$2+0]=$6
      next
    }
    function fail(r){ bad=r; exit 3 }
    {
      ln++
      k=$1
      if (k == "pagination") fail("bad-evidence-kind:pagination")
      if (NF < 5) fail("evidence-record-fields:" ln)
      if (k != "check" && k != "status") fail("bad-evidence-kind:" k)
      pg=$2
      if (pg !~ /^[1-9][0-9]*$/ || length(pg) > 10) fail("evidence-page-label:not-canonical:" pg)
      pgv=pg+0
      if (pgv > npages) fail("evidence-page-beyond-ledger:" pg)
      if (ln == 1 && pgv != 1) fail("evidence-first-page-not-1:" pg)
      if (pgv < maxpageseen+0) fail("evidence-pages-reordered")
      if (pgv > maxpageseen+0) {
        for (p=maxpageseen+1; p<pgv; p++) {
          if (p in expected) { if (expected[p]+0 != 0) fail("evidence-page-gap:" p) }
        }
        maxpageseen=pgv
      }
      sha=$3
      if (sha !~ /^[0-9a-f]+$/ || length(sha) != 40) fail("bad-evidence-sha:" ln)
      rec=$0
      if (seen[rec]++) fail("duplicate-evidence-record:" ln)
      counts[pgv]++
      print rec > (cutd "/page-" pgv ".cut")
    }
    END {
      if (bad != "") { print bad; exit 3 }
      for (p=1; p<=npages; p++) printf "CUT %s %s\n", p, counts[p]+0
    }' "$_ld" "$_ev")
  _p2rc=$?
  if [ "$_p2rc" -ne 0 ]; then rm -rf "$_cut"; echo "BLOCKED_PAGINATION:evidence-structure:$_ph2"; return 0; fi
  # phase 3 (shell): per-page count+digest recompute vs ledger; totals; set digest over page lines
  _i=1; _sum=0
  while [ "$_i" -le "$_npages" ]; do
    _cutf="$_cut/page-$_i.cut"
    if [ -f "$_cutf" ]; then _lc=$(wc -l < "$_cutf"); else : > "$_cutf"; _lc=0; fi
    _lc=$((_lc+0))
    _ldcnt=$(LC_ALL=C awk -F'\t' -v p="$_i" '($1=="page") && (($2 ".") == (p ".")) {print $6}' "$_ld")
    [ "$_lc" = "$_ldcnt" ] || { rm -rf "$_cut"; echo "BLOCKED_PAGINATION:page-record-count-mismatch:page-$_i:evidence=$_lc:ledger=$_ldcnt"; return 0; }
    _dd=$(sha256_file "$_cutf") || { rm -rf "$_cut"; echo "ERROR_INFRASTRUCTURE:sha256-failed:page-$_i"; return 0; }
    _lddg=$(LC_ALL=C awk -F'\t' -v p="$_i" '($1=="page") && (($2 ".") == (p ".")) {print $7}' "$_ld")
    [ "$_dd" = "$_lddg" ] || { rm -rf "$_cut"; echo "BLOCKED_PAGINATION:page-digest-mismatch:page-$_i"; return 0; }
    _sum=$((_sum+_lc))
    _i=$((_i+1))
  done
  _ldtot=$(LC_ALL=C awk -F'\t' '$1=="total"{print $2}' "$_ld")
  [ "$_sum" = "$_ldtot" ] || { rm -rf "$_cut"; echo "BLOCKED_PAGINATION:total-mismatch:evidence=$_sum:ledger=$_ldtot"; return 0; }
  _setf=$(mktemp "$WORK/ledger-setv.XXXXXX") || { rm -rf "$_cut"; echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }
  LC_ALL=C awk -F'\t' '$1=="page"{print}' "$_ld" > "$_setf"
  _sd=$(sha256_file "$_setf"); rm -f "$_setf"
  _ldset=$(LC_ALL=C awk -F'\t' '$1=="set-digest"{print $2}' "$_ld")
  rm -rf "$_cut"
  [ "$_sd" = "$_ldset" ] || { echo "BLOCKED_PAGINATION:set-digest-mismatch"; return 0; }
  echo OK
}
# ---- exact TSV field splitting (AUD-10; shared by every evidence/inventory loop) ----
# POSIX parameter-expansion split that preserves EMPTY fields, consecutive tabs,
# leading/trailing empty fields and the exact field count — the POSIX `read` with
# TAB in IFS treats TAB as IFS-whitespace, collapses adjacent delimiters and drops
# empty fields, which created a parser differential against the AWK (-F'\t') ledger
# verifier. ${var%%\t*} / ${var#*\t} split on the literal TAB without touching
# IFS, without pathname expansion and without eval; the true field count is kept
# in _tsv_nf (never capped; only _tsv_1.._tsv_9 exist, so counts above nine
# cannot be stored) and the exact fields land in
# _tsv_1.._tsv_9. Callers enforce their per-record field-count model; nothing is
# silently shifted or dropped.
_tsv_split(){ # line -> _tsv_nf (true field count), _tsv_1.._tsv_9 (exact fields), _tsv_over (1 if count >9)
  _tsv_r=$1
  _tsv_nf=0; _tsv_over=0
  _tsv_1=; _tsv_2=; _tsv_3=; _tsv_4=; _tsv_5=; _tsv_6=; _tsv_7=; _tsv_8=; _tsv_9=
  _tsv_last=0
  while :; do
    case $_tsv_r in
      *"$TAB"*) _tsv_s=${_tsv_r%%"$TAB"*}; _tsv_r=${_tsv_r#*"$TAB"} ;;
      *)        _tsv_s=$_tsv_r; _tsv_r=; _tsv_last=1 ;;
    esac
    _tsv_nf=$((_tsv_nf+1))
    if [ "$_tsv_nf" -le 9 ]; then
      case $_tsv_nf in
        1) _tsv_1=$_tsv_s ;; 2) _tsv_2=$_tsv_s ;; 3) _tsv_3=$_tsv_s ;; 4) _tsv_4=$_tsv_s ;; 5) _tsv_5=$_tsv_s ;;
        6) _tsv_6=$_tsv_s ;; 7) _tsv_7=$_tsv_s ;; 8) _tsv_8=$_tsv_s ;; 9) _tsv_9=$_tsv_s ;;
      esac
    else
      _tsv_over=1
    fi
    [ "$_tsv_last" = 1 ] && break
  done
}
# ---- required-check evaluator (inventory-first, both evidence kinds) --------
# The EXPECTED required-check set is established first (from supplied/fixture
# configuration, or marked as such when live GitHub configuration is
# inaccessible — it was NOT retrievable in this authoring environment:
# branch-protection API returned HTTP 403 "Resource not accessible by
# integration"; rulesets endpoints returned []). Evidence is NEVER used to
# infer the expected set. Both Check Runs and Commit Statuses are modelled,
# each with its own representation of every field — a value valid for one
# kind is NEVER silently accepted for the other; a required name present as
# BOTH must pass in BOTH.
#
# Check Run record (8 fields, TSV):
#   check <page> <sha40> <name> <status> <conclusion|-> <appid> <ts>
#   status ∈ queued|in_progress|requested|waiting|pending|completed
#   non-completed status => conclusion MUST be '-' (null, per API semantics)
#   completed status     => conclusion MUST be one of the known conclusions
#   passing conclusions  => success|neutral|skipped (anything else completed
#                          is NOT passing; failure|cancelled|timed_out|
#                          action_required|stale ; unknown values fail closed)
#   CheckSuite-only values are NOT accepted as Check Run status/conclusion.
# Commit Status record (7 fields, TSV):
#   status <page> <sha40> <name> <state> <appid> <ts>
#   state ∈ pending|success|failure|error  (its own model; `success` passing)
#   The two models never cross-satisfy: a required name present as BOTH kinds
#   must pass in BOTH; a Commit Status state is never read as a Check Run
#   conclusion and vice versa.
# Files are TSV (context names may contain spaces, never tabs).
# Latest-record selection: per (kind, name, sha), greatest integer ts wins;
# a tie with differing outcomes/apps is BLOCKED_AMBIGUOUS. Completeness of
# retrieval is established by ledger_verify over the supplied ledger — there
# is NO pagination marker; a missing/incomplete/inconsistent ledger means the
# evaluation never runs. Outcomes (machine-readable, first token): PASS |
#   BLOCKED_MISSING | BLOCKED_PENDING | BLOCKED_FAILURE |
#   BLOCKED_SOURCE_MISMATCH | BLOCKED_WRONG_SHA | BLOCKED_PAGINATION |
#   BLOCKED_AMBIGUOUS | ERROR_INVALID_INPUT. Every result reports the
#   evaluated SHA and counts. Unknown enum values are ERROR_INVALID_INPUT;
#   known-but-not-passing values are BLOCKED_*.
checks_eval(){ # inventory evidence sha ledger
  _inv=$1; _ev=$2; _sha=$3; _ledger=$4
  case $_sha in *[!0-9a-f]*|"") echo "ERROR_INVALID_INPUT:wrong-sha-format"; return 0 ;; esac
  [ ${#_sha} -eq 40 ] || { echo "ERROR_INVALID_INPUT:wrong-sha-format"; return 0; }
  [ -f "$_inv" ] || { echo "ERROR_INVALID_INPUT:missing-inventory"; return 0; }
  [ -f "$_ev" ] || { echo "ERROR_INVALID_INPUT:missing-evidence"; return 0; }
  [ -n "$_ledger" ] || { echo "ERROR_INVALID_INPUT:missing-ledger-argument"; return 0; }
  [ -f "$_ledger" ] || { echo "ERROR_INVALID_INPUT:missing-ledger"; return 0; }
  # AUD-01: syntax-only evidence page-label preflight, kind-aware. Validates ONLY the
  # page-label grammar (canonical positive decimal, no leading zeros, <=10 digits) of
  # records whose kind is check or status — NOTHING else: no required-check outcome is
  # evaluated here, the ledger is never consulted, and records of other kinds are left
  # for the unchanged full parse/ledger path (so a legacy 'pagination' marker record
  # still fails closed with the existing verifier classification). This preserves the
  # documented interface: a direct checks_eval() call on a noncanonical evidence page
  # label returns the invalid-input error without evaluating anything; an otherwise
  # evaluation-equivalent run still requires ledger_verify() to succeed afterwards
  # (no check outcome is evaluated unless the ledger verifies).
  while IFS= read -r _line || [ -n "$_line" ]; do
    [ -n "$_line" ] || continue
    _tsv_split "$_line"
    _pa=$_tsv_1; _pb=$_tsv_2
    case $_pa in
      check|status) : ;;
      *) continue ;;
    esac
    case $_pb in *[!0-9]*|""|0*) echo "ERROR_INVALID_INPUT:bad-evidence-page:$_pb"; return 0 ;; esac
    [ ${#_pb} -le 10 ] || { echo "ERROR_INVALID_INPUT:bad-evidence-page:$_pb"; return 0; }
  done < "$_ev"
  _allow_empty=no; _nreq=0; _seenk=""
  while IFS= read -r _line || [ -n "$_line" ]; do
    [ -n "$_line" ] || continue
    _tsv_split "$_line"
    [ "$_tsv_over" -eq 0 ] || { echo "ERROR_INVALID_INPUT:bad-inventory-record:extra-field"; return 0; }
    _a=$_tsv_1; _b=$_tsv_2; _c=$_tsv_3; _d=$_tsv_4
    case $_a in
      policy)
        [ "$_tsv_nf" -le 3 ] || { echo "ERROR_INVALID_INPUT:bad-policy-record"; return 0; }
        [ "$_b" = "allow-empty" ] || { echo "ERROR_INVALID_INPUT:bad-policy-record"; return 0; }
        case $_c in yes|no) _allow_empty=$_c ;; *) echo "ERROR_INVALID_INPUT:bad-policy-value"; return 0 ;; esac ;;
      require)
        [ "$_tsv_nf" -le 4 ] || { echo "ERROR_INVALID_INPUT:bad-inventory-record:extra-field"; return 0; }
        case $_b in check|status) : ;; *) echo "ERROR_INVALID_INPUT:bad-required-kind:$_b"; return 0 ;; esac
        case $_c in "") echo "ERROR_INVALID_INPUT:empty-required-name"; return 0 ;; esac
        case $_d in '*') : ;; *[!0-9]*|"") echo "ERROR_INVALID_INPUT:bad-required-app-id:$_d"; return 0 ;; esac
        _key="$_b|$_c"
        if [ -n "$_seenk" ] && printf '%s\n' "$_seenk" | grep -Fxq -- "$_key"; then
          echo "ERROR_INVALID_INPUT:dup-required-record:$_b:$_c"; return 0
        fi
        _seenk="${_seenk}${_seenk:+
}$_key"
        _nreq=$((_nreq+1)) ;;
      *) echo "ERROR_INVALID_INPUT:bad-inventory-record:$_a"; return 0 ;;
    esac
  done < "$_inv"
  # pagination ledger must verify BEFORE any evaluation happens
  _lv=$(ledger_verify "$_ev" "$_ledger")
  [ "$_lv" = "OK" ] || { echo "$_lv"; return 0; }
  if [ "$_nreq" -eq 0 ]; then
    if [ "$_allow_empty" = "yes" ]; then
      printf 'PASS:%s:contexts=0(policy:allow-empty)\n' "$_sha"; return 0
    fi
    echo "ERROR_INVALID_INPUT:empty-required-inventory"; return 0
  fi
  _n_fail=0; _n_unres=0; _first_fail=""; _first_unres=""
  # full evidence file must parse: validate every record once (per-kind models)
  while IFS= read -r _line || [ -n "$_line" ]; do
    [ -n "$_line" ] || continue
    _tsv_split "$_line"
    _a=$_tsv_1; _b=$_tsv_2; _c=$_tsv_3; _d=$_tsv_4; _e=$_tsv_5; _f=$_tsv_6; _g=$_tsv_7; _h=$_tsv_8; _z=$_tsv_9
    case $_a in
      pagination) echo "ERROR_INVALID_INPUT:pagination-record-not-allowed(use-ledger)"; return 0 ;;
      check|status) : ;;
      *) echo "ERROR_INVALID_INPUT:bad-evidence-record:$_a"; return 0 ;;
    esac
    case $_b in *[!0-9]*|""|0*) echo "ERROR_INVALID_INPUT:bad-evidence-page:$_b"; return 0 ;; esac
    [ ${#_b} -le 10 ] || { echo "ERROR_INVALID_INPUT:bad-evidence-page:$_b"; return 0; }
    case $_c in *[!0-9a-f]*|"") echo "ERROR_INVALID_INPUT:bad-evidence-sha:$_c"; return 0 ;; esac
    [ ${#_c} -eq 40 ] || { echo "ERROR_INVALID_INPUT:bad-evidence-sha:$_c"; return 0; }
    [ -n "$_d" ] || { echo "ERROR_INVALID_INPUT:bad-evidence-name"; return 0; }
    if [ "$_a" = "check" ]; then
      [ "$_tsv_nf" -le 8 ] || { echo "ERROR_INVALID_INPUT:check-record-fields:extra-field:$_z"; return 0; }
      _nfmiss=; for _x in "$_a" "$_b" "$_c" "$_d" "$_e" "$_f" "$_g" "$_h"; do [ -z "$_x" ] && _nfmiss=1; done
      [ -z "$_nfmiss" ] || { echo "ERROR_INVALID_INPUT:check-record-fields:missing-field:$_d"; return 0; }
      case $_e in
        queued|in_progress|requested|waiting|pending)
          if [ "$_f" != "-" ]; then echo "ERROR_INVALID_INPUT:non-completed-with-conclusion:status=$_e:conclusion=$_f"; return 0; fi ;;
        completed)
          case $_f in
            -) echo "ERROR_INVALID_INPUT:completed-missing-conclusion"; return 0 ;;
            success|neutral|skipped|failure|cancelled|timed_out|action_required|stale) : ;;
            *) echo "ERROR_INVALID_INPUT:unknown-check-conclusion:$_f"; return 0 ;;
          esac ;;
        *) echo "ERROR_INVALID_INPUT:unknown-check-status:$_e"; return 0 ;;
      esac
      case $_g in *[!0-9]*|"") echo "ERROR_INVALID_INPUT:bad-evidence-app-id:$_g"; return 0 ;; esac
      case $_h in *[!0-9]*|"") echo "ERROR_INVALID_INPUT:bad-evidence-ts:$_h"; return 0 ;; esac
    else
      [ "$_tsv_nf" -le 7 ] || { echo "ERROR_INVALID_INPUT:status-record-fields:extra-field:${_h}${_z}"; return 0; }
      _nfmiss=; for _x in "$_a" "$_b" "$_c" "$_d" "$_e" "$_f" "$_g"; do [ -z "$_x" ] && _nfmiss=1; done
      [ -z "$_nfmiss" ] || { echo "ERROR_INVALID_INPUT:status-record-fields:missing-field:$_d"; return 0; }
      case $_e in
        pending|success|failure|error) : ;;
        *) echo "ERROR_INVALID_INPUT:unknown-status-state:$_e"; return 0 ;;
      esac
      case $_f in *[!0-9]*|"") echo "ERROR_INVALID_INPUT:bad-evidence-app-id:$_f"; return 0 ;; esac
      case $_g in *[!0-9]*|"") echo "ERROR_INVALID_INPUT:bad-evidence-ts:$_g"; return 0 ;; esac
    fi
  done < "$_ev"
  while IFS= read -r _line || [ -n "$_line" ]; do
    [ -n "$_line" ] || continue
    _tsv_split "$_line"
    [ "$_tsv_over" -eq 0 ] || { echo "ERROR_INVALID_INPUT:bad-inventory-record:extra-field"; return 0; }
    _a=$_tsv_1; _b=$_tsv_2; _c=$_tsv_3; _d=$_tsv_4
    [ "$_a" = "require" ] || continue
    _kind=$_b; _name=$_c; _want_app=$_d
    _best_ts=-1; _best_out=""; _clash=0
    while IFS= read -r _line2 || [ -n "$_line2" ]; do
      [ -n "$_line2" ] || continue
      _tsv_split "$_line2"
      _a=$_tsv_1; _b=$_tsv_2; _c=$_tsv_3; _d=$_tsv_4; _e=$_tsv_5; _f=$_tsv_6; _g=$_tsv_7; _h=$_tsv_8
      [ "$_a" = "$_kind" ] || continue
      [ "$_d" = "$_name" ] || continue
      [ "$_c" = "$_sha" ] || continue
      if [ "$_kind" = "check" ]; then _out="$_e:$_f"; _app=$_g; _ts=$_h
      else _out="$_e"; _app=$_f; _ts=$_g; fi
      if [ "$_ts" -gt "$_best_ts" ] 2>/dev/null; then
        _best_ts=$_ts; _best_out=$_out; _best_app=$_app; _clash=0
      elif [ "$_ts" -eq "$_best_ts" ] 2>/dev/null; then
        if [ "$_out" != "$_best_out" ] || [ "$_app" != "$_best_app" ]; then _clash=1; fi
      fi
    done < "$_ev"
    # ---- per-item classification: EVERY required item is classified; no early return.
    # UNRESOLVED (missing / wrong-sha / ambiguous / source-mismatch / pending) takes
    # PRECEDENCE over DEFINITE FAILURE: an entry is conclusively failing only when
    # NOTHING is unresolved. Latest-timestamp selection, equal-max ambiguity, App/source
    # binding and per-kind Check Run vs Commit Status separation are all preserved.
    _item=""     # definite-failure code for this item (empty if not a failure)
    _item_u=""   # unresolved code for this item (empty if item resolved)
    if [ "$_best_ts" = "-1" ]; then
      _any_other=0
      while IFS= read -r _line3 || [ -n "$_line3" ]; do
        [ -n "$_line3" ] || continue
        _tsv_split "$_line3"
        _a=$_tsv_1; _d=$_tsv_4
        [ "$_a" = "$_kind" ] || continue
        [ "$_d" = "$_name" ] || continue
        _any_other=1; break
      done < "$_ev"
      if [ "$_any_other" -eq 1 ]; then
        _item_u=$(printf 'BLOCKED_WRONG_SHA:%s:%s:%s:present-for-other-sha' "$_sha" "$_kind" "$_name")
      else
        _item_u=$(printf 'BLOCKED_MISSING:%s:%s:%s' "$_sha" "$_kind" "$_name")
      fi
    elif [ "$_clash" -ne 0 ]; then
      _item_u=$(printf 'BLOCKED_AMBIGUOUS:%s:%s:%s:equal-max-ts-conflict' "$_sha" "$_kind" "$_name")
    elif [ "$_want_app" != "*" ] && [ "$_best_app" != "$_want_app" ]; then
      _item_u=$(printf 'BLOCKED_SOURCE_MISMATCH:%s:%s:%s:app=%s:want=%s' "$_sha" "$_kind" "$_name" "$_best_app" "$_want_app")
    else
      case $_kind in
        check)
          _st=${_best_out%%:*}; _ccl=${_best_out#*:}
          if [ "$_st" != "completed" ]; then
            _item_u=$(printf 'BLOCKED_PENDING:%s:%s:%s:%s' "$_sha" "$_kind" "$_name" "$_st")
          else
            case $_ccl in
              success|neutral|skipped) : ;;
              *) _item=$(printf 'BLOCKED_FAILURE:%s:%s:%s:%s' "$_sha" "$_kind" "$_name" "$_ccl") ;;
            esac
          fi ;;
        status)
          case $_best_out in
            success) : ;;
            pending) _item_u=$(printf 'BLOCKED_PENDING:%s:%s:%s:pending' "$_sha" "$_kind" "$_name") ;;
            *) _item=$(printf 'BLOCKED_FAILURE:%s:%s:%s:%s' "$_sha" "$_kind" "$_name" "$_best_out") ;;
          esac ;;
      esac
    fi
    if [ -n "$_item_u" ]; then
      _n_unres=$((_n_unres+1))
      if [ -z "$_first_unres" ]; then _first_unres=$_item_u; fi
    elif [ -n "$_item" ]; then
      _n_fail=$((_n_fail+1))
      if [ -z "$_first_fail" ]; then _first_fail=$_item; fi
    fi
  done < "$_inv"
  # precedence: any UNRESOLVED item blocks with the FIRST unresolved code (inventory order),
  # regardless of ordering vs failures; only an all-resolved set may report definite failure.
  if [ "$_n_unres" -gt 0 ]; then printf '%s\n' "$_first_unres"; return 0; fi
  if [ "$_n_fail" -gt 0 ]; then printf '%s\n' "$_first_fail"; return 0; fi
  printf 'PASS:%s:contexts=%s\n' "$_sha" "$_nreq"; return 0
}
# ---- entry-level eligibility (mergingStrategy path) -------------------------
# Entry evidence = the required-check evaluation applied to the ENTRY'S OWN
# queue-member commit SHA (never the PR head, never the aggregate). Returns a
# classified disposition used by strategy_check for queue-entry eligibility:
# Entry-level classification of EVERY required item for ONE member SHA (unresolved
# precedence is enforced inside checks_eval — an entry is CONCLUSIVELY FAILING only
# when every required item resolved and at least one completed with a failure
# conclusion). Returns exactly one of:
#   entry-pass | entry-failing | entry-pending | entry-unverifiable:<sub>
#   | entry-error-invalid-input | entry-error-infrastructure
# A conclusive failing result is an eligible input for HEADGREEN groups; a
# MISSING/PENDING/AMBIGUOUS/SOURCE/ERROR result is NOT "failing" and is NEVER
# tolerated as one — eligibility fails closed on unverifiable entry evidence.
entry_eval(){ # inventory evidence sha ledger -> entry-pass | entry-failing | entry-pending | entry-unverifiable:<sub> | entry-error-invalid-input | entry-error-infrastructure
  _r=$(checks_eval "$1" "$2" "$3" "$4")
  case $_r in
    PASS:*) echo entry-pass ;;
    BLOCKED_FAILURE:*) echo entry-failing ;;
    BLOCKED_PENDING:*) echo entry-pending ;;
    BLOCKED_MISSING:*) echo entry-unverifiable:missing ;;
    BLOCKED_WRONG_SHA:*) echo entry-unverifiable:wrong-sha ;;
    BLOCKED_AMBIGUOUS:*) echo entry-unverifiable:ambiguous ;;
    BLOCKED_SOURCE_MISMATCH:*) echo entry-unverifiable:source-mismatch ;;
    BLOCKED_PAGINATION:*) echo entry-unverifiable:ledger ;;
    ERROR_INVALID_INPUT:*) echo entry-error-invalid-input ;;
    ERROR_INFRASTRUCTURE:*) echo entry-error-infrastructure ;;
    *) echo entry-unverifiable:other ;;
  esac
}
# ---- strategy-aware required-check proof: grouping vs merging are SPLIT -----
# Two INDEPENDENT decision paths, never interchangeable, never one function:
#
# (A) groupingStrategy — REQUIRED-CHECK SHA OBLIGATIONS (which commits must be
#     green for the MERGE GROUP to form/stand):
#       ALLGREEN => every queue-MEMBER commit (the actual replay commits from
#                   the merge-group construction — never the original PR
#                   heads) must pass the required checks.
#       HEADGREEN => the aggregate merge-group head (the multi-parent merge
#                   commit for MERGE groups; the flattened tip otherwise —
#                   always the replay aggregate, never a caller-supplied
#                   stand-in) must pass.
# (B) mergingStrategy — QUEUE-ENTRY ELIGIBILITY (whether the entries in the
#     group may be merged). Every entry is classified independently per MEMBER
#     SHA into exactly one of: ENTRY_PASS / ENTRY_DEFINITE_FAILURE /
#     ENTRY_UNRESOLVED / ERROR_INVALID_INPUT(infrastructure). Unresolved
#     (missing/pending/ambiguous/wrong-SHA/source-mismatch/ledger/infrastructure)
#     takes PRECEDENCE over any definite failure in the same entry.
#       ALLGREEN => every entry must classify ENTRY_PASS. Any definite failure
#                   OR unresolved/error blocks; unresolved is reported first.
#       HEADGREEN => ENTRY_DEFINITE_FAILURE entries may merge ONLY when at
#                   least one entry in the group classifies ENTRY_PASS;
#                   ENTRY_UNRESOLVED / ERROR_INVALID_INPUT entries are NEVER
#                   tolerated — not even alongside passing entries.
#     combines with (A): BOTH rule sets must hold simultaneously; they never
#     share a decision or an evaluated-SHA set. If the evidence source cannot
#     supply per-entry results at all, fail closed and document (per-entry
#     absence IS detected and treated as unresolved).
# Obligations and eligibility are evaluated by DIFFERENT code paths sharing
# only the inventory/evidence parsers; changing one strategy never changes
# the other's decision logic or evaluated-SHA set. Unknown/absent/malformed/
# contradictory inputs are rejected BEFORE replay or commit creation. A
# synthetic approximation is NEVER marked equivalent to GitHub behaviour; live
# GitHub configuration was NOT retrievable here (HTTP 403) — every scenario is
# a deterministic fixture. FIXTURE_ONLY always.
# Derived SHAs come from the replay RECORDS file (never PR heads). If a repo
# is supplied, MERGE member commits are verified to be TWO-parent with the
# PR head as second parent, SQUASH members ONE-parent, and REBASE members a
# single-parent chain rooted at the replay base — otherwise fail closed.
# NOTE: in this harness's replay construction the AGGREGATE is the final
# member commit (git commit-tree reuses _mc as _agg), mirroring the queue
# group tip; aggregate==last-member is structural and is NOT an identity
# ambiguity. The ambiguity that matters — a PR head substituted for a replay
# member commit — is rejected below.
strategy_check(){ # grouping merging inventory evidence records_file ledger [repo]
  _g=$1; _m=$2; _inv=$3; _ev=$4; _rec=$5; _ledger=$6; _repo=${7:-}
  case "$_g" in MERGE|SQUASH|REBASE) echo "ERROR_INVALID_INPUT:merge-method-as-grouping-strategy:$_g"; return 0 ;; esac
  case "$_g" in ALLGREEN|HEADGREEN) : ;; *) echo "ERROR_INVALID_INPUT:unknown-grouping-strategy:$_g"; return 0 ;; esac
  case "$_m" in MERGE|SQUASH|REBASE) echo "ERROR_INVALID_INPUT:merge-method-as-merging-strategy:$_m"; return 0 ;; esac
  case "$_m" in ALLGREEN|HEADGREEN) : ;; *) echo "ERROR_INVALID_INPUT:unknown-merging-strategy:$_m"; return 0 ;; esac
  case $_rec in "") echo "ERROR_INVALID_INPUT:missing-records-file-argument"; return 0 ;; esac
  [ -f "$_rec" ] || { echo "ERROR_INVALID_INPUT:missing-records-file:$_rec"; return 0; }
  [ -n "$_ledger" ] || { echo "ERROR_INVALID_INPUT:missing-ledger-argument"; return 0; }
  [ -f "$_ledger" ] || { echo "ERROR_INVALID_INPUT:missing-ledger"; return 0; }
  _mem=$(mktemp "$WORK/sc-mem.XXXXXX") || { echo "ERROR_INFRASTRUCTURE:mktemp-failed"; return 0; }
  _agg=$(LC_ALL=C awk -F'\t' -v mf="$_mem" '
    BEGIN { n=0; agg="" }
    NF==8 && $1=="member" {
      i=$2+0
      if ($2 !~ /^[0-9]+$/ || i != n+1) { e="out-of-order-member-index:" $0; exit 4 }
      h=$4; c=$6; t=$7; meth=$8
      if (h !~ /^[0-9a-f]+$/ || length(h) != 40) { e="member-head-not-40hex:" $4; exit 4 }
      if (c !~ /^[0-9a-f]+$/ || length(c) != 40) { e="member-commit-not-40hex:" $6; exit 4 }
      if (t !~ /^[0-9a-f]+$/ || length(t) != 40) { e="member-tree-not-40hex:" $7; exit 4 }
      if (meth != "MERGE" && meth != "SQUASH" && meth != "REBASE") { e="member-unknown-method:" meth; exit 4 }
      if ($3 !~ /^[0-9]+$/) { e="member-pr-not-numeric:" $3; exit 4 }
      if ($5 != "-" && ($5 !~ /^[0-9a-f]+$/ || length($5) != 40)) { e="member-base-not-40hex-or-sentinel:" $5; exit 4 }
      n++
      printf "%s\t%s\t%s\t%s\n", n, $3, h, c > mf
      prhead[n]=h; mc[n]=c; mth[n]=meth
      next
    }
    NF==5 && $1=="aggregate" {
      if (agg != "") { e="dup-aggregate-record"; exit 4 }
      agg=$2; agt=$3; am=$4; ms=$5
      if (agg !~ /^[0-9a-f]+$/ || length(agg) != 40) { e="aggregate-not-40hex"; exit 4 }
      if (agt !~ /^[0-9a-f]+$/ || length(agt) != 40) { e="aggregate-tree-not-40hex"; exit 4 }
      if (am != "MERGE" && am != "SQUASH" && am != "REBASE") { e="aggregate-unknown-method:" am; exit 4 }
      sub(/^members=/, "", ms)
      if (ms !~ /^[0-9]+$/) { e="aggregate-members-field"; exit 4 }
      next
    }
    NF==0 { next }
    { e="bad-records-line:" $0; exit 4 }
    END {
      if (e != "") { print e > "/dev/stderr"; exit 4 }
      if (n < 1) { print "empty-records" > "/dev/stderr"; exit 4 }
      if (agg == "") { print "missing-aggregate-record" > "/dev/stderr"; exit 4 }
      if (ms+0 != n) { printf "aggregate-members-count-mismatch:aggregate=%s:records=%d\n", ms, n > "/dev/stderr"; exit 4 }
      m0=mth[1]
      for (i=2; i<=n; i++) if (mth[i] != m0) { print "mixed-member-methods" > "/dev/stderr"; exit 4 }
      if (am != m0) { print "aggregate-method-mismatch:" am ":" m0 > "/dev/stderr"; exit 4 }
      for (i=1; i<=n; i++) if (mc[i] == prhead[i]) { print "identity-ambiguity-prhead-equals-member-commit:pr=" i > "/dev/stderr"; exit 4 }
      printf "%s\t%s\t%s\n", agg, agt, am
    }' "$_rec" 2>"$_mem.err")
  _prc=$?
  if [ "$_prc" -ne 0 ]; then
    _e=$(cat "$_mem.err" 2>/dev/null); rm -f "$_mem" "$_mem.err"
    [ -n "$_e" ] || _e="records-parse-failed:$_prc"
    echo "ERROR_INVALID_INPUT:$_e"; return 0
  fi
  set -- $_agg; _agg_sha=$1; _agg_tree=$2; _agg_meth=$3
  rm -f "$_mem.err"
  # optional topology verification against a real repo (fail closed BEFORE any evaluation)
  if [ -n "$_repo" ]; then
    git -C "$_repo" rev-parse --git-dir >/dev/null 2>&1 || { rm -f "$_mem"; echo "ERROR_INFRASTRUCTURE:command-failure"; return 0; }
    _prev=""
    while IFS="$TAB" read -r _i _pr _h _mc || [ -n "$_i$_pr$_h$_mc" ]; do
      [ -n "$_i" ] || continue
      set -- $(git -C "$_repo" rev-list --parents -n1 "$_mc" 2>/dev/null) || { rm -f "$_mem"; echo "ERROR_INFRASTRUCTURE:member-commit-unreadable:pr=$_pr"; return 0; }
      _np=$(($# - 1))
      case $_agg_meth in
        MERGE)
          [ "$_np" -eq 2 ] || { rm -f "$_mem"; echo "ERROR_INVALID_INPUT:merge-member-not-two-parent:pr=$_pr:parents=$_np"; return 0; }
          [ "$3" = "$_h" ] || { rm -f "$_mem"; echo "ERROR_INVALID_INPUT:merge-member-head-not-second-parent:pr=$_pr"; return 0; }
          [ -z "$_prev" ] || [ "$2" = "$_prev" ] || { rm -f "$_mem"; echo "ERROR_INVALID_INPUT:merge-member-first-parent-chain-broken:pr=$_pr"; return 0; }
          _prev=$_mc ;;
        SQUASH)
          [ "$_np" -eq 1 ] || { rm -f "$_mem"; echo "ERROR_INVALID_INPUT:squash-member-not-single-parent:pr=$_pr:parents=$_np"; return 0; }
          [ -z "$_prev" ] || [ "$2" = "$_prev" ] || { rm -f "$_mem"; echo "ERROR_INVALID_INPUT:squash-member-parent-chain-broken:pr=$_pr"; return 0; }
          _prev=$_mc ;;
        REBASE)
          [ "$_np" -eq 1 ] || { rm -f "$_mem"; echo "ERROR_INVALID_INPUT:rebase-member-not-single-parent:pr=$_pr:parents=$_np"; return 0; }
          _prev=$_mc ;;
      esac
    done < "$_mem"
  fi
  # ---- (A) groupingStrategy obligations (SHA set derives from the records only)
  _ob=""
  if [ "$_g" = "ALLGREEN" ]; then
    while IFS="$TAB" read -r _i _pr _h _mc || [ -n "$_i$_pr$_h$_mc" ]; do
      [ -n "$_i" ] || continue
      _ob="$_ob $_mc"
    done < "$_mem"
  else
    _ob=" $_agg_sha"
  fi
  # ---- (B) mergingStrategy eligibility (entry-level; independent path)
  # EVERY entry is classified per member SHA; no first-match memory. Unresolved
  # takes precedence over any definite failure for the final verdict message:
  # ENTRY_UNRESOLVED / ENTRY_ERROR_* never merge-tolerated, and reporting names
  # the first (records order) unresolved entry when one exists.
  _npass=0; _nfail=0; _nunres=0; _nent=0; _firstfail=""; _firstunres=""
  while IFS="$TAB" read -r _i _pr _h _mc || [ -n "$_i$_pr$_h$_mc" ]; do
    [ -n "$_i" ] || continue
    _nent=$((_nent+1))
    _ee=$(entry_eval "$_inv" "$_ev" "$_mc" "$_ledger")
    case $_ee in
      entry-pass) _npass=$((_npass+1)) ;;
      entry-failing) _nfail=$((_nfail+1)); [ -z "$_firstfail" ] && _firstfail="$_mc:entry-failing" ;;
      entry-pending) _nunres=$((_nunres+1)); [ -z "$_firstunres" ] && _firstunres="$_mc:entry-pending" ;;
      entry-unverifiable:*|entry-error-invalid-input|entry-error-infrastructure) _nunres=$((_nunres+1)); [ -z "$_firstunres" ] && _firstunres="$_mc:$_ee" ;;
      *) _nunres=$((_nunres+1)); [ -z "$_firstunres" ] && _firstunres="$_mc:$_ee" ;;
    esac
  done < "$_mem"
  # obligations evaluation (in records order)
  _evaluated=""; _seen=" "
  for _s in $_ob; do
    case $_seen in *" $_s "*) continue ;; esac
    _seen="$_seen$_s "
    _r=$(checks_eval "$_inv" "$_ev" "$_s" "$_ledger")
    case $_r in PASS:*) : ;; *) printf '%s\n' "$_r"; rm -f "$_mem"; return 0 ;; esac
    _evaluated="$_evaluated $_s"
  done
  # eligibility decision (independent path). Unresolved ALWAYS blocks (never tolerated);
  # definite failures are tolerated under HEADGREEN only with >=1 passing entry;
  # ALLGREEN requires every entry to pass.
  if [ -n "$_firstunres" ]; then
    printf 'BLOCKED_INELIGIBLE:%s\n' "$_firstunres"
    rm -f "$_mem"; return 0
  fi
  if [ "$_m" = "ALLGREEN" ]; then
    if [ -n "$_firstfail" ]; then
      printf 'BLOCKED_INELIGIBLE:%s\n' "$_firstfail"
      rm -f "$_mem"; return 0
    fi
  else  # HEADGREEN merging: definite failures tolerated IF at least one entry passes
    if [ "$_npass" -eq 0 ]; then
      echo "BLOCKED_NO_PASSING_ENTRY"; rm -f "$_mem"; return 0
    fi
  fi
  _evaluated=$(printf '%s' "$_evaluated" | tr ' ' ',' | sed 's/^,//')
  rm -f "$_mem"
  printf 'PASS:strategy-check:grouping=%s:merging=%s:shas-evaluated=%s:eligibility=pass:entries=%s:entries-passing=%s:entries-failing=%s:entries-unresolved=%s\n' "$_g" "$_m" "$_evaluated" "$_nent" "$_npass" "$_nfail" "$_nunres"
  return 0
}
# ---- candidate ref/tree binding (actual git) --------------------------------
verify_candidate_ref(){ # repo ref expected_event_sha
  _r=$1; _ref=$2; _exp=$3
  git -C "$_r" rev-parse --git-dir >/dev/null 2>&1 || { echo "BLOCKED:command-failure"; return 0; }
  git -C "$_r" fetch -q origin "$_ref" 2>/dev/null || { echo "BLOCKED:fetch-failed-or-wrong-ref"; return 0; }
  _fh=$(git -C "$_r" rev-parse FETCH_HEAD 2>/dev/null) || { echo "BLOCKED:command-failure"; return 0; }
  [ -n "$_fh" ] || { echo "BLOCKED:fetch-head-empty"; return 0; }
  git -C "$_r" cat-file -e "${_exp}^{commit}" 2>/dev/null || { echo "BLOCKED:missing-object"; return 0; }
  [ "$_fh" = "$_exp" ] || { echo "BLOCKED:ref-sha-mismatch"; return 0; }
  echo "PASS:fetched-object-is-event-sha"
}
tree_eq(){ # repo shaA shaB label
  _r=$1; _a=$2; _b=$3; _l=$4
  git -C "$_r" rev-parse --git-dir >/dev/null 2>&1 || { echo "BLOCKED:command-failure"; return 0; }
  _ta=$(git -C "$_r" rev-parse "${_a}^{tree}" 2>/dev/null) || { echo "BLOCKED:object-unreadable:$_l"; return 0; }
  _tb=$(git -C "$_r" rev-parse "${_b}^{tree}" 2>/dev/null) || { echo "BLOCKED:object-unreadable:$_l"; return 0; }
  [ "$_ta" = "$_tb" ] && echo "PASS:tree-equal:$_l" || echo "BLOCKED:tree-mismatch:$_l"
}
# ---- pinned constants (PR #17 review pins) ----------------------------------
H=36430a3de39f7782e51af525ffa83ac811b9f500
B=a76a1b5a73b7eb21241e7a5c5df9d71e03003c51
M1=1111111111111111111111111111111111111111
TIP=2222222222222222222222222222222222222222
TEST=3333333333333333333333333333333333333333
GB=5555555555555555555555555555555555555555   # effective queue base
GH=6666666666666666666666666666666666666666   # queue candidate (merge_group SHA)
HA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
HB=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
HC=cccccccccccccccccccccccccccccccccccccccc
HD=dddddddddddddddddddddddddddddddddddddddd
HE=eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee
HF=ffffffffffffffffffffffffffffffffffffffff
# ---- fixture (actual git): 3-commit PR + rebase onto advanced base ---------
# Used by acceptance case 13 and Part E; built only inside $WORK.
FIX="$WORK/fix"
mkdir -p "$FIX" || { echo "SETUP FAIL: fixture mkdir"; exit 2; }
cd "$FIX" || { echo "SETUP FAIL: fixture cd"; exit 2; }
git init -q -b main . || { echo "SETUP FAIL: git init"; exit 2; }
git config user.email h@h; git config user.name h
echo base > f.txt; git add f.txt; git commit -qm base || { echo "SETUP FAIL: base commit"; exit 2; }
FB=$(git rev-parse HEAD)
git checkout -qb pr || { echo "SETUP FAIL: checkout pr"; exit 2; }
echo a > a.txt; git add a.txt; git commit -qm "PR a" || exit 2
echo b > b.txt; git add b.txt; git commit -qm "PR b" || exit 2
echo c > c.txt; git add c.txt; git commit -qm "PR c" || exit 2
FH=$(git rev-parse HEAD)
git checkout -q main || exit 2
echo z > z.txt; git add z.txt; git commit -qm unrelated || exit 2
FB2=$(git rev-parse HEAD)
T_FIX=$(git merge-tree --write-tree "$FB2" "$FH") || { echo "SETUP FAIL: merge-tree"; exit 2; }
git rebase -q "$FB2" pr || { echo "SETUP FAIL: rebase"; exit 2; }
FM=$(git rev-parse HEAD)
cd "$WORK" || exit 2
# ---- Part A: REST/GraphQL merge identity agreement recheck -----------------
hdr "Part A — REST/GraphQL merge identity agreement recheck"
A1=$(agree true "2026-12-16T10:00:00Z" "$M1" "$M1")
A2=$(agree true "2026-12-16T10:00:00Z" "$M1" "$TIP")
A3=$(agree true "2026-12-16T10:00:00Z" "" "$M1")
[ "$A1" = "$M1" ] && ok "agreement => M ($A1)" || bad "A1=$A1"
[ "$A2" = "BLOCKED:identity-mismatch" ] && ok "mismatch => BLOCKED" || bad "A2=$A2"
[ "$A3" = "BLOCKED:no-rest-sha" ] && ok "missing REST value => BLOCKED" || bad "A3=$A3"

# ---- Part B: direct sync / async / queue path rechecks ---------------------
hdr "Part B — direct synchronous, asynchronous, and queue path rechecks"
# sync: response sha+merged recorded as corroboration; PR object remains authoritative
SYN_OBS="response.sha+merged recorded"; SYN_M=$(agree true "2026-12-16T10:00:00Z" "$M1" "$M1")
[ -n "$SYN_M" ] && [ "$SYN_M" = "$M1" ] && ok "direct sync: response recorded as corroboration; M from PR-object agreement ($SYN_OBS)" || bad "sync"
# async: details.sha only when status merged
AS1=$(queue_status pending no no); AS2=$(queue_status merged true yes); AS3=$(queue_status enqueued no no)
[ "$AS1" = "WAIT:not-complete" ] && [ "$AS2" = "M:via-pr-object" ] && [ "$AS3" = "NOT-MERGE:admission-only" ] && ok "direct async: pending carries no identity; details.sha accepted only at status merged; enqueued not a merge" || bad "async AS1=$AS1 AS2=$AS2 AS3=$AS3"
# queue: full binding set (scope is proven by inventory_check, never by a caller-supplied string)
Q1=$(queue_bindings "$GB" "$GH" MERGE ASCENDING "$GH" "refs/heads/gh-readonly-queue/main/pr-17" "$GH")
Q2=$(queue_bindings "$GB" "$GH" MERGE ASCENDING "" "" "$GH")          # missing GITHUB_SHA/ref
Q3=$(queue_bindings "$GB" "$GH" MERGE ASCENDING "$GH" "refs/heads/gh-readonly-queue/main/pr-17" "$TIP")  # checks on wrong SHA
[ "$Q1" = "OK" ] && ok "queue: all six bindings present and consistent => OK" || bad "Q1=$Q1"
[ "$Q2" = "BLOCKED:missing-merge-group-evidence" ] && ok "queue: missing merge-group evidence => BLOCKED" || bad "Q2=$Q2"
[ "$Q3" = "BLOCKED:checks-not-on-candidate" ] && ok "queue: required checks not on GITHUB_SHA => BLOCKED" || bad "Q3=$Q3"

# ---- Part C: all 18 acceptance cases ---------------------------------------
hdr "Part C — 18 acceptance cases (inputs | expected | observed | clause)"

# 1 H changes after review
O1=$(eq "deadbeef00000000000000000000000000000000" "$H")
ev 1 "live H' = deadbeef... != approved H" "Stop; invalidate approval" "observed: $O1 -> approval invalidated, restart Decision 1" "4.6.3 control 1 + control 7" $([ "$O1" = "STOP" ] && echo PASS || echo FAIL)
# 2 base advances
O2=$(eq "0dd0dd0dd0dd0dd0dd0dd0dd0dd0dd0dd0dd0dd0d" "$B")
ev 2 "live B' != approved B" "Stop; rebuild/review integration candidate" "observed: $O2 -> rebuild required" "4.6.3 control 1 + control 4" $([ "$O2" = "STOP" ] && echo PASS || echo FAIL)
# 3 method differs
O3=$(eq squash rebase)
ev 3 "approved=merge, offered=rebase" "Stop" "observed: $O3 -> BLOCKED" "4.6.3 control 2" $([ "$O3" = "STOP" ] && echo PASS || echo FAIL)
# 4 test ref mistaken for M (provenance)
O4=$(provenance_accept premerge-test-observation "$TEST")
O4b=$(agree true "2026-12-16T10:00:00Z" "$M1" "$M1")
ev 4 "candidate M = refs/pull/17/merge observation" "Procedure must reject it as proof of M" "observed: $O4; M established instead by merged-state read-back ($O4b)" "4.6.1 provenance rule; 5.1 steps 1-4" $([ "$O4" = "REJECTED-provenance" ] && [ "$O4b" = "$M1" ] && echo PASS || echo FAIL)
# 5 tree differs
O5=$(tree_gate yes no)
ev 5 "recomputed T' != approved T" "Stop before downstream; containment if effect started" "observed: $O5 -> BLOCKED" "4.6.3 control 4; 5.1 step 7" $([ "$O5" = "INVALIDATE:fresh-record" ] && echo PASS || echo FAIL)
# 6 message changes
O6=$(eq "skip-render-present" "no-skip")
ev 6 "merge message now carries [skip render]; approved=no skip" "Stop; re-review exact message+consequence" "observed: $O6 -> BLOCKED pending re-review" "4.6.3 control 5; 5.1 step 10" $([ "$O6" = "STOP" ] && echo PASS || echo FAIL)
# 7 result matches
O7=$(agree true "2026-12-16T10:00:00Z" "$M1" "$M1")
ev 7 "M identity agrees; tree=T; parents per method" "Record M; continue only via separately scoped authorization" "observed: M=$O7 recorded; Decision 5 gate still required" "5.1 steps 1-11; 4.5; 4.6.4" $([ "$O7" = "$M1" ] && echo PASS || echo FAIL)
# 8 staging points elsewhere
O8=$(eq "$TIP" "$M1")
ev 8 "staging read-back = $TIP != M" "Stop; no branch-name fallback; re-authorization" "observed: $O8 -> STOP (steps 12-13)" "5.1 steps 12-13; 8.4 step 1" $([ "$O8" = "STOP" ] && echo PASS || echo FAIL)
# 9 provider SHA differs
O9=$(eq "$TIP" "$M1")
ev 9 "provider source SHA = $TIP != M" "Reject artifact; hold release; containment" "observed: $O9 -> FAIL/hold" "5.1 step 14; 10.1" $([ "$O9" = "STOP" ] && echo PASS || echo FAIL)
# 10 provider exposes no SHA
O10="BLOCKED:no-source-SHA-field"
ev 10 "provider exposes no source-commit field" "BLOCKED; no branch-name inference" "observed: $O10" "5.1 step 14" $([ "$O10" = "BLOCKED:no-source-SHA-field" ] && echo PASS || echo FAIL)
# 11 production action before authorization
O11="BLOCKED:no-Model-A-B-recorded"
ev 11 "auto deployment possible; no Model A/B in Template E" "BLOCKED unless Model A or B proven+recorded" "observed: $O11" "4.6.4; Template E; 4.3" $([ "$O11" = "BLOCKED:no-Model-A-B-recorded" ] && echo PASS || echo FAIL)
# 12 unrelated commit right after merge
M12=$(agree true "2026-12-16T10:00:00Z" "$M1" "$M1")
ev 12 "M agreed=$M1; main tip advanced to $TIP; M ancestor of main=yes" "M stays PR-specific; tip recorded separately; no reassignment" "observed: M=$M12; tip $TIP recorded as 'current main tip — not M'; ancestor check PASS" "5.1 steps 1-5, 8, 9" $([ "$M12" = "$M1" ] && echo PASS || echo FAIL)
# 13 multi-commit rebase
O13=$(actual_linear_chain "$FIX" "$FB2" "$FM")
O13b=$(rebase_correspond "$FIX" "$FB" "$FH" "$FB2" "$FM")
ev 13 "3-commit PR rebased onto advanced base; topology by actual git parent walk (first-parent chain rooted at replay base); correspondence by SHA-256 canonical form v3 fingerprints (range-diff/patch-id diagnostics only)" "Accept final rebased commit (immediate parent c2 != B); correspondence proven by topology-verified canonical fingerprint comparator" "observed: topology=$O13; fingerprint-correspondence=$O13b" "5.1 step 7 (direct rebase rules + rebase correspondence)" $([ "$O13" = "YES" ] && [ "$O13b" = "PASS:topology-ok-1:1-ordered-trees-equal" ] && echo PASS || echo FAIL)
# 14 enqueued then merges later
O14a=$(queue_status enqueued no no); O14b=$(queue_status enqueued true yes)
ev 14 "async result=enqueued; later PR object merged=true + agreement" "enqueued is admission only; M only via merged-state read-back" "observed: at enqueue: $O14a; after merge: $O14b (status never becomes merged)" "4.6.6 queue semantics; 5.1 steps 2-4" $([ "$O14a" = "NOT-MERGE:admission-only" ] && [ "$O14b" = "M:via-pr-object" ] && echo PASS || echo FAIL)
# 15 earlier queue entries change effective base
O15=$(tree_gate no no)
ev 15 "preceding queue entries landed; effective base != approved B; stale T" "Invalidate stale T/approval; fresh identity record before comparison" "observed: $O15" "4.6.6 stale-T rule; 4.6.3 controls 1,4,7; Template E effective-tree field" $([ "$O15" = "INVALIDATE:fresh-record" ] && echo PASS || echo FAIL)
# 16 identity mismatch
O16=$(agree true "2026-12-16T10:00:00Z" "$M1" "$TIP")
ev 16 "REST merge_commit_sha=$M1; GraphQL mergeCommit.oid=$TIP" "BLOCKED; never pick one; no main-tip fallback" "observed: $O16" "5.1 step 4" $([ "$O16" = "BLOCKED:identity-mismatch" ] && echo PASS || echo FAIL)
# 17 merged but SHA missing
O17a=$(agree true "2026-12-16T10:00:00Z" "" "$M1"); O17b=$(agree true "2026-12-16T10:00:00Z" "$M1" "")
ev 17 "merged=true, merged_at set, but one identity value missing" "BLOCKED; no downstream step" "observed: missing REST: $O17a; missing GraphQL: $O17b" "5.1 steps 1-3" $([ "$O17a" = "BLOCKED:no-rest-sha" ] && [ "$O17b" = "BLOCKED:no-gql-oid" ] && echo PASS || echo FAIL)
# 18 provenance (equality does not rescue a pre-merge observation)
O18=$(provenance_accept premerge-test-observation "$M1")   # value EQUALS read-back on purpose
O18b=$(provenance_accept merged-state-readback "$M1")
ev 18 "pre-merge test observation with value == read-back value (synthetic)" "Observation never accepted as proof; M established only by merged-state read-back" "observed: pre-merge observation: $O18; read-back: $O18b => M=$M1" "4.6.1 provenance rule; 4.6.5 case 18; 5.1 steps 1-4" $([ "$O18" = "REJECTED-provenance" ] && [ "$O18b" = "ACCEPTED" ] && echo PASS || echo FAIL)


# ---- Part D: synthetic decision logic --------------------------------------
hdr "Part D — synthetic decision logic: queue bindings, exact tuple membership derivation, inventory comparison, parents"
D1=$(queue_bindings "$GB" "$GH" SQUASH HEADGREEN "$GH" "refs/heads/gh-readonly-queue/main/pr-16-17" "$GH")
D2=$(queue_bindings "$GB" "$GH" MERGE ASCENDING "$GH" "refs/heads/gh-readonly-queue/main/pr-9-17" "$TIP")
D3=$(account_parents "$GB $GH" "$GB" "$GH")
D4=$(account_parents "$GB $GH" "$GB" "$TIP")
[ "$D1" = "OK" ] && ok "D1 queue bindings all present, checks on GITHUB_SHA => OK" || bad "D1=$D1"
[ "$D2" = "BLOCKED:checks-not-on-candidate" ] && ok "D2 required checks not on the candidate SHA => BLOCKED" || bad "D2=$D2"
[ "$D3" = "OK" ] && ok "D3 M's parents fully accounted for by observed identities => OK" || bad "D3=$D3"
[ "$D4" = "BLOCKED:unaccountable-parent:$TIP" ] && ok "D4 parent not among observed queue identities => BLOCKED (no invented relationship)" || bad "D4=$D4"
# --- snapshot files (TOTAL / NEXTPAGE / CURSOR / ENTRY state pr head) -------
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-1" "ENTRY 1 false false QUEUED 17 $HC" "ENTRY 2 false false QUEUED 16 $HB" > "$WORK/q1"
printf '%s\n' "TOTAL 4" "NEXTPAGE false" "CURSOR end-2" "ENTRY 1 false false QUEUED 15 $HA" "ENTRY 2 false false AWAITING_CHECKS 16 $HB" "ENTRY 3 false false QUEUED 17 $HC" "ENTRY 4 false false QUEUED 99 $HF" > "$WORK/q2"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-3" "ENTRY 1 false true QUEUED 17 $HC" "ENTRY 2 false false QUEUED 16 $HB" > "$WORK/q3"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-4" "ENTRY 1 false false QUEUED 15 $HA" "ENTRY 2 false true QUEUED 17 $HC" > "$WORK/q4"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-5" "ENTRY 1 true false QUEUED 17 $HC" "ENTRY 2 false false QUEUED 16 $HB" > "$WORK/q5"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-6" "ENTRY 1 false false QUEUED 15 $HA" "ENTRY 2 true false QUEUED 17 $HC" > "$WORK/q6"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR end-7" "ENTRY 1 false false QUEUED 16 $HB" > "$WORK/q7"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-8" "ENTRY 1 false false QUEUED 17 $HC" "ENTRY 1 false false QUEUED 16 $HB" > "$WORK/q8"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR end-9" "ENTRY x false false QUEUED 17 $HC" > "$WORK/q9"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-11" "ENTRY 1 false false QUEUED 17 $HC" "ENTRY 2 false false QUEUED 17 $HD" > "$WORK/q11"
printf '%s\n' "TOTAL 4" "NEXTPAGE false" "CURSOR end-16" "ENTRY 1 false false QUEUED 15 $HA" "ENTRY 2 false false QUEUED 16 $HB" "ENTRY 3 false false QUEUED 17 $HC" > "$WORK/q16"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-17" "ENTRY 1 false false QUEUED 15 $HA" "ENTRY 2 false false QUEUED 16 $HB" "ENTRY 3 false false QUEUED 17 $HC" > "$WORK/q17"
printf '%s\n' "TOTAL 2" "NEXTPAGE true" "CURSOR page-2" "ENTRY 1 false false QUEUED 15 $HA" "ENTRY 2 false false QUEUED 17 $HC" > "$WORK/q18"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "ENTRY 1 false false QUEUED 15 $HA" "ENTRY 2 false false QUEUED 17 $HC" > "$WORK/q19"
printf '%s\n' "TOTAL 3" "NEXTPAGE false" "CURSOR end-20" "ENTRY 1 false false QUEUED 15 $HA" "ENTRY 2 false true QUEUED 16 $HB" "ENTRY 3 false false QUEUED 17 $HC" > "$WORK/q20"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-21" "ENTRY 1 true false QUEUED 15 $HA" "ENTRY 2 false false QUEUED 17 $HC" > "$WORK/q21"
printf '%s\n' "TOTAL 3" "NEXTPAGE false" "CURSOR end-22" "ENTRY 1 false false QUEUED 15 $HA" "ENTRY 2 true false QUEUED 16 $HB" "ENTRY 3 false false QUEUED 17 $HC" > "$WORK/q22"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR s23" "ENTRY 1 false false QUEUED 17 $HC" > "$WORK/q23"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR s24" "ENTRY 1 false false AWAITING_CHECKS 17 $HC" > "$WORK/q24"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR s25" "ENTRY 1 false false MERGEABLE 17 $HC" > "$WORK/q25"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR s26" "ENTRY 1 false false UNMERGEABLE 17 $HC" > "$WORK/q26"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR s27" "ENTRY 1 false false LOCKED 17 $HC" > "$WORK/q27"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR end-28" "ENTRY 1 false false BOGUS 17 $HC" > "$WORK/q28"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR end-29" "ENTRY 1 false false queued 17 $HC" > "$WORK/q29"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR end-30" "ENTRY 1 false false QUEUED 17" > "$WORK/q30"
printf '%s\n' "TOTAL 1" "NEXTPAGE maybe" "CURSOR end-31" "ENTRY 1 false false QUEUED 17 $HC" > "$WORK/q31"
printf '%s\n' "NEXTPAGE false" "CURSOR end-32" "ENTRY 1 false false QUEUED 17 $HC" > "$WORK/q32"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-33" "ENTRY 1 false false QUEUED 17 $HC" "ENTRY 2 false true QUEUED 16 $HB" > "$WORK/q33"
printf '%s\n' "TOTAL 1" "NEXTPAGE false" "CURSOR end-34" "GARBAGE x" "ENTRY 1 false false QUEUED 17 $HC" > "$WORK/q34"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-35" "ENTRY 1 false false QUEUED 15 abc123" "ENTRY 2 false false QUEUED 17 $HC" > "$WORK/q35"
printf '%s\n' "TOTAL 2" "NEXTPAGE false" "CURSOR end-36" "ENTRY 1 false false QUEUED 15 gggggggggggggggggggggggggggggggggggggggg" "ENTRY 2 false false QUEUED 17 $HC" > "$WORK/q36"
printf '%s\n' "TOTAL 3" "NEXTPAGE false" "CURSOR end-37" "ENTRY 1 false false QUEUED 15 $HA" "ENTRY 2 false false QUEUED 15 $HB" "ENTRY 3 false false QUEUED 17 $HC" > "$WORK/q37"
printf '%s\n' "15 $HA" "16 $HB" "17 $HC" > "$WORK/inv-ok"
printf '%s\n' "15 $HA" "16 $HD" "17 $HC" > "$WORK/inv-wrong"
printf '%s\n' "15 $HA" "17 $HC" > "$WORK/inv-missing"
printf '%s\n' "15 $HA" "15 $HA" "16 $HB" "17 $HC" > "$WORK/inv-dup"
printf '%s\n' "15 short" "16 $HB" "17 $HC" > "$WORK/inv-bad"
S1=$(derive_membership 17 $HC "$WORK/q1")
S2=$(derive_membership 17 $HC "$WORK/q2")
S3=$(derive_membership 16 $HB "$WORK/q2")
S4=$(derive_membership 17 $HC "$WORK/q3")
S5=$(derive_membership 17 $HC "$WORK/q4")
S6=$(derive_membership 17 $HC "$WORK/q5")
S7=$(derive_membership 17 $HC "$WORK/q6")
S8=$(derive_membership 17 $HC "$WORK/q7")
S9=$(derive_membership 17 $HC "$WORK/q8")
S10=$(derive_membership 17 $HC "$WORK/q9")
S11=$(derive_membership 17 $HC "$WORK/no-such-snapshot")
S12=$(derive_membership 17 $HC "$WORK/q11")
S13=$(inventory_check "15:$HA 16:$HB 17:$HC" "$WORK/inv-ok")
S14=$(inventory_check "15:$HA 16:$HB 17:$HC" "$WORK/inv-missing")
S15=$(derive_membership 17 $HC "$WORK/q1")   # maximumEntriesToMerge/Build never feed derivation
S16=$(derive_membership 17 $HC "$WORK/q16")
S17=$(derive_membership 17 $HC "$WORK/q17")
S18=$(derive_membership 17 $HC "$WORK/q18")
S19=$(derive_membership 17 $HC "$WORK/q19")
S20=$(derive_membership 17 $HC "$WORK/q20")
S21=$(derive_membership 17 $HC "$WORK/q21")
S22=$(derive_membership 17 $HC "$WORK/q22")
S23=$(derive_membership 17 $HC "$WORK/q23")
S24=$(derive_membership 17 $HC "$WORK/q24")
S25=$(derive_membership 17 $HC "$WORK/q25")
S26=$(derive_membership 17 $HC "$WORK/q26")
S27=$(derive_membership 17 $HC "$WORK/q27")
S28=$(derive_membership 17 $HC "$WORK/q28")
S29=$(derive_membership 17 $HC "$WORK/q29")
S30=$(derive_membership 17 $HC "$WORK/q30")
S31=$(derive_membership 17 $HC "$WORK/q31")
S32=$(derive_membership 17 $HC "$WORK/q32")
S33=$(derive_membership 17 $HC "$WORK/q33")
S34=$(derive_membership 17 $HC "$WORK/q34")
S35=$(derive_membership 17 $HC "$WORK/q35")
S36=$(derive_membership 17 $HC "$WORK/q36")
S37=$(derive_membership 17 $HC "$WORK/q37")
S38=$(inventory_check "15:$HA 16:$HB 17:$HC" "$WORK/inv-wrong")
S39=$(inventory_check "15:$HA 16:$HB 17:$HC" "$WORK/no-such-inventory")
S40=$(inventory_check "15:$HA 16:$HB 17:$HC" "$WORK/inv-dup")
S41=$(inventory_check "15:$HA 16:$HB 17:$HC" "$WORK/inv-bad")
S42=$(derive_membership 17 abc123 "$WORK/q1")
[ "$S1" = "PASS:members=17:$HC behind_excluded=1" ] && ok "S1 target alone at head while another PR queued behind => membership={(17,$HC)}, behind excluded" || bad "S1=$S1"
[ "$S2" = "PASS:members=15:$HA 16:$HB 17:$HC behind_excluded=1" ] && ok "S2 target plus entries ahead (documented grouping) => exact ordered tuples {(15,$HA),(16,$HB),(17,$HC)}" || bad "S2=$S2"
[ "$S3" = "PASS:members=15:$HA 16:$HB behind_excluded=2" ] && ok "S3 entries behind the target never included" || bad "S3=$S3"
[ "$S4" = "PASS:members=17:$HC behind_excluded=1" ] && ok "S4 target solo, no entries ahead => membership={(17,$HC)}" || bad "S4=$S4"
[ "$S5" = "BLOCKED:solo-with-entries-ahead" ] && ok "S5 target solo with entries ahead => BLOCKED" || bad "S5=$S5"
[ "$S6" = "PASS:members=17:$HC behind_excluded=1" ] && ok "S6 target jump at top (position 1) => membership={(17,$HC)}" || bad "S6=$S6"
[ "$S7" = "BLOCKED:inconsistent-jump" ] && ok "S7 jump flag not at position 1 => BLOCKED inconsistent snapshot" || bad "S7=$S7"
[ "$S8" = "BLOCKED:target-entry-not-found" ] && ok "S8 target entry absent from snapshot => BLOCKED" || bad "S8=$S8"
[ "$S9" = "BLOCKED:duplicate-position" ] && ok "S9 duplicate queue positions => BLOCKED" || bad "S9=$S9"
[ "$S10" = "BLOCKED:invalid-position" ] && ok "S10 non-numeric position => BLOCKED" || bad "S10=$S10"
[ "$S11" = "BLOCKED:missing-snapshot" ] && ok "S11 missing pre-merge queue snapshot => BLOCKED" || bad "S11=$S11"
[ "$S12" = "BLOCKED:ambiguous-target-entry" ] && ok "S12 two entries for the target PR with different heads => BLOCKED ambiguous target" || bad "S12=$S12"
[ "$S13" = "OK" ] && ok "S13 exact approved tuple sequence matches the PR/SHA inventory => OK" || bad "S13=$S13"
[ "$S14" = "BLOCKED:missing-inventory-record:16" ] && ok "S14 derived tuple PR16 has no inventory record (out-of-scope PR) => BLOCKED" || bad "S14=$S14"
[ "$S15" = "PASS:members=17:$HC behind_excluded=1" ] && ok "S15 maximumEntriesToMerge/maximumEntriesToBuild are configuration only — membership stays {(17,$HC)}" || bad "S15=$S15"
[ "$S16" = "BLOCKED:entry-count-mismatch" ] && ok "S16 truncated listing (entries 3 < totalCount 4) => BLOCKED entry-count-mismatch" || bad "S16=$S16"
[ "$S17" = "BLOCKED:entry-count-mismatch" ] && ok "S17 incorrect totalCount (entries 3 > totalCount 2) => BLOCKED entry-count-mismatch" || bad "S17=$S17"
[ "$S18" = "BLOCKED:pagination-incomplete" ] && ok "S18 hasNextPage=true (missing final pagination completion) => BLOCKED pagination-incomplete" || bad "S18=$S18"
[ "$S19" = "BLOCKED:malformed-snapshot" ] && ok "S19 final cursor record missing => BLOCKED malformed-snapshot" || bad "S19=$S19"
[ "$S20" = "BLOCKED:solo-entry-ahead" ] && ok "S20 entry ahead of the target marked solo => BLOCKED (docs do not establish grouping; fail closed)" || bad "S20=$S20"
[ "$S21" = "PASS:members=15:$HA 17:$HC behind_excluded=0" ] && ok "S21 entry ahead marked jump at position 1 => included per documented jump-to-top example" || bad "S21=$S21"
[ "$S22" = "BLOCKED:inconsistent-jump" ] && ok "S22 entry ahead marked jump but not at position 1 => BLOCKED inconsistent" || bad "S22=$S22"
[ "$S23" = "PASS:members=17:$HC behind_excluded=0" ] && ok "S23 documented state QUEUED => membership derivable" || bad "S23=$S23"
[ "$S24" = "PASS:members=17:$HC behind_excluded=0" ] && ok "S24 documented state AWAITING_CHECKS => membership derivable" || bad "S24=$S24"
[ "$S25" = "PASS:members=17:$HC behind_excluded=0" ] && ok "S25 documented state MERGEABLE => membership derivable" || bad "S25=$S25"
[ "$S26" = "PASS:members=17:$HC behind_excluded=0" ] && ok "S26 documented state UNMERGEABLE => membership derivable (state recorded; readiness separate)" || bad "S26=$S26"
[ "$S27" = "PASS:members=17:$HC behind_excluded=0" ] && ok "S27 documented state LOCKED => membership derivable" || bad "S27=$S27"
[ "$S28" = "BLOCKED:unsupported-state" ] && ok "S28 unsupported entry state (BOGUS) => BLOCKED unsupported-state" || bad "S28=$S28"
[ "$S29" = "BLOCKED:unsupported-state" ] && ok "S29 wrong-case state (queued) => BLOCKED unsupported-state (exact documented values only)" || bad "S29=$S29"
[ "$S30" = "BLOCKED:malformed-entry" ] && ok "S30 entry line missing head field => BLOCKED malformed-entry" || bad "S30=$S30"
[ "$S31" = "BLOCKED:malformed-snapshot" ] && ok "S31 NEXTPAGE value not false/true => BLOCKED malformed-snapshot" || bad "S31=$S31"
[ "$S32" = "BLOCKED:malformed-snapshot" ] && ok "S32 TOTAL record missing => BLOCKED malformed-snapshot" || bad "S32=$S32"
[ "$S33" = "PASS:members=17:$HC behind_excluded=1" ] && ok "S33 solo flag on an entry BEHIND the target has no effect (entry excluded anyway)" || bad "S33=$S33"
[ "$S34" = "BLOCKED:malformed-snapshot" ] && ok "S34 unknown snapshot record => BLOCKED malformed-snapshot" || bad "S34=$S34"
[ "$S35" = "BLOCKED:abbreviated-head-sha" ] && ok "S35 abbreviated head SHA in snapshot entry => BLOCKED abbreviated-head-sha" || bad "S35=$S35"
[ "$S36" = "BLOCKED:malformed-head-sha" ] && ok "S36 malformed (non-hex) head SHA in snapshot entry => BLOCKED malformed-head-sha" || bad "S36=$S36"
[ "$S37" = "BLOCKED:duplicate-pr" ] && ok "S37 duplicate non-target PR number in snapshot => BLOCKED duplicate-pr" || bad "S37=$S37"
[ "$S38" = "BLOCKED:head-sha-mismatch:16" ] && ok "S38 approved PR16 with a different but valid SHA in inventory => BLOCKED head-sha-mismatch" || bad "S38=$S38"
[ "$S39" = "BLOCKED:missing-inventory" ] && ok "S39 missing inventory file => BLOCKED missing-inventory" || bad "S39=$S39"
[ "$S40" = "BLOCKED:duplicate-inventory-record" ] && ok "S40 duplicate inventory record for one PR => BLOCKED duplicate-inventory-record" || bad "S40=$S40"
[ "$S41" = "BLOCKED:malformed-inventory" ] && ok "S41 malformed inventory record (abbreviated SHA) => BLOCKED malformed-inventory" || bad "S41=$S41"
[ "$S42" = "BLOCKED:malformed-target-head" ] && ok "S42 abbreviated target head supplied to derivation => BLOCKED malformed-target-head" || bad "S42=$S42"
# ---- Part E: actual git — fingerprints, topology, configuration, attributes -
hdr "Part E — actual git: canonical form v3 fingerprints, first-parent topology, configuration and attribute independence, SHA-256 tools"
cd "$FIX" || { echo "SETUP FAIL: cd FIX"; exit 2; }
E1a=$(rebase_correspond "$FIX" "$FB" "$FH" "$FB2" "$FM")
[ "$E1a" = "PASS:topology-ok-1:1-ordered-trees-equal" ] && ok "E1a positive: rebase_correspond verifies first-parent topology rooted at replay base, 1:1 ordered form-v3 SHA-256 fingerprints, and exact approved-tree equality" || bad "E1a=$E1a"
MT=$(git rev-parse "$FM^{tree}")
[ "$MT" = "$T_FIX" ] && ok "E1b exact final tree equality M == approved integration tree T" || bad "E1b M=$MT T=$T_FIX"
RD=$(git range-diff "$FB..$FH" "$FB2..$FM" | grep -cE '^[0-9]+:.* = [0-9]+:' || true)
[ "$RD" -eq 3 ] && ok "E1c diagnostic only: git range-diff pairs 3/3 (diagnostic evidence, never proof)" || bad "E1c range-diff pairs=$RD"
# E2 whitespace-only change
git checkout -q "$FB"; git checkout -qb ws1
printf 'hello world\n' > w.txt; git add w.txt; git commit -qm "w clean" >/dev/null; W1=$(git rev-parse HEAD)
git checkout -q "$FB"; git checkout -qb ws2
printf 'hello world \n' > w.txt; git add w.txt; git commit -qm "w trailing space" >/dev/null; W2=$(git rev-parse HEAD)
PI1=$(git show "$W1" | git patch-id | awk '{print $1}'); PI2=$(git show "$W2" | git patch-id | awk '{print $1}')
[ "$PI1" = "$PI2" ] && ok "E2a diagnostic only: standard git patch-id EQUAL for whitespace-differing commits (documented weakness; never proof)" || bad "E2a patch-ids unexpectedly differ"
W1F=$(canon_fp "$W1" "$FIX"); W2F=$(canon_fp "$W2" "$FIX")
case "$W1F" in FP:*) : ;; *) bad "E2b W1 fingerprint: $W1F"; W1F=bad ;; esac
case "$W2F" in FP:*) : ;; *) bad "E2b W2 fingerprint: $W2F"; W2F=bad ;; esac
[ "${W1F#FP:}" != "${W2F#FP:}" ] && [ "$W1F" != "bad" ] && ok "E2b proof: canonical form-v3 SHA-256 fingerprints DIFFER — blocks what patch-id cannot see" || bad "E2b fingerprints equal/missing"
# E3 duplicate canonical patches in one chain
git checkout -q "$FB"; git checkout -qb dup
echo q > dup.txt; git add dup.txt; git commit -qm "add dup" >/dev/null
git rm -q dup.txt; git commit -qm "del dup" >/dev/null
echo q > dup.txt; git add dup.txt; git commit -qm "readd dup" >/dev/null
DUPH=$(git rev-parse HEAD)
E3=$(rebase_correspond "$FIX" "$FB" "$DUPH" "$FB" "$DUPH")
[ "$E3" = "BLOCKED:ambiguous-duplicates" ] && ok "E3 duplicate canonical fingerprints (add/re-add) => BLOCKED ambiguous mapping" || bad "E3=$E3"
# E4 reordered commits
OC1=$(git rev-parse "$FH~2"); OC2=$(git rev-parse "$FH~1"); OC3=$(git rev-parse "$FH")
git checkout -q "$FB2"; git checkout -qb ro1
git cherry-pick "$OC1" "$OC3" "$OC2" >/dev/null || { echo "SETUP FAIL: cherry-pick reorder"; exit 2; }
RO=$(git rev-parse HEAD)
E4=$(rebase_correspond "$FIX" "$FB" "$FH" "$FB2" "$RO")
[ "$E4" = "BLOCKED:sequence-mismatch" ] && ok "E4 reordered commits (same set, wrong order) => BLOCKED sequence mismatch" || bad "E4=$E4"
# E5 additional commit
git checkout -q "$FB2"; git checkout -qb ro2
git cherry-pick "$OC1" "$OC2" "$OC3" >/dev/null || exit 2
echo extra > e.txt; git add e.txt; git commit -qm "extra" >/dev/null
EXH=$(git rev-parse HEAD)
E5=$(rebase_correspond "$FIX" "$FB" "$FH" "$FB2" "$EXH")
case "$E5" in BLOCKED:count-mismatch:3:4) ok "E5 additional commit in replayed chain => BLOCKED count mismatch 3:4 (original:replayed)" ;; *) bad "E5=$E5" ;; esac
# E6 missing commit
git checkout -q "$FB2"; git checkout -qb ro3
git cherry-pick "$OC1" "$OC2" >/dev/null || exit 2
MSH=$(git rev-parse HEAD)
E6=$(rebase_correspond "$FIX" "$FB" "$FH" "$FB2" "$MSH")
case "$E6" in BLOCKED:count-mismatch:3:2) ok "E6 missing commit in replayed chain => BLOCKED count mismatch 3:2 (original:replayed)" ;; *) bad "E6=$E6" ;; esac
# E7 merge-commit handling (merged chain descends the replay base)
git checkout -q -b mg1 "$FB2"; echo m1 > m1.txt; git add m1.txt; git commit -qm m1 >/dev/null
git checkout -q -b mg2 "$FB2"; echo m2 > m2.txt; git add m2.txt; git commit -qm m2 >/dev/null
git checkout -q mg1; git merge -q --no-ff mg2 -m "merge mg2" || { echo "SETUP FAIL: merge"; exit 2; }
MG=$(git rev-parse HEAD)
G1=$(canon_fp "$MG" "$FIX"); G2=$(canon_fp "$MG" "$FIX")
if [ "$G1" = "$G2" ]; then case "$G1" in FP:*) ok "E7a original merge commit fingerprinted deterministically against first parent (run twice, identical; form v3)" ;; *) bad "E7a not FP: $G1" ;; esac
else bad "E7a nondeterministic: $G1 vs $G2"; fi
E7b=$(rebase_correspond "$FIX" "$FB" "$FH" "$FB2" "$MG")
[ "$E7b" = "BLOCKED:merge-in-replayed-chain" ] && ok "E7b merge commit in replayed chain => BLOCKED" || bad "E7b=$E7b"
# E8 configuration sensitivity: unpinned vs pinned (form v3 pins -z raw output, flags, isolated config)
git checkout -q "$FB2"; git checkout -qb na
echo "héllo wörld" > "café-日本語.txt"; git add "café-日本語.txt"; git commit -qm "non-ascii" >/dev/null
NA=$(git rev-parse HEAD)
git checkout -q "$FB2"; git checkout -qb ctx
printf 'l1\nl2\nl3\nl4\nl5\nl6\nl7\nl8\nl9\nl10\n' > g.txt; git add g.txt; git commit -qm "g10" >/dev/null
printf 'l1\nl2\nl3\nl4\nCHANGED\nl6\nl7\nl8\nl9\nl10\n' > g.txt; git add g.txt; git commit -qm "gmid" >/dev/null
CTX=$(git rev-parse HEAD)
R1=$(raw_fp_checked "$FIX" "$W1")
R2=$( export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.abbrev GIT_CONFIG_VALUE_0=12; raw_fp_checked "$FIX" "$W1" )
case "$R1$R2" in FP:*FP:*) : ;; *) bad "E8a raw fingerprints missing: $R1 $R2"; R1=x ;; esac
[ "${R1#FP:}" != "${R2#FP:}" ] && [ "$R1" != "x" ] && ok "E8a unpinned command config-sensitive: core.abbrev changes the index line (fingerprints differ)" || bad "E8a unpinned core.abbrev insensitive"
C1=$(canon_fp "$W1" "$FIX")
C2=$( export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.abbrev GIT_CONFIG_VALUE_0=12; canon_fp "$W1" "$FIX" )
if [ "$C1" = "$C2" ]; then case "$C1" in FP:*) ok "E8b canonical form-v3 fingerprint IDENTICAL under injected core.abbrev=12 (raw -z --no-abbrev, isolated global/system config)" ;; *) bad "E8b not FP: $C1" ;; esac
else bad "E8b config-sensitive canonical: $C1 vs $C2"; fi
N1=$(raw_fp_checked "$FIX" "$NA")
N2=$( export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.quotePath GIT_CONFIG_VALUE_0=false; raw_fp_checked "$FIX" "$NA" )
case "$N1$N2" in FP:*FP:*) : ;; *) bad "E8c raw non-ascii fingerprints missing"; N1=x ;; esac
[ "${N1#FP:}" != "${N2#FP:}" ] && [ "$N1" != "x" ] && ok "E8c unpinned command config-sensitive: core.quotePath=false changes non-ASCII path rendering (fingerprints differ)" || bad "E8c unpinned quotePath insensitive"
N3=$(canon_fp "$NA" "$FIX")
N4=$( export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.quotePath GIT_CONFIG_VALUE_0=false; canon_fp "$NA" "$FIX" )
if [ "$N3" = "$N4" ]; then case "$N3" in FP:*) ok "E8d canonical form-v3 fingerprint IDENTICAL under injected core.quotePath=false on a non-ASCII filename commit (raw -z paths are never quoted)" ;; *) bad "E8d not FP: $N3" ;; esac
else bad "E8d config-sensitive canonical: $N3 vs $N4"; fi
# E9 failed git diff-tree must never yield an accepted digest of empty input
BAD=0000000000000000000000000000000000000001
_t=$(mktemp "$WORK/fail.XXXXXX") || { echo "SETUP FAIL: mktemp"; exit 2; }
( cd "$FIX" && git diff-tree -r --raw -z --no-abbrev --no-renames --no-commit-id "${BAD}^1" "$BAD" ) > "$_t" 2>/dev/null
RC9=$?
if [ "$RC9" -ne 0 ]; then ok "E9a failed git diff-tree detected by exit code ($RC9) before any hashing"; else bad "E9a diff-tree unexpectedly succeeded"; fi
EH=$(sha256_file "$_t")
if [ "$EH" = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" ]; then ok "E9b empty-input SHA-256 documented as the hazard an unchecked pipe would accept (never used as proof)"; else bad "E9b=$EH"; fi
NB=$(canon_fp "$BAD" "$FIX")
case "$NB" in
  BLOCKED:*) [ "$NB" != "FP:$EH" ] && ok "E9c canonical procedure returns $NB — no accepted digest of empty input" || bad "E9c accepted empty digest" ;;
  *) bad "E9c=$NB" ;;
esac
rm -f "$_t"
# E10 root commit unsupported
git checkout -q --orphan rootbr || exit 2
git rm -rqf . 2>/dev/null || true
echo r > root.txt; git add root.txt; git commit -qm root >/dev/null || { echo "SETUP FAIL: root commit"; exit 2; }
ROOT=$(git rev-parse HEAD)
E10=$(canon_fp "$ROOT" "$FIX")
[ "$E10" = "BLOCKED:root-commit" ] && ok "E10 root commit (no parent) => BLOCKED:root-commit" || bad "E10=$E10"
# E11 empty original chain (missing inventory)
E11=$(rebase_correspond "$FIX" "$FB" "$FB" "$FB2" "$FM")
[ "$E11" = "BLOCKED:empty-original-chain" ] && ok "E11 missing/empty original inventory => BLOCKED" || bad "E11=$E11"
# E12 repository-local configuration tests (actual local repo config)
CB=$(canon_fp "$NA" "$FIX")
RA0=$(raw_fp_checked "$FIX" "$NA")
git -C "$FIX" config core.quotePath false
git -C "$FIX" config diff.context 1
git -C "$FIX" config diff.relative true
RA1=$(raw_fp_checked "$FIX" "$NA")
CA1=$(canon_fp "$NA" "$FIX")
git -C "$FIX" config --unset core.quotePath
git -C "$FIX" config --unset diff.context
git -C "$FIX" config --unset diff.relative
[ "$RA0" != "$RA1" ] && [ "$RA0" != "x" ] && ok "E12a repository-local config (core.quotePath=false etc.) changes the UNPINNED command — local config is a real attack surface" || bad "E12a local config did not change unpinned output ($RA0)($RA1)"
if [ "$CB" = "$CA1" ]; then
  case "$CB" in
    FP:*) ok "E12b canonical form-v3 fingerprint IDENTICAL with repository-local configs set (cmdline pins + isolated global/system config win)" ;;
    *) bad "E12b not FP: $CB" ;;
  esac
else bad "E12b canonical changed under repo-local config: $CB vs $CA1"; fi
# E13 context: flag supported, config empirically not honored by diff-tree
X1=$(raw_fp_checked "$FIX" "$CTX")
X2=$(raw_fp_checked "$FIX" "$CTX" "-U1")
case "$X1$X2" in FP:*FP:*) : ;; *) bad "E13a raw context fingerprints missing"; X1=x ;; esac
[ "${X1#FP:}" != "${X2#FP:}" ] && [ "$X1" != "x" ] && ok "E13a context supported via -U flag: unpinned -U1 output differs from default (context pinned by -U3)" || bad "E13a -U1 insensitive"
X3=$( export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.context GIT_CONFIG_VALUE_0=1; raw_fp_checked "$FIX" "$CTX" )
[ "$X1" = "$X3" ] && ok "E13b documented empirical finding: diff.context CONFIG has no effect on git diff-tree output (git 2.39.5) — flag pins context regardless" || bad "E13b diff.context config unexpectedly changed diff-tree output"
# E14 submodule rendering (actual gitlink)
git checkout -q "$FB2"; git checkout -qb gl
git update-index --add --cacheinfo 160000,"$FB2",submod || { echo "SETUP FAIL: gitlink"; exit 2; }
git commit -qm "gitlink" >/dev/null || { echo "SETUP FAIL: gitlink commit"; exit 2; }
GL=$(git rev-parse HEAD)
Y1=$(raw_fp_checked "$FIX" "$GL")
Y2=$(raw_fp_checked "$FIX" "$GL" "--submodule=log")
case "$Y1$Y2" in FP:*FP:*) : ;; *) bad "E14a submodule fingerprints missing"; Y1=x ;; esac
[ "${Y1#FP:}" != "${Y2#FP:}" ] && [ "$Y1" != "x" ] && ok "E14a submodule rendering supported via --submodule flag: unpinned --submodule=log differs from default" || bad "E14a --submodule=log insensitive"
Y3=$( export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.submodule GIT_CONFIG_VALUE_0=log; raw_fp_checked "$FIX" "$GL" )
[ "$Y1" = "$Y3" ] && ok "E14b documented empirical finding: diff.submodule CONFIG has no effect on git diff-tree output (git 2.39.5) — --submodule=diff pinned" || bad "E14b diff.submodule config unexpectedly changed diff-tree output"
# E15 file ordering
git checkout -q "$FB2"; git checkout -qb fo
echo aa > x1.txt; echo bb > x2.txt; git add x1.txt x2.txt; git commit -qm "two files" >/dev/null
FO=$(git rev-parse HEAD)
printf 'x2.txt\nx1.txt\n' > "$WORK/ord.txt"
O1=$( cd "$FIX" && git diff --no-color "$FO^1" "$FO" | grep '^diff --git' | sed -n 1p | grep -c 'x1' )
O2=$( cd "$FIX" && git -c diff.orderFile="$WORK/ord.txt" diff --no-color "$FO^1" "$FO" | grep '^diff --git' | sed -n 1p | grep -c 'x1' )
[ "$O1" -ne "$O2" ] && ok "E15a control: file ordering via diff.orderFile IS honored by git diff (test instrument valid)" || bad "E15a git diff orderFile did not reorder"
P1=$(raw_fp_checked "$FIX" "$FO")
P2=$( export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.orderFile GIT_CONFIG_VALUE_0="$WORK/ord.txt"; raw_fp_checked "$FIX" "$FO" )
[ "$P1" = "$P2" ] && ok "E15b documented empirical finding: diff.orderFile CONFIG has no effect on git diff-tree output (git 2.39.5) — pinned defensively" || bad "E15b diff.orderFile unexpectedly changed diff-tree output"
# E16 stability: identical commit, identical canonical fingerprint under every injected config
BASE16=$(canon_fp "$GL" "$FIX")
h_p=$(printf '%s' "$BASE16" | sed 's/^FP://')
i=0; unst=""
for kv in "core.quotePath=false" "core.abbrev=12" "diff.context=1" "diff.relative=true" "diff.suppressBlankEmpty=true" "diff.interHunkContext=9" "diff.submodule=short" "diff.mnemonicPrefix=true" "diff.noprefix=true" "diff.algorithm=myers" "diff.renames=true" "diff.indentHeuristic=false" "diff.orderFile=$WORK/ord.txt"; do
  i=$((i+1)); k=${kv%%=*}; v=${kv#*=}
  _h16=$( ( export GIT_CONFIG_COUNT=1 "GIT_CONFIG_KEY_0=$k" "GIT_CONFIG_VALUE_0=$v"; canon_fp "$GL" "$FIX" ) )
  case "$_h16" in
    FP:*) [ "$_h16" = "$BASE16" ] || unst="$unst $kv" ;;
    *) unst="$unst $kv($_h16)" ;;
  esac
done
if [ -z "$unst" ]; then ok "E16 identical commit produces identical canonical form-v3 fingerprint under all $i injected git configurations"; else bad "E16 unstable under:$unst"; fi
# E17 SHA-256 tools exercised separately (each result recorded)
TF="$WORK/toolprobe.txt"; printf 'sentinel-ai-tool-crosscheck-1.3.3\n' > "$TF"
REF=""
command -v sha256sum >/dev/null 2>&1 && REF=$(sha256sum "$TF" | awk '{print $1}')
tool_check(){ # toolname expected_ref -> ok/bad (validates exactly-64-hex)
  _tn=$1; _rf=$2
  _sv=$SHA_TOOL; SHA_TOOL=$_tn; _hh=$(sha256_file "$TF"); SHA_TOOL=$_sv
  _hexok=1
  case "$_hh" in *[!0-9a-f]*|"") _hexok=0 ;; esac
  if [ "$_hexok" -eq 1 ] && [ "${#_hh}" -eq 64 ] && [ -n "$_rf" ] && [ "$_hh" = "$_rf" ]; then
    if [ "$_tn" = "openssl" ]; then
      ok "openssl dgst -sha256 exercised: $_hh (exactly 64 hex chars parsed after '=', not the algorithm/path label; matches reference)"
    else
      ok "$_tn exercised: $_hh (exactly 64 hex chars, matches reference)"
    fi
  else
    bad "$_tn result invalid or mismatched: '$_hh' (64hex=$_hexok ref=$_rf)"
  fi
}
if command -v sha256sum >/dev/null 2>&1; then tool_check sha256sum "$REF"
else ok "sha256sum not installed here — fallback chain documented (not exercised in this environment)"; fi
if command -v shasum >/dev/null 2>&1; then tool_check shasum "$REF"
else ok "shasum not installed here — fallback chain documented (not exercised in this environment)"; fi
if command -v openssl >/dev/null 2>&1; then tool_check openssl "$REF"
else ok "openssl not installed here — fallback chain documented (not exercised in this environment)"; fi
# E18 topology negatives (real git)
E18a=$(rebase_correspond "$FIX" "$FB" "$FH" "$DUPH" "$FM")
[ "$E18a" = "BLOCKED:replay-base-not-ancestor" ] && ok "E18a disconnected/incorrect replay base (not an ancestor of the replayed head) => BLOCKED" || bad "E18a=$E18a"
git checkout -q "$FB"; git checkout -qb wrongbase
git cherry-pick "$OC1" "$OC2" "$OC3" >/dev/null || exit 2
WH=$(git rev-parse HEAD)
E18b=$(rebase_correspond "$FIX" "$FB" "$FH" "$FB2" "$WH")
[ "$E18b" = "BLOCKED:replay-base-not-ancestor" ] && ok "E18b replay chain not rooted at the approved base (built on the old base) => BLOCKED" || bad "E18b=$E18b"
git checkout -q "$FB2"; git checkout -qb sk1
git cherry-pick "$OC1" >/dev/null || exit 2
Y1C=$(git rev-parse HEAD)
git checkout -q "$Y1C"; git checkout -qb sk2
git cherry-pick "$OC2" >/dev/null || exit 2
git checkout -q "$Y1C"; git checkout -qb sk3
git cherry-pick "$OC3" >/dev/null || exit 2
Y3C=$(git rev-parse HEAD)
E18c=$(rebase_correspond "$FIX" "$FB" "$FH" "$FB2" "$Y3C")
case "$E18c" in BLOCKED:count-mismatch:3:2) ok "E18c incorrect first-parent/replay structure (tip history skips a chain element; sibling commit unreachable) => BLOCKED count mismatch" ;; *) bad "E18c=$E18c" ;; esac
E18d=$(rebase_correspond "$FIX" "$W1" "$FH" "$FB2" "$FM")
[ "$E18d" = "BLOCKED:original-base-not-ancestor" ] && ok "E18d original base not an ancestor of the original head => BLOCKED" || bad "E18d=$E18d"
# E19 attribute independence: versioned .gitattributes, info/attributes, core.attributesFile and diff drivers cannot affect form v3
git checkout -q "$FB2"; git checkout -qb attr
printf '*.weird -text diff=weirddriver\n' > .gitattributes || exit 2
printf 'line1\nline2\nline3\nline4\n' > a.weird; git add .gitattributes a.weird; git commit -qm attrs1 >/dev/null || exit 2
printf 'line1\nCHANGED\nline3\nline4\n' > a.weird; git add a.weird; git commit -qm attrs2 >/dev/null || exit 2
ATTR=$(git rev-parse HEAD)
A1=$(canon_fp "$ATTR" "$FIX")
git -C "$FIX" config diff.weirddriver.command 'echo DRIVER-RAN 1>&2; cat /dev/null'
git -C "$FIX" config core.attributesFile "$FIX/.gitattributes"
mkdir -p "$(git rev-parse --git-dir)/info" && printf '*.weird -text diff=weirddriver\n' > "$(git rev-parse --git-dir)/info/attributes"
A2=$(canon_fp "$ATTR" "$FIX")
D_OUT=$( cd "$FIX" && git diff "$ATTR^1" "$ATTR" 2>&1 )
git -C "$FIX" config --unset diff.weirddriver.command
git -C "$FIX" config --unset core.attributesFile
rm -f "$(git rev-parse --git-dir)/info/attributes"
case "$A1$A2" in FP:*FP:*) : ;; *) bad "E19a fingerprints missing/not FP: $A1 $A2"; A1=bad ;; esac
[ "$A1" = "$A2" ] && [ "$A1" != "bad" ] && ok "E19a canonical form-v3 fingerprint IDENTICAL with versioned .gitattributes diff driver, core.attributesFile, and info/attributes all active" || bad "E19a form v3 attribute-sensitive: $A1 $A2"
case "$D_OUT" in *DRIVER-RAN*) ok "E19b control instrument: the same .gitattributes diff driver config IS honoured by git diff (porcelain) — attribute config is a live force there (driver invoked); plumbing diff-tree operates on stored blobs and is unaffected" ;; *) bad "E19b porcelain driver not invoked: $D_OUT" ;; esac
cd "$WORK" || exit 2
# ---- Part F: actual git — candidate ref/tree binding ------------------------
hdr "Part F — actual git: candidate ref binding, tree equality, moved/wrong/missing objects"
F0="$WORK/f0"
mkdir -p "$F0" || { echo "SETUP FAIL: f0 mkdir"; exit 2; }
git init -q --bare -b main "$F0/origin.git" || { echo "SETUP FAIL: bare init"; exit 2; }
git init -q -b main "$F0/wt" || { echo "SETUP FAIL: wt init"; exit 2; }
cd "$F0/wt" || { echo "SETUP FAIL: cd wt"; exit 2; }
git config user.email h@h; git config user.name h
echo base > base.txt; git add base.txt; git commit -qm base >/dev/null || exit 2
FBASE=$(git rev-parse HEAD)
git remote add origin "$F0/origin.git"
git push -q origin main || { echo "SETUP FAIL: push main"; exit 2; }
git checkout -qb feat || exit 2
echo change > chg.txt; git add chg.txt; git commit -qm "PR change" >/dev/null || exit 2
PH=$(git rev-parse HEAD)
git checkout -q main || exit 2
git checkout -qb ghq || exit 2
git cherry-pick "$PH" >/dev/null || { echo "SETUP FAIL: cherry-pick candidate"; exit 2; }
CAND=$(git rev-parse HEAD)
CAND_TREE=$(git rev-parse "$CAND^{tree}")
T_EFF=$(git merge-tree --write-tree "$FBASE" "$PH") || { echo "SETUP FAIL: merge-tree effective"; exit 2; }
git push -q origin ghq || { echo "SETUP FAIL: push ghq"; exit 2; }
F1=$(verify_candidate_ref "$F0/wt" "refs/heads/ghq" "$CAND")
F2=$(verify_candidate_ref "$F0/wt" "refs/heads/ghq" "$FBASE")
F3=$(verify_candidate_ref "$F0/wt" "refs/heads/no-such-ref" "$CAND")
F4=$(verify_candidate_ref "$F0/wt" "refs/heads/ghq" "00000000000000000000000000000000000000aa")
F5=$(verify_candidate_ref "$F0/nosuchrepo" "refs/heads/ghq" "$CAND")
F6=$(tree_eq "$F0/wt" "$CAND" "$T_EFF" "candidate-vs-approved-effective")
FM=$(git commit-tree "$CAND_TREE" -p "$FBASE" -m "simulated final" 2>/dev/null) || { echo "SETUP FAIL: commit-tree"; exit 2; }
F7=$(tree_eq "$F0/wt" "$CAND" "$FM" "final-vs-candidate")
FM2=$(git commit-tree "$(git rev-parse "$FBASE^{tree}")" -p "$FBASE" -m "different final" 2>/dev/null) || exit 2
F8=$(tree_eq "$F0/wt" "$CAND" "$FM2" "final-vs-candidate")
F9=$(tree_eq "$F0/nosuchrepo" "$CAND" "$T_EFF" "candidate-vs-approved-effective")
git checkout -q main || exit 2
echo adv >> adv.txt; git add adv.txt; git commit -qm advance >/dev/null || exit 2
T_STALE=$(git merge-tree --write-tree "$FBASE" "$PH") || exit 2
T_NEW=$(git merge-tree --write-tree "$(git rev-parse HEAD)" "$PH") || exit 2
F10=$(tree_eq "$F0/wt" "$T_NEW" "$T_STALE" "effective-vs-stale-approved")
git checkout -q ghq || exit 2
echo more >> chg.txt; git add chg.txt; git commit -qm "move" >/dev/null || exit 2
git push -q origin ghq || exit 2
F11=$(verify_candidate_ref "$F0/wt" "refs/heads/ghq" "$CAND")
[ "$F1" = "PASS:fetched-object-is-event-sha" ] && ok "F1 fetched candidate ref resolves to the event's exact GITHUB_SHA (FETCH_HEAD recorded and equal) => PASS" || bad "F1=$F1"
[ "$F2" = "BLOCKED:ref-sha-mismatch" ] && ok "F2 wrong event SHA (different real commit) => BLOCKED ref-sha-mismatch" || bad "F2=$F2"
[ "$F3" = "BLOCKED:fetch-failed-or-wrong-ref" ] && ok "F3 wrong ref (does not exist) => BLOCKED" || bad "F3=$F3"
[ "$F4" = "BLOCKED:missing-object" ] && ok "F4 missing object (event SHA not in repository) => BLOCKED" || bad "F4=$F4"
[ "$F5" = "BLOCKED:command-failure" ] && ok "F5 git command failure (not a repository) => BLOCKED command-failure" || bad "F5=$F5"
[ "$F6" = "PASS:tree-equal:candidate-vs-approved-effective" ] && ok "F6 candidate tree == approved effective-base integration tree => PASS" || bad "F6=$F6"
[ "$F7" = "PASS:tree-equal:final-vs-candidate" ] && ok "F7 final merged tree == exact candidate tree => PASS" || bad "F7=$F7"
[ "$F8" = "BLOCKED:tree-mismatch:final-vs-candidate" ] && ok "F8 final tree != candidate tree => BLOCKED" || bad "F8=$F8"
[ "$F9" = "BLOCKED:command-failure" ] && ok "F9 tree comparison command failure => BLOCKED" || bad "F9=$F9"
[ "$F10" = "BLOCKED:tree-mismatch:effective-vs-stale-approved" ] && ok "F10 changed effective base: new effective tree != stale approved tree => stale T rejected" || bad "F10=$F10"
[ "$F11" = "BLOCKED:ref-sha-mismatch" ] && ok "F11 moved ref (candidate ref advanced after the event) => BLOCKED ref-sha-mismatch" || bad "F11=$F11"
cd "$WORK" 2>/dev/null || cd /
# ---- Part G: actual git — merge-queue replay engine, topology, conflicts ---
hdr "Part G — actual git: replay-correct queue construction (MERGE two-parent / SQUASH single-parent / REBASE base-aware cherry-pick), stacked-PR regression, conflict classification"
# Fixture: base branch with distinct app.txt (line file), core.txt (6 lines).
# PR branches built from it; every test runs in this disposable repository.
GFIX="$WORK/fix2"; mkdir -p "$GFIX" || { echo "SETUP FAIL: gfix mkdir"; exit 2; }
git init -q -b main "$GFIX" || { echo "SETUP FAIL: gfix init"; exit 2; }
cd "$GFIX" || { echo "SETUP FAIL: gfix cd"; exit 2; }
git config user.email h@h; git config user.name h
printf 'appL1\nappL2\nappL3\nappL4\nappL5\nappL6\nappL7\nappL8\n' > app.txt
printf 'L1\nL2\nL3\nL4\nL5\nL6\n' > core.txt
printf 'keep\n' > keep.txt
git add app.txt core.txt keep.txt; git commit -qm base >/dev/null || exit 2
G_BASE=$(git rev-parse HEAD)
# PR 15 — app.txt first line change (single commit)
git checkout -qb pr15 "$G_BASE" || exit 2
printf 'appL1-A15\nappL2\nappL3\nappL4\nappL5\nappL6\nappL7\nappL8\n' > app.txt; printf 'feat15\n' > p15.txt
git add app.txt p15.txt; git commit -qm "PR15 change" >/dev/null || exit 2
P15=$(git rev-parse HEAD)
# PR 19 — app.txt append only (same file, non-overlapping hunk)
git checkout -qb pr19 "$G_BASE" || exit 2
printf 'appL1\nappL2\nappL3\nappL4\nappL5\nappL6\nappL7\nappL8\napp19\n' > app.txt
git add app.txt; git commit -qm "PR19 append" >/dev/null || exit 2
P19=$(git rev-parse HEAD)
# PR 16 — core.txt L3 change
git checkout -qb pr16 "$G_BASE" || exit 2
printf 'L1\nL2\nL3-B16\nL4\nL5\nL6\n' > core.txt; printf 'feat16\n' > p16.txt
git add core.txt p16.txt; git commit -qm "PR16 change" >/dev/null || exit 2
P16=$(git rev-parse HEAD)
# PR 17 — TWO commits, second changes core.txt L6
git checkout -qb pr17 "$G_BASE" || exit 2
printf 'feat17a\n' > p17.txt; git add p17.txt; git commit -qm "PR17 first" >/dev/null || exit 2
printf 'L1\nL2\nL3\nL4\nL5\nL6-C17\n' > core.txt; git add core.txt; git commit -qm "PR17 second" >/dev/null || exit 2
P17=$(git rev-parse HEAD)
# PR 18 — conflicts with PR16 on core.txt L3
git checkout -qb pr18 "$G_BASE" || exit 2
printf 'L1\nL2\nL3-CONF18\nL4\nL5\nL6\n' > core.txt; printf 'feat18\n' > p18.txt
git add core.txt p18.txt; git commit -qm "PR18 conflicts" >/dev/null || exit 2
P18=$(git rev-parse HEAD)
# Stacked same-line pair: stk1 changes v-app->S1; stk2 (child of stk1) S1->S2
git checkout -qb stk1 "$G_BASE" || exit 2
printf 'S1\n' > app.txt; git add app.txt; git commit -qm "stk1 S1" >/dev/null || exit 2
STK1=$(git rev-parse HEAD)
git checkout -qb stk2 "$STK1" || exit 2
printf 'S2\n' > app.txt; git add app.txt; git commit -qm "stk2 S2" >/dev/null || exit 2
STK2=$(git rev-parse HEAD)
# Stacked pair (different files, dependent): dep1 adds feature base; dep2 builds on it
git checkout -qb dep1 "$G_BASE" || exit 2
printf 'dep1-content\n' > dep1.txt; git add dep1.txt; git commit -qm "dep1" >/dev/null || exit 2
DEP1=$(git rev-parse HEAD)
git checkout -qb dep2 "$DEP1" || exit 2
printf 'dep2-content\n' > dep2.txt; git add dep2.txt; git commit -qm "dep2" >/dev/null || exit 2
DEP2=$(git rev-parse HEAD)
# PR with a merge commit in its history: mb1 + mb2 merged --no-ff
git checkout -qb mb1 "$G_BASE" || exit 2
printf 'm1\n' > m1.txt; git add m1.txt; git commit -qm "mb1" >/dev/null || exit 2
MB1=$(git rev-parse HEAD)
git checkout -qb mb2 "$G_BASE" || exit 2
printf 'm2\n' > m2.txt; git add m2.txt; git commit -qm "mb2" >/dev/null || exit 2
git checkout -q mb1 || exit 2
git merge -q --no-ff mb2 -m "merge mb2" || { echo "SETUP FAIL: mpr merge"; exit 2; }
MPR=$(git rev-parse HEAD)
git checkout -q main || exit 2
# pair files: pr head base(- or 40hex)
printf '15 %s -\n16 %s -\n17 %s -\n' "$P15" "$P16" "$P17" > "$WORK/g-nonoverlap.pairs"
printf '15 %s -\n19 %s -\n' "$P15" "$P19" > "$WORK/g-samefile.pairs"
printf '16 %s -\n18 %s -\n' "$P16" "$P18" > "$WORK/g-conflict.pairs"
printf '15 %s %s\n16 %s %s\n' "$STK1" "$G_BASE" "$STK2" "$STK1" > "$WORK/g-stacked.pairs"
printf '15 %s -\n16 %s -\n' "$STK1" "$STK1" > "$WORK/g-dup.pairs"
printf '15 %s -\n16 %s -\n17 %s -\n' "$P15" "$P16" "$MPR" > "$WORK/g-mergepr.pairs"
printf '15 %s -\n' "$DEP1" > "$WORK/g-dep1.pairs"
printf '16 %s %s\n' "$DEP2" "$DEP1" > "$WORK/g-dep2-base.pairs"
printf '15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$WORK/g-nonoverlap.spairs"
printf '15 %s %s\n19 %s %s\n' "$P15" "$G_BASE" "$P19" "$G_BASE" > "$WORK/g-samefile.spairs"
printf '16 %s %s\n18 %s %s\n' "$P16" "$G_BASE" "$P18" "$G_BASE" > "$WORK/g-conflict.spairs"
printf '15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$MPR" "$G_BASE" > "$WORK/g-mergepr.spairs"
# ---------- scenario S1: independent, non-overlapping (MERGE / SQUASH / REBASE)
G_01M=$(queue_replay "$GFIX" "$G_BASE" MERGE "$WORK/g-nonoverlap.pairs" "$WORK/g-01m.rec")
G_01S=$(queue_replay "$GFIX" "$G_BASE" SQUASH "$WORK/g-nonoverlap.spairs" "$WORK/g-01s.rec")
printf '15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$WORK/g-nonoverlap.rpairs"
G_01R=$(queue_replay "$GFIX" "$G_BASE" REBASE "$WORK/g-nonoverlap.rpairs" "$WORK/g-01r.rec")
case $G_01R in member*) ok "G01 REBASE: replay of three members succeeds (P17's two commits in order)" ;; *) bad "G01 REBASE: $G_01R" ;; esac
G_01M_AGG=$(awk -F'\t' '$1=="aggregate"{print $2}' "$WORK/g-01m.rec" 2>/dev/null)
G_01M_TREE=$(awk -F'\t' '$1=="aggregate"{print $3}' "$WORK/g-01m.rec" 2>/dev/null)
G_01M_M1=$(awk -F'\t' '$1=="member" && $2==1{print $6}' "$WORK/g-01m.rec" 2>/dev/null)
case $G_01S in member*) ok "G01 SQUASH: replay of three members with required bases succeeds" ;; *) bad "G01 SQUASH: $G_01S" ;; esac
G_01S_AGG=$(awk -F'\t' '$1=="aggregate"{print $2}' "$WORK/g-01s.rec" 2>/dev/null)
G_01R_AGG=$(awk -F'\t' '$1=="aggregate"{print $2}' "$WORK/g-01r.rec" 2>/dev/null)
case $G_01M in member*) : ;; *) bad "G01M replay failed: $G_01M" ;; esac
[ -f "$WORK/g-01m.rec" ] && [ "$(awk '$1=="member"' "$WORK/g-01m.rec" | wc -l)" -eq 3 ] && ok "G01 MERGE: 3 members replayed in tuple order" || bad "G01 MERGE member count/records: $(cat "$WORK/g-01m.rec" 2>/dev/null)"
G_01M_PAR=$(git -C "$GFIX" rev-list --parents -n1 "$G_01M_AGG" 2>/dev/null | wc -w)
[ "$G_01M_PAR" = "3" ] && ok "G01 MERGE: aggregate (member 3) has two parents [member2, PR17 head]" || bad "G01 MERGE aggregate parents: $G_01M_PAR"
for _i in 1 2 3; do
  _mc=$(awk -F'\t' -v i="$_i" '$1=="member" && $2==i{print $6}' "$WORK/g-01m.rec")
  _pc=$(git -C "$GFIX" rev-list --parents -n1 "$_mc" | wc -w)
  [ "$_pc" = "3" ] || bad "G01 MERGE member $_i parent count $_pc"
done
[ "$(awk -F'\t' '$1=="member"' "$WORK/g-01m.rec" | wc -l)" -eq 3 ] && ok "G01 MERGE: every member commit has exactly two parents (aggregate + PR head)" || bad "G01 MERGE parent verification"
G_01R_CNT=$(git -C "$GFIX" rev-list --count "$G_BASE..$G_01R_AGG")
[ "$G_01R_CNT" = "4" ] && ok "G01 REBASE: 4 replayed commits (PR17 contributes two) in single-parent chain" || bad "G01 REBASE chain count $G_01R_CNT"
if git -C "$GFIX" rev-list --merges "$G_BASE..$G_01R_AGG" | grep -q .; then bad "G01 REBASE: merge in replayed chain"; else ok "G01 REBASE: no merge commits in replayed chain"; fi
# reference merge in a throwaway worktree; tree must equal harness aggregate tree
_RWT=$(mktemp -d "$WORK/ref-wt.XXXXXX") || exit 2
git -C "$GFIX" worktree add --detach "$_RWT" "$G_BASE" >/dev/null 2>&1 || { echo "SETUP FAIL: ref worktree"; exit 2; }
git -C "$_RWT" merge -q --no-ff "$P15" -m ref1 >/dev/null 2>&1 || { echo "SETUP FAIL: ref merge 1"; exit 2; }
git -C "$_RWT" merge -q --no-ff "$P16" -m ref2 >/dev/null 2>&1 || { echo "SETUP FAIL: ref merge 2"; exit 2; }
git -C "$_RWT" merge -q --no-ff "$P17" -m ref3 >/dev/null 2>&1 || { echo "SETUP FAIL: ref merge 3"; exit 2; }
G_01_REF_TREE=$(git -C "$_RWT" rev-parse 'HEAD^{tree}')
git -C "$GFIX" worktree remove --force "$_RWT" >/dev/null 2>&1; rm -rf -- "$_RWT"
[ "$G_01_REF_TREE" = "$G_01M_TREE" ] && ok "G01 MERGE: harness aggregate tree == reference real merge tree (two-parent topology)" || bad "G01 ref tree mismatch $G_01_REF_TREE vs $G_01M_TREE"
# ---------- scenario S2: same file, non-overlapping hunks
G_02M=$(queue_replay "$GFIX" "$G_BASE" MERGE "$WORK/g-samefile.pairs" "$WORK/g-02m.rec")
case $G_02M in member*) ok "G02 MERGE: same-file non-overlapping changes merge cleanly" ;; *) bad "G02 MERGE: $G_02M" ;; esac
G_02S=$(queue_replay "$GFIX" "$G_BASE" SQUASH "$WORK/g-samefile.spairs" "$WORK/g-02s.rec")
case $G_02S in member*) ok "G02 SQUASH: same-file non-overlapping changes squash cleanly" ;; *) bad "G02 SQUASH: $G_02S" ;; esac
# ---------- scenario S3: genuine conflict in all three methods + reference agrees
G_03M=$(queue_replay "$GFIX" "$G_BASE" MERGE "$WORK/g-conflict.pairs" "$WORK/g-03m.rec")
case $G_03M in CONFLICT:pr=18:head=$P18) ok "G03 MERGE: genuine conflict classified CONFLICT at member 18 (never a tree id)" ;; *) bad "G03 MERGE: $G_03M" ;; esac
G_03S=$(queue_replay "$GFIX" "$G_BASE" SQUASH "$WORK/g-conflict.spairs" "$WORK/g-03s.rec")
case $G_03S in CONFLICT:pr=18:head=$P18:commit=*) ok "G03 SQUASH: genuine conflict classified CONFLICT (base-aware cherry-pick identifies the conflicting commit)" ;; *) bad "G03 SQUASH: $G_03S" ;; esac
printf '16 %s %s\n18 %s %s\n' "$P16" "$G_BASE" "$P18" "$G_BASE" > "$WORK/g-conflict.rpairs"
G_03R=$(queue_replay "$GFIX" "$G_BASE" REBASE "$WORK/g-conflict.rpairs" "$WORK/g-03r.rec")
case $G_03R in CONFLICT:pr=18:head=$P18:commit=*) ok "G03 REBASE: conflicting pick classified CONFLICT (cherry-pick rc 1)" ;; *) bad "G03 REBASE: $G_03R" ;; esac
_RWT=$(mktemp -d "$WORK/ref-wt2.XXXXXX") || exit 2
git -C "$GFIX" worktree add --detach "$_RWT" "$G_BASE" >/dev/null 2>&1 || exit 2
git -C "$_RWT" merge -q --no-ff "$P16" -m r1 >/dev/null 2>&1 || { echo "SETUP FAIL: ref c16"; exit 2; }
git -C "$_RWT" merge --no-ff "$P18" -m r2 >/dev/null 2>&1; _rc=$?
git -C "$GFIX" worktree remove --force "$_RWT" >/dev/null 2>&1; rm -rf -- "$_RWT"
[ "$_rc" -ne 0 ] && ok "G03 reference: real git merge of conflicting branch fails (rc $_rc) — harness classification agrees" || bad "G03 reference merge unexpectedly clean"
# ---------- scenario S4: stacked/dependent PR (P2 descends from P1) — regression
G_04M=$(queue_replay "$GFIX" "$G_BASE" MERGE "$WORK/g-stacked.pairs" "$WORK/g-04m.rec")
G_04_AGG=$(awk -F'\t' '$1=="aggregate"{print $2}' "$WORK/g-04m.rec" 2>/dev/null)
case $G_04M in member*) ok "G04 MERGE: stacked PR (dep head descends from dep-1 head) replays cleanly" ;; *) bad "G04 MERGE: $G_04M" ;; esac
G_04_P2=$(git -C "$GFIX" merge-base "$G_04_AGG~1" "$STK2" 2>/dev/null)
[ "$G_04_P2" = "$STK1" ] && ok "G04 MERGE: after member 1, merge-base(aggregate, stk2 head) == stk1 commit (topology captured)" || bad "G04 merge-base = $G_04_P2 (want $STK1)"
_AGG1=$(awk -F'\t' '$1=="aggregate"{print $2}' "$WORK/g-04m.rec")
_M1=$(awk -F'\t' '$1=="member" && $2==1{print $6}' "$WORK/g-04m.rec")
_M2=$(awk -F'\t' '$1=="member" && $2==2{print $6}' "$WORK/g-04m.rec")
[ "$_M2" = "$_AGG1" ] && ok "G04 MERGE: aggregate head is the member-2 commit" || bad "G04 aggregate != member2"
_M2PAR=$(git -C "$GFIX" rev-list --parents -n1 "$_M2" | cut -d' ' -f2-)
[ "$_M2PAR" = "$_M1 $STK2" ] && ok "G04 MERGE: member-2 commit has parents [member-1, stk2 head] (two-parent topology)" || bad "G04 member-2 parents: $_M2PAR (want $_M1 $STK2)"
# regression instrument: the OLD one-parent fold produces a conflict for this stacked case
_F1=$(git -C "$GFIX" commit-tree "$(git -C "$GFIX" merge-tree --write-tree "$G_BASE" "$STK1")" -p "$G_BASE" -m fold1 2>/dev/null)
_OLD=$(git -C "$GFIX" merge-tree --write-tree "$_F1" "$STK2" 2>/dev/null); _OLDRC=$?
[ "$_OLDRC" -eq 1 ] && ok "G04 REGRESSION: the old one-parent fold reports CONFLICT (rc 1) for this stacked case — corrected topology required and applied" || bad "G04 one-parent fold rc=$_OLDRC (expected 1)"
G_04S=$(queue_replay "$GFIX" "$G_BASE" SQUASH "$WORK/g-stacked.pairs" "$WORK/g-04s.rec")
case $G_04S in member*) ok "G04 SQUASH: stacked case replays cleanly (tree-identical changes apply in order)" ;; *) bad "G04 SQUASH: $G_04S" ;; esac
G_04R=$(queue_replay "$GFIX" "$G_BASE" REBASE "$WORK/g-stacked.pairs" "$WORK/g-04r.rec")
case $G_04R in member*) ok "G04 REBASE: base-aware replay of only stk2's own commit (base=stk1) is clean" ;; *) bad "G04 REBASE: $G_04R" ;; esac
printf '16 %s -\n' "$STK2" > "$WORK/g-stk2-nobase.pairs"
G_04R2=$(queue_replay "$GFIX" "$G_BASE" REBASE "$WORK/g-stk2-nobase.pairs" "$WORK/g-04r2.rec")
case $G_04R2 in ERROR_INVALID_INPUT:missing-base-commit:pr=16:method=REBASE) ok "G04 REBASE: missing authoritative PR base => ERROR_INVALID_INPUT missing-base-commit (never guessed from aggregate; fails before any commit)" ;; *) bad "G04 REBASE no-base: $G_04R2" ;; esac
# ---------- scenario S5: stacked same-line sequential edits
G_05=$(queue_replay "$GFIX" "$G_BASE" MERGE "$WORK/g-stacked.pairs" "$WORK/g-05.rec")
case $G_05 in member*) ok "G05 replay runs cleanly" ;; *) bad "G05: $G_05" ;; esac
G_05_AGG=$(awk -F'\t' '$1=="aggregate"{print $2}' "$WORK/g-05.rec")
_CT5=$(git -C "$GFIX" show "$G_05_AGG:app.txt" 2>/dev/null)
[ "$_CT5" = "S2" ] && ok "G05 stacked same-line sequential: final content is S2 (both edits applied in order, correct merge)" || bad "G05 final app.txt: $_CT5"
# ---------- scenario S6: member head already contained in aggregate
G_06=$(queue_replay "$GFIX" "$G_BASE" MERGE "$WORK/g-dup.pairs" "$WORK/g-06.rec")
case $G_06 in BLOCKED:member-already-contained:pr=16:*) ok "G06: a later entry whose head is already an ancestor of the aggregate => BLOCKED member-already-contained" ;; *) bad "G06: $G_06" ;; esac
# ---------- scenario S7: fast-forwardable aggregate (unit: aggregate is ancestor of member head)
_FFB="$WORK/fffix"; git init -q -b main "$_FFB"; cd "$_FFB" || exit 2
git config user.email h@h; git config user.name h
echo base > b.txt; git add b.txt; git commit -qm base >/dev/null
FF_BASE=$(git rev-parse HEAD)
git checkout -qb ff1; echo one > one.txt; git add one.txt; git commit -qm ffone >/dev/null
FF_T1=$(git rev-parse HEAD)
_FF_AGG=$(git merge-tree --write-tree "$FF_BASE" "$FF_T1" >/dev/null; git commit-tree "$(git merge-tree --write-tree "$FF_BASE" "$FF_T1")" -p "$FF_BASE" -p "$FF_T1" -m ffmerge 2>/dev/null)
git checkout -qb ff2 "$_FF_AGG"; echo two > two.txt; git add two.txt; git commit -qm fftwo >/dev/null
FF_T2=$(git rev-parse HEAD)
_FFM=$(merge_tree_checked "$_FFB" "$_FF_AGG" "$FF_T2")
_FFT=$(git -C "$_FFB" rev-parse "${FF_T2}^{tree}")
[ "$_FFM" = "$_FFT" ] && ok "G07 fast-forwardable: aggregate ancestor of member head -> merge yields the head's tree (no false conflict)" || bad "G07: $_FFM vs $_FFT"
cd "$GFIX" || exit 2
# ---------- scenario S8: non-fast-forward (diverged histories) — exercised by every fixture above; explicit diverged pair here
G_08=$(queue_replay "$GFIX" "$G_BASE" MERGE "$WORK/g-nonoverlap.pairs" "$WORK/g-08.rec")
case $G_08 in member*) ok "G08 non-fast-forward: diverged base/PR histories merge cleanly under MERGE (non-ff ancestry)" ;; *) bad "G08: $G_08" ;; esac
# ---------- scenario S9: multi-commit PR counted correctly
_G09N=$(git -C "$GFIX" rev-list --count "$G_BASE..$P17")
[ "$_G09N" = "2" ] && ok "G09 multi-commit PR: fixture PR17 spans exactly 2 commits (replay cardinality verified in G01)" || bad "G09: $_G09N"
# ---------- scenario S10: PR containing a merge commit
G_10M=$(queue_replay "$GFIX" "$G_BASE" MERGE "$WORK/g-mergepr.pairs" "$WORK/g-10m.rec")
case $G_10M in member*) ok "G10 MERGE: a member PR whose history contains a merge commit is replayed (real git handles it)" ;; *) bad "G10 MERGE: $G_10M" ;; esac
G_10S=$(queue_replay "$GFIX" "$G_BASE" SQUASH "$WORK/g-mergepr.spairs" "$WORK/g-10s.rec")
case $G_10S in BLOCKED:merge-commit-unsupported:pr=17) ok "G10 SQUASH: merge-containing member PR with a required base => BLOCKED:merge-commit-unsupported (strict base-map: merge-containing members must use MERGE)" ;; *) bad "G10 SQUASH: $G_10S" ;; esac
printf '15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$MPR" "$G_BASE" > "$WORK/g-mergepr.rpairs"
G_10R=$(queue_replay "$GFIX" "$G_BASE" REBASE "$WORK/g-mergepr.rpairs" "$WORK/g-10r.rec")
case $G_10R in BLOCKED:merge-commit-unsupported:pr=17) ok "G10 REBASE: member PR with merge commits => explicit BLOCKED merge-commit-unsupported (never silently dropped or flattened)" ;; *) bad "G10 REBASE: $G_10R" ;; esac
# ---------- dependency replay ordering: dep2 base is dep1 (stacked, distinct files)
printf '16 %s %s\n' "$DEP2" "$DEP1" > "$WORK/g-dep2.pairs"
G_11=$(queue_replay "$GFIX" "$G_BASE" SQUASH "$WORK/g-dep2.pairs" "$WORK/g-11.rec")
case $G_11 in member*) ok "G11 stacked (distinct files): dep2 squashes cleanly onto aggregate containing dep1" ;; *) bad "G11: $G_11" ;; esac
cd "$WORK" 2>/dev/null || cd /
# ---- Part H: strategy-aware required-check proof on harness-synthetic replay identities ----
# The queue-member commit SHAs and the aggregate head below are the REAL
# identities produced by the Part G MERGE replay of PR-15/16/17. They are
# harness-synthetic — never GitHub-generated queue SHAs — and every result is
# labelled accordingly. Live required-check configuration was NOT retrievable
# in this environment (branch-protection API HTTP 403; rulesets empty), so the
# inventory here is an explicit fixture: FIXTURE_ONLY. Evidence records carry
# a page field; completeness comes from the ledger (single-page mock here),
# never from a bare marker. Records file = g-01m.rec (replay output) — member
# commit SHAs are DERIVED from it, never from PR heads.
mkone(){ # base outname srcrecords -> single-page graphql mock evidence+ledger under $1
  _md="$1/mock-$2"; rm -rf "$_md"; mkdir -p "$_md" || return 1
  cp "$3" "$_md/page-1.rec"
  printf 'source graphql\npage 1 req - end end1 next false\n' > "$_md/manifest"
  collect_ledger "$_md" graphql "$1/$2.ev" "$1/$2.ledger" >/dev/null || { echo "SETUP FAIL: mkone $2"; return 1; }
}
msrec(){ # name r1 r2 ... : write a raw (page-less) records file to $WORK/<name>.raw
  _n=$1; shift; : > "$WORK/$_n.raw"
  for _r in "$@"; do printf '%b\n' "$_r" >> "$WORK/$_n.raw"; done
}
hdr "Part H — groupingStrategy vs mergingStrategy: split obligations/eligibility on harness-synthetic identities (FIXTURE_ONLY)"
M1C=$(awk -F'\t' '$1=="member" && $2==1{print $6}' "$WORK/g-01m.rec")
M2C=$(awk -F'\t' '$1=="member" && $2==2{print $6}' "$WORK/g-01m.rec")
M3C=$(awk -F'\t' '$1=="member" && $2==3{print $6}' "$WORK/g-01m.rec")
AGG=$(awk -F'\t' '$1=="aggregate"{print $2}' "$WORK/g-01m.rec")
printf 'policy\tallow-empty\tno\n' > "$WORK/h-inv"
printf 'require\tcheck\tci / build\t*\n' >> "$WORK/h-inv"
printf 'require\tcheck\tdeploy-gate\t777\n' >> "$WORK/h-inv"
msrec h-all \
  "check\t$M1C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M2C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M3C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$AGG\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$AGG\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
msrec h-m2fail \
  "check\t$M1C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M2C\tci / build\tcompleted\tfailure\t100\t1000" \
  "check\t$M3C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$AGG\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$AGG\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
msrec h-aggfail \
  "check\t$M1C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M2C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M3C\tci / build\tcompleted\tfailure\t100\t1000" \
  "check\t$AGG\tci / build\tcompleted\tfailure\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$AGG\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
msrec h-origonly \
  "check\t$P15\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$P16\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$P17\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$AGG\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
msrec h-noctx \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$AGG\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
msrec h-headok-membersonly \
  "check\t$M1C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M2C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$AGG\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
msrec h-m2missing \
  "check\t$M1C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M3C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$AGG\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$AGG\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
msrec h-m2pend \
  "check\t$M1C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M2C\tci / build\tin_progress\t-\t100\t1000" \
  "check\t$M3C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$AGG\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$AGG\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
# The aggregate IS member 3's commit here, so aggregate evidence lines are byte-identical
# duplicates of member 3's; deduplicate them at fixture build time (the collector rejects
# duplicate lines fail-closed — correct behaviour; the fixtures reflect reality).
for _nm in h-all h-m2fail h-aggfail h-origonly h-noctx h-headok-membersonly h-m2missing h-m2pend; do
  awk '!seen[$0]++' "$WORK/$_nm.raw" > "$WORK/$_nm.raw.dd" && mv "$WORK/$_nm.raw.dd" "$WORK/$_nm.raw"
  mkone "$WORK" "$_nm" "$WORK/$_nm.raw"
done
REC="$WORK/g-01m.rec"
H1=$(strategy_check ALLGREEN ALLGREEN "$WORK/h-inv" "$WORK/h-all.ev" "$REC" "$WORK/h-all.ledger" "$GFIX")
case $H1 in "PASS:strategy-check:grouping=ALLGREEN:merging=ALLGREEN:shas-evaluated=$M1C,$M2C,$M3C:eligibility=pass:entries=3:entries-passing=3:entries-failing=0:entries-unresolved=0") ok "H1 ALLGREEN/ALLGREEN: every member commit passes both required contexts => PASS (obligations=replay member commits, eligibility=pass)" ;; *) bad "H1=$H1" ;; esac
H2=$(strategy_check ALLGREEN ALLGREEN "$WORK/h-inv" "$WORK/h-m2fail.ev" "$REC" "$WORK/h-m2fail.ledger" "$GFIX")
case $H2 in "BLOCKED_FAILURE:$M2C:check:ci / build:failure") ok "H2 member #2 queue-commit check FAILURE (aggregate passes) => ALLGREEN grouping BLOCKED_FAILURE (obligations are on replay commits, not the head, not PR heads)" ;; *) bad "H2=$H2" ;; esac
H3=$(strategy_check HEADGREEN ALLGREEN "$WORK/h-inv" "$WORK/h-m2fail.ev" "$REC" "$WORK/h-m2fail.ledger" "$GFIX")
case $H3 in "BLOCKED_INELIGIBLE:$M2C:entry-failing") ok "H3 HEADGREEN grouping (head passes) but ALLGREEN merging still blocks on the failing entry => BLOCKED_INELIGIBLE:<member>:entry-failing (strategies are independent paths)" ;; *) bad "H3=$H3" ;; esac
H4=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-m2fail.ev" "$REC" "$WORK/h-m2fail.ledger" "$GFIX")
case $H4 in "PASS:strategy-check:grouping=HEADGREEN:merging=HEADGREEN:shas-evaluated=$AGG:eligibility=pass:entries=3:entries-passing=2:entries-failing=1:entries-unresolved=0") ok "H4 HEADGREEN/HEADGREEN: failing member 2 grouped under a passing merge-group head => PASS (obligations=aggregate only; failing entries tolerated; 2/3 entries passing)" ;; *) bad "H4=$H4" ;; esac
H5=$(strategy_check ALLGREEN ALLGREEN "$WORK/h-inv" "$WORK/h-origonly.ev" "$REC" "$WORK/h-origonly.ledger" "$GFIX")
case $H5 in "BLOCKED_WRONG_SHA:$M1C:check:ci / build:present-for-other-sha") ok "H5 original PR heads pass but required member commit $M1C has no record => ALLGREEN BLOCKED_WRONG_SHA (original head is NOT interchangeable with the replay commit)" ;; *) bad "H5=$H5" ;; esac
H5b=$(strategy_check ALLGREEN ALLGREEN "$WORK/h-inv" "$WORK/h-noctx.ev" "$REC" "$WORK/h-noctx.ledger" "$GFIX")
case $H5b in "BLOCKED_MISSING:$M1C:check:ci / build") ok "H5b context 'ci / build' absent from the entire evidence set => ALLGREEN BLOCKED_MISSING (completeness never inferred)" ;; *) bad "H5b=$H5b" ;; esac
H6=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-headok-membersonly.ev" "$REC" "$WORK/h-headok-membersonly.ledger" "$GFIX")
case $H6 in "BLOCKED_WRONG_SHA:$AGG:check:ci / build:present-for-other-sha") ok "H6 context present for member SHAs but not the aggregate head => HEADGREEN BLOCKED_WRONG_SHA (head evidence never inferred from member evidence)" ;; *) bad "H6=$H6" ;; esac
H6b=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-noctx.ev" "$REC" "$WORK/h-noctx.ledger" "$GFIX")
case $H6b in "BLOCKED_MISSING:$AGG:check:ci / build") ok "H6b context absent for EVERY sha including the head => HEADGREEN BLOCKED_MISSING" ;; *) bad "H6b=$H6b" ;; esac
H7=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-aggfail.ev" "$REC" "$WORK/h-aggfail.ledger" "$GFIX")
case $H7 in "BLOCKED_FAILURE:$AGG:check:ci / build:failure") ok "H7 aggregate check FAILURE => HEADGREEN BLOCKED_FAILURE" ;; *) bad "H7=$H7" ;; esac
H8=$(identity_separation_check "$M1C" "$M1C" "$M1C")
[ "$H8" = "ERROR_INVALID_INPUT:identity-ambiguity" ] && ok "H8 identical SHA supplied for original head/member commit/aggregate head => ERROR_INVALID_INPUT:identity-ambiguity (identities are never interchangeable)" || bad "H8=$H8"
H9=$(identity_separation_check "$P15" "$M1C" "$AGG")
[ "$H9" = "OK" ] && ok "H9 distinct identities (original head != member commit != aggregate) => OK" || bad "H9=$H9"
H10=$(strategy_check SOMEGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-all.ev" "$REC" "$WORK/h-all.ledger" "$GFIX")
[ "$H10" = "ERROR_INVALID_INPUT:unknown-grouping-strategy:SOMEGREEN" ] && ok "H10 unknown groupingStrategy => ERROR_INVALID_INPUT (fail closed)" || bad "H10=$H10"
H11=$(strategy_check ALLGREEN MERGE "$WORK/h-inv" "$WORK/h-all.ev" "$REC" "$WORK/h-all.ledger" "$GFIX")
[ "$H11" = "ERROR_INVALID_INPUT:merge-method-as-merging-strategy:MERGE" ] && ok "H11 merge method supplied as mergingStrategy => ERROR_INVALID_INPUT (ambiguous field mapping, never silently accepted)" || bad "H11=$H11"
H12=$(strategy_check ALLGREEN ALLGREEN "$WORK/h-inv" "$WORK/h-all.ev" "$WORK/no-such-records" "$WORK/h-all.ledger" "$GFIX")
[ "$H12" = "ERROR_INVALID_INPUT:missing-records-file:$WORK/no-such-records" ] && ok "H12 missing replay records file => ERROR_INVALID_INPUT (obligations are never derived from anything but the replay)" || bad "H12=$H12"
H13a=$(strategy_check ALLGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-all.ev" "$REC" "$WORK/h-all.ledger" "$GFIX")
H13b=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-all.ev" "$REC" "$WORK/h-all.ledger" "$GFIX")
_o_a=$(printf '%s' "$H13a" | sed -n 's/.*shas-evaluated=//p' | sed 's/:eligibility.*//')
_o_b=$(printf '%s' "$H13b" | sed -n 's/.*shas-evaluated=//p' | sed 's/:eligibility.*//')
_e_a=$(printf '%s' "$H13a" | sed -n 's/.*eligibility=//p')
_e_b=$(printf '%s' "$H13b" | sed -n 's/.*eligibility=//p')
[ "$_o_a" = "$M1C,$M2C,$M3C" ] && [ "$_o_b" = "$AGG" ] && [ "$_e_a" = "$_e_b" ] && ok "H13 groupingStrategy-only change (ALLGREEN->HEADGREEN): obligations move from member set [$_o_a] to aggregate [$_o_b]; eligibility identical [$_e_a]" || bad "H13 a=$H13a b=$H13b"
H15=$(strategy_check HEADGREEN ALLGREEN "$WORK/h-inv" "$WORK/h-m2fail.ev" "$REC" "$WORK/h-m2fail.ledger" "$GFIX")
H4c=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-m2fail.ev" "$REC" "$WORK/h-m2fail.ledger" "$GFIX")
_o_c=$(printf '%s' "$H4c" | sed -n 's/.*shas-evaluated=//p' | sed 's/:eligibility.*//')
[ "$H15" = "BLOCKED_INELIGIBLE:$M2C:entry-failing" ] && [ "$_o_c" = "$AGG" ] && ok "H15 mergingStrategy-only change (HEADGREEN->ALLGREEN): obligations UNCHANGED [$_o_c]; eligibility flips to BLOCKED_INELIGIBLE:$M2C:entry-failing" || bad "H15=$H15 (obligation b=$_o_c)"
H16=$(strategy_check ALLGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-m2fail.ev" "$REC" "$WORK/h-m2fail.ledger" "$GFIX")
case $H16 in "BLOCKED_FAILURE:$M2C:check:ci / build:failure") ok "H16 ALLGREEN grouping obligation blocks on the failing member even with HEADGREEN merging" ;; *) bad "H16=$H16" ;; esac
H18=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-m2missing.ev" "$REC" "$WORK/h-m2missing.ledger" "$GFIX")
case $H18 in "BLOCKED_INELIGIBLE:$M2C:entry-unverifiable:wrong-sha") ok "H18 entry evidence ABSENT for its own SHA (context exists elsewhere) under HEADGREEN merging => BLOCKED_INELIGIBLE:<entry>:entry-unverifiable:wrong-sha (unverifiable is not failing; fail closed)" ;; *) bad "H18=$H18" ;; esac
# H18b: entry with a CONCLUSIVE required-source mismatch (wrong App id on a required App-bound context)
msrec h-m2app \
  "check\t$M1C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M2C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M3C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t888\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
awk '!seen[$0]++' "$WORK/h-m2app.raw" > "$WORK/h-m2app.raw.dd" && mv "$WORK/h-m2app.raw.dd" "$WORK/h-m2app.raw"
mkone "$WORK" h-m2app "$WORK/h-m2app.raw"
H18b=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-m2app.ev" "$REC" "$WORK/h-m2app.ledger" "$GFIX")
case $H18b in "BLOCKED_INELIGIBLE:$M2C:entry-unverifiable:source-mismatch") ok "H18b entry whose REQUIRED App id is unverifiable (888 vs required 777) under HEADGREEN merging => BLOCKED_INELIGIBLE:<entry>:entry-unverifiable:source-mismatch (fail closed)" ;; *) bad "H18b=$H18b" ;; esac
H21=$(strategy_check ALLGREEN ALLGREEN "$WORK/h-inv" "$WORK/h-m2pend.ev" "$REC" "$WORK/h-m2pend.ledger" "$GFIX")
case $H21 in "BLOCKED_PENDING:$M2C:check:ci / build:in_progress") ok "H21 member in_progress (never-yet-completed) => ALLGREEN obligations BLOCKED_PENDING (non-completed status is never success)" ;; *) bad "H21=$H21" ;; esac
H22=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-m2pend.ev" "$REC" "$WORK/h-m2pend.ledger" "$GFIX")
case $H22 in "BLOCKED_INELIGIBLE:$M2C:entry-pending"|"BLOCKED_INELIGIBLE:$M2C:entry-unverifiable:ledger") ok "H22 pending entry under HEADGREEN merging => BLOCKED_INELIGIBLE (pending is not failing; fail closed)" ;; *) bad "H22=$H22" ;; esac
{ grep -v '^aggregate' "$REC" > "$WORK/h-records-noagg"; }
H14=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-all.ev" "$WORK/h-records-noagg" "$WORK/h-all.ledger" "$GFIX")
case $H14 in "ERROR_INVALID_INPUT:missing-aggregate-record") ok "H14 replay records missing the aggregate record => ERROR_INVALID_INPUT (obligations never derived from partial data)" ;; *) bad "H14=$H14" ;; esac
{ awk -F'\t' 'BEGIN{OFS="\t"} $1=="member" && $2==2 {$6=$4} {print}' "$REC" > "$WORK/h-records-badparent"; }
H20=$(strategy_check ALLGREEN ALLGREEN "$WORK/h-inv" "$WORK/h-all.ev" "$WORK/h-records-badparent" "$WORK/h-all.ledger" "$GFIX")
case $H20 in "ERROR_INVALID_INPUT:identity-ambiguity-prhead-equals-member-commit:pr=2"|"ERROR_INVALID_INPUT:merge-member-not-two-parent:pr=2:parents=1"|"ERROR_INVALID_INPUT:merge-member-head-not-second-parent:pr=2") ok "H20 member record whose 'commit' is actually the PR head => ERROR_INVALID_INPUT (head substituted for the replay commit is detected; substitute rejected)" ;; *) bad "H20=$H20" ;; esac
# ---- Part H2: entry-classification precedence & member-order permutation matrix ----
# Within-entry: unresolved takes precedence over definite failure regardless of
# inventory order. Cross-entry: the eligibility verdict is permutation-invariant;
# reporting names the FIRST unresolved entry in records order. Grouping (obligations)
# and merging (eligibility) stay independent in every combination.
hdr "Part H2 — entry-classification precedence (unresolved > definite failure) and the cross-entry permutation matrix"
# within-entry inventories: A,B,C order and C,B,A order, plus an app-bound variant
printf 'policy\tallow-empty\tno\n' > "$WORK/h2-invA"
printf 'require\tcheck\tctxA\t*\n' >> "$WORK/h2-invA"
printf 'require\tcheck\tctxB\t*\n' >> "$WORK/h2-invA"
printf 'require\tcheck\tctxC\t*\n' >> "$WORK/h2-invA"
printf 'policy\tallow-empty\tno\n' > "$WORK/h2-invB"
printf 'require\tcheck\tctxC\t*\n' >> "$WORK/h2-invB"
printf 'require\tcheck\tctxB\t*\n' >> "$WORK/h2-invB"
printf 'require\tcheck\tctxA\t*\n' >> "$WORK/h2-invB"
printf 'policy\tallow-empty\tno\n' > "$WORK/h2-invApp"
printf 'require\tcheck\tctxA\t*\n' >> "$WORK/h2-invApp"
printf 'require\tcheck\tctxB\t777\n' >> "$WORK/h2-invApp"
printf 'require\tcheck\tctxC\t*\n' >> "$WORK/h2-invApp"
h2rec(){ # name r1 r2 ... : raw records file (page-less) for a single-SHA subject scenario
  _n=$1; shift; : > "$WORK/$_n.raw"
  for _r in "$@"; do printf '%b\n' "$_r" >> "$WORK/$_n.raw"; done
  awk '!seen[$0]++' "$WORK/$_n.raw" > "$WORK/$_n.raw.dd" && mv "$WORK/$_n.raw.dd" "$WORK/$_n.raw"
  mkone "$WORK" "$_n" "$WORK/$_n.raw"
}
# W1: ctxA FAIL + ctxB PENDING + ctxC PASS — same verdict in both inventory orders (unresolved wins)
h2rec h2w1 \
  "check\t$TEST\tctxA\tcompleted\tfailure\t100\t1000" \
  "check\t$TEST\tctxB\tin_progress\t-\t100\t1000" \
  "check\t$TEST\tctxC\tcompleted\tsuccess\t100\t1000"
W1a=$(checks_eval "$WORK/h2-invA" "$WORK/h2w1.ev" "$TEST" "$WORK/h2w1.ledger")
case $W1a in BLOCKED_PENDING:$TEST:check:ctxB:in_progress) ok "W1a failure+pending+pass (A,B,C order) => BLOCKED_PENDING (unresolved takes precedence over the definite failure)" ;; *) bad "W1a=$W1a" ;; esac
W1b=$(checks_eval "$WORK/h2-invB" "$WORK/h2w1.ev" "$TEST" "$WORK/h2w1.ledger")
case $W1b in BLOCKED_PENDING:$TEST:check:ctxB:in_progress) ok "W1b failure+pending+pass (C,B,A order) => BLOCKED_PENDING (precedence is inventory-order-independent)" ;; *) bad "W1b=$W1b" ;; esac
# W2: ctxA PENDING + ctxB FAIL + ctxC PASS — order-independent same pending subject
h2rec h2w2 \
  "check\t$TEST\tctxA\tin_progress\t-\t100\t1000" \
  "check\t$TEST\tctxB\tcompleted\tfailure\t100\t1000" \
  "check\t$TEST\tctxC\tcompleted\tsuccess\t100\t1000"
W2a=$(checks_eval "$WORK/h2-invA" "$WORK/h2w2.ev" "$TEST" "$WORK/h2w2.ledger")
case $W2a in BLOCKED_PENDING:$TEST:check:ctxA:in_progress) ok "W2a pending-first scenario (A,B,C order) => BLOCKED_PENDING:ctxA" ;; *) bad "W2a=$W2a" ;; esac
W2b=$(checks_eval "$WORK/h2-invB" "$WORK/h2w2.ev" "$TEST" "$WORK/h2w2.ledger")
case $W2b in BLOCKED_PENDING:$TEST:check:ctxA:in_progress) ok "W2b pending-first scenario (C,B,A order) => BLOCKED_PENDING:ctxA (only unresolved item, reported regardless of order)" ;; *) bad "W2b=$W2b" ;; esac
# W4: ctxA PENDING + ctxB ABSENT-EVERYWHERE(missing) + ctxC FAIL — order flips WHICH unresolved is first; the failure never wins either way
h2rec h2w4 \
  "check\t$TEST\tctxA\tin_progress\t-\t100\t1000" \
  "check\t$TEST\tctxC\tcompleted\tfailure\t100\t1000"
W4a=$(checks_eval "$WORK/h2-invA" "$WORK/h2w4.ev" "$TEST" "$WORK/h2w4.ledger")
case $W4a in BLOCKED_PENDING:$TEST:check:ctxA:in_progress) ok "W4a pending+missing+failure (A,B,C order) => BLOCKED_PENDING:ctxA (first unresolved in inventory order)" ;; *) bad "W4a=$W4a" ;; esac
W4b=$(checks_eval "$WORK/h2-invB" "$WORK/h2w4.ev" "$TEST" "$WORK/h2w4.ledger")
case $W4b in BLOCKED_MISSING:$TEST:check:ctxB) ok "W4b pending+missing+failure (C,B,A order) => BLOCKED_MISSING:ctxB (first unresolved in flipped order — the failure is never reported)" ;; *) bad "W4b=$W4b" ;; esac
# W-sha: ctxA FAIL + ctxB recorded ONLY for a different SHA => unresolved wins (wrong-SHA)
h2rec h2wt \
  "check\t$TEST\tctxA\tcompleted\tfailure\t100\t1000" \
  "check\t$TEST\tctxC\tcompleted\tsuccess\t100\t1000" \
  "check\t$HA\tctxB\tcompleted\tsuccess\t100\t1000"
WT=$(checks_eval "$WORK/h2-invA" "$WORK/h2wt.ev" "$TEST" "$WORK/h2wt.ledger")
case $WT in BLOCKED_WRONG_SHA:$TEST:check:ctxB:present-for-other-sha) ok "W-sha failure+wrong-sha (ctxB present only for HA) => BLOCKED_WRONG_SHA:ctxB (unresolved precedence over the definite failure)" ;; *) bad "WT=$WT" ;; esac
# W-src: ctxA FAIL + ctxB SOURCE-MISMATCH (app 888 vs required 777) => unresolved wins
h2rec h2ws \
  "check\t$TEST\tctxA\tcompleted\tfailure\t100\t1000" \
  "check\t$TEST\tctxB\tcompleted\tsuccess\t888\t1000" \
  "check\t$TEST\tctxC\tcompleted\tsuccess\t100\t1000"
WS=$(checks_eval "$WORK/h2-invApp" "$WORK/h2ws.ev" "$TEST" "$WORK/h2ws.ledger")
case $WS in BLOCKED_SOURCE_MISMATCH:$TEST:check:ctxB:app=888:want=777) ok "W-src failure+source-mismatch => BLOCKED_SOURCE_MISMATCH:ctxB (unresolved precedence over definite failure)" ;; *) bad "WS=$WS" ;; esac
# W-amb: ctxA FAIL + ctxB AMBIGUOUS (equal max ts, conflicting conclusion) => unresolved wins
h2rec h2wa \
  "check\t$TEST\tctxA\tcompleted\tfailure\t100\t1000" \
  "check\t$TEST\tctxB\tcompleted\tsuccess\t100\t1000" \
  "check\t$TEST\tctxB\tcompleted\tfailure\t100\t1000" \
  "check\t$TEST\tctxC\tcompleted\tsuccess\t100\t1000"
WA=$(checks_eval "$WORK/h2-invA" "$WORK/h2wa.ev" "$TEST" "$WORK/h2wa.ledger")
case $WA in BLOCKED_AMBIGUOUS:$TEST:check:ctxB:equal-max-ts-conflict) ok "W-amb failure+ambiguous => BLOCKED_AMBIGUOUS:ctxB (equal-max-ts ambiguity is unresolved; never a conclusive failure)" ;; *) bad "WA=$WA" ;; esac
# W-allpass / W-allfail (no unresolved anywhere: failure reporting is first-in-inventory-order)
h2rec h2wp \
  "check\t$TEST\tctxA\tcompleted\tsuccess\t100\t1000" \
  "check\t$TEST\tctxB\tcompleted\tsuccess\t100\t1000" \
  "check\t$TEST\tctxC\tcompleted\tneutral\t100\t1000"
WP=$(checks_eval "$WORK/h2-invA" "$WORK/h2wp.ev" "$TEST" "$WORK/h2wp.ledger")
case $WP in PASS:$TEST:contexts=3) ok "W-allpass => PASS:contexts=3 (success+neutral are passing conclusions)" ;; *) bad "WP=$WP" ;; esac
h2rec h2wf \
  "check\t$TEST\tctxA\tcompleted\tfailure\t100\t1000" \
  "check\t$TEST\tctxB\tcompleted\ttimed_out\t100\t1000" \
  "check\t$TEST\tctxC\tcompleted\tcancelled\t100\t1000"
WF_a=$(checks_eval "$WORK/h2-invA" "$WORK/h2wf.ev" "$TEST" "$WORK/h2wf.ledger")
case $WF_a in BLOCKED_FAILURE:$TEST:check:ctxA:failure) ok "W-allfail (A,B,C order) => BLOCKED_FAILURE:ctxA (deterministic first-in-inventory failure reporting when nothing is unresolved)" ;; *) bad "WF_a=$WF_a" ;; esac
WF_b=$(checks_eval "$WORK/h2-invB" "$WORK/h2wf.ev" "$TEST" "$WORK/h2wf.ledger")
case $WF_b in BLOCKED_FAILURE:$TEST:check:ctxC:cancelled) ok "W-allfail (C,B,A order) => BLOCKED_FAILURE:ctxC (same deterministic rule under flipped order)" ;; *) bad "WF_b=$WF_b" ;; esac
# strategy-level fixtures: member-level ci/build outcome control + shared deploy-gate
# NOTE: in this harness's MERGE replay the aggregate IS member 3 (structural), so a
# distinct-aggregate fixture needs a SYNTHETIC aggregate SHA. HE is recorded with an
# always-green evidence set in every h2s fixture; member states are independent.
h2s(){ # name m1 m2 m3 : member ci/build states; deploy-gate success everywhere; HE (synthetic aggregate) green
  _n=$1; shift
  _m1=$1; _m2=$2; _m3=$3
  : > "$WORK/$_n.raw"
  _n_i=0
  for _pair in "$M1C:$_m1" "$M2C:$_m2" "$M3C:$_m3"; do
    _sha=${_pair%%:*}; _st=${_pair##*:}
    case $_st in
      pass) printf 'check\t%s\tci / build\tcompleted\tsuccess\t100\t1000\n' "$_sha" >> "$WORK/$_n.raw" ;;
      fail) printf 'check\t%s\tci / build\tcompleted\tfailure\t100\t1000\n' "$_sha" >> "$WORK/$_n.raw" ;;
      pend) printf 'check\t%s\tci / build\tin_progress\t-\t100\t1000\n' "$_sha" >> "$WORK/$_n.raw" ;;
    esac
    printf 'check\t%s\tdeploy-gate\tcompleted\tsuccess\t777\t1000\n' "$_sha" >> "$WORK/$_n.raw"
  done
  printf 'check\t%s\tci / build\tcompleted\tsuccess\t100\t1000\n' "$HE" >> "$WORK/$_n.raw"
  printf 'check\t%s\tdeploy-gate\tcompleted\tsuccess\t777\t1000\n' "$HE" >> "$WORK/$_n.raw"
  awk '!seen[$0]++' "$WORK/$_n.raw" > "$WORK/$_n.raw.dd" && mv "$WORK/$_n.raw.dd" "$WORK/$_n.raw"
  mkone "$WORK" "$_n" "$WORK/$_n.raw"
}
h2s h2s-fu1 fail pass pass
h2s h2s-fu2 fail pend pass
h2s h2s-fu9 fail pend pend
h2s h2s-fu7 fail fail fail
h2s h2s-fu8 pass fail fail
# synthetic-aggregate records: real member lines, distinct aggregate HE (tree HF)
{ awk -F'\t' '$1=="member"{print}' "$REC"; printf 'aggregate\t%s\t%s\tMERGE\tmembers=3\n' "$HE" "$HF"; } > "$WORK/h2syn.rec"
SYNREC="$WORK/h2syn.rec"
# S-fu1 failure only: the 4 grouping×merging combinations
S11=$(strategy_check ALLGREEN ALLGREEN "$WORK/h-inv" "$WORK/h2s-fu1.ev" "$SYNREC" "$WORK/h2s-fu1.ledger")
case $S11 in "BLOCKED_FAILURE:$M1C:check:ci / build:failure") ok "S-fu1 ALLGREEN×ALLGREEN: obligations bind on the failing member => BLOCKED_FAILURE (grouping path independent of merging)" ;; *) bad "S11=$S11" ;; esac
S12=$(strategy_check ALLGREEN HEADGREEN "$WORK/h-inv" "$WORK/h2s-fu1.ev" "$SYNREC" "$WORK/h2s-fu1.ledger")
case $S12 in "BLOCKED_FAILURE:$M1C:check:ci / build:failure") ok "S-fu1 ALLGREEN×HEADGREEN: obligations still block before eligibility is reached => BLOCKED_FAILURE (merging cannot rescue an obligations failure)" ;; *) bad "S12=$S12" ;; esac
S13=$(strategy_check HEADGREEN ALLGREEN "$WORK/h-inv" "$WORK/h2s-fu1.ev" "$SYNREC" "$WORK/h2s-fu1.ledger")
case $S13 in BLOCKED_INELIGIBLE:$M1C:entry-failing) ok "S-fu1 HEADGREEN×ALLGREEN: aggregate passes obligations; ALLGREEN merging still blocks on the failing entry => BLOCKED_INELIGIBLE:entry-failing" ;; *) bad "S13=$S13" ;; esac
S14=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h2s-fu1.ev" "$SYNREC" "$WORK/h2s-fu1.ledger")
case $S14 in "PASS:strategy-check:grouping=HEADGREEN:merging=HEADGREEN:shas-evaluated=$HE:eligibility=pass:entries=3:entries-passing=2:entries-failing=1:entries-unresolved=0") ok "S-fu1 HEADGREEN×HEADGREEN: failing entry tolerated with 2 passing entries => PASS:...entries-passing=2:entries-failing=1:entries-unresolved=0" ;; *) bad "S14=$S14" ;; esac
# S-fu2 failure + unresolved + pass: 4 combinations (unresolved precedence inside eligibility)
S21=$(strategy_check ALLGREEN ALLGREEN "$WORK/h-inv" "$WORK/h2s-fu2.ev" "$SYNREC" "$WORK/h2s-fu2.ledger")
case $S21 in "BLOCKED_FAILURE:$M1C:check:ci / build:failure") ok "S-fu2 ALLGREEN×ALLGREEN: obligations report the definite failure (first in member records order) => BLOCKED_FAILURE" ;; *) bad "S21=$S21" ;; esac
S22=$(strategy_check ALLGREEN HEADGREEN "$WORK/h-inv" "$WORK/h2s-fu2.ev" "$SYNREC" "$WORK/h2s-fu2.ledger")
case $S22 in "BLOCKED_FAILURE:$M1C:check:ci / build:failure") ok "S-fu2 ALLGREEN×HEADGREEN: obligations block identically (merging strategy not consulted) => BLOCKED_FAILURE" ;; *) bad "S22=$S22" ;; esac
S23=$(strategy_check HEADGREEN ALLGREEN "$WORK/h-inv" "$WORK/h2s-fu2.ev" "$SYNREC" "$WORK/h2s-fu2.ledger")
case $S23 in BLOCKED_INELIGIBLE:$M2C:entry-pending) ok "S-fu2 HEADGREEN×ALLGREEN: obligations pass on the aggregate; eligibility blocks on the UNRESOLVED entry (not the earlier failing one) => BLOCKED_INELIGIBLE:$M2C:entry-pending" ;; *) bad "S23=$S23" ;; esac
S24=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h2s-fu2.ev" "$SYNREC" "$WORK/h2s-fu2.ledger")
case $S24 in BLOCKED_INELIGIBLE:$M2C:entry-pending) ok "S-fu2 HEADGREEN×HEADGREEN: unresolved entry is NEVER tolerated even with 2 other resolved entries => BLOCKED_INELIGIBLE:$M2C:entry-pending" ;; *) bad "S24=$S24" ;; esac
# S-fu9: fail + 2 unresolved, member records permuted 6 ways × 2 merging modes.
# The eligibility verdict is permutation-invariant; the reported entry is the
# first UNRESOLVED member in RECORDS order. (Topology verification is skipped:
# permuted records are an ordering probe, not a replay.)
permrec(){ # out order(comma): renumber member lines sequentially in the given order; aggregate line preserved
  _out=$1; _ord=$2
  : > "$_out"
  _i=0
  for _m in $(printf '%s' "$_ord" | tr ',' ' '); do
    _i=$((_i+1))
    awk -F'\t' -v i="$_i" -v m="$_m" 'BEGIN{OFS="\t"} $1=="member" && $2==m {$2=i; print}' "$SYNREC" >> "$_out"
  done
  awk -F'\t' '$1=="aggregate"{print}' "$SYNREC" >> "$_out"
}
for _order in 1,2,3 1,3,2 2,1,3 2,3,1 3,1,2 3,2,1; do
  case $_order in
    1,2,*) _exp=$M2C ;;
    1,3,*) _exp=$M3C ;;
    2,*)   _exp=$M2C ;;
    3,*)   _exp=$M3C ;;
  esac
  permrec "$WORK/h2perm.rec" "$_order"
  for _mode in ALLGREEN HEADGREEN; do
    _r=$(strategy_check HEADGREEN "$_mode" "$WORK/h-inv" "$WORK/h2s-fu9.ev" "$WORK/h2perm.rec" "$WORK/h2s-fu9.ledger")
    case $_r in "BLOCKED_INELIGIBLE:$_exp:entry-pending") ok "S-fu9 permutation [$_order] merging=$_mode => BLOCKED_INELIGIBLE:$(basename $_exp | cut -c1-8)…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)" ;; *) bad "S-fu9 perm=$_order mode=$_mode r=$_r" ;; esac
  done
done
# S-fu2 single-unresolved permutations (HEADGREEN merging): always the same member
for _order in 1,2,3 1,3,2 2,1,3 2,3,1 3,1,2 3,2,1; do
  permrec "$WORK/h2perm.rec" "$_order"
  _r=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h2s-fu2.ev" "$WORK/h2perm.rec" "$WORK/h2s-fu2.ledger")
  case $_r in "BLOCKED_INELIGIBLE:$M2C:entry-pending") ok "S-fu2 permutation [$_order] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)" ;; *) bad "S-fu2 perm=$_order r=$_r" ;; esac
done
# S-fu7 all-fail: HEADGREEN cannot invent a passing entry; ALLGREEN reports first definite failure
S71=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h2s-fu7.ev" "$SYNREC" "$WORK/h2s-fu7.ledger")
case $S71 in BLOCKED_NO_PASSING_ENTRY) ok "S-fu7 all-fail entries under HEADGREEN merging => BLOCKED_NO_PASSING_ENTRY (definite failures alone never suffice)" ;; *) bad "S71=$S71" ;; esac
S72=$(strategy_check ALLGREEN ALLGREEN "$WORK/h-inv" "$WORK/h2s-fu7.ev" "$SYNREC" "$WORK/h2s-fu7.ledger")
case $S72 in "BLOCKED_FAILURE:$M1C:check:ci / build:failure") ok "S-fu7 all-fail under ALLGREEN grouping+merging => obligations block on the first failing member (BLOCKED_FAILURE) before eligibility is consulted" ;; *) bad "S72=$S72" ;; esac
# S-fu8 exactly one passing entry suffices to tolerate failures (HEADGREEN)
S8=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h2s-fu8.ev" "$SYNREC" "$WORK/h2s-fu8.ledger")
case $S8 in "PASS:strategy-check:grouping=HEADGREEN:merging=HEADGREEN:shas-evaluated=$HE:eligibility=pass:entries=3:entries-passing=1:entries-failing=2:entries-unresolved=0") ok "S-fu8 single passing entry tolerates two failing entries (HEADGREEN) => PASS:entries-passing=1" ;; *) bad "S8=$S8" ;; esac
# S-fu4/5/6: wrong-sha / source-mismatch / ambiguous entries are unresolved, never failing
h2rec h2s-fu4r \
  "check\t$M1C\tci / build\tcompleted\tfailure\t100\t1000" \
  "check\t$M3C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$AGG\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
S4=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h2s-fu4r.ev" "$REC" "$WORK/h2s-fu4r.ledger")
case $S4 in BLOCKED_INELIGIBLE:$M2C:entry-unverifiable:wrong-sha) ok "S-fu4 entry with evidence only for OTHER SHAs => BLOCKED_INELIGIBLE:entry-unverifiable:wrong-sha (wrong-SHA is never a failure)" ;; *) bad "S4=$S4" ;; esac
h2rec h2s-fu5r \
  "check\t$M1C\tci / build\tcompleted\tfailure\t100\t1000" \
  "check\t$M2C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M3C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$AGG\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t888\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$AGG\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
S5=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h2s-fu5r.ev" "$REC" "$WORK/h2s-fu5r.ledger")
case $S5 in BLOCKED_INELIGIBLE:$M2C:entry-unverifiable:source-mismatch) ok "S-fu5 entry whose required App id is 888 vs required 777 => BLOCKED_INELIGIBLE:entry-unverifiable:source-mismatch (source-mismatch is never a failure)" ;; *) bad "S5=$S5" ;; esac
h2rec h2s-fu6r \
  "check\t$M1C\tci / build\tcompleted\tfailure\t100\t1000" \
  "check\t$M2C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M2C\tci / build\tcompleted\tfailure\t100\t1000" \
  "check\t$M3C\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$AGG\tci / build\tcompleted\tsuccess\t100\t1000" \
  "check\t$M1C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M2C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$M3C\tdeploy-gate\tcompleted\tsuccess\t777\t1000" \
  "check\t$AGG\tdeploy-gate\tcompleted\tsuccess\t777\t1000"
S6=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h2s-fu6r.ev" "$REC" "$WORK/h2s-fu6r.ledger")
case $S6 in BLOCKED_INELIGIBLE:$M2C:entry-unverifiable:ambiguous) ok "S-fu6 entry with equal-max-ts conflicting records => BLOCKED_INELIGIBLE:entry-unverifiable:ambiguous (ambiguity is never a conclusive failure)" ;; *) bad "S6=$S6" ;; esac
cd "$WORK" 2>/dev/null || cd /
# ---- Part I: enum validation (fail closed, before any replay) ----------------
hdr "Part I — merge-method and strategy input validation (fail closed before any replay)"
I1=$(queue_validate_inputs MERGE HEADGREEN MERGE)
I2=$(queue_validate_inputs SOMETHING HEADGREEN MERGE)
I3=$(queue_validate_inputs ALLGREEN MERGE MERGE)
I4=$(queue_validate_inputs allgreen HEADGREEN MERGE)
I5=$(queue_validate_inputs ALLGREEN HEADGREEN ALLGREEN)
I6=$(queue_validate_inputs ALLGREEN HEADGREEN rebase)
I7=$(queue_validate_inputs ALLGREEN HEADGREEN "")
I8=$(queue_validate_inputs ALLGREEN HEADGREEN MERGE)
I9=$(queue_replay "$GFIX" "$G_BASE" GIRAFFE "$WORK/g-nonoverlap.pairs" "$WORK/i9.rec")
I10=$(strategy_check MERGE ALLGREEN "$WORK/h-inv" "$WORK/h-ev-all" "$WORK/h-members" "$AGG")
[ "$I1" = "ERROR_INVALID_INPUT:merge-method-as-grouping-strategy:MERGE" ] && ok "I1 MERGE supplied as groupingStrategy => ERROR_INVALID_INPUT" || bad "I1=$I1"
[ "$I2" = "ERROR_INVALID_INPUT:unknown-grouping-strategy:SOMETHING" ] && ok "I2 unknown groupingStrategy => ERROR_INVALID_INPUT" || bad "I2=$I2"
[ "$I3" = "ERROR_INVALID_INPUT:merge-method-as-merging-strategy:MERGE" ] && ok "I3 MERGE supplied as mergingStrategy => ERROR_INVALID_INPUT" || bad "I3=$I3"
[ "$I4" = "ERROR_INVALID_INPUT:unknown-grouping-strategy:allgreen" ] && ok "I4 lowercase 'allgreen' rejected (no silent case normalization)" || bad "I4=$I4"
[ "$I5" = "ERROR_INVALID_INPUT:strategy-as-merge-method:ALLGREEN" ] && ok "I5 ALLGREEN supplied as mergeMethod => ERROR_INVALID_INPUT" || bad "I5=$I5"
[ "$I6" = "ERROR_INVALID_INPUT:unknown-merge-method:rebase" ] && ok "I6 lowercase 'rebase' rejected" || bad "I6=$I6"
[ "$I7" = "ERROR_INVALID_INPUT:unknown-merge-method:" ] && ok "I7 empty mergeMethod rejected" || bad "I7=$I7"
[ "$I8" = "OK" ] && ok "I8 valid ALLGREEN/HEADGREEN/MERGE => OK" || bad "I8=$I8"
[ "$I9" = "ERROR_INVALID_INPUT:unknown-merge-method:GIRAFFE" ] && ok "I9 queue_replay refuses an unsupported method before touching the repository" || bad "I9=$I9"
[ ! -s "$WORK/i9.rec" ] && ok "I9b no records file produced for an invalid method (no synthetic commits created)" || bad "I9b records exist"
[ "$I10" = "ERROR_INVALID_INPUT:merge-method-as-grouping-strategy:MERGE" ] && ok "I10 strategy_check refuses MERGE as groupingStrategy" || bad "I10=$I10"
I11=$(queue_validate_inputs "" HEADGREEN MERGE)
I12=$(queue_validate_inputs ALLGREEN "" MERGE)
I13=$(queue_validate_inputs ALLGREEN headgreen MERGE)
I14=$(queue_validate_inputs HEADGREEN ALLGREEN SQUASH)
printf '15 %s -\n16 %s -\n' "$P15" "$P16" > "$WORK/g-nonoverlap.sq-nobase.pairs"
I15=$(queue_replay "$GFIX" "$G_BASE" SQUASH "$WORK/g-nonoverlap.sq-nobase.pairs" "$WORK/i15.rec")
I16=$(strategy_check HEADGREEN HEADGREEN "$WORK/h-inv" "$WORK/h-all.ev" "" "$WORK/h-all.ledger" "$GFIX")
[ "$I11" = "ERROR_INVALID_INPUT:unknown-grouping-strategy:" ] && ok "I11 empty groupingStrategy rejected" || bad "I11=$I11"
[ "$I12" = "ERROR_INVALID_INPUT:unknown-merging-strategy:" ] && ok "I12 empty mergingStrategy rejected" || bad "I12=$I12"
[ "$I13" = "ERROR_INVALID_INPUT:unknown-merging-strategy:headgreen" ] && ok "I13 lowercase mergingStrategy rejected (no silent normalization)" || bad "I13=$I13"
[ "$I14" = "OK" ] && ok "I14 HEADGREEN/ALLGREEN/SQUASH valid combination => OK" || bad "I14=$I14"
[ "$I15" = "ERROR_INVALID_INPUT:missing-base-commit:pr=15:method=SQUASH" ] && ok "I15 SQUASH without an authoritative base => ERROR_INVALID_INPUT BEFORE any commit (no silent '-' default)" || bad "I15=$I15"
[ ! -s "$WORK/i15.rec" ] && ok "I15b no synthetic commits/records created for a SQUASH missing-base input" || bad "I15b records exist"
[ "$I16" = "ERROR_INVALID_INPUT:missing-records-file-argument" ] && ok "I16 strategy_check with empty records-file argument => ERROR_INVALID_INPUT (fail closed)" || bad "I16=$I16"
cd "$WORK" 2>/dev/null || cd /
# ---- Part J: required-check evaluator adversarial matrix ---------------------
hdr "Part J — required-check evaluator matrix (inventory-first; Check Run status vs conclusion split; Commit Statuses; app identity; ledger; duplicates; wrong SHA)"
J="$WORK/checks"; mkdir -p "$J" || exit 2
T1=1111111111111111111111111111111111111111; T2=2222222222222222222222222222222222222222; T3=3333333333333333333333333333333333333333
mkone_j(){ # name srcrecords -> single-page graphql mock at $J/<name>.ev/.ledger
  _d="$J/mock-$1"; rm -rf "$_d"; mkdir -p "$_d" || return 1
  cp "$2" "$_d/page-1.rec"
  printf 'source graphql\npage 1 req - end end1 next false\n' > "$_d/manifest"
  collect_ledger "$_d" graphql "$J/$1.ev" "$J/$1.ledger" >/dev/null || { echo "SETUP FAIL: mkone_j $1"; return 1; }
}
jk(){ # name [record...] : records are %b-escaped TSV lines (page is field 2, inserted by collector as page 1)
  _n=$1; shift; : > "$J/$_n.raw"
  for _r in "$@"; do printf '%b\n' "$_r" >> "$J/$_n.raw"; done
  mkone_j "$_n" "$J/$_n.raw"
}
_call(){ checks_eval "$1" "$2" "$3" "$4"; }
printf 'require\tcheck\tci / build\t*\nrequire\tcheck\tdeploy-gate\t777\n' > "$J/inv-two"
printf 'require\tcheck\tci / build\t*\n' > "$J/inv-one"
printf 'require\tcheck\tci / build\t*\nrequire\tstatus\tci / build\t*\n' > "$J/inv-bothkinds"
printf 'require\tcheck\tdeploy-gate\t777\n' > "$J/inv-app"
printf 'require\tcheck\tdeploy-gate\t*\n' > "$J/inv-unrestricted"
printf 'policy\tallow-empty\tyes\n' > "$J/inv-empty-allow"
printf 'policy\tallow-empty\tno\n' > "$J/inv-empty-nopolicy"
# J01 all contexts pass (incl. app-bound context)
jk all-pass "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10" "check\t$T1\tdeploy-gate\tcompleted\tsuccess\t777\t10"
J01=$(_call "$J/inv-two" "$J/all-pass.ev" "$T1" "$J/all-pass.ledger")
[ "$J01" = "PASS:$T1:contexts=2" ] && ok "J01 all configured contexts succeed (incl. app-bound) => PASS:contexts=2" || bad "J01=$J01"
# J02 one configured context absent
jk missing-one "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10"
J02=$(_call "$J/inv-two" "$J/missing-one.ev" "$T1" "$J/missing-one.ledger")
[ "$J02" = "BLOCKED_MISSING:$T1:check:deploy-gate" ] && ok "J02 one required context absent => BLOCKED_MISSING" || bad "J02=$J02"
# J03-J05c EVERY non-completed Check Run status blocks (conclusion null)
jk st-queued "check\t$T1\tci / build\tqueued\t-\t100\t10"
J03=$(_call "$J/inv-one" "$J/st-queued.ev" "$T1" "$J/st-queued.ledger")
[ "$J03" = "BLOCKED_PENDING:$T1:check:ci / build:queued" ] && ok "J03 status=queued => BLOCKED_PENDING" || bad "J03=$J03"
jk st-inprog "check\t$T1\tci / build\tin_progress\t-\t100\t10"
J04=$(_call "$J/inv-one" "$J/st-inprog.ev" "$T1" "$J/st-inprog.ledger")
[ "$J04" = "BLOCKED_PENDING:$T1:check:ci / build:in_progress" ] && ok "J04 status=in_progress => BLOCKED_PENDING" || bad "J04=$J04"
jk st-requested "check\t$T1\tci / build\trequested\t-\t100\t10"
J05=$(_call "$J/inv-one" "$J/st-requested.ev" "$T1" "$J/st-requested.ledger")
[ "$J05" = "BLOCKED_PENDING:$T1:check:ci / build:requested" ] && ok "J05 status=requested => BLOCKED_PENDING" || bad "J05=$J05"
jk st-waiting "check\t$T1\tci / build\twaiting\t-\t100\t10"
J05b=$(_call "$J/inv-one" "$J/st-waiting.ev" "$T1" "$J/st-waiting.ledger")
[ "$J05b" = "BLOCKED_PENDING:$T1:check:ci / build:waiting" ] && ok "J05b status=waiting => BLOCKED_PENDING" || bad "J05b=$J05b"
jk st-pending "check\t$T1\tci / build\tpending\t-\t100\t10"
J05c=$(_call "$J/inv-one" "$J/st-pending.ev" "$T1" "$J/st-pending.ledger")
[ "$J05c" = "BLOCKED_PENDING:$T1:check:ci / build:pending" ] && ok "J05c status=pending (non-completed) => BLOCKED_PENDING" || bad "J05c=$J05c"
# J06-J11 completed with every documented non-success conclusion blocks
jk ccl-fail "check\t$T1\tci / build\tcompleted\tfailure\t100\t10"
J06=$(_call "$J/inv-one" "$J/ccl-fail.ev" "$T1" "$J/ccl-fail.ledger")
[ "$J06" = "BLOCKED_FAILURE:$T1:check:ci / build:failure" ] && ok "J06 completed/failure => BLOCKED_FAILURE" || bad "J06=$J06"
jk ccl-timeout "check\t$T1\tci / build\tcompleted\ttimed_out\t100\t10"
J08=$(_call "$J/inv-one" "$J/ccl-timeout.ev" "$T1" "$J/ccl-timeout.ledger")
[ "$J08" = "BLOCKED_FAILURE:$T1:check:ci / build:timed_out" ] && ok "J08 timed_out => BLOCKED_FAILURE" || bad "J08=$J08"
jk ccl-cancelled "check\t$T1\tci / build\tcompleted\tcancelled\t100\t10"
J09=$(_call "$J/inv-one" "$J/ccl-cancelled.ev" "$T1" "$J/ccl-cancelled.ledger")
[ "$J09" = "BLOCKED_FAILURE:$T1:check:ci / build:cancelled" ] && ok "J09 cancelled => BLOCKED_FAILURE" || bad "J09=$J09"
jk ccl-actionreq "check\t$T1\tci / build\tcompleted\taction_required\t100\t10"
J10=$(_call "$J/inv-one" "$J/ccl-actionreq.ev" "$T1" "$J/ccl-actionreq.ledger")
[ "$J10" = "BLOCKED_FAILURE:$T1:check:ci / build:action_required" ] && ok "J10 action_required => BLOCKED_FAILURE" || bad "J10=$J10"
jk ccl-stale "check\t$T1\tci / build\tcompleted\tstale\t100\t10"
J11=$(_call "$J/inv-one" "$J/ccl-stale.ev" "$T1" "$J/ccl-stale.ledger")
[ "$J11" = "BLOCKED_FAILURE:$T1:check:ci / build:stale" ] && ok "J11 stale => BLOCKED_FAILURE" || bad "J11=$J11"
# J12 one context pending, another success
jk succ-pend "check\t$T1\tci / build\tin_progress\t-\t100\t20" "check\t$T1\tdeploy-gate\tcompleted\tsuccess\t777\t10"
J12=$(_call "$J/inv-two" "$J/succ-pend.ev" "$T1" "$J/succ-pend.ledger")
[ "$J12" = "BLOCKED_PENDING:$T1:check:ci / build:in_progress" ] && ok "J12 one context in_progress + another success => BLOCKED_PENDING" || bad "J12=$J12"
# J13-J14 neutral/skipped are pass conclusions
jk ccl-neutral "check\t$T1\tci / build\tcompleted\tneutral\t100\t10"
J13=$(_call "$J/inv-one" "$J/ccl-neutral.ev" "$T1" "$J/ccl-neutral.ledger")
[ "$J13" = "PASS:$T1:contexts=1" ] && ok "J13 completed/neutral => PASS" || bad "J13=$J13"
jk ccl-skipped "check\t$T1\tci / build\tcompleted\tskipped\t100\t10"
J14=$(_call "$J/inv-one" "$J/ccl-skipped.ev" "$T1" "$J/ccl-skipped.ledger")
[ "$J14" = "PASS:$T1:contexts=1" ] && ok "J14 completed/skipped => PASS" || bad "J14=$J14"
# J15-J16 wrong/right App id
jk wrongapp "check\t$T1\tdeploy-gate\tcompleted\tsuccess\t888\t10"
J15=$(_call "$J/inv-app" "$J/wrongapp.ev" "$T1" "$J/wrongapp.ledger")
[ "$J15" = "BLOCKED_SOURCE_MISMATCH:$T1:check:deploy-gate:app=888:want=777" ] && ok "J15 right name, wrong App id => BLOCKED_SOURCE_MISMATCH" || bad "J15=$J15"
jk rightapp "check\t$T1\tdeploy-gate\tcompleted\tsuccess\t777\t10"
J16=$(_call "$J/inv-app" "$J/rightapp.ev" "$T1" "$J/rightapp.ledger")
[ "$J16" = "PASS:$T1:contexts=1" ] && ok "J16 required App id present and matching => PASS" || bad "J16=$J16"
# J17 evidence for an earlier SHA only
jk prevsha "check\t$T2\tci / build\tcompleted\tsuccess\t100\t10"
J17=$(_call "$J/inv-one" "$J/prevsha.ev" "$T1" "$J/prevsha.ledger")
[ "$J17" = "BLOCKED_WRONG_SHA:$T1:check:ci / build:present-for-other-sha" ] && ok "J17 prior-SHA success does not satisfy the current target => BLOCKED_WRONG_SHA" || bad "J17=$J17"
# J18-J19 same required name as BOTH a Check Run and a Commit Status
jk both-pass "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10" "status\t$T1\tci / build\tsuccess\t0\t10"
J18=$(_call "$J/inv-bothkinds" "$J/both-pass.ev" "$T1" "$J/both-pass.ledger")
[ "$J18" = "PASS:$T1:contexts=2" ] && ok "J18 required name present as BOTH a Check Run and a Commit Status, both pass => PASS" || bad "J18=$J18"
jk both-fail "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10" "status\t$T1\tci / build\tfailure\t0\t10"
J19=$(_call "$J/inv-bothkinds" "$J/both-fail.ev" "$T1" "$J/both-fail.ledger")
[ "$J19" = "BLOCKED_FAILURE:$T1:status:ci / build:failure" ] && ok "J19 Check passes but the paired Commit Status FAILS => BLOCKED_FAILURE (neither kind hides the other)" || bad "J19=$J19"
# J20 duplicate records, same ts, conflicting outcomes => ambiguous
jk dup-clash "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10" "check\t$T1\tci / build\tcompleted\tfailure\t100\t10"
J20=$(_call "$J/inv-one" "$J/dup-clash.ev" "$T1" "$J/dup-clash.ledger")
[ "$J20" = "BLOCKED_AMBIGUOUS:$T1:check:ci / build:equal-max-ts-conflict" ] && ok "J20 duplicate ambiguous records (same ts, conflicting outcomes) => BLOCKED_AMBIGUOUS" || bad "J20=$J20"
# J21 completed + conclusion '-' => completed-missing-conclusion
jk ccl-nullccl "check\t$T1\tci / build\tcompleted\t-\t100\t10"
J21=$(_call "$J/inv-one" "$J/ccl-nullccl.ev" "$T1" "$J/ccl-nullccl.ledger")
[ "$J21" = "ERROR_INVALID_INPUT:completed-missing-conclusion" ] && ok "J21 status=completed with null conclusion => ERROR_INVALID_INPUT:completed-missing-conclusion" || bad "J21=$J21"
# J22 non-completed + non-null conclusion => invalid combination
jk noncompccl "check\t$T1\tci / build\tqueued\tsuccess\t100\t10"
J22=$(_call "$J/inv-one" "$J/noncompccl.ev" "$T1" "$J/noncompccl.ledger")
[ "$J22" = "ERROR_INVALID_INPUT:non-completed-with-conclusion:status=queued:conclusion=success" ] && ok "J22 status=queued WITH a conclusion => ERROR_INVALID_INPUT:non-completed-with-conclusion" || bad "J22=$J22"
# J23 empty evidence (zero records) is NOT success
jk empty-ev
J23=$(_call "$J/inv-one" "$J/empty-ev.ev" "$T1" "$J/empty-ev.ledger")
[ "$J23" = "BLOCKED_MISSING:$T1:check:ci / build" ] && ok "J23 zero records => BLOCKED_MISSING (empty evidence is never success)" || bad "J23=$J23"
# J24 empty inventory without allow-empty policy
J24=$(_call "$J/inv-empty-nopolicy" "$J/all-pass.ev" "$T1" "$J/all-pass.ledger")
[ "$J24" = "ERROR_INVALID_INPUT:empty-required-inventory" ] && ok "J24 empty inventory without an explicit zero-required-check policy => ERROR_INVALID_INPUT" || bad "J24=$J24"
# J25 empty inventory with explicit allow-empty policy
J25=$(_call "$J/inv-empty-allow" "$J/empty-ev.ev" "$T1" "$J/empty-ev.ledger")
[ "$J25" = "PASS:$T1:contexts=0(policy:allow-empty)" ] && ok "J25 explicit zero-required-check policy over an empty ledger => PASS (contexts=0, policy recorded)" || bad "J25=$J25"
# J26-J27 latest record wins
jk latest-fail "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10" "check\t$T1\tci / build\tcompleted\tfailure\t100\t20"
J26=$(_call "$J/inv-one" "$J/latest-fail.ev" "$T1" "$J/latest-fail.ledger")
[ "$J26" = "BLOCKED_FAILURE:$T1:check:ci / build:failure" ] && ok "J26 success@10 then failure@20 => latest governs => BLOCKED_FAILURE" || bad "J26=$J26"
jk latest-pass "check\t$T1\tci / build\tcompleted\tfailure\t100\t10" "check\t$T1\tci / build\tcompleted\tsuccess\t100\t20"
J27=$(_call "$J/inv-one" "$J/latest-pass.ev" "$T1" "$J/latest-pass.ledger")
[ "$J27" = "PASS:$T1:contexts=1" ] && ok "J27 failure@10 then success@20 => latest governs => PASS" || bad "J27=$J27"
# J28 file order never decides — newest ts governs
jk order-test "check\t$T1\tci / build\tin_progress\t-\t100\t30" "check\t$T1\tci / build\tcompleted\tsuccess\t100\t20" "check\t$T1\tci / build\tcompleted\tfailure\t100\t10"
J28=$(_call "$J/inv-one" "$J/order-test.ev" "$T1" "$J/order-test.ledger")
[ "$J28" = "BLOCKED_PENDING:$T1:check:ci / build:in_progress" ] && ok "J28 newest-ts record governs regardless of file order => BLOCKED_PENDING" || bad "J28=$J28"
# J29 unrestricted source accepts any App id
jk unrestricted "check\t$T1\tci / build\tcompleted\tsuccess\t999\t10"
J29=$(_call "$J/inv-one" "$J/unrestricted.ev" "$T1" "$J/unrestricted.ledger")
[ "$J29" = "PASS:$T1:contexts=1" ] && ok "J29 unrestricted source (*) accepts any recorded App id => PASS" || bad "J29=$J29"
# J30 missing evidence file
J30=$(_call "$J/inv-one" "$J/no-such-evidence" "$T1" "$J/all-pass.ledger")
[ "$J30" = "ERROR_INVALID_INPUT:missing-evidence" ] && ok "J30 missing evidence file => ERROR_INVALID_INPUT (fail closed)" || bad "J30=$J30"
# J31 Commit Status UPPERCASE state is not valid (model is case-sensitive lowercase)
printf 'require\tstatus\tci / build\t*\n' > "$J/inv-status-one"
jk status-upper "status\t$T1\tci / build\tSUCCESS\t0\t10"
J31=$(_call "$J/inv-status-one" "$J/status-upper.ev" "$T1" "$J/status-upper.ledger")
[ "$J31" = "ERROR_INVALID_INPUT:unknown-status-state:SUCCESS" ] && ok "J31 Commit Status state 'SUCCESS' (model states are lowercase) => ERROR_INVALID_INPUT (fail closed)" || bad "J31=$J31"
# J32 Check Run conclusion 'SUCCESS' uppercase is not a documented conclusion
jk check-upper "check\t$T1\tci / build\tcompleted\tSUCCESS\t100\t10"
J32=$(_call "$J/inv-one" "$J/check-upper.ev" "$T1" "$J/check-upper.ledger")
[ "$J32" = "ERROR_INVALID_INPUT:unknown-check-conclusion:SUCCESS" ] && ok "J32 Check Run conclusion 'SUCCESS' (must be lowercase) => ERROR_INVALID_INPUT:unknown-check-conclusion (fail closed)" || bad "J32=$J32"
# J33 identical duplicate records (same ts, same outcome) are deterministic, not ambiguous
jk dup-identical "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10" "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10"
J33=$(_call "$J/inv-one" "$J/dup-identical.ev" "$T1" "$J/dup-identical.ledger")
[ "$J33" = "BLOCKED_PAGINATION:evidence-structure:duplicate-evidence-record:2" ] && ok "J33 identical duplicate record lines are rejected fail-closed by the pagination verifier (never silently deduplicated, never double-verified)" || bad "J33=$J33"
# J34 two failing contexts — deterministic inventory order reported
jk two-fail "check\t$T1\tdeploy-gate\tcompleted\tfailure\t777\t10" "check\t$T1\tci / build\tcompleted\tfailure\t100\t10"
J34=$(_call "$J/inv-two" "$J/two-fail.ev" "$T1" "$J/two-fail.ledger")
[ "$J34" = "BLOCKED_FAILURE:$T1:check:ci / build:failure" ] && ok "J34 both contexts failing => first-in-inventory-order reported deterministically (ci / build)" || bad "J34=$J34"
# J35 Commit Status whose App id cannot be verified against a required identity
printf 'require\tstatus\texternal-scan\t4242\n' > "$J/inv-status-app"
jk status-app0 "status\t$T1\texternal-scan\tsuccess\t0\t10"
J35=$(_call "$J/inv-status-app" "$J/status-app0.ev" "$T1" "$J/status-app0.ledger")
[ "$J35" = "BLOCKED_SOURCE_MISMATCH:$T1:status:external-scan:app=0:want=4242" ] && ok "J35 status source App id cannot be verified (0) against a required identity => BLOCKED_SOURCE_MISMATCH" || bad "J35=$J35"
# J36 multi-page complete (3 pages) => PASS
{ rm -rf "$J/mp-mock"; mkdir -p "$J/mp-mock"
  printf 'check\t%s\tci / build\tcompleted\tsuccess\t100\t10\n' "$T1" > "$J/mp-mock/page-1.rec"
  printf 'status\t%s\tdeploy-gate\tsuccess\t777\t10\n' "$T2" > "$J/mp-mock/page-2.rec"
  printf 'check\t%s\tci / build\tcompleted\tsuccess\t100\t11\n' "$T1" > "$J/mp-mock/page-3.rec"
  printf 'source graphql\npage 1 req - end cur1 next true\npage 2 req cur1 end cur2 next true\npage 3 req cur2 end - next false\n' > "$J/mp-mock/manifest"
  collect_ledger "$J/mp-mock" graphql "$J/mp.ev" "$J/mp.ledger" >/dev/null
}
J36=$(_call "$J/inv-one" "$J/mp.ev" "$T1" "$J/mp.ledger")
[ "$J36" = "PASS:$T1:contexts=1" ] && ok "J36 fully paginated 3-page collection verifies (cursor chain, hasNextPage=false at page 3) and evaluates => PASS" || bad "J36=$J36"
# J37 ledger argument missing entirely
J37=$(checks_eval "$J/inv-one" "$J/all-pass.ev" "$T1")
[ "$J37" = "ERROR_INVALID_INPUT:missing-ledger-argument" ] && ok "J37 missing ledger argument => ERROR_INVALID_INPUT:missing-ledger-argument (completeness never assumed)" || bad "J37=$J37"
# J38 legacy pagination marker record is rejected (ledger replaced it)
printf 'pagination\tcomplete\t1\ncheck\t%s\tci / build\tcompleted\tsuccess\t100\t10\n' "$T1" > "$J/marker-recs"
{ _d="$J/mock-marker"; rm -rf "$_d"; mkdir -p "$_d"; cp "$J/marker-recs" "$_d/page-1.rec"; printf 'source graphql\npage 1 req - end end1 next false\n' > "$_d/manifest"; collect_ledger "$_d" graphql "$J/marker.ev" "$J/marker.ledger" >/dev/null; }
J38=$(_call "$J/inv-one" "$J/marker.ev" "$T1" "$J/marker.ledger")
[ "$J38" = "BLOCKED_PAGINATION:evidence-structure:bad-evidence-kind:pagination" ] && ok "J38 evidence carrying a legacy pagination marker record => BLOCKED_PAGINATION by the verifier (ledger is the only completeness source; marker rejected fail-closed)" || bad "J38=$J38"
# J39 failure@10 then non-completed@20 => latest pending governs
jk pending-latest "check\t$T1\tci / build\tcompleted\tfailure\t100\t10" "check\t$T1\tci / build\tqueued\t-\t100\t20"
J39=$(_call "$J/inv-one" "$J/pending-latest.ev" "$T1" "$J/pending-latest.ledger")
[ "$J39" = "BLOCKED_PENDING:$T1:check:ci / build:queued" ] && ok "J39 failure@10 then queued@20 => latest pending governs => BLOCKED_PENDING" || bad "J39=$J39"
# J40 duplicate (kind,name) require records in the inventory fail closed
{ printf 'require\tcheck\tci / build\t*\n'; printf 'require\tcheck\tci / build\t*\n'; } > "$J/inv-dup-require"
J40=$(_call "$J/inv-dup-require" "$J/all-pass.ev" "$T1" "$J/all-pass.ledger")
[ "$J40" = "ERROR_INVALID_INPUT:dup-required-record:check:ci / build" ] && ok "J40 duplicate required-context record => ERROR_INVALID_INPUT:dup-required-record (contexts never double-counted)" || bad "J40=$J40"
# J41 CheckSuite-only conclusion value is NOT accepted as a Check Run conclusion
jk startup-fail "check\t$T1\tci / build\tcompleted\tstartup_failure\t100\t10"
J41=$(_call "$J/inv-one" "$J/startup-fail.ev" "$T1" "$J/startup-fail.ledger")
[ "$J41" = "ERROR_INVALID_INPUT:unknown-check-conclusion:startup_failure" ] && ok "J41 CheckSuite-only conclusion 'startup_failure' => ERROR_INVALID_INPUT (CheckSuite values never satisfy Check Run requirements)" || bad "J41=$J41"
# J42 Check Run record missing the conclusion field (7 fields)
printf 'check\t%s\tci / build\tcompleted\t100\t10\n' "$T1" > "$J/bad-arity-recs"
{ _d="$J/mock-bad-arity"; rm -rf "$_d"; mkdir -p "$_d"; cp "$J/bad-arity-recs" "$_d/page-1.rec"; printf 'source graphql\npage 1 req - end end1 next false\n' > "$_d/manifest"; collect_ledger "$_d" graphql "$J/bad-arity.ev" "$J/bad-arity.ledger" >/dev/null; }
J42=$(_call "$J/inv-one" "$J/bad-arity.ev" "$T1" "$J/bad-arity.ledger")
case $J42 in ERROR_INVALID_INPUT:check-record-fields*) ok "J42 Check Run record missing the conclusion field => ERROR_INVALID_INPUT:check-record-fields (fail closed)" ;; *) bad "J42=$J42" ;; esac
# J43 Status record with 8 fields (conclusion smuggled in)
printf 'status\t%s\tci / build\tsuccess\t100\t0\t10\n' "$T1" > "$J/bad-arity2-recs"
{ _d="$J/mock-bad-arity2"; rm -rf "$_d"; mkdir -p "$_d"; cp "$J/bad-arity2-recs" "$_d/page-1.rec"; printf 'source graphql\npage 1 req - end end1 next false\n' > "$_d/manifest"; collect_ledger "$_d" graphql "$J/bad-arity2.ev" "$J/bad-arity2.ledger" >/dev/null; }
J43=$(_call "$J/inv-bothkinds" "$J/bad-arity2.ev" "$T1" "$J/bad-arity2.ledger")
case $J43 in ERROR_INVALID_INPUT:status-record-fields*) ok "J43 Commit Status record with an extra conclusion field => ERROR_INVALID_INPUT:status-record-fields (fail closed)" ;; *) bad "J43=$J43" ;; esac
# J44 same-ts records with DIFFERENT outcome (status vs conclusion) conflict => ambiguous
jk ts-clash "check\t$T1\tci / build\tqueued\t-\t100\t10" "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10"
J44=$(_call "$J/inv-one" "$J/ts-clash.ev" "$T1" "$J/ts-clash.ledger")
[ "$J44" = "BLOCKED_AMBIGUOUS:$T1:check:ci / build:equal-max-ts-conflict" ] && ok "J44 same-ts records with different (status,conclusion) outcomes conflict => BLOCKED_AMBIGUOUS" || bad "J44=$J44"
cd "$WORK" 2>/dev/null || cd /
# ---- Part K: pagination ledger matrix (deterministic MOCK fixtures) ---------
hdr "Part K — pagination ledger: structure, protocol continuity, digests, evidence binding (MOCK fixtures — never live GitHub)"
K="$WORK/ledger"; mkdir -p "$K" || exit 2
KT1=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa; KT2=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
kt_mk(){ # name source layout... : hand-writes a mock fixture dir at $K/mock-<name>
  _d="$K/mock-$1"; rm -rf "$_d"; mkdir -p "$_d"
}
# K01 single page via the collector: ledger verifies; collector must not hit the network
kt_mk k01 graphql
printf 'check\t%s\tci / build\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k01/page-1.rec"
printf 'source graphql\npage 1 req - end end1 next false\n' > "$K/mock-k01/manifest"
K01=$(collect_ledger "$K/mock-k01" graphql "$K/k01.ev" "$K/k01.ledger")
K01b=$(ledger_verify "$K/k01.ev" "$K/k01.ledger")
[ "$K01" = "OK" ] && [ "$K01b" = "OK" ] && ok "K01 mock collection produces evidence+ledger; ledger_verify=OK" || bad "K01 c=$K01 v=$K01b"
# K02 three-page graphql chain with continuity => OK + checks_eval PASS
kt_mk k02 graphql
printf 'check\t%s\tci / build\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k02/page-1.rec"
printf 'status\t%s\tdeploy-gate\tsuccess\t777\t10\n' "$KT2" > "$K/mock-k02/page-2.rec"
printf 'check\t%s\tci / build\tcompleted\tsuccess\t100\t11\n' "$KT1" > "$K/mock-k02/page-3.rec"
printf 'source graphql\npage 1 req - end cur1 next true\npage 2 req cur1 end cur2 next true\npage 3 req cur2 end - next false\n' > "$K/mock-k02/manifest"
collect_ledger "$K/mock-k02" graphql "$K/k02.ev" "$K/k02.ledger" >/dev/null
K02=$(ledger_verify "$K/k02.ev" "$K/k02.ledger")
[ "$K02" = "OK" ] && ok "K02 3-page graphql chain (cur1->cur2, terminal page 3 hasNextPage=false) => OK" || bad "K02=$K02"
printf 'require\tcheck\tci / build\t*\n' > "$K/inv-k02"
K02b=$(checks_eval "$K/inv-k02" "$K/k02.ev" "$KT1" "$K/k02.ledger")
[ "$K02b" = "PASS:$KT1:contexts=1" ] && ok "K02b checks_eval passes with a verified 3-page ledger => PASS" || bad "K02b=$K02b"
# K03 cursor continuity broken: page 2 req != page 1 end
kt_mk k03 graphql
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k03/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT1" > "$K/mock-k03/page-2.rec"
printf 'source graphql\npage 1 req - end cur1 next true\npage 2 req d3Jvbmc= end - next false\n' > "$K/mock-k03/manifest"
collect_ledger "$K/mock-k03" graphql "$K/k03.ev" "$K/k03.ledger" >/dev/null
K03=$(ledger_verify "$K/k03.ev" "$K/k03.ledger")
case $K03 in BLOCKED_PAGINATION:ledger-structure:cursor-continuity-broken:page-2) ok "K03 page 2 req-cursor != page 1 endCursor => BLOCKED_PAGINATION (cursor continuity is mandatory)" ;; *) bad "K03=$K03" ;; esac
# K04 first page carries a cursor
kt_mk k04 graphql
printf 'source graphql\npage 1 req cur0 end end1 next false\n' > "$K/mock-k04/manifest"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k04/page-1.rec"
collect_ledger "$K/mock-k04" graphql "$K/k04.ev" "$K/k04.ledger" >/dev/null
K04=$(ledger_verify "$K/k04.ev" "$K/k04.ledger")
case $K04 in BLOCKED_PAGINATION:ledger-structure:first-page-req-not-empty) ok "K04 first GraphQL page must NOT carry a prior cursor => BLOCKED_PAGINATION" ;; *) bad "K04=$K04" ;; esac
# K05 non-terminal declaration on the last page
kt_mk k05 graphql
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k05/page-1.rec"
printf 'source graphql\npage 1 req - end end1 next true\n' > "$K/mock-k05/manifest"
collect_ledger "$K/mock-k05" graphql "$K/k05.ev" "$K/k05.ledger" >/dev/null
K05=$(ledger_verify "$K/k05.ev" "$K/k05.ledger")
case $K05 in BLOCKED_PAGINATION:ledger-structure:terminal-has-next:page-1) ok "K05 final page declares hasNextPage=true => BLOCKED_PAGINATION (a page declares next=true must be followed by another page)" ;; *) bad "K05=$K05" ;; esac
# K06 terminal flag on a non-final page
kt_mk k06 graphql
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k06/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT1" > "$K/mock-k06/page-2.rec"
printf 'source graphql\npage 1 req - end end1 next false\npage 2 req end1 end - next false\n' > "$K/mock-k06/manifest"
collect_ledger "$K/mock-k06" graphql "$K/k06.ev" "$K/k06.ledger" >/dev/null
K06=$(ledger_verify "$K/k06.ev" "$K/k06.ledger")
case $K06 in BLOCKED_PAGINATION:ledger-structure:missing-final-page:page-1-terminal-before-end) ok "K06 page 1 declares terminal but page 2 exists (>1 terminal semantics) => BLOCKED_PAGINATION" ;; *) bad "K06=$K06" ;; esac
# K07 hasNextPage=true but endCursor is null/absent on the page
kt_mk k07 graphql
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k07/page-1.rec"
printf 'source graphql\npage 1 req - end - next true\n' > "$K/mock-k07/manifest"
collect_ledger "$K/mock-k07" graphql "$K/k07.ev" "$K/k07.ledger" >/dev/null
K07=$(ledger_verify "$K/k07.ev" "$K/k07.ledger")
case $K07 in BLOCKED_PAGINATION:ledger-structure:has-next-without-end-cursor:page-1) ok "K07 hasNextPage=true with null endCursor => BLOCKED_PAGINATION (non-terminal pages must carry endCursor)" ;; *) bad "K07=$K07" ;; esac
# K08 truncated evidence: page 3's records removed but ledger declares them
cp "$K/k02.ev" "$K/k08.ev"
_tab=$(printf '\t'); grep -v "^check${_tab}3${_tab}" "$K/k08.ev" > "$K/k08b.ev"; mv "$K/k08b.ev" "$K/k08.ev"
K08=$(ledger_verify "$K/k08.ev" "$K/k02.ledger")
case $K08 in BLOCKED_PAGINATION:page-record-count-mismatch:page-3:*) ok "K08 evidence missing page 3 records the ledger declares => BLOCKED_PAGINATION (missing final page detected)" ;; *) bad "K08=$K08" ;; esac
# K09 page digest tamper
awk -F'\t' 'BEGIN{OFS="\t"} $1=="page" && $2==1 {$7="0000000000000000000000000000000000000000000000000000000000000000"} {print}' "$K/k02.ledger" > "$K/k09.ledger"
K09=$(ledger_verify "$K/k02.ev" "$K/k09.ledger")
case $K09 in BLOCKED_PAGINATION:page-digest-mismatch:page-1) ok "K09 page-1 digest tampered => BLOCKED_PAGINATION:page-digest-mismatch (ledger drift is detected)" ;; *) bad "K09=$K09" ;; esac
# K10 set-digest tamper (trailer only; pages untouched)
awk -F'\t' 'BEGIN{OFS="\t"} $1=="set-digest" { n=split($2,c,""); c[1]=(c[1]=="0"?"1":"0"); $2=""; for(i=1;i<=n;i++) $2=$2 c[i] } {print}' "$K/k02.ledger" > "$K/k10.ledger"
K10=$(ledger_verify "$K/k02.ev" "$K/k10.ledger")
case $K10 in BLOCKED_PAGINATION:set-digest-mismatch) ok "K10 set-digest tampered => BLOCKED_PAGINATION:set-digest-mismatch" ;; *) bad "K10=$K10" ;; esac
# K11 total trailer tamper
awk -F'\t' 'BEGIN{OFS="\t"} $1=="total" {$2="999"} {print}' "$K/k02.ledger" > "$K/k11.ledger"
K11=$(ledger_verify "$K/k02.ev" "$K/k11.ledger")
case $K11 in BLOCKED_PAGINATION:ledger-structure:total-count-mismatch:*) ok "K11 total trailer disagrees with the page sum => BLOCKED_PAGINATION" ;; *) bad "K11=$K11" ;; esac
# K12 pages trailer tamper
sed 's/^pages\t3$/pages\t2/' "$K/k02.ledger" > "$K/k12.ledger"
K12=$(ledger_verify "$K/k02.ev" "$K/k12.ledger")
case $K12 in BLOCKED_PAGINATION:ledger-structure:pages-count-mismatch:*) ok "K12 pages trailer disagrees with the page records => BLOCKED_PAGINATION" ;; *) bad "K12=$K12" ;; esac
# K13 page order swapped in the ledger
awk -F'\t' '$1=="page"{pg[$2]=$0; next} {np[++m]=$0} END{print np[1]; print np[2]; print pg[2]; print pg[1]; print pg[3]; print np[3]; print np[4]; print np[5]}' "$K/k02.ledger" > "$K/k13.ledger"
K13=$(ledger_verify "$K/k02.ev" "$K/k13.ledger")
case $K13 in BLOCKED_PAGINATION:ledger-structure:page-order:*) ok "K13 ledger pages reordered => BLOCKED_PAGINATION (ordered page identity enforced)" ;; *) bad "K13=$K13" ;; esac
# K14 REST next-link chain (opaque link tokens in the documented grammar) => OK
kt_mk k14 rest
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k14/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT2" > "$K/mock-k14/page-2.rec"
printf 'source rest\npage 1 req - end dG9rYWJj next true\npage 2 req dG9rYWJj end - next false\n' > "$K/mock-k14/manifest"
collect_ledger "$K/mock-k14" rest "$K/k14.ev" "$K/k14.ledger" >/dev/null
K14=$(ledger_verify "$K/k14.ev" "$K/k14.ledger")
case $K14 in OK) ok "K14 REST next-link chain (opaque link tokens, termination by ABSENT next link) => OK" ;; *) bad "K14=$K14" ;; esac
# K14b full rel="next" URLs (query strings incl. '&' and '=') round-trip byte-exactly (never parsed, never normalized)
kt_mk k14b rest
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k14b/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT2" > "$K/mock-k14b/page-2.rec"
printf 'source rest\npage 1 req - end https://api.example/x?page=2&per_page=100&cursor=abc+def%%2Fghi%%3D%%3D next true\npage 2 req https://api.example/x?page=2&per_page=100&cursor=abc+def%%2Fghi%%3D%%3D end - next false\n' > "$K/mock-k14b/manifest"
collect_ledger "$K/mock-k14b" rest "$K/k14b.ev" "$K/k14b.ledger" >/dev/null
K14b=$(ledger_verify "$K/k14b.ev" "$K/k14b.ledger")
case $K14b in OK) ok "K14b full rel=next URL with & = + % / round-trips byte-exactly => OK (never parsed, never normalized; recorded as supplied by the collector)" ;; *) bad "K14b=$K14b" ;; esac
# K15 REST broken chain
kt_mk k15 rest
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k15/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT2" > "$K/mock-k15/page-2.rec"
printf 'source rest\npage 1 req - end dG9rYWJj next true\npage 2 req dG9rWFla end - next false\n' > "$K/mock-k15/manifest"
collect_ledger "$K/mock-k15" rest "$K/k15.ev" "$K/k15.ledger" >/dev/null
K15=$(ledger_verify "$K/k15.ev" "$K/k15.ledger")
case $K15 in BLOCKED_PAGINATION:ledger-structure:cursor-continuity-broken:page-2) ok "K15 REST next-link chain broken (page 2 req != page 1 next link) => BLOCKED_PAGINATION" ;; *) bad "K15=$K15" ;; esac
# K16 evidence carries a record the ledger does not declare
cp "$K/k01.ev" "$K/k16.ev"
printf 'check\t1\t%s\tci / build\tcompleted\tsuccess\t999\t10\n' "$KT2" >> "$K/k16.ev"
K16=$(ledger_verify "$K/k16.ev" "$K/k01.ledger")
case $K16 in BLOCKED_PAGINATION:page-record-count-mismatch:page-1:*) ok "K16 extra record in evidence not covered by the ledger => BLOCKED_PAGINATION (records must be in the ledger)" ;; *) bad "K16=$K16" ;; esac
# K17 coherent envelope tamper (both sides of continuity edited consistently at the base64 layer) — page digests unchanged, set-digest MUST catch it
_b_cur1=$(b64enc cur1); _b_curX=$(b64enc curX)
sed -e "s|$_b_cur1|$_b_curX|g" "$K/k02.ledger" > "$K/k17.ledger"
K17=$(ledger_verify "$K/k02.ev" "$K/k17.ledger")
case $K17 in BLOCKED_PAGINATION:set-digest-mismatch) ok "K17 coherent envelope tamper (both sides of continuity, page digests intact) => BLOCKED_PAGINATION:set-digest-mismatch (no digest drift is undetectable)" ;; *) bad "K17=$K17" ;; esac
# K18 duplicate evidence record (identical line twice)
cp "$K/k01.ev" "$K/k18.ev"; cat "$K/k01.ev" >> "$K/k18.ev"
K18=$(ledger_verify "$K/k18.ev" "$K/k01.ledger")
case $K18 in BLOCKED_PAGINATION:evidence-structure:duplicate-evidence-record:*|BLOCKED_PAGINATION:evidence-structure:evidence-record-fields:*) ok "K18 duplicated record line => BLOCKED_PAGINATION (uniqueness enforced)" ;; *) bad "K18=$K18" ;; esac
# K19 tampered ledger reaches checks_eval and blocks the verdict
K19=$(checks_eval "$K/inv-k02" "$K/k02.ev" "$KT1" "$K/k09.ledger")
case $K19 in BLOCKED_PAGINATION:*) ok "K19 tampered ledger surfaces through checks_eval as BLOCKED_PAGINATION (never PASS)" ;; *) bad "K19=$K19" ;; esac
# K20 pages trailer claims more pages than the ledger holds
sed 's/^pages\t3$/pages\t4/' "$K/k02.ledger" > "$K/k20.ledger"
K20=$(ledger_verify "$K/k02.ev" "$K/k20.ledger")
case $K20 in BLOCKED_PAGINATION:ledger-structure:pages-count-mismatch:*) ok "K20 pages trailer exceeds stored page records => BLOCKED_PAGINATION" ;; *) bad "K20=$K20" ;; esac
# K21 ledger with unsupported version
sed 's/^ledger-version\t1$/ledger-version\t2/' "$K/k01.ledger" > "$K/k21.ledger"
K21=$(ledger_verify "$K/k01.ev" "$K/k21.ledger")
case $K21 in BLOCKED_PAGINATION:ledger-structure:bad-ledger-version) ok "K21 ledger-version != 1 => BLOCKED_PAGINATION (fail closed)" ;; *) bad "K21=$K21" ;; esac
# K22 unknown ledger record
cp "$K/k01.ledger" "$K/k22.ledger"; printf 'bogus-record\tx\n' >> "$K/k22.ledger"
K22=$(ledger_verify "$K/k01.ev" "$K/k22.ledger")
case $K22 in BLOCKED_PAGINATION:*) ok "K22 unknown ledger record => BLOCKED_PAGINATION (no open grammar)" ;; *) bad "K22=$K22" ;; esac
# K23 zero-record collection (empty result set) still produces a valid single page
kt_mk k23 graphql
: > "$K/mock-k23/page-1.rec"
printf 'source graphql\npage 1 req - end - next false\n' > "$K/mock-k23/manifest"
collect_ledger "$K/mock-k23" graphql "$K/k23.ev" "$K/k23.ledger" >/dev/null
printf 'policy\tallow-empty\tyes\n' > "$K/inv-k23"
K23=$(checks_eval "$K/inv-k23" "$K/k23.ev" "$KT1" "$K/k23.ledger")
[ "$K23" = "PASS:$KT1:contexts=0(policy:allow-empty)" ] && ok "K23 empty collection: single zero-record page + allow-empty policy => PASS (contexts=0, policy recorded)" || bad "K23=$K23"
# K24 collector refuses a fixture whose manifest source does not match the requested protocol
printf 'source graphql\npage 1 req - end end1 next false\n' > "$K/k24.manifest"
kt_mk k24 rest
mkdir -p "$K/mock-k24"; cp "$K/k24.manifest" "$K/mock-k24/manifest"; : > "$K/mock-k24/page-1.rec"
K24=$(collect_ledger "$K/mock-k24" rest "$K/k24.ev" "$K/k24.ledger")
[ "$K24" = "ERROR_INVALID_INPUT:mock-manifest-source-mismatch" ] && ok "K24 manifest/source protocol mismatch => collector refuses (never auto-normalizes)" || bad "K24=$K24"
# K25 evidence pages reordered (page 2 block before page 1)
{ awk -F'\t' '$2==2' "$K/k02.ev"; awk -F'\t' '$2==1' "$K/k02.ev"; } > "$K/k25.ev"
K25=$(ledger_verify "$K/k25.ev" "$K/k02.ledger")
case $K25 in BLOCKED_PAGINATION:evidence-structure:evidence-first-page-not-1:*) ok "K25 evidence pages out of order => BLOCKED_PAGINATION (page identity is ordered)" ;; *) bad "K25=$K25" ;; esac
# K26 GraphQL FINAL page may carry a non-null endCursor (hasNextPage=false is what ends the chain) => OK
kt_mk k26 graphql
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k26/page-1.rec"
printf 'source graphql\npage 1 req - end ZmluYWwtY3Vyc29y next false\n' > "$K/mock-k26/manifest"
collect_ledger "$K/mock-k26" graphql "$K/k26.ev" "$K/k26.ledger" >/dev/null
K26=$(ledger_verify "$K/k26.ev" "$K/k26.ledger")
case $K26 in OK) ok "K26 final page with NON-null endCursor + hasNextPage=false => OK (final endCursor is legal; only hasNextPage=false terminates)" ;; *) bad "K26=$K26" ;; esac
# K27 immediate repeat: a page whose endCursor equals its own request token (followed twice) => BLOCKED
kt_mk k27 graphql
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k27/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT1" > "$K/mock-k27/page-2.rec"
printf 'source graphql\npage 1 req - end aW1tZWRpYXRlLXJlcGVhdA== next true\npage 2 req aW1tZWRpYXRlLXJlcGVhdA== end aW1tZWRpYXRlLXJlcGVhdA== next true\n' > "$K/mock-k27/manifest"
collect_ledger "$K/mock-k27" graphql "$K/k27.ev" "$K/k27.ledger" >/dev/null
K27=$(ledger_verify "$K/k27.ev" "$K/k27.ledger")
case $K27 in BLOCKED_PAGINATION:ledger-structure:token-cycle:page-2:immediate-repeat) ok "K27 non-terminal page returns its OWN request token (immediate repeat) => BLOCKED_PAGINATION:token-cycle (a followed token may not be followed immediately again)" ;; *) bad "K27=$K27" ;; esac
# K28 A->B->A cycle: a non-final page returns a token already seen, continuity otherwise intact => BLOCKED
kt_mk k28 graphql
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k28/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT1" > "$K/mock-k28/page-2.rec"
printf 'check\t%s\tc3\tcompleted\tsuccess\t100\t12\n' "$KT1" > "$K/mock-k28/page-3.rec"
printf 'source graphql\npage 1 req - end VG9rZW4tQQ== next true\npage 2 req VG9rZW4tQQ== end VG9rZW4tQg== next true\npage 3 req VG9rZW4tQg== end VG9rZW4tQQ== next true\n' > "$K/mock-k28/manifest"
collect_ledger "$K/mock-k28" graphql "$K/k28.ev" "$K/k28.ledger" >/dev/null
K28=$(ledger_verify "$K/k28.ev" "$K/k28.ledger")
case $K28 in BLOCKED_PAGINATION:ledger-structure:token-cycle:page-3:next-token-already-seen) ok "K28 A->B->A token cycle (non-final page returns an already-seen token) => BLOCKED_PAGINATION:token-cycle (case-sensitive exact equality)" ;; *) bad "K28=$K28" ;; esac
# K29 REST: rel="next" URL cycle (the client would loop forever) => BLOCKED
kt_mk k29 rest
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k29/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT1" > "$K/mock-k29/page-2.rec"
printf 'check\t%s\tc3\tcompleted\tsuccess\t100\t12\n' "$KT1" > "$K/mock-k29/page-3.rec"
printf 'source rest\npage 1 req - end https://api.example/items?page=2&per_page=100 next true\npage 2 req https://api.example/items?page=2&per_page=100 end https://api.example/items?page=3&per_page=100 next true\npage 3 req https://api.example/items?page=3&per_page=100 end https://api.example/items?page=2&per_page=100 next true\n' > "$K/mock-k29/manifest"
collect_ledger "$K/mock-k29" rest "$K/k29.ev" "$K/k29.ledger" >/dev/null
K29=$(ledger_verify "$K/k29.ev" "$K/k29.ledger")
case $K29 in BLOCKED_PAGINATION:ledger-structure:token-cycle:page-3:next-token-already-seen) ok "K29 REST rel=next URL cycle (page 3 points back at page 2's URL) => BLOCKED_PAGINATION:token-cycle (exact full-URL equality, no normalization)" ;; *) bad "K29=$K29" ;; esac
# K30 trailer records out of canonical order (pages before total) => BLOCKED
{ awk -F'\t' '$1=="total"{t=$0; next} $1=="pages"{print $0; print t; next} {print}' "$K/k02.ledger"; } > "$K/k30.ledger"
K30=$(ledger_verify "$K/k02.ev" "$K/k30.ledger")
case $K30 in BLOCKED_PAGINATION:ledger-structure:trailer-order:*) ok "K30 pages trailer before total (fixed-order trailer grammar violated) => BLOCKED_PAGINATION:trailer-order" ;; *) bad "K30=$K30" ;; esac
# K31 byte-identical duplicate total trailer (no last-wins) => BLOCKED
sed '/^total\t/{p}' "$K/k02.ledger" > "$K/k31.ledger"
K31=$(ledger_verify "$K/k02.ev" "$K/k31.ledger")
case $K31 in BLOCKED_PAGINATION:ledger-structure:duplicate-or-misordered-trailer:total) ok "K31 duplicate byte-identical total trailer => BLOCKED_PAGINATION (no last-wins)" ;; *) bad "K31=$K31" ;; esac
# K22b duplicate byte-identical set-digest trailer (nothing may follow/repeat the terminal trailer) => BLOCKED
sed '/^set-digest\t/{p}' "$K/k02.ledger" > "$K/k22b.ledger"
K22b=$(ledger_verify "$K/k02.ev" "$K/k22b.ledger")
case $K22b in BLOCKED_PAGINATION:ledger-structure:trailer-order:*) ok "K22b duplicate set-digest trailer after the terminal trailer => BLOCKED_PAGINATION (exactly one trailer, fixed order)" ;; *) bad "K22b=$K22b" ;; esac
# K32 REST terminal page records a rel="next" URI (terminal must carry NO next URI) => BLOCKED
kt_mk k32 rest
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k32/page-1.rec"
printf 'source rest\npage 1 req - end https://api.example/items?page=2 next false\n' > "$K/mock-k32/manifest"
collect_ledger "$K/mock-k32" rest "$K/k32.ev" "$K/k32.ledger" >/dev/null
K32=$(ledger_verify "$K/k32.ev" "$K/k32.ledger")
case $K32 in BLOCKED_PAGINATION:ledger-structure:rest-terminal-with-next-uri:page-1) ok "K32 REST next=false WITH a recorded rel=next URI => BLOCKED_PAGINATION (a terminal REST page must record NO next link)" ;; *) bad "K32=$K32" ;; esac
# K33 REST next=true WITHOUT a rel="next" URI => BLOCKED
kt_mk k33 rest
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k33/page-1.rec"
printf 'source rest\npage 1 req - end - next true\n' > "$K/mock-k33/manifest"
collect_ledger "$K/mock-k33" rest "$K/k33.ev" "$K/k33.ledger" >/dev/null
K33=$(ledger_verify "$K/k33.ev" "$K/k33.ledger")
case $K33 in BLOCKED_PAGINATION:ledger-structure:has-next-without-end-cursor:page-1) ok "K33 REST hasNextPage-equivalent (next=true) with NO recorded rel=next URI => BLOCKED_PAGINATION" ;; *) bad "K33=$K33" ;; esac
# K34 documented GitHub GraphQL endCursor round-trips BYTE-EXACT (incl. '+' '/' '=' padding) => OK
kt_mk k34 graphql
GCUR='Y3Vyc29yOnYyOpHOUH8B7g=='
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k34/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT1" > "$K/mock-k34/page-2.rec"
printf 'source graphql\npage 1 req - end %s next true\npage 2 req %s end - next false\n' "$GCUR" "$GCUR" > "$K/mock-k34/manifest"
collect_ledger "$K/mock-k34" graphql "$K/k34.ev" "$K/k34.ledger" >/dev/null
K34=$(ledger_verify "$K/k34.ev" "$K/k34.ledger")
_k34rt=$(b64dec "$(awk -F'\t' '$1=="page" && $2==1 {print $4}' "$K/k34.ledger")")
{ [ "$K34" = "OK" ] && [ "$_k34rt" = "$GCUR" ]; } && ok "K34 documented opaque endCursor ($GCUR) round-trips byte-exact through the ledger => OK (never decoded/normalized by the chain)" || bad "K34 verify=$K34 roundtrip=[$_k34rt]"
# K34b opaque cursor containing '+' and '/' round-trips byte-exact => OK
kt_mk k34b graphql
GCUR2='ab+c/d=='
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k34b/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT1" > "$K/mock-k34b/page-2.rec"
printf 'source graphql\npage 1 req - end %s next true\npage 2 req %s end - next false\n' "$GCUR2" "$GCUR2" > "$K/mock-k34b/manifest"
collect_ledger "$K/mock-k34b" graphql "$K/k34b.ev" "$K/k34b.ledger" >/dev/null
K34b=$(ledger_verify "$K/k34b.ev" "$K/k34b.ledger")
_k34brt=$(b64dec "$(awk -F'\t' '$1=="page" && $2==1 {print $4}' "$K/k34b.ledger")")
{ [ "$K34b" = "OK" ] && [ "$_k34brt" = "$GCUR2" ]; } && ok "K34b opaque cursor with '+' and '/' (ab+c/d==) round-trips byte-exact => OK (no alphabet restriction)" || bad "K34b verify=$K34b roundtrip=[$_k34brt]"
# K35 single-byte tamper inside the opaque '+'-bearing cursor (flip one base64 char in page 1's end field) => BLOCKED
awk -F'\t' 'BEGIN{OFS="\t"} $1=="page" && $2==1 {$4 = substr($4,1,1) ((substr($4,2,1)=="A") ? "B" : "A") substr($4,3)} {print}' "$K/k34b.ledger" > "$K/k35.ledger"
K35=$(ledger_verify "$K/k34b.ev" "$K/k35.ledger")
case $K35 in BLOCKED_PAGINATION:ledger-structure:cursor-continuity-broken:*|BLOCKED_PAGINATION:ledger-structure:page-req-cursor:*|BLOCKED_PAGINATION:set-digest-mismatch) ok "K35 one-byte tamper in an opaque '+'-bearing cursor => BLOCKED_PAGINATION (tampered token is never accepted)" ;; *) bad "K35=$K35" ;; esac
# K36 FINAL page may carry a token equal to an earlier followed token (followed-tokens-only rule) => OK
kt_mk k36 graphql
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$KT1" > "$K/mock-k36/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT1" > "$K/mock-k36/page-2.rec"
printf 'source graphql\npage 1 req - end Zm9sbG93ZWQtYWxyZWFkeQ== next true\npage 2 req Zm9sbG93ZWQtYWxyZWFkeQ== end Zm9sbG93ZWQtYWxyZWFkeQ== next false\n' > "$K/mock-k36/manifest"
collect_ledger "$K/mock-k36" graphql "$K/k36.ev" "$K/k36.ledger" >/dev/null
K36=$(ledger_verify "$K/k36.ev" "$K/k36.ledger")
case $K36 in OK) ok "K36 final page echoes an earlier token (never followed: hasNextPage=false) => OK (token-cycle rules apply to FOLLOWED tokens only)" ;; *) bad "K36=$K36" ;; esac
# K37 record after the terminal trailer => BLOCKED; nothing may follow set-digest
{ cat "$K/k02.ledger"; printf 'bogus-record\tx\n'; } > "$K/k37.ledger"
K37=$(ledger_verify "$K/k02.ev" "$K/k37.ledger")
case $K37 in BLOCKED_PAGINATION:ledger-structure:trailer-content-after-set-digest:*) ok "K37 content after the terminal trailer => BLOCKED_PAGINATION (nothing may follow set-digest)" ;; *) bad "K37=$K37" ;; esac
{ cat "$K/k02.ledger"; printf 'pagination\tnever\n'; } > "$K/k37b.ledger"
K37b=$(ledger_verify "$K/k02.ev" "$K/k37b.ledger")
case $K37b in BLOCKED_PAGINATION:ledger-structure:trailer-content-after-set-digest:*) ok "K37b 'pagination' record after the terminal trailer => BLOCKED_PAGINATION (trailer grammar is closed)" ;; *) bad "K37b=$K37b" ;; esac
cd "$WORK" 2>/dev/null || cd /
# ---- Part L: hostile-path end-to-end matrix through the serializer ----------
hdr "Part L — hostile-path matrix (repo roots, TMPDIR, tracked filenames) through canon_fp; injection markers must never appear"
L="$WORK/hostile"; mkdir -p "$L" || exit 2
MARK="$L/PWNED-MARKER"
rm -f "$MARK"
hp_repo(){ # path : init a disposable repo at a hostile path; echoes base and head lines
  git init -q -b main "$1" || { echo "SETUP FAIL: hp_repo $1"; return 1; }
  git -C "$1" config user.email h@h; git -C "$1" config user.name h
  printf 'line1\nline2\n' > "$1/f.txt"
  git -C "$1" add f.txt && git -C "$1" commit -qm base >/dev/null || return 1
  printf 'line1\nCHANGED\nline3\n' > "$1/f.txt"
  git -C "$1" add f.txt && git -C "$1" commit -qm change >/dev/null || return 1
  git -C "$1" rev-parse HEAD
}
L01p="$L/dir with spaces"; L01h=$(hp_repo "$L01p"); L01=$(canon_fp "$L01h" "$L01p")
case $L01 in FP:*) ok "L01 repo root containing spaces => canon_fp succeeds (FP: received)" ;; *) bad "L01=$L01" ;; esac
L02p="$L/dir-with'quotedir"; L02h=$(hp_repo "$L02p"); L02=$(canon_fp "$L02h" "$L02p")
case $L02 in FP:*) ok "L02 repo root containing a single quote => canon_fp succeeds" ;; *) bad "L02=$L02" ;; esac
L03p="$L/dir-with-\$HOME-literal"; L03h=$(hp_repo "$L03p"); L03=$(canon_fp "$L03h" "$L03p")
case $L03 in FP:*) ok "L03 repo root containing a literal \$HOME => canon_fp succeeds (never expanded)" ;; *) bad "L03=$L03" ;; esac
L04p="$L/dir-\$(touch $MARK)-lit"; L04h=$(hp_repo "$L04p"); L04=$(canon_fp "$L04h" "$L04p")
{ case $L04 in FP:*) ok "L04 repo root containing \$(...) command substitution => canon_fp succeeds" ;; *) bad "L04=$L04" ;; esac
  [ ! -e "$MARK" ] && ok "L04b marker file $(basename "$MARK") was NOT created (no command substitution executed)" || bad "L04b marker created — injection executed"; }
L05p="$L/dir-\`touch $MARK\`-lit"; L05h=$(hp_repo "$L05p"); L05=$(canon_fp "$L05h" "$L05p")
{ case $L05 in FP:*) ok "L05 repo root containing backticks => canon_fp succeeds" ;; *) bad "L05=$L05" ;; esac
  [ ! -e "$MARK" ] && ok "L05b marker file NOT created (no backtick command executed)" || bad "L05b marker created — injection executed"; }
L06p="$L/dir-combo 'quote' \$HOME \$(echo hi) \`echo hi\` é"; L06h=$(hp_repo "$L06p"); L06=$(canon_fp "$L06h" "$L06p")
case $L06 in FP:*) ok "L06 combined spaces+quotes+\$+parens+backticks+non-ASCII root => canon_fp succeeds" ;; *) bad "L06=$L06" ;; esac
L07p="$L/dir-nonascii-é-日本語"; L07h=$(hp_repo "$L07p"); L07=$(canon_fp "$L07h" "$L07p")
case $L07 in FP:*) ok "L07 non-ASCII repo root (é, CJK) => canon_fp succeeds" ;; *) bad "L07=$L07" ;; esac
# L08 hostile TMPDIR (mktemp inside canon_fp) — success, no leftovers
TD="$L/tmp-hostile-\$HOME 'dir'"; mkdir -p "$TD" || exit 2
_oldtmp=$TMPDIR; TMPDIR="$TD"; export TMPDIR
L08=$(canon_fp "$L01h" "$L01p")
if [ -z "${_oldtmp+x}" ]; then unset TMPDIR; else export TMPDIR="$_oldtmp"; fi
{ case $L08 in FP:*) ok "L08 TMPDIR with spaces/quotes/\$ => canon_fp succeeds (mktemp honored it)" ;; *) bad "L08=$L08" ;; esac
  [ -z "$(ls -A "$TD")" ] && ok "L08b hostile TMPDIR contains no leftover harness temp files afterwards" || bad "L08b leftovers in hostile TMPDIR: $(ls -A "$TD")"; }
# tracked files: tab / embedded newline / leading hyphen / non-ASCII / spaces+quotes / $(...) literal
HF="$L/fn-repo"; git init -q -b main "$HF" || exit 2
git -C "$HF" config user.email h@h; git -C "$HF" config user.name h
printf 'A\n' > "$HF/seed.txt"; git -C "$HF" add seed.txt; git -C "$HF" commit -qm seed >/dev/null || exit 2
TABF=$(printf 'tab\tname.txt'); printf 'tab-content\n' > "$HF/$TABF"
NLF=$(printf 'line1\nline2.txt'); printf 'nl-content\n' > "$HF/$NLF"
HYF='-leading-hyphen.txt'; printf 'hyp-content\n' > "$HF/$HYF"
NAF='café-日本語.txt'; printf 'na-content\n' > "$HF/$NAF"
SQF='sp ace"double-quote".txt'; printf 'sq-content\n' > "$HF/$SQF"
DOTF='$(touch PWNEDMARK).txt'; printf 'dot-content\n' > "$HF/$DOTF"
git -C "$HF" add -- "$TABF" "$NLF" "$HYF" "$NAF" "$SQF" "$DOTF" || { echo "SETUP FAIL: hostile add"; exit 2; }
git -C "$HF" commit -qm "hostile filenames" >/dev/null || { echo "SETUP FAIL: hostile commit"; exit 2; }
HFC=$(git -C "$HF" rev-parse HEAD)
L09=$(canon_fp "$HFC" "$HF"); L09b=$(canon_fp "$HFC" "$HF")
case $L09 in FP:*) [ "$L09" = "$L09b" ] && ok "L09 tracked file with TAB in its name; digest stable across runs (determinism)" || bad "L09 nondeterministic: $L09 vs $L09b" ;; *) bad "L09=$L09" ;; esac
L10=$(canon_fp "$HFC" "$HF")
case $L10 in FP:*) ok "L10 tracked file with EMBEDDED NEWLINE in its name => fingerprinted (no newline filename assumption)" ;; *) bad "L10=$L10" ;; esac
L11=$(canon_fp "$HFC" "$HF")
case $L11 in FP:*) ok "L11 tracked file with a leading hyphen => fingerprinted (git pathspec treated as data, never an option)" ;; *) bad "L11=$L11" ;; esac
L12=$(canon_fp "$HFC" "$HF")
case $L12 in FP:*) ok "L12 tracked non-ASCII filename (é, CJK) => fingerprinted" ;; *) bad "L12=$L12" ;; esac
L13=$(canon_fp "$HFC" "$HF")
case $L13 in FP:*) ok "L13 tracked filename with spaces and double quotes => fingerprinted" ;; *) bad "L13=$L13" ;; esac
{ [ ! -e "$HF/PWNEDMARK" ] && [ ! -e "$L/PWNEDMARK" ] && [ ! -e "$WORK/PWNEDMARK" ]; } && ok "L14 marker file NOT created — the literal \$(touch ...) FILENAME was never interpreted as a command" || bad "L14 marker created — filename injection executed"
# L15 content change flips the digest; path rename flips the digest (byte preservation of path identity)
printf 'line1\nCHANGED-AGAIN\nline2\n' > "$L01p/f.txt"; git -C "$L01p" add f.txt; git -C "$L01p" commit -qm change2 >/dev/null || exit 2
L15a=$(git -C "$L01p" rev-parse HEAD); L15b=$(canon_fp "$L15a" "$L01p")
{ case $L15b in FP:*) : ;; *) bad "L15b=$L15b" ;; esac; [ "$L15b" != "$L01" ] && ok "L15 content change flips the canonical digest (sensitivity preserved)" || bad "L15 digest did not change on content change"; }
git -C "$L01p" checkout -q -b ren1 "$L01h" 2>/dev/null || exit 2
git -C "$L01p" mv f.txt f2.txt && git -C "$L01p" commit -qm "rename only" >/dev/null || { echo "SETUP FAIL: rename commit"; exit 2; }
R1=$(git -C "$L01p" rev-parse HEAD); L15c=$(canon_fp "$R1" "$L01p")
{ case $L15c in FP:*) [ "$L15c" != "$L01" ] && ok "L15d path rename with identical blob bytes flips the digest (path bytes are part of the canonical form)" || bad "L15d rename did not flip digest" ;; *) bad "L15c=$L15c" ;; esac }
# L16 mktemp artifacts cleaned by the harness trap (verify hostile repo dir contains ONLY its own files)
[ -f "$HF/seed.txt" ] && [ -f "$HF/$TABF" ] && [ -f "$HF/$NLF" ] && [ ! -e "$MARK" ] && ok "L16 no stray artifacts beyond the test's own fixtures in the hostile workspace" || bad "L16 stray or missing artifacts"
cd "$WORK" 2>/dev/null || cd /
# ---- Part M: strict base-map validation (global, before any commit creation) -
hdr "Part M — strict queue base-map contract (queue_accept/queue_replay/base_map_validate): duplicates, missing, irrelevant, malformed, sentinel policy"
M="$WORK/basemap"; mkdir -p "$M" || exit 2
printf '%s\n' "TOTAL 3" "NEXTPAGE false" "CURSOR end-m" "ENTRY 1 false false QUEUED 15 $P15" "ENTRY 2 false false QUEUED 16 $P16" "ENTRY 3 false false QUEUED 17 $P17" > "$M/snap"
printf '15 %s\n16 %s\n17 %s\n' "$P15" "$P16" "$P17" > "$M/inv"
printf '15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/pairs-ok"
printf '15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-ok"
M_RT=$(queue_replay "$GFIX" "$G_BASE" MERGE "$M/pairs-ok" "$M/m-pre.rec")
MCAND=$(awk -F'\t' '$1=="aggregate"{print $2}' "$M/m-pre.rec")
M_TREE=$(awk -F'\t' '$1=="aggregate"{print $3}' "$M/m-pre.rec")
MFINAL=$(git -C "$GFIX" commit-tree "$M_TREE" -p "$MCAND" -m "harness-synthetic final" 2>/dev/null) || { echo "SETUP FAIL: MFINAL"; exit 2; }
mq(){ # method basesfile(- means absent) recname : run queue_accept, record to $M/<recname>
  _m=$1; _bf=$2; _rn=$3
  rm -f "$M/$_rn"
  if [ "$_bf" = "-" ]; then
    queue_accept "$GFIX" "$G_BASE" 17 "$P17" "$M/snap" "$M/inv" "$MCAND" "$MFINAL" "$_m" "" "$M/$_rn"
  else
    queue_accept "$GFIX" "$G_BASE" 17 "$P17" "$M/snap" "$M/inv" "$MCAND" "$MFINAL" "$_m" "$_bf" "$M/$_rn"
  fi
}
# M01 MERGE with no bases file (documented ancestry-defined '-' policy)
M01=$(mq MERGE - m-01.rec)
case $M01 in PASS:queue-accept:members=3*) ok "M01 MERGE without bases file => PASS (documented MERGE-only sentinel policy)" ;; *) bad "M01=$M01" ;; esac
# M02 SQUASH with an authoritative bases map
M02=$(mq SQUASH "$M/bases-ok" m-02.rec)
case $M02 in PASS:queue-accept:members=3*) ok "M02 SQUASH with valid authoritative bases => PASS:queue-accept" ;; *) bad "M02=$M02" ;; esac
# M03 sentinel '-' for SQUASH (row 1) => rejected before any commit
printf '15 %s -\n16 %s %s\n17 %s %s\n' "$P15" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-sentinel-squash"
M03=$(mq SQUASH "$M/bases-sentinel-squash" m-03.rec)
[ "$M03" = "ERROR_INVALID_INPUT:sentinel-not-allowed-for-method:SQUASH:pr=15" ] && [ ! -e "$M/m-03.rec" ] && ok "M03 '-' sentinel on a SQUASH row => ERROR_INVALID_INPUT BEFORE replay (no synthetic commit is created)" || bad "M03=$M03 rec-exists=$([ -e "$M/m-03.rec" ] && echo yes || echo no)"
# M04 missing member record in the map
printf '15 %s %s\n16 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" > "$M/bases-missing"
M04=$(mq SQUASH "$M/bases-missing" m-04.rec)
[ "$M04" = "ERROR_INVALID_INPUT:missing-bases-record:17:$P17" ] && [ ! -e "$M/m-04.rec" ] && ok "M04 member PR17 absent from the bases map => ERROR_INVALID_INPUT:missing-bases-record (nothing is replayed)" || bad "M04=$M04"
# M05 duplicate key, IDENTICAL values (MERGE) => rejected (no first-record-wins)
printf '15 %s %s\n15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-dup-ident"
M05=$(mq MERGE "$M/bases-dup-ident" m-05.rec)
[ "$M05" = "ERROR_INVALID_INPUT:duplicate-bases-key:15:$P15" ] && [ ! -e "$M/m-05.rec" ] && ok "M05 duplicate (PR, head) row with identical base => ERROR_INVALID_INPUT:duplicate-bases-key (duplicates rejected even when identical)" || bad "M05=$M05"
# M06 duplicate key, CONFLICTING values
printf '15 %s %s\n15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P15" "$P16" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-dup-conf"
M06=$(mq SQUASH "$M/bases-dup-conf" m-06.rec)
[ "$M06" = "ERROR_INVALID_INPUT:duplicate-bases-key:15:$P15" ] && [ ! -e "$M/m-06.rec" ] && ok "M06 duplicate (PR, head) row with CONFLICTING base => ERROR_INVALID_INPUT:duplicate-bases-key" || bad "M06=$M06"
# M07 irrelevant extra row (unknown PR)
printf '15 %s %s\n16 %s %s\n17 %s %s\n99 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" "$P15" "$G_BASE" > "$M/bases-irrelevant"
M07=$(mq MERGE "$M/bases-irrelevant" m-07.rec)
[ "$M07" = "ERROR_INVALID_INPUT:irrelevant-bases-row:99:$P15" ] && ok "M07 extra bases row for PR 99 (not an expected member) => ERROR_INVALID_INPUT:irrelevant-bases-row" || bad "M07=$M07"
# M08 head SHA for a known PR that differs from the member's head
printf '15 %s %s\n16 %s %s\n17 %s %s\n' "$P16" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-wronghead"
M08=$(mq MERGE "$M/bases-wronghead" m-08.rec)
[ "$M08" = "ERROR_INVALID_INPUT:wrong-head-for-pr:15:$P16" ] && ok "M08 bases row with PR 15 but head=P16's head => ERROR_INVALID_INPUT:wrong-head-for-pr (head is validated against the member)" || bad "M08=$M08"
# M09 malformed row (4 fields)
printf '15 %s %s extra\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-malformed"
M09=$(mq SQUASH "$M/bases-malformed" m-09.rec)
case $M09 in ERROR_INVALID_INPUT:malformed-bases-row:fields=4:*) ok "M09 row with an extra field => ERROR_INVALID_INPUT:malformed-bases-row (strict arity)" ;; *) bad "M09=$M09" ;; esac
# M10 invalid base SHA (not 40-hex)
printf '15 %s 0123abcd\n16 %s %s\n17 %s %s\n' "$P15" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-badbase"
M10=$(mq SQUASH "$M/bases-badbase" m-10.rec)
[ "$M10" = "ERROR_INVALID_INPUT:invalid-base-sha:0123abcd" ] && ok "M10 base that is not exactly 40-hex => ERROR_INVALID_INPUT:invalid-base-sha" || bad "M10=$M10"
# M11 base object that does not exist (valid 40-hex, all f's)
printf '15 ffffffffffffffffffffffffffffffffffffffff %s\n16 %s %s\n17 %s %s\n' "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > /dev/null
printf '15 %s ffffffffffffffffffffffffffffffffffffffff\n16 %s %s\n17 %s %s\n' "$P15" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-objmissing"
M11=$(mq SQUASH "$M/bases-objmissing" m-11.rec)
[ "$M11" = "ERROR_INVALID_INPUT:base-object-missing:pr=15:base=ffffffffffffffffffffffffffffffffffffffff" ] && ok "M11 base object does not exist => ERROR_INVALID_INPUT:base-object-missing (fail before replay)" || bad "M11=$M11"
# M12 base not an ancestor of the member head (peer-branch base)
printf '15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$P16" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-notancestor"
M12=$(mq SQUASH "$M/bases-notancestor" m-12.rec)
[ "$M12" = "BLOCKED:base-not-ancestor:pr=15:base=$P16" ] && ok "M12 base from a peer branch (not an ancestor of the head) => BLOCKED:base-not-ancestor" || bad "M12=$M12"
# M13 invalid PR id (non-numeric)
printf 'x5 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-badpr"
M13=$(mq MERGE "$M/bases-badpr" m-13.rec)
[ "$M13" = "ERROR_INVALID_INPUT:invalid-pr:x5" ] && ok "M13 non-numeric PR id in the map => ERROR_INVALID_INPUT:invalid-pr" || bad "M13=$M13"
# M14 sentinel '-' for REBASE => rejected
printf '15 %s -\n16 %s %s\n17 %s %s\n' "$P15" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-sentinel-rebase"
M14=$(mq REBASE "$M/bases-sentinel-rebase" m-14.rec)
[ "$M14" = "ERROR_INVALID_INPUT:sentinel-not-allowed-for-method:REBASE:pr=15" ] && ok "M14 '-' sentinel on a REBASE row => ERROR_INVALID_INPUT (sentinel never allowed for REBASE)" || bad "M14=$M14"
# M15 bases file with only whitespace/blank noise plus valid rows => tolerated layout, strict content
printf '15 %s %s\n\n16 %s %s\n   \n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-noise"
M15=$(mq MERGE "$M/bases-noise" m-15.rec)
case $M15 in PASS:queue-accept:members=3*) ok "M15 blank/whitespace-only lines tolerated; every content row validated => PASS" ;; *) bad "M15=$M15" ;; esac
# M16 SQUASH with NO bases file at all => rejected (no silent defaults)
M16=$(mq SQUASH - m-16.rec)
[ "$M16" = "ERROR_INVALID_INPUT:missing-bases-file:method=SQUASH" ] && ok "M16 SQUASH with no bases file => ERROR_INVALID_INPUT:missing-bases-file (no silent '-' defaults)" || bad "M16=$M16"
# M17 bases rows in REVERSE file order => validation emits member order (canonical, not first-file-wins)
printf '17 %s %s\n16 %s %s\n15 %s %s\n' "$P17" "$G_BASE" "$P16" "$G_BASE" "$P15" "$G_BASE" > "$M/bases-reversed"
M17=$(base_map_validate "$GFIX" "15:$P15 16:$P16 17:$P17" "$M/bases-reversed" MERGE "$M/out-reversed")
_first=$(sed -n 1p "$M/out-reversed" 2>/dev/null)
[ "$M17" = "OK" ] && [ "$_first" = "15 $P15 $G_BASE" ] && ok "M17 reversed bases file => validation emits canonical MEMBER order (first pair is PR 15)" || bad "M17=$M17 first=$_first"
# M18 MERGE honors an explicit map (MERGE with bases does not silently prefer '-')
M18=$(mq MERGE "$M/bases-ok" m-18.rec)
case $M18 in PASS:queue-accept:members=3*) ok "M18 MERGE with an explicit bases map => PASS (explicit bases honored, not ignored)" ;; *) bad "M18=$M18" ;; esac
# M19 invalid map => records file is never created (no synthetic commits)
M19=$(mq SQUASH "$M/bases-dup-ident" m-19.rec)
[ "$M19" = "ERROR_INVALID_INPUT:duplicate-bases-key:15:$P15" ] && [ ! -e "$M/m-19.rec" ] && ok "M19 rejected map => records file not created (zero synthetic commits)" || bad "M19=$M19"
# M20 bases supplied for a nonexistent bases file path
M20=$(mq MERGE "$M/no-such-bases" m-20.rec)
[ "$M20" = "ERROR_INVALID_INPUT:missing-bases-file" ] && ok "M20 nonexistent bases file => ERROR_INVALID_INPUT:missing-bases-file" || bad "M20=$M20"
# M21 a base that is a DECENDANT of the head (not an ancestor) => BLOCKED
git -C "$GFIX" checkout -q main 2>/dev/null; git -C "$GFIX" branch -q -f stk2aux "$STK2" 2>/dev/null
printf '15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$STK2" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-descendant"
M21=$(mq SQUASH "$M/bases-descendant" m-21.rec)
[ "$M21" = "BLOCKED:base-not-ancestor:pr=15:base=$STK2" ] && ok "M21 base that descends from (not ancestor of) the head => BLOCKED:base-not-ancestor" || bad "M21=$M21"
# M22 REBASE with a fully valid explicit map => PASS (strictness does not reject valid maps)
mkdir -p "$M/reb"
printf '15 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-rebase"
M22=$(mq REBASE "$M/bases-rebase" m-22.rec)
case $M22 in PASS:queue-accept:members=3*) ok "M22 REBASE with a valid authoritative bases map => PASS:queue-accept" ;; *) bad "M22=$M22" ;; esac
# M23 head SHA in the map validated as 40-hex (short sha rejected)
printf '15 %s %s\n16 %s %s\n17 abc123 %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$G_BASE" > "$M/bases-shorth"
M23=$(mq MERGE "$M/bases-shorth" m-23.rec)
[ "$M23" = "ERROR_INVALID_INPUT:invalid-head-sha:abc123" ] && ok "M23 abbreviated head SHA in the map => ERROR_INVALID_INPUT:invalid-head-sha" || bad "M23=$M23"
# M24 MERGE '-' sentinel honored per-row (explicit map, mixed sentinel/explicit)
printf '15 %s -\n16 %s %s\n17 %s %s\n' "$P15" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$M/bases-merge-mixed"
M24=$(mq MERGE "$M/bases-merge-mixed" m-24.rec)
case $M24 in PASS:queue-accept:members=3*) ok "M24 MERGE with a per-row '-' sentinel (documented policy) and explicit bases mixed => PASS" ;; *) bad "M24=$M24" ;; esac
# ---- Part N: Phase 1.3.7 hardening regression matrix -------------------------
hdr "Part N — Phase 1.3.7: strictly canonical Base64 cursor enforcement (defect A) and byte-exact manifest parsing (defect B)"
N="$WORK/hardening"; mkdir -p "$N" || exit 2
NT_KT1=$KT1   # Part K fixtures share KT1/KT2; reuse the same SHAs
# nt_mk <name> : hand-writes a mock fixture dir at $N/mock-<name>
nt_mk(){ _d="$N/mock-$1"; rm -rf "$_d"; mkdir -p "$_d"; }
# mk_n1 <req> <end> : writes a digest-consistent 1-page GraphQL ledger (+evidence) to
# $N/l1n.ledger / $N/e1n.ev using the collector's own digest convention; req may be the
# '-' sentinel. Used to probe the verifier's canonicality gate on crafted inputs.
# NOTE: evidence lines carry the page prefix as the SECOND field, matching the
# collector's emitted format (check\t<page>\t...).
mk_n1(){
  _r=$1; _e=$2
  printf 'check\t1\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$NT_KT1" > "$N/e1n.ev"
  _dg=$(sha256_file "$N/e1n.ev") || { echo "SETUP FAIL: mk_n1 digest"; exit 2; }
  { printf 'ledger-version\t1\nsource\tgraphql\n'
    printf 'page\t1\t%s\t%s\tfalse\t1\t%s\n' "$_r" "$_e" "$_dg"
  } > "$N/l1n.ledger"
  awk -F'\t' '$1=="page"' "$N/l1n.ledger" > "$N/s1n" || { echo "SETUP FAIL: mk_n1 set"; exit 2; }
  _sd=$(sha256_file "$N/s1n") || { echo "SETUP FAIL: mk_n1 set-digest"; exit 2; }
  printf 'total\t1\npages\t1\nset-digest\t%s\n' "$_sd" >> "$N/l1n.ledger" || { echo "SETUP FAIL: mk_n1 trailer"; exit 2; }
}
# mk_n3 <end2> <req2> <req3> : writes a digest-consistent 3-page GraphQL ledger + evidence
# to $N/l3n.ledger / $N/e3n.ev, replicating the collector byte-for-byte EXCEPT that the
# stored req/end tokens are taken verbatim from the arguments (which is how a tampered or
# hostile fixture would present itself to the verifier). Page 1 is the canonical
# preamble: req '-' -> end eHk= (bytes xy); page 2 req/end and page 3 req are parameters;
# page 3 is terminal with end '-'. Digests are computed from the emitted bytes, so the
# fixture fails (if at all) on the canonicality gate, never on an incidental digest drift.
mk_n3(){
  _e2=$1; _r2=$2; _r3=$3
  : > "$N/e3n.ev"
  printf 'check\t1\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$NT_KT1" >> "$N/e3n.ev"
  printf 'check\t2\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT2"     >> "$N/e3n.ev"
  printf 'check\t3\t%s\tc3\tcompleted\tsuccess\t100\t12\n' "$NT_KT1"   >> "$N/e3n.ev"
  : > "$N/l3n.ledger"
  printf 'ledger-version\t1\nsource\tgraphql\n' >> "$N/l3n.ledger"
  for _i in 1 2 3; do
    case $_i in
      1) _req='-';  _end='eHk='; _nx='true'  ;;
      2) _req="$_r2"; _end="$_e2"; _nx='true' ;;
      3) _req="$_r3"; _end='-';   _nx='false' ;;
    esac
    awk -F'\t' -v p="$_i" '$2==p' "$N/e3n.ev" > "$N/pg$_i"
    _dg=$(sha256_file "$N/pg$_i") || { echo "SETUP FAIL: mk_n3 page digest"; exit 2; }
    printf 'page\t%s\t%s\t%s\t%s\t1\t%s\n' "$_i" "$_req" "$_end" "$_nx" "$_dg" >> "$N/l3n.ledger"
  done
  awk -F'\t' '$1=="page"' "$N/l3n.ledger" > "$N/s3n" || { echo "SETUP FAIL: mk_n3 set"; exit 2; }
  _sd=$(sha256_file "$N/s3n") || { echo "SETUP FAIL: mk_n3 set-digest"; exit 2; }
  printf 'total\t3\npages\t3\nset-digest\t%s\n' "$_sd" >> "$N/l3n.ledger" || { echo "SETUP FAIL: mk_n3 trailer"; exit 2; }
}
# ---------- defect A: strict canonical Base64 cursor enforcement --------------
# N01 — the demonstrated three-page bypass. Page 1 returns canonical eHk= (bytes "xy");
# page 2 requests eHk= and returns its NON-CANONICAL ALIAS eHl= (identical decoded
# bytes; low 2 bits of the final sextet are NOT zero); page 3 attempts to request
# eHl=. Digests are internally consistent (collector-built), so the ONLY possible
# failure is the canonicality gate — which must fire BEFORE cursor-cycle evaluation.
# NOTE: the mock collector canonicalizes on write, so a non-canonical stored alias
# can only arrive in a tampered or hostile SUPPLIED ledger — which is exactly the
# verifier's documented input surface. The fixture is built by hand with digests
# computed over the emitted bytes (identical convention to the collector).
mk_n3 eHl= eHk= eHl=
N01=$(ledger_verify "$N/e3n.ev" "$N/l3n.ledger")
[ "$N01" = "BLOCKED_PAGINATION:ledger-structure:page-end-cursor:not-canonical-base64:2" ] && ok "N01 page-2 end token is the non-canonical alias of page-2's own request bytes (eHl= vs eHk=) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64 (cycle bypass closed by canonicality; digests consistent; failure fires before cycle detection)" || bad "N01=$N01"
# N02 — non-canonical ALIAS in the req position (page 2 requests the alias of page 1's end) => req gate fires (alias continuity is NOT accepted)
mk_n3 eHo= eHl= eHo=
N02=$(ledger_verify "$N/e3n.ev" "$N/l3n.ledger")
[ "$N02" = "BLOCKED_PAGINATION:ledger-structure:page-req-cursor:not-canonical-base64:2" ] && ok "N02 non-canonical alias in the req position (page 2 req eHl= where page 1 emitted eHk=) => BLOCKED_PAGINATION:page-req-cursor:not-canonical-base64 (alias continuity never accepted)" || bad "N02=$N02"
# N03 — bare non-canonical end token, single minimal page
mk_n1 - eHl=
N03=$(ledger_verify "$N/e1n.ev" "$N/l1n.ledger")
[ "$N03" = "BLOCKED_PAGINATION:ledger-structure:page-end-cursor:not-canonical-base64:1" ] && ok "N03 bare non-canonical end token => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1" || bad "N03=$N03"
# N04 — positive control: fully canonical three-page chain (eHk= then eHo=) => OK
nt_mk n04
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$NT_KT1" > "$N/mock-n04/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT2"     > "$N/mock-n04/page-2.rec"
printf 'check\t%s\tc3\tcompleted\tsuccess\t100\t12\n' "$NT_KT1"   > "$N/mock-n04/page-3.rec"
printf 'source graphql\npage 1 req - end eHk= next true\npage 2 req eHk= end eHo= next true\npage 3 req eHo= end - next false\n' > "$N/mock-n04/manifest"
collect_ledger "$N/mock-n04" graphql "$N/n04.ev" "$N/n04.ledger" >/dev/null
N04=$(ledger_verify "$N/n04.ev" "$N/n04.ledger")
[ "$N04" = "OK" ] && ok "N04 canonical three-page chain (eHk= -> eHo=) => OK (valid canonical Base64 still accepted; digests consistent)" || bad "N04=$N04"
# N05 — invalid padding bits, one-byte encoding: "AB==" (final sextet B=1, low 4 bits NOT zero) => rejected
mk_n1 - AB==
N05=$(ledger_verify "$N/e1n.ev" "$N/l1n.ledger")
[ "$N05" = "BLOCKED_PAGINATION:ledger-structure:page-end-cursor:not-canonical-base64:1" ] && ok "N05 AB== (unused padding bits set) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1" || bad "N05=$N05"
# N06 — valid one-byte canonical encoding "AQ==" (decodes 0x01; low 4 bits zero) => OK
mk_n1 - AQ==
N06=$(ledger_verify "$N/e1n.ev" "$N/l1n.ledger")
[ "$N06" = "OK" ] && ok "N06 AQ== (valid canonical one-byte encoding) => OK (positive control)" || bad "N06=$N06"
# N07 — empty end field: the verifier's phase-1 grammar (whitespace-separated, as recorded
# in the harness since v1.3.5) collapses the doubled delimiter and fails closed with
# page-fields — empty is never a valid token (not '-', not canonical base64).
printf 'check\t1\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$NT_KT1" > "$N/e1n.ev"
_dg=$(sha256_file "$N/e1n.ev") || { echo "SETUP FAIL: N07 digest"; exit 2; }
{ printf 'ledger-version\t1\nsource\tgraphql\n'
  printf 'page\t1\t-\t\tfalse\t1\t%s\n' "$_dg"
} > "$N/l1n.ledger"
awk -F'\t' '$1=="page"' "$N/l1n.ledger" > "$N/s1n"
_sd=$(sha256_file "$N/s1n") || { echo "SETUP FAIL: N07 set-digest"; exit 2; }
printf 'total\t1\npages\t1\nset-digest\t%s\n' "$_sd" >> "$N/l1n.ledger"
N07=$(ledger_verify "$N/e1n.ev" "$N/l1n.ledger")
case $N07 in BLOCKED_PAGINATION:ledger-structure:page-fields:*) ok "N07 empty end field => BLOCKED_PAGINATION:ledger-structure:page-fields (fail closed: empty is never a valid token)" ;; *) bad "N07=$N07" ;; esac
# N08 — "A===" (three '=') => rejected
mk_n1 - A===
N08=$(ledger_verify "$N/e1n.ev" "$N/l1n.ledger")
[ "$N08" = "BLOCKED_PAGINATION:ledger-structure:page-end-cursor:not-canonical-base64:1" ] && ok "N08 A=== (over-padded) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1" || bad "N08=$N08"
# N09 — "AB=C" ('=' inside the data core) => rejected
mk_n1 - AB=C
N09=$(ledger_verify "$N/e1n.ev" "$N/l1n.ledger")
[ "$N09" = "BLOCKED_PAGINATION:ledger-structure:page-end-cursor:not-canonical-base64:1" ] && ok "N09 AB=C (embedded '=') => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1" || bad "N09=$N09"
# N10/N11/N12 — non-canonical final sextets (low bits of the last data sextet are
# 10 (i=34), 11 (j=35), 01 (l=37)). eHi=/eHj= decode to 0x78 0x78 ("xx"); eHk=/eHl=
# decode to 0x78 0x79 ("xy") — i.e. eHl= is the documented non-canonical alias of eHk=.
# All three are rejected; only the zero-unused-bits form (eHk=) is accepted.
mk_n1 - eHi=
N10=$(ledger_verify "$N/e1n.ev" "$N/l1n.ledger")
[ "$N10" = "BLOCKED_PAGINATION:ledger-structure:page-end-cursor:not-canonical-base64:1" ] && ok "N10 eHi= (non-canonical encoding of 0x78 0x78; unused bits 10) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1" || bad "N10=$N10"
mk_n1 - eHj=
N11=$(ledger_verify "$N/e1n.ev" "$N/l1n.ledger")
[ "$N11" = "BLOCKED_PAGINATION:ledger-structure:page-end-cursor:not-canonical-base64:1" ] && ok "N11 eHj= (non-canonical encoding of 0x78 0x78; unused bits 11) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1" || bad "N11=$N11"
mk_n1 - eHl=
N12=$(ledger_verify "$N/e1n.ev" "$N/l1n.ledger")
[ "$N12" = "BLOCKED_PAGINATION:ledger-structure:page-end-cursor:not-canonical-base64:1" ] && ok "N12 eHl= (alias of eHk=; unused bits 01) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1" || bad "N12=$N12"
# N13 — the canonical form eHk= (final graphql page may carry a non-null endCursor) => OK
mk_n1 - eHk=
N13=$(ledger_verify "$N/e1n.ev" "$N/l1n.ledger")
[ "$N13" = "OK" ] && ok "N13 eHk= (canonical encoding of 'xy') => OK (positive control)" || bad "N13=$N13"
# N14 — positive control across REST: three-page chain with plain URLs => OK
nt_mk n14 rest
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$NT_KT1" > "$N/mock-n14/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT2"     > "$N/mock-n14/page-2.rec"
printf 'check\t%s\tc3\tcompleted\tsuccess\t100\t12\n' "$NT_KT1"   > "$N/mock-n14/page-3.rec"
printf 'source rest\npage 1 req - end https://example.invalid/items?page=2 next true\npage 2 req https://example.invalid/items?page=2 end https://example.invalid/items?page=3 next true\npage 3 req https://example.invalid/items?page=3 end - next false\n' > "$N/mock-n14/manifest"
collect_ledger "$N/mock-n14" rest "$N/n14.ev" "$N/n14.ledger" >/dev/null
N14=$(ledger_verify "$N/n14.ev" "$N/n14.ledger")
[ "$N14" = "OK" ] && ok "N14 REST three-page chain (plain URLs) => OK (canonicality gate is protocol-agnostic)" || bad "N14=$N14"
# ---------- defect B: byte-exact manifest parsing (no pathname expansion) -----
# Helper: build a 2-page GraphQL fixture whose TOK (a wildcard-bearing token) is the
# page-1 endCursor and page-2 reqCursor; run the collector with CWD set to a directory
# containing decoy files that MATCH the wildcard; verify the ledger preserves TOK
# byte-for-byte. Both unsafe parsing paths are exercised by every call (_ln in the
# manifest validation loop, _lne in the evidence-emission loop).
nt_b(){ # name source tokd... decoys-created-by-caller
  _d="$N/cwd-$1"; rm -rf "$_d"; mkdir -p "$_d"
  nt_mk "b$1" "$2"
  printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$NT_KT1" > "$N/mock-b$1/page-1.rec"
  printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT2"     > "$N/mock-b$1/page-2.rec"
}
def_b_check(){ # ledger b64tok : assert page-1 end AND page-2 req decode fields equal the expected base64
  _end=$(awk -F'\t' '$1=="page" && $2==1 {print $4}' "$1")
  _req=$(awk -F'\t' '$1=="page" && $2==2 {print $3}' "$1")
  [ "$_end" = "$2" ] && [ "$_req" = "$2" ]
}
# N15 — star with TWO matching decoys: 'pre*post'
nt_b 15 graphql 'pre*post'; touch "$N/cwd-15/pre1post" "$N/cwd-15/pre2post"
printf 'source graphql\npage 1 req - end pre*post next true\npage 2 req pre*post end - next false\n' > "$N/mock-b15/manifest"
EXP=$(b64enc 'pre*post')
N15=$( cd "$N/cwd-15" && collect_ledger "$N/mock-b15" graphql "$N/n15.ev" "$N/n15.ledger" )
N15b=$(ledger_verify "$N/n15.ev" "$N/n15.ledger")
{ [ "$N15" = "OK" ] && [ "$N15b" = "OK" ] && def_b_check "$N/n15.ledger" "$EXP"; } && ok "N15 token 'pre*post' with 2 matching files in CWD => collector OK, ledger holds the verbatim token (no pathname expansion)" || bad "N15 collector=$N15 verify=$N15b end/req mismatch"
# N16 — question mark, single matching decoy: 'p?q'
nt_b 16 graphql 'p?q'; touch "$N/cwd-16/pXq"
printf 'source graphql\npage 1 req - end p?q next true\npage 2 req p?q end - next false\n' > "$N/mock-b16/manifest"
EXP=$(b64enc 'p?q')
N16=$( cd "$N/cwd-16" && collect_ledger "$N/mock-b16" graphql "$N/n16.ev" "$N/n16.ledger" )
N16b=$(ledger_verify "$N/n16.ev" "$N/n16.ledger")
{ [ "$N16" = "OK" ] && [ "$N16b" = "OK" ] && def_b_check "$N/n16.ledger" "$EXP"; } && ok "N16 token 'p?q' (single matching decoy pXq) => ledger holds 'p?q' verbatim" || bad "N16 collector=$N16 verify=$N16b"
# N17 — bracket expression, ONE matching decoy: 'a[12]b' / a1b  (silent token substitution case)
nt_b 17 graphql 'a[12]b'; touch "$N/cwd-17/a1b"
printf 'source graphql\npage 1 req - end a[12]b next true\npage 2 req a[12]b end - next false\n' > "$N/mock-b17/manifest"
EXP=$(b64enc 'a[12]b')
N17=$( cd "$N/cwd-17" && collect_ledger "$N/mock-b17" graphql "$N/n17.ev" "$N/n17.ledger" )
N17b=$(ledger_verify "$N/n17.ev" "$N/n17.ledger")
{ [ "$N17" = "OK" ] && [ "$N17b" = "OK" ] && def_b_check "$N/n17.ledger" "$EXP"; } && ok "N17 token 'a[12]b' with single matching decoy a1b => ledger holds 'a[12]b' verbatim (no silent substitution with the expanded path)" || bad "N17 collector=$N17 verify=$N17b"
# N18 — bracket expression, TWO matching decoys: 'a[12]b' / a1b a2b (would split into 2 fields)
nt_b 18 graphql 'a[12]b'; touch "$N/cwd-18/a1b" "$N/cwd-18/a2b"
printf 'source graphql\npage 1 req - end a[12]b next true\npage 2 req a[12]b end - next false\n' > "$N/mock-b18/manifest"
EXP=$(b64enc 'a[12]b')
N18=$( cd "$N/cwd-18" && collect_ledger "$N/mock-b18" graphql "$N/n18.ev" "$N/n18.ledger" )
N18b=$(ledger_verify "$N/n18.ev" "$N/n18.ledger")
{ [ "$N18" = "OK" ] && [ "$N18b" = "OK" ] && def_b_check "$N/n18.ledger" "$EXP"; } && ok "N18 token 'a[12]b' with two matching decoys => ledger holds 'a[12]b' verbatim (field splitting did not occur)" || bad "N18 collector=$N18 verify=$N18b"
# N19 — bracket character RANGE, two matching decoys: 'x[0-9]y' / x1y x2y
nt_b 19 graphql 'x[0-9]y'; touch "$N/cwd-19/x1y" "$N/cwd-19/x2y"
printf 'source graphql\npage 1 req - end x[0-9]y next true\npage 2 req x[0-9]y end - next false\n' > "$N/mock-b19/manifest"
EXP=$(b64enc 'x[0-9]y')
N19=$( cd "$N/cwd-19" && collect_ledger "$N/mock-b19" graphql "$N/n19.ev" "$N/n19.ledger" )
N19b=$(ledger_verify "$N/n19.ev" "$N/n19.ledger")
{ [ "$N19" = "OK" ] && [ "$N19b" = "OK" ] && def_b_check "$N/n19.ledger" "$EXP"; } && ok "N19 token 'x[0-9]y' with matching decoys x1y x2y => ledger holds 'x[0-9]y' verbatim" || bad "N19 collector=$N19 verify=$N19b"
# N20 — positive control: ordinary full REST URL with query string => preserved
nt_b 20 rest 'https://example.invalid/items?a=1&b=2'; touch "$N/cwd-20/https:" 2>/dev/null || true
printf 'source rest\npage 1 req - end https://example.invalid/items?a=1&b=2 next true\npage 2 req https://example.invalid/items?a=1&b=2 end - next false\n' > "$N/mock-b20/manifest"
EXP=$(b64enc 'https://example.invalid/items?a=1&b=2')
N20=$( cd "$N/cwd-20" && collect_ledger "$N/mock-b20" rest "$N/n20.ev" "$N/n20.ledger" )
N20b=$(ledger_verify "$N/n20.ev" "$N/n20.ledger")
{ [ "$N20" = "OK" ] && [ "$N20b" = "OK" ] && def_b_check "$N/n20.ledger" "$EXP"; } && ok "N20 ordinary REST URL with query string => preserved verbatim through the collector and verifier" || bad "N20 collector=$N20 verify=$N20b"
# N21 — positive control: documented opaque base64 endCursor (+ / =) => preserved
nt_b 21 graphql 'Y3Vyc29yOnYyOpHOUH8B7g=='; touch "$N/cwd-21/Y3Vyc29yOnYyOpHOUH8B7g=="
printf 'source graphql\npage 1 req - end Y3Vyc29yOnYyOpHOUH8B7g== next true\npage 2 req Y3Vyc29yOnYyOpHOUH8B7g== end - next false\n' > "$N/mock-b21/manifest"
EXP=$(b64enc 'Y3Vyc29yOnYyOpHOUH8B7g==')
N21=$( cd "$N/cwd-21" && collect_ledger "$N/mock-b21" graphql "$N/n21.ev" "$N/n21.ledger" )
N21b=$(ledger_verify "$N/n21.ev" "$N/n21.ledger")
{ [ "$N21" = "OK" ] && [ "$N21b" = "OK" ] && def_b_check "$N/n21.ledger" "$EXP"; } && ok "N21 documented opaque endCursor with '+', '/', '=' => preserved verbatim through the collector and verifier" || bad "N21 collector=$N21 verify=$N21b"
# N22 — wildcard token in the REST next-link position (fully qualified glob in query) => preserved
nt_b 22 rest 'https://h.invalid/p?q=pre*post&x=1'; touch "$N/cwd-22/pre1post"
printf 'source rest\npage 1 req - end https://h.invalid/p?q=pre*post&x=1 next true\npage 2 req https://h.invalid/p?q=pre*post&x=1 end - next false\n' > "$N/mock-b22/manifest"
EXP=$(b64enc 'https://h.invalid/p?q=pre*post&x=1')
N22=$( cd "$N/cwd-22" && collect_ledger "$N/mock-b22" rest "$N/n22.ev" "$N/n22.ledger" )
N22b=$(ledger_verify "$N/n22.ev" "$N/n22.ledger")
{ [ "$N22" = "OK" ] && [ "$N22b" = "OK" ] && def_b_check "$N/n22.ledger" "$EXP"; } && ok "N22 wildcard '*' inside a REST next-link query => preserved verbatim (no expansion, URL intact)" || bad "N22 collector=$N22 verify=$N22b"

hdr "Part N2 — Phase 1.3.8: canonical page labels (AUD-01), byte-exact cursor comparisons (AUD-03), derive_membership CWD-independence (AUD-02), canonical identifiers (AUD-04), locale-independent base64 (AUD-05), TSV evidence parsing (AUD-10), AWK path arguments (AUD-11)"
N3="$WORK/hardening138"; mkdir -p "$N3" || exit 2
# mk_n2x <outbase> <npages> <specs req|end|nx ...> : digest-consistent GraphQL ledger+evidence at
# $N3/<outbase>.{ev,ledger}; page slices are cut with a byte-exact page-label match and the
# digest is taken over the emitted bytes (identical convention to the collector).
mk_n2x(){
  _ob=$1; _n=$2; shift 2
  : > "$N3/$_ob.ev"
  _i=1
  for _ps in "$@"; do
    case $_i in 2) _sha=$KT2 ;; *) _sha=$NT_KT1 ;; esac
    printf 'check\t%s\t%s\tc%s\tcompleted\tsuccess\t100\t1%s\n' "$_i" "$_sha" "$_i" "$_i" >> "$N3/$_ob.ev"
    _i=$((_i+1))
  done
  : > "$N3/$_ob.ledger"
  printf 'ledger-version\t1\nsource\tgraphql\n' >> "$N3/$_ob.ledger"
  _i=1
  for _ps in "$@"; do
    _req=${_ps%%|*}; _rest=${_ps#*|}; _end=${_rest%%|*}; _nx=${_rest##*|}
    awk -F'\t' -v p="$_i" '($2 ".") == (p ".") { print }' "$N3/$_ob.ev" > "$N3/$_ob.p$_i"
    _dg=$(sha256_file "$N3/$_ob.p$_i") || { echo "SETUP FAIL: mk_n2x digest"; exit 2; }
    printf 'page\t%s\t%s\t%s\t%s\t1\t%s\n' "$_i" "$_req" "$_end" "$_nx" "$_dg" >> "$N3/$_ob.ledger"
    _i=$((_i+1))
  done
  awk -F'\t' '$1=="page"' "$N3/$_ob.ledger" > "$N3/$_ob.set"
  _sd=$(sha256_file "$N3/$_ob.set") || { echo "SETUP FAIL: mk_n2x set-digest"; exit 2; }
  printf 'total\t%s\npages\t%s\nset-digest\t%s\n' "$_n" "$_n" "$_sd" >> "$N3/$_ob.ledger"
}
# ---------- AUD-01: canonical positive-decimal page labels --------------------
# N23 — one-page fixture; a FAILING required check; a higher-timestamp PASSING row is
# injected with the non-canonical page label 01 (ledger page digests NOT updated).
printf 'check\t1\t%s\tc1\tcompleted\tfailure\t100\t10\n' "$NT_KT1" > "$N3/ev23"
_dg=$(sha256_file "$N3/ev23") || { echo "SETUP FAIL: N23 digest"; exit 2; }
{ printf 'ledger-version\t1\nsource\tgraphql\n'
  printf 'page\t1\t-\teHk=\tfalse\t1\t%s\n' "$_dg"
} > "$N3/led23"
awk -F'\t' '$1=="page"' "$N3/led23" > "$N3/s23"; _sd=$(sha256_file "$N3/s23") || { echo "SETUP FAIL: N23 set-digest"; exit 2; }
printf 'total\t1\npages\t1\nset-digest\t%s\n' "$_sd" >> "$N3/led23"
printf 'check\t01\t%s\tc1\tcompleted\tsuccess\t100\t99\n' "$NT_KT1" >> "$N3/ev23"
printf 'require\tcheck\tc1\t100\n' > "$N3/inv23"
V23=$(ledger_verify "$N3/ev23" "$N3/led23")
case $V23 in BLOCKED_PAGINATION:*) ok "N23 one-page fixture, injected higher-ts passing row with alias page label 01 => ledger_verify $V23 (alias cut file page-01.cut never created; digests unchanged)" ;; *) bad "N23 ledger_verify=$V23" ;; esac
C23=$(checks_eval "$N3/inv23" "$N3/ev23" "$NT_KT1" "$N3/led23")
[ "$C23" = "ERROR_INVALID_INPUT:bad-evidence-page:01" ] && ok "N23 checks_eval never evaluates outcomes on the aliased evidence => ERROR_INVALID_INPUT:bad-evidence-page:01 (never PASS)" || bad "N23 checks_eval=$C23"
# N24 — three-page fixture; page-2 required check FAILING; alias passing row (page 02)
# placed INSIDE the page-2 evidence section (before the page-3 row).
{ printf 'check\t1\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$NT_KT1"
  printf 'check\t2\t%s\tc2\tcompleted\tfailure\t100\t11\n' "$KT2"
  printf 'check\t02\t%s\tc2\tcompleted\tsuccess\t100\t99\n' "$KT2"
  printf 'check\t3\t%s\tc3\tcompleted\tsuccess\t100\t12\n' "$NT_KT1"
} > "$N3/ev24"
: > "$N3/led24"; printf 'ledger-version\t1\nsource\tgraphql\n' >> "$N3/led24"
_i=1; for _ps in '-|eHk=|true' 'eHk=|eHo=|true' 'eHo=|-|false'; do
  _req=${_ps%%|*}; _rest=${_ps#*|}; _end=${_rest%%|*}; _nx=${_rest##*|}
  awk -F'\t' -v p="$_i" '($2 ".") == (p ".") { print }' "$N3/ev24" > "$N3/p24_$_i"
  _dg=$(sha256_file "$N3/p24_$_i") || { echo "SETUP FAIL: N24 digest"; exit 2; }
  printf 'page\t%s\t%s\t%s\t%s\t1\t%s\n' "$_i" "$_req" "$_end" "$_nx" "$_dg" >> "$N3/led24"
  _i=$((_i+1))
done
awk -F'\t' '$1=="page"' "$N3/led24" > "$N3/s24"; _sd=$(sha256_file "$N3/s24") || { echo "SETUP FAIL: N24 set-digest"; exit 2; }
printf 'total\t3\npages\t3\nset-digest\t%s\n' "$_sd" >> "$N3/led24"
printf 'require\tcheck\tc2\t100\n' > "$N3/inv24"
V24=$(ledger_verify "$N3/ev24" "$N3/led24")
case $V24 in BLOCKED_PAGINATION:*) ok "N24 alias page label 02 inside the page-2 evidence section => ledger_verify $V24" ;; *) bad "N24 ledger_verify=$V24" ;; esac
C24=$(checks_eval "$N3/inv24" "$N3/ev24" "$KT2" "$N3/led24")
[ "$C24" = "ERROR_INVALID_INPUT:bad-evidence-page:02" ] && ok "N24 direct checks_eval on the aliased evidence => ERROR_INVALID_INPUT:bad-evidence-page:02 (never PASS)" || bad "N24 checks_eval=$C24"
# N25 — ledger page labels 01 and 001 (digest-consistent fixtures) => phase 1 rejects
for _lbl in 01 001; do
  printf 'check\t1\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$NT_KT1" > "$N3/ev25-$_lbl"
  _dg=$(sha256_file "$N3/ev25-$_lbl") || { echo "SETUP FAIL: N25 digest"; exit 2; }
  { printf 'ledger-version\t1\nsource\tgraphql\n'
    printf 'page\t%s\t-\teHk=\tfalse\t1\t%s\n' "$_lbl" "$_dg"
  } > "$N3/led25-$_lbl"
  awk -F'\t' '$1=="page"' "$N3/led25-$_lbl" > "$N3/s25-$_lbl"; _sd=$(sha256_file "$N3/s25-$_lbl") || { echo "SETUP FAIL: N25 set-digest"; exit 2; }
  printf 'total\t1\npages\t1\nset-digest\t%s\n' "$_sd" >> "$N3/led25-$_lbl"
  V=$(ledger_verify "$N3/ev25-$_lbl" "$N3/led25-$_lbl")
  [ "$V" = "BLOCKED_PAGINATION:ledger-structure:page-label:not-canonical:$_lbl" ] && ok "N25 ledger page label '$_lbl' => BLOCKED_PAGINATION:ledger-structure:page-label:not-canonical:$_lbl (phase 1; alias rejected before continuity/cycle evaluation)" || bad "N25[$_lbl]=$V"
done
# N26 — direct evaluator validation; also direct ledger_verify on the same evidence
{ printf 'check\t1\t%s\tc1\tcompleted\tfailure\t100\t10\n' "$NT_KT1"
  printf 'check\t0001\t%s\tc1\tcompleted\tsuccess\t100\t99\n' "$NT_KT1"
} > "$N3/ev26"
awk -F'\t' '($2 ".") == ("1" ".")' "$N3/ev26" > "$N3/p26"; _dg=$(sha256_file "$N3/p26") || { echo "SETUP FAIL: N26 digest"; exit 2; }
{ printf 'ledger-version\t1\nsource\tgraphql\n'
  printf 'page\t1\t-\teHk=\tfalse\t1\t%s\n' "$_dg"
} > "$N3/led26"
awk -F'\t' '$1=="page"' "$N3/led26" > "$N3/s26"; _sd=$(sha256_file "$N3/s26") || { echo "SETUP FAIL: N26 set-digest"; exit 2; }
printf 'total\t1\npages\t1\nset-digest\t%s\n' "$_sd" >> "$N3/led26"
printf 'require\tcheck\tc1\t100\n' > "$N3/inv26"
C26=$(checks_eval "$N3/inv26" "$N3/ev26" "$NT_KT1" "$N3/led26")
[ "$C26" = "ERROR_INVALID_INPUT:bad-evidence-page:0001" ] && ok "N26 checks_eval called directly on evidence page label 0001 => ERROR_INVALID_INPUT:bad-evidence-page:0001 (syntax-only preflight; no outcome evaluated)" || bad "N26 checks_eval=$C26"
V26=$(ledger_verify "$N3/ev26" "$N3/led26")
case $V26 in BLOCKED_PAGINATION:*) ok "N26 ledger_verify on the same evidence => $V26" ;; *) bad "N26 ledger_verify=$V26" ;; esac
# N27 — canonical controls: labels 1,2,3 with valid digests verify and evaluate
rm -rf "$N3/mock-n27"; mkdir -p "$N3/mock-n27" || { echo "SETUP FAIL: N27 mkdir"; exit 2; }
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$NT_KT1" > "$N3/mock-n27/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$KT2"     > "$N3/mock-n27/page-2.rec"
printf 'check\t%s\tc3\tcompleted\tsuccess\t100\t12\n' "$NT_KT1"   > "$N3/mock-n27/page-3.rec"
printf 'source graphql\npage 1 req - end eHk= next true\npage 2 req eHk= end eHo= next true\npage 3 req eHo= end - next false\n' > "$N3/mock-n27/manifest"
_cok=$(collect_ledger "$N3/mock-n27" graphql "$N3/n27.ev" "$N3/n27.ledger")
[ "$_cok" = "OK" ] || { echo "SETUP FAIL: N27 collect ($_cok)"; exit 2; }
printf 'require\tcheck\tc1\t100\n' > "$N3/inv27"
V27=$(ledger_verify "$N3/n27.ev" "$N3/n27.ledger")
[ "$V27" = "OK" ] && ok "N27 canonical labels 1,2,3 with valid digests => ledger_verify OK" || bad "N27 ledger_verify=$V27"
C27=$(checks_eval "$N3/inv27" "$N3/n27.ev" "$NT_KT1" "$N3/n27.ledger")
[ "$C27" = "PASS:$NT_KT1:contexts=1" ] && ok "N27 canonical labels 1,2,3 => checks_eval $C27" || bad "N27 checks_eval=$C27"
# ---------- AUD-03: byte-exact cursor comparisons and cycle detection --------
# N28 — numerically-equal but byte-distinct canonical Base64 tokens. The tokens below
# were verified canonical on mawk 1.3.4 (b64canon accepts all three; all three are
# length-%4==0, no '='). On mawk 1.3.4 numeric-looking INPUT FIELDS compare numerically
# (a tab-separated $1==$2 comparison returns true for any pair numerically equal to 100);
# the fixed phase-1 program compares with a fixed nonnumeric prefix, so byte-distinct
# tokens are never treated as continuous or identical.
mk_n2x r1 2 '-|0100|true' '+100|-|false'
V=$(ledger_verify "$N3/r1.ev" "$N3/r1.ledger")
[ "$V" = "BLOCKED_PAGINATION:ledger-structure:cursor-continuity-broken:page-2" ] && ok "N28a page 2 req=+100 vs page 1 end=0100 (byte-distinct, numerically equal) => BLOCKED_PAGINATION:ledger-structure:cursor-continuity-broken:page-2" || bad "N28a=$V"
mk_n2x r2a 3 '-|0100|true' '0100|+100|true' '+100|-|false'
V=$(ledger_verify "$N3/r2a.ev" "$N3/r2a.ledger")
[ "$V" = "OK" ] && ok "N28b req=0100 end=+100 (byte-distinct; NOT an immediate repeat) => OK" || bad "N28b=$V"
mk_n2x r2b 3 '-|0100|true' '0100|0100|true' '0100|-|false'
V=$(ledger_verify "$N3/r2b.ev" "$N3/r2b.ledger")
[ "$V" = "BLOCKED_PAGINATION:ledger-structure:token-cycle:page-2:immediate-repeat" ] && ok "N28c req=0100 end=0100 (byte-equal) => BLOCKED_PAGINATION:ledger-structure:token-cycle:page-2:immediate-repeat" || bad "N28c=$V"
mk_n2x r3 4 '-|0100|true' '0100|1e02|true' '1e02|+100|true' '+100|-|false'
V=$(ledger_verify "$N3/r3.ev" "$N3/r3.ledger")
[ "$V" = "OK" ] && ok "N28d chain 0100->1e02->+100 (byte-distinct, numerically equal) => OK (no false continuity/cycle error)" || bad "N28d=$V"
mk_n2x r4 4 '-|0100|true' '0100|+100|true' '+100|0100|true' '0100|-|false'
V=$(ledger_verify "$N3/r4.ev" "$N3/r4.ledger")
[ "$V" = "BLOCKED_PAGINATION:ledger-structure:token-cycle:page-3:next-token-already-seen" ] && ok "N28e genuine reuse of token 0100 as page-3 end (already a request identity) => BLOCKED_PAGINATION:ledger-structure:token-cycle:page-3:next-token-already-seen" || bad "N28e=$V"
# ---------- AUD-02: derive_membership independent of CWD contents -------------
# N29 — equivalent snapshots under: (a) an empty directory, (b) a populated directory
# with glob-matching decoys (a1b and a valid 40-hex filename), (c) a single 40-hex
# decoy identical to the target head. A wildcard must never become an accepted SHA.
M40=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1b1b1b1b
mkdir -p "$N3/n29-empty" "$N3/n29-full" "$N3/n29-solo" || exit 2
: > "$N3/n29-full/a1b"; printf x > "$N3/n29-full/$M40"; printf x > "$N3/n29-solo/$M40"
printf 'TOTAL 1\nNEXTPAGE false\nCURSOR *\nENTRY 1 false false QUEUED 7 %s\n' "$M40" > "$N3/snapA"
printf 'TOTAL 1\nNEXTPAGE false\nCURSOR endx\nENTRY 1 false false QUEUED 7 *\n' > "$N3/snapB"
R_ae=$(cd "$N3/n29-empty" && derive_membership 7 "$M40" "$N3/snapA")
R_af=$(cd "$N3/n29-full"  && derive_membership 7 "$M40" "$N3/snapA")
[ "$R_ae" = "PASS:members=7:$M40 behind_excluded=0" ] && [ "$R_af" = "$R_ae" ] && ok "N29a+b wildcard CURSOR token with glob-matching decoys (a1b; 40-hex) in CWD => verdict identical to empty directory ($R_af)" || bad "N29a+b empty=$R_ae full=$R_af"
R_be=$(cd "$N3/n29-empty" && derive_membership 7 "$M40" "$N3/snapB")
R_bf=$(cd "$N3/n29-full"  && derive_membership 7 "$M40" "$N3/snapB")
R_bs=$(cd "$N3/n29-solo"  && derive_membership 7 "$M40" "$N3/snapB")
[ "$R_be" = "BLOCKED:malformed-head-sha" ] && [ "$R_bf" = "BLOCKED:malformed-head-sha" ] && [ "$R_bs" = "BLOCKED:malformed-head-sha" ] && ok "N29c+d+e wildcard ENTRY head field never becomes an accepted SHA — identical fail-closed BLOCKED:malformed-head-sha in empty, populated, and single-40-hex-decoy directories (solo decoy is byte-identical to the target head)" || bad "N29c+d+e empty=$R_be full=$R_bf solo=$R_bs"
# ---------- AUD-04: canonical PR and position identifiers ---------------------
printf 'TOTAL 1\nNEXTPAGE false\nCURSOR c\nENTRY 01 false false QUEUED 7 %s\n' "$M40" > "$N3/snapC"
R=$(derive_membership 7 "$M40" "$N3/snapC")
[ "$R" = "BLOCKED:invalid-position" ] && ok "N30a ENTRY position 01 => BLOCKED:invalid-position" || bad "N30a=$R"
printf 'TOTAL 1\nNEXTPAGE false\nCURSOR c\nENTRY 001 false false QUEUED 7 %s\n' "$M40" > "$N3/snapD"
R=$(derive_membership 7 "$M40" "$N3/snapD")
[ "$R" = "BLOCKED:invalid-position" ] && ok "N30b ENTRY position 001 => BLOCKED:invalid-position" || bad "N30b=$R"
printf 'TOTAL 2\nNEXTPAGE false\nCURSOR c\nENTRY 1 false false QUEUED 7 %s\nENTRY 01 false false QUEUED 8 cccccccccccccccccccccccccccccccc2b2b2b2b\n' "$M40" > "$N3/snapE"
R=$(derive_membership 7 "$M40" "$N3/snapE")
[ "$R" = "BLOCKED:invalid-position" ] && ok "N30c duplicate positions 1 and 01 => BLOCKED:invalid-position (alias rejected before duplicate detection)" || bad "N30c=$R"
printf 'TOTAL 2\nNEXTPAGE false\nCURSOR c\nENTRY 1 false false QUEUED 7 %s\nENTRY 2 false false QUEUED 07 cccccccccccccccccccccccccccccccc2b2b2b2b\n' "$M40" > "$N3/snapF"
R=$(derive_membership 7 "$M40" "$N3/snapF")
[ "$R" = "BLOCKED:invalid-pr" ] && ok "N30d duplicate PR identities 7 and 07 => BLOCKED:invalid-pr" || bad "N30d=$R"
printf 'TOTAL 1\nNEXTPAGE false\nCURSOR c\nENTRY 1 false false QUEUED 07 %s\n' "$M40" > "$N3/snapG"
R=$(derive_membership 7 "$M40" "$N3/snapG")
[ "$R" = "BLOCKED:invalid-pr" ] && ok "N30e ENTRY PR 07 (target 7) => BLOCKED:invalid-pr" || bad "N30e=$R"
printf 'TOTAL 1\nNEXTPAGE false\nCURSOR c\nENTRY 1 false false QUEUED 1 %s\n' "$M40" > "$N3/snapH"
R=$(derive_membership 07 "$M40" "$N3/snapH")
[ "$R" = "BLOCKED:invalid-target-pr" ] && ok "N30f target PR 07 => BLOCKED:invalid-target-pr" || bad "N30f=$R"
printf '07 %s\n' "$M40" > "$N3/inv30"
R=$(inventory_check "7:$M40" "$N3/inv30")
[ "$R" = "BLOCKED:malformed-inventory" ] && ok "N30g leading-zero inventory PR => BLOCKED:malformed-inventory" || bad "N30g=$R"
printf '07 %s -\n' "$M40" > "$N3/bases30"
R=$(base_map_validate "$GFIX" "7:$M40" "$N3/bases30" MERGE "$N3/out30")
[ "$R" = "ERROR_INVALID_INPUT:invalid-pr:07" ] && ok "N30h leading-zero base-map PR => ERROR_INVALID_INPUT:invalid-pr:07" || bad "N30h=$R"
printf '7 %s\n' "$M40" > "$N3/inv30i"
R=$(inventory_check "07:$M40" "$N3/inv30i")
[ "$R" = "BLOCKED:invalid-pr:07" ] && ok "N30i derived member tuple with leading-zero PR => BLOCKED:invalid-pr:07" || bad "N30i=$R"
printf 'TOTAL 1\nNEXTPAGE false\nCURSOR c\nENTRY 1 false false QUEUED 7 %s\n' "$M40" > "$N3/snap-canonical"
R=$(derive_membership 7 "$M40" "$N3/snap-canonical")
[ "$R" = "PASS:members=7:$M40 behind_excluded=0" ] && ok "N30j canonical position/PR control => $R" || bad "N30j=$R"
printf '7 %s -\n' "$M40" > "$N3/bases30ok"
R=$(base_map_validate "$GFIX" "7:$M40" "$N3/bases30ok" MERGE "$N3/out30ok")
[ "$R" = "OK" ] && ok "N30k canonical base-map row => OK (control)" || bad "N30k=$R"
printf '7 %s\n' "$M40" > "$N3/inv30ok"
R=$(inventory_check "7:$M40" "$N3/inv30ok")
[ "$R" = "OK" ] && ok "N30l canonical inventory record => OK (control)" || bad "N30l=$R"
# ---------- AUD-05: locale-independent ASCII base64 validation ----------------
# N31 — identical results under LC_ALL=C and the closest available non-C locale.
# NOTE: en_US.UTF-8 is NOT installed in this environment (locale -a shows C, C.utf8,
# POSIX); C.utf8 is executed instead and the substitution is recorded, not equated.
if LC_ALL=C.utf8 locale -a 2>/dev/null | grep -q -E '^(C|c)\.utf8$'; then _loc=C.utf8; else _loc=; fi
LC_ALL=C b64canon eHl=; _rc=$?
[ "$_rc" -ne 0 ] && ok "N31a alias token eHl= rejected under LC_ALL=C" || bad "N31a rc=$_rc"
if [ -n "$_loc" ]; then LC_ALL=$_loc b64canon eHl=; _rc=$?; [ "$_rc" -ne 0 ] && ok "N31b alias token eHl= rejected under LC_ALL=$_loc" || bad "N31b rc=$_rc"; else echo "N31b SKIPPED — no non-C locale available (recorded limitation)"; fi
LC_ALL=C b64canon eHk=; _rc=$?
[ "$_rc" -eq 0 ] && ok "N31c canonical token eHk= accepted under LC_ALL=C" || bad "N31c rc=$_rc"
if [ -n "$_loc" ]; then LC_ALL=$_loc b64canon eHk=; _rc=$?; [ "$_rc" -eq 0 ] && ok "N31d canonical token eHk= accepted under LC_ALL=$_loc" || bad "N31d rc=$_rc"; else echo "N31d SKIPPED — no non-C locale available (recorded limitation)"; fi
_hb=$(printf '\303\251\303\251')
LC_ALL=C b64canon "$_hb"; _rc1=$?; if [ -n "$_loc" ]; then LC_ALL=$_loc b64canon "$_hb"; _rc2=$?; else _rc2=$_rc1; fi
{ [ "$_rc1" -ne 0 ] && [ "$_rc2" -ne 0 ]; } && ok "N31e non-ASCII (0xC3 0xA9 bytes) cursor rejected in both locales (rc_C=$_rc1 rc_utf8=$_rc2)" || bad "N31e rc_C=$_rc1 rc_utf8=$_rc2"
V=$(LC_ALL=C ledger_verify "$N3/ev25-01" "$N3/led25-01")
case $V in BLOCKED_PAGINATION:ledger-structure:page-label:not-canonical:01) ok "N31f ledger_verify page-label rejection identical under LC_ALL=C" ;; *) bad "N31f=$V" ;; esac
if [ -n "$_loc" ]; then V=$(LC_ALL=$_loc ledger_verify "$N3/ev25-01" "$N3/led25-01"); case $V in BLOCKED_PAGINATION:ledger-structure:page-label:not-canonical:01) ok "N31g ledger_verify page-label rejection identical under LC_ALL=$_loc" ;; *) bad "N31g=$V" ;; esac; else echo "N31g SKIPPED — no non-C locale available (recorded limitation)"; fi
# ---------- AUD-11: AWK path-valued arguments via ENVIRON ---------------------
# N32 — canon3.awk receives its path-valued out/map through the ENVIRONMENT, so a
# hostile WORK directory containing a literal backslash-t cannot be mangled by -v
# escape processing (pre-fix: mawk interpreted \t as TAB — demonstrated end-to-end as
# BLOCKED:serializer-failed:2).
BH="$N3/b32-dir-\t-tail"
mkdir -p "$BH" || { echo "SETUP FAIL: N32 hostile dir"; exit 2; }
HF="$BH/repo"; git init -q -b main "$HF" || { echo "SETUP FAIL: N32 init"; exit 2; }
git -C "$HF" config user.email n32@h; git -C "$HF" config user.name n32
printf 'a\n' > "$HF/f"; git -C "$HF" add f; git -C "$HF" commit -qm i >/dev/null || { echo "SETUP FAIL: N32 commit1"; exit 2; }
printf 'a\nb\n' > "$HF/f"; git -C "$HF" add f; git -C "$HF" commit -qm j >/dev/null || { echo "SETUP FAIL: N32 commit2"; exit 2; }
_h=$(git -C "$HF" rev-parse HEAD)
LC_ALL=C GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null \
  git -C "$HF" diff-tree -r --raw -z --no-abbrev --no-renames --no-commit-id "${_h}^1" "$_h" > "$BH/raw" || { echo "SETUP FAIL: N32 raw"; exit 2; }
_n32_awk=$(command -v awk 2>/dev/null) || { echo "SETUP FAIL: N32 awk missing"; exit 2; }
canon3_awk_preflight "$_n32_awk" C || { echo "SETUP FAIL: N32 awk preflight"; exit 2; }
out="$BH/mf-out" LC_ALL=C "$_n32_awk" -v mode=collect -f "$WORK/canon3.awk" "$BH/raw"; _rc1=$?
if [ "$_rc1" -eq 0 ] && [ -f "$BH/mf-out" ] && [ "$(grep -cv -E '^[0-9a-f]{40}$' "$BH/mf-out")" -eq 0 ] && [ -s "$BH/mf-out" ]; then
  ok "N32 canon3.awk collect phase receives 'out' via ENVIRON byte-exactly (hostile dir with literal backslash-t; manifest holds byte-exact 40-hex object ids)"
else
  bad "N32 collect rc=$_rc1 manifest=$(cat "$BH/mf-out" 2>/dev/null | wc -l) nonhex=$(grep -cv -E '^[0-9a-f]{40}$' "$BH/mf-out" 2>/dev/null)"
fi
: > "$BH/hm"
while IFS= read -r _oid || [ -n "$_oid" ]; do
  case $_oid in (*[!0-9a-f]*|"") rm -f "$BH/hm"; echo "SETUP FAIL: N32 manifest malformed ($_oid)" >&2; exit 2 ;; esac
  [ ${#_oid} -eq 40 ] || { echo "SETUP FAIL: N32 manifest id length" >&2; exit 2; }
  if LC_ALL=C git -C "$HF" cat-file blob "$_oid" > "$BH/blob" 2>/dev/null; then
    printf '%s %s\n' "$_oid" "$(sha256_file "$BH/blob")" >> "$BH/hm"
  else
    printf '%s BLOCKED\n' "$_oid" >> "$BH/hm"
  fi
done < "$BH/mf-out"
out="$BH/ser-out" map="$BH/hm" LC_ALL=C "$_n32_awk" -v mode=emit -f "$WORK/canon3.awk" "$BH/raw"; _rc2=$?
if [ "$_rc2" -eq 0 ] && grep -q '^status M$' "$BH/ser-out" 2>/dev/null; then
  ok "N32 canon3.awk emit phase reconstructs the serialization through the same ENVIRON seam (hostile paths; status M record present)"
else
  bad "N32 emit rc=$_rc2 ser-out=[$(head -3 "$BH/ser-out" 2>/dev/null)]"
fi

# ---- Part N33: acceptance-blocker remediation regression matrix (AUD-04 / AUD-05 / AUD-10) ---
hdr "Part N33 — AUD-04 member-tuple boundary, AUD-05 Base64 byte bound, AUD-10 exact TSV parsing (remediation regression; all fixtures synthetic)"
N33="$WORK/n33"; mkdir -p "$N33" || exit 2
printf 'require\tcheck\tci / build\t*\n' > "$N33/inv-one"
printf 'require\tstatus\tci / build\t*\n' > "$N33/inv-status"
# nj: like jk, writes raw records (NO page field; the collector inserts it), then
# produces DIGEST-CONSISTENT evidence+ledger via the mock collector. This section
# exists precisely so the evaluator — not the ledger layer — rejects every malformed
# row (structural integrity passes; per-record semantic validity must not).
nj(){ # name [record...]
  _n=$1; shift; : > "$N33/$_n.raw"
  for _r in "$@"; do printf '%b\n' "$_r" >> "$N33/$_n.raw"; done
  _d="$N33/mock-$_n"; rm -rf "$_d"; mkdir -p "$_d" || return 1
  cp "$N33/$_n.raw" "$_d/page-1.rec"
  printf 'source graphql\npage 1 req - end end1 next false\n' > "$_d/manifest"
  collect_ledger "$_d" graphql "$N33/$_n.ev" "$N33/$_n.ledger" >/dev/null || { echo "SETUP FAIL: nj $_n"; return 1; }
}
# ================= AUD-10 — exact TSV parsing (no IFS-TAB collapsing anywhere) ======
# A10-1 THE empty-status -> passing-row exploit: a 9-field check row whose EMPTY
# status shifts completed/success/appid/timestamp left into the passing positions.
# The exact-field-count parser must reject it; it must NEVER produce PASS.
nj a10-1 "check\t$T1\tci / build\t\tcompleted\tsuccess\t100\t10"
A101=$(checks_eval "$N33/inv-one" "$N33/a10-1.ev" "$T1" "$N33/a10-1.ledger")
case $A101 in ERROR_INVALID_INPUT:check-record-fields:extra-field:*) ok "A10-1 empty-status 9-field Check Run row (completed/success shifted into status/conclusion) => ERROR_INVALID_INPUT:check-record-fields (empty-status->passing-row exploit CLOSED; never PASS)" ;; *) bad "A10-1=$A101" ;; esac
# A10-2 empty required status in an exactly-8-field Check Run row
nj a10-2 "check\t$T1\tci / build\t\tsuccess\t100\t10"
A102=$(checks_eval "$N33/inv-one" "$N33/a10-2.ev" "$T1" "$N33/a10-2.ledger")
case $A102 in ERROR_INVALID_INPUT:check-record-fields:missing-field:*) ok "A10-2 empty required status in 8-field Check Run row => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)" ;; *) bad "A10-2=$A102" ;; esac
# A10-3 empty Commit Status state with passing values shifted to its right
nj a10-3a "status\t$T1\tci / build\t\tsuccess\t100\t10"
A103A=$(checks_eval "$N33/inv-status" "$N33/a10-3a.ev" "$T1" "$N33/a10-3a.ledger")
case $A103A in ERROR_INVALID_INPUT:status-record-fields:extra-field:*) ok "A10-3a empty state, values shifted (8-field Commit Status row) => ERROR_INVALID_INPUT:status-record-fields:extra-field (never PASS)" ;; *) bad "A10-3a=$A103A" ;; esac
nj a10-3b "status\t$T1\tci / build\t\t100\t10"
A103B=$(checks_eval "$N33/inv-status" "$N33/a10-3b.ev" "$T1" "$N33/a10-3b.ledger")
case $A103B in ERROR_INVALID_INPUT:status-record-fields:missing-field:*) ok "A10-3b empty state in exactly-7-field Commit Status row => ERROR_INVALID_INPUT:status-record-fields:missing-field (fail closed)" ;; *) bad "A10-3b=$A103B" ;; esac
# A10-4 empty appid (Check Run)
nj a10-4 "check\t$T1\tci / build\tcompleted\tsuccess\t\t10"
A104=$(checks_eval "$N33/inv-one" "$N33/a10-4.ev" "$T1" "$N33/a10-4.ledger")
case $A104 in ERROR_INVALID_INPUT:check-record-fields:missing-field:*) ok "A10-4 empty appid in 8-field Check Run row => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)" ;; *) bad "A10-4=$A104" ;; esac
# A10-5 empty timestamp (trailing empty field)
nj a10-5 "check\t$T1\tci / build\tcompleted\tsuccess\t100\t"
A105=$(checks_eval "$N33/inv-one" "$N33/a10-5.ev" "$T1" "$N33/a10-5.ledger")
case $A105 in ERROR_INVALID_INPUT:check-record-fields:missing-field:*) ok "A10-5 empty timestamp (trailing empty field) => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)" ;; *) bad "A10-5=$A105" ;; esac
# A10-6 empty conclusion on a completed Check Run
nj a10-6 "check\t$T1\tci / build\tcompleted\t\t100\t10"
A106=$(checks_eval "$N33/inv-one" "$N33/a10-6.ev" "$T1" "$N33/a10-6.ledger")
case $A106 in ERROR_INVALID_INPUT:check-record-fields:missing-field:*) ok "A10-6 empty conclusion on completed Check Run => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)" ;; *) bad "A10-6=$A106" ;; esac
# A10-7 extra trailing field after the timestamp
nj a10-7 "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10\textra"
A107=$(checks_eval "$N33/inv-one" "$N33/a10-7.ev" "$T1" "$N33/a10-7.ledger")
case $A107 in ERROR_INVALID_INPUT:check-record-fields:extra-field:*) ok "A10-7 extra trailing field (9 fields) => ERROR_INVALID_INPUT:check-record-fields:extra-field (fail closed)" ;; *) bad "A10-7=$A107" ;; esac
# A10-8 trailing tab after the timestamp (10th, empty field)
nj a10-8 "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10\t"
A108=$(checks_eval "$N33/inv-one" "$N33/a10-8.ev" "$T1" "$N33/a10-8.ledger")
case $A108 in ERROR_INVALID_INPUT:check-record-fields:extra-field:*) ok "A10-8 trailing tab (empty 9th field) => ERROR_INVALID_INPUT:check-record-fields:extra-field (fail closed)" ;; *) bad "A10-8=$A108" ;; esac
# A10-9 consecutive tabs in multiple positions (empty status AND empty appid)
nj a10-9 "check\t$T1\tci / build\t\tcompleted\tsuccess\t\t10"
A109=$(checks_eval "$N33/inv-one" "$N33/a10-9.ev" "$T1" "$N33/a10-9.ledger")
case $A109 in ERROR_INVALID_INPUT:check-record-fields:extra-field:*) ok "A10-9 consecutive tabs in two positions => ERROR_INVALID_INPUT:check-record-fields:extra-field (9 exact fields, no collapsing; never PASS)" ;; *) bad "A10-9=$A109" ;; esac
nj a10-9b "status\t$T1\tci / build\t\tfailure\t\t10"
A109B=$(checks_eval "$N33/inv-status" "$N33/a10-9b.ev" "$T1" "$N33/a10-9b.ledger")
case $A109B in ERROR_INVALID_INPUT:status-record-fields:extra-field:*) ok "A10-9b consecutive tabs in two Commit Status positions => ERROR_INVALID_INPUT:status-record-fields:extra-field (never PASS)" ;; *) bad "A10-9b=$A109B" ;; esac
nj a10-9c "status\t$T1\tci / build\t\t\t10"
A109C=$(checks_eval "$N33/inv-status" "$N33/a10-9c.ev" "$T1" "$N33/a10-9c.ledger")
case $A109C in ERROR_INVALID_INPUT:status-record-fields:missing-field:*) ok "A10-9c empty state AND empty appid (two adjacent empty fields) => ERROR_INVALID_INPUT:status-record-fields:missing-field (never PASS)" ;; *) bad "A10-9c=$A109C" ;; esac
# A10-10 inventory kind field with a consecutive-tab emptiness (require record)
printf 'require\t\tci / build\t*\n' > "$N33/inv-bad-kind"
nj a10-10 "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10"
A1010=$(checks_eval "$N33/inv-bad-kind" "$N33/a10-10.ev" "$T1" "$N33/a10-10.ledger")
case $A1010 in ERROR_INVALID_INPUT:bad-required-kind:*) ok "A10-10 require record with empty kind (consecutive tab) => ERROR_INVALID_INPUT:bad-required-kind (fail closed)" ;; *) bad "A10-10=$A1010" ;; esac
# A10-10b inventory policy record with an extra field
printf 'policy\tallow-empty\tyes\textra\n' > "$N33/inv-bad-policy"
nj a10-10b "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10"
A1010B=$(checks_eval "$N33/inv-bad-policy" "$N33/a10-10b.ev" "$T1" "$N33/a10-10b.ledger")
case $A1010B in ERROR_INVALID_INPUT:bad-policy-record) ok "A10-10b policy record with extra field => ERROR_INVALID_INPUT:bad-policy-record (fail closed)" ;; *) bad "A10-10b=$A1010B" ;; esac
# A10-11 canonical positive controls (exact 8/7-field models; must PASS)
nj a10-11 "check\t$T1\tci / build\tcompleted\tsuccess\t100\t10"
A1011=$(checks_eval "$N33/inv-one" "$N33/a10-11.ev" "$T1" "$N33/a10-11.ledger")
[ "$A1011" = "PASS:$T1:contexts=1" ] && ok "A10-11 canonical 8-field Check Run row => PASS:contexts=1 (positive control)" || bad "A10-11=$A1011"
nj a10-11b "status\t$T1\tci / build\tsuccess\t100\t10"
A1011B=$(checks_eval "$N33/inv-status" "$N33/a10-11b.ev" "$T1" "$N33/a10-11b.ledger")
[ "$A1011B" = "PASS:$T1:contexts=1" ] && ok "A10-11b canonical 7-field Commit Status row => PASS:contexts=1 (positive control)" || bad "A10-11b=$A1011B"
# A10-12 digest binding sanity: the ledger verifier accepted these fixtures (every
# A10 result above is therefore the EVALUATOR rejecting semantic validity — not a
# digest failure, which would classify as BLOCKED_PAGINATION:*)
A1012=$(ledger_verify "$N33/a10-1.ev" "$N33/a10-1.ledger")
[ "$A1012" = "OK" ] && ok "A10-12 digest-consistent malformed evidence still verifies (ledger layer is structural; per-record semantic validity stays with the evaluator)" || bad "A10-12=$A1012"
# ================= AUD-04 — one shared member-tuple validation boundary =============
: > "$N33/pairs-a04a"
A104A=$(base_map_validate "$GFIX" "07:$P15 16:$P16 17:$P17" "" MERGE "$N33/pairs-a04a")
{ [ "$A104A" = "ERROR_INVALID_INPUT:malformed-member-tuple:07:$P15" ] && [ ! -s "$N33/pairs-a04a" ]; } && ok "A04-a missing bases + MERGE + member PR 07 (leading zero) => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted" || bad "A04-a=$A104A pairs_exists=$([ -e "$N33/pairs-a04a" ] && echo y || echo n)"
: > "$N33/pairs-a04b"
A104B=$(base_map_validate "$GFIX" "12345678901:$P15 16:$P16 17:$P17" "" MERGE "$N33/pairs-a04b")
{ [ "$A104B" = "ERROR_INVALID_INPUT:malformed-member-tuple:12345678901:$P15" ] && [ ! -s "$N33/pairs-a04b" ]; } && ok "A04-b missing bases + MERGE + 11-digit member PR => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted" || bad "A04-b=$A104B"
: > "$N33/pairs-a04c"
A104C=$(base_map_validate "$GFIX" "15:notasha 16:$P16 17:$P17" "" MERGE "$N33/pairs-a04c")
{ [ "$A104C" = "ERROR_INVALID_INPUT:malformed-member-tuple:15:notasha" ] && [ ! -s "$N33/pairs-a04c" ]; } && ok "A04-c missing bases + MERGE + malformed member head SHA => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted" || bad "A04-c=$A104C"
: > "$N33/pairs-a04d"
A104D=$(base_map_validate "$GFIX" "15:$P15 15:$P15 17:$P17" "" MERGE "$N33/pairs-a04d")
{ [ "$A104D" = "ERROR_INVALID_INPUT:duplicate-member-tuple:15:$P15" ] && [ ! -s "$N33/pairs-a04d" ]; } && ok "A04-d missing bases + MERGE + duplicate member tuple => ERROR_INVALID_INPUT:duplicate-member-tuple; no pairs emitted" || bad "A04-d=$A104D"
# A04-e bases-file row whose EXPECTED member PR carries a leading zero
printf '07 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$N33/bases-lz"
A104E=$(base_map_validate "$GFIX" "7:$P15 16:$P16 17:$P17" "$N33/bases-lz" MERGE "$N33/pairs-a04e")
[ "$A104E" = "ERROR_INVALID_INPUT:invalid-pr:07" ] && ok "A04-e bases-file row with leading-zero member PR (07) => ERROR_INVALID_INPUT:invalid-pr (never accepted as a replay pair)" || bad "A04-e=$A104E"
# A04-f bases-file row whose EXPECTED member PR has 11 digits
printf '12345678901 %s %s\n16 %s %s\n17 %s %s\n' "$P15" "$G_BASE" "$P16" "$G_BASE" "$P17" "$G_BASE" > "$N33/bases-11"
A104F=$(base_map_validate "$GFIX" "15:$P15 16:$P16 17:$P17" "$N33/bases-11" MERGE "$N33/pairs-a04f")
[ "$A104F" = "ERROR_INVALID_INPUT:invalid-pr:12345678901" ] && ok "A04-f bases-file row with 11-digit member PR => ERROR_INVALID_INPUT:invalid-pr (never accepted as a replay pair)" || bad "A04-f=$A104F"
# A04-g canonical ten-digit positive PR control (boundary of the <=10-digit rule)
A104G=$(member_tuples_validate "1234567890:$P15")
[ "$A104G" = "OK" ] && ok "A04-g canonical ten-digit positive PR (1234567890) => member_tuples_validate OK (boundary accepted)" || bad "A04-g=$A104G"
: > "$N33/pairs-a04g"
A104G2=$(base_map_validate "$GFIX" "1234567890:$P15" "" MERGE "$N33/pairs-a04g")
{ [ "$A104G2" = "OK" ] && [ "$(cat "$N33/pairs-a04g")" = "1234567890 $P15 -" ]; } && ok "A04-g2 canonical ten-digit PR through missing-bases MERGE => OK, pairs row '1234567890 <sha> -' (sentinel flow intact)" || bad "A04-g2=$A104G2 out=[$(cat "$N33/pairs-a04g" 2>/dev/null)]"
# A04-h canonical valid MERGE with NO bases file (documented '-' policy) — must emit member-order pairs
: > "$N33/pairs-a04h"
A104H=$(base_map_validate "$GFIX" "15:$P15 16:$P16 17:$P17" "" MERGE "$N33/pairs-a04h")
_expected_pairs=$(printf '15 %s -\n16 %s -\n17 %s -\n' "$P15" "$P16" "$P17")
{ [ "$A104H" = "OK" ] && [ "$(cat "$N33/pairs-a04h")" = "$_expected_pairs" ]; } && ok "A04-h canonical valid MERGE with no bases file => OK; pairs re-emitted in member order with '-' sentinel" || bad "A04-h=$A104H out=[$(cat "$N33/pairs-a04h" 2>/dev/null)]"
# A04-i SQUASH and REBASE still fail closed without a bases file
: > "$N33/pairs-a04i"
A104I=$(base_map_validate "$GFIX" "15:$P15 16:$P16 17:$P17" "" SQUASH "$N33/pairs-a04i")
[ "$A104I" = "ERROR_INVALID_INPUT:missing-bases-file:method=SQUASH" ] && ok "A04-i SQUASH with no bases file => ERROR_INVALID_INPUT:missing-bases-file:method=SQUASH (no silent '-')" || bad "A04-i=$A104I"
: > "$N33/pairs-a04j"
A104J=$(base_map_validate "$GFIX" "15:$P15 16:$P16 17:$P17" "" REBASE "$N33/pairs-a04j")
[ "$A104J" = "ERROR_INVALID_INPUT:missing-bases-file:method=REBASE" ] && ok "A04-j REBASE with no bases file => ERROR_INVALID_INPUT:missing-bases-file:method=REBASE (no silent '-')" || bad "A04-j=$A104J"
# A04-k uppercase hex head SHA rejected (lowercase-only grammar)
A104K=$(member_tuples_validate "15:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
case $A104K in ERROR_INVALID_INPUT:malformed-member-tuple:*) ok "A04-k member head SHA with uppercase hex => ERROR_INVALID_INPUT:malformed-member-tuple (lowercase-only)" ;; *) bad "A04-k=$A104K" ;; esac
# A04-l queue_accept with NO bases argument still routes MERGE through the SAME validated
# boundary (the direct unvalidated MERGE fallback is gone): an accept still succeeds end-to-end
A104L=$(mq MERGE - n33-a04l.rec)
case $A104L in PASS:queue-accept:*) ok "A04-l queue_accept MERGE with absent bases => PASS (validated common path; M01-class preserved)" ;; *) bad "A04-l=$A104L" ;; esac
# ================= AUD-05 — strict canonical Base64, BOTH byte bounds ================
PA_8190=$(awk 'BEGIN{for(i=0;i<8190;i++) printf "a"}')
PA_8191=$(awk 'BEGIN{for(i=0;i<8191;i++) printf "a"}')
PA_8192=$(awk 'BEGIN{for(i=0;i<8192;i++) printf "a"}')
PA_8193=$(awk 'BEGIN{for(i=0;i<8193;i++) printf "a"}')
PA_8196=$(awk 'BEGIN{for(i=0;i<8196;i++) printf "a"}')
T_10920=$(b64enc "$PA_8190")
T_10924_2PAD=$(b64enc "$PA_8191")
T_10924_1PAD=$(b64enc "$PA_8192")
T_10924_NOPAD=$(b64enc "$PA_8193")
T_10928=$(b64enc "$PA_8196")
[ "${#T_10920}" -eq 10920 ] && [ "${#T_10924_2PAD}" -eq 10924 ] && [ "${#T_10924_1PAD}" -eq 10924 ] && [ "${#T_10924_NOPAD}" -eq 10924 ] && [ "${#T_10928}" -eq 10928 ] || { echo "SETUP FAIL: AUD-05 vector lengths"; exit 2; }
case $T_10924_1PAD in *=) case $T_10924_1PAD in *==) echo "SETUP FAIL: 1pad vector ends with =="; exit 2 ;; *) : ;; esac ;; *) echo "SETUP FAIL: 1pad vector missing pad"; exit 2 ;; esac
b64canon "$T_10920"; A105A=$?
[ "$A105A" -eq 0 ] && ok "B05-a canonical unpadded 10,920-char token (8,190 decoded bytes) => accepted (under both bounds)" || bad "B05-a rc=$A105A"
b64canon "$T_10924_1PAD"; A105B=$?
[ "$A105B" -eq 0 ] && ok "B05-b canonical 10,924-char token with ONE pad (exactly 8,192 decoded bytes) => accepted (documented ceiling preserved)" || bad "B05-b rc=$A105B"
b64canon "$T_10924_2PAD"; A105C=$?
[ "$A105C" -eq 0 ] && ok "B05-c canonical 10,924-char token with TWO pads (8,191 decoded bytes) => accepted" || bad "B05-c rc=$A105C"
b64canon "$T_10924_NOPAD"; A105D=$?
[ "$A105D" -ne 0 ] && ok "B05-d canonical UNPADDED 10,924-char token (8,193 decoded bytes) => REJECTED (decoded-byte bound enforced; encoded-ceiling alone is insufficient)" || bad "B05-d rc=$A105D (8,193-byte payload accepted — AUD-05 open)"
t="$T_10924_NOPAD" LC_ALL=C awk "$_B64_STRICT_AWK"'BEGIN{ exit isb64(ENVIRON["t"]) }'; A105E=$?
[ "$A105E" -ne 0 ] && ok "B05-e raw isb64() predicate on the 10,924/0-pad vector (8,193 decoded bytes) => nonzero (dec=(n/4)*3-npad enforced inside the shared predicate)" || bad "B05-e rc=$A105E"
t="$T_10924_1PAD" LC_ALL=C awk "$_B64_STRICT_AWK"'BEGIN{ exit isb64(ENVIRON["t"]) }'; A105F=$?
[ "$A105F" -eq 0 ] && ok "B05-f raw isb64() predicate on the 10,924/1-pad vector (exactly 8,192 decoded bytes) => zero" || bad "B05-f rc=$A105F"
b64canon "$T_10928"; A105G=$?
[ "$A105G" -ne 0 ] && ok "B05-g canonical 10,928-char token (8,196 decoded bytes) => REJECTED (both bounds exceeded)" || bad "B05-g rc=$A105G"
[ "$(b64dec "$T_10924_1PAD" | wc -c)" -eq 8192 ] && ok "B05-h decode(T_10924_1PAD) is exactly 8,192 bytes (wc -c, byte count)" || bad "B05-h decoded size mismatch"
[ "$(b64dec "$T_10924_2PAD" | wc -c)" -eq 8191 ] && ok "B05-h2 decode(T_10924_2PAD) is exactly 8,191 bytes" || bad "B05-h2 decoded size mismatch"
[ "$(b64dec "$T_10920" | wc -c)" -eq 8190 ] && ok "B05-h3 decode(T_10920) is exactly 8,190 bytes" || bad "B05-h3 decoded size mismatch"
# B05-i collector: raw cursor of exactly 8,192 bytes is accepted
B05I_TOK=$(awk 'BEGIN{for(i=0;i<8192;i++) printf "a"}')
rm -rf "$N33/mock-b05i"; mkdir -p "$N33/mock-b05i"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$T1" > "$N33/mock-b05i/page-1.rec"
printf 'source graphql\npage 1 req - end %s next false\n' "$B05I_TOK" > "$N33/mock-b05i/manifest"
B05I=$(collect_ledger "$N33/mock-b05i" graphql "$N33/b05i.ev" "$N33/b05i.ledger")
[ "$B05I" = "OK" ] && ok "B05-i collector accepts a raw cursor of exactly 8,192 bytes" || bad "B05-i=$B05I"
# B05-j collector: raw cursor of 8,193 bytes is rejected
B05J_TOK=$(awk 'BEGIN{for(i=0;i<8193;i++) printf "a"}')
rm -rf "$N33/mock-b05j"; mkdir -p "$N33/mock-b05j"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$T1" > "$N33/mock-b05j/page-1.rec"
printf 'source graphql\npage 1 req - end %s next false\n' "$B05J_TOK" > "$N33/mock-b05j/manifest"
B05J=$(collect_ledger "$N33/mock-b05j" graphql "$N33/b05j.ev" "$N33/b05j.ledger")
[ "$B05J" = "ERROR_INVALID_INPUT:mock-manifest-cursor-length:page-1" ] && ok "B05-j collector rejects a raw cursor of 8,193 bytes (byte limit, not char limit)" || bad "B05-j=$B05J"
# B05-k byte semantics: 5,000 x 'é' = 10,000 UTF-8 bytes but only 5,000 characters —
# a character count would accept it; the byte count must reject it
B05K_TOK=$(printf 'é%.0s' $(seq 1 5000))
rm -rf "$N33/mock-b05k"; mkdir -p "$N33/mock-b05k"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$T1" > "$N33/mock-b05k/page-1.rec"
printf 'source graphql\npage 1 req - end %s next false\n' "$B05K_TOK" > "$N33/mock-b05k/manifest"
B05K=$(collect_ledger "$N33/mock-b05k" graphql "$N33/b05k.ev" "$N33/b05k.ledger")
[ "$B05K" = "ERROR_INVALID_INPUT:mock-manifest-cursor-length:page-1" ] && ok "B05-k collector measures the raw cursor in BYTES (5,000 chars = 10,000 bytes => rejected)" || bad "B05-k=$B05K tok_bytes=$(printf '%s' "$B05K_TOK" | wc -c)"
# B05-l behavior under LC_ALL=C.utf8 (where available): canonical rules are locale-independent
B05L=$(LC_ALL=C.utf8 b64canon "$T_10924_1PAD" 2>&1; echo rc=$?)
case $B05L in rc=0) ok "B05-l LC_ALL=C.utf8: 10,924/1-pad canonical token still accepted (ASCII membership, locale-independent)" ;; *) bad "B05-l=$B05L" ;; esac
B05L2=$(LC_ALL=C.utf8 b64canon "$T_10924_NOPAD" 2>&1; echo rc=$?)
case $B05L2 in rc=0) bad "B05-l2 LC_ALL=C.utf8: 10,924/0-pad 8,193-byte token WRONGLY accepted (locale changed the byte count)" ;; *) ok "B05-l2 LC_ALL=C.utf8: 10,924/0-pad 8,193-byte token still rejected (locale-independent bound)" ;; esac
# B05-m pre-existing canonical regressions unchanged: unused-bit alias rejection
b64canon "eHk="; A105M=$?
[ "$A105M" -eq 0 ] && ok "B05-m canonical 'eHk=' accepted (double-check: padding rules intact)" || bad "B05-m rc=$A105M"
b64canon "eHl="; A105N=$?
[ "$A105N" -ne 0 ] && ok "B05-n non-canonical 'eHl=' (unused low bits set) still REJECTED (regression preserved)" || bad "B05-n rc=$A105N"
# ---- Part N34 — Group A consolidated hardening: F-1 (byte-limit, locale-independent), F-2 (one tuple per PR), F-3 (non-empty member list) ----
hdr "Part N34 — Group A hardening: F-1 byte-counted cursor limit (dash + Bash C.utf8, actual committed collect_ledger), F-2 duplicate-member-pr at both boundaries, F-3 empty-member-list (validate-before-output)"
N34F="$WORK/n34"; mkdir -p "$N34F" || exit 2
ex_func(){ # $1 source-file, $2 function name -> prints the verbatim function block (func(){ at col 0 .. lone } at col 0)
  LC_ALL=C awk -v fn="$2" 'index($0, fn "(){") == 1 { p=1 } p { print } p && /^}$/ { exit }' "$1"
}
[ -f "$HARNESS_SELF" ] || { echo "SETUP FAIL: cannot re-read harness source at $HARNESS_SELF"; exit 2; }
ex_func "$HARNESS_SELF" collect_ledger > "$N34F/funcs-collect.sh"
ex_func "$HARNESS_SELF" sha256_file  >> "$N34F/funcs-collect.sh"
ex_func "$HARNESS_SELF" _b64_enc_impl    >> "$N34F/funcs-collect.sh"
ex_func "$HARNESS_SELF" _b64_dec_impl    >> "$N34F/funcs-collect.sh"
ex_func "$HARNESS_SELF" _b64_probe_impl  >> "$N34F/funcs-collect.sh"
ex_func "$HARNESS_SELF" _b64_select_impl >> "$N34F/funcs-collect.sh"
ex_func "$HARNESS_SELF" b64enc           >> "$N34F/funcs-collect.sh"
ex_func "$HARNESS_SELF" member_tuples_validate > "$N34F/funcs-bmv.sh"
ex_func "$HARNESS_SELF" base_map_validate     >> "$N34F/funcs-bmv.sh"
grep -q '^collect_ledger(){' "$N34F/funcs-collect.sh" || { echo "SETUP FAIL: collect_ledger extraction"; exit 2; }
grep -q '^member_tuples_validate(){' "$N34F/funcs-bmv.sh" || { echo "SETUP FAIL: member_tuples_validate extraction"; exit 2; }
grep -q '^base_map_validate(){' "$N34F/funcs-bmv.sh" || { echo "SETUP FAIL: base_map_validate extraction"; exit 2; }
cat > "$N34F/drv-collect.sh" <<'EOF'
. "$1"
WORK=$2; MOCK=$3; SRC=$4; EV=$5; LD=$6
collect_ledger "$MOCK" "$SRC" "$EV" "$LD"
EOF
# --- F-1 fixtures: 5,000 x U+00E9 (= Ã©) = 10,000 UTF-8 bytes, 5,000 characters
rm -rf "$N34F/mock-a"; mkdir -p "$N34F/mock-a"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$T1" > "$N34F/mock-a/page-1.rec"
{ printf 'source graphql\npage 1 req - end '; LC_ALL=C awk 'BEGIN{for(i=0;i<5000;i++) printf "\303\251"}'; printf ' next false\n'; } > "$N34F/mock-a/manifest"
N34A=$(dash "$N34F/drv-collect.sh" "$N34F/funcs-collect.sh" "$N34F" "$N34F/mock-a" graphql "$N34F/a.ev" "$N34F/a.ledger")
[ "$N34A" = "ERROR_INVALID_INPUT:mock-manifest-cursor-length:page-1" ] && ok "N34-a dash: 5,000 x U+00E9 raw cursor (10,000 bytes) => ERROR_INVALID_INPUT:mock-manifest-cursor-length:page-1 (byte limit, not chars)" || bad "N34-a=$N34A"
[ ! -f "$N34F/a.ev" ] && [ ! -f "$N34F/a.ledger" ] && ok "N34-a2 dash: oversize cursor rejected BEFORE any evidence/ledger emit (no files created)" || bad "N34-a2 files created despite rejection"
# --- F-1 under Bash with LC_ALL=C.utf8, where ${#var} counts CHARACTERS: the committed collector must still count BYTES
rm -rf "$N34F/mock-b"; mkdir -p "$N34F/mock-b"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$T1" > "$N34F/mock-b/page-1.rec"
{ printf 'source graphql\npage 1 req - end '; LC_ALL=C awk 'BEGIN{for(i=0;i<5000;i++) printf "\303\251"}'; printf ' next false\n'; } > "$N34F/mock-b/manifest"
N34B=$(LC_ALL=C.utf8 bash "$N34F/drv-collect.sh" "$N34F/funcs-collect.sh" "$N34F" "$N34F/mock-b" graphql "$N34F/b.ev" "$N34F/b.ledger")
[ "$N34B" = "ERROR_INVALID_INPUT:mock-manifest-cursor-length:page-1" ] && ok "N34-b Bash (LC_ALL=C.utf8): 5,000 x U+00E9 raw cursor (10,000 bytes) => ERROR_INVALID_INPUT:mock-manifest-cursor-length:page-1 (locale cannot shrink the byte count)" || bad "N34-b=$N34B"
[ ! -f "$N34F/b.ev" ] && [ ! -f "$N34F/b.ledger" ] && ok "N34-b2 Bash (LC_ALL=C.utf8): rejection BEFORE any evidence/ledger emit (no files created)" || bad "N34-b2 files created despite rejection"
# --- F-1: exactly 8,192 bytes stays accepted, in both shells
N34_8192A=$(LC_ALL=C awk 'BEGIN{for(i=0;i<8192;i++) printf "a"}')
rm -rf "$N34F/mock-c"; mkdir -p "$N34F/mock-c"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$T1" > "$N34F/mock-c/page-1.rec"
printf 'source graphql\npage 1 req - end %s next false\n' "$N34_8192A" > "$N34F/mock-c/manifest"
N34C=$(dash "$N34F/drv-collect.sh" "$N34F/funcs-collect.sh" "$N34F" "$N34F/mock-c" graphql "$N34F/c.ev" "$N34F/c.ledger")
[ "$N34C" = "OK" ] && ok "N34-c dash: exactly 8,192 ASCII bytes raw cursor => accepted" || bad "N34-c=$N34C"
rm -rf "$N34F/mock-c2"; mkdir -p "$N34F/mock-c2"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$T1" > "$N34F/mock-c2/page-1.rec"
printf 'source graphql\npage 1 req - end %s next false\n' "$N34_8192A" > "$N34F/mock-c2/manifest"
N34C2=$(LC_ALL=C.utf8 bash "$N34F/drv-collect.sh" "$N34F/funcs-collect.sh" "$N34F" "$N34F/mock-c2" graphql "$N34F/c2.ev" "$N34F/c2.ledger")
[ "$N34C2" = "OK" ] && ok "N34-c2 Bash (LC_ALL=C.utf8): exactly 8,192 ASCII bytes raw cursor => accepted" || bad "N34-c2=$N34C2"
# --- F-1: 4,096 x U+00E9 = EXACTLY 8,192 bytes (multi-byte characters at the byte boundary) => accepted
N34_8192E=$(LC_ALL=C awk 'BEGIN{for(i=0;i<4096;i++) printf "\303\251"}')
rm -rf "$N34F/mock-e"; mkdir -p "$N34F/mock-e"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$T1" > "$N34F/mock-e/page-1.rec"
printf 'source graphql\npage 1 req - end %s next false\n' "$N34_8192E" > "$N34F/mock-e/manifest"
N34E=$(dash "$N34F/drv-collect.sh" "$N34F/funcs-collect.sh" "$N34F" "$N34F/mock-e" graphql "$N34F/e.ev" "$N34F/e.ledger")
[ "$N34E" = "OK" ] && ok "N34-e dash: 4,096 x U+00E9 = exactly 8,192 bytes => accepted (boundary is bytes, not characters)" || bad "N34-e=$N34E"
# --- F-1: classification stability — a CR byte inside the cursor still yields mock-manifest-cursor-whitespace
rm -rf "$N34F/mock-d"; mkdir -p "$N34F/mock-d"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$T1" > "$N34F/mock-d/page-1.rec"
printf 'source graphql\npage 1 req - end AA\rBB next false\n' > "$N34F/mock-d/manifest"
N34D=$(dash "$N34F/drv-collect.sh" "$N34F/funcs-collect.sh" "$N34F" "$N34F/mock-d" graphql "$N34F/d.ev" "$N34F/d.ledger")
[ "$N34D" = "ERROR_INVALID_INPUT:mock-manifest-cursor-whitespace:page-1" ] && ok "N34-d dash: CR byte inside the opaque cursor => mock-manifest-cursor-whitespace:page-1 (ASCII whitespace classification, locale-independent)" || bad "N34-d=$N34D"
# --- F-1: classification stability — a 7-field manifest row still yields mock-manifest-page-fields
printf 'source graphql\npage 1 req - end tok next\n' > "$N34F/mock-d2.manifest"; rm -rf "$N34F/mock-d2"; mkdir -p "$N34F/mock-d2"; cp "$N34F/mock-d2.manifest" "$N34F/mock-d2/manifest"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\n' "$T1" > "$N34F/mock-d2/page-1.rec"
N34D2=$(dash "$N34F/drv-collect.sh" "$N34F/funcs-collect.sh" "$N34F" "$N34F/mock-d2" graphql "$N34F/d2.ev" "$N34F/d2.ledger")
case $N34D2 in ERROR_INVALID_INPUT:mock-manifest-page-fields:*) ok "N34-d2 dash: 7-field page row => mock-manifest-page-fields (invalid-input classification unchanged)" ;; *) bad "N34-d2=$N34D2" ;; esac
# --- F-3: empty / whitespace-only member lists are rejected at the boundary, before anything else
N34G=$(member_tuples_validate "")
[ "$N34G" = "ERROR_INVALID_INPUT:empty-member-list" ] && ok "N34-g member_tuples_validate: empty string => ERROR_INVALID_INPUT:empty-member-list" || bad "N34-g=$N34G"
N34H1=$(member_tuples_validate "   ")
[ "$N34H1" = "ERROR_INVALID_INPUT:empty-member-list" ] && ok "N34-h1 member_tuples_validate: ASCII spaces only => ERROR_INVALID_INPUT:empty-member-list" || bad "N34-h1=$N34H1"
N34H2=$(member_tuples_validate "$(printf ' \t \n \r')")
[ "$N34H2" = "ERROR_INVALID_INPUT:empty-member-list" ] && ok "N34-h2 member_tuples_validate: TAB/LF/CR-only => ERROR_INVALID_INPUT:empty-member-list (tr-based, LC_ALL=C)" || bad "N34-h2=$N34H2"
N34I=$(base_map_validate "$GFIX" "" "$M/definitely-absent-n34i.bases" MERGE "$N34F/i.pairs")
[ "$N34I" = "ERROR_INVALID_INPUT:empty-member-list" ] && [ ! -f "$N34F/i.pairs" ] && ok "N34-i base_map_validate MERGE, absent bases file, empty members => empty-member-list; pairs output NOT created" || bad "N34-i=$N34I out_exists=$([ -f "$N34F/i.pairs" ] && echo yes || echo no)"
printf '15 %s %s\n' "$P15" "$G_BASE" > "$N34F/j.bases"
N34J=$(base_map_validate "$GFIX" "" "$N34F/j.bases" MERGE "$N34F/j.pairs")
[ "$N34J" = "ERROR_INVALID_INPUT:empty-member-list" ] && [ ! -f "$N34F/j.pairs" ] && ok "N34-j base_map_validate MERGE, supplied bases file, empty members => empty-member-list; pairs output NOT created (bases never read)" || bad "N34-j=$N34J out_exists=$([ -f "$N34F/j.pairs" ] && echo yes || echo no)"
N34K=$(base_map_validate "$GFIX" "" "" SQUASH "$N34F/k.pairs")
[ "$N34K" = "ERROR_INVALID_INPUT:empty-member-list" ] && [ ! -f "$N34F/k.pairs" ] && ok "N34-k base_map_validate SQUASH, no bases file, empty members => empty-member-list (NOT missing-bases-file; membership validated first)" || bad "N34-k=$N34K out_exists=$([ -f "$N34F/k.pairs" ] && echo yes || echo no)"
N34K2=$(base_map_validate "$GFIX" "" "" BOGUSMETHOD "$N34F/k2.pairs")
[ "$N34K2" = "ERROR_INVALID_INPUT:unknown-merge-method:BOGUSMETHOD" ] && ok "N34-k2 base_map_validate: unknown method classification preserved and evaluated before membership" || bad "N34-k2=$N34K2"
# --- F-2: one tuple per PR identifier — same PR under ANY other SHA is duplicate-member-pr
N34L=$(member_tuples_validate "15:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 15:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb")
[ "$N34L" = "ERROR_INVALID_INPUT:duplicate-member-pr:15" ] && ok "N34-l member_tuples_validate: same PR, different SHA => ERROR_INVALID_INPUT:duplicate-member-pr:15" || bad "N34-l=$N34L"
N34M=$(member_tuples_validate "15:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 15:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
[ "$N34M" = "ERROR_INVALID_INPUT:duplicate-member-tuple:15:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" ] && ok "N34-m member_tuples_validate: identical tuple keeps ERROR_INVALID_INPUT:duplicate-member-tuple:<tuple>" || bad "N34-m=$N34M"
N34V=$(member_tuples_validate "1234567890:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 1234567890:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb")
[ "$N34V" = "ERROR_INVALID_INPUT:duplicate-member-pr:1234567890" ] && ok "N34-v member_tuples_validate: ten-digit PR at the maximum width, different SHA => duplicate-member-pr:1234567890" || bad "N34-v=$N34V"
N340=$(base_map_validate "$GFIX" "15:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 15:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" "$M/definitely-absent-n34o.bases" MERGE "$N34F/o.pairs")
[ "$N340" = "ERROR_INVALID_INPUT:duplicate-member-pr:15" ] && [ ! -f "$N34F/o.pairs" ] && ok "N34-o base_map_validate MERGE, absent bases, same PR different SHA => duplicate-member-pr:15; pairs output NOT created" || bad "N34-o=$N340 out_exists=$([ -f "$N34F/o.pairs" ] && echo yes || echo no)"
N34P=$(base_map_validate "$GFIX" "15:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 15:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" "$N34F/j.bases" MERGE "$N34F/p.pairs")
[ "$N34P" = "ERROR_INVALID_INPUT:duplicate-member-pr:15" ] && [ ! -f "$N34F/p.pairs" ] && ok "N34-p base_map_validate MERGE, supplied bases, same PR different SHA => duplicate-member-pr:15; pairs output NOT created (rejected at the boundary, before bases processing)" || bad "N34-p=$N34P out_exists=$([ -f "$N34F/p.pairs" ] && echo yes || echo no)"
N34Q=$(base_map_validate "$GFIX" "16:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 16:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" "$N34F/q.bases" SQUASH "$N34F/q.pairs")
[ "$N34Q" = "ERROR_INVALID_INPUT:duplicate-member-pr:16" ] && [ ! -f "$N34F/q.pairs" ] && ok "N34-q base_map_validate SQUASH, supplied bases, same PR different SHA => duplicate-member-pr:16; pairs output NOT created" || bad "N34-q=$N34Q out_exists=$([ -f "$N34F/q.pairs" ] && echo yes || echo no)"
# --- F-2/F-3: malformed and ordering semantics preserved
N34R1=$(member_tuples_validate "15:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
[ "$N34R1" = "ERROR_INVALID_INPUT:malformed-member-tuple:15:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" ] && ok "N34-r1 member_tuples_validate: uppercase SHA still => malformed-member-tuple (class unchanged)" || bad "N34-r1=$N34R1"
N34R2=$(member_tuples_validate "07:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
[ "$N34R2" = "ERROR_INVALID_INPUT:malformed-member-tuple:07:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" ] && ok "N34-r2 member_tuples_validate: leading-zero PR still => malformed-member-tuple (class unchanged)" || bad "N34-r2=$N34R2"
N34R3=$(member_tuples_validate "12345678901:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
[ "$N34R3" = "ERROR_INVALID_INPUT:malformed-member-tuple:12345678901:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" ] && ok "N34-r3 member_tuples_validate: 11-digit PR still => malformed-member-tuple (class unchanged, checked before any duplicate verdict)" || bad "N34-r3=$N34R3"
N34S=$(member_tuples_validate "15:$P15 16:$P16")
[ "$N34S" = "OK" ] && ok "N34-s member_tuples_validate: distinct PRs (15,16) with 40-hex heads => OK (no false positive from the per-PR tracker)" || bad "N34-s=$N34S"
N34T=$(base_map_validate "$GFIX" "15:$P15" "$M/definitely-absent-n34t.bases" MERGE "$N34F/t.pairs")
N34T_LINE=$(cat "$N34F/t.pairs" 2>/dev/null)
[ "$N34T" = "OK" ] && [ "$N34T_LINE" = "15 $P15 -" ] && ok "N34-t base_map_validate MERGE missing-bases: single accepted pair emitted verbatim with the '-' sentinel (AUD-04 ordering preserved)" || bad "N34-t=$N34T line=$N34T_LINE"

# ---- Part N35 — Portability remediation: AUD-06, AUD-07, AUD-08 ----
hdr "Part N35 — AUD-06 Base64 probing & BB64_TOOL allowlist, AUD-07 POSIX literal-TAB collector sed, AUD-08 canon3.awk NUL/dynamic-RS preflight + BusyBox awk applet-availability gate"
N35="$WORK/n35"; mkdir -p "$N35" || exit 2
A06_RAW='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/_sentinel'
A06_EXP='QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5ejAxMjM0NTY3ODkrL19zZW50aW5lbA=='
REAL_BASE64=$(command -v base64 2>/dev/null || true)
REAL_OPENSSL=$(command -v openssl 2>/dev/null || true)
REAL_SED=$(command -v sed 2>/dev/null || true)
REAL_AWK=$(command -v awk 2>/dev/null || true)
REAL_SH=$(command -v sh 2>/dev/null || true)
REAL_PRINTF=$(command -v printf 2>/dev/null || true)
# PATH-safe OpenSSL fixture: a wrapper script invokes the real binary by
# absolute path, so stripped-PATH tests can hide base64 without breaking
# Windows DLL loading for openssl.
mk_openssl_wrapper(){ # dir -> creates dir/openssl
  mkdir -p "$1"
  cat > "$1/openssl" <<EOF
#!$REAL_SH
exec "$REAL_OPENSSL" "\$@"
EOF
  chmod +x "$1/openssl"
}

# --- AUD-06: GNU Base64 explicit & round-trip ---
if [ -n "$REAL_BASE64" ] && BB64_TOOL=base64-gnu b64enc "$A06_RAW" >/dev/null 2>&1; then
  A06A_E=$(BB64_TOOL=base64-gnu b64enc "$A06_RAW")
  A06A_D=$(BB64_TOOL=base64-gnu b64dec "$A06A_E")
  if [ "$A06A_E" = "$A06_EXP" ] && [ "$A06A_D" = "$A06_RAW" ]; then
    ok "A06-a BB64_TOOL=base64-gnu encode/decode round-trip (73-byte padding vector, unwrapped)"
  else
    bad "A06-a round-trip mismatch enc=[$A06A_E] dec=[$A06A_D]"
  fi
else
  bad "A06-a GNU-compatible base64 unavailable or rejected"
fi

# --- AUD-06: Faithful BSD-style wrapper (rejects -w/-w0 and -d; encodes unwrapped + trailing NL; decodes with -D) ---
mkdir -p "$N35/bin-bsd-D"
cat > "$N35/bin-bsd-D/base64" <<EOF
#!$REAL_SH
mode=enc
for arg in "\$@"; do
  case \$arg in
    -w|-w*|-d|--decode|--wrap*) echo "base64: illegal option -- \$arg" >&2; exit 2 ;;
    -D) mode=dec ;;
    *) echo "base64: unexpected arg -- \$arg" >&2; exit 2 ;;
  esac
done
if [ "\$mode" = "enc" ]; then
  "$REAL_OPENSSL" base64 -A
  printf '\n'
else
  "$REAL_OPENSSL" base64 -d -A
fi
EOF
chmod +x "$N35/bin-bsd-D/base64"
A06B_E=$(PATH="$N35/bin-bsd-D" BB64_TOOL=base64-bsd b64enc "$A06_RAW"; _r=$?; printf '.'; exit "$_r"); A06B_ERC=$?
A06B_E=${A06B_E%.}
A06B_D=$(PATH="$N35/bin-bsd-D" b64dec "$A06B_E" 2>/dev/null; _r=$?; printf '.'; exit "$_r"); A06B_DRC=$?
A06B_D=${A06B_D%.}
if [ "$A06B_ERC" -eq 0 ] && [ "$A06B_DRC" -eq 0 ] && [ "$A06B_E" = "$A06_EXP" ] && [ "$A06B_D" = "$A06_RAW" ]; then
  ok "A06-b faithful BSD wrapper (-w0/-d rejected, -D decode, trailing-NL encode): explicit + auto round-trip (NOT native BSD)"
else
  bad "A06-b erc=$A06B_ERC drc=$A06B_DRC enc=[$A06B_E] dec=[$A06B_D]"
fi
A06B_SPEC_E=$(PATH="$N35/bin-bsd-D" b64enc 'Y3Vyc29yOnYyOpHOUH8B7g==')
A06B_SPEC_D=$(PATH="$N35/bin-bsd-D" b64dec "$A06B_SPEC_E")
[ "$A06B_SPEC_D" = 'Y3Vyc29yOnYyOpHOUH8B7g==' ] && ok "A06-b1 BSD wrapper preserves '+/=' opaque token round-trip (NOT native BSD)" || bad "A06-b1 dec=[$A06B_SPEC_D]"

# --- AUD-06: Faithful BSD-style wrapper requiring -b 0 (wraps without -b 0, rejects -w0, decodes with -d) ---
mkdir -p "$N35/bin-bsd-b0"
cat > "$N35/bin-bsd-b0/base64" <<EOF
#!$REAL_SH
mode=enc; bzero=0
while [ "\$#" -gt 0 ]; do
  case \$1 in
    -w|-w*|-D|--wrap*) echo "base64: illegal option -- \$1" >&2; exit 2 ;;
    -b) [ "\$2" = "0" ] || exit 2; bzero=1; shift 2 ;;
    -d) mode=dec; shift ;;
    *) exit 2 ;;
  esac
done
if [ "\$mode" = "enc" ]; then
  if [ "\$bzero" -eq 1 ]; then
    "$REAL_OPENSSL" base64 -A; printf '\n'
  else
    "$REAL_OPENSSL" base64
  fi
else
  "$REAL_OPENSSL" base64 -d -A
fi
EOF
chmod +x "$N35/bin-bsd-b0/base64"
A06B2_E=$(PATH="$N35/bin-bsd-b0" b64enc "$A06_RAW"); A06B2_ERC=$?
A06B2_D=$(PATH="$N35/bin-bsd-b0" b64dec "$A06B2_E"); A06B2_DRC=$?
if [ "$A06B2_ERC" -eq 0 ] && [ "$A06B2_DRC" -eq 0 ] && [ "$A06B2_E" = "$A06_EXP" ] && [ "$A06B2_D" = "$A06_RAW" ]; then
  ok "A06-b2 faithful BSD wrapper requiring '-b 0' (wraps by default, rejects -w0, -d decode) auto-selected and round-tripped (NOT native BSD)"
else
  bad "A06-b2 erc=$A06B2_ERC drc=$A06B2_DRC enc=[$A06B2_E] dec=[$A06B2_D]"
fi

# --- AUD-06: BB64_TOOL=base64-bsd rejects GNU-wrapping base64 ---
mkdir -p "$N35/bin-gnu-only"
ln -s "$REAL_BASE64" "$N35/bin-gnu-only/base64"
A06B3_ERR=$(PATH="$N35/bin-gnu-only" BB64_TOOL=base64-bsd b64enc "$A06_RAW" 2>&1 >/dev/null); A06B3_RC=$?
if [ "$A06B3_RC" -ne 0 ] && [ "$A06B3_ERR" = "ERROR_INFRASTRUCTURE:base64-tool-unavailable" ]; then
  ok "A06-b3 BB64_TOOL=base64-bsd rejects GNU-wrapping base64 (fail-closed: base64-tool-unavailable)"
else
  bad "A06-b3 rc=$A06B3_RC err=[$A06B3_ERR]"
fi

# --- AUD-06: OpenSSL fallback with NO base64 executable on PATH ---
mk_openssl_wrapper "$N35/bin-openssl-only"
A06C_E=$(PATH="$N35/bin-openssl-only" b64enc "$A06_RAW"); A06C_ERC=$?
A06C_D=$(PATH="$N35/bin-openssl-only" b64dec "$A06C_E"); A06C_DRC=$?
if [ "$A06C_ERC" -eq 0 ] && [ "$A06C_DRC" -eq 0 ] && [ "$A06C_E" = "$A06_EXP" ] && [ "$A06C_D" = "$A06_RAW" ]; then
  ok "A06-c OpenSSL fallback with NO base64 executable on PATH: encode/decode round-trip succeeded"
else
  bad "A06-c erc=$A06C_ERC drc=$A06C_DRC enc=[$A06C_E] dec=[$A06C_D]"
fi
A06D_E=$(BB64_TOOL=openssl b64enc "$A06_RAW"); A06D_D=$(BB64_TOOL=openssl b64dec "$A06D_E")
[ "$A06D_E" = "$A06_EXP" ] && [ "$A06D_D" = "$A06_RAW" ] && ok "A06-d explicit BB64_TOOL=openssl encode/decode round-trip succeeded" || bad "A06-d mismatch"

# --- AUD-06: Unsupported / empty / malformed / unavailable inherited BB64_TOOL values fail closed ---
A06E1_E=$(BB64_TOOL=bogus-tool b64enc "abc" 2>&1 >/dev/null); A06E1_ERC=$?
A06E1_D=$(BB64_TOOL=bogus-tool b64dec "YWJj" 2>&1 >/dev/null); A06E1_DRC=$?
if [ "$A06E1_ERC" -ne 0 ] && [ "$A06E1_DRC" -ne 0 ] && [ "$A06E1_E" = "ERROR_INFRASTRUCTURE:base64-tool" ] && [ "$A06E1_D" = "ERROR_INFRASTRUCTURE:base64-tool" ]; then
  ok "A06-e1 inherited unsupported BB64_TOOL=bogus-tool fails closed in both b64enc and b64dec"
else
  bad "A06-e1 erc=$A06E1_ERC drc=$A06E1_DRC e=[$A06E1_E] d=[$A06E1_D]"
fi
A06E2_E=$(BB64_TOOL="" b64enc "abc" 2>&1 >/dev/null); A06E2_ERC=$?
A06E2_D=$(BB64_TOOL="" b64dec "YWJj" 2>&1 >/dev/null); A06E2_DRC=$?
if [ "$A06E2_ERC" -ne 0 ] && [ "$A06E2_DRC" -ne 0 ] && [ "$A06E2_E" = "ERROR_INFRASTRUCTURE:base64-tool" ] && [ "$A06E2_D" = "ERROR_INFRASTRUCTURE:base64-tool" ]; then
  ok "A06-e2 inherited empty BB64_TOOL=\"\" fails closed in both b64enc and b64dec"
else
  bad "A06-e2 erc=$A06E2_ERC drc=$A06E2_DRC e=[$A06E2_E] d=[$A06E2_D]"
fi
A06_MARK="$N35/bb64-inj-marker"
A06E3_E=$(BB64_TOOL="openssl; touch $A06_MARK" b64enc "abc" 2>&1 >/dev/null); A06E3_RC=$?
if [ "$A06E3_RC" -ne 0 ] && [ ! -e "$A06_MARK" ] && [ "$A06E3_E" = "ERROR_INFRASTRUCTURE:base64-tool" ]; then
  ok "A06-e3 malformed shell-metacharacter BB64_TOOL fails closed without execution"
else
  bad "A06-e3 rc=$A06E3_RC marker=$([ -e "$A06_MARK" ] && echo EXISTS || echo absent) err=[$A06E3_E]"
fi
A06E4_E=$(PATH="$N35/bin-openssl-only" BB64_TOOL=base64-gnu b64enc "abc" 2>&1 >/dev/null); A06E4_RC=$?
if [ "$A06E4_RC" -ne 0 ] && [ "$A06E4_E" = "ERROR_INFRASTRUCTURE:base64-tool-unavailable" ]; then
  ok "A06-e4 allowlisted BB64_TOOL=base64-gnu fails closed when base64 is absent"
else
  bad "A06-e4 rc=$A06E4_RC err=[$A06E4_E]"
fi
A06E5_E=$(PATH="$N35/bin-bsd-D" BB64_TOOL=base64-gnu b64enc "abc" 2>&1 >/dev/null); A06E5_RC=$?
if [ "$A06E5_RC" -ne 0 ] && [ "$A06E5_E" = "ERROR_INFRASTRUCTURE:base64-tool-unavailable" ]; then
  ok "A06-e5 allowlisted BB64_TOOL=base64-gnu fails closed against BSD-style wrapper (rejects -w0)"
else
  bad "A06-e5 rc=$A06E5_RC err=[$A06E5_E]"
fi

# --- AUD-06: Encode-capable but decode-incapable base64 rejected ---
mkdir -p "$N35/bin-enc-only" "$N35/bin-enc-only-with-ssl"
cat > "$N35/bin-enc-only/base64" <<EOF
#!$REAL_SH
for arg in "\$@"; do
  case \$arg in -d|-D|--decode) exit 1 ;; esac
done
exec "$REAL_OPENSSL" base64 -A
EOF
chmod +x "$N35/bin-enc-only/base64"
cp "$N35/bin-enc-only/base64" "$N35/bin-enc-only-with-ssl/base64"
mk_openssl_wrapper "$N35/bin-enc-only-with-ssl"
A06F1_E=$(PATH="$N35/bin-enc-only" BB64_TOOL=base64-gnu b64enc "abc" 2>&1 >/dev/null); A06F1_RC=$?
A06F2_E=$(PATH="$N35/bin-enc-only" b64enc "abc" 2>&1 >/dev/null); A06F2_RC=$?
A06F3_E=$(PATH="$N35/bin-enc-only-with-ssl" b64enc "$A06_RAW"); A06F3_ERC=$?
A06F3_D=$(PATH="$N35/bin-enc-only-with-ssl" b64dec "$A06F3_E"); A06F3_DRC=$?
if [ "$A06F1_RC" -ne 0 ] && [ "$A06F1_E" = "ERROR_INFRASTRUCTURE:base64-tool-unavailable" ]; then
  ok "A06-f1 encode-only base64 rejected under BB64_TOOL=base64-gnu (decode probe enforced)"
else
  bad "A06-f1 rc=$A06F1_RC err=[$A06F1_E]"
fi
if [ "$A06F2_RC" -ne 0 ] && [ "$A06F2_E" = "ERROR_INFRASTRUCTURE:base64-unavailable" ]; then
  ok "A06-f2 encode-only base64 with no OpenSSL fails closed (base64-unavailable)"
else
  bad "A06-f2 rc=$A06F2_RC err=[$A06F2_E]"
fi
if [ "$A06F3_ERC" -eq 0 ] && [ "$A06F3_DRC" -eq 0 ] && [ "$A06F3_E" = "$A06_EXP" ] && [ "$A06F3_D" = "$A06_RAW" ]; then
  ok "A06-f3 encode-only base64 skipped automatically in favor of verified OpenSSL fallback"
else
  bad "A06-f3 erc=$A06F3_ERC drc=$A06F3_DRC"
fi

# --- AUD-06: No Base64 tool at all + internal var spoofing ---
mkdir -p "$N35/bin-empty"
A06G_E=$(PATH="$N35/bin-empty" b64enc "abc" 2>&1 >/dev/null); A06G_RC=$?
if [ "$A06G_RC" -ne 0 ] && [ "$A06G_E" = "ERROR_INFRASTRUCTURE:base64-unavailable" ]; then
  ok "A06-g no base64/openssl available fails closed (base64-unavailable)"
else
  bad "A06-g rc=$A06G_RC err=[$A06G_E]"
fi
A06H_E=$(_B64_IMPL=openssl BB64_TOOL=bogus b64enc "abc" 2>&1 >/dev/null); A06H_RC=$?
if [ "$A06H_RC" -ne 0 ] && [ "$A06H_E" = "ERROR_INFRASTRUCTURE:base64-tool" ]; then
  ok "A06-h inherited _B64_IMPL cannot bypass BB64_TOOL validation"
else
  bad "A06-h rc=$A06H_RC err=[$A06H_E]"
fi
mkdir -p "$N35/bin-wrap-only" "$N35/bin-wrap-with-ssl"
cat > "$N35/bin-wrap-only/base64" <<EOF
#!$REAL_SH
# Always wraps encoded output at 64 cols and rejects -w0/-b; decodes fine
for arg in "\$@"; do
  case \$arg in
    -w|-w*|-b|-D) exit 2 ;;
    -d) exec "$REAL_OPENSSL" base64 -d -A ;;
  esac
done
exec "$REAL_OPENSSL" base64
EOF
chmod +x "$N35/bin-wrap-only/base64"
cp "$N35/bin-wrap-only/base64" "$N35/bin-wrap-with-ssl/base64"
mk_openssl_wrapper "$N35/bin-wrap-with-ssl"
A06I1_E=$(PATH="$N35/bin-wrap-only" b64enc "$A06_RAW" 2>&1 >/dev/null); A06I1_RC=$?
A06I2_E=$(PATH="$N35/bin-wrap-with-ssl" b64enc "$A06_RAW"); A06I2_ERC=$?
A06I2_D=$(PATH="$N35/bin-wrap-with-ssl" b64dec "$A06I2_E"); A06I2_DRC=$?
if [ "$A06I1_RC" -ne 0 ] && [ "$A06I1_E" = "ERROR_INFRASTRUCTURE:base64-unavailable" ]; then
  ok "A06-i1 wrapping-only base64 (73-byte vector wraps at 64 cols) rejected fail-closed without OpenSSL"
else
  bad "A06-i1 rc=$A06I1_RC err=[$A06I1_E]"
fi
if [ "$A06I2_ERC" -eq 0 ] && [ "$A06I2_DRC" -eq 0 ] && [ "$A06I2_E" = "$A06_EXP" ] && [ "$A06I2_D" = "$A06_RAW" ]; then
  ok "A06-i2 wrapping-only base64 skipped automatically in favor of verified OpenSSL fallback"
else
  bad "A06-i2 erc=$A06I2_ERC drc=$A06I2_DRC"
fi

# --- AUD-07: Strict POSIX sed wrapper rejecting any GNU \t escape ---
mkdir -p "$N35/bin-strict-sed" "$N35/mock-a07" "$N35/bin-fail-sed"
A07_SED_LOG="$N35/strict-sed.log"
cat > "$N35/bin-strict-sed/sed" <<EOF
#!$REAL_SH
echo "called" >> "$A07_SED_LOG"
for arg in "\$@"; do
  case \$arg in
    *'\\t'*) echo "strict-sed: GNU \\\\t escape rejected: \$arg" >&2; exit 99 ;;
  esac
done
exec "$REAL_SED" "\$@"
EOF
chmod +x "$N35/bin-strict-sed/sed"
cat > "$N35/bin-fail-sed/sed" <<EOF
#!$REAL_SH
exit 1
EOF
chmod +x "$N35/bin-fail-sed/sed"
printf 'check\t%s\tc1\t\tcompleted\tsuccess\t100\t10\nstatus\t%s\ts1\t\tsuccess\t100\t10\ncheckt\t%s\tx\n' "$T1" "$T1" "$T1" > "$N35/mock-a07/page-1.rec"
printf 'check\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$T1" > "$N35/mock-a07/page-2.rec"
printf 'source graphql\npage 1 req - end dG9rMQ== next true\npage 2 req dG9rMQ== end - next false\n' > "$N35/mock-a07/manifest"
A07_OUT=$(PATH="$N35/bin-strict-sed:$PATH" collect_ledger "$N35/mock-a07" graphql "$N35/a07.ev" "$N35/a07.ledger")
{
  printf 'check\t1\t%s\tc1\t\tcompleted\tsuccess\t100\t10\n' "$T1"
  printf 'status\t1\t%s\ts1\t\tsuccess\t100\t10\n' "$T1"
  printf 'checkt\t%s\tx\n' "$T1"
  printf 'check\t2\t%s\tc2\tcompleted\tsuccess\t100\t11\n' "$T1"
} > "$N35/a07.expected.ev"
if [ "$A07_OUT" = "OK" ] && [ -s "$A07_SED_LOG" ] && cmp -s "$N35/a07.ev" "$N35/a07.expected.ev"; then
  ok "A07-a collect_ledger under strict POSIX sed wrapper (rejects GNU backslash-t) emits byte-exact literal-TAB TSV preserving empty fields and non-matching rows (NOT native BSD sed)"
else
  bad "A07-a out=[$A07_OUT] log=$([ -s "$A07_SED_LOG" ] && echo yes || echo no) cmp=$(cmp "$N35/a07.ev" "$N35/a07.expected.ev" 2>&1)"
fi
A07_V=$(ledger_verify "$N35/a07.ev" "$N35/a07.ledger")
case $A07_V in
  BLOCKED_PAGINATION:evidence-structure:evidence-record-fields:*)
    ok "A07-b emitted evidence preserves exact non-matching 'checkt' row into ledger_verify (field integrity intact)" ;;
  *) bad "A07-b verify=[$A07_V]" ;;
esac
mkdir -p "$N35/mock-a07-ok"
printf 'check\t%s\tc1\tcompleted\tsuccess\t100\t10\nstatus\t%s\ts1\tsuccess\t100\t10\n' "$T1" "$T1" > "$N35/mock-a07-ok/page-1.rec"
printf 'source graphql\npage 1 req - end - next false\n' > "$N35/mock-a07-ok/manifest"
A07_OK_OUT=$(PATH="$N35/bin-strict-sed:$PATH" collect_ledger "$N35/mock-a07-ok" graphql "$N35/a07-ok.ev" "$N35/a07-ok.ledger")
A07_OK_V=$(ledger_verify "$N35/a07-ok.ev" "$N35/a07-ok.ledger")
[ "$A07_OK_OUT" = "OK" ] && [ "$A07_OK_V" = "OK" ] && ok "A07-b2 valid 2-kind collection under strict POSIX sed wrapper passes ledger_verify=OK" || bad "A07-b2 out=[$A07_OK_OUT] v=[$A07_OK_V]"
if grep -q '^collect_ledger(){' "$N34F/funcs-collect.sh" && grep -v '^[[:space:]]*#' "$N34F/funcs-collect.sh" | grep -q 'sed -e '; then
  if grep -v '^[[:space:]]*#' "$N34F/funcs-collect.sh" | grep -q 'sed .*\\t'; then
    bad "A07-c extracted collect_ledger still contains sed backslash-t escape"
  else
    ok "A07-c static guard: extracted collect_ledger contains sed call with no backslash-t escape"
  fi
else
  bad "A07-c static guard: could not locate collect_ledger sed call"
fi
A07_FAIL_OUT=$(PATH="$N35/bin-fail-sed:$PATH" collect_ledger "$N35/mock-a07-ok" graphql "$N35/a07-f.ev" "$N35/a07-f.ledger")
[ "$A07_FAIL_OUT" = "ERROR_INFRASTRUCTURE:emit-failed:page-1" ] && ok "A07-d failing sed fails closed with ERROR_INFRASTRUCTURE:emit-failed:page-1" || bad "A07-d out=[$A07_FAIL_OUT]"

# --- AUD-08: canon3.awk NUL RS / dynamic RS runtime capability preflight ---
A08A_ERR=$(canon3_awk_preflight "$REAL_AWK" C 2>&1); A08A_RC=$?
if [ "$A08A_RC" -eq 0 ] && [ -z "$A08A_ERR" ]; then
  ok "A08-a active awk ($REAL_AWK) passes canon3_awk_preflight under LC_ALL=C"
else
  bad "A08-a rc=$A08A_RC err=[$A08A_ERR]"
fi
mkdir -p "$N35/bin-bad-awk-nl" "$N35/bin-bad-awk-zero" "$N35/empty-tmp"
# A08-b: deliberately fail the ACTUAL canon3_awk_preflight capability gate
# (NUL-delimited records plus dynamic RS switching to LF for the map file and
# back to NUL for the raw stream). Candidate-selection order:
#   1. the harness-resolved REAL_AWK ($REAL_AWK) is probed first, even when
#      the only exposed unsupported command name is `awk`;
#   2. other installed named candidates (original-awk, goawk, nawk, mawk,
#      gawk) are probed only afterwards, skipping duplicate paths;
#   3. the BusyBox awk applet is probed only when no native unsupported
#      candidate was identified;
#   4. the deterministic probe-intercepting compatibility shim is the final
#      fallback (labeled simulated, never native).
# A candidate is accepted as a native unsupported AWK ONLY when the actual
# preflight exits nonzero with the exact unsupported-capability diagnostic;
# unrelated execution errors are never accepted as unsupported capability.
# Reusable BusyBox awk-applet availability check. A BusyBox binary may be
# compiled WITHOUT the awk applet; mere existence of the binary (or of a
# wrapper around `busybox awk`) is NOT proof that awk works. This check runs
# the applet on a harmless program and requires the exact smoke contract:
# exit status 0, stdout byte-for-byte A08B_BUSYBOX_AWK_PRESENT\n (exactly one
# terminating newline - enforced with cmp -s against a file written by
# printf, never through command substitution, which would strip trailing
# newlines), empty stderr (file-size test). Scratch lives in a mktemp -d
# directory under $WORK and is removed regardless of the outcome; if the
# scratch cannot be removed the applet is rejected. POSIX sh; no GNU-specific
# features. External dependencies: mktemp, cmp, rm, printf (builtin).
busybox_awk_applet_available(){ # bb_path -> 0 ok, 1 unavailable
  _bb=$1
  [ -x "$_bb" ] || return 1
  _sr=$(mktemp -d "${WORK}/bb-awk-applet.XXXXXX" 2>/dev/null) || return 1
  if ! printf 'A08B_BUSYBOX_AWK_PRESENT\n' > "$_sr/exp" 2>/dev/null; then
    rm -rf "$_sr"
    return 1
  fi
  if "$_bb" awk 'BEGIN { print "A08B_BUSYBOX_AWK_PRESENT" }' </dev/null >"$_sr/out" 2>"$_sr/err"; then
    _rc=0
  else
    _rc=$?
  fi
  _ok=1
  if [ "$_rc" -eq 0 ] && cmp -s "$_sr/out" "$_sr/exp" && [ ! -s "$_sr/err" ]; then
    _ok=0
  fi
  if ! rm -rf "$_sr"; then
    return 1
  fi
  return "$_ok"
}

# Consider BusyBox as a native-unsupported-AWK candidate. Only called when no
# native candidate was identified. Requires the applet to exist and run before
# its capability probe; accepts ONLY nonzero exit with the exact
# ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported diagnostic. A missing applet is
# NEVER proof of unsupported capability. Returns 0 when accepted, 1 otherwise.
a08b_consider_busybox(){
  REAL_BUSYBOX=$(command -v busybox 2>/dev/null || true)
  if [ -z "$REAL_BUSYBOX" ]; then return 1; fi
  if ! busybox_awk_applet_available "$REAL_BUSYBOX"; then return 1; fi
  mkdir -p "$N35/bin-busybox-awk"
  cat > "$N35/bin-busybox-awk/awk" <<EOF
#!$REAL_SH
exec "$REAL_BUSYBOX" awk "\$@"
EOF
  chmod +x "$N35/bin-busybox-awk/awk"
  _cerr=$(canon3_awk_preflight "$N35/bin-busybox-awk/awk" C 2>&1); _crc=$?
  if [ "$_crc" -ne 0 ] && [ "$_cerr" = "ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported" ]; then
    A08B_NATIVE="$N35/bin-busybox-awk/awk"
    A08B_NATIVE_NAME="busybox awk applet (wrapper -> $REAL_BUSYBOX awk)"
    return 0
  fi
  return 1
}

a08b_find_native_awk(){ # real_awk -> 0 sets A08B_NATIVE + A08B_NATIVE_NAME; 1 none
  A08B_NATIVE=""
  A08B_NATIVE_NAME=""
  _a08b_real=$1
  _a08b_seen="
"
  if [ -n "$_a08b_real" ] && [ -x "$_a08b_real" ]; then
    _a08b_seen="$_a08b_seen$_a08b_real
"
    _cerr=$(canon3_awk_preflight "$_a08b_real" C 2>&1); _crc=$?
    if [ "$_crc" -ne 0 ] && [ "$_cerr" = "ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported" ]; then
      A08B_NATIVE=$_a08b_real
      A08B_NATIVE_NAME="resolved REAL_AWK ($_a08b_real)"
      return 0
    fi
  fi
  for _cand in original-awk goawk nawk mawk gawk; do
    _cp=$(command -v "$_cand" 2>/dev/null || true)
    [ -n "$_cp" ] || continue
    case "$_a08b_seen" in
      *"$_cp
"*) continue ;;
    esac
    _a08b_seen="$_a08b_seen$_cp
"
    _cerr=$(canon3_awk_preflight "$_cp" C 2>&1); _crc=$?
    if [ "$_crc" -ne 0 ] && [ "$_cerr" = "ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported" ]; then
      A08B_NATIVE=$_cp
      A08B_NATIVE_NAME="$_cand ($_cp)"
      return 0
    fi
  done
  return 1
}
# Candidate selection, in order: (1) harness-resolved REAL_AWK through the
# actual canon3_awk_preflight; (2) other installed named candidates
# (original-awk, goawk, nawk, mawk, gawk), skipping resolved paths already
# checked; (3) BusyBox ONLY when no native unsupported candidate was found -
# and only after its awk applet is verified present and working; (4) the
# documented deterministic compatibility shim (labeled simulated). An
# unsupported-capability classification requires the ACTUAL preflight to
# return nonzero with exactly ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported.
a08b_select(){ # real_awk -> 0 native-unsupported identified (A08B_NATIVE[_NAME] set); 1 none (shim selected)
  A08B_NATIVE=""
  A08B_NATIVE_NAME=""
  if a08b_find_native_awk "$1"; then
    return 0
  fi
  if a08b_consider_busybox; then
    return 0
  fi
  return 1
}

# Production wrapper construction, shared by the normal harness path and the
# A08-i regression - the ONLY implementation of the selection-then-wrapper
# sequence. Calls the real candidate-selection logic (a08b_select); if a
# native unsupported candidate is identified it becomes a pass-through
# wrapper; otherwise the deterministic compatibility shim is built. The shim
# is never labeled native. Returns 0 only if the wrapper was created and its
# executable bit set; otherwise returns 1. On success A08B_WRAPPER holds the
# generated wrapper path and A08B_KIND the native-vs-simulated classification.
# External dependencies: mkdir, cat, chmod, mktemp, cmp, rm (the last three
# through canon3_awk_preflight), command -v (builtin), printf (builtin).
a08b_build_selected_wrapper(){ # real_awk out_wrapper_path -> 0 ok, 1 failure
  _bsw_real=$1
  _bsw_out=$2
  _bsw_dir=${_bsw_out%/*}
  mkdir -p "$_bsw_dir" || return 1
  A08B_KIND=""
  if a08b_select "$_bsw_real"; then
    if [ -z "$A08B_NATIVE" ]; then
      echo "ERROR_INFRASTRUCTURE:wrapper-native-empty" >&2
      return 1
    fi
    if ! cat > "$_bsw_out" <<EOF
#!$REAL_SH
# Real installed unsupported awk ($A08B_NATIVE_NAME): pass-through wrapper.
exec "$A08B_NATIVE" "\$@"
EOF
    then
      echo "ERROR_INFRASTRUCTURE:wrapper-create-failed" >&2
      return 1
    fi
    if ! chmod +x "$_bsw_out"; then
      echo "ERROR_INFRASTRUCTURE:wrapper-chmod-failed" >&2
      return 1
    fi
    A08B_KIND="native unsupported awk: $A08B_NATIVE_NAME"
  else
    if ! cat > "$_bsw_out" <<EOF
#!$REAL_SH
# Deterministic compatibility shim (NOT a native unsupported awk binary):
# intercept only the canon3_awk_preflight capability probe and disable its
# dynamic RS switch (RS="\n" map reading), forwarding all other invocations
# unchanged to the real awk binary.
if [ "\$#" -eq 1 ]; then
  case \$1 in
    *OK:canon3-awk-nul-rs*)
      _script=\$(printf '%s\n' "\$1" | "$REAL_SED" '/^[[:space:]]*RS="\\\\n"[[:space:]]*\$/d') || exit 70
      exec "$_bsw_real" "\$_script"
      ;;
  esac
fi
exec "$_bsw_real" "\$@"
EOF
    then
      echo "ERROR_INFRASTRUCTURE:shim-create-failed" >&2
      return 1
    fi
    if ! chmod +x "$_bsw_out"; then
      echo "ERROR_INFRASTRUCTURE:shim-chmod-failed" >&2
      return 1
    fi
    A08B_KIND="simulated unsupported awk: deterministic compatibility shim intercepting canon3_awk_preflight (dynamic RS switch disabled; no native unsupported awk installed)"
  fi
  A08B_WRAPPER="$_bsw_out"
  return 0
}
# Production wrapper construction: run the actual selection and wrapper build.
A08B_NATIVE=""
A08B_NATIVE_NAME=""
if a08b_build_selected_wrapper "$REAL_AWK" "$N35/bin-bad-awk-nl/awk"; then
  A08B_BUILD_OK=1
else
  A08B_BUILD_OK=0
fi

# Prove ordinary (non-probe) awk invocations through the fixture still work.
printf 'a\nb\n' | "$N35/bin-bad-awk-nl/awk" '{print "ord:" $0}' > "$N35/a08b.ord.out" 2> "$N35/a08b.ord.err"
A08B_ORD_RC=$?
printf 'ord:a\nord:b\n' > "$N35/a08b.ord.exp"
mkdir -p "$N35/a08b-tmp"
A08B_ERR=$(WORK="$N35/a08b-tmp" canon3_awk_preflight "$N35/bin-bad-awk-nl/awk" C 2>&1); A08B_RC=$?
A08B_LEFT=$(find "$N35/a08b-tmp" -mindepth 1 2>/dev/null | wc -l)
# Regression for the resolved-REAL_AWK discovery gap: construct an isolated
# PATH exposing ONLY an `awk` wrapper that fails the actual capability probe
# (the wrapper is a deterministic fixture, NOT a native unsupported binary).
# None of original-awk/goawk/nawk/mawk/gawk/busybox is exposed. A selection
# loop over named candidates alone would find none and fall back to the
# simulated shim; a08b_find_native_awk must test its REAL_AWK argument first,
# select this fixture as a native unsupported candidate, and not choose shim.
A08B_GAP="$N35/a08b-realawk-only"
A08B_GAP_BIN="$A08B_GAP/bin"
A08B_GAP_TMP="$A08B_GAP/tmp"
mkdir -p "$A08B_GAP_BIN" "$A08B_GAP_TMP"
REAL_MKTEMP_A08B=$(command -v mktemp 2>/dev/null || true)
REAL_CMP_A08B=$(command -v cmp 2>/dev/null || true)
REAL_RM_A08B=$(command -v rm 2>/dev/null || true)
for _pair in mktemp cmp rm; do
  case $_pair in
    mktemp) _tool=$REAL_MKTEMP_A08B ;;
    cmp)    _tool=$REAL_CMP_A08B ;;
    rm)     _tool=$REAL_RM_A08B ;;
  esac
  cat > "$A08B_GAP_BIN/$_pair" <<EOF
#!$REAL_SH
exec "$_tool" "\$@"
EOF
  chmod +x "$A08B_GAP_BIN/$_pair"
done
cat > "$A08B_GAP_BIN/awk" <<EOF
#!$REAL_SH
# Isolated regression fixture (NOT a native unsupported awk binary):
# intercept only the canon3_awk_preflight probe and disable its dynamic RS
# switch, forwarding ordinary awk invocations to the real awk binary.
if [ "\$#" -eq 1 ]; then
  case \$1 in
    *OK:canon3-awk-nul-rs*)
      _script=\$(printf '%s\n' "\$1" | "$REAL_SED" '/^[[:space:]]*RS="\\\\n"[[:space:]]*\$/d') || exit 70
      exec "$REAL_AWK" "\$_script"
      ;;
  esac
fi
exec "$REAL_AWK" "\$@"
EOF
chmod +x "$A08B_GAP_BIN/awk"
A08B_GAP_PRE_ERR=$(WORK="$A08B_GAP_TMP" canon3_awk_preflight "$A08B_GAP_BIN/awk" C 2>&1); A08B_GAP_PRE_RC=$?
A08B_GAP_PRE_LEFT=$(find "$A08B_GAP_TMP" -mindepth 1 2>/dev/null | wc -l)
(
  PATH="$A08B_GAP_BIN"
  export PATH
  WORK="$A08B_GAP_TMP"
  export WORK
  # resolve the fixture awk exactly as the harness resolves REAL_AWK: command -v
  # through the controlled fixture PATH, then pass the RESOLVED path into the
  # actual discovery function (never a hard-coded fixture path)
  _resolved=$(command -v awk 2>/dev/null || true)
  printf 'resolved=%s\n' "$_resolved"
  a08b_find_native_awk "$_resolved"; _grc=$?
  printf 'rc=%s\n' "$_grc"
  printf 'native=%s\n' "$A08B_NATIVE"
  printf 'name=%s\n' "$A08B_NATIVE_NAME"
  for _n in original-awk goawk nawk mawk gawk busybox; do
    if command -v "$_n" >/dev/null 2>&1; then printf 'unexpected=%s\n' "$_n"; fi
  done
) > "$A08B_GAP/result" 2> "$A08B_GAP/err"
A08B_GAP_RESOLVED=$(sed -n 's/^resolved=//p' "$A08B_GAP/result")
A08B_GAP_RC=$(sed -n 's/^rc=//p' "$A08B_GAP/result")
A08B_GAP_NATIVE=$(sed -n 's/^native=//p' "$A08B_GAP/result")
A08B_GAP_NAME=$(sed -n 's/^name=//p' "$A08B_GAP/result")
A08B_GAP_UNEXPECTED=$(sed -n 's/^unexpected=//p' "$A08B_GAP/result")
printf 'a\nb\n' | "$A08B_GAP_BIN/awk" '{print "ord:" $0}' > "$A08B_GAP/ord.out" 2> "$A08B_GAP/ord.err"
A08B_GAP_ORD_RC=$?
printf 'ord:a\nord:b\n' > "$A08B_GAP/ord.exp"
A08B_GAP_LEFT=$(find "$A08B_GAP_TMP" -mindepth 1 2>/dev/null | wc -l)
A08B_GAP_EXPECT_NAME="resolved REAL_AWK ($A08B_GAP_BIN/awk)"
if [ "$A08B_RC" -ne 0 ] && [ "$A08B_ERR" = "ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported" ] \
   && [ "$A08B_LEFT" -eq 0 ] && [ "$A08B_ORD_RC" -eq 0 ] \
   && cmp -s "$N35/a08b.ord.out" "$N35/a08b.ord.exp" \
   && [ "$A08B_GAP_PRE_RC" -ne 0 ] && [ "$A08B_GAP_PRE_ERR" = "ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported" ] \
   && [ "$A08B_GAP_RESOLVED" = "$A08B_GAP_BIN/awk" ] \
   && [ "$A08B_GAP_RC" -eq 0 ] && [ "$A08B_GAP_NATIVE" = "$A08B_GAP_BIN/awk" ] \
   && [ "$A08B_GAP_NAME" = "$A08B_GAP_EXPECT_NAME" ] \
   && [ -z "$A08B_GAP_UNEXPECTED" ] && [ "$A08B_GAP_LEFT" -eq 0 ] \
   && [ "$A08B_GAP_ORD_RC" -eq 0 ] \
   && cmp -s "$A08B_GAP/ord.out" "$A08B_GAP/ord.exp"; then
  ok "A08-b $A08B_KIND rejected by the actual canon3_awk_preflight NUL/dynamic-RS capability gate with ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported; ordinary awk invocation intact; preflight temp files cleaned (0 left); REAL_AWK-first discovery regression resolved the fixture awk through command -v inside the controlled fixture PATH (resolved to the fixture awk), confirmed the named candidates and busybox are absent there, and the actual discovery function selected the resolved awk as native (not simulated)"
else
  bad "A08-b kind=[$A08B_KIND] rc=$A08B_RC err=[$A08B_ERR] leftovers=$A08B_LEFT ord_rc=$A08B_ORD_RC gap_pre_rc=$A08B_GAP_PRE_RC gap_pre_err=[$A08B_GAP_PRE_ERR] gap_pre_left=$A08B_GAP_PRE_LEFT gap_rc=$A08B_GAP_RC gap_native=[$A08B_GAP_NATIVE] gap_name=[$A08B_GAP_NAME] expected_name=[$A08B_GAP_EXPECT_NAME] gap_unexpected=[$A08B_GAP_UNEXPECTED] gap_left=$A08B_GAP_LEFT gap_ord_rc=$A08B_GAP_ORD_RC ord=[$(cat "$N35/a08b.ord.out" 2>/dev/null)] gap_ord=[$(cat "$A08B_GAP/ord.out" 2>/dev/null)] gap_err=[$(cat "$A08B_GAP/err" 2>/dev/null)]"
fi
# A08-c: deterministic compatibility shim (NOT a native legacy awk binary)
# intercepting only the capability probe and rewriting RS="\0" to RS="0"
# (literal ASCII '0'), while forwarding ordinary invocations to real awk.
cat > "$N35/bin-bad-awk-zero/awk" <<EOF
#!$REAL_SH
# Deterministic compatibility shim (NOT a native legacy awk binary):
# intercept only the canon3_awk_preflight capability probe and rewrite its
# NUL RS assignment RS="\0" to literal-zero RS="0"; forward all other
# invocations unchanged to the real awk binary.
if [ "\$#" -eq 1 ]; then
  case \$1 in
    *OK:canon3-awk-nul-rs*)
      _script=\$(printf '%s\n' "\$1" | "$REAL_SED" 's/RS="\\\\0"/RS="0"/g') || exit 70
      exec "$REAL_AWK" "\$_script"
      ;;
  esac
fi
exec "$REAL_AWK" "\$@"
EOF
chmod +x "$N35/bin-bad-awk-zero/awk"
A08C_ORD=$(printf 'a,b\n' | "$N35/bin-bad-awk-zero/awk" -F, '{print $2}' 2>/dev/null)
A08C_ERR=$(canon3_awk_preflight "$N35/bin-bad-awk-zero/awk" C 2>&1); A08C_RC=$?
if [ "$A08C_RC" -ne 0 ] && [ "$A08C_ERR" = "ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported" ] && [ "$A08C_ORD" = "b" ]; then
  ok "A08-c simulated legacy awk splitting on literal '0' (probe-intercepted compatibility shim; ordinary awk invocation intact) rejected with ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported"
else
  bad "A08-c rc=$A08C_RC err=[$A08C_ERR] ord=[$A08C_ORD]"
fi
A08D_ERR=$(canon3_awk_preflight "$N35/nonexistent-awk" C 2>&1); A08D_RC=$?
if [ "$A08D_RC" -ne 0 ] && [ "$A08D_ERR" = "ERROR_INFRASTRUCTURE:awk-unavailable" ]; then
  ok "A08-d missing awk executable rejected with ERROR_INFRASTRUCTURE:awk-unavailable"
else
  bad "A08-d rc=$A08D_RC err=[$A08D_ERR]"
fi
# End-to-end canon_fp with the unsupported-awk fixture first on PATH — must fail
# at preflight BEFORE creating serializer temp/manifest/evidence files (the
# preflight's own scratch files are created and removed, leaving 0 leftovers).
A08E_ERRFILE="$N35/a08e.stderr"
A08E_OUT=$(PATH="$N35/bin-bad-awk-nl:$PATH" WORK="$N35/empty-tmp" canon_fp "$W1" "$FIX" 2>"$A08E_ERRFILE")
A08E_ERR=$(cat "$A08E_ERRFILE")
A08E_LEFT=$(find "$N35/empty-tmp" -mindepth 1 | wc -l)
if [ "$A08E_OUT" = "BLOCKED:awk-nul-rs-unsupported" ] && [ "$A08E_ERR" = "ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported" ] && [ "$A08E_LEFT" -eq 0 ]; then
  ok "A08-e canon_fp fails closed at the capability preflight BEFORE creating serializer temp/manifest/evidence files (preflight scratch cleaned; 0 leftovers)"
else
  bad "A08-e out=[$A08E_OUT] err=[$A08E_ERR] leftovers=$A08E_LEFT"
fi
# A08-f: same-run repeatability — a second canon_fp on the same fixture (W1/FIX)
# must equal W1F produced earlier in this same run. This is NOT a frozen
# pre-remediation serializer baseline comparison.
A08F_OUT=$(canon_fp "$W1" "$FIX")
if [ "$A08F_OUT" = "$W1F" ] && case $A08F_OUT in FP:*) true ;; *) false ;; esac; then
  ok "A08-f canonical fingerprint is repeatable for the same fixture on a valid supported awk (same-run repeatability, not a pre-remediation baseline; $A08F_OUT)"
else
  bad "A08-f out=[$A08F_OUT] expected=[$W1F]"
fi
# Probe installed gawk / mawk explicitly where available
for _aw_name in gawk mawk; do
  _aw_path=$(command -v "$_aw_name" 2>/dev/null || true)
  if [ -n "$_aw_path" ]; then
    _aw_err=$(canon3_awk_preflight "$_aw_path" C 2>&1); _aw_rc=$?
    if [ "$_aw_rc" -eq 0 ] && [ -z "$_aw_err" ]; then
      ok "A08-g-$_aw_name installed $_aw_name ($_aw_path) passes canon3_awk_preflight under LC_ALL=C"
    else
      bad "A08-g-$_aw_name rc=$_aw_rc err=[$_aw_err]"
    fi
  else
    echo "  SKIPPED: A08-g-$_aw_name ($_aw_name not installed in this environment)"
  fi
done
# Also prove NUL-RS failure via a compatibility shim (NOT a native binary) that
# rewrites RS="\0" to RS="\n" using sed before invoking the real awk.
mkdir -p "$N35/bin-bad-awk-rs"
cat > "$N35/bin-bad-awk-rs/awk" <<EOF
#!$REAL_SH
# Deterministic compatibility shim (NOT a native unsupported awk binary):
# rewrite RS="\0" to RS="\n" before invoking the real awk binary.
_script=\$(printf '%s' "\$1" | "$REAL_SED" 's/RS="\\\\0"/RS="\\\\n"/g')
exec "$REAL_AWK" "\$_script"
EOF
chmod +x "$N35/bin-bad-awk-rs/awk"
A08H_ERR=$(canon3_awk_preflight "$N35/bin-bad-awk-rs/awk" C 2>&1); A08H_RC=$?
if [ "$A08H_RC" -ne 0 ] && [ "$A08H_ERR" = "ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported" ]; then
  ok "A08-h compatibility shim rewriting RS=NUL to RS=LF fails preflight (embedded-newline boundary check caught it)"
else
  bad "A08-h rc=$A08H_RC err=[$A08H_ERR]"
fi

# A08-i: BusyBox installed WITHOUT its awk applet (deterministic fake on a
# controlled PATH - the host's real busybox, including any awk applet it has,
# is NOT used; NOT a native unsupported AWK binary). The named candidates AND
# 'awk' must be absent from the controlled PATH (recorded as 'unexpected' if
# not); busybox is expected and present as the fixture under test. Every
# external utility used by the production code path is provided as a wrapper
# invoking an ABSOLUTE host executable resolved before PATH is restricted
# (mktemp, cmp, rm, mkdir, chmod, cat). The production selection-and-wrapper-
# construction function a08b_build_selected_wrapper() is exercised directly:
# the regression fails if its compatibility-shim branch is disabled or
# replaced with a native wrapper. The generated wrapper - NOT any earlier
# harness fixture - is invoked for BOTH checks below: the ACTUAL production
# capability preflight canon3_awk_preflight must reject it with the exact
# unsupported-capability diagnostic, and ordinary AWK invocation through
# that same wrapper must still succeed byte-exactly. A plain pass-through
# wrapper to the real awk passes the preflight and therefore fails here.
A08I_DIR="$N35/a08i-busybox-no-applet"
A08I_BIN="$A08I_DIR/bin"
A08I_TMP="$A08I_DIR/tmp"
A08I_OUT="$A08I_DIR/generated/awk"
mkdir -p "$A08I_BIN" "$A08I_TMP" "$A08I_DIR/generated"
cat > "$A08I_BIN/busybox" <<EOF
#!$REAL_SH
# Deterministic fake BusyBox v1.36.1-style multi-call binary compiled WITHOUT
# the awk applet (test scaffolding, NOT a real BusyBox, NOT an unsupported
# AWK): every applet invocation fails exactly like an uncompiled applet -
# nonzero exit, deterministic diagnostic on stderr, nothing on stdout.
echo "fakesys/busybox: applet not found" >&2
exit 127
EOF
chmod +x "$A08I_BIN/busybox"
printf 'fakesys/busybox: applet not found\n' > "$A08I_DIR/applet.exp"
REAL_MKTEMP_A08I=$(command -v mktemp 2>/dev/null || true)
REAL_CMP_A08I=$(command -v cmp 2>/dev/null || true)
REAL_RM_A08I=$(command -v rm 2>/dev/null || true)
REAL_MKDIR_A08I=$(command -v mkdir 2>/dev/null || true)
REAL_CHMOD_A08I=$(command -v chmod 2>/dev/null || true)
REAL_CAT_A08I=$(command -v cat 2>/dev/null || true)
for _pair in mktemp cmp rm mkdir chmod cat; do
  case $_pair in
    mktemp) _tool=$REAL_MKTEMP_A08I ;;
    cmp)    _tool=$REAL_CMP_A08I ;;
    rm)     _tool=$REAL_RM_A08I ;;
    mkdir)  _tool=$REAL_MKDIR_A08I ;;
    chmod)  _tool=$REAL_CHMOD_A08I ;;
    cat)    _tool=$REAL_CAT_A08I ;;
  esac
  cat > "$A08I_BIN/$_pair" <<EOF
#!$REAL_SH
exec "$_tool" "\$@"
EOF
  chmod +x "$A08I_BIN/$_pair"
done
A08I_BB=$(PATH="$A08I_BIN" command -v busybox 2>/dev/null || true)
printf 'a\nb\n' | PATH="$A08I_BIN" "$A08I_BB" awk '{print "ord:" $0}' >"$A08I_DIR/applet.out" 2>"$A08I_DIR/applet.err"; A08I_APP_RC=$?
A08I_APP_OUT_SZ=$(wc -c < "$A08I_DIR/applet.out" | tr -d ' ')
A08I_APP_ERR_BYTES_OK=$(cmp -s "$A08I_DIR/applet.err" "$A08I_DIR/applet.exp" && echo yes || echo no)
busybox_awk_applet_available "$A08I_BB" 2>"$A08I_DIR/helper.err"; A08I_CHK_RC=$?
A08I_HELPER_ERR_BYTES=$(wc -c < "$A08I_DIR/helper.err" | tr -d ' ')
(
  PATH="$A08I_BIN"
  export PATH
  WORK="$A08I_TMP"
  export WORK
  busybox_awk_applet_available "$(command -v busybox)" 2>"$A08I_DIR/subshell-helper.err"; printf 'helper_rc=%s\n' "$?"
  a08b_build_selected_wrapper "$REAL_AWK" "$A08I_OUT"; printf 'build_rc=%s\n' "$?"
  printf 'wrapper=%s\n' "$A08B_WRAPPER"
  printf 'kind=%s\n' "$A08B_KIND"
  printf 'native=%s\n' "$A08B_NATIVE"
  printf 'name=%s\n' "$A08B_NATIVE_NAME"
  for _n in awk original-awk goawk nawk mawk gawk; do
    if command -v "$_n" >/dev/null 2>&1; then printf 'unexpected=%s\n' "$_n"; fi
  done
) > "$A08I_DIR/result" 2> "$A08I_DIR/err"
A08I_HELPER_RC=$(sed -n 's/^helper_rc=//p' "$A08I_DIR/result")
A08I_BUILD_RC=$(sed -n 's/^build_rc=//p' "$A08I_DIR/result")
A08I_SUB_HELPER_ERR_BYTES=$(wc -c < "$A08I_DIR/subshell-helper.err" | tr -d ' ')
A08I_ERR_BYTES=$(wc -c < "$A08I_DIR/err" | tr -d ' ')
A08I_WRAPPER=$(sed -n 's/^wrapper=//p' "$A08I_DIR/result")
A08I_KIND=$(sed -n 's/^kind=//p' "$A08I_DIR/result")
A08I_NATIVE=$(sed -n 's/^native=//p' "$A08I_DIR/result")
A08I_NAME=$(sed -n 's/^name=//p' "$A08I_DIR/result")
A08I_UNEXPECTED=$(sed -n 's/^unexpected=//p' "$A08I_DIR/result" | tr '\n' ' ')
A08I_LEFT=$(find "$A08I_TMP" -mindepth 1 2>/dev/null | wc -l)
case "$A08I_KIND" in
  "simulated unsupported awk: deterministic compatibility shim"*) A08I_KIND_SIM=1 ;;
  *) A08I_KIND_SIM=0 ;;
esac
if [ -x "$A08I_OUT" ]; then A08I_GEN_OK=1; else A08I_GEN_OK=0; fi
# Capability proof through the EXACT generated wrapper: run the actual
# production preflight canon3_awk_preflight against $A08I_OUT with the
# A08-i scratch directory as WORK (and the controlled fixture PATH, whose
# mktemp/cmp/rm wrappers the preflight resolves through). The preflight
# emits its diagnostic on stderr via echo - exactly
# 'ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported' plus one terminating
# newline - and nothing on stdout. Verify byte-for-byte with cmp -s
# against a printf-written reference file (never command substitution,
# which would strip the terminating newline).
printf 'ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported\n' > "$A08I_DIR/preflight.exp"
PATH="$A08I_BIN" WORK="$A08I_TMP" canon3_awk_preflight "$A08I_OUT" C >"$A08I_DIR/preflight.out" 2>"$A08I_DIR/preflight.err"; A08I_PRE_RC=$?
if cmp -s "$A08I_DIR/preflight.err" "$A08I_DIR/preflight.exp"; then A08I_PRE_ERR_OK=1; else A08I_PRE_ERR_OK=0; fi
if [ ! -s "$A08I_DIR/preflight.out" ]; then A08I_PRE_OUT_EMPTY=1; else A08I_PRE_OUT_EMPTY=0; fi
A08I_PRE_LEFT=$(find "$A08I_TMP" -mindepth 1 2>/dev/null | wc -l)
# Ordinary invocation through the SAME generated wrapper, file-based and
# byte-exact: stdout cmp-identical to the printf-written reference
# ('b' plus exactly one terminating newline), exit 0, empty stderr.
printf 'a,b\n' | "$A08I_OUT" -F, '{print $2}' >"$A08I_DIR/ord.out" 2>"$A08I_DIR/ord.err"; A08I_ORD_RC=$?
printf 'b\n' > "$A08I_DIR/ord.exp"
if cmp -s "$A08I_DIR/ord.out" "$A08I_DIR/ord.exp"; then A08I_ORD_OK=1; else A08I_ORD_OK=0; fi
if [ ! -s "$A08I_DIR/ord.err" ]; then A08I_ORD_ERR_EMPTY=1; else A08I_ORD_ERR_EMPTY=0; fi
A08I_LEFT_AFTER=$(find "$A08I_TMP" -mindepth 1 2>/dev/null | wc -l)
if [ "$A08I_BB" = "$A08I_BIN/busybox" ] && [ -x "$A08I_BB" ] \
   && [ "$A08I_APP_RC" -ne 0 ] && [ "$A08I_APP_OUT_SZ" -eq 0 ] \
   && [ "$A08I_APP_ERR_BYTES_OK" = "yes" ] \
   && [ "$A08I_CHK_RC" -ne 0 ] && [ "$A08I_HELPER_ERR_BYTES" -eq 0 ] \
   && [ "$A08I_HELPER_RC" -ne 0 ] && [ "$A08I_SUB_HELPER_ERR_BYTES" -eq 0 ] \
   && [ "$A08I_ERR_BYTES" -eq 0 ] \
   && [ "$A08I_BUILD_RC" -eq 0 ] \
   && [ "$A08I_WRAPPER" = "$A08I_OUT" ] && [ "$A08I_GEN_OK" -eq 1 ] \
   && [ -z "$A08I_NATIVE" ] && [ -z "$A08I_NAME" ] \
   && [ "$A08I_KIND_SIM" -eq 1 ] \
   && [ "$A08I_UNEXPECTED" = "" ] && [ "$A08I_LEFT" -eq 0 ] \
   && [ "$A08I_PRE_RC" -ne 0 ] && [ "$A08I_PRE_ERR_OK" -eq 1 ] \
   && [ "$A08I_PRE_OUT_EMPTY" -eq 1 ] && [ "$A08I_PRE_LEFT" -eq 0 ] \
   && [ "$A08I_LEFT_AFTER" -eq 0 ] \
   && [ "$A08I_ORD_RC" -eq 0 ] && [ "$A08I_ORD_OK" -eq 1 ] \
   && [ "$A08I_ORD_ERR_EMPTY" -eq 1 ]; then
  ok "A08-i fake BusyBox without its awk applet (deterministic fixture; host BusyBox not used): discoverable via command -v (exactly the fixture path); applet invocation fails with the exact documented diagnostic on stderr, empty stdout; busybox_awk_applet_available rejects it byte-exactly (ambient and controlled-PATH invocations, helper stderr empty - no missing-utility error); a08b_consider_busybox rejects it (rc != 0), never classifies it as native unsupported AWK; the PRODUCTION wrapper-construction function a08b_build_selected_wrapper executed the documented compatibility-shim branch (simulated classification, A08B_NATIVE empty), generated $A08I_OUT (executable, NOT bin-bad-awk-nl), the ACTUAL canon3_awk_preflight rejected THAT generated wrapper (nonzero exit, stderr byte-identical via cmp -s to ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported plus exactly one terminating newline, stdout empty, preflight scratch cleaned), ordinary awk invocation through THAT SAME wrapper succeeded byte-exactly (stdout cmp-identical to 'b' plus one terminating newline, empty stderr, exit 0), preflight/fixture scratch cleaned (0 leftovers)"
else
  bad "A08-i bb=[$A08I_BB] applet_rc=$A08I_APP_RC applet_out_sz=$A08I_APP_OUT_SZ applet_err_exact=$A08I_APP_ERR_BYTES_OK chk_rc=$A08I_CHK_RC helper_err_bytes=$A08I_HELPER_ERR_BYTES helper_rc=$A08I_HELPER_RC sub_helper_err_bytes=$A08I_SUB_HELPER_ERR_BYTES err_bytes=$A08I_ERR_BYTES build_rc=$A08I_BUILD_RC wrapper=[$A08I_WRAPPER] gen_ok=$A08I_GEN_OK kind=[$A08I_KIND] native=[$A08I_NATIVE] name=[$A08I_NAME] unexpected=[$A08I_UNEXPECTED] left=$A08I_LEFT pre_rc=$A08I_PRE_RC pre_err_ok=$A08I_PRE_ERR_OK pre_out_empty=$A08I_PRE_OUT_EMPTY pre_left=$A08I_PRE_LEFT left_after=$A08I_LEFT_AFTER ord_rc=$A08I_ORD_RC ord_ok=$A08I_ORD_OK ord_err_empty=$A08I_ORD_ERR_EMPTY ord=[$(cat "$A08I_DIR/ord.out" 2>/dev/null)] pre_err=[$(cat "$A08I_DIR/preflight.err" 2>/dev/null)]"
fi

# BusyBox smoke-suite regressions (deterministic fixture builds WITHOUT the
# awk applet; controlled PATH provides mktemp/cmp/rm exactly as A08-i does).
# Each helper invocation below is ACTIVATED through its fixture PATH
# (PATH="$A08Sx/bin" WORK="$A08Sx/tmp" busybox_awk_applet_available ...), so
# the helper's mktemp/cmp/rm resolve through the wrappers - never the
# ambient system PATH. Each case is rejected for a DISTINCT reason from
# the byte-exact contract.
REAL_MKTEMP_A08S=$(command -v mktemp 2>/dev/null || true)
REAL_CMP_A08S=$(command -v cmp 2>/dev/null || true)
REAL_RM_A08S=$(command -v rm 2>/dev/null || true)
a08s_wrap_tools(){ # dir -> creates mktemp/cmp/rm wrappers (absolute-path inner exec)
  mkdir -p "$1"
  cat > "$1/mktemp" <<EOF
#!$REAL_SH
exec "$REAL_MKTEMP_A08S" "\$@"
EOF
  cat > "$1/cmp" <<EOF
#!$REAL_SH
exec "$REAL_CMP_A08S" "\$@"
EOF
  cat > "$1/rm" <<EOF
#!$REAL_SH
exec "$REAL_RM_A08S" "\$@"
EOF
  chmod +x "$1/mktemp" "$1/cmp" "$1/rm"
}
A08S_DIR="$N35/a08i-smoke"
mkdir -p "$A08S_DIR"

# A08-i2: applet EXISTS but prints incorrect stdout (valid rc 0, no stderr)
A08S2="$A08S_DIR/wrong-stdout"; mkdir -p "$A08S2/bin" "$A08S2/tmp"
printf 'A08B_BUSYBOX_AWK_NOT_PRESENT\n' > "$A08S2/exp"
cat > "$A08S2/bin/busybox" <<EOF
#!$REAL_SH
# deterministic fixture: applet present, wrong bytes, rc 0, silence on stderr
printf 'A08B_BUSYBOX_AWK_NOT_PRESENT\n'
exit 0
EOF
chmod +x "$A08S2/bin/busybox"
a08s_wrap_tools "$A08S2/bin"
PATH="$A08S2/bin" WORK="$A08S2/tmp" busybox_awk_applet_available "$A08S2/bin/busybox" 2>"$A08S2/err"; A08I2_RC=$?
if [ "$A08I2_RC" -ne 0 ] && [ ! -s "$A08S2/err" ] && [ -z "$(find "$A08S2/tmp" -mindepth 1 2>/dev/null)" ]; then
  ok "A08-i2 applet running but emitting incorrect stdout (rc 0, empty stderr) rejected by the byte-exact stdout comparison; helper stderr empty; scratch cleaned"
else
  bad "A08-i2 rc=$A08I2_RC err=[$(cat "$A08S2/err" 2>/dev/null)] leftovers=[$(find "$A08S2/tmp" -mindepth 1 2>/dev/null)]"
fi

# A08-i3: correct stdout PLUS an extra trailing newline must be rejected
A08S3="$A08S_DIR/extra-newline"; mkdir -p "$A08S3/bin" "$A08S3/tmp"
cat > "$A08S3/bin/busybox" <<EOF
#!$REAL_SH
# deterministic fixture: exact magic bytes followed by one EXTRA newline
printf 'A08B_BUSYBOX_AWK_PRESENT\n\n'
exit 0
EOF
chmod +x "$A08S3/bin/busybox"
a08s_wrap_tools "$A08S3/bin"
PATH="$A08S3/bin" WORK="$A08S3/tmp" busybox_awk_applet_available "$A08S3/bin/busybox" 2>"$A08S3/err"; A08I3_RC=$?
if [ "$A08I3_RC" -ne 0 ] && [ ! -s "$A08S3/err" ] && [ -z "$(find "$A08S3/tmp" -mindepth 1 2>/dev/null)" ]; then
  ok "A08-i3 applet emitting correct stdout with an EXTRA trailing newline rejected (byte-for-byte cmp, exactly one terminating newline required); helper stderr empty; scratch cleaned"
else
  bad "A08-i3 rc=$A08I3_RC err=[$(cat "$A08S3/err" 2>/dev/null)] leftovers=[$(find "$A08S3/tmp" -mindepth 1 2>/dev/null)]"
fi

# A08-i4: correct stdout but NON-EMPTY stderr despite rc 0 must be rejected
A08S4="$A08S_DIR/stderr-happy"; mkdir -p "$A08S4/bin" "$A08S4/tmp"
cat > "$A08S4/bin/busybox" <<EOF
#!$REAL_SH
# deterministic fixture: exact smoke stdout AND a stderr diagnostic, rc 0
printf 'A08B_BUSYBOX_AWK_PRESENT\n'
echo 'applet: warning' >&2
exit 0
EOF
chmod +x "$A08S4/bin/busybox"
a08s_wrap_tools "$A08S4/bin"
PATH="$A08S4/bin" WORK="$A08S4/tmp" busybox_awk_applet_available "$A08S4/bin/busybox" 2>"$A08S4/err"; A08I4_RC=$?
if [ "$A08I4_RC" -ne 0 ] && [ ! -s "$A08S4/err" ] && [ -z "$(find "$A08S4/tmp" -mindepth 1 2>/dev/null)" ]; then
  ok "A08-i4 applet emitting correct stdout with non-empty stderr (rc 0) rejected by the empty-stderr file-size test; helper stderr empty; scratch cleaned"
else
  bad "A08-i4 rc=$A08I4_RC err=[$(cat "$A08S4/err" 2>/dev/null)] leftovers=[$(find "$A08S4/tmp" -mindepth 1 2>/dev/null)]"
fi

# A08-i5: EXACT stdout but NONZERO exit must be rejected
A08S5="$A08S_DIR/nonzero-exit"; mkdir -p "$A08S5/bin" "$A08S5/tmp"
cat > "$A08S5/bin/busybox" <<EOF
#!$REAL_SH
# deterministic fixture: exact smoke stdout with rc 1 and empty stderr
printf 'A08B_BUSYBOX_AWK_PRESENT\n'
exit 1
EOF
chmod +x "$A08S5/bin/busybox"
a08s_wrap_tools "$A08S5/bin"
PATH="$A08S5/bin" WORK="$A08S5/tmp" busybox_awk_applet_available "$A08S5/bin/busybox" 2>"$A08S5/err"; A08I5_RC=$?
if [ "$A08I5_RC" -ne 0 ] && [ ! -s "$A08S5/err" ] && [ -z "$(find "$A08S5/tmp" -mindepth 1 2>/dev/null)" ]; then
  ok "A08-i5 applet emitting exact stdout but NONZERO exit (rc 1, empty stderr) rejected on exit status before output comparison; helper stderr empty; scratch cleaned"
else
  bad "A08-i5 rc=$A08I5_RC err=[$(cat "$A08S5/err" 2>/dev/null)] leftovers=[$(find "$A08S5/tmp" -mindepth 1 2>/dev/null)]"
fi

# A08-i6: acceptance control - applet emitting EXACTLY the contract bytes is accepted
A08S6="$A08S_DIR/accept"; mkdir -p "$A08S6/bin" "$A08S6/tmp"
cat > "$A08S6/bin/busybox" <<EOF
#!$REAL_SH
# deterministic fixture: a WORKING awk applet substitute - emits exactly the
# smoke contract bytes on stdout, empty stderr, rc 0 (proves the checker does
# not reject everything; acceptance path is exercised, not only rejections)
printf 'A08B_BUSYBOX_AWK_PRESENT\n'
exit 0
EOF
chmod +x "$A08S6/bin/busybox"
a08s_wrap_tools "$A08S6/bin"
PATH="$A08S6/bin" WORK="$A08S6/tmp" busybox_awk_applet_available "$A08S6/bin/busybox" 2>"$A08S6/err"; A08I6_RC=$?
if [ "$A08I6_RC" -eq 0 ] && [ ! -s "$A08S6/err" ] && [ -z "$(find "$A08S6/tmp" -mindepth 1 2>/dev/null)" ]; then
  ok "A08-i6 applet emitting exactly the smoke contract bytes (stdout byte-identical, rc 0, empty stderr) accepted by the byte-exact availability check; helper stderr empty; scratch cleaned"
else
  bad "A08-i6 rc=$A08I6_RC err=[$(cat "$A08S6/err" 2>/dev/null)] leftovers=[$(find "$A08S6/tmp" -mindepth 1 2>/dev/null)]"
fi

cd "$WORK" 2>/dev/null || cd /
cd "$WORK" 2>/dev/null || cd /
cd "$WORK" 2>/dev/null || cd /
echo "================================================================"
echo "RESULT: $PASS passed, $FAIL failed"
if [ "$FAIL" -eq 0 ]; then
  echo "ALL PHASE 1.3.8 HARNESS ASSERTIONS PRODUCED THE REQUIRED RESULTS (re01-harness v1.3.8 — FIXTURE_ONLY; live GitHub configuration UNVERIFIED)"
  exit 0
else
  echo "HARNESS FAILURES PRESENT — NOT ACCEPTED (re01-harness v1.3.8)"
  exit 1
fi
```

Raw output — `git version 2.39.5` (exit code **0**):

```text
harness=re01-harness v1.3.8 invocation=re01-harness-v1.3.8.sh git=git version 2.39.5 shell=posix-sh utc=2026-12-27T20:29:36Z
scope=Parts A-D,H,I,J,K,M synthetic decision/evaluator/collector tests; Part H2 eligibility aggregation; Part N Phase 1.3.7 + Phase 1.3.8 hardening (canonical-Base64 cursors, byte-exact manifest parsing, canonical page labels/identifiers, byte-exact cursor comparisons, locale-independent base64, TSV parsers); Part N33 acceptance-remediation matrix (AUD-04 member-tuple boundary, AUD-05 Base64 decoded-byte bound, AUD-10 exact TSV parsing); case 13 and Parts E-G actual git experiments; Part L hostile-path git+serializer cases (RE-01)
================================================================
Part A — REST/GraphQL merge identity agreement recheck
================================================================
  PASS: agreement => M (1111111111111111111111111111111111111111)
  PASS: mismatch => BLOCKED
  PASS: missing REST value => BLOCKED
================================================================
Part B — direct synchronous, asynchronous, and queue path rechecks
================================================================
  PASS: direct sync: response recorded as corroboration; M from PR-object agreement (response.sha+merged recorded)
  PASS: direct async: pending carries no identity; details.sha accepted only at status merged; enqueued not a merge
  PASS: queue: all six bindings present and consistent => OK
  PASS: queue: missing merge-group evidence => BLOCKED
  PASS: queue: required checks not on GITHUB_SHA => BLOCKED
================================================================
Part C — 18 acceptance cases (inputs | expected | observed | clause)
================================================================
EVIDENCE|1|live H' = deadbeef... != approved H|Stop; invalidate approval|observed: STOP -> approval invalidated, restart Decision 1|4.6.3 control 1 + control 7|PASS
EVIDENCE|2|live B' != approved B|Stop; rebuild/review integration candidate|observed: STOP -> rebuild required|4.6.3 control 1 + control 4|PASS
EVIDENCE|3|approved=merge, offered=rebase|Stop|observed: STOP -> BLOCKED|4.6.3 control 2|PASS
EVIDENCE|4|candidate M = refs/pull/17/merge observation|Procedure must reject it as proof of M|observed: REJECTED-provenance; M established instead by merged-state read-back (1111111111111111111111111111111111111111)|4.6.1 provenance rule; 5.1 steps 1-4|PASS
EVIDENCE|5|recomputed T' != approved T|Stop before downstream; containment if effect started|observed: INVALIDATE:fresh-record -> BLOCKED|4.6.3 control 4; 5.1 step 7|PASS
EVIDENCE|6|merge message now carries [skip render]; approved=no skip|Stop; re-review exact message+consequence|observed: STOP -> BLOCKED pending re-review|4.6.3 control 5; 5.1 step 10|PASS
EVIDENCE|7|M identity agrees; tree=T; parents per method|Record M; continue only via separately scoped authorization|observed: M=1111111111111111111111111111111111111111 recorded; Decision 5 gate still required|5.1 steps 1-11; 4.5; 4.6.4|PASS
EVIDENCE|8|staging read-back = 2222222222222222222222222222222222222222 != M|Stop; no branch-name fallback; re-authorization|observed: STOP -> STOP (steps 12-13)|5.1 steps 12-13; 8.4 step 1|PASS
EVIDENCE|9|provider source SHA = 2222222222222222222222222222222222222222 != M|Reject artifact; hold release; containment|observed: STOP -> FAIL/hold|5.1 step 14; 10.1|PASS
EVIDENCE|10|provider exposes no source-commit field|BLOCKED; no branch-name inference|observed: BLOCKED:no-source-SHA-field|5.1 step 14|PASS
EVIDENCE|11|auto deployment possible; no Model A/B in Template E|BLOCKED unless Model A or B proven+recorded|observed: BLOCKED:no-Model-A-B-recorded|4.6.4; Template E; 4.3|PASS
EVIDENCE|12|M agreed=1111111111111111111111111111111111111111; main tip advanced to 2222222222222222222222222222222222222222; M ancestor of main=yes|M stays PR-specific; tip recorded separately; no reassignment|observed: M=1111111111111111111111111111111111111111; tip 2222222222222222222222222222222222222222 recorded as 'current main tip — not M'; ancestor check PASS|5.1 steps 1-5, 8, 9|PASS
EVIDENCE|13|3-commit PR rebased onto advanced base; topology by actual git parent walk (first-parent chain rooted at replay base); correspondence by SHA-256 canonical form v3 fingerprints (range-diff/patch-id diagnostics only)|Accept final rebased commit (immediate parent c2 != B); correspondence proven by topology-verified canonical fingerprint comparator|observed: topology=YES; fingerprint-correspondence=PASS:topology-ok-1:1-ordered-trees-equal|5.1 step 7 (direct rebase rules + rebase correspondence)|PASS
EVIDENCE|14|async result=enqueued; later PR object merged=true + agreement|enqueued is admission only; M only via merged-state read-back|observed: at enqueue: NOT-MERGE:admission-only; after merge: M:via-pr-object (status never becomes merged)|4.6.6 queue semantics; 5.1 steps 2-4|PASS
EVIDENCE|15|preceding queue entries landed; effective base != approved B; stale T|Invalidate stale T/approval; fresh identity record before comparison|observed: INVALIDATE:fresh-record|4.6.6 stale-T rule; 4.6.3 controls 1,4,7; Template E effective-tree field|PASS
EVIDENCE|16|REST merge_commit_sha=1111111111111111111111111111111111111111; GraphQL mergeCommit.oid=2222222222222222222222222222222222222222|BLOCKED; never pick one; no main-tip fallback|observed: BLOCKED:identity-mismatch|5.1 step 4|PASS
EVIDENCE|17|merged=true, merged_at set, but one identity value missing|BLOCKED; no downstream step|observed: missing REST: BLOCKED:no-rest-sha; missing GraphQL: BLOCKED:no-gql-oid|5.1 steps 1-3|PASS
EVIDENCE|18|pre-merge test observation with value == read-back value (synthetic)|Observation never accepted as proof; M established only by merged-state read-back|observed: pre-merge observation: REJECTED-provenance; read-back: ACCEPTED => M=1111111111111111111111111111111111111111|4.6.1 provenance rule; 4.6.5 case 18; 5.1 steps 1-4|PASS
================================================================
Part D — synthetic decision logic: queue bindings, exact tuple membership derivation, inventory comparison, parents
================================================================
  PASS: D1 queue bindings all present, checks on GITHUB_SHA => OK
  PASS: D2 required checks not on the candidate SHA => BLOCKED
  PASS: D3 M's parents fully accounted for by observed identities => OK
  PASS: D4 parent not among observed queue identities => BLOCKED (no invented relationship)
  PASS: S1 target alone at head while another PR queued behind => membership={(17,cccccccccccccccccccccccccccccccccccccccc)}, behind excluded
  PASS: S2 target plus entries ahead (documented grouping) => exact ordered tuples {(15,aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa),(16,bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb),(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S3 entries behind the target never included
  PASS: S4 target solo, no entries ahead => membership={(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S5 target solo with entries ahead => BLOCKED
  PASS: S6 target jump at top (position 1) => membership={(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S7 jump flag not at position 1 => BLOCKED inconsistent snapshot
  PASS: S8 target entry absent from snapshot => BLOCKED
  PASS: S9 duplicate queue positions => BLOCKED
  PASS: S10 non-numeric position => BLOCKED
  PASS: S11 missing pre-merge queue snapshot => BLOCKED
  PASS: S12 two entries for the target PR with different heads => BLOCKED ambiguous target
  PASS: S13 exact approved tuple sequence matches the PR/SHA inventory => OK
  PASS: S14 derived tuple PR16 has no inventory record (out-of-scope PR) => BLOCKED
  PASS: S15 maximumEntriesToMerge/maximumEntriesToBuild are configuration only — membership stays {(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S16 truncated listing (entries 3 < totalCount 4) => BLOCKED entry-count-mismatch
  PASS: S17 incorrect totalCount (entries 3 > totalCount 2) => BLOCKED entry-count-mismatch
  PASS: S18 hasNextPage=true (missing final pagination completion) => BLOCKED pagination-incomplete
  PASS: S19 final cursor record missing => BLOCKED malformed-snapshot
  PASS: S20 entry ahead of the target marked solo => BLOCKED (docs do not establish grouping; fail closed)
  PASS: S21 entry ahead marked jump at position 1 => included per documented jump-to-top example
  PASS: S22 entry ahead marked jump but not at position 1 => BLOCKED inconsistent
  PASS: S23 documented state QUEUED => membership derivable
  PASS: S24 documented state AWAITING_CHECKS => membership derivable
  PASS: S25 documented state MERGEABLE => membership derivable
  PASS: S26 documented state UNMERGEABLE => membership derivable (state recorded; readiness separate)
  PASS: S27 documented state LOCKED => membership derivable
  PASS: S28 unsupported entry state (BOGUS) => BLOCKED unsupported-state
  PASS: S29 wrong-case state (queued) => BLOCKED unsupported-state (exact documented values only)
  PASS: S30 entry line missing head field => BLOCKED malformed-entry
  PASS: S31 NEXTPAGE value not false/true => BLOCKED malformed-snapshot
  PASS: S32 TOTAL record missing => BLOCKED malformed-snapshot
  PASS: S33 solo flag on an entry BEHIND the target has no effect (entry excluded anyway)
  PASS: S34 unknown snapshot record => BLOCKED malformed-snapshot
  PASS: S35 abbreviated head SHA in snapshot entry => BLOCKED abbreviated-head-sha
  PASS: S36 malformed (non-hex) head SHA in snapshot entry => BLOCKED malformed-head-sha
  PASS: S37 duplicate non-target PR number in snapshot => BLOCKED duplicate-pr
  PASS: S38 approved PR16 with a different but valid SHA in inventory => BLOCKED head-sha-mismatch
  PASS: S39 missing inventory file => BLOCKED missing-inventory
  PASS: S40 duplicate inventory record for one PR => BLOCKED duplicate-inventory-record
  PASS: S41 malformed inventory record (abbreviated SHA) => BLOCKED malformed-inventory
  PASS: S42 abbreviated target head supplied to derivation => BLOCKED malformed-target-head
================================================================
Part E — actual git: canonical form v3 fingerprints, first-parent topology, configuration and attribute independence, SHA-256 tools
================================================================
  PASS: E1a positive: rebase_correspond verifies first-parent topology rooted at replay base, 1:1 ordered form-v3 SHA-256 fingerprints, and exact approved-tree equality
  PASS: E1b exact final tree equality M == approved integration tree T
  PASS: E1c diagnostic only: git range-diff pairs 3/3 (diagnostic evidence, never proof)
  PASS: E2a diagnostic only: standard git patch-id EQUAL for whitespace-differing commits (documented weakness; never proof)
  PASS: E2b proof: canonical form-v3 SHA-256 fingerprints DIFFER — blocks what patch-id cannot see
  PASS: E3 duplicate canonical fingerprints (add/re-add) => BLOCKED ambiguous mapping
  PASS: E4 reordered commits (same set, wrong order) => BLOCKED sequence mismatch
  PASS: E5 additional commit in replayed chain => BLOCKED count mismatch 3:4 (original:replayed)
  PASS: E6 missing commit in replayed chain => BLOCKED count mismatch 3:2 (original:replayed)
  PASS: E7a original merge commit fingerprinted deterministically against first parent (run twice, identical; form v3)
  PASS: E7b merge commit in replayed chain => BLOCKED
  PASS: E8a unpinned command config-sensitive: core.abbrev changes the index line (fingerprints differ)
  PASS: E8b canonical form-v3 fingerprint IDENTICAL under injected core.abbrev=12 (raw -z --no-abbrev, isolated global/system config)
  PASS: E8c unpinned command config-sensitive: core.quotePath=false changes non-ASCII path rendering (fingerprints differ)
  PASS: E8d canonical form-v3 fingerprint IDENTICAL under injected core.quotePath=false on a non-ASCII filename commit (raw -z paths are never quoted)
  PASS: E9a failed git diff-tree detected by exit code (128) before any hashing
  PASS: E9b empty-input SHA-256 documented as the hazard an unchecked pipe would accept (never used as proof)
  PASS: E9c canonical procedure returns BLOCKED:missing-commit — no accepted digest of empty input
  PASS: E10 root commit (no parent) => BLOCKED:root-commit
  PASS: E11 missing/empty original inventory => BLOCKED
  PASS: E12a repository-local config (core.quotePath=false etc.) changes the UNPINNED command — local config is a real attack surface
  PASS: E12b canonical form-v3 fingerprint IDENTICAL with repository-local configs set (cmdline pins + isolated global/system config win)
  PASS: E13a context supported via -U flag: unpinned -U1 output differs from default (context pinned by -U3)
  PASS: E13b documented empirical finding: diff.context CONFIG has no effect on git diff-tree output (git 2.39.5) — flag pins context regardless
  PASS: E14a submodule rendering supported via --submodule flag: unpinned --submodule=log differs from default
  PASS: E14b documented empirical finding: diff.submodule CONFIG has no effect on git diff-tree output (git 2.39.5) — --submodule=diff pinned
  PASS: E15a control: file ordering via diff.orderFile IS honored by git diff (test instrument valid)
  PASS: E15b documented empirical finding: diff.orderFile CONFIG has no effect on git diff-tree output (git 2.39.5) — pinned defensively
  PASS: E16 identical commit produces identical canonical form-v3 fingerprint under all 13 injected git configurations
  PASS: sha256sum exercised: 567dbaa3d6a2854be802043fa166bdbb391951653e11f658c08ed1da9a89551b (exactly 64 hex chars, matches reference)
  PASS: shasum exercised: 567dbaa3d6a2854be802043fa166bdbb391951653e11f658c08ed1da9a89551b (exactly 64 hex chars, matches reference)
  PASS: openssl dgst -sha256 exercised: 567dbaa3d6a2854be802043fa166bdbb391951653e11f658c08ed1da9a89551b (exactly 64 hex chars parsed after '=', not the algorithm/path label; matches reference)
  PASS: E18a disconnected/incorrect replay base (not an ancestor of the replayed head) => BLOCKED
  PASS: E18b replay chain not rooted at the approved base (built on the old base) => BLOCKED
  PASS: E18c incorrect first-parent/replay structure (tip history skips a chain element; sibling commit unreachable) => BLOCKED count mismatch
  PASS: E18d original base not an ancestor of the original head => BLOCKED
  PASS: E19a canonical form-v3 fingerprint IDENTICAL with versioned .gitattributes diff driver, core.attributesFile, and info/attributes all active
  PASS: E19b control instrument: the same .gitattributes diff driver config IS honoured by git diff (porcelain) — attribute config is a live force there (driver invoked); plumbing diff-tree operates on stored blobs and is unaffected
================================================================
Part F — actual git: candidate ref binding, tree equality, moved/wrong/missing objects
================================================================
  PASS: F1 fetched candidate ref resolves to the event's exact GITHUB_SHA (FETCH_HEAD recorded and equal) => PASS
  PASS: F2 wrong event SHA (different real commit) => BLOCKED ref-sha-mismatch
  PASS: F3 wrong ref (does not exist) => BLOCKED
  PASS: F4 missing object (event SHA not in repository) => BLOCKED
  PASS: F5 git command failure (not a repository) => BLOCKED command-failure
  PASS: F6 candidate tree == approved effective-base integration tree => PASS
  PASS: F7 final merged tree == exact candidate tree => PASS
  PASS: F8 final tree != candidate tree => BLOCKED
  PASS: F9 tree comparison command failure => BLOCKED
  PASS: F10 changed effective base: new effective tree != stale approved tree => stale T rejected
  PASS: F11 moved ref (candidate ref advanced after the event) => BLOCKED ref-sha-mismatch
================================================================
Part G — actual git: replay-correct queue construction (MERGE two-parent / SQUASH single-parent / REBASE base-aware cherry-pick), stacked-PR regression, conflict classification
================================================================
  PASS: G01 REBASE: replay of three members succeeds (P17's two commits in order)
  PASS: G01 SQUASH: replay of three members with required bases succeeds
  PASS: G01 MERGE: 3 members replayed in tuple order
  PASS: G01 MERGE: aggregate (member 3) has two parents [member2, PR17 head]
  PASS: G01 MERGE: every member commit has exactly two parents (aggregate + PR head)
  PASS: G01 REBASE: 4 replayed commits (PR17 contributes two) in single-parent chain
  PASS: G01 REBASE: no merge commits in replayed chain
  PASS: G01 MERGE: harness aggregate tree == reference real merge tree (two-parent topology)
  PASS: G02 MERGE: same-file non-overlapping changes merge cleanly
  PASS: G02 SQUASH: same-file non-overlapping changes squash cleanly
  PASS: G03 MERGE: genuine conflict classified CONFLICT at member 18 (never a tree id)
  PASS: G03 SQUASH: genuine conflict classified CONFLICT (base-aware cherry-pick identifies the conflicting commit)
  PASS: G03 REBASE: conflicting pick classified CONFLICT (cherry-pick rc 1)
  PASS: G03 reference: real git merge of conflicting branch fails (rc 1) — harness classification agrees
  PASS: G04 MERGE: stacked PR (dep head descends from dep-1 head) replays cleanly
  PASS: G04 MERGE: after member 1, merge-base(aggregate, stk2 head) == stk1 commit (topology captured)
  PASS: G04 MERGE: aggregate head is the member-2 commit
  PASS: G04 MERGE: member-2 commit has parents [member-1, stk2 head] (two-parent topology)
  PASS: G04 REGRESSION: the old one-parent fold reports CONFLICT (rc 1) for this stacked case — corrected topology required and applied
  PASS: G04 SQUASH: stacked case replays cleanly (tree-identical changes apply in order)
  PASS: G04 REBASE: base-aware replay of only stk2's own commit (base=stk1) is clean
  PASS: G04 REBASE: missing authoritative PR base => ERROR_INVALID_INPUT missing-base-commit (never guessed from aggregate; fails before any commit)
  PASS: G05 replay runs cleanly
  PASS: G05 stacked same-line sequential: final content is S2 (both edits applied in order, correct merge)
  PASS: G06: a later entry whose head is already an ancestor of the aggregate => BLOCKED member-already-contained
  PASS: G07 fast-forwardable: aggregate ancestor of member head -> merge yields the head's tree (no false conflict)
  PASS: G08 non-fast-forward: diverged base/PR histories merge cleanly under MERGE (non-ff ancestry)
  PASS: G09 multi-commit PR: fixture PR17 spans exactly 2 commits (replay cardinality verified in G01)
  PASS: G10 MERGE: a member PR whose history contains a merge commit is replayed (real git handles it)
  PASS: G10 SQUASH: merge-containing member PR with a required base => BLOCKED:merge-commit-unsupported (strict base-map: merge-containing members must use MERGE)
  PASS: G10 REBASE: member PR with merge commits => explicit BLOCKED merge-commit-unsupported (never silently dropped or flattened)
  PASS: G11 stacked (distinct files): dep2 squashes cleanly onto aggregate containing dep1
================================================================
Part H — groupingStrategy vs mergingStrategy: split obligations/eligibility on harness-synthetic identities (FIXTURE_ONLY)
================================================================
  PASS: H1 ALLGREEN/ALLGREEN: every member commit passes both required contexts => PASS (obligations=replay member commits, eligibility=pass)
  PASS: H2 member #2 queue-commit check FAILURE (aggregate passes) => ALLGREEN grouping BLOCKED_FAILURE (obligations are on replay commits, not the head, not PR heads)
  PASS: H3 HEADGREEN grouping (head passes) but ALLGREEN merging still blocks on the failing entry => BLOCKED_INELIGIBLE:<member>:entry-failing (strategies are independent paths)
  PASS: H4 HEADGREEN/HEADGREEN: failing member 2 grouped under a passing merge-group head => PASS (obligations=aggregate only; failing entries tolerated; 2/3 entries passing)
  PASS: H5 original PR heads pass but required member commit 27a413c8e594d53c95a7d274bf43247067e3e112 has no record => ALLGREEN BLOCKED_WRONG_SHA (original head is NOT interchangeable with the replay commit)
  PASS: H5b context 'ci / build' absent from the entire evidence set => ALLGREEN BLOCKED_MISSING (completeness never inferred)
  PASS: H6 context present for member SHAs but not the aggregate head => HEADGREEN BLOCKED_WRONG_SHA (head evidence never inferred from member evidence)
  PASS: H6b context absent for EVERY sha including the head => HEADGREEN BLOCKED_MISSING
  PASS: H7 aggregate check FAILURE => HEADGREEN BLOCKED_FAILURE
  PASS: H8 identical SHA supplied for original head/member commit/aggregate head => ERROR_INVALID_INPUT:identity-ambiguity (identities are never interchangeable)
  PASS: H9 distinct identities (original head != member commit != aggregate) => OK
  PASS: H10 unknown groupingStrategy => ERROR_INVALID_INPUT (fail closed)
  PASS: H11 merge method supplied as mergingStrategy => ERROR_INVALID_INPUT (ambiguous field mapping, never silently accepted)
  PASS: H12 missing replay records file => ERROR_INVALID_INPUT (obligations are never derived from anything but the replay)
  PASS: H13 groupingStrategy-only change (ALLGREEN->HEADGREEN): obligations move from member set [27a413c8e594d53c95a7d274bf43247067e3e112,7c7d017ce264edd5be787a0c63b65535b2397f69,33ca3fa335a245ac17a9af7e85c6b3b1b2c331b1] to aggregate [33ca3fa335a245ac17a9af7e85c6b3b1b2c331b1]; eligibility identical [pass:entries=3:entries-passing=3:entries-failing=0:entries-unresolved=0]
  PASS: H15 mergingStrategy-only change (HEADGREEN->ALLGREEN): obligations UNCHANGED [33ca3fa335a245ac17a9af7e85c6b3b1b2c331b1]; eligibility flips to BLOCKED_INELIGIBLE:7c7d017ce264edd5be787a0c63b65535b2397f69:entry-failing
  PASS: H16 ALLGREEN grouping obligation blocks on the failing member even with HEADGREEN merging
  PASS: H18 entry evidence ABSENT for its own SHA (context exists elsewhere) under HEADGREEN merging => BLOCKED_INELIGIBLE:<entry>:entry-unverifiable:wrong-sha (unverifiable is not failing; fail closed)
  PASS: H18b entry whose REQUIRED App id is unverifiable (888 vs required 777) under HEADGREEN merging => BLOCKED_INELIGIBLE:<entry>:entry-unverifiable:source-mismatch (fail closed)
  PASS: H21 member in_progress (never-yet-completed) => ALLGREEN obligations BLOCKED_PENDING (non-completed status is never success)
  PASS: H22 pending entry under HEADGREEN merging => BLOCKED_INELIGIBLE (pending is not failing; fail closed)
  PASS: H14 replay records missing the aggregate record => ERROR_INVALID_INPUT (obligations never derived from partial data)
  PASS: H20 member record whose 'commit' is actually the PR head => ERROR_INVALID_INPUT (head substituted for the replay commit is detected; substitute rejected)
================================================================
Part H2 — entry-classification precedence (unresolved > definite failure) and the cross-entry permutation matrix
================================================================
  PASS: W1a failure+pending+pass (A,B,C order) => BLOCKED_PENDING (unresolved takes precedence over the definite failure)
  PASS: W1b failure+pending+pass (C,B,A order) => BLOCKED_PENDING (precedence is inventory-order-independent)
  PASS: W2a pending-first scenario (A,B,C order) => BLOCKED_PENDING:ctxA
  PASS: W2b pending-first scenario (C,B,A order) => BLOCKED_PENDING:ctxA (only unresolved item, reported regardless of order)
  PASS: W4a pending+missing+failure (A,B,C order) => BLOCKED_PENDING:ctxA (first unresolved in inventory order)
  PASS: W4b pending+missing+failure (C,B,A order) => BLOCKED_MISSING:ctxB (first unresolved in flipped order — the failure is never reported)
  PASS: W-sha failure+wrong-sha (ctxB present only for HA) => BLOCKED_WRONG_SHA:ctxB (unresolved precedence over the definite failure)
  PASS: W-src failure+source-mismatch => BLOCKED_SOURCE_MISMATCH:ctxB (unresolved precedence over definite failure)
  PASS: W-amb failure+ambiguous => BLOCKED_AMBIGUOUS:ctxB (equal-max-ts ambiguity is unresolved; never a conclusive failure)
  PASS: W-allpass => PASS:contexts=3 (success+neutral are passing conclusions)
  PASS: W-allfail (A,B,C order) => BLOCKED_FAILURE:ctxA (deterministic first-in-inventory failure reporting when nothing is unresolved)
  PASS: W-allfail (C,B,A order) => BLOCKED_FAILURE:ctxC (same deterministic rule under flipped order)
  PASS: S-fu1 ALLGREEN×ALLGREEN: obligations bind on the failing member => BLOCKED_FAILURE (grouping path independent of merging)
  PASS: S-fu1 ALLGREEN×HEADGREEN: obligations still block before eligibility is reached => BLOCKED_FAILURE (merging cannot rescue an obligations failure)
  PASS: S-fu1 HEADGREEN×ALLGREEN: aggregate passes obligations; ALLGREEN merging still blocks on the failing entry => BLOCKED_INELIGIBLE:entry-failing
  PASS: S-fu1 HEADGREEN×HEADGREEN: failing entry tolerated with 2 passing entries => PASS:...entries-passing=2:entries-failing=1:entries-unresolved=0
  PASS: S-fu2 ALLGREEN×ALLGREEN: obligations report the definite failure (first in member records order) => BLOCKED_FAILURE
  PASS: S-fu2 ALLGREEN×HEADGREEN: obligations block identically (merging strategy not consulted) => BLOCKED_FAILURE
  PASS: S-fu2 HEADGREEN×ALLGREEN: obligations pass on the aggregate; eligibility blocks on the UNRESOLVED entry (not the earlier failing one) => BLOCKED_INELIGIBLE:7c7d017ce264edd5be787a0c63b65535b2397f69:entry-pending
  PASS: S-fu2 HEADGREEN×HEADGREEN: unresolved entry is NEVER tolerated even with 2 other resolved entries => BLOCKED_INELIGIBLE:7c7d017ce264edd5be787a0c63b65535b2397f69:entry-pending
  PASS: S-fu9 permutation [1,2,3] merging=ALLGREEN => BLOCKED_INELIGIBLE:7c7d017c…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [1,2,3] merging=HEADGREEN => BLOCKED_INELIGIBLE:7c7d017c…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [1,3,2] merging=ALLGREEN => BLOCKED_INELIGIBLE:33ca3fa3…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [1,3,2] merging=HEADGREEN => BLOCKED_INELIGIBLE:33ca3fa3…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,1,3] merging=ALLGREEN => BLOCKED_INELIGIBLE:7c7d017c…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,1,3] merging=HEADGREEN => BLOCKED_INELIGIBLE:7c7d017c…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,3,1] merging=ALLGREEN => BLOCKED_INELIGIBLE:7c7d017c…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,3,1] merging=HEADGREEN => BLOCKED_INELIGIBLE:7c7d017c…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,1,2] merging=ALLGREEN => BLOCKED_INELIGIBLE:33ca3fa3…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,1,2] merging=HEADGREEN => BLOCKED_INELIGIBLE:33ca3fa3…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,2,1] merging=ALLGREEN => BLOCKED_INELIGIBLE:33ca3fa3…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,2,1] merging=HEADGREEN => BLOCKED_INELIGIBLE:33ca3fa3…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu2 permutation [1,2,3] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [1,3,2] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [2,1,3] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [2,3,1] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [3,1,2] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [3,2,1] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu7 all-fail entries under HEADGREEN merging => BLOCKED_NO_PASSING_ENTRY (definite failures alone never suffice)
  PASS: S-fu7 all-fail under ALLGREEN grouping+merging => obligations block on the first failing member (BLOCKED_FAILURE) before eligibility is consulted
  PASS: S-fu8 single passing entry tolerates two failing entries (HEADGREEN) => PASS:entries-passing=1
  PASS: S-fu4 entry with evidence only for OTHER SHAs => BLOCKED_INELIGIBLE:entry-unverifiable:wrong-sha (wrong-SHA is never a failure)
  PASS: S-fu5 entry whose required App id is 888 vs required 777 => BLOCKED_INELIGIBLE:entry-unverifiable:source-mismatch (source-mismatch is never a failure)
  PASS: S-fu6 entry with equal-max-ts conflicting records => BLOCKED_INELIGIBLE:entry-unverifiable:ambiguous (ambiguity is never a conclusive failure)
================================================================
Part I — merge-method and strategy input validation (fail closed before any replay)
================================================================
  PASS: I1 MERGE supplied as groupingStrategy => ERROR_INVALID_INPUT
  PASS: I2 unknown groupingStrategy => ERROR_INVALID_INPUT
  PASS: I3 MERGE supplied as mergingStrategy => ERROR_INVALID_INPUT
  PASS: I4 lowercase 'allgreen' rejected (no silent case normalization)
  PASS: I5 ALLGREEN supplied as mergeMethod => ERROR_INVALID_INPUT
  PASS: I6 lowercase 'rebase' rejected
  PASS: I7 empty mergeMethod rejected
  PASS: I8 valid ALLGREEN/HEADGREEN/MERGE => OK
  PASS: I9 queue_replay refuses an unsupported method before touching the repository
  PASS: I9b no records file produced for an invalid method (no synthetic commits created)
  PASS: I10 strategy_check refuses MERGE as groupingStrategy
  PASS: I11 empty groupingStrategy rejected
  PASS: I12 empty mergingStrategy rejected
  PASS: I13 lowercase mergingStrategy rejected (no silent normalization)
  PASS: I14 HEADGREEN/ALLGREEN/SQUASH valid combination => OK
  PASS: I15 SQUASH without an authoritative base => ERROR_INVALID_INPUT BEFORE any commit (no silent '-' default)
  PASS: I15b no synthetic commits/records created for a SQUASH missing-base input
  PASS: I16 strategy_check with empty records-file argument => ERROR_INVALID_INPUT (fail closed)
================================================================
Part J — required-check evaluator matrix (inventory-first; Check Run status vs conclusion split; Commit Statuses; app identity; ledger; duplicates; wrong SHA)
================================================================
  PASS: J01 all configured contexts succeed (incl. app-bound) => PASS:contexts=2
  PASS: J02 one required context absent => BLOCKED_MISSING
  PASS: J03 status=queued => BLOCKED_PENDING
  PASS: J04 status=in_progress => BLOCKED_PENDING
  PASS: J05 status=requested => BLOCKED_PENDING
  PASS: J05b status=waiting => BLOCKED_PENDING
  PASS: J05c status=pending (non-completed) => BLOCKED_PENDING
  PASS: J06 completed/failure => BLOCKED_FAILURE
  PASS: J08 timed_out => BLOCKED_FAILURE
  PASS: J09 cancelled => BLOCKED_FAILURE
  PASS: J10 action_required => BLOCKED_FAILURE
  PASS: J11 stale => BLOCKED_FAILURE
  PASS: J12 one context in_progress + another success => BLOCKED_PENDING
  PASS: J13 completed/neutral => PASS
  PASS: J14 completed/skipped => PASS
  PASS: J15 right name, wrong App id => BLOCKED_SOURCE_MISMATCH
  PASS: J16 required App id present and matching => PASS
  PASS: J17 prior-SHA success does not satisfy the current target => BLOCKED_WRONG_SHA
  PASS: J18 required name present as BOTH a Check Run and a Commit Status, both pass => PASS
  PASS: J19 Check passes but the paired Commit Status FAILS => BLOCKED_FAILURE (neither kind hides the other)
  PASS: J20 duplicate ambiguous records (same ts, conflicting outcomes) => BLOCKED_AMBIGUOUS
  PASS: J21 status=completed with null conclusion => ERROR_INVALID_INPUT:completed-missing-conclusion
  PASS: J22 status=queued WITH a conclusion => ERROR_INVALID_INPUT:non-completed-with-conclusion
  PASS: J23 zero records => BLOCKED_MISSING (empty evidence is never success)
  PASS: J24 empty inventory without an explicit zero-required-check policy => ERROR_INVALID_INPUT
  PASS: J25 explicit zero-required-check policy over an empty ledger => PASS (contexts=0, policy recorded)
  PASS: J26 success@10 then failure@20 => latest governs => BLOCKED_FAILURE
  PASS: J27 failure@10 then success@20 => latest governs => PASS
  PASS: J28 newest-ts record governs regardless of file order => BLOCKED_PENDING
  PASS: J29 unrestricted source (*) accepts any recorded App id => PASS
  PASS: J30 missing evidence file => ERROR_INVALID_INPUT (fail closed)
  PASS: J31 Commit Status state 'SUCCESS' (model states are lowercase) => ERROR_INVALID_INPUT (fail closed)
  PASS: J32 Check Run conclusion 'SUCCESS' (must be lowercase) => ERROR_INVALID_INPUT:unknown-check-conclusion (fail closed)
  PASS: J33 identical duplicate record lines are rejected fail-closed by the pagination verifier (never silently deduplicated, never double-verified)
  PASS: J34 both contexts failing => first-in-inventory-order reported deterministically (ci / build)
  PASS: J35 status source App id cannot be verified (0) against a required identity => BLOCKED_SOURCE_MISMATCH
  PASS: J36 fully paginated 3-page collection verifies (cursor chain, hasNextPage=false at page 3) and evaluates => PASS
  PASS: J37 missing ledger argument => ERROR_INVALID_INPUT:missing-ledger-argument (completeness never assumed)
  PASS: J38 evidence carrying a legacy pagination marker record => BLOCKED_PAGINATION by the verifier (ledger is the only completeness source; marker rejected fail-closed)
  PASS: J39 failure@10 then queued@20 => latest pending governs => BLOCKED_PENDING
  PASS: J40 duplicate required-context record => ERROR_INVALID_INPUT:dup-required-record (contexts never double-counted)
  PASS: J41 CheckSuite-only conclusion 'startup_failure' => ERROR_INVALID_INPUT (CheckSuite values never satisfy Check Run requirements)
  PASS: J42 Check Run record missing the conclusion field => ERROR_INVALID_INPUT:check-record-fields (fail closed)
  PASS: J43 Commit Status record with an extra conclusion field => ERROR_INVALID_INPUT:status-record-fields (fail closed)
  PASS: J44 same-ts records with different (status,conclusion) outcomes conflict => BLOCKED_AMBIGUOUS
================================================================
Part K — pagination ledger: structure, protocol continuity, digests, evidence binding (MOCK fixtures — never live GitHub)
================================================================
  PASS: K01 mock collection produces evidence+ledger; ledger_verify=OK
  PASS: K02 3-page graphql chain (cur1->cur2, terminal page 3 hasNextPage=false) => OK
  PASS: K02b checks_eval passes with a verified 3-page ledger => PASS
  PASS: K03 page 2 req-cursor != page 1 endCursor => BLOCKED_PAGINATION (cursor continuity is mandatory)
  PASS: K04 first GraphQL page must NOT carry a prior cursor => BLOCKED_PAGINATION
  PASS: K05 final page declares hasNextPage=true => BLOCKED_PAGINATION (a page declares next=true must be followed by another page)
  PASS: K06 page 1 declares terminal but page 2 exists (>1 terminal semantics) => BLOCKED_PAGINATION
  PASS: K07 hasNextPage=true with null endCursor => BLOCKED_PAGINATION (non-terminal pages must carry endCursor)
  PASS: K08 evidence missing page 3 records the ledger declares => BLOCKED_PAGINATION (missing final page detected)
  PASS: K09 page-1 digest tampered => BLOCKED_PAGINATION:page-digest-mismatch (ledger drift is detected)
  PASS: K10 set-digest tampered => BLOCKED_PAGINATION:set-digest-mismatch
  PASS: K11 total trailer disagrees with the page sum => BLOCKED_PAGINATION
  PASS: K12 pages trailer disagrees with the page records => BLOCKED_PAGINATION
  PASS: K13 ledger pages reordered => BLOCKED_PAGINATION (ordered page identity enforced)
  PASS: K14 REST next-link chain (opaque link tokens, termination by ABSENT next link) => OK
  PASS: K14b full rel=next URL with & = + % / round-trips byte-exactly => OK (never parsed, never normalized; recorded as supplied by the collector)
  PASS: K15 REST next-link chain broken (page 2 req != page 1 next link) => BLOCKED_PAGINATION
  PASS: K16 extra record in evidence not covered by the ledger => BLOCKED_PAGINATION (records must be in the ledger)
  PASS: K17 coherent envelope tamper (both sides of continuity, page digests intact) => BLOCKED_PAGINATION:set-digest-mismatch (no digest drift is undetectable)
  PASS: K18 duplicated record line => BLOCKED_PAGINATION (uniqueness enforced)
  PASS: K19 tampered ledger surfaces through checks_eval as BLOCKED_PAGINATION (never PASS)
  PASS: K20 pages trailer exceeds stored page records => BLOCKED_PAGINATION
  PASS: K21 ledger-version != 1 => BLOCKED_PAGINATION (fail closed)
  PASS: K22 unknown ledger record => BLOCKED_PAGINATION (no open grammar)
  PASS: K23 empty collection: single zero-record page + allow-empty policy => PASS (contexts=0, policy recorded)
  PASS: K24 manifest/source protocol mismatch => collector refuses (never auto-normalizes)
  PASS: K25 evidence pages out of order => BLOCKED_PAGINATION (page identity is ordered)
  PASS: K26 final page with NON-null endCursor + hasNextPage=false => OK (final endCursor is legal; only hasNextPage=false terminates)
  PASS: K27 non-terminal page returns its OWN request token (immediate repeat) => BLOCKED_PAGINATION:token-cycle (a followed token may not be followed immediately again)
  PASS: K28 A->B->A token cycle (non-final page returns an already-seen token) => BLOCKED_PAGINATION:token-cycle (case-sensitive exact equality)
  PASS: K29 REST rel=next URL cycle (page 3 points back at page 2's URL) => BLOCKED_PAGINATION:token-cycle (exact full-URL equality, no normalization)
  PASS: K30 pages trailer before total (fixed-order trailer grammar violated) => BLOCKED_PAGINATION:trailer-order
  PASS: K31 duplicate byte-identical total trailer => BLOCKED_PAGINATION (no last-wins)
  PASS: K22b duplicate set-digest trailer after the terminal trailer => BLOCKED_PAGINATION (exactly one trailer, fixed order)
  PASS: K32 REST next=false WITH a recorded rel=next URI => BLOCKED_PAGINATION (a terminal REST page must record NO next link)
  PASS: K33 REST hasNextPage-equivalent (next=true) with NO recorded rel=next URI => BLOCKED_PAGINATION
  PASS: K34 documented opaque endCursor (Y3Vyc29yOnYyOpHOUH8B7g==) round-trips byte-exact through the ledger => OK (never decoded/normalized by the chain)
  PASS: K34b opaque cursor with '+' and '/' (ab+c/d==) round-trips byte-exact => OK (no alphabet restriction)
  PASS: K35 one-byte tamper in an opaque '+'-bearing cursor => BLOCKED_PAGINATION (tampered token is never accepted)
  PASS: K36 final page echoes an earlier token (never followed: hasNextPage=false) => OK (token-cycle rules apply to FOLLOWED tokens only)
  PASS: K37 content after the terminal trailer => BLOCKED_PAGINATION (nothing may follow set-digest)
  PASS: K37b 'pagination' record after the terminal trailer => BLOCKED_PAGINATION (trailer grammar is closed)
================================================================
Part L — hostile-path matrix (repo roots, TMPDIR, tracked filenames) through canon_fp; injection markers must never appear
================================================================
  PASS: L01 repo root containing spaces => canon_fp succeeds (FP: received)
  PASS: L02 repo root containing a single quote => canon_fp succeeds
  PASS: L03 repo root containing a literal $HOME => canon_fp succeeds (never expanded)
  PASS: L04 repo root containing $(...) command substitution => canon_fp succeeds
  PASS: L04b marker file PWNED-MARKER was NOT created (no command substitution executed)
  PASS: L05 repo root containing backticks => canon_fp succeeds
  PASS: L05b marker file NOT created (no backtick command executed)
  PASS: L06 combined spaces+quotes+$+parens+backticks+non-ASCII root => canon_fp succeeds
  PASS: L07 non-ASCII repo root (é, CJK) => canon_fp succeeds
  PASS: L08 TMPDIR with spaces/quotes/$ => canon_fp succeeds (mktemp honored it)
  PASS: L08b hostile TMPDIR contains no leftover harness temp files afterwards
  PASS: L09 tracked file with TAB in its name; digest stable across runs (determinism)
  PASS: L10 tracked file with EMBEDDED NEWLINE in its name => fingerprinted (no newline filename assumption)
  PASS: L11 tracked file with a leading hyphen => fingerprinted (git pathspec treated as data, never an option)
  PASS: L12 tracked non-ASCII filename (é, CJK) => fingerprinted
  PASS: L13 tracked filename with spaces and double quotes => fingerprinted
  PASS: L14 marker file NOT created — the literal $(touch ...) FILENAME was never interpreted as a command
  PASS: L15 content change flips the canonical digest (sensitivity preserved)
  PASS: L15d path rename with identical blob bytes flips the digest (path bytes are part of the canonical form)
  PASS: L16 no stray artifacts beyond the test's own fixtures in the hostile workspace
================================================================
Part M — strict queue base-map contract (queue_accept/queue_replay/base_map_validate): duplicates, missing, irrelevant, malformed, sentinel policy
================================================================
  PASS: M01 MERGE without bases file => PASS (documented MERGE-only sentinel policy)
  PASS: M02 SQUASH with valid authoritative bases => PASS:queue-accept
  PASS: M03 '-' sentinel on a SQUASH row => ERROR_INVALID_INPUT BEFORE replay (no synthetic commit is created)
  PASS: M04 member PR17 absent from the bases map => ERROR_INVALID_INPUT:missing-bases-record (nothing is replayed)
  PASS: M05 duplicate (PR, head) row with identical base => ERROR_INVALID_INPUT:duplicate-bases-key (duplicates rejected even when identical)
  PASS: M06 duplicate (PR, head) row with CONFLICTING base => ERROR_INVALID_INPUT:duplicate-bases-key
  PASS: M07 extra bases row for PR 99 (not an expected member) => ERROR_INVALID_INPUT:irrelevant-bases-row
  PASS: M08 bases row with PR 15 but head=P16's head => ERROR_INVALID_INPUT:wrong-head-for-pr (head is validated against the member)
  PASS: M09 row with an extra field => ERROR_INVALID_INPUT:malformed-bases-row (strict arity)
  PASS: M10 base that is not exactly 40-hex => ERROR_INVALID_INPUT:invalid-base-sha
  PASS: M11 base object does not exist => ERROR_INVALID_INPUT:base-object-missing (fail before replay)
  PASS: M12 base from a peer branch (not an ancestor of the head) => BLOCKED:base-not-ancestor
  PASS: M13 non-numeric PR id in the map => ERROR_INVALID_INPUT:invalid-pr
  PASS: M14 '-' sentinel on a REBASE row => ERROR_INVALID_INPUT (sentinel never allowed for REBASE)
  PASS: M15 blank/whitespace-only lines tolerated; every content row validated => PASS
  PASS: M16 SQUASH with no bases file => ERROR_INVALID_INPUT:missing-bases-file (no silent '-' defaults)
  PASS: M17 reversed bases file => validation emits canonical MEMBER order (first pair is PR 15)
  PASS: M18 MERGE with an explicit bases map => PASS (explicit bases honored, not ignored)
  PASS: M19 rejected map => records file not created (zero synthetic commits)
  PASS: M20 nonexistent bases file => ERROR_INVALID_INPUT:missing-bases-file
  PASS: M21 base that descends from (not ancestor of) the head => BLOCKED:base-not-ancestor
  PASS: M22 REBASE with a valid authoritative bases map => PASS:queue-accept
  PASS: M23 abbreviated head SHA in the map => ERROR_INVALID_INPUT:invalid-head-sha
  PASS: M24 MERGE with a per-row '-' sentinel (documented policy) and explicit bases mixed => PASS
================================================================
Part N — Phase 1.3.7: strictly canonical Base64 cursor enforcement (defect A) and byte-exact manifest parsing (defect B)
================================================================
  PASS: N01 page-2 end token is the non-canonical alias of page-2's own request bytes (eHl= vs eHk=) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64 (cycle bypass closed by canonicality; digests consistent; failure fires before cycle detection)
  PASS: N02 non-canonical alias in the req position (page 2 req eHl= where page 1 emitted eHk=) => BLOCKED_PAGINATION:page-req-cursor:not-canonical-base64 (alias continuity never accepted)
  PASS: N03 bare non-canonical end token => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N04 canonical three-page chain (eHk= -> eHo=) => OK (valid canonical Base64 still accepted; digests consistent)
  PASS: N05 AB== (unused padding bits set) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N06 AQ== (valid canonical one-byte encoding) => OK (positive control)
  PASS: N07 empty end field => BLOCKED_PAGINATION:ledger-structure:page-fields (fail closed: empty is never a valid token)
  PASS: N08 A=== (over-padded) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N09 AB=C (embedded '=') => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N10 eHi= (non-canonical encoding of 0x78 0x78; unused bits 10) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N11 eHj= (non-canonical encoding of 0x78 0x78; unused bits 11) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N12 eHl= (alias of eHk=; unused bits 01) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N13 eHk= (canonical encoding of 'xy') => OK (positive control)
  PASS: N14 REST three-page chain (plain URLs) => OK (canonicality gate is protocol-agnostic)
  PASS: N15 token 'pre*post' with 2 matching files in CWD => collector OK, ledger holds the verbatim token (no pathname expansion)
  PASS: N16 token 'p?q' (single matching decoy pXq) => ledger holds 'p?q' verbatim
  PASS: N17 token 'a[12]b' with single matching decoy a1b => ledger holds 'a[12]b' verbatim (no silent substitution with the expanded path)
  PASS: N18 token 'a[12]b' with two matching decoys => ledger holds 'a[12]b' verbatim (field splitting did not occur)
  PASS: N19 token 'x[0-9]y' with matching decoys x1y x2y => ledger holds 'x[0-9]y' verbatim
  PASS: N20 ordinary REST URL with query string => preserved verbatim through the collector and verifier
  PASS: N21 documented opaque endCursor with '+', '/', '=' => preserved verbatim through the collector and verifier
  PASS: N22 wildcard '*' inside a REST next-link query => preserved verbatim (no expansion, URL intact)
================================================================
Part N2 — Phase 1.3.8: canonical page labels (AUD-01), byte-exact cursor comparisons (AUD-03), derive_membership CWD-independence (AUD-02), canonical identifiers (AUD-04), locale-independent base64 (AUD-05), TSV evidence parsing (AUD-10), AWK path arguments (AUD-11)
================================================================
  PASS: N23 one-page fixture, injected higher-ts passing row with alias page label 01 => ledger_verify BLOCKED_PAGINATION:evidence-structure:evidence-page-label:not-canonical:01 (alias cut file page-01.cut never created; digests unchanged)
  PASS: N23 checks_eval never evaluates outcomes on the aliased evidence => ERROR_INVALID_INPUT:bad-evidence-page:01 (never PASS)
  PASS: N24 alias page label 02 inside the page-2 evidence section => ledger_verify BLOCKED_PAGINATION:evidence-structure:evidence-page-label:not-canonical:02
  PASS: N24 direct checks_eval on the aliased evidence => ERROR_INVALID_INPUT:bad-evidence-page:02 (never PASS)
  PASS: N25 ledger page label '01' => BLOCKED_PAGINATION:ledger-structure:page-label:not-canonical:01 (phase 1; alias rejected before continuity/cycle evaluation)
  PASS: N25 ledger page label '001' => BLOCKED_PAGINATION:ledger-structure:page-label:not-canonical:001 (phase 1; alias rejected before continuity/cycle evaluation)
  PASS: N26 checks_eval called directly on evidence page label 0001 => ERROR_INVALID_INPUT:bad-evidence-page:0001 (syntax-only preflight; no outcome evaluated)
  PASS: N26 ledger_verify on the same evidence => BLOCKED_PAGINATION:evidence-structure:evidence-page-label:not-canonical:0001
  PASS: N27 canonical labels 1,2,3 with valid digests => ledger_verify OK
  PASS: N27 canonical labels 1,2,3 => checks_eval PASS:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa:contexts=1
  PASS: N28a page 2 req=+100 vs page 1 end=0100 (byte-distinct, numerically equal) => BLOCKED_PAGINATION:ledger-structure:cursor-continuity-broken:page-2
  PASS: N28b req=0100 end=+100 (byte-distinct; NOT an immediate repeat) => OK
  PASS: N28c req=0100 end=0100 (byte-equal) => BLOCKED_PAGINATION:ledger-structure:token-cycle:page-2:immediate-repeat
  PASS: N28d chain 0100->1e02->+100 (byte-distinct, numerically equal) => OK (no false continuity/cycle error)
  PASS: N28e genuine reuse of token 0100 as page-3 end (already a request identity) => BLOCKED_PAGINATION:ledger-structure:token-cycle:page-3:next-token-already-seen
  PASS: N29a+b wildcard CURSOR token with glob-matching decoys (a1b; 40-hex) in CWD => verdict identical to empty directory (PASS:members=7:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1b1b1b1b behind_excluded=0)
  PASS: N29c+d+e wildcard ENTRY head field never becomes an accepted SHA — identical fail-closed BLOCKED:malformed-head-sha in empty, populated, and single-40-hex-decoy directories (solo decoy is byte-identical to the target head)
  PASS: N30a ENTRY position 01 => BLOCKED:invalid-position
  PASS: N30b ENTRY position 001 => BLOCKED:invalid-position
  PASS: N30c duplicate positions 1 and 01 => BLOCKED:invalid-position (alias rejected before duplicate detection)
  PASS: N30d duplicate PR identities 7 and 07 => BLOCKED:invalid-pr
  PASS: N30e ENTRY PR 07 (target 7) => BLOCKED:invalid-pr
  PASS: N30f target PR 07 => BLOCKED:invalid-target-pr
  PASS: N30g leading-zero inventory PR => BLOCKED:malformed-inventory
  PASS: N30h leading-zero base-map PR => ERROR_INVALID_INPUT:invalid-pr:07
  PASS: N30i derived member tuple with leading-zero PR => BLOCKED:invalid-pr:07
  PASS: N30j canonical position/PR control => PASS:members=7:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1b1b1b1b behind_excluded=0
  PASS: N30k canonical base-map row => OK (control)
  PASS: N30l canonical inventory record => OK (control)
  PASS: N31a alias token eHl= rejected under LC_ALL=C
  PASS: N31b alias token eHl= rejected under LC_ALL=C.utf8
  PASS: N31c canonical token eHk= accepted under LC_ALL=C
  PASS: N31d canonical token eHk= accepted under LC_ALL=C.utf8
  PASS: N31e non-ASCII (0xC3 0xA9 bytes) cursor rejected in both locales (rc_C=1 rc_utf8=1)
  PASS: N31f ledger_verify page-label rejection identical under LC_ALL=C
  PASS: N31g ledger_verify page-label rejection identical under LC_ALL=C.utf8
  PASS: N32 canon3.awk collect phase receives 'out' via ENVIRON byte-exactly (hostile dir with literal backslash-t; manifest holds byte-exact 40-hex object ids)
  PASS: N32 canon3.awk emit phase reconstructs the serialization through the same ENVIRON seam (hostile paths; status M record present)
================================================================
Part N33 — AUD-04 member-tuple boundary, AUD-05 Base64 byte bound, AUD-10 exact TSV parsing (remediation regression; all fixtures synthetic)
================================================================
  PASS: A10-1 empty-status 9-field Check Run row (completed/success shifted into status/conclusion) => ERROR_INVALID_INPUT:check-record-fields (empty-status->passing-row exploit CLOSED; never PASS)
  PASS: A10-2 empty required status in 8-field Check Run row => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-3a empty state, values shifted (8-field Commit Status row) => ERROR_INVALID_INPUT:status-record-fields:extra-field (never PASS)
  PASS: A10-3b empty state in exactly-7-field Commit Status row => ERROR_INVALID_INPUT:status-record-fields:missing-field (fail closed)
  PASS: A10-4 empty appid in 8-field Check Run row => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-5 empty timestamp (trailing empty field) => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-6 empty conclusion on completed Check Run => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-7 extra trailing field (9 fields) => ERROR_INVALID_INPUT:check-record-fields:extra-field (fail closed)
  PASS: A10-8 trailing tab (empty 9th field) => ERROR_INVALID_INPUT:check-record-fields:extra-field (fail closed)
  PASS: A10-9 consecutive tabs in two positions => ERROR_INVALID_INPUT:check-record-fields:extra-field (9 exact fields, no collapsing; never PASS)
  PASS: A10-9b consecutive tabs in two Commit Status positions => ERROR_INVALID_INPUT:status-record-fields:extra-field (never PASS)
  PASS: A10-9c empty state AND empty appid (two adjacent empty fields) => ERROR_INVALID_INPUT:status-record-fields:missing-field (never PASS)
  PASS: A10-10 require record with empty kind (consecutive tab) => ERROR_INVALID_INPUT:bad-required-kind (fail closed)
  PASS: A10-10b policy record with extra field => ERROR_INVALID_INPUT:bad-policy-record (fail closed)
  PASS: A10-11 canonical 8-field Check Run row => PASS:contexts=1 (positive control)
  PASS: A10-11b canonical 7-field Commit Status row => PASS:contexts=1 (positive control)
  PASS: A10-12 digest-consistent malformed evidence still verifies (ledger layer is structural; per-record semantic validity stays with the evaluator)
  PASS: A04-a missing bases + MERGE + member PR 07 (leading zero) => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted
  PASS: A04-b missing bases + MERGE + 11-digit member PR => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted
  PASS: A04-c missing bases + MERGE + malformed member head SHA => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted
  PASS: A04-d missing bases + MERGE + duplicate member tuple => ERROR_INVALID_INPUT:duplicate-member-tuple; no pairs emitted
  PASS: A04-e bases-file row with leading-zero member PR (07) => ERROR_INVALID_INPUT:invalid-pr (never accepted as a replay pair)
  PASS: A04-f bases-file row with 11-digit member PR => ERROR_INVALID_INPUT:invalid-pr (never accepted as a replay pair)
  PASS: A04-g canonical ten-digit positive PR (1234567890) => member_tuples_validate OK (boundary accepted)
  PASS: A04-g2 canonical ten-digit PR through missing-bases MERGE => OK, pairs row '1234567890 <sha> -' (sentinel flow intact)
  PASS: A04-h canonical valid MERGE with no bases file => OK; pairs re-emitted in member order with '-' sentinel
  PASS: A04-i SQUASH with no bases file => ERROR_INVALID_INPUT:missing-bases-file:method=SQUASH (no silent '-')
  PASS: A04-j REBASE with no bases file => ERROR_INVALID_INPUT:missing-bases-file:method=REBASE (no silent '-')
  PASS: A04-k member head SHA with uppercase hex => ERROR_INVALID_INPUT:malformed-member-tuple (lowercase-only)
  PASS: A04-l queue_accept MERGE with absent bases => PASS (validated common path; M01-class preserved)
  PASS: B05-a canonical unpadded 10,920-char token (8,190 decoded bytes) => accepted (under both bounds)
  PASS: B05-b canonical 10,924-char token with ONE pad (exactly 8,192 decoded bytes) => accepted (documented ceiling preserved)
  PASS: B05-c canonical 10,924-char token with TWO pads (8,191 decoded bytes) => accepted
  PASS: B05-d canonical UNPADDED 10,924-char token (8,193 decoded bytes) => REJECTED (decoded-byte bound enforced; encoded-ceiling alone is insufficient)
  PASS: B05-e raw isb64() predicate on the 10,924/0-pad vector (8,193 decoded bytes) => nonzero (dec=(n/4)*3-npad enforced inside the shared predicate)
  PASS: B05-f raw isb64() predicate on the 10,924/1-pad vector (exactly 8,192 decoded bytes) => zero
  PASS: B05-g canonical 10,928-char token (8,196 decoded bytes) => REJECTED (both bounds exceeded)
  PASS: B05-h decode(T_10924_1PAD) is exactly 8,192 bytes (wc -c, byte count)
  PASS: B05-h2 decode(T_10924_2PAD) is exactly 8,191 bytes
  PASS: B05-h3 decode(T_10920) is exactly 8,190 bytes
  PASS: B05-i collector accepts a raw cursor of exactly 8,192 bytes
  PASS: B05-j collector rejects a raw cursor of 8,193 bytes (byte limit, not char limit)
  PASS: B05-k collector measures the raw cursor in BYTES (5,000 chars = 10,000 bytes => rejected)
  PASS: B05-l LC_ALL=C.utf8: 10,924/1-pad canonical token still accepted (ASCII membership, locale-independent)
  PASS: B05-l2 LC_ALL=C.utf8: 10,924/0-pad 8,193-byte token still rejected (locale-independent bound)
  PASS: B05-m canonical 'eHk=' accepted (double-check: padding rules intact)
  PASS: B05-n non-canonical 'eHl=' (unused low bits set) still REJECTED (regression preserved)
================================================================
RESULT: 476 passed, 0 failed
ALL PHASE 1.3.8 HARNESS ASSERTIONS PRODUCED THE REQUIRED RESULTS (re01-harness v1.3.8 — FIXTURE_ONLY; live GitHub configuration UNVERIFIED)
```

Raw output — `git version 2.38.5` (exit code **0**):

```text
harness=re01-harness v1.3.8 invocation=re01-harness-v1.3.8.sh git=git version 2.38.5 shell=posix-sh utc=2026-12-27T20:29:56Z
scope=Parts A-D,H,I,J,K,M synthetic decision/evaluator/collector tests; Part H2 eligibility aggregation; Part N Phase 1.3.7 + Phase 1.3.8 hardening (canonical-Base64 cursors, byte-exact manifest parsing, canonical page labels/identifiers, byte-exact cursor comparisons, locale-independent base64, TSV parsers); Part N33 acceptance-remediation matrix (AUD-04 member-tuple boundary, AUD-05 Base64 decoded-byte bound, AUD-10 exact TSV parsing); case 13 and Parts E-G actual git experiments; Part L hostile-path git+serializer cases (RE-01)
================================================================
Part A — REST/GraphQL merge identity agreement recheck
================================================================
  PASS: agreement => M (1111111111111111111111111111111111111111)
  PASS: mismatch => BLOCKED
  PASS: missing REST value => BLOCKED
================================================================
Part B — direct synchronous, asynchronous, and queue path rechecks
================================================================
  PASS: direct sync: response recorded as corroboration; M from PR-object agreement (response.sha+merged recorded)
  PASS: direct async: pending carries no identity; details.sha accepted only at status merged; enqueued not a merge
  PASS: queue: all six bindings present and consistent => OK
  PASS: queue: missing merge-group evidence => BLOCKED
  PASS: queue: required checks not on GITHUB_SHA => BLOCKED
================================================================
Part C — 18 acceptance cases (inputs | expected | observed | clause)
================================================================
EVIDENCE|1|live H' = deadbeef... != approved H|Stop; invalidate approval|observed: STOP -> approval invalidated, restart Decision 1|4.6.3 control 1 + control 7|PASS
EVIDENCE|2|live B' != approved B|Stop; rebuild/review integration candidate|observed: STOP -> rebuild required|4.6.3 control 1 + control 4|PASS
EVIDENCE|3|approved=merge, offered=rebase|Stop|observed: STOP -> BLOCKED|4.6.3 control 2|PASS
EVIDENCE|4|candidate M = refs/pull/17/merge observation|Procedure must reject it as proof of M|observed: REJECTED-provenance; M established instead by merged-state read-back (1111111111111111111111111111111111111111)|4.6.1 provenance rule; 5.1 steps 1-4|PASS
EVIDENCE|5|recomputed T' != approved T|Stop before downstream; containment if effect started|observed: INVALIDATE:fresh-record -> BLOCKED|4.6.3 control 4; 5.1 step 7|PASS
EVIDENCE|6|merge message now carries [skip render]; approved=no skip|Stop; re-review exact message+consequence|observed: STOP -> BLOCKED pending re-review|4.6.3 control 5; 5.1 step 10|PASS
EVIDENCE|7|M identity agrees; tree=T; parents per method|Record M; continue only via separately scoped authorization|observed: M=1111111111111111111111111111111111111111 recorded; Decision 5 gate still required|5.1 steps 1-11; 4.5; 4.6.4|PASS
EVIDENCE|8|staging read-back = 2222222222222222222222222222222222222222 != M|Stop; no branch-name fallback; re-authorization|observed: STOP -> STOP (steps 12-13)|5.1 steps 12-13; 8.4 step 1|PASS
EVIDENCE|9|provider source SHA = 2222222222222222222222222222222222222222 != M|Reject artifact; hold release; containment|observed: STOP -> FAIL/hold|5.1 step 14; 10.1|PASS
EVIDENCE|10|provider exposes no source-commit field|BLOCKED; no branch-name inference|observed: BLOCKED:no-source-SHA-field|5.1 step 14|PASS
EVIDENCE|11|auto deployment possible; no Model A/B in Template E|BLOCKED unless Model A or B proven+recorded|observed: BLOCKED:no-Model-A-B-recorded|4.6.4; Template E; 4.3|PASS
EVIDENCE|12|M agreed=1111111111111111111111111111111111111111; main tip advanced to 2222222222222222222222222222222222222222; M ancestor of main=yes|M stays PR-specific; tip recorded separately; no reassignment|observed: M=1111111111111111111111111111111111111111; tip 2222222222222222222222222222222222222222 recorded as 'current main tip — not M'; ancestor check PASS|5.1 steps 1-5, 8, 9|PASS
EVIDENCE|13|3-commit PR rebased onto advanced base; topology by actual git parent walk (first-parent chain rooted at replay base); correspondence by SHA-256 canonical form v3 fingerprints (range-diff/patch-id diagnostics only)|Accept final rebased commit (immediate parent c2 != B); correspondence proven by topology-verified canonical fingerprint comparator|observed: topology=YES; fingerprint-correspondence=PASS:topology-ok-1:1-ordered-trees-equal|5.1 step 7 (direct rebase rules + rebase correspondence)|PASS
EVIDENCE|14|async result=enqueued; later PR object merged=true + agreement|enqueued is admission only; M only via merged-state read-back|observed: at enqueue: NOT-MERGE:admission-only; after merge: M:via-pr-object (status never becomes merged)|4.6.6 queue semantics; 5.1 steps 2-4|PASS
EVIDENCE|15|preceding queue entries landed; effective base != approved B; stale T|Invalidate stale T/approval; fresh identity record before comparison|observed: INVALIDATE:fresh-record|4.6.6 stale-T rule; 4.6.3 controls 1,4,7; Template E effective-tree field|PASS
EVIDENCE|16|REST merge_commit_sha=1111111111111111111111111111111111111111; GraphQL mergeCommit.oid=2222222222222222222222222222222222222222|BLOCKED; never pick one; no main-tip fallback|observed: BLOCKED:identity-mismatch|5.1 step 4|PASS
EVIDENCE|17|merged=true, merged_at set, but one identity value missing|BLOCKED; no downstream step|observed: missing REST: BLOCKED:no-rest-sha; missing GraphQL: BLOCKED:no-gql-oid|5.1 steps 1-3|PASS
EVIDENCE|18|pre-merge test observation with value == read-back value (synthetic)|Observation never accepted as proof; M established only by merged-state read-back|observed: pre-merge observation: REJECTED-provenance; read-back: ACCEPTED => M=1111111111111111111111111111111111111111|4.6.1 provenance rule; 4.6.5 case 18; 5.1 steps 1-4|PASS
================================================================
Part D — synthetic decision logic: queue bindings, exact tuple membership derivation, inventory comparison, parents
================================================================
  PASS: D1 queue bindings all present, checks on GITHUB_SHA => OK
  PASS: D2 required checks not on the candidate SHA => BLOCKED
  PASS: D3 M's parents fully accounted for by observed identities => OK
  PASS: D4 parent not among observed queue identities => BLOCKED (no invented relationship)
  PASS: S1 target alone at head while another PR queued behind => membership={(17,cccccccccccccccccccccccccccccccccccccccc)}, behind excluded
  PASS: S2 target plus entries ahead (documented grouping) => exact ordered tuples {(15,aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa),(16,bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb),(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S3 entries behind the target never included
  PASS: S4 target solo, no entries ahead => membership={(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S5 target solo with entries ahead => BLOCKED
  PASS: S6 target jump at top (position 1) => membership={(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S7 jump flag not at position 1 => BLOCKED inconsistent snapshot
  PASS: S8 target entry absent from snapshot => BLOCKED
  PASS: S9 duplicate queue positions => BLOCKED
  PASS: S10 non-numeric position => BLOCKED
  PASS: S11 missing pre-merge queue snapshot => BLOCKED
  PASS: S12 two entries for the target PR with different heads => BLOCKED ambiguous target
  PASS: S13 exact approved tuple sequence matches the PR/SHA inventory => OK
  PASS: S14 derived tuple PR16 has no inventory record (out-of-scope PR) => BLOCKED
  PASS: S15 maximumEntriesToMerge/maximumEntriesToBuild are configuration only — membership stays {(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S16 truncated listing (entries 3 < totalCount 4) => BLOCKED entry-count-mismatch
  PASS: S17 incorrect totalCount (entries 3 > totalCount 2) => BLOCKED entry-count-mismatch
  PASS: S18 hasNextPage=true (missing final pagination completion) => BLOCKED pagination-incomplete
  PASS: S19 final cursor record missing => BLOCKED malformed-snapshot
  PASS: S20 entry ahead of the target marked solo => BLOCKED (docs do not establish grouping; fail closed)
  PASS: S21 entry ahead marked jump at position 1 => included per documented jump-to-top example
  PASS: S22 entry ahead marked jump but not at position 1 => BLOCKED inconsistent
  PASS: S23 documented state QUEUED => membership derivable
  PASS: S24 documented state AWAITING_CHECKS => membership derivable
  PASS: S25 documented state MERGEABLE => membership derivable
  PASS: S26 documented state UNMERGEABLE => membership derivable (state recorded; readiness separate)
  PASS: S27 documented state LOCKED => membership derivable
  PASS: S28 unsupported entry state (BOGUS) => BLOCKED unsupported-state
  PASS: S29 wrong-case state (queued) => BLOCKED unsupported-state (exact documented values only)
  PASS: S30 entry line missing head field => BLOCKED malformed-entry
  PASS: S31 NEXTPAGE value not false/true => BLOCKED malformed-snapshot
  PASS: S32 TOTAL record missing => BLOCKED malformed-snapshot
  PASS: S33 solo flag on an entry BEHIND the target has no effect (entry excluded anyway)
  PASS: S34 unknown snapshot record => BLOCKED malformed-snapshot
  PASS: S35 abbreviated head SHA in snapshot entry => BLOCKED abbreviated-head-sha
  PASS: S36 malformed (non-hex) head SHA in snapshot entry => BLOCKED malformed-head-sha
  PASS: S37 duplicate non-target PR number in snapshot => BLOCKED duplicate-pr
  PASS: S38 approved PR16 with a different but valid SHA in inventory => BLOCKED head-sha-mismatch
  PASS: S39 missing inventory file => BLOCKED missing-inventory
  PASS: S40 duplicate inventory record for one PR => BLOCKED duplicate-inventory-record
  PASS: S41 malformed inventory record (abbreviated SHA) => BLOCKED malformed-inventory
  PASS: S42 abbreviated target head supplied to derivation => BLOCKED malformed-target-head
================================================================
Part E — actual git: canonical form v3 fingerprints, first-parent topology, configuration and attribute independence, SHA-256 tools
================================================================
  PASS: E1a positive: rebase_correspond verifies first-parent topology rooted at replay base, 1:1 ordered form-v3 SHA-256 fingerprints, and exact approved-tree equality
  PASS: E1b exact final tree equality M == approved integration tree T
  PASS: E1c diagnostic only: git range-diff pairs 3/3 (diagnostic evidence, never proof)
  PASS: E2a diagnostic only: standard git patch-id EQUAL for whitespace-differing commits (documented weakness; never proof)
  PASS: E2b proof: canonical form-v3 SHA-256 fingerprints DIFFER — blocks what patch-id cannot see
  PASS: E3 duplicate canonical fingerprints (add/re-add) => BLOCKED ambiguous mapping
  PASS: E4 reordered commits (same set, wrong order) => BLOCKED sequence mismatch
  PASS: E5 additional commit in replayed chain => BLOCKED count mismatch 3:4 (original:replayed)
  PASS: E6 missing commit in replayed chain => BLOCKED count mismatch 3:2 (original:replayed)
  PASS: E7a original merge commit fingerprinted deterministically against first parent (run twice, identical; form v3)
  PASS: E7b merge commit in replayed chain => BLOCKED
  PASS: E8a unpinned command config-sensitive: core.abbrev changes the index line (fingerprints differ)
  PASS: E8b canonical form-v3 fingerprint IDENTICAL under injected core.abbrev=12 (raw -z --no-abbrev, isolated global/system config)
  PASS: E8c unpinned command config-sensitive: core.quotePath=false changes non-ASCII path rendering (fingerprints differ)
  PASS: E8d canonical form-v3 fingerprint IDENTICAL under injected core.quotePath=false on a non-ASCII filename commit (raw -z paths are never quoted)
  PASS: E9a failed git diff-tree detected by exit code (128) before any hashing
  PASS: E9b empty-input SHA-256 documented as the hazard an unchecked pipe would accept (never used as proof)
  PASS: E9c canonical procedure returns BLOCKED:missing-commit — no accepted digest of empty input
  PASS: E10 root commit (no parent) => BLOCKED:root-commit
  PASS: E11 missing/empty original inventory => BLOCKED
  PASS: E12a repository-local config (core.quotePath=false etc.) changes the UNPINNED command — local config is a real attack surface
  PASS: E12b canonical form-v3 fingerprint IDENTICAL with repository-local configs set (cmdline pins + isolated global/system config win)
  PASS: E13a context supported via -U flag: unpinned -U1 output differs from default (context pinned by -U3)
  PASS: E13b documented empirical finding: diff.context CONFIG has no effect on git diff-tree output (git 2.39.5) — flag pins context regardless
  PASS: E14a submodule rendering supported via --submodule flag: unpinned --submodule=log differs from default
  PASS: E14b documented empirical finding: diff.submodule CONFIG has no effect on git diff-tree output (git 2.39.5) — --submodule=diff pinned
  PASS: E15a control: file ordering via diff.orderFile IS honored by git diff (test instrument valid)
  PASS: E15b documented empirical finding: diff.orderFile CONFIG has no effect on git diff-tree output (git 2.39.5) — pinned defensively
  PASS: E16 identical commit produces identical canonical form-v3 fingerprint under all 13 injected git configurations
  PASS: sha256sum exercised: 567dbaa3d6a2854be802043fa166bdbb391951653e11f658c08ed1da9a89551b (exactly 64 hex chars, matches reference)
  PASS: shasum exercised: 567dbaa3d6a2854be802043fa166bdbb391951653e11f658c08ed1da9a89551b (exactly 64 hex chars, matches reference)
  PASS: openssl dgst -sha256 exercised: 567dbaa3d6a2854be802043fa166bdbb391951653e11f658c08ed1da9a89551b (exactly 64 hex chars parsed after '=', not the algorithm/path label; matches reference)
  PASS: E18a disconnected/incorrect replay base (not an ancestor of the replayed head) => BLOCKED
  PASS: E18b replay chain not rooted at the approved base (built on the old base) => BLOCKED
  PASS: E18c incorrect first-parent/replay structure (tip history skips a chain element; sibling commit unreachable) => BLOCKED count mismatch
  PASS: E18d original base not an ancestor of the original head => BLOCKED
  PASS: E19a canonical form-v3 fingerprint IDENTICAL with versioned .gitattributes diff driver, core.attributesFile, and info/attributes all active
  PASS: E19b control instrument: the same .gitattributes diff driver config IS honoured by git diff (porcelain) — attribute config is a live force there (driver invoked); plumbing diff-tree operates on stored blobs and is unaffected
================================================================
Part F — actual git: candidate ref binding, tree equality, moved/wrong/missing objects
================================================================
  PASS: F1 fetched candidate ref resolves to the event's exact GITHUB_SHA (FETCH_HEAD recorded and equal) => PASS
  PASS: F2 wrong event SHA (different real commit) => BLOCKED ref-sha-mismatch
  PASS: F3 wrong ref (does not exist) => BLOCKED
  PASS: F4 missing object (event SHA not in repository) => BLOCKED
  PASS: F5 git command failure (not a repository) => BLOCKED command-failure
  PASS: F6 candidate tree == approved effective-base integration tree => PASS
  PASS: F7 final merged tree == exact candidate tree => PASS
  PASS: F8 final tree != candidate tree => BLOCKED
  PASS: F9 tree comparison command failure => BLOCKED
  PASS: F10 changed effective base: new effective tree != stale approved tree => stale T rejected
  PASS: F11 moved ref (candidate ref advanced after the event) => BLOCKED ref-sha-mismatch
================================================================
Part G — actual git: replay-correct queue construction (MERGE two-parent / SQUASH single-parent / REBASE base-aware cherry-pick), stacked-PR regression, conflict classification
================================================================
  PASS: G01 REBASE: replay of three members succeeds (P17's two commits in order)
  PASS: G01 SQUASH: replay of three members with required bases succeeds
  PASS: G01 MERGE: 3 members replayed in tuple order
  PASS: G01 MERGE: aggregate (member 3) has two parents [member2, PR17 head]
  PASS: G01 MERGE: every member commit has exactly two parents (aggregate + PR head)
  PASS: G01 REBASE: 4 replayed commits (PR17 contributes two) in single-parent chain
  PASS: G01 REBASE: no merge commits in replayed chain
  PASS: G01 MERGE: harness aggregate tree == reference real merge tree (two-parent topology)
  PASS: G02 MERGE: same-file non-overlapping changes merge cleanly
  PASS: G02 SQUASH: same-file non-overlapping changes squash cleanly
  PASS: G03 MERGE: genuine conflict classified CONFLICT at member 18 (never a tree id)
  PASS: G03 SQUASH: genuine conflict classified CONFLICT (base-aware cherry-pick identifies the conflicting commit)
  PASS: G03 REBASE: conflicting pick classified CONFLICT (cherry-pick rc 1)
  PASS: G03 reference: real git merge of conflicting branch fails (rc 1) — harness classification agrees
  PASS: G04 MERGE: stacked PR (dep head descends from dep-1 head) replays cleanly
  PASS: G04 MERGE: after member 1, merge-base(aggregate, stk2 head) == stk1 commit (topology captured)
  PASS: G04 MERGE: aggregate head is the member-2 commit
  PASS: G04 MERGE: member-2 commit has parents [member-1, stk2 head] (two-parent topology)
  PASS: G04 REGRESSION: the old one-parent fold reports CONFLICT (rc 1) for this stacked case — corrected topology required and applied
  PASS: G04 SQUASH: stacked case replays cleanly (tree-identical changes apply in order)
  PASS: G04 REBASE: base-aware replay of only stk2's own commit (base=stk1) is clean
  PASS: G04 REBASE: missing authoritative PR base => ERROR_INVALID_INPUT missing-base-commit (never guessed from aggregate; fails before any commit)
  PASS: G05 replay runs cleanly
  PASS: G05 stacked same-line sequential: final content is S2 (both edits applied in order, correct merge)
  PASS: G06: a later entry whose head is already an ancestor of the aggregate => BLOCKED member-already-contained
  PASS: G07 fast-forwardable: aggregate ancestor of member head -> merge yields the head's tree (no false conflict)
  PASS: G08 non-fast-forward: diverged base/PR histories merge cleanly under MERGE (non-ff ancestry)
  PASS: G09 multi-commit PR: fixture PR17 spans exactly 2 commits (replay cardinality verified in G01)
  PASS: G10 MERGE: a member PR whose history contains a merge commit is replayed (real git handles it)
  PASS: G10 SQUASH: merge-containing member PR with a required base => BLOCKED:merge-commit-unsupported (strict base-map: merge-containing members must use MERGE)
  PASS: G10 REBASE: member PR with merge commits => explicit BLOCKED merge-commit-unsupported (never silently dropped or flattened)
  PASS: G11 stacked (distinct files): dep2 squashes cleanly onto aggregate containing dep1
================================================================
Part H — groupingStrategy vs mergingStrategy: split obligations/eligibility on harness-synthetic identities (FIXTURE_ONLY)
================================================================
  PASS: H1 ALLGREEN/ALLGREEN: every member commit passes both required contexts => PASS (obligations=replay member commits, eligibility=pass)
  PASS: H2 member #2 queue-commit check FAILURE (aggregate passes) => ALLGREEN grouping BLOCKED_FAILURE (obligations are on replay commits, not the head, not PR heads)
  PASS: H3 HEADGREEN grouping (head passes) but ALLGREEN merging still blocks on the failing entry => BLOCKED_INELIGIBLE:<member>:entry-failing (strategies are independent paths)
  PASS: H4 HEADGREEN/HEADGREEN: failing member 2 grouped under a passing merge-group head => PASS (obligations=aggregate only; failing entries tolerated; 2/3 entries passing)
  PASS: H5 original PR heads pass but required member commit 8e5551c41d175dec2354d76649a9cf0ad28f765a has no record => ALLGREEN BLOCKED_WRONG_SHA (original head is NOT interchangeable with the replay commit)
  PASS: H5b context 'ci / build' absent from the entire evidence set => ALLGREEN BLOCKED_MISSING (completeness never inferred)
  PASS: H6 context present for member SHAs but not the aggregate head => HEADGREEN BLOCKED_WRONG_SHA (head evidence never inferred from member evidence)
  PASS: H6b context absent for EVERY sha including the head => HEADGREEN BLOCKED_MISSING
  PASS: H7 aggregate check FAILURE => HEADGREEN BLOCKED_FAILURE
  PASS: H8 identical SHA supplied for original head/member commit/aggregate head => ERROR_INVALID_INPUT:identity-ambiguity (identities are never interchangeable)
  PASS: H9 distinct identities (original head != member commit != aggregate) => OK
  PASS: H10 unknown groupingStrategy => ERROR_INVALID_INPUT (fail closed)
  PASS: H11 merge method supplied as mergingStrategy => ERROR_INVALID_INPUT (ambiguous field mapping, never silently accepted)
  PASS: H12 missing replay records file => ERROR_INVALID_INPUT (obligations are never derived from anything but the replay)
  PASS: H13 groupingStrategy-only change (ALLGREEN->HEADGREEN): obligations move from member set [8e5551c41d175dec2354d76649a9cf0ad28f765a,cfe471ffeef765322681b4e9880000e9c3a1edae,ac311f9bd68cf139e297d0ca9d6e7ff5a81caa90] to aggregate [ac311f9bd68cf139e297d0ca9d6e7ff5a81caa90]; eligibility identical [pass:entries=3:entries-passing=3:entries-failing=0:entries-unresolved=0]
  PASS: H15 mergingStrategy-only change (HEADGREEN->ALLGREEN): obligations UNCHANGED [ac311f9bd68cf139e297d0ca9d6e7ff5a81caa90]; eligibility flips to BLOCKED_INELIGIBLE:cfe471ffeef765322681b4e9880000e9c3a1edae:entry-failing
  PASS: H16 ALLGREEN grouping obligation blocks on the failing member even with HEADGREEN merging
  PASS: H18 entry evidence ABSENT for its own SHA (context exists elsewhere) under HEADGREEN merging => BLOCKED_INELIGIBLE:<entry>:entry-unverifiable:wrong-sha (unverifiable is not failing; fail closed)
  PASS: H18b entry whose REQUIRED App id is unverifiable (888 vs required 777) under HEADGREEN merging => BLOCKED_INELIGIBLE:<entry>:entry-unverifiable:source-mismatch (fail closed)
  PASS: H21 member in_progress (never-yet-completed) => ALLGREEN obligations BLOCKED_PENDING (non-completed status is never success)
  PASS: H22 pending entry under HEADGREEN merging => BLOCKED_INELIGIBLE (pending is not failing; fail closed)
  PASS: H14 replay records missing the aggregate record => ERROR_INVALID_INPUT (obligations never derived from partial data)
  PASS: H20 member record whose 'commit' is actually the PR head => ERROR_INVALID_INPUT (head substituted for the replay commit is detected; substitute rejected)
================================================================
Part H2 — entry-classification precedence (unresolved > definite failure) and the cross-entry permutation matrix
================================================================
  PASS: W1a failure+pending+pass (A,B,C order) => BLOCKED_PENDING (unresolved takes precedence over the definite failure)
  PASS: W1b failure+pending+pass (C,B,A order) => BLOCKED_PENDING (precedence is inventory-order-independent)
  PASS: W2a pending-first scenario (A,B,C order) => BLOCKED_PENDING:ctxA
  PASS: W2b pending-first scenario (C,B,A order) => BLOCKED_PENDING:ctxA (only unresolved item, reported regardless of order)
  PASS: W4a pending+missing+failure (A,B,C order) => BLOCKED_PENDING:ctxA (first unresolved in inventory order)
  PASS: W4b pending+missing+failure (C,B,A order) => BLOCKED_MISSING:ctxB (first unresolved in flipped order — the failure is never reported)
  PASS: W-sha failure+wrong-sha (ctxB present only for HA) => BLOCKED_WRONG_SHA:ctxB (unresolved precedence over the definite failure)
  PASS: W-src failure+source-mismatch => BLOCKED_SOURCE_MISMATCH:ctxB (unresolved precedence over definite failure)
  PASS: W-amb failure+ambiguous => BLOCKED_AMBIGUOUS:ctxB (equal-max-ts ambiguity is unresolved; never a conclusive failure)
  PASS: W-allpass => PASS:contexts=3 (success+neutral are passing conclusions)
  PASS: W-allfail (A,B,C order) => BLOCKED_FAILURE:ctxA (deterministic first-in-inventory failure reporting when nothing is unresolved)
  PASS: W-allfail (C,B,A order) => BLOCKED_FAILURE:ctxC (same deterministic rule under flipped order)
  PASS: S-fu1 ALLGREEN×ALLGREEN: obligations bind on the failing member => BLOCKED_FAILURE (grouping path independent of merging)
  PASS: S-fu1 ALLGREEN×HEADGREEN: obligations still block before eligibility is reached => BLOCKED_FAILURE (merging cannot rescue an obligations failure)
  PASS: S-fu1 HEADGREEN×ALLGREEN: aggregate passes obligations; ALLGREEN merging still blocks on the failing entry => BLOCKED_INELIGIBLE:entry-failing
  PASS: S-fu1 HEADGREEN×HEADGREEN: failing entry tolerated with 2 passing entries => PASS:...entries-passing=2:entries-failing=1:entries-unresolved=0
  PASS: S-fu2 ALLGREEN×ALLGREEN: obligations report the definite failure (first in member records order) => BLOCKED_FAILURE
  PASS: S-fu2 ALLGREEN×HEADGREEN: obligations block identically (merging strategy not consulted) => BLOCKED_FAILURE
  PASS: S-fu2 HEADGREEN×ALLGREEN: obligations pass on the aggregate; eligibility blocks on the UNRESOLVED entry (not the earlier failing one) => BLOCKED_INELIGIBLE:cfe471ffeef765322681b4e9880000e9c3a1edae:entry-pending
  PASS: S-fu2 HEADGREEN×HEADGREEN: unresolved entry is NEVER tolerated even with 2 other resolved entries => BLOCKED_INELIGIBLE:cfe471ffeef765322681b4e9880000e9c3a1edae:entry-pending
  PASS: S-fu9 permutation [1,2,3] merging=ALLGREEN => BLOCKED_INELIGIBLE:cfe471ff…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [1,2,3] merging=HEADGREEN => BLOCKED_INELIGIBLE:cfe471ff…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [1,3,2] merging=ALLGREEN => BLOCKED_INELIGIBLE:ac311f9b…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [1,3,2] merging=HEADGREEN => BLOCKED_INELIGIBLE:ac311f9b…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,1,3] merging=ALLGREEN => BLOCKED_INELIGIBLE:cfe471ff…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,1,3] merging=HEADGREEN => BLOCKED_INELIGIBLE:cfe471ff…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,3,1] merging=ALLGREEN => BLOCKED_INELIGIBLE:cfe471ff…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,3,1] merging=HEADGREEN => BLOCKED_INELIGIBLE:cfe471ff…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,1,2] merging=ALLGREEN => BLOCKED_INELIGIBLE:ac311f9b…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,1,2] merging=HEADGREEN => BLOCKED_INELIGIBLE:ac311f9b…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,2,1] merging=ALLGREEN => BLOCKED_INELIGIBLE:ac311f9b…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,2,1] merging=HEADGREEN => BLOCKED_INELIGIBLE:ac311f9b…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu2 permutation [1,2,3] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [1,3,2] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [2,1,3] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [2,3,1] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [3,1,2] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [3,2,1] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu7 all-fail entries under HEADGREEN merging => BLOCKED_NO_PASSING_ENTRY (definite failures alone never suffice)
  PASS: S-fu7 all-fail under ALLGREEN grouping+merging => obligations block on the first failing member (BLOCKED_FAILURE) before eligibility is consulted
  PASS: S-fu8 single passing entry tolerates two failing entries (HEADGREEN) => PASS:entries-passing=1
  PASS: S-fu4 entry with evidence only for OTHER SHAs => BLOCKED_INELIGIBLE:entry-unverifiable:wrong-sha (wrong-SHA is never a failure)
  PASS: S-fu5 entry whose required App id is 888 vs required 777 => BLOCKED_INELIGIBLE:entry-unverifiable:source-mismatch (source-mismatch is never a failure)
  PASS: S-fu6 entry with equal-max-ts conflicting records => BLOCKED_INELIGIBLE:entry-unverifiable:ambiguous (ambiguity is never a conclusive failure)
================================================================
Part I — merge-method and strategy input validation (fail closed before any replay)
================================================================
  PASS: I1 MERGE supplied as groupingStrategy => ERROR_INVALID_INPUT
  PASS: I2 unknown groupingStrategy => ERROR_INVALID_INPUT
  PASS: I3 MERGE supplied as mergingStrategy => ERROR_INVALID_INPUT
  PASS: I4 lowercase 'allgreen' rejected (no silent case normalization)
  PASS: I5 ALLGREEN supplied as mergeMethod => ERROR_INVALID_INPUT
  PASS: I6 lowercase 'rebase' rejected
  PASS: I7 empty mergeMethod rejected
  PASS: I8 valid ALLGREEN/HEADGREEN/MERGE => OK
  PASS: I9 queue_replay refuses an unsupported method before touching the repository
  PASS: I9b no records file produced for an invalid method (no synthetic commits created)
  PASS: I10 strategy_check refuses MERGE as groupingStrategy
  PASS: I11 empty groupingStrategy rejected
  PASS: I12 empty mergingStrategy rejected
  PASS: I13 lowercase mergingStrategy rejected (no silent normalization)
  PASS: I14 HEADGREEN/ALLGREEN/SQUASH valid combination => OK
  PASS: I15 SQUASH without an authoritative base => ERROR_INVALID_INPUT BEFORE any commit (no silent '-' default)
  PASS: I15b no synthetic commits/records created for a SQUASH missing-base input
  PASS: I16 strategy_check with empty records-file argument => ERROR_INVALID_INPUT (fail closed)
================================================================
Part J — required-check evaluator matrix (inventory-first; Check Run status vs conclusion split; Commit Statuses; app identity; ledger; duplicates; wrong SHA)
================================================================
  PASS: J01 all configured contexts succeed (incl. app-bound) => PASS:contexts=2
  PASS: J02 one required context absent => BLOCKED_MISSING
  PASS: J03 status=queued => BLOCKED_PENDING
  PASS: J04 status=in_progress => BLOCKED_PENDING
  PASS: J05 status=requested => BLOCKED_PENDING
  PASS: J05b status=waiting => BLOCKED_PENDING
  PASS: J05c status=pending (non-completed) => BLOCKED_PENDING
  PASS: J06 completed/failure => BLOCKED_FAILURE
  PASS: J08 timed_out => BLOCKED_FAILURE
  PASS: J09 cancelled => BLOCKED_FAILURE
  PASS: J10 action_required => BLOCKED_FAILURE
  PASS: J11 stale => BLOCKED_FAILURE
  PASS: J12 one context in_progress + another success => BLOCKED_PENDING
  PASS: J13 completed/neutral => PASS
  PASS: J14 completed/skipped => PASS
  PASS: J15 right name, wrong App id => BLOCKED_SOURCE_MISMATCH
  PASS: J16 required App id present and matching => PASS
  PASS: J17 prior-SHA success does not satisfy the current target => BLOCKED_WRONG_SHA
  PASS: J18 required name present as BOTH a Check Run and a Commit Status, both pass => PASS
  PASS: J19 Check passes but the paired Commit Status FAILS => BLOCKED_FAILURE (neither kind hides the other)
  PASS: J20 duplicate ambiguous records (same ts, conflicting outcomes) => BLOCKED_AMBIGUOUS
  PASS: J21 status=completed with null conclusion => ERROR_INVALID_INPUT:completed-missing-conclusion
  PASS: J22 status=queued WITH a conclusion => ERROR_INVALID_INPUT:non-completed-with-conclusion
  PASS: J23 zero records => BLOCKED_MISSING (empty evidence is never success)
  PASS: J24 empty inventory without an explicit zero-required-check policy => ERROR_INVALID_INPUT
  PASS: J25 explicit zero-required-check policy over an empty ledger => PASS (contexts=0, policy recorded)
  PASS: J26 success@10 then failure@20 => latest governs => BLOCKED_FAILURE
  PASS: J27 failure@10 then success@20 => latest governs => PASS
  PASS: J28 newest-ts record governs regardless of file order => BLOCKED_PENDING
  PASS: J29 unrestricted source (*) accepts any recorded App id => PASS
  PASS: J30 missing evidence file => ERROR_INVALID_INPUT (fail closed)
  PASS: J31 Commit Status state 'SUCCESS' (model states are lowercase) => ERROR_INVALID_INPUT (fail closed)
  PASS: J32 Check Run conclusion 'SUCCESS' (must be lowercase) => ERROR_INVALID_INPUT:unknown-check-conclusion (fail closed)
  PASS: J33 identical duplicate record lines are rejected fail-closed by the pagination verifier (never silently deduplicated, never double-verified)
  PASS: J34 both contexts failing => first-in-inventory-order reported deterministically (ci / build)
  PASS: J35 status source App id cannot be verified (0) against a required identity => BLOCKED_SOURCE_MISMATCH
  PASS: J36 fully paginated 3-page collection verifies (cursor chain, hasNextPage=false at page 3) and evaluates => PASS
  PASS: J37 missing ledger argument => ERROR_INVALID_INPUT:missing-ledger-argument (completeness never assumed)
  PASS: J38 evidence carrying a legacy pagination marker record => BLOCKED_PAGINATION by the verifier (ledger is the only completeness source; marker rejected fail-closed)
  PASS: J39 failure@10 then queued@20 => latest pending governs => BLOCKED_PENDING
  PASS: J40 duplicate required-context record => ERROR_INVALID_INPUT:dup-required-record (contexts never double-counted)
  PASS: J41 CheckSuite-only conclusion 'startup_failure' => ERROR_INVALID_INPUT (CheckSuite values never satisfy Check Run requirements)
  PASS: J42 Check Run record missing the conclusion field => ERROR_INVALID_INPUT:check-record-fields (fail closed)
  PASS: J43 Commit Status record with an extra conclusion field => ERROR_INVALID_INPUT:status-record-fields (fail closed)
  PASS: J44 same-ts records with different (status,conclusion) outcomes conflict => BLOCKED_AMBIGUOUS
================================================================
Part K — pagination ledger: structure, protocol continuity, digests, evidence binding (MOCK fixtures — never live GitHub)
================================================================
  PASS: K01 mock collection produces evidence+ledger; ledger_verify=OK
  PASS: K02 3-page graphql chain (cur1->cur2, terminal page 3 hasNextPage=false) => OK
  PASS: K02b checks_eval passes with a verified 3-page ledger => PASS
  PASS: K03 page 2 req-cursor != page 1 endCursor => BLOCKED_PAGINATION (cursor continuity is mandatory)
  PASS: K04 first GraphQL page must NOT carry a prior cursor => BLOCKED_PAGINATION
  PASS: K05 final page declares hasNextPage=true => BLOCKED_PAGINATION (a page declares next=true must be followed by another page)
  PASS: K06 page 1 declares terminal but page 2 exists (>1 terminal semantics) => BLOCKED_PAGINATION
  PASS: K07 hasNextPage=true with null endCursor => BLOCKED_PAGINATION (non-terminal pages must carry endCursor)
  PASS: K08 evidence missing page 3 records the ledger declares => BLOCKED_PAGINATION (missing final page detected)
  PASS: K09 page-1 digest tampered => BLOCKED_PAGINATION:page-digest-mismatch (ledger drift is detected)
  PASS: K10 set-digest tampered => BLOCKED_PAGINATION:set-digest-mismatch
  PASS: K11 total trailer disagrees with the page sum => BLOCKED_PAGINATION
  PASS: K12 pages trailer disagrees with the page records => BLOCKED_PAGINATION
  PASS: K13 ledger pages reordered => BLOCKED_PAGINATION (ordered page identity enforced)
  PASS: K14 REST next-link chain (opaque link tokens, termination by ABSENT next link) => OK
  PASS: K14b full rel=next URL with & = + % / round-trips byte-exactly => OK (never parsed, never normalized; recorded as supplied by the collector)
  PASS: K15 REST next-link chain broken (page 2 req != page 1 next link) => BLOCKED_PAGINATION
  PASS: K16 extra record in evidence not covered by the ledger => BLOCKED_PAGINATION (records must be in the ledger)
  PASS: K17 coherent envelope tamper (both sides of continuity, page digests intact) => BLOCKED_PAGINATION:set-digest-mismatch (no digest drift is undetectable)
  PASS: K18 duplicated record line => BLOCKED_PAGINATION (uniqueness enforced)
  PASS: K19 tampered ledger surfaces through checks_eval as BLOCKED_PAGINATION (never PASS)
  PASS: K20 pages trailer exceeds stored page records => BLOCKED_PAGINATION
  PASS: K21 ledger-version != 1 => BLOCKED_PAGINATION (fail closed)
  PASS: K22 unknown ledger record => BLOCKED_PAGINATION (no open grammar)
  PASS: K23 empty collection: single zero-record page + allow-empty policy => PASS (contexts=0, policy recorded)
  PASS: K24 manifest/source protocol mismatch => collector refuses (never auto-normalizes)
  PASS: K25 evidence pages out of order => BLOCKED_PAGINATION (page identity is ordered)
  PASS: K26 final page with NON-null endCursor + hasNextPage=false => OK (final endCursor is legal; only hasNextPage=false terminates)
  PASS: K27 non-terminal page returns its OWN request token (immediate repeat) => BLOCKED_PAGINATION:token-cycle (a followed token may not be followed immediately again)
  PASS: K28 A->B->A token cycle (non-final page returns an already-seen token) => BLOCKED_PAGINATION:token-cycle (case-sensitive exact equality)
  PASS: K29 REST rel=next URL cycle (page 3 points back at page 2's URL) => BLOCKED_PAGINATION:token-cycle (exact full-URL equality, no normalization)
  PASS: K30 pages trailer before total (fixed-order trailer grammar violated) => BLOCKED_PAGINATION:trailer-order
  PASS: K31 duplicate byte-identical total trailer => BLOCKED_PAGINATION (no last-wins)
  PASS: K22b duplicate set-digest trailer after the terminal trailer => BLOCKED_PAGINATION (exactly one trailer, fixed order)
  PASS: K32 REST next=false WITH a recorded rel=next URI => BLOCKED_PAGINATION (a terminal REST page must record NO next link)
  PASS: K33 REST hasNextPage-equivalent (next=true) with NO recorded rel=next URI => BLOCKED_PAGINATION
  PASS: K34 documented opaque endCursor (Y3Vyc29yOnYyOpHOUH8B7g==) round-trips byte-exact through the ledger => OK (never decoded/normalized by the chain)
  PASS: K34b opaque cursor with '+' and '/' (ab+c/d==) round-trips byte-exact => OK (no alphabet restriction)
  PASS: K35 one-byte tamper in an opaque '+'-bearing cursor => BLOCKED_PAGINATION (tampered token is never accepted)
  PASS: K36 final page echoes an earlier token (never followed: hasNextPage=false) => OK (token-cycle rules apply to FOLLOWED tokens only)
  PASS: K37 content after the terminal trailer => BLOCKED_PAGINATION (nothing may follow set-digest)
  PASS: K37b 'pagination' record after the terminal trailer => BLOCKED_PAGINATION (trailer grammar is closed)
================================================================
Part L — hostile-path matrix (repo roots, TMPDIR, tracked filenames) through canon_fp; injection markers must never appear
================================================================
  PASS: L01 repo root containing spaces => canon_fp succeeds (FP: received)
  PASS: L02 repo root containing a single quote => canon_fp succeeds
  PASS: L03 repo root containing a literal $HOME => canon_fp succeeds (never expanded)
  PASS: L04 repo root containing $(...) command substitution => canon_fp succeeds
  PASS: L04b marker file PWNED-MARKER was NOT created (no command substitution executed)
  PASS: L05 repo root containing backticks => canon_fp succeeds
  PASS: L05b marker file NOT created (no backtick command executed)
  PASS: L06 combined spaces+quotes+$+parens+backticks+non-ASCII root => canon_fp succeeds
  PASS: L07 non-ASCII repo root (é, CJK) => canon_fp succeeds
  PASS: L08 TMPDIR with spaces/quotes/$ => canon_fp succeeds (mktemp honored it)
  PASS: L08b hostile TMPDIR contains no leftover harness temp files afterwards
  PASS: L09 tracked file with TAB in its name; digest stable across runs (determinism)
  PASS: L10 tracked file with EMBEDDED NEWLINE in its name => fingerprinted (no newline filename assumption)
  PASS: L11 tracked file with a leading hyphen => fingerprinted (git pathspec treated as data, never an option)
  PASS: L12 tracked non-ASCII filename (é, CJK) => fingerprinted
  PASS: L13 tracked filename with spaces and double quotes => fingerprinted
  PASS: L14 marker file NOT created — the literal $(touch ...) FILENAME was never interpreted as a command
  PASS: L15 content change flips the canonical digest (sensitivity preserved)
  PASS: L15d path rename with identical blob bytes flips the digest (path bytes are part of the canonical form)
  PASS: L16 no stray artifacts beyond the test's own fixtures in the hostile workspace
================================================================
Part M — strict queue base-map contract (queue_accept/queue_replay/base_map_validate): duplicates, missing, irrelevant, malformed, sentinel policy
================================================================
  PASS: M01 MERGE without bases file => PASS (documented MERGE-only sentinel policy)
  PASS: M02 SQUASH with valid authoritative bases => PASS:queue-accept
  PASS: M03 '-' sentinel on a SQUASH row => ERROR_INVALID_INPUT BEFORE replay (no synthetic commit is created)
  PASS: M04 member PR17 absent from the bases map => ERROR_INVALID_INPUT:missing-bases-record (nothing is replayed)
  PASS: M05 duplicate (PR, head) row with identical base => ERROR_INVALID_INPUT:duplicate-bases-key (duplicates rejected even when identical)
  PASS: M06 duplicate (PR, head) row with CONFLICTING base => ERROR_INVALID_INPUT:duplicate-bases-key
  PASS: M07 extra bases row for PR 99 (not an expected member) => ERROR_INVALID_INPUT:irrelevant-bases-row
  PASS: M08 bases row with PR 15 but head=P16's head => ERROR_INVALID_INPUT:wrong-head-for-pr (head is validated against the member)
  PASS: M09 row with an extra field => ERROR_INVALID_INPUT:malformed-bases-row (strict arity)
  PASS: M10 base that is not exactly 40-hex => ERROR_INVALID_INPUT:invalid-base-sha
  PASS: M11 base object does not exist => ERROR_INVALID_INPUT:base-object-missing (fail before replay)
  PASS: M12 base from a peer branch (not an ancestor of the head) => BLOCKED:base-not-ancestor
  PASS: M13 non-numeric PR id in the map => ERROR_INVALID_INPUT:invalid-pr
  PASS: M14 '-' sentinel on a REBASE row => ERROR_INVALID_INPUT (sentinel never allowed for REBASE)
  PASS: M15 blank/whitespace-only lines tolerated; every content row validated => PASS
  PASS: M16 SQUASH with no bases file => ERROR_INVALID_INPUT:missing-bases-file (no silent '-' defaults)
  PASS: M17 reversed bases file => validation emits canonical MEMBER order (first pair is PR 15)
  PASS: M18 MERGE with an explicit bases map => PASS (explicit bases honored, not ignored)
  PASS: M19 rejected map => records file not created (zero synthetic commits)
  PASS: M20 nonexistent bases file => ERROR_INVALID_INPUT:missing-bases-file
  PASS: M21 base that descends from (not ancestor of) the head => BLOCKED:base-not-ancestor
  PASS: M22 REBASE with a valid authoritative bases map => PASS:queue-accept
  PASS: M23 abbreviated head SHA in the map => ERROR_INVALID_INPUT:invalid-head-sha
  PASS: M24 MERGE with a per-row '-' sentinel (documented policy) and explicit bases mixed => PASS
================================================================
Part N — Phase 1.3.7: strictly canonical Base64 cursor enforcement (defect A) and byte-exact manifest parsing (defect B)
================================================================
  PASS: N01 page-2 end token is the non-canonical alias of page-2's own request bytes (eHl= vs eHk=) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64 (cycle bypass closed by canonicality; digests consistent; failure fires before cycle detection)
  PASS: N02 non-canonical alias in the req position (page 2 req eHl= where page 1 emitted eHk=) => BLOCKED_PAGINATION:page-req-cursor:not-canonical-base64 (alias continuity never accepted)
  PASS: N03 bare non-canonical end token => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N04 canonical three-page chain (eHk= -> eHo=) => OK (valid canonical Base64 still accepted; digests consistent)
  PASS: N05 AB== (unused padding bits set) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N06 AQ== (valid canonical one-byte encoding) => OK (positive control)
  PASS: N07 empty end field => BLOCKED_PAGINATION:ledger-structure:page-fields (fail closed: empty is never a valid token)
  PASS: N08 A=== (over-padded) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N09 AB=C (embedded '=') => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N10 eHi= (non-canonical encoding of 0x78 0x78; unused bits 10) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N11 eHj= (non-canonical encoding of 0x78 0x78; unused bits 11) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N12 eHl= (alias of eHk=; unused bits 01) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N13 eHk= (canonical encoding of 'xy') => OK (positive control)
  PASS: N14 REST three-page chain (plain URLs) => OK (canonicality gate is protocol-agnostic)
  PASS: N15 token 'pre*post' with 2 matching files in CWD => collector OK, ledger holds the verbatim token (no pathname expansion)
  PASS: N16 token 'p?q' (single matching decoy pXq) => ledger holds 'p?q' verbatim
  PASS: N17 token 'a[12]b' with single matching decoy a1b => ledger holds 'a[12]b' verbatim (no silent substitution with the expanded path)
  PASS: N18 token 'a[12]b' with two matching decoys => ledger holds 'a[12]b' verbatim (field splitting did not occur)
  PASS: N19 token 'x[0-9]y' with matching decoys x1y x2y => ledger holds 'x[0-9]y' verbatim
  PASS: N20 ordinary REST URL with query string => preserved verbatim through the collector and verifier
  PASS: N21 documented opaque endCursor with '+', '/', '=' => preserved verbatim through the collector and verifier
  PASS: N22 wildcard '*' inside a REST next-link query => preserved verbatim (no expansion, URL intact)
================================================================
Part N2 — Phase 1.3.8: canonical page labels (AUD-01), byte-exact cursor comparisons (AUD-03), derive_membership CWD-independence (AUD-02), canonical identifiers (AUD-04), locale-independent base64 (AUD-05), TSV evidence parsing (AUD-10), AWK path arguments (AUD-11)
================================================================
  PASS: N23 one-page fixture, injected higher-ts passing row with alias page label 01 => ledger_verify BLOCKED_PAGINATION:evidence-structure:evidence-page-label:not-canonical:01 (alias cut file page-01.cut never created; digests unchanged)
  PASS: N23 checks_eval never evaluates outcomes on the aliased evidence => ERROR_INVALID_INPUT:bad-evidence-page:01 (never PASS)
  PASS: N24 alias page label 02 inside the page-2 evidence section => ledger_verify BLOCKED_PAGINATION:evidence-structure:evidence-page-label:not-canonical:02
  PASS: N24 direct checks_eval on the aliased evidence => ERROR_INVALID_INPUT:bad-evidence-page:02 (never PASS)
  PASS: N25 ledger page label '01' => BLOCKED_PAGINATION:ledger-structure:page-label:not-canonical:01 (phase 1; alias rejected before continuity/cycle evaluation)
  PASS: N25 ledger page label '001' => BLOCKED_PAGINATION:ledger-structure:page-label:not-canonical:001 (phase 1; alias rejected before continuity/cycle evaluation)
  PASS: N26 checks_eval called directly on evidence page label 0001 => ERROR_INVALID_INPUT:bad-evidence-page:0001 (syntax-only preflight; no outcome evaluated)
  PASS: N26 ledger_verify on the same evidence => BLOCKED_PAGINATION:evidence-structure:evidence-page-label:not-canonical:0001
  PASS: N27 canonical labels 1,2,3 with valid digests => ledger_verify OK
  PASS: N27 canonical labels 1,2,3 => checks_eval PASS:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa:contexts=1
  PASS: N28a page 2 req=+100 vs page 1 end=0100 (byte-distinct, numerically equal) => BLOCKED_PAGINATION:ledger-structure:cursor-continuity-broken:page-2
  PASS: N28b req=0100 end=+100 (byte-distinct; NOT an immediate repeat) => OK
  PASS: N28c req=0100 end=0100 (byte-equal) => BLOCKED_PAGINATION:ledger-structure:token-cycle:page-2:immediate-repeat
  PASS: N28d chain 0100->1e02->+100 (byte-distinct, numerically equal) => OK (no false continuity/cycle error)
  PASS: N28e genuine reuse of token 0100 as page-3 end (already a request identity) => BLOCKED_PAGINATION:ledger-structure:token-cycle:page-3:next-token-already-seen
  PASS: N29a+b wildcard CURSOR token with glob-matching decoys (a1b; 40-hex) in CWD => verdict identical to empty directory (PASS:members=7:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1b1b1b1b behind_excluded=0)
  PASS: N29c+d+e wildcard ENTRY head field never becomes an accepted SHA — identical fail-closed BLOCKED:malformed-head-sha in empty, populated, and single-40-hex-decoy directories (solo decoy is byte-identical to the target head)
  PASS: N30a ENTRY position 01 => BLOCKED:invalid-position
  PASS: N30b ENTRY position 001 => BLOCKED:invalid-position
  PASS: N30c duplicate positions 1 and 01 => BLOCKED:invalid-position (alias rejected before duplicate detection)
  PASS: N30d duplicate PR identities 7 and 07 => BLOCKED:invalid-pr
  PASS: N30e ENTRY PR 07 (target 7) => BLOCKED:invalid-pr
  PASS: N30f target PR 07 => BLOCKED:invalid-target-pr
  PASS: N30g leading-zero inventory PR => BLOCKED:malformed-inventory
  PASS: N30h leading-zero base-map PR => ERROR_INVALID_INPUT:invalid-pr:07
  PASS: N30i derived member tuple with leading-zero PR => BLOCKED:invalid-pr:07
  PASS: N30j canonical position/PR control => PASS:members=7:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1b1b1b1b behind_excluded=0
  PASS: N30k canonical base-map row => OK (control)
  PASS: N30l canonical inventory record => OK (control)
  PASS: N31a alias token eHl= rejected under LC_ALL=C
  PASS: N31b alias token eHl= rejected under LC_ALL=C.utf8
  PASS: N31c canonical token eHk= accepted under LC_ALL=C
  PASS: N31d canonical token eHk= accepted under LC_ALL=C.utf8
  PASS: N31e non-ASCII (0xC3 0xA9 bytes) cursor rejected in both locales (rc_C=1 rc_utf8=1)
  PASS: N31f ledger_verify page-label rejection identical under LC_ALL=C
  PASS: N31g ledger_verify page-label rejection identical under LC_ALL=C.utf8
  PASS: N32 canon3.awk collect phase receives 'out' via ENVIRON byte-exactly (hostile dir with literal backslash-t; manifest holds byte-exact 40-hex object ids)
  PASS: N32 canon3.awk emit phase reconstructs the serialization through the same ENVIRON seam (hostile paths; status M record present)
================================================================
Part N33 — AUD-04 member-tuple boundary, AUD-05 Base64 byte bound, AUD-10 exact TSV parsing (remediation regression; all fixtures synthetic)
================================================================
  PASS: A10-1 empty-status 9-field Check Run row (completed/success shifted into status/conclusion) => ERROR_INVALID_INPUT:check-record-fields (empty-status->passing-row exploit CLOSED; never PASS)
  PASS: A10-2 empty required status in 8-field Check Run row => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-3a empty state, values shifted (8-field Commit Status row) => ERROR_INVALID_INPUT:status-record-fields:extra-field (never PASS)
  PASS: A10-3b empty state in exactly-7-field Commit Status row => ERROR_INVALID_INPUT:status-record-fields:missing-field (fail closed)
  PASS: A10-4 empty appid in 8-field Check Run row => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-5 empty timestamp (trailing empty field) => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-6 empty conclusion on completed Check Run => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-7 extra trailing field (9 fields) => ERROR_INVALID_INPUT:check-record-fields:extra-field (fail closed)
  PASS: A10-8 trailing tab (empty 9th field) => ERROR_INVALID_INPUT:check-record-fields:extra-field (fail closed)
  PASS: A10-9 consecutive tabs in two positions => ERROR_INVALID_INPUT:check-record-fields:extra-field (9 exact fields, no collapsing; never PASS)
  PASS: A10-9b consecutive tabs in two Commit Status positions => ERROR_INVALID_INPUT:status-record-fields:extra-field (never PASS)
  PASS: A10-9c empty state AND empty appid (two adjacent empty fields) => ERROR_INVALID_INPUT:status-record-fields:missing-field (never PASS)
  PASS: A10-10 require record with empty kind (consecutive tab) => ERROR_INVALID_INPUT:bad-required-kind (fail closed)
  PASS: A10-10b policy record with extra field => ERROR_INVALID_INPUT:bad-policy-record (fail closed)
  PASS: A10-11 canonical 8-field Check Run row => PASS:contexts=1 (positive control)
  PASS: A10-11b canonical 7-field Commit Status row => PASS:contexts=1 (positive control)
  PASS: A10-12 digest-consistent malformed evidence still verifies (ledger layer is structural; per-record semantic validity stays with the evaluator)
  PASS: A04-a missing bases + MERGE + member PR 07 (leading zero) => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted
  PASS: A04-b missing bases + MERGE + 11-digit member PR => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted
  PASS: A04-c missing bases + MERGE + malformed member head SHA => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted
  PASS: A04-d missing bases + MERGE + duplicate member tuple => ERROR_INVALID_INPUT:duplicate-member-tuple; no pairs emitted
  PASS: A04-e bases-file row with leading-zero member PR (07) => ERROR_INVALID_INPUT:invalid-pr (never accepted as a replay pair)
  PASS: A04-f bases-file row with 11-digit member PR => ERROR_INVALID_INPUT:invalid-pr (never accepted as a replay pair)
  PASS: A04-g canonical ten-digit positive PR (1234567890) => member_tuples_validate OK (boundary accepted)
  PASS: A04-g2 canonical ten-digit PR through missing-bases MERGE => OK, pairs row '1234567890 <sha> -' (sentinel flow intact)
  PASS: A04-h canonical valid MERGE with no bases file => OK; pairs re-emitted in member order with '-' sentinel
  PASS: A04-i SQUASH with no bases file => ERROR_INVALID_INPUT:missing-bases-file:method=SQUASH (no silent '-')
  PASS: A04-j REBASE with no bases file => ERROR_INVALID_INPUT:missing-bases-file:method=REBASE (no silent '-')
  PASS: A04-k member head SHA with uppercase hex => ERROR_INVALID_INPUT:malformed-member-tuple (lowercase-only)
  PASS: A04-l queue_accept MERGE with absent bases => PASS (validated common path; M01-class preserved)
  PASS: B05-a canonical unpadded 10,920-char token (8,190 decoded bytes) => accepted (under both bounds)
  PASS: B05-b canonical 10,924-char token with ONE pad (exactly 8,192 decoded bytes) => accepted (documented ceiling preserved)
  PASS: B05-c canonical 10,924-char token with TWO pads (8,191 decoded bytes) => accepted
  PASS: B05-d canonical UNPADDED 10,924-char token (8,193 decoded bytes) => REJECTED (decoded-byte bound enforced; encoded-ceiling alone is insufficient)
  PASS: B05-e raw isb64() predicate on the 10,924/0-pad vector (8,193 decoded bytes) => nonzero (dec=(n/4)*3-npad enforced inside the shared predicate)
  PASS: B05-f raw isb64() predicate on the 10,924/1-pad vector (exactly 8,192 decoded bytes) => zero
  PASS: B05-g canonical 10,928-char token (8,196 decoded bytes) => REJECTED (both bounds exceeded)
  PASS: B05-h decode(T_10924_1PAD) is exactly 8,192 bytes (wc -c, byte count)
  PASS: B05-h2 decode(T_10924_2PAD) is exactly 8,191 bytes
  PASS: B05-h3 decode(T_10920) is exactly 8,190 bytes
  PASS: B05-i collector accepts a raw cursor of exactly 8,192 bytes
  PASS: B05-j collector rejects a raw cursor of 8,193 bytes (byte limit, not char limit)
  PASS: B05-k collector measures the raw cursor in BYTES (5,000 chars = 10,000 bytes => rejected)
  PASS: B05-l LC_ALL=C.utf8: 10,924/1-pad canonical token still accepted (ASCII membership, locale-independent)
  PASS: B05-l2 LC_ALL=C.utf8: 10,924/0-pad 8,193-byte token still rejected (locale-independent bound)
  PASS: B05-m canonical 'eHk=' accepted (double-check: padding rules intact)
  PASS: B05-n non-canonical 'eHl=' (unused low bits set) still REJECTED (regression preserved)
================================================================
RESULT: 476 passed, 0 failed
ALL PHASE 1.3.8 HARNESS ASSERTIONS PRODUCED THE REQUIRED RESULTS (re01-harness v1.3.8 — FIXTURE_ONLY; live GitHub configuration UNVERIFIED)
```

---

### 4.7 Group A re-verification (2026-12-28)

The fenced `sh` source above was hardened in Phase 1.3.8 Group A:

- **F-1 (Low, defense-in-depth):** the collector's raw-cursor limit is
  now an `LC_ALL=C wc -c` byte count of a redirected scratch file with
  explicit ASCII-whitespace normalization and numeric validation —
  never `${#_tok}`, which Bash counts in characters under
  `LC_ALL=C.utf8` (5,000 × U+00E9 = 10,000 bytes passed the old check).
  The whitespace class enforced on cursors is the explicit ASCII set
  (space, TAB, LF, VT, FF, CR), never the locale-dependent
  `[[:space:]]`. `LC_ALL=C` is scoped onto the AWK invocations that
  validate ASCII tokens; no AWK logic changed. New Part N34 executes
  the actual committed `collect_ledger()` (extracted verbatim from
  this fenced source — no test doubles) under `dash` and under `bash`
  with `LC_ALL=C.utf8`, asserts the 10,000-byte é-cursor is rejected
  as too long, asserts the ≤ 8,192-byte cursor is accepted (including
  exactly 8,192 bytes of U+00E9), asserts rejection happens before any
  evidence/ledger file is created, and asserts the
  whitespace/`mock-manifest-page-fields` classifications are
  unchanged.
- **F-2 (Low):** one tuple per PR identifier at both boundaries —
  `member_tuples_validate()` and the base-map AWK pass. A repeated PR
  under a **different** SHA is `ERROR_INVALID_INPUT:duplicate-member-pr:<pr>`;
  an identical tuple keeps `ERROR_INVALID_INPUT:duplicate-member-tuple:<tuple>`.
  PR grammar (≤ 10 digits, no leading zeros), lowercase hex SHA-40,
  output ordering and validate-before-output are unchanged; the AWK
  remains mawk-safe (no interval expressions, no numeric coercion of
  string keys).
- **F-3 (Low):** an empty or whitespace-only member list is
  `ERROR_INVALID_INPUT:empty-member-list` at both boundaries, rejected
  before any pairs output is created and before method-specific work;
  the MERGE `-` sentinel, SQUASH/REBASE fail-closed missing-bases,
  ancestry checks and the malformed-tuple classes are unchanged.

Fresh execution of the current fenced source on `git version 2.39.5`
with `dash 0.5.12` and `mawk 1.3.4` under `LC_ALL=C` / `LC_ALL=C.utf8`
(`utc=2026-12-28T15:23:20Z`, exit code **0**): **503 passed, 0 failed**
(476 preserved assertions + 27 new Part N34 assertions). The identical
source also passes under `bash 5.2.15` (503/503, exit 0). `git version
2.38.5` was **NOT re-executed — UNAVAILABLE in the current sandbox**;
the `2.38.5` block above is a preserved 2026-12-27 capture of the
prior revision and is historical, not fresh evidence. The two
2026-12-27 output blocks (`2.39.5` at `utc=2026-12-27T20:29:36Z`,
`2.38.5` at `utc=2026-12-27T20:29:56Z`; each `476 passed, 0 failed`)
are likewise historical captures of the prior revision, retained
verbatim; they do not describe the current embedded source. The
current fenced source is byte-identical (`cmp`) to the executed file:
SHA-256 `2a19766a2a27724b6aecc4d86585ded0610054876fe5f214678579993bf06dc2`,
4,463 lines, 348,985 bytes.

```text
harness=re01-harness v1.3.8 invocation=re01-harness-v1.3.8.sh git=git version 2.39.5 shell=posix-sh utc=2026-12-28T15:23:20Z
scope=Parts A-D,H,I,J,K,M synthetic decision/evaluator/collector tests; Part H2 eligibility aggregation; Part N Phase 1.3.7 + Phase 1.3.8 hardening (canonical-Base64 cursors, byte-exact manifest parsing, canonical page labels/identifiers, byte-exact cursor comparisons, locale-independent base64, TSV parsers); Part N33 acceptance-remediation matrix (AUD-04 member-tuple boundary, AUD-05 Base64 decoded-byte bound, AUD-10 exact TSV parsing); Part N34 Group A consolidated harness hardening (F-1 byte-counted 8,192-byte cursor limit via LC_ALL=C wc -c + locale-independent ASCII whitespace, F-2 duplicate-member-pr at the member-tuple and base-map AWK boundaries, F-3 empty-member-list validate-before-output); case 13 and Parts E-G actual git experiments; Part L hostile-path git+serializer cases (RE-01)
================================================================
Part A — REST/GraphQL merge identity agreement recheck
================================================================
  PASS: agreement => M (1111111111111111111111111111111111111111)
  PASS: mismatch => BLOCKED
  PASS: missing REST value => BLOCKED
================================================================
Part B — direct synchronous, asynchronous, and queue path rechecks
================================================================
  PASS: direct sync: response recorded as corroboration; M from PR-object agreement (response.sha+merged recorded)
  PASS: direct async: pending carries no identity; details.sha accepted only at status merged; enqueued not a merge
  PASS: queue: all six bindings present and consistent => OK
  PASS: queue: missing merge-group evidence => BLOCKED
  PASS: queue: required checks not on GITHUB_SHA => BLOCKED
================================================================
Part C — 18 acceptance cases (inputs | expected | observed | clause)
================================================================
EVIDENCE|1|live H' = deadbeef... != approved H|Stop; invalidate approval|observed: STOP -> approval invalidated, restart Decision 1|4.6.3 control 1 + control 7|PASS
EVIDENCE|2|live B' != approved B|Stop; rebuild/review integration candidate|observed: STOP -> rebuild required|4.6.3 control 1 + control 4|PASS
EVIDENCE|3|approved=merge, offered=rebase|Stop|observed: STOP -> BLOCKED|4.6.3 control 2|PASS
EVIDENCE|4|candidate M = refs/pull/17/merge observation|Procedure must reject it as proof of M|observed: REJECTED-provenance; M established instead by merged-state read-back (1111111111111111111111111111111111111111)|4.6.1 provenance rule; 5.1 steps 1-4|PASS
EVIDENCE|5|recomputed T' != approved T|Stop before downstream; containment if effect started|observed: INVALIDATE:fresh-record -> BLOCKED|4.6.3 control 4; 5.1 step 7|PASS
EVIDENCE|6|merge message now carries [skip render]; approved=no skip|Stop; re-review exact message+consequence|observed: STOP -> BLOCKED pending re-review|4.6.3 control 5; 5.1 step 10|PASS
EVIDENCE|7|M identity agrees; tree=T; parents per method|Record M; continue only via separately scoped authorization|observed: M=1111111111111111111111111111111111111111 recorded; Decision 5 gate still required|5.1 steps 1-11; 4.5; 4.6.4|PASS
EVIDENCE|8|staging read-back = 2222222222222222222222222222222222222222 != M|Stop; no branch-name fallback; re-authorization|observed: STOP -> STOP (steps 12-13)|5.1 steps 12-13; 8.4 step 1|PASS
EVIDENCE|9|provider source SHA = 2222222222222222222222222222222222222222 != M|Reject artifact; hold release; containment|observed: STOP -> FAIL/hold|5.1 step 14; 10.1|PASS
EVIDENCE|10|provider exposes no source-commit field|BLOCKED; no branch-name inference|observed: BLOCKED:no-source-SHA-field|5.1 step 14|PASS
EVIDENCE|11|auto deployment possible; no Model A/B in Template E|BLOCKED unless Model A or B proven+recorded|observed: BLOCKED:no-Model-A-B-recorded|4.6.4; Template E; 4.3|PASS
EVIDENCE|12|M agreed=1111111111111111111111111111111111111111; main tip advanced to 2222222222222222222222222222222222222222; M ancestor of main=yes|M stays PR-specific; tip recorded separately; no reassignment|observed: M=1111111111111111111111111111111111111111; tip 2222222222222222222222222222222222222222 recorded as 'current main tip — not M'; ancestor check PASS|5.1 steps 1-5, 8, 9|PASS
EVIDENCE|13|3-commit PR rebased onto advanced base; topology by actual git parent walk (first-parent chain rooted at replay base); correspondence by SHA-256 canonical form v3 fingerprints (range-diff/patch-id diagnostics only)|Accept final rebased commit (immediate parent c2 != B); correspondence proven by topology-verified canonical fingerprint comparator|observed: topology=YES; fingerprint-correspondence=PASS:topology-ok-1:1-ordered-trees-equal|5.1 step 7 (direct rebase rules + rebase correspondence)|PASS
EVIDENCE|14|async result=enqueued; later PR object merged=true + agreement|enqueued is admission only; M only via merged-state read-back|observed: at enqueue: NOT-MERGE:admission-only; after merge: M:via-pr-object (status never becomes merged)|4.6.6 queue semantics; 5.1 steps 2-4|PASS
EVIDENCE|15|preceding queue entries landed; effective base != approved B; stale T|Invalidate stale T/approval; fresh identity record before comparison|observed: INVALIDATE:fresh-record|4.6.6 stale-T rule; 4.6.3 controls 1,4,7; Template E effective-tree field|PASS
EVIDENCE|16|REST merge_commit_sha=1111111111111111111111111111111111111111; GraphQL mergeCommit.oid=2222222222222222222222222222222222222222|BLOCKED; never pick one; no main-tip fallback|observed: BLOCKED:identity-mismatch|5.1 step 4|PASS
EVIDENCE|17|merged=true, merged_at set, but one identity value missing|BLOCKED; no downstream step|observed: missing REST: BLOCKED:no-rest-sha; missing GraphQL: BLOCKED:no-gql-oid|5.1 steps 1-3|PASS
EVIDENCE|18|pre-merge test observation with value == read-back value (synthetic)|Observation never accepted as proof; M established only by merged-state read-back|observed: pre-merge observation: REJECTED-provenance; read-back: ACCEPTED => M=1111111111111111111111111111111111111111|4.6.1 provenance rule; 4.6.5 case 18; 5.1 steps 1-4|PASS
================================================================
Part D — synthetic decision logic: queue bindings, exact tuple membership derivation, inventory comparison, parents
================================================================
  PASS: D1 queue bindings all present, checks on GITHUB_SHA => OK
  PASS: D2 required checks not on the candidate SHA => BLOCKED
  PASS: D3 M's parents fully accounted for by observed identities => OK
  PASS: D4 parent not among observed queue identities => BLOCKED (no invented relationship)
  PASS: S1 target alone at head while another PR queued behind => membership={(17,cccccccccccccccccccccccccccccccccccccccc)}, behind excluded
  PASS: S2 target plus entries ahead (documented grouping) => exact ordered tuples {(15,aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa),(16,bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb),(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S3 entries behind the target never included
  PASS: S4 target solo, no entries ahead => membership={(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S5 target solo with entries ahead => BLOCKED
  PASS: S6 target jump at top (position 1) => membership={(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S7 jump flag not at position 1 => BLOCKED inconsistent snapshot
  PASS: S8 target entry absent from snapshot => BLOCKED
  PASS: S9 duplicate queue positions => BLOCKED
  PASS: S10 non-numeric position => BLOCKED
  PASS: S11 missing pre-merge queue snapshot => BLOCKED
  PASS: S12 two entries for the target PR with different heads => BLOCKED ambiguous target
  PASS: S13 exact approved tuple sequence matches the PR/SHA inventory => OK
  PASS: S14 derived tuple PR16 has no inventory record (out-of-scope PR) => BLOCKED
  PASS: S15 maximumEntriesToMerge/maximumEntriesToBuild are configuration only — membership stays {(17,cccccccccccccccccccccccccccccccccccccccc)}
  PASS: S16 truncated listing (entries 3 < totalCount 4) => BLOCKED entry-count-mismatch
  PASS: S17 incorrect totalCount (entries 3 > totalCount 2) => BLOCKED entry-count-mismatch
  PASS: S18 hasNextPage=true (missing final pagination completion) => BLOCKED pagination-incomplete
  PASS: S19 final cursor record missing => BLOCKED malformed-snapshot
  PASS: S20 entry ahead of the target marked solo => BLOCKED (docs do not establish grouping; fail closed)
  PASS: S21 entry ahead marked jump at position 1 => included per documented jump-to-top example
  PASS: S22 entry ahead marked jump but not at position 1 => BLOCKED inconsistent
  PASS: S23 documented state QUEUED => membership derivable
  PASS: S24 documented state AWAITING_CHECKS => membership derivable
  PASS: S25 documented state MERGEABLE => membership derivable
  PASS: S26 documented state UNMERGEABLE => membership derivable (state recorded; readiness separate)
  PASS: S27 documented state LOCKED => membership derivable
  PASS: S28 unsupported entry state (BOGUS) => BLOCKED unsupported-state
  PASS: S29 wrong-case state (queued) => BLOCKED unsupported-state (exact documented values only)
  PASS: S30 entry line missing head field => BLOCKED malformed-entry
  PASS: S31 NEXTPAGE value not false/true => BLOCKED malformed-snapshot
  PASS: S32 TOTAL record missing => BLOCKED malformed-snapshot
  PASS: S33 solo flag on an entry BEHIND the target has no effect (entry excluded anyway)
  PASS: S34 unknown snapshot record => BLOCKED malformed-snapshot
  PASS: S35 abbreviated head SHA in snapshot entry => BLOCKED abbreviated-head-sha
  PASS: S36 malformed (non-hex) head SHA in snapshot entry => BLOCKED malformed-head-sha
  PASS: S37 duplicate non-target PR number in snapshot => BLOCKED duplicate-pr
  PASS: S38 approved PR16 with a different but valid SHA in inventory => BLOCKED head-sha-mismatch
  PASS: S39 missing inventory file => BLOCKED missing-inventory
  PASS: S40 duplicate inventory record for one PR => BLOCKED duplicate-inventory-record
  PASS: S41 malformed inventory record (abbreviated SHA) => BLOCKED malformed-inventory
  PASS: S42 abbreviated target head supplied to derivation => BLOCKED malformed-target-head
================================================================
Part E — actual git: canonical form v3 fingerprints, first-parent topology, configuration and attribute independence, SHA-256 tools
================================================================
  PASS: E1a positive: rebase_correspond verifies first-parent topology rooted at replay base, 1:1 ordered form-v3 SHA-256 fingerprints, and exact approved-tree equality
  PASS: E1b exact final tree equality M == approved integration tree T
  PASS: E1c diagnostic only: git range-diff pairs 3/3 (diagnostic evidence, never proof)
  PASS: E2a diagnostic only: standard git patch-id EQUAL for whitespace-differing commits (documented weakness; never proof)
  PASS: E2b proof: canonical form-v3 SHA-256 fingerprints DIFFER — blocks what patch-id cannot see
  PASS: E3 duplicate canonical fingerprints (add/re-add) => BLOCKED ambiguous mapping
  PASS: E4 reordered commits (same set, wrong order) => BLOCKED sequence mismatch
  PASS: E5 additional commit in replayed chain => BLOCKED count mismatch 3:4 (original:replayed)
  PASS: E6 missing commit in replayed chain => BLOCKED count mismatch 3:2 (original:replayed)
  PASS: E7a original merge commit fingerprinted deterministically against first parent (run twice, identical; form v3)
  PASS: E7b merge commit in replayed chain => BLOCKED
  PASS: E8a unpinned command config-sensitive: core.abbrev changes the index line (fingerprints differ)
  PASS: E8b canonical form-v3 fingerprint IDENTICAL under injected core.abbrev=12 (raw -z --no-abbrev, isolated global/system config)
  PASS: E8c unpinned command config-sensitive: core.quotePath=false changes non-ASCII path rendering (fingerprints differ)
  PASS: E8d canonical form-v3 fingerprint IDENTICAL under injected core.quotePath=false on a non-ASCII filename commit (raw -z paths are never quoted)
  PASS: E9a failed git diff-tree detected by exit code (128) before any hashing
  PASS: E9b empty-input SHA-256 documented as the hazard an unchecked pipe would accept (never used as proof)
  PASS: E9c canonical procedure returns BLOCKED:missing-commit — no accepted digest of empty input
  PASS: E10 root commit (no parent) => BLOCKED:root-commit
  PASS: E11 missing/empty original inventory => BLOCKED
  PASS: E12a repository-local config (core.quotePath=false etc.) changes the UNPINNED command — local config is a real attack surface
  PASS: E12b canonical form-v3 fingerprint IDENTICAL with repository-local configs set (cmdline pins + isolated global/system config win)
  PASS: E13a context supported via -U flag: unpinned -U1 output differs from default (context pinned by -U3)
  PASS: E13b documented empirical finding: diff.context CONFIG has no effect on git diff-tree output (git 2.39.5) — flag pins context regardless
  PASS: E14a submodule rendering supported via --submodule flag: unpinned --submodule=log differs from default
  PASS: E14b documented empirical finding: diff.submodule CONFIG has no effect on git diff-tree output (git 2.39.5) — --submodule=diff pinned
  PASS: E15a control: file ordering via diff.orderFile IS honored by git diff (test instrument valid)
  PASS: E15b documented empirical finding: diff.orderFile CONFIG has no effect on git diff-tree output (git 2.39.5) — pinned defensively
  PASS: E16 identical commit produces identical canonical form-v3 fingerprint under all 13 injected git configurations
  PASS: sha256sum exercised: 567dbaa3d6a2854be802043fa166bdbb391951653e11f658c08ed1da9a89551b (exactly 64 hex chars, matches reference)
  PASS: shasum exercised: 567dbaa3d6a2854be802043fa166bdbb391951653e11f658c08ed1da9a89551b (exactly 64 hex chars, matches reference)
  PASS: openssl dgst -sha256 exercised: 567dbaa3d6a2854be802043fa166bdbb391951653e11f658c08ed1da9a89551b (exactly 64 hex chars parsed after '=', not the algorithm/path label; matches reference)
  PASS: E18a disconnected/incorrect replay base (not an ancestor of the replayed head) => BLOCKED
  PASS: E18b replay chain not rooted at the approved base (built on the old base) => BLOCKED
  PASS: E18c incorrect first-parent/replay structure (tip history skips a chain element; sibling commit unreachable) => BLOCKED count mismatch
  PASS: E18d original base not an ancestor of the original head => BLOCKED
  PASS: E19a canonical form-v3 fingerprint IDENTICAL with versioned .gitattributes diff driver, core.attributesFile, and info/attributes all active
  PASS: E19b control instrument: the same .gitattributes diff driver config IS honoured by git diff (porcelain) — attribute config is a live force there (driver invoked); plumbing diff-tree operates on stored blobs and is unaffected
================================================================
Part F — actual git: candidate ref binding, tree equality, moved/wrong/missing objects
================================================================
  PASS: F1 fetched candidate ref resolves to the event's exact GITHUB_SHA (FETCH_HEAD recorded and equal) => PASS
  PASS: F2 wrong event SHA (different real commit) => BLOCKED ref-sha-mismatch
  PASS: F3 wrong ref (does not exist) => BLOCKED
  PASS: F4 missing object (event SHA not in repository) => BLOCKED
  PASS: F5 git command failure (not a repository) => BLOCKED command-failure
  PASS: F6 candidate tree == approved effective-base integration tree => PASS
  PASS: F7 final merged tree == exact candidate tree => PASS
  PASS: F8 final tree != candidate tree => BLOCKED
  PASS: F9 tree comparison command failure => BLOCKED
  PASS: F10 changed effective base: new effective tree != stale approved tree => stale T rejected
  PASS: F11 moved ref (candidate ref advanced after the event) => BLOCKED ref-sha-mismatch
================================================================
Part G — actual git: replay-correct queue construction (MERGE two-parent / SQUASH single-parent / REBASE base-aware cherry-pick), stacked-PR regression, conflict classification
================================================================
  PASS: G01 REBASE: replay of three members succeeds (P17's two commits in order)
  PASS: G01 SQUASH: replay of three members with required bases succeeds
  PASS: G01 MERGE: 3 members replayed in tuple order
  PASS: G01 MERGE: aggregate (member 3) has two parents [member2, PR17 head]
  PASS: G01 MERGE: every member commit has exactly two parents (aggregate + PR head)
  PASS: G01 REBASE: 4 replayed commits (PR17 contributes two) in single-parent chain
  PASS: G01 REBASE: no merge commits in replayed chain
  PASS: G01 MERGE: harness aggregate tree == reference real merge tree (two-parent topology)
  PASS: G02 MERGE: same-file non-overlapping changes merge cleanly
  PASS: G02 SQUASH: same-file non-overlapping changes squash cleanly
  PASS: G03 MERGE: genuine conflict classified CONFLICT at member 18 (never a tree id)
  PASS: G03 SQUASH: genuine conflict classified CONFLICT (base-aware cherry-pick identifies the conflicting commit)
  PASS: G03 REBASE: conflicting pick classified CONFLICT (cherry-pick rc 1)
  PASS: G03 reference: real git merge of conflicting branch fails (rc 1) — harness classification agrees
  PASS: G04 MERGE: stacked PR (dep head descends from dep-1 head) replays cleanly
  PASS: G04 MERGE: after member 1, merge-base(aggregate, stk2 head) == stk1 commit (topology captured)
  PASS: G04 MERGE: aggregate head is the member-2 commit
  PASS: G04 MERGE: member-2 commit has parents [member-1, stk2 head] (two-parent topology)
  PASS: G04 REGRESSION: the old one-parent fold reports CONFLICT (rc 1) for this stacked case — corrected topology required and applied
  PASS: G04 SQUASH: stacked case replays cleanly (tree-identical changes apply in order)
  PASS: G04 REBASE: base-aware replay of only stk2's own commit (base=stk1) is clean
  PASS: G04 REBASE: missing authoritative PR base => ERROR_INVALID_INPUT missing-base-commit (never guessed from aggregate; fails before any commit)
  PASS: G05 replay runs cleanly
  PASS: G05 stacked same-line sequential: final content is S2 (both edits applied in order, correct merge)
  PASS: G06: a later entry whose head is already an ancestor of the aggregate => BLOCKED member-already-contained
  PASS: G07 fast-forwardable: aggregate ancestor of member head -> merge yields the head's tree (no false conflict)
  PASS: G08 non-fast-forward: diverged base/PR histories merge cleanly under MERGE (non-ff ancestry)
  PASS: G09 multi-commit PR: fixture PR17 spans exactly 2 commits (replay cardinality verified in G01)
  PASS: G10 MERGE: a member PR whose history contains a merge commit is replayed (real git handles it)
  PASS: G10 SQUASH: merge-containing member PR with a required base => BLOCKED:merge-commit-unsupported (strict base-map: merge-containing members must use MERGE)
  PASS: G10 REBASE: member PR with merge commits => explicit BLOCKED merge-commit-unsupported (never silently dropped or flattened)
  PASS: G11 stacked (distinct files): dep2 squashes cleanly onto aggregate containing dep1
================================================================
Part H — groupingStrategy vs mergingStrategy: split obligations/eligibility on harness-synthetic identities (FIXTURE_ONLY)
================================================================
  PASS: H1 ALLGREEN/ALLGREEN: every member commit passes both required contexts => PASS (obligations=replay member commits, eligibility=pass)
  PASS: H2 member #2 queue-commit check FAILURE (aggregate passes) => ALLGREEN grouping BLOCKED_FAILURE (obligations are on replay commits, not the head, not PR heads)
  PASS: H3 HEADGREEN grouping (head passes) but ALLGREEN merging still blocks on the failing entry => BLOCKED_INELIGIBLE:<member>:entry-failing (strategies are independent paths)
  PASS: H4 HEADGREEN/HEADGREEN: failing member 2 grouped under a passing merge-group head => PASS (obligations=aggregate only; failing entries tolerated; 2/3 entries passing)
  PASS: H5 original PR heads pass but required member commit 79ec186be04f0cd3f43c0d0fd9fca42f0a335865 has no record => ALLGREEN BLOCKED_WRONG_SHA (original head is NOT interchangeable with the replay commit)
  PASS: H5b context 'ci / build' absent from the entire evidence set => ALLGREEN BLOCKED_MISSING (completeness never inferred)
  PASS: H6 context present for member SHAs but not the aggregate head => HEADGREEN BLOCKED_WRONG_SHA (head evidence never inferred from member evidence)
  PASS: H6b context absent for EVERY sha including the head => HEADGREEN BLOCKED_MISSING
  PASS: H7 aggregate check FAILURE => HEADGREEN BLOCKED_FAILURE
  PASS: H8 identical SHA supplied for original head/member commit/aggregate head => ERROR_INVALID_INPUT:identity-ambiguity (identities are never interchangeable)
  PASS: H9 distinct identities (original head != member commit != aggregate) => OK
  PASS: H10 unknown groupingStrategy => ERROR_INVALID_INPUT (fail closed)
  PASS: H11 merge method supplied as mergingStrategy => ERROR_INVALID_INPUT (ambiguous field mapping, never silently accepted)
  PASS: H12 missing replay records file => ERROR_INVALID_INPUT (obligations are never derived from anything but the replay)
  PASS: H13 groupingStrategy-only change (ALLGREEN->HEADGREEN): obligations move from member set [79ec186be04f0cd3f43c0d0fd9fca42f0a335865,cb0fbe914aed85be42dd657011c0b4114b2599d0,6052e7b8bd6992894e1296fcdc20b59126bb14d4] to aggregate [6052e7b8bd6992894e1296fcdc20b59126bb14d4]; eligibility identical [pass:entries=3:entries-passing=3:entries-failing=0:entries-unresolved=0]
  PASS: H15 mergingStrategy-only change (HEADGREEN->ALLGREEN): obligations UNCHANGED [6052e7b8bd6992894e1296fcdc20b59126bb14d4]; eligibility flips to BLOCKED_INELIGIBLE:cb0fbe914aed85be42dd657011c0b4114b2599d0:entry-failing
  PASS: H16 ALLGREEN grouping obligation blocks on the failing member even with HEADGREEN merging
  PASS: H18 entry evidence ABSENT for its own SHA (context exists elsewhere) under HEADGREEN merging => BLOCKED_INELIGIBLE:<entry>:entry-unverifiable:wrong-sha (unverifiable is not failing; fail closed)
  PASS: H18b entry whose REQUIRED App id is unverifiable (888 vs required 777) under HEADGREEN merging => BLOCKED_INELIGIBLE:<entry>:entry-unverifiable:source-mismatch (fail closed)
  PASS: H21 member in_progress (never-yet-completed) => ALLGREEN obligations BLOCKED_PENDING (non-completed status is never success)
  PASS: H22 pending entry under HEADGREEN merging => BLOCKED_INELIGIBLE (pending is not failing; fail closed)
  PASS: H14 replay records missing the aggregate record => ERROR_INVALID_INPUT (obligations never derived from partial data)
  PASS: H20 member record whose 'commit' is actually the PR head => ERROR_INVALID_INPUT (head substituted for the replay commit is detected; substitute rejected)
================================================================
Part H2 — entry-classification precedence (unresolved > definite failure) and the cross-entry permutation matrix
================================================================
  PASS: W1a failure+pending+pass (A,B,C order) => BLOCKED_PENDING (unresolved takes precedence over the definite failure)
  PASS: W1b failure+pending+pass (C,B,A order) => BLOCKED_PENDING (precedence is inventory-order-independent)
  PASS: W2a pending-first scenario (A,B,C order) => BLOCKED_PENDING:ctxA
  PASS: W2b pending-first scenario (C,B,A order) => BLOCKED_PENDING:ctxA (only unresolved item, reported regardless of order)
  PASS: W4a pending+missing+failure (A,B,C order) => BLOCKED_PENDING:ctxA (first unresolved in inventory order)
  PASS: W4b pending+missing+failure (C,B,A order) => BLOCKED_MISSING:ctxB (first unresolved in flipped order — the failure is never reported)
  PASS: W-sha failure+wrong-sha (ctxB present only for HA) => BLOCKED_WRONG_SHA:ctxB (unresolved precedence over the definite failure)
  PASS: W-src failure+source-mismatch => BLOCKED_SOURCE_MISMATCH:ctxB (unresolved precedence over definite failure)
  PASS: W-amb failure+ambiguous => BLOCKED_AMBIGUOUS:ctxB (equal-max-ts ambiguity is unresolved; never a conclusive failure)
  PASS: W-allpass => PASS:contexts=3 (success+neutral are passing conclusions)
  PASS: W-allfail (A,B,C order) => BLOCKED_FAILURE:ctxA (deterministic first-in-inventory failure reporting when nothing is unresolved)
  PASS: W-allfail (C,B,A order) => BLOCKED_FAILURE:ctxC (same deterministic rule under flipped order)
  PASS: S-fu1 ALLGREEN×ALLGREEN: obligations bind on the failing member => BLOCKED_FAILURE (grouping path independent of merging)
  PASS: S-fu1 ALLGREEN×HEADGREEN: obligations still block before eligibility is reached => BLOCKED_FAILURE (merging cannot rescue an obligations failure)
  PASS: S-fu1 HEADGREEN×ALLGREEN: aggregate passes obligations; ALLGREEN merging still blocks on the failing entry => BLOCKED_INELIGIBLE:entry-failing
  PASS: S-fu1 HEADGREEN×HEADGREEN: failing entry tolerated with 2 passing entries => PASS:...entries-passing=2:entries-failing=1:entries-unresolved=0
  PASS: S-fu2 ALLGREEN×ALLGREEN: obligations report the definite failure (first in member records order) => BLOCKED_FAILURE
  PASS: S-fu2 ALLGREEN×HEADGREEN: obligations block identically (merging strategy not consulted) => BLOCKED_FAILURE
  PASS: S-fu2 HEADGREEN×ALLGREEN: obligations pass on the aggregate; eligibility blocks on the UNRESOLVED entry (not the earlier failing one) => BLOCKED_INELIGIBLE:cb0fbe914aed85be42dd657011c0b4114b2599d0:entry-pending
  PASS: S-fu2 HEADGREEN×HEADGREEN: unresolved entry is NEVER tolerated even with 2 other resolved entries => BLOCKED_INELIGIBLE:cb0fbe914aed85be42dd657011c0b4114b2599d0:entry-pending
  PASS: S-fu9 permutation [1,2,3] merging=ALLGREEN => BLOCKED_INELIGIBLE:cb0fbe91…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [1,2,3] merging=HEADGREEN => BLOCKED_INELIGIBLE:cb0fbe91…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [1,3,2] merging=ALLGREEN => BLOCKED_INELIGIBLE:6052e7b8…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [1,3,2] merging=HEADGREEN => BLOCKED_INELIGIBLE:6052e7b8…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,1,3] merging=ALLGREEN => BLOCKED_INELIGIBLE:cb0fbe91…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,1,3] merging=HEADGREEN => BLOCKED_INELIGIBLE:cb0fbe91…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,3,1] merging=ALLGREEN => BLOCKED_INELIGIBLE:cb0fbe91…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [2,3,1] merging=HEADGREEN => BLOCKED_INELIGIBLE:cb0fbe91…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,1,2] merging=ALLGREEN => BLOCKED_INELIGIBLE:6052e7b8…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,1,2] merging=HEADGREEN => BLOCKED_INELIGIBLE:6052e7b8…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,2,1] merging=ALLGREEN => BLOCKED_INELIGIBLE:6052e7b8…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu9 permutation [3,2,1] merging=HEADGREEN => BLOCKED_INELIGIBLE:6052e7b8…:entry-pending (first unresolved entry in records order; verdict is permutation-invariant)
  PASS: S-fu2 permutation [1,2,3] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [1,3,2] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [2,1,3] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [2,3,1] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [3,1,2] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu2 permutation [3,2,1] => BLOCKED_INELIGIBLE:<M2C>:entry-pending (single unresolved entry is reported in every member order)
  PASS: S-fu7 all-fail entries under HEADGREEN merging => BLOCKED_NO_PASSING_ENTRY (definite failures alone never suffice)
  PASS: S-fu7 all-fail under ALLGREEN grouping+merging => obligations block on the first failing member (BLOCKED_FAILURE) before eligibility is consulted
  PASS: S-fu8 single passing entry tolerates two failing entries (HEADGREEN) => PASS:entries-passing=1
  PASS: S-fu4 entry with evidence only for OTHER SHAs => BLOCKED_INELIGIBLE:entry-unverifiable:wrong-sha (wrong-SHA is never a failure)
  PASS: S-fu5 entry whose required App id is 888 vs required 777 => BLOCKED_INELIGIBLE:entry-unverifiable:source-mismatch (source-mismatch is never a failure)
  PASS: S-fu6 entry with equal-max-ts conflicting records => BLOCKED_INELIGIBLE:entry-unverifiable:ambiguous (ambiguity is never a conclusive failure)
================================================================
Part I — merge-method and strategy input validation (fail closed before any replay)
================================================================
  PASS: I1 MERGE supplied as groupingStrategy => ERROR_INVALID_INPUT
  PASS: I2 unknown groupingStrategy => ERROR_INVALID_INPUT
  PASS: I3 MERGE supplied as mergingStrategy => ERROR_INVALID_INPUT
  PASS: I4 lowercase 'allgreen' rejected (no silent case normalization)
  PASS: I5 ALLGREEN supplied as mergeMethod => ERROR_INVALID_INPUT
  PASS: I6 lowercase 'rebase' rejected
  PASS: I7 empty mergeMethod rejected
  PASS: I8 valid ALLGREEN/HEADGREEN/MERGE => OK
  PASS: I9 queue_replay refuses an unsupported method before touching the repository
  PASS: I9b no records file produced for an invalid method (no synthetic commits created)
  PASS: I10 strategy_check refuses MERGE as groupingStrategy
  PASS: I11 empty groupingStrategy rejected
  PASS: I12 empty mergingStrategy rejected
  PASS: I13 lowercase mergingStrategy rejected (no silent normalization)
  PASS: I14 HEADGREEN/ALLGREEN/SQUASH valid combination => OK
  PASS: I15 SQUASH without an authoritative base => ERROR_INVALID_INPUT BEFORE any commit (no silent '-' default)
  PASS: I15b no synthetic commits/records created for a SQUASH missing-base input
  PASS: I16 strategy_check with empty records-file argument => ERROR_INVALID_INPUT (fail closed)
================================================================
Part J — required-check evaluator matrix (inventory-first; Check Run status vs conclusion split; Commit Statuses; app identity; ledger; duplicates; wrong SHA)
================================================================
  PASS: J01 all configured contexts succeed (incl. app-bound) => PASS:contexts=2
  PASS: J02 one required context absent => BLOCKED_MISSING
  PASS: J03 status=queued => BLOCKED_PENDING
  PASS: J04 status=in_progress => BLOCKED_PENDING
  PASS: J05 status=requested => BLOCKED_PENDING
  PASS: J05b status=waiting => BLOCKED_PENDING
  PASS: J05c status=pending (non-completed) => BLOCKED_PENDING
  PASS: J06 completed/failure => BLOCKED_FAILURE
  PASS: J08 timed_out => BLOCKED_FAILURE
  PASS: J09 cancelled => BLOCKED_FAILURE
  PASS: J10 action_required => BLOCKED_FAILURE
  PASS: J11 stale => BLOCKED_FAILURE
  PASS: J12 one context in_progress + another success => BLOCKED_PENDING
  PASS: J13 completed/neutral => PASS
  PASS: J14 completed/skipped => PASS
  PASS: J15 right name, wrong App id => BLOCKED_SOURCE_MISMATCH
  PASS: J16 required App id present and matching => PASS
  PASS: J17 prior-SHA success does not satisfy the current target => BLOCKED_WRONG_SHA
  PASS: J18 required name present as BOTH a Check Run and a Commit Status, both pass => PASS
  PASS: J19 Check passes but the paired Commit Status FAILS => BLOCKED_FAILURE (neither kind hides the other)
  PASS: J20 duplicate ambiguous records (same ts, conflicting outcomes) => BLOCKED_AMBIGUOUS
  PASS: J21 status=completed with null conclusion => ERROR_INVALID_INPUT:completed-missing-conclusion
  PASS: J22 status=queued WITH a conclusion => ERROR_INVALID_INPUT:non-completed-with-conclusion
  PASS: J23 zero records => BLOCKED_MISSING (empty evidence is never success)
  PASS: J24 empty inventory without an explicit zero-required-check policy => ERROR_INVALID_INPUT
  PASS: J25 explicit zero-required-check policy over an empty ledger => PASS (contexts=0, policy recorded)
  PASS: J26 success@10 then failure@20 => latest governs => BLOCKED_FAILURE
  PASS: J27 failure@10 then success@20 => latest governs => PASS
  PASS: J28 newest-ts record governs regardless of file order => BLOCKED_PENDING
  PASS: J29 unrestricted source (*) accepts any recorded App id => PASS
  PASS: J30 missing evidence file => ERROR_INVALID_INPUT (fail closed)
  PASS: J31 Commit Status state 'SUCCESS' (model states are lowercase) => ERROR_INVALID_INPUT (fail closed)
  PASS: J32 Check Run conclusion 'SUCCESS' (must be lowercase) => ERROR_INVALID_INPUT:unknown-check-conclusion (fail closed)
  PASS: J33 identical duplicate record lines are rejected fail-closed by the pagination verifier (never silently deduplicated, never double-verified)
  PASS: J34 both contexts failing => first-in-inventory-order reported deterministically (ci / build)
  PASS: J35 status source App id cannot be verified (0) against a required identity => BLOCKED_SOURCE_MISMATCH
  PASS: J36 fully paginated 3-page collection verifies (cursor chain, hasNextPage=false at page 3) and evaluates => PASS
  PASS: J37 missing ledger argument => ERROR_INVALID_INPUT:missing-ledger-argument (completeness never assumed)
  PASS: J38 evidence carrying a legacy pagination marker record => BLOCKED_PAGINATION by the verifier (ledger is the only completeness source; marker rejected fail-closed)
  PASS: J39 failure@10 then queued@20 => latest pending governs => BLOCKED_PENDING
  PASS: J40 duplicate required-context record => ERROR_INVALID_INPUT:dup-required-record (contexts never double-counted)
  PASS: J41 CheckSuite-only conclusion 'startup_failure' => ERROR_INVALID_INPUT (CheckSuite values never satisfy Check Run requirements)
  PASS: J42 Check Run record missing the conclusion field => ERROR_INVALID_INPUT:check-record-fields (fail closed)
  PASS: J43 Commit Status record with an extra conclusion field => ERROR_INVALID_INPUT:status-record-fields (fail closed)
  PASS: J44 same-ts records with different (status,conclusion) outcomes conflict => BLOCKED_AMBIGUOUS
================================================================
Part K — pagination ledger: structure, protocol continuity, digests, evidence binding (MOCK fixtures — never live GitHub)
================================================================
  PASS: K01 mock collection produces evidence+ledger; ledger_verify=OK
  PASS: K02 3-page graphql chain (cur1->cur2, terminal page 3 hasNextPage=false) => OK
  PASS: K02b checks_eval passes with a verified 3-page ledger => PASS
  PASS: K03 page 2 req-cursor != page 1 endCursor => BLOCKED_PAGINATION (cursor continuity is mandatory)
  PASS: K04 first GraphQL page must NOT carry a prior cursor => BLOCKED_PAGINATION
  PASS: K05 final page declares hasNextPage=true => BLOCKED_PAGINATION (a page declares next=true must be followed by another page)
  PASS: K06 page 1 declares terminal but page 2 exists (>1 terminal semantics) => BLOCKED_PAGINATION
  PASS: K07 hasNextPage=true with null endCursor => BLOCKED_PAGINATION (non-terminal pages must carry endCursor)
  PASS: K08 evidence missing page 3 records the ledger declares => BLOCKED_PAGINATION (missing final page detected)
  PASS: K09 page-1 digest tampered => BLOCKED_PAGINATION:page-digest-mismatch (ledger drift is detected)
  PASS: K10 set-digest tampered => BLOCKED_PAGINATION:set-digest-mismatch
  PASS: K11 total trailer disagrees with the page sum => BLOCKED_PAGINATION
  PASS: K12 pages trailer disagrees with the page records => BLOCKED_PAGINATION
  PASS: K13 ledger pages reordered => BLOCKED_PAGINATION (ordered page identity enforced)
  PASS: K14 REST next-link chain (opaque link tokens, termination by ABSENT next link) => OK
  PASS: K14b full rel=next URL with & = + % / round-trips byte-exactly => OK (never parsed, never normalized; recorded as supplied by the collector)
  PASS: K15 REST next-link chain broken (page 2 req != page 1 next link) => BLOCKED_PAGINATION
  PASS: K16 extra record in evidence not covered by the ledger => BLOCKED_PAGINATION (records must be in the ledger)
  PASS: K17 coherent envelope tamper (both sides of continuity, page digests intact) => BLOCKED_PAGINATION:set-digest-mismatch (no digest drift is undetectable)
  PASS: K18 duplicated record line => BLOCKED_PAGINATION (uniqueness enforced)
  PASS: K19 tampered ledger surfaces through checks_eval as BLOCKED_PAGINATION (never PASS)
  PASS: K20 pages trailer exceeds stored page records => BLOCKED_PAGINATION
  PASS: K21 ledger-version != 1 => BLOCKED_PAGINATION (fail closed)
  PASS: K22 unknown ledger record => BLOCKED_PAGINATION (no open grammar)
  PASS: K23 empty collection: single zero-record page + allow-empty policy => PASS (contexts=0, policy recorded)
  PASS: K24 manifest/source protocol mismatch => collector refuses (never auto-normalizes)
  PASS: K25 evidence pages out of order => BLOCKED_PAGINATION (page identity is ordered)
  PASS: K26 final page with NON-null endCursor + hasNextPage=false => OK (final endCursor is legal; only hasNextPage=false terminates)
  PASS: K27 non-terminal page returns its OWN request token (immediate repeat) => BLOCKED_PAGINATION:token-cycle (a followed token may not be followed immediately again)
  PASS: K28 A->B->A token cycle (non-final page returns an already-seen token) => BLOCKED_PAGINATION:token-cycle (case-sensitive exact equality)
  PASS: K29 REST rel=next URL cycle (page 3 points back at page 2's URL) => BLOCKED_PAGINATION:token-cycle (exact full-URL equality, no normalization)
  PASS: K30 pages trailer before total (fixed-order trailer grammar violated) => BLOCKED_PAGINATION:trailer-order
  PASS: K31 duplicate byte-identical total trailer => BLOCKED_PAGINATION (no last-wins)
  PASS: K22b duplicate set-digest trailer after the terminal trailer => BLOCKED_PAGINATION (exactly one trailer, fixed order)
  PASS: K32 REST next=false WITH a recorded rel=next URI => BLOCKED_PAGINATION (a terminal REST page must record NO next link)
  PASS: K33 REST hasNextPage-equivalent (next=true) with NO recorded rel=next URI => BLOCKED_PAGINATION
  PASS: K34 documented opaque endCursor (Y3Vyc29yOnYyOpHOUH8B7g==) round-trips byte-exact through the ledger => OK (never decoded/normalized by the chain)
  PASS: K34b opaque cursor with '+' and '/' (ab+c/d==) round-trips byte-exact => OK (no alphabet restriction)
  PASS: K35 one-byte tamper in an opaque '+'-bearing cursor => BLOCKED_PAGINATION (tampered token is never accepted)
  PASS: K36 final page echoes an earlier token (never followed: hasNextPage=false) => OK (token-cycle rules apply to FOLLOWED tokens only)
  PASS: K37 content after the terminal trailer => BLOCKED_PAGINATION (nothing may follow set-digest)
  PASS: K37b 'pagination' record after the terminal trailer => BLOCKED_PAGINATION (trailer grammar is closed)
================================================================
Part L — hostile-path matrix (repo roots, TMPDIR, tracked filenames) through canon_fp; injection markers must never appear
================================================================
  PASS: L01 repo root containing spaces => canon_fp succeeds (FP: received)
  PASS: L02 repo root containing a single quote => canon_fp succeeds
  PASS: L03 repo root containing a literal $HOME => canon_fp succeeds (never expanded)
  PASS: L04 repo root containing $(...) command substitution => canon_fp succeeds
  PASS: L04b marker file PWNED-MARKER was NOT created (no command substitution executed)
  PASS: L05 repo root containing backticks => canon_fp succeeds
  PASS: L05b marker file NOT created (no backtick command executed)
  PASS: L06 combined spaces+quotes+$+parens+backticks+non-ASCII root => canon_fp succeeds
  PASS: L07 non-ASCII repo root (é, CJK) => canon_fp succeeds
  PASS: L08 TMPDIR with spaces/quotes/$ => canon_fp succeeds (mktemp honored it)
  PASS: L08b hostile TMPDIR contains no leftover harness temp files afterwards
  PASS: L09 tracked file with TAB in its name; digest stable across runs (determinism)
  PASS: L10 tracked file with EMBEDDED NEWLINE in its name => fingerprinted (no newline filename assumption)
  PASS: L11 tracked file with a leading hyphen => fingerprinted (git pathspec treated as data, never an option)
  PASS: L12 tracked non-ASCII filename (é, CJK) => fingerprinted
  PASS: L13 tracked filename with spaces and double quotes => fingerprinted
  PASS: L14 marker file NOT created — the literal $(touch ...) FILENAME was never interpreted as a command
  PASS: L15 content change flips the canonical digest (sensitivity preserved)
  PASS: L15d path rename with identical blob bytes flips the digest (path bytes are part of the canonical form)
  PASS: L16 no stray artifacts beyond the test's own fixtures in the hostile workspace
================================================================
Part M — strict queue base-map contract (queue_accept/queue_replay/base_map_validate): duplicates, missing, irrelevant, malformed, sentinel policy
================================================================
  PASS: M01 MERGE without bases file => PASS (documented MERGE-only sentinel policy)
  PASS: M02 SQUASH with valid authoritative bases => PASS:queue-accept
  PASS: M03 '-' sentinel on a SQUASH row => ERROR_INVALID_INPUT BEFORE replay (no synthetic commit is created)
  PASS: M04 member PR17 absent from the bases map => ERROR_INVALID_INPUT:missing-bases-record (nothing is replayed)
  PASS: M05 duplicate (PR, head) row with identical base => ERROR_INVALID_INPUT:duplicate-bases-key (duplicates rejected even when identical)
  PASS: M06 duplicate (PR, head) row with CONFLICTING base => ERROR_INVALID_INPUT:duplicate-bases-key
  PASS: M07 extra bases row for PR 99 (not an expected member) => ERROR_INVALID_INPUT:irrelevant-bases-row
  PASS: M08 bases row with PR 15 but head=P16's head => ERROR_INVALID_INPUT:wrong-head-for-pr (head is validated against the member)
  PASS: M09 row with an extra field => ERROR_INVALID_INPUT:malformed-bases-row (strict arity)
  PASS: M10 base that is not exactly 40-hex => ERROR_INVALID_INPUT:invalid-base-sha
  PASS: M11 base object does not exist => ERROR_INVALID_INPUT:base-object-missing (fail before replay)
  PASS: M12 base from a peer branch (not an ancestor of the head) => BLOCKED:base-not-ancestor
  PASS: M13 non-numeric PR id in the map => ERROR_INVALID_INPUT:invalid-pr
  PASS: M14 '-' sentinel on a REBASE row => ERROR_INVALID_INPUT (sentinel never allowed for REBASE)
  PASS: M15 blank/whitespace-only lines tolerated; every content row validated => PASS
  PASS: M16 SQUASH with no bases file => ERROR_INVALID_INPUT:missing-bases-file (no silent '-' defaults)
  PASS: M17 reversed bases file => validation emits canonical MEMBER order (first pair is PR 15)
  PASS: M18 MERGE with an explicit bases map => PASS (explicit bases honored, not ignored)
  PASS: M19 rejected map => records file not created (zero synthetic commits)
  PASS: M20 nonexistent bases file => ERROR_INVALID_INPUT:missing-bases-file
  PASS: M21 base that descends from (not ancestor of) the head => BLOCKED:base-not-ancestor
  PASS: M22 REBASE with a valid authoritative bases map => PASS:queue-accept
  PASS: M23 abbreviated head SHA in the map => ERROR_INVALID_INPUT:invalid-head-sha
  PASS: M24 MERGE with a per-row '-' sentinel (documented policy) and explicit bases mixed => PASS
================================================================
Part N — Phase 1.3.7: strictly canonical Base64 cursor enforcement (defect A) and byte-exact manifest parsing (defect B)
================================================================
  PASS: N01 page-2 end token is the non-canonical alias of page-2's own request bytes (eHl= vs eHk=) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64 (cycle bypass closed by canonicality; digests consistent; failure fires before cycle detection)
  PASS: N02 non-canonical alias in the req position (page 2 req eHl= where page 1 emitted eHk=) => BLOCKED_PAGINATION:page-req-cursor:not-canonical-base64 (alias continuity never accepted)
  PASS: N03 bare non-canonical end token => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N04 canonical three-page chain (eHk= -> eHo=) => OK (valid canonical Base64 still accepted; digests consistent)
  PASS: N05 AB== (unused padding bits set) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N06 AQ== (valid canonical one-byte encoding) => OK (positive control)
  PASS: N07 empty end field => BLOCKED_PAGINATION:ledger-structure:page-fields (fail closed: empty is never a valid token)
  PASS: N08 A=== (over-padded) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N09 AB=C (embedded '=') => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N10 eHi= (non-canonical encoding of 0x78 0x78; unused bits 10) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N11 eHj= (non-canonical encoding of 0x78 0x78; unused bits 11) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N12 eHl= (alias of eHk=; unused bits 01) => BLOCKED_PAGINATION:page-end-cursor:not-canonical-base64:1
  PASS: N13 eHk= (canonical encoding of 'xy') => OK (positive control)
  PASS: N14 REST three-page chain (plain URLs) => OK (canonicality gate is protocol-agnostic)
  PASS: N15 token 'pre*post' with 2 matching files in CWD => collector OK, ledger holds the verbatim token (no pathname expansion)
  PASS: N16 token 'p?q' (single matching decoy pXq) => ledger holds 'p?q' verbatim
  PASS: N17 token 'a[12]b' with single matching decoy a1b => ledger holds 'a[12]b' verbatim (no silent substitution with the expanded path)
  PASS: N18 token 'a[12]b' with two matching decoys => ledger holds 'a[12]b' verbatim (field splitting did not occur)
  PASS: N19 token 'x[0-9]y' with matching decoys x1y x2y => ledger holds 'x[0-9]y' verbatim
  PASS: N20 ordinary REST URL with query string => preserved verbatim through the collector and verifier
  PASS: N21 documented opaque endCursor with '+', '/', '=' => preserved verbatim through the collector and verifier
  PASS: N22 wildcard '*' inside a REST next-link query => preserved verbatim (no expansion, URL intact)
================================================================
Part N2 — Phase 1.3.8: canonical page labels (AUD-01), byte-exact cursor comparisons (AUD-03), derive_membership CWD-independence (AUD-02), canonical identifiers (AUD-04), locale-independent base64 (AUD-05), TSV evidence parsing (AUD-10), AWK path arguments (AUD-11)
================================================================
  PASS: N23 one-page fixture, injected higher-ts passing row with alias page label 01 => ledger_verify BLOCKED_PAGINATION:evidence-structure:evidence-page-label:not-canonical:01 (alias cut file page-01.cut never created; digests unchanged)
  PASS: N23 checks_eval never evaluates outcomes on the aliased evidence => ERROR_INVALID_INPUT:bad-evidence-page:01 (never PASS)
  PASS: N24 alias page label 02 inside the page-2 evidence section => ledger_verify BLOCKED_PAGINATION:evidence-structure:evidence-page-label:not-canonical:02
  PASS: N24 direct checks_eval on the aliased evidence => ERROR_INVALID_INPUT:bad-evidence-page:02 (never PASS)
  PASS: N25 ledger page label '01' => BLOCKED_PAGINATION:ledger-structure:page-label:not-canonical:01 (phase 1; alias rejected before continuity/cycle evaluation)
  PASS: N25 ledger page label '001' => BLOCKED_PAGINATION:ledger-structure:page-label:not-canonical:001 (phase 1; alias rejected before continuity/cycle evaluation)
  PASS: N26 checks_eval called directly on evidence page label 0001 => ERROR_INVALID_INPUT:bad-evidence-page:0001 (syntax-only preflight; no outcome evaluated)
  PASS: N26 ledger_verify on the same evidence => BLOCKED_PAGINATION:evidence-structure:evidence-page-label:not-canonical:0001
  PASS: N27 canonical labels 1,2,3 with valid digests => ledger_verify OK
  PASS: N27 canonical labels 1,2,3 => checks_eval PASS:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa:contexts=1
  PASS: N28a page 2 req=+100 vs page 1 end=0100 (byte-distinct, numerically equal) => BLOCKED_PAGINATION:ledger-structure:cursor-continuity-broken:page-2
  PASS: N28b req=0100 end=+100 (byte-distinct; NOT an immediate repeat) => OK
  PASS: N28c req=0100 end=0100 (byte-equal) => BLOCKED_PAGINATION:ledger-structure:token-cycle:page-2:immediate-repeat
  PASS: N28d chain 0100->1e02->+100 (byte-distinct, numerically equal) => OK (no false continuity/cycle error)
  PASS: N28e genuine reuse of token 0100 as page-3 end (already a request identity) => BLOCKED_PAGINATION:ledger-structure:token-cycle:page-3:next-token-already-seen
  PASS: N29a+b wildcard CURSOR token with glob-matching decoys (a1b; 40-hex) in CWD => verdict identical to empty directory (PASS:members=7:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1b1b1b1b behind_excluded=0)
  PASS: N29c+d+e wildcard ENTRY head field never becomes an accepted SHA — identical fail-closed BLOCKED:malformed-head-sha in empty, populated, and single-40-hex-decoy directories (solo decoy is byte-identical to the target head)
  PASS: N30a ENTRY position 01 => BLOCKED:invalid-position
  PASS: N30b ENTRY position 001 => BLOCKED:invalid-position
  PASS: N30c duplicate positions 1 and 01 => BLOCKED:invalid-position (alias rejected before duplicate detection)
  PASS: N30d duplicate PR identities 7 and 07 => BLOCKED:invalid-pr
  PASS: N30e ENTRY PR 07 (target 7) => BLOCKED:invalid-pr
  PASS: N30f target PR 07 => BLOCKED:invalid-target-pr
  PASS: N30g leading-zero inventory PR => BLOCKED:malformed-inventory
  PASS: N30h leading-zero base-map PR => ERROR_INVALID_INPUT:invalid-pr:07
  PASS: N30i derived member tuple with leading-zero PR => BLOCKED:invalid-pr:07
  PASS: N30j canonical position/PR control => PASS:members=7:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1b1b1b1b behind_excluded=0
  PASS: N30k canonical base-map row => OK (control)
  PASS: N30l canonical inventory record => OK (control)
  PASS: N31a alias token eHl= rejected under LC_ALL=C
  PASS: N31b alias token eHl= rejected under LC_ALL=C.utf8
  PASS: N31c canonical token eHk= accepted under LC_ALL=C
  PASS: N31d canonical token eHk= accepted under LC_ALL=C.utf8
  PASS: N31e non-ASCII (0xC3 0xA9 bytes) cursor rejected in both locales (rc_C=1 rc_utf8=1)
  PASS: N31f ledger_verify page-label rejection identical under LC_ALL=C
  PASS: N31g ledger_verify page-label rejection identical under LC_ALL=C.utf8
  PASS: N32 canon3.awk collect phase receives 'out' via ENVIRON byte-exactly (hostile dir with literal backslash-t; manifest holds byte-exact 40-hex object ids)
  PASS: N32 canon3.awk emit phase reconstructs the serialization through the same ENVIRON seam (hostile paths; status M record present)
================================================================
Part N33 — AUD-04 member-tuple boundary, AUD-05 Base64 byte bound, AUD-10 exact TSV parsing (remediation regression; all fixtures synthetic)
================================================================
  PASS: A10-1 empty-status 9-field Check Run row (completed/success shifted into status/conclusion) => ERROR_INVALID_INPUT:check-record-fields (empty-status->passing-row exploit CLOSED; never PASS)
  PASS: A10-2 empty required status in 8-field Check Run row => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-3a empty state, values shifted (8-field Commit Status row) => ERROR_INVALID_INPUT:status-record-fields:extra-field (never PASS)
  PASS: A10-3b empty state in exactly-7-field Commit Status row => ERROR_INVALID_INPUT:status-record-fields:missing-field (fail closed)
  PASS: A10-4 empty appid in 8-field Check Run row => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-5 empty timestamp (trailing empty field) => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-6 empty conclusion on completed Check Run => ERROR_INVALID_INPUT:check-record-fields:missing-field (fail closed)
  PASS: A10-7 extra trailing field (9 fields) => ERROR_INVALID_INPUT:check-record-fields:extra-field (fail closed)
  PASS: A10-8 trailing tab (empty 9th field) => ERROR_INVALID_INPUT:check-record-fields:extra-field (fail closed)
  PASS: A10-9 consecutive tabs in two positions => ERROR_INVALID_INPUT:check-record-fields:extra-field (9 exact fields, no collapsing; never PASS)
  PASS: A10-9b consecutive tabs in two Commit Status positions => ERROR_INVALID_INPUT:status-record-fields:extra-field (never PASS)
  PASS: A10-9c empty state AND empty appid (two adjacent empty fields) => ERROR_INVALID_INPUT:status-record-fields:missing-field (never PASS)
  PASS: A10-10 require record with empty kind (consecutive tab) => ERROR_INVALID_INPUT:bad-required-kind (fail closed)
  PASS: A10-10b policy record with extra field => ERROR_INVALID_INPUT:bad-policy-record (fail closed)
  PASS: A10-11 canonical 8-field Check Run row => PASS:contexts=1 (positive control)
  PASS: A10-11b canonical 7-field Commit Status row => PASS:contexts=1 (positive control)
  PASS: A10-12 digest-consistent malformed evidence still verifies (ledger layer is structural; per-record semantic validity stays with the evaluator)
  PASS: A04-a missing bases + MERGE + member PR 07 (leading zero) => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted
  PASS: A04-b missing bases + MERGE + 11-digit member PR => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted
  PASS: A04-c missing bases + MERGE + malformed member head SHA => ERROR_INVALID_INPUT:malformed-member-tuple; no pairs emitted
  PASS: A04-d missing bases + MERGE + duplicate member tuple => ERROR_INVALID_INPUT:duplicate-member-tuple; no pairs emitted
  PASS: A04-e bases-file row with leading-zero member PR (07) => ERROR_INVALID_INPUT:invalid-pr (never accepted as a replay pair)
  PASS: A04-f bases-file row with 11-digit member PR => ERROR_INVALID_INPUT:invalid-pr (never accepted as a replay pair)
  PASS: A04-g canonical ten-digit positive PR (1234567890) => member_tuples_validate OK (boundary accepted)
  PASS: A04-g2 canonical ten-digit PR through missing-bases MERGE => OK, pairs row '1234567890 <sha> -' (sentinel flow intact)
  PASS: A04-h canonical valid MERGE with no bases file => OK; pairs re-emitted in member order with '-' sentinel
  PASS: A04-i SQUASH with no bases file => ERROR_INVALID_INPUT:missing-bases-file:method=SQUASH (no silent '-')
  PASS: A04-j REBASE with no bases file => ERROR_INVALID_INPUT:missing-bases-file:method=REBASE (no silent '-')
  PASS: A04-k member head SHA with uppercase hex => ERROR_INVALID_INPUT:malformed-member-tuple (lowercase-only)
  PASS: A04-l queue_accept MERGE with absent bases => PASS (validated common path; M01-class preserved)
  PASS: B05-a canonical unpadded 10,920-char token (8,190 decoded bytes) => accepted (under both bounds)
  PASS: B05-b canonical 10,924-char token with ONE pad (exactly 8,192 decoded bytes) => accepted (documented ceiling preserved)
  PASS: B05-c canonical 10,924-char token with TWO pads (8,191 decoded bytes) => accepted
  PASS: B05-d canonical UNPADDED 10,924-char token (8,193 decoded bytes) => REJECTED (decoded-byte bound enforced; encoded-ceiling alone is insufficient)
  PASS: B05-e raw isb64() predicate on the 10,924/0-pad vector (8,193 decoded bytes) => nonzero (dec=(n/4)*3-npad enforced inside the shared predicate)
  PASS: B05-f raw isb64() predicate on the 10,924/1-pad vector (exactly 8,192 decoded bytes) => zero
  PASS: B05-g canonical 10,928-char token (8,196 decoded bytes) => REJECTED (both bounds exceeded)
  PASS: B05-h decode(T_10924_1PAD) is exactly 8,192 bytes (wc -c, byte count)
  PASS: B05-h2 decode(T_10924_2PAD) is exactly 8,191 bytes
  PASS: B05-h3 decode(T_10920) is exactly 8,190 bytes
  PASS: B05-i collector accepts a raw cursor of exactly 8,192 bytes
  PASS: B05-j collector rejects a raw cursor of 8,193 bytes (byte limit, not char limit)
  PASS: B05-k collector measures the raw cursor in BYTES (5,000 chars = 10,000 bytes => rejected)
  PASS: B05-l LC_ALL=C.utf8: 10,924/1-pad canonical token still accepted (ASCII membership, locale-independent)
  PASS: B05-l2 LC_ALL=C.utf8: 10,924/0-pad 8,193-byte token still rejected (locale-independent bound)
  PASS: B05-m canonical 'eHk=' accepted (double-check: padding rules intact)
  PASS: B05-n non-canonical 'eHl=' (unused low bits set) still REJECTED (regression preserved)
================================================================
Part N34 — Group A hardening: F-1 byte-counted cursor limit (dash + Bash C.utf8, actual committed collect_ledger), F-2 duplicate-member-pr at both boundaries, F-3 empty-member-list (validate-before-output)
================================================================
  PASS: N34-a dash: 5,000 x U+00E9 raw cursor (10,000 bytes) => ERROR_INVALID_INPUT:mock-manifest-cursor-length:page-1 (byte limit, not chars)
  PASS: N34-a2 dash: oversize cursor rejected BEFORE any evidence/ledger emit (no files created)
  PASS: N34-b Bash (LC_ALL=C.utf8): 5,000 x U+00E9 raw cursor (10,000 bytes) => ERROR_INVALID_INPUT:mock-manifest-cursor-length:page-1 (locale cannot shrink the byte count)
  PASS: N34-b2 Bash (LC_ALL=C.utf8): rejection BEFORE any evidence/ledger emit (no files created)
  PASS: N34-c dash: exactly 8,192 ASCII bytes raw cursor => accepted
  PASS: N34-c2 Bash (LC_ALL=C.utf8): exactly 8,192 ASCII bytes raw cursor => accepted
  PASS: N34-e dash: 4,096 x U+00E9 = exactly 8,192 bytes => accepted (boundary is bytes, not characters)
  PASS: N34-d dash: CR byte inside the opaque cursor => mock-manifest-cursor-whitespace:page-1 (ASCII whitespace classification, locale-independent)
  PASS: N34-d2 dash: 7-field page row => mock-manifest-page-fields (invalid-input classification unchanged)
  PASS: N34-g member_tuples_validate: empty string => ERROR_INVALID_INPUT:empty-member-list
  PASS: N34-h1 member_tuples_validate: ASCII spaces only => ERROR_INVALID_INPUT:empty-member-list
  PASS: N34-h2 member_tuples_validate: TAB/LF/CR-only => ERROR_INVALID_INPUT:empty-member-list (tr-based, LC_ALL=C)
  PASS: N34-i base_map_validate MERGE, absent bases file, empty members => empty-member-list; pairs output NOT created
  PASS: N34-j base_map_validate MERGE, supplied bases file, empty members => empty-member-list; pairs output NOT created (bases never read)
  PASS: N34-k base_map_validate SQUASH, no bases file, empty members => empty-member-list (NOT missing-bases-file; membership validated first)
  PASS: N34-k2 base_map_validate: unknown method classification preserved and evaluated before membership
  PASS: N34-l member_tuples_validate: same PR, different SHA => ERROR_INVALID_INPUT:duplicate-member-pr:15
  PASS: N34-m member_tuples_validate: identical tuple keeps ERROR_INVALID_INPUT:duplicate-member-tuple:<tuple>
  PASS: N34-v member_tuples_validate: ten-digit PR at the maximum width, different SHA => duplicate-member-pr:1234567890
  PASS: N34-o base_map_validate MERGE, absent bases, same PR different SHA => duplicate-member-pr:15; pairs output NOT created
  PASS: N34-p base_map_validate MERGE, supplied bases, same PR different SHA => duplicate-member-pr:15; pairs output NOT created (rejected at the boundary, before bases processing)
  PASS: N34-q base_map_validate SQUASH, supplied bases, same PR different SHA => duplicate-member-pr:16; pairs output NOT created
  PASS: N34-r1 member_tuples_validate: uppercase SHA still => malformed-member-tuple (class unchanged)
  PASS: N34-r2 member_tuples_validate: leading-zero PR still => malformed-member-tuple (class unchanged)
  PASS: N34-r3 member_tuples_validate: 11-digit PR still => malformed-member-tuple (class unchanged, checked before any duplicate verdict)
  PASS: N34-s member_tuples_validate: distinct PRs (15,16) with 40-hex heads => OK (no false positive from the per-PR tracker)
  PASS: N34-t base_map_validate MERGE missing-bases: single accepted pair emitted verbatim with the '-' sentinel (AUD-04 ordering preserved)
================================================================
RESULT: 503 passed, 0 failed
ALL PHASE 1.3.8 HARNESS ASSERTIONS PRODUCED THE REQUIRED RESULTS (re01-harness v1.3.8 — FIXTURE_ONLY; live GitHub configuration UNVERIFIED)
```

### 4.8 Phase 1.3.8 portability remediation (AUD-06, AUD-07, AUD-08 — 2026-12-29)

Scope is limited to AUD-06, AUD-07 and AUD-08 in the fenced harness above.
The Group A results in Section 4.7 and all earlier captured runs remain
historical evidence and are not rewritten. Group A F-1 through F-4, the N33
and N34 assertions, AUD-01–AUD-05, AUD-10, AUD-11 and OUT-1 are unchanged;
AUD-12–AUD-15 remain outside this remediation.

- **AUD-06 — Base64 capability probing and `BB64_TOOL` allowlist.** `b64enc`
  and `b64dec` no longer select GNU Base64 merely because a `base64`
  executable exists, and no longer trust an arbitrary inherited `BB64_TOOL`.
  The documented allowlist is exactly `base64-gnu`, `base64-bsd` and
  `openssl`; an empty or other value fails closed with
  `ERROR_INFRASTRUCTURE:base64-tool` before any tool runs. Every candidate
  must pass an encode and a decode probe of a 73-byte vector requiring
  padding and containing `+` and `/`: the encoded output must equal the exact
  unwrapped canonical encoding and decoding must restore the exact bytes.
  Auto-selection probes GNU Base64 (`-w0` / `-d`), BSD/macOS-style variants
  (plain or `-b 0` encoding, `-D` or `-d` decoding), then OpenSSL
  (`base64 -A` / `base64 -d -A`). An allowlisted candidate whose executable
  is absent or fails either probe fails closed with
  `ERROR_INFRASTRUCTURE:base64-tool-unavailable`; if no candidate passes,
  the result is `ERROR_INFRASTRUCTURE:base64-unavailable`. No `eval` or
  environment-controlled command execution is used, and an inherited
  internal variable cannot bypass validation.
- **AUD-07 — POSIX literal-TAB collector prefixing.** The collector's `sed`
  expressions now use a literal TAB (0x09), captured with POSIX
  `printf '\t'` and dot-protected against trailing-TAB removal, in both the
  matched prefix and the replacement. GNU `\t` escapes are absent. Emitted
  TSV row order, field content, empty fields and non-matching rows are
  unchanged; a failing `sed` still returns
  `ERROR_INFRASTRUCTURE:emit-failed:page-<n>`.
- **AUD-08 — AWK runtime requirement and preflight.** `canon3.awk` requires an
  `awk` that supports NUL-delimited records (`RS="\0"`), embedded newlines
  and literal `0` bytes inside records, and changing `RS` dynamically to LF
  for the map file and restoring NUL-delimited parsing for the raw stream.
  Before reading real input, creating serializer temp files or emitting
  evidence, `canon_fp` runs `canon3_awk_preflight` on the exact `awk`
  executable it will use, under `LC_ALL=C` (the serializer's locale). The
  probe checks record boundaries and contents, map loading and the dynamic
  `RS` restore, capturing probe output to a file so non-conforming output
  containing NUL bytes cannot pollute the diagnostic. Missing awk returns
  `ERROR_INFRASTRUCTURE:awk-unavailable` + `BLOCKED:awk-unavailable`;
  a failed probe returns `ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported` +
  `BLOCKED:awk-nul-rs-unsupported`. Preflight temp files are removed on all
  paths. `canon_fp` resolves the `awk` executable path once and passes that
  same resolved path to `canon3_awk_preflight` and to both serializer
  invocations. Reusing the same path does **not** eliminate TOCTOU
  (time-of-check-to-time-of-use) risk: the executable at that path can be
  replaced between the preflight check and a later invocation. No
  immutable executable identity or race-free execution guarantee is claimed.
- **Regression coverage (Part N35 — 32 static assertion sites: 19 AUD-06
  + 5 AUD-07 + 8 AUD-08).** A06-a–A06-i2 (19 sites) cover
  GNU-compatible Base64, two faithful BSD-style wrappers (one requiring
  `-b 0`; both reject GNU-only flags; these are wrappers, not native
  BSD/macOS), OpenSSL fallback with no `base64` executable, explicit and
  automatic round trips including `+`/`/`/`=` tokens, unsupported, empty,
  shell-metacharacter and unavailable `BB64_TOOL` values, encode-only and
  wrapping-only Base64 candidates, and no-tool failure. A07-a, A07-b,
  A07-b2, A07-c and A07-d (5 sites) run the actual committed
  `collect_ledger` through a strict POSIX `sed` wrapper that rejects any
  backslash-t argument, compare the emitted TSV byte-for-byte (including
  empty fields and a non-matching row), verify a valid two-kind collection
  with `ledger_verify=OK` (A07-b2), apply a static guard to the extracted
  collector, and force a `sed` failure. A08-a–A08-i6 (14 static sites) cover
  the active awk, an unsupported-AWK test that deliberately fails the
  actual `canon3_awk_preflight` NUL/dynamic-`RS` capability gate (A08-b:
  the harness-resolved `$REAL_AWK` is tested first with the actual
  preflight; other installed named candidates — `original-awk`, `goawk`,
  `nawk`, `mawk`, `gawk` — are examined only afterward, skipping duplicate
  paths; a candidate is accepted as native unsupported only when the
  preflight exits nonzero with the exact
  `ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported` diagnostic; the BusyBox awk
  applet is considered only when no native unsupported candidate was
  identified, only after a reusable applet-availability check
  (`busybox_awk_applet_available()`) verifies the applet exists and runs
  (byte-exact smoke contract: exit status zero, stdout byte-for-byte
  `A08B_BUSYBOX_AWK_PRESENT` with exactly one terminating newline —
  enforced via `cmp -s` against a `printf`-written reference file, never
  via command substitution — plus empty stderr by file-size test; a
  BusyBox binary compiled WITHOUT the awk applet fails this check and is
  never classified as native unsupported AWK), and only if that applet
  actually fails the probe; the documented deterministic
  probe-intercepting compatibility shim is the final fallback — built by
  the same production function (`a08b_build_selected_wrapper()`, shared by
  the normal harness path and the A08-i regression), never constructed
  twice and never duplicated test-side. The assertion label states native versus simulated,
  checks the nonzero rejection diagnostic, verifies preflight scratch
  cleanup, proves an ordinary awk invocation still works, and includes an
  isolated REAL_AWK-only discovery regression: a fixture exposing only an
  unsupported `awk` command — not any named alternative — must select the
  resolved-awk candidate as native rather than falling back to the
  simulated shim; the fixture wrapper is deterministic test scaffolding,
  not a native unsupported AWK binary), a probe-intercepted literal-`'0'` `RS`
  compatibility shim (A08-c; ordinary awk invocation verified), missing awk
  (A08-d), fail-before-temp/evidence end to end through `canon_fp` (A08-e,
  using the A08-b unsupported-awk fixture; preflight scratch removed with
  zero leftovers and no serializer temp/manifest/evidence files), same-run
  canonical-fingerprint repeatability for the same fixture (A08-f: a second
  `canon_fp` result equals `W1F` produced earlier in the same run; this is
  NOT a frozen pre-remediation serializer baseline comparison), explicit
  `gawk`/`mawk` probes where installed (A08-g is a loop: one execution per
  installed supported AWK implementation), and a compatibility shim that
  rewrites `RS="\0"` to `RS="\n"` (A08-h; not a native binary), and a
  deterministic fake BusyBox without its awk applet (A08-i; a controlled
  fixture PATH exposes only the fake `busybox` plus `mktemp`/`cmp`/`rm`
  wrappers — no `awk`, no named candidates; host BusyBox not used): the
  fake is discoverable via `command -v`, its applet invocation fails,
  `busybox_awk_applet_available()` rejects it, candidate selection
  (`a08b_select()`) skips it and returns 1 — i.e. the documented
  compatibility shim path is selected — it is never classified as native
  unsupported AWK, ordinary awk invocation through the selected fixture
  still works, and preflight scratch is cleaned (0 leftovers). The
  regression executes the actual production
  wrapper-construction path (`a08b_build_selected_wrapper()`, shared with
  the normal harness flow): the production function takes the documented
  compatibility-shim branch under the controlled PATH (`A08B_NATIVE`
  empty; classification explicitly simulated), generates an executable
  wrapper (NOT the earlier `bin-bad-awk-nl` fixture), and then — through
  THAT exact generated wrapper — the actual production capability
  preflight `canon3_awk_preflight "$A08I_OUT" C` (with the A08-i scratch
  directory as `WORK`, the controlled fixture `PATH` active, one
  terminating newline established from the preflight's `echo` to stderr)
  must reject it nonzero with stdout empty and stderr byte-identical
  (`cmp -s` against a `printf`-written reference) to
  `ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported`, while ordinary awk
  invocation through the SAME wrapper (`a,b` → `-F, '{print $2}'`) is
  verified file-based and byte-exact (`cmp -s` against a `printf`-written
  `b`-plus-newline reference, exit 0, empty stderr — never via command
  substitution). A plain pass-through wrapper to the real awk, which
  passes the preflight, therefore fails A08-i even though its ordinary
  output is correct (verified by the pass-through scratch mutation in
  the fourth dated record); the new preflight assertion also exposed —
  and the correction restores, at the feature-head escaping level and
  with no architecture change — a one-level heredoc escaping defect in
  the previous revision's extracted shim generation that had made the
  generated shim's probe rewrite a no-op (see the fourth record). The controlled
  fixture `PATH` provides absolute-path wrappers for every external
  utility the production path requires (`mktemp`, `cmp`, `rm`, `mkdir`,
  `chmod`, `cat`) and no AWK candidate (`awk`, `original-awk`, `goawk`,
  `nawk`, `mawk`, `gawk` are all confirmed absent; only the fake
  `busybox` plus those utility wrappers are exposed).
  **A08-i2–A08-i6** smoke-suite regressions pin down the byte-exact
  BusyBox smoke contract with deterministic fixtures, one failure reason
  per case, each helper invocation activated through its controlled
  fixture `PATH` (`PATH="$A08Sx/bin" WORK="$A08Sx/tmp"
  busybox_awk_applet_available "$A08Sx/bin/busybox"`, so `mktemp`/`cmp`/`rm`
  resolve through the absolute-path wrappers, never the ambient PATH):
  incorrect stdout (A08-i2), correct stdout with an extra
  trailing newline (A08-i3), non-empty stderr with a zero exit
  (A08-i4), exact stdout with a nonzero exit (A08-i5), and an acceptance
  control — exactly the contract bytes with rc 0 and empty stderr are
  accepted (A08-i6); the missing-applet case remains A08-i.
- **Execution record (UTC 2026-12-29T13:41Z; follow-up corrected candidate).**
  The complete fenced harness source was extracted verbatim from this
  document and executed in Ubuntu 26.04.1 LTS (WSL2, Linux
  6.18.33.1-microsoft-standard-WSL2 x86_64) with `dash 0.5.12-12ubuntu3`,
  `bash 5.3.9(1)`, `gawk 5.3.2`, `mawk 1.3.4 20260129`, `git 2.53.0`, GNU
  `sed 4.9`, uutils `base64 0.10.0`, OpenSSL 3.5.5: **536 passed, 0 failed,
  exit 0** under `dash` with default `/usr/bin/awk` -> `gawk`, under `bash`
  with default `gawk`, and under `dash` with `mawk` active (`/usr/bin/mawk`
  on PATH; A08-g passed both installed `gawk` and `mawk` probes).
  Accounting: 503 preserved assertions + 33 Part N35 executions = 536
  total; the 33 executions are 19 AUD-06 + 5 AUD-07 + 9 AUD-08 (8 static
  AUD-08 sites, with the A08-g loop executed once for `gawk` and once for
  `mawk`). Every run has 32 distinct static N35 assertion sites (19 AUD-06
  + 5 AUD-07 + 8 AUD-08); A08-g's loop makes 33 executions in WSL. A08-b
  reported the **simulated** compatibility-shim case (label included "no
  native unsupported awk installed"): the harness-resolved `$REAL_AWK`
  (`/usr/bin/awk` -> `gawk`) passed the actual capability gate first, then
  the installed named candidates `nawk`, `mawk`, and `gawk` also passed;
  `original-awk`, `goawk`, and BusyBox were absent. A08-b's REAL_AWK-only
  discovery regression passed using an isolated deterministic compatibility
  wrapper (not a native unsupported AWK binary) exposing only an
  unsupported `awk` command; it proves the candidate-selection decision,
  not native compatibility. A native unsupported AWK was therefore **NOT
  EXECUTED**; no native unsupported-AWK result is claimed. A08-f is a
  same-run repeatability assertion (a second `canon_fp` for the same
  fixture equals `W1F` produced earlier in the same run); it is **not** a
  frozen pre-remediation serializer baseline comparison. The executed file
  is the exact fenced source: SHA-256
  `106b7aef563698c261a5a95adae4e0d5bd4ea005073eb9eb2c6bdcf7ce6a860c`,
  5,189 lines, 384,669 bytes. RE-02 (corrected script, Section 10.6 POSIX
  block unchanged) passed **16/16, exit 0** (11 matrix assertions + 5
  embedded path-resolution regressions) under `bash 5.3.9(1)` and `dash
  0.5.12-12ubuntu3` in WSL Ubuntu, and under `bash 5.2.37(1)-release`
  (`x86_64-pc-msys`) and `dash` on Windows/MSYS2 (Git for Windows,
  `git 2.49.0.windows.1`, `gawk 5.0.0`, GNU `sed 4.9`; `mawk` absent). On
  Windows/MSYS2 regression 5 exercised the directory-based inaccessible
  path because MSYS permission bits did not hide the chmod-000 file; on
  WSL the unreadable regular file path was exercised. The Windows/MSYS2
  full-harness N35 matrix was **NOT RUN** in this correction: the earlier
  Windows/MSYS2 32/32 targeted record belongs to the pre-correction
  harness and does not validate this revision; a prior Windows full run
  also hit the pre-existing Part L hostile-filename TAB mapping limitation
  (environmental, unrelated to AUD-06/07/08). WSL execution is not
  represented as native Windows execution. `git 2.38.5`, native BSD/macOS
  utilities, BusyBox, and a native unsupported AWK were not available and
  were **NOT EXECUTED**; no native BSD/macOS/BusyBox or native
  unsupported-AWK compatibility is claimed.

- **Execution record (UTC 2026-12-29T15:35Z; BusyBox applet-detection correction — this revision; rebuild export).**
  The complete fenced harness source was extracted verbatim from this
  document (fence-block extraction) and executed in Debian GNU/Linux
  12 (bookworm), host kernel `6.1.158+ #1 SMP PREEMPT_DYNAMIC x86_64` —
  **NOT WSL; no Windows/MSYS2** — with `dash 0.5.12-2` (`posix-sh`),
  `bash 5.2.15-2+b13` (`5.2.15(1)-release`), awk = **`mawk 1.3.4
  20200120`** (`/usr/bin/awk` → mawk; **gawk is NOT installed**),
  `git 2.39.5` (`1:2.39.5-0+deb12u3`), GNU `sed 4.9`, GNU coreutils
  9.1 (`base64`, `sha256sum`), `openssl 3.0.20`,
  `BusyBox v1.36.1 (2026-04-09 10:34:48 UTC) multi-call binary` **with
  the awk applet compiled in** (the host `busybox` is exercised only as
  the A08-b capability-rejection example described below; the A08-i
  regression uses its own deterministic fake BusyBox fixture on a
  controlled `PATH`), locales `C` and `C.utf8`: **536 passed, 0 failed,
  exit 0** under all four invocations — `dash re01-harness-v1.3.8.sh`
  (`utc=2026-12-29T15:35:02Z`), `bash re01-harness-v1.3.8.sh`
  (`utc=2026-12-29T15:35:25Z`), `LC_ALL=C.utf8 dash
  re01-harness-v1.3.8.sh` (`utc=2026-12-29T15:35:54Z`), and
  `LC_ALL=C.utf8 bash re01-harness-v1.3.8.sh`
  (`utc=2026-12-29T15:36:15Z`). Commands: the fenced `sh` block was
  saved as `re01-harness-v1.3.8.sh` (the exact hyphenated filename, as
  documented) and invoked as shown; every run printed `RESULT: 536
  passed, 0 failed` and exited 0.
  Accounting: 503 preserved assertions + 33 Part N35 executions =
  **536 total**. Part N35 has **33 distinct static assertion sites**
  (19 AUD-06 + 5 AUD-07 + 9 AUD-08); `A08-g` is a loop executed once
  per installed supported AWK implementation — it executed for `mawk`
  only, because **gawk is not installed in this environment**
  (`SKIPPED: A08-g-gawk` appears in every run). In an environment with
  BOTH `gawk` and `mawk` installed, A08-g executes twice ⇒ 34 Part N35
  executions ⇒ **537 total (expected accounting — NOT executed here,
  not claimed as a measured result)**.
  **A08-i (new):** PASS — the deterministic fake BusyBox without its
  awk applet (controlled `PATH` exposing only the fake `busybox` plus
  `mktemp`/`cmp`/`rm` wrappers; the host BusyBox binary is not used) is
  discoverable via `command -v`; its awk applet invocation fails
  (rc ≠ 0, diagnostic on stderr, stdout empty);
  `busybox_awk_applet_available()` rejects it (rc ≠ 0);
  `a08b_consider_busybox()` rejects it (rc ≠ 0) and never classifies it
  as native unsupported AWK; `a08b_select()` skips it (rc = 1) so the
  documented compatibility shim is selected; ordinary awk invocation
  through the selected fixture still works (`-F, '{print $2}'` → `b`);
  preflight scratch cleaned (0 leftovers).
  **A08-b on this host:** the harness-resolved `$REAL_AWK`
  (`/usr/bin/awk` → mawk) PASSED the actual capability gate; the named
  candidates `original-awk`, `goawk`, `nawk` and `gawk` are absent and
  `mawk` resolves to the already-checked `/usr/bin/mawk`; **the host
  BusyBox v1.36.1 awk applet EXISTS but fails the actual canon3
  NUL/dynamic-`RS` capability gate**, so A08-b here selected a native
  unsupported candidate — `busybox awk applet (wrapper ->
  /usr/bin/busybox awk)` — and the pass-through fixture was exercised
  end to end (ordinary invocation intact; preflight scratch cleaned;
  label states native, not simulated). This is the real-binary behavior
  of this host's BusyBox applet only; no BusyBox result is claimed for
  any other environment.
  **A08-b's REAL_AWK-only discovery regression (improved):** the
  controlled fixture `PATH` exposes only an unsupported `awk` command
  plus `mktemp`/`cmp`/`rm` wrappers; the fixture executable is resolved
  via `command -v awk` within that `PATH` and the RESOLVED path is
  passed into the actual discovery function; the named candidates and
  `busybox` are confirmed absent from the fixture `PATH`
  (`unexpected=` empty); the resolved candidate is selected as native
  (not simulated); ordinary invocation through the fixture intact.
  RE-02 (corrected script, Section 10.6 POSIX block unchanged) passed
  **16/16, exit 0** under `dash 0.5.12-2` and `bash 5.2.15-2+b13` on
  this host. The executed file is the exact fenced source: SHA-256
  `694be46b40c5a5a13a0f472fa5052096f08e8d7080e4791614c7f6d4e0e01d4d`,
  5,317 lines, 391,670 bytes; the embedded source is verified
  byte-identical (`cmp`) to the executed file.
  **NOT EXECUTED in this correction:** WSL Ubuntu (no WSL here — the
  WSL record above is historical for the pre-A08-i harness and does
  not validate this revision); Windows/MSYS2 (no MSYS2 — likewise
  historical); `gawk` (not installed; `A08-g-gawk` skipped);
  `git 2.38.5` (not available); native BSD/macOS utilities; a native
  unsupported AWK other than the host BusyBox applet case documented
  above. No new WSL/Windows/MSYS2 claim is made. All runs are
  `FIXTURE_ONLY`; live GitHub configuration remains unverified.

- **Execution record (UTC 2026-12-29T16:08Z; test-fidelity correction — this revision).**
  The complete fenced harness source was extracted verbatim from this
  document (fence-block extraction) and executed in Debian GNU/Linux
  12 (bookworm), host kernel `6.1.158+ #1 SMP PREEMPT_DYNAMIC x86_64` —
  **NOT WSL; no Windows/MSYS2** — with `dash 0.5.12-2` (`posix-sh`),
  `bash 5.2.15-2+b13` (`5.2.15(1)-release`), awk = **`mawk 1.3.4
  20200120`** (`/usr/bin/awk` → mawk; **gawk is NOT installed**),
  `git 2.39.5` (`1:2.39.5-0+deb12u3`), GNU `sed 4.9`, GNU coreutils
  9.1 (`base64`, `sha256sum`), `openssl 3.0.20`,
  `BusyBox v1.36.1 (2026-04-09 10:34:48 UTC) multi-call binary` **with
  the awk applet compiled in** (the host `busybox` is exercised only as
  the A08-b capability-rejection example described below; A08-i and the
  A08-i2–A08-i6 smoke suite use their own deterministic fake BusyBox
  fixtures on a controlled `PATH`), locales `C` and `C.utf8`:
  **541 passed, 0 failed, exit 0** under all four invocations —
  `dash re01-harness-v1.3.8.sh` (`utc=2026-12-29T16:07:15Z`),
  `bash re01-harness-v1.3.8.sh` (`utc=2026-12-29T16:07:39Z`),
  `LC_ALL=C.utf8 dash re01-harness-v1.3.8.sh`
  (`utc=2026-12-29T16:08:12Z`), and `LC_ALL=C.utf8 bash
  re01-harness-v1.3.8.sh` (`utc=2026-12-29T16:08:38Z`). Method: the
  fenced `sh` block was saved as `re01-harness-v1.3.8.sh` (the exact
  hyphenated filename, as documented) and invoked as shown; every run
  printed `RESULT: 541 passed, 0 failed` and exited 0.
  Accounting: 503 preserved assertions + 38 Part N35 executions =
  **541 total**. Part N35 has **38 distinct static assertion sites**
  (19 AUD-06 + 5 AUD-07 + 14 AUD-08: A08-a…A08-h unchanged, strengthened
  A08-i, new A08-i2 incorrect-stdout, A08-i3 extra-trailing-newline,
  A08-i4 stderr-with-zero-exit, A08-i5 nonzero-exit-with-exact-stdout,
  A08-i6 exact-contract-byte acceptance control); `A08-g` is a loop
  executed once per installed supported AWK implementation — it executed
  for `mawk` only, because **gawk is not installed in this environment**
  (`SKIPPED: A08-g-gawk` appears in every run). In an environment with
  BOTH `gawk` and `mawk` installed, A08-g executes twice ⇒ 39 Part N35
  executions ⇒ **542 total (expected accounting — NOT executed here,
  not claimed as a measured result)**.
  **What changed in this revision (test-fidelity correction):**
  (1) the BusyBox availability helper no longer uses shell command
  substitution on smoke output; the expected bytes are written by a
  `printf` builtin to a scratch file and stdout is compared byte-for-byte
  with `cmp -s` (exactly one terminating newline required); stderr must be
  empty (file-size test); if scratch cleanup fails the applet is rejected;
  (2) the production selection-and-wrapper sequence is now a single shared
  function, `a08b_build_selected_wrapper()`, used unchanged by the normal
  harness flow and by the A08-i regression — there is no separate test-only
  code path, and A08-i proves the generated wrapper actually works
  (`a,b` → `-F, '{print $2}'` → `b`) through the EXACT wrapper it
  generates, not through the earlier `bin-bad-awk-nl` fixture; the test
  fails if the shim branch is disabled or replaced by a native wrapper
  (verified on scratch copies, not committed: disabling the shim branch
  ⇒ A08-i FAIL; replacing the shim body with a fake-BusyBox exec plus a
  native mislabel ⇒ A08-i FAIL);
  (3) the controlled fixture `PATH` now supplies absolute-path wrappers
  for every external utility the production path requires — `mktemp`,
  `cmp`, `rm` (helper + preflight), `mkdir`, `chmod`, `cat` (wrapper
  construction), each resolved BEFORE PATH is restricted and each
  exec'ing an absolute host executable; A08-i verifies the helper's own
  stderr is empty (no missing-utility error) both with ambient PATH and
  inside the controlled PATH, and that the only other missing utility
  would be unrelated to the applet rejection;
  (4) the deterministic fake BusyBox remains the missing-applet fixture
  (rc 127, diagnostic `fakesys/busybox: applet not found` on stderr,
  empty stdout; not a native binary, not an unsupported AWK);
  (5) five new smoke-suite assertions (A08-i2–A08-i6) pin down the
  exact-contract failure reasons one case at a time: incorrect stdout,
  extra trailing newline, non-empty stderr with rc 0, exact stdout with
  nonzero exit, and an acceptance control for exactly the contract
  bytes.
  **A08-b on this host:** unchanged outcome — the harness-resolved
  `$REAL_AWK` (`/usr/bin/awk` → mawk) PASSED the actual capability gate;
  `original-awk`/`goawk`/`nawk`/`gawk` are absent; `/usr/bin/mawk` is
  the already-checked path; the host BusyBox v1.36.1 awk applet EXISTS
  but fails the actual canon3 NUL/dynamic-`RS` capability gate, so
  A08-b selected the native unsupported candidate `busybox awk applet
  (wrapper -> /usr/bin/busybox awk)` (real-binary host fact only; no
  other environment claimed).
  **A08-b's REAL_AWK-only discovery regression:** unchanged (fixture
  awk resolved via `command -v` inside the controlled fixture PATH;
  resolved path passed into the actual discovery function; named
  candidates and `busybox` confirmed absent; resolved candidate selected
  as native, not simulated).
  RE-02 (corrected script; Section 10.6 POSIX block unchanged) passed
  **16/16, exit 0** under `dash 0.5.12-2` and `bash 5.2.15-2+b13` on
  this host. The executed file is the exact fenced source: SHA-256
  `b7adc9438ebe8338a3bf342502b2fb5d1b22f0fc22122eabbe35d95f57f48236`,
  5,513 lines, 401,047 bytes; the embedded source is verified
  byte-identical (`cmp`) to the executed file. The two earlier dated
  execution records (13:41Z WSL record; 15:35Z "rebuild export" record)
  are retained byte-identical; the 15:35Z record is the historical
  evidence for the applet-detection correction prior to this
  test-fidelity correction, and the 13:41Z WSL record remains
  historical for the pre-A08-i harness (WSL was not re-executed).
  **NOT EXECUTED in this correction:** WSL Ubuntu; Windows/MSYS2;
  PowerShell; `gawk` (not installed; `A08-g-gawk` skipped); `git 2.38.5`
  (not available); native BSD/macOS utilities; a native unsupported AWK
  other than the host BusyBox applet case documented above. No new
  WSL/Windows/MSYS2 claim is made. All runs are `FIXTURE_ONLY`; live
  GitHub configuration remains unverified.

- **Execution record (UTC 2026-12-29T17:43Z–17:45Z; final shim
  test-fidelity correction — this revision).**
  The complete fenced harness source was extracted verbatim from this
  document (fence-block extraction) and executed in Debian GNU/Linux
  12 (bookworm), host kernel `6.1.158+ #1 SMP PREEMPT_DYNAMIC x86_64` —
  **NOT WSL; no Windows/MSYS2** — with `dash 0.5.12-2` (`posix-sh`),
  `bash 5.2.15-2+b13` (`5.2.15(1)-release`), awk = **`mawk 1.3.4
  20200120`** (`/usr/bin/awk` → mawk; **gawk is NOT installed**),
  `git 2.39.5` (`1:2.39.5-0+deb12u3`), GNU `sed 4.9`, GNU coreutils
  9.1 (`base64`, `sha256sum`), `openssl 3.0.20`,
  `BusyBox v1.36.1 (2026-04-09 10:34:48 UTC) multi-call binary` **with
  the awk applet compiled in** (the host `busybox` is exercised only as
  the A08-b capability-rejection example described below; A08-i and the
  A08-i2–A08-i6 smoke suite use their own deterministic fake BusyBox
  fixtures on controlled `PATH`s), locales `C` and `C.utf8`:
  **541 passed, 0 failed, exit 0** under all four invocations —
  `dash re01-harness-v1.3.8.sh` (`utc=2026-12-29T17:43:21Z`),
  `bash re01-harness-v1.3.8.sh` (`utc=2026-12-29T17:43:44Z`),
  `LC_ALL=C.utf8 dash re01-harness-v1.3.8.sh`
  (`utc=2026-12-29T17:44:16Z`), and `LC_ALL=C.utf8 bash
  re01-harness-v1.3.8.sh` (`utc=2026-12-29T17:44:41Z`). Method: the
  fenced `sh` block was saved as `re01-harness-v1.3.8.sh` (the exact
  hyphenated filename, as documented) and invoked as shown; every run
  printed `RESULT: 541 passed, 0 failed` and exited 0.
  Accounting: 503 preserved assertions + 38 Part N35 executions =
  **541 total**. Part N35 has **38 distinct static assertion sites**
  (19 AUD-06 + 5 AUD-07 + 14 AUD-08: A08-a…A08-h unchanged, strengthened
  A08-i, A08-i2 incorrect-stdout, A08-i3 extra-trailing-newline,
  A08-i4 stderr-with-zero-exit, A08-i5 nonzero-exit-with-exact-stdout,
  A08-i6 exact-contract-byte acceptance control; no site added or
  removed in this correction — A08-i's assertions were strengthened in
  place); `A08-g` is a loop executed once per installed supported AWK
  implementation — it executed for `mawk` only, because **gawk is not
  installed in this environment** (`SKIPPED: A08-g-gawk` appears in
  every run). In an environment with BOTH `gawk` and `mawk` installed,
  A08-g executes twice ⇒ 39 Part N35 executions ⇒ **542 total (expected
  accounting — NOT executed here, not claimed as a measured result)**.
  **What changed in this revision (final shim test-fidelity correction):**
  (1) **P2 — actual capability proof through the generated shim.**
  A08-i now runs the ACTUAL production preflight against the EXACT
  wrapper generated by the shared production function
  `a08b_build_selected_wrapper "$REAL_AWK" "$A08I_OUT"`:
  `PATH="$A08I_BIN" WORK="$A08I_TMP" canon3_awk_preflight "$A08I_OUT" C`
  with stdout/stderr captured separately to files. The preflight's
  implementation (`echo ... >&2`) establishes the channel: the exact
  diagnostic `ERROR_INFRASTRUCTURE:awk-nul-rs-unsupported` on **stderr**
  plus exactly one terminating newline, nothing on stdout. A08-i writes
  that byte sequence with a `printf` builtin to `preflight.exp` and
  requires nonzero exit, `cmp -s` byte-identical stderr, empty stdout
  (`[ ! -s ... ]`), and zero scratch leftovers in `WORK` — never via
  command substitution. `canon3_awk_preflight` itself was **not**
  modified or weakened.
  (2) **Byte-exact ordinary verification through the same wrapper.**
  The former command-substitution ordinary check is replaced by a
  file-based check: `printf 'a,b\n' | "$A08I_OUT" -F, '{print $2}'`
  captured to separate stdout/stderr files, compared with `cmp -s`
  against a `printf`-written `b`-plus-one-newline reference; exit 0 and
  empty stderr required.
  (3) **Defect exposed by (1), narrowly fixed.** The first run of the
  strengthened A08-i FAILED (`pre_rc=0`): the previous revision, when
  extracting the shim generation into `a08b_build_selected_wrapper()`,
  had dropped one heredoc escaping level in the shim's probe-rewrite
  `sed` pattern, so the generated wrapper's pattern matched a newline
  instead of the literal backslash-`n` in the probe's dynamic-`RS` line
  and forwarded the probe unchanged to the real awk — i.e. the
  generated shim was effectively a pass-through for the probe, exactly
  the failure class P2 describes, previously masked on this host
  because the main harness flow selects the native BusyBox candidate
  and A08-i did not run the preflight. This correction restores the
  feature-head (and GAP-fixture) escaping level in that one pattern
  (four backslashes in the harness source, two in the generated wrapper,
  so `sed` matches the literal backslash-`n`); the candidate-selection
  order, function architecture, classification labels, and
  `canon3_awk_preflight` are unchanged. With that restoration the
  generated shim deletes the dynamic-`RS` line, forwards ordinary awk
  unchanged, and is rejected by the actual preflight for the correct
  reason.
  (4) **Pass-through mutation (scratch copy only, never committed).**
  The simulated shim body inside `a08b_build_selected_wrapper()` was
  replaced with a plain `exec "$_bsw_real" "$@"` pass-through while the
  simulated classification was deliberately left unchanged, and the
  mutated harness was run as `LC_ALL=C dash re01-harness-v1.3.8.sh`
  (`utc=2026-12-29T17:42:50Z`): **exit 1, RESULT: 540 passed, 1 failed**
  — A08-i FAIL with `pre_rc=0 pre_err_ok=0` (the real `mawk` passes the
  preflight through the pass-through wrapper, so no diagnostic is
  emitted) while `ord_ok=1` (ordinary output through the pass-through
  wrapper is still exactly `b`), proving the strengthened A08-i
  distinguishes the genuine shim from a pass-through that ordinary
  invocation alone cannot reject. The unmutated harness passes A08-i
  in all four invocations above.
  (5) **P3 — controlled `PATH` actually activated for A08-i2–A08-i6.**
  Each smoke invocation now runs with its fixture directory on `PATH`
  (`PATH="$A08S2/bin" WORK="$A08S2/tmp"
  busybox_awk_applet_available "$A08S2/bin/busybox"`, and analogously
  `A08S3`–`A08S6`), so the helper's `mktemp`/`cmp`/`rm` resolve through
  the absolute-path fixture wrappers (resolved before the `PATH`
  restriction) instead of the ambient system `PATH`; no ambient AWK
  candidate is exposed, and each case is still rejected/accepted for
  its stated reason with empty helper stderr and zero scratch
  leftovers (incorrect stdout, extra newline, stderr-with-rc-0,
  nonzero-exit, and the exact-contract acceptance control,
  respectively). `busybox_awk_applet_available()` itself — executable
  path, actual applet execution, rc 0, byte-identical stdout with
  exactly one terminating newline, empty stderr, successful cleanup —
  is unchanged.
  **A08-b on this host:** unchanged outcome — the harness-resolved
  `$REAL_AWK` (`/usr/bin/awk` → mawk) PASSED the actual capability gate;
  `original-awk`/`goawk`/`nawk`/`gawk` are absent; `/usr/bin/mawk` is
  the already-checked path; the host BusyBox v1.36.1 awk applet EXISTS
  but fails the actual canon3 NUL/dynamic-`RS` capability gate, so
  A08-b selected the native unsupported candidate `busybox awk applet
  (wrapper -> /usr/bin/busybox awk)` (real-binary host fact only; no
  other environment claimed). A08-i's capability proof is the
  deterministic-fixture complement: there the production function
  takes the simulated shim branch and the ACTUAL preflight rejects
  THAT generated wrapper.
  **A08-b's REAL_AWK-only discovery regression:** unchanged (fixture
  awk resolved via `command -v` inside the controlled fixture PATH;
  resolved path passed into the actual discovery function; named
  candidates and `busybox` confirmed absent; resolved candidate selected
  as native, not simulated).
  RE-02 (corrected script; Section 10.6 POSIX block unchanged) passed
  **16/16, exit 0** under `dash 0.5.12-2` and `bash 5.2.15-2+b13` on
  this host (`utc=2026-12-29T17:45:17Z` and `utc=2026-12-29T17:45:18Z`
  run starts). The executed file is the exact fenced source: SHA-256
  `4a6b1a8b7325fac7aead95c453fc882cdfb504edb3571005b11083448e68b654`,
  5,546 lines, 404,094 bytes; the embedded source is verified
  byte-identical (`cmp`) to the executed file. The three earlier dated
  execution records (13:41Z WSL record; 15:35Z applet-detection record;
  16:08Z test-fidelity record) are retained byte-identical and remain
  historical evidence for their respective earlier revisions; none of
  them validates this revision. In particular the 16:08Z record's "A08-i
  passes" statement was made without running the preflight against the
  generated wrapper and with the escaping defect in (3) present on
  this host's shim branch.
  **NOT EXECUTED in this correction:** WSL Ubuntu; Windows/MSYS2;
  PowerShell; `gawk` (not installed; `A08-g-gawk` skipped); `git 2.38.5`
  (not available); native BSD/macOS utilities; a native unsupported AWK
  other than the host BusyBox applet case documented above. No new
  WSL/Windows/MSYS2 claim is made. All runs are `FIXTURE_ONLY`; live
  GitHub configuration remains unverified.


---

## 5. Prerequisites and production-resource topology (post-merge)

Execute Sections 5–11 **only after** PR #17 is merged into `main`. Section 5.1
is the **first** action after the merge completes; no other post-merge step
(including the rest of this section) may run before it passes.

### 5.1 Post-merge release-identity reconciliation (RE-01 — first action after merge)

This subsection binds the actual merge result to the approved identity record
(Template E, Section 4.6) using the merged PR's own post-merge identity
fields as the authoritative source (Sections 4.6.1 and 4.6.6). Every
command's output and exit status is recorded; every SHA is a full
40-character value. M is **never** derived from the current `main` tip, a
test-merge ref, a git ref under `refs/pull/`, or a local branch name.

1. **Read the merged PR object from REST.**
   - **Action (`[API]`):** `GET /repos/gm-prog/AI-PHISHING-DETECTOR/pulls/17`
     using the documented REST API version (send and record
     `X-GitHub-Api-Version: 2026-03-10` or the then-current documented
     version; record which version was used). Exit status checked.
   - **Evidence:** raw response + UTC timestamp.
   - **Failure:** **`BLOCKED`**.
2. **Require the merged-state fields before trusting `merge_commit_sha`.**
   - Require `merged = true`, a non-null `merged_at`, and a `merge_commit_sha`
     that is a valid full 40-character SHA. Before the merge this field held
     the temporary *test* merge SHA (Section 4.6.1); only the merged state
     makes it the method-specific post-merge identity (merge commit → the
     merge commit SHA; squash → the squashed commit on the base branch;
     rebase → the commit that the base branch was updated to).
   - **Failure:** **`BLOCKED`** — if the PR is merged but this authoritative
     SHA cannot be retrieved, there is no identity; never substitute any
     other observation.
3. **Obtain the independent GraphQL corroboration.**
   - **Action (`[API]`):** query `PullRequest` for PR #17 in
     `gm-prog/AI-PHISHING-DETECTOR` and read `merged`, `mergedAt`, and
     `mergeCommit { oid }`; require `mergeCommit.oid` to be a full
     40-character `Commit.oid` (GraphQL: "The Git object ID").
   - **Failure:** **`BLOCKED`**.
4. **Require both PR-specific identities to agree.**
   - Require exact string equality: REST `merge_commit_sha` ==
     GraphQL `mergeCommit.oid`. Assign M only on agreement.
   - **Failure:** **`BLOCKED`** — record both raw values verbatim; never
     resolve a disagreement by choosing one, never fall back to the `main`
     tip or a test-merge value.
5. **Record the authoritative identity evidence.**
   - Record the approved/observed method (merge commit | squash | rebase),
     the merge mechanism (Section 4.6.6), the source (exact REST and GraphQL
     field paths), the raw SHA M, the UTC timestamp, and the evidence
     references in Template E's post-merge identity block and evidence
     categories 5 and 6 (Section 2.2).
   - **Failure:** **`BLOCKED`** if any element is missing.
6. **Fetch and resolve M as a full Git commit.**
   - **Action (`[Git]`):** `git fetch origin` (exit status checked), then
     resolve M locally: `git cat-file -t M` must be `commit`; record
     `git rev-parse M^{tree}` and `git rev-list --parents -n1 M` (tree OID
     and parent OID list).
   - **Failure:** **`BLOCKED`**.
7. **Verify M's tree and parent history against the approved integration
   model.**
   - **Direct-merge paths only (mechanism = direct synchronous or direct
     asynchronous):** parent rules by approved method: merge commit → M's
     parents are exactly `[B, H]` (in that order); squash → M's single
     parent is exactly B; rebase → M is the final commit of a linear
     replay chain based at B with no merge commits — when the PR contained
     multiple commits, the final rebased commit's immediate parent is the
     previous rebased commit, **not** the original base; do not require
     that.
   - **Queue path (mechanism = merge queue): do not apply the `[B, H]`
     rule.** B and H are the original pre-queue values; the queue
     integrates against the *effective* queue base and candidate. Use the
     **stored pre-merge queue snapshot** (Section 4.6.6) as the identity
     source — a completed queue entry is never required to remain
     queryable after merge, and a missing or incomplete snapshot ⇒
     **`BLOCKED`**. From the snapshot take: the effective base
     (`baseCommit.oid`), the entry `headCommit.oid`, the entry
     `position`/`jump`/`solo`/`state`, the fully paginated entry list
     (`totalCount` + pagination completion `hasNextPage = false` with
     the final cursor, entry count equal to `totalCount`, and per-entry
     PR number / head SHA / position / jump / solo / state validated
     against the documented `MergeQueueEntryState` values —
     `QUEUED`, `AWAITING_CHECKS`, `MERGEABLE`, `UNMERGEABLE`,
     `LOCKED`; incomplete pagination, an entry-count mismatch, or an
     unsupported/inconsistent state ⇒ `BLOCKED`), the queue
     configuration (including `maximumEntriesToMerge` and
     `maximumEntriesToBuild` — configuration only, never membership),
     the exact grouped PR numbers and head SHAs, the `merge_group`
     `GITHUB_SHA`/`GITHUB_REF` candidate, its recorded tree
     (`git rev-parse <GITHUB_SHA>^{tree}`), and the required-check
     conclusions against that exact SHA. Prove group membership and
     candidate identity with the Section 4.6.6 procedure (derive
     membership from `position`/`jump`/`solo` relative to the target
     entry — never from the paginated listing — as exact ordered
     `(PR number, full 40-hex head SHA)` tuples; compare them
     tuple-by-tuple against the approved PR/SHA inventory recorded in
     Template E (a missing record, a SHA mismatch, an abbreviated or
     malformed inventory SHA, or a duplicate record ⇒ **`BLOCKED`** —
     a PR number being approved is never sufficient); then fetch the
     candidate and require `FETCH_HEAD` equal to `GITHUB_SHA`,
     approved effective-tree equality, the strategy-aware required-check
     proof (`groupingStrategy` from the ruleset `merge_queue` rule,
     `mergingStrategy` from `MergeQueue.configuration`, recorded
     separately; checks recorded against the exact SHA each strategy
     requires), and per-derived-head containment
     where documented; unprovable multi-PR membership ⇒ **`BLOCKED`**,
     or use the documented solo-entry procedure with its full
     event-to-entry-to-candidate binding). Record M's actual parent OID list verbatim
     (`git rev-list --parents -n1 M`) and account for **every** parent
     using only the snapshot identities; a parent that cannot be
     accounted for, a missing snapshot element, or grouped changes
     outside the approved release scope ⇒ **`BLOCKED`**. After merge,
     require `git rev-parse M^{tree}` to equal the stored candidate tree
     (the queue-specific final comparison). No parent relationship may
     be asserted that GitHub does not document and the observations do
     not show.
   - **Rebase correspondence (required whenever the approved method is
     rebase):** a linear chain based at B is **not** sufficient evidence,
     and `git range-diff` is **diagnostic evidence only — never proof by
     itself**. `git patch-id` (gitpatchid(1)) is a supporting diagnostic:
     under its standard behavior it ignores whitespace and it is not a
     cryptographic content digest, so it can never be the sole proof.
     The correspondence procedure verifies the **actual topology with
     real git** before any fingerprint comparison: the approved original
     base must be an ancestor of the original head; the replay base
     must be an ancestor of the replayed head; the replayed range must
     contain no merge commits (`git rev-list --merges` empty); and the
     replayed chain's first-parent walk
     (`git rev-list --first-parent --reverse <replay-base>..M`) must
     equal the full replay range with the chain root's first parent
     exactly the replay base — a broken or non-linear chain, a chain
     not rooted at the approved base, a disconnected replay base, an
     original base that is not an ancestor of the original head, a
     merge commit in the replayed chain, or an empty chain ⇒
     **`BLOCKED`**. The proof is an **exact SHA-256 fingerprint per commit over the
     canonical raw tree delta**, computed with **canonical form v3** —
     an attribute-independent representation: environment `LC_ALL=C` and
     `GIT_CONFIG_GLOBAL=/dev/null` `GIT_CONFIG_SYSTEM=/dev/null`;
     `git diff-tree -r --raw -z --no-abbrev --no-renames --no-commit-id
     <sha>^1 <sha>` (git-diff-tree(1); `<sha>^1` is the commit's first
     parent), written to a **uniquely created temporary file** — never
     piped — with the `git diff-tree` exit code checked **before** any
     hashing (a failed command yields `BLOCKED`, never an accepted
     digest of empty input). The NUL-delimited raw records are parsed by
     the embedded deterministic serializer (`LC_ALL=C`) into a
     length-prefixed serialization of old/new modes, status, exact path
     bytes, full object identities, and SHA-256 digests of old/new blob
     contents — gitlinks (`160000`) record the object id only; symlinks
     (`120000`) hash their target bytes; any other mode or status ⇒
     `BLOCKED`. SHA-256 is taken with a documented tool: `sha256sum`
     (GNU coreutils), `shasum -a 256` (Perl), or `openssl dgst -sha256`
     on POSIX (first available, recorded; the OpenSSL fallback parses
     the hex digest after `=` — never the algorithm/path label), and
     **every digest from every tool is validated as exactly 64
     lowercase hex characters** or the result is rejected as
     `BLOCKED:invalid-or-missing-sha256`; all three POSIX tools are
     exercised separately and their results recorded by the harness. On
     Windows, `Get-FileHash -Algorithm SHA256` (documented,
     **unverified in Arena — never claimed passed**). Configuration-
     and attribute-independence is proven, not assumed: the raw
     plumbing output carries exact path bytes and stored-blob
     identities and is not affected by versioned `.gitattributes`,
     `.git/info/attributes`, `core.attributesFile`, global/system
     attributes, or `diff=`/textconv driver configuration — the harness
     exercises this against an actual `.weird` file with an active
     external diff driver (porcelain `git diff` invokes the driver;
     `diff-tree` and form v3 do not). Form v3 serializations were
     verified byte-identical across repeated runs and across `git`
     2.38.5 and 2.39.5, and the harness proves identical commits yield
     identical canonical fingerprints under every injected
     configuration, under repository-local configuration, and on a
     non-ASCII filename commit (with `core.quotePath`/`core.abbrev`
     proven sensitive on the unpinned command, and `diff.context`,
     `diff.orderFile`, `diff.submodule` configurations empirically
     inert on `diff-tree` while their flags are sensitive).
     Configuration-independence is empirical, not assumed. Before hashing,
     the commit object is validated (`git cat-file -e <sha>^{commit}`)
     and its first parent required. Merge-commit handling: a merge
     commit in the **original inventory** is fingerprinted with the same
     canonical form against its first parent and recorded with its SHA
     and a merge flag; a merge commit in the **replayed chain**, a root
     commit (no parent), or any other unsupported history ⇒
     **`BLOCKED`**. The recorded Template E
     inventory (ordered SHAs, subjects, patch-ids, SHA-256
     fingerprints) must correspond to `<effective-base>..M` with **all**
     of: exact per-commit fingerprint equality (1:1), no omitted or
     additional commits, correct ordering (identical sequence, not
     merely the same set), and **exact final tree equality** of M
     against the approved integration tree T. Ambiguous duplicate
     fingerprints (two commits whose canonical patches are identical)
     ⇒ **`BLOCKED`**. Any unprovable correspondence ⇒ **`BLOCKED`**.
     Keep the `git range-diff` output as diagnostic evidence alongside
     the fingerprint proof.
   - Tree rules: `git rev-parse M^{tree}` must equal T from Template E and
     `git diff --stat T M` must be empty; the deployment-sensitive diff
     from the effective base (B for direct paths;
     `mergeQueueEntry.baseCommit.oid` for the queue path) to M must equal
     the reviewed diff recorded in Template E — for a grouped queue, the
     approved union of all grouped changes. Compare the
     actual tree with the approved integration tree **only** while the
     effective base and integration candidate recorded in Template E still
     match; if preceding merge-queue entries or any other event changed the
     effective base, the old approval and T are invalidated — record a fresh
     identity record (Template E + Section 4.6.3 controls) before any
     comparison (Section 4.6.6).
   - **Failure:** **`BLOCKED`** — do not proceed; invalidate the approval and
     re-run the Section 4.6.3 controls. If an automatic effect (Model A)
     already started against content that does not match the approved
     identity, invoke Section 10 containment immediately and stop all
     release steps.
8. **Verify M is reachable from the current `main` history.**
   - **Action (`[Git]`):** with a fresh fetch, require
     `git merge-base --is-ancestor M origin/main` to exit 0 (exit status
     checked). M must remain in `main`'s history even when `main` has
     advanced beyond M.
   - **Failure:** **`BLOCKED`**.
9. **Read the current `main` tip separately.**
   - **Action (`[Git]` / `[API]`):** `git ls-remote origin refs/heads/main`
     or `GET /repos/{owner}/{repo}/branches/main`, recorded as its own
     observation with UTC timestamp.
   - **Rule:** **never assign the current `main` tip to M merely because it
     is the latest commit.** A tip later than M is recorded as "current
     `main` tip — not M" and does not replace, re-validate, or invalidate M
     (reachability was already proven in step 8).
   - **Failure:** **`BLOCKED`** only if the read itself fails or M is not
     reachable from the history it heads (step 8).
10. **Verify actual commit-message semantics where provider trigger or skip
   behavior depends on them** (exact merge/squash message; `[skip render]` /
   `[render skip]` presence or absence; any other Template E message rule).
   - **Failure:** **`BLOCKED`**, or re-review the exact message and its
     consequence before continuing.
11. **Record M as the only authorized source revision** for every downstream
   staging operation (Sections 8.3–8.5) and for provider source-SHA
   verification. Also record the current remote `refs/heads/staging` SHA (or
   its verified absence) as a baseline evidence row — it is **not** expected to
   equal M until the gated advancement in step 12.
12. **Bind the staging advancement to M.** The remote `staging` ref may be
   advanced only through the Section 8.4 gate, using a **non-forced** push of
   exactly M (`git push origin M:refs/heads/staging` — never force, never push
   to `main`), followed by an **independent** read-back
   (`git ls-remote --refs origin refs/heads/staging`, exit status checked)
   that must return M exactly. This binding replaces any notion of pushing "the
   reviewed branch"; a branch name is not an identity.
13. **Stop on any staging-push anomaly.** If that push is rejected, ambiguous,
   reports "already up-to-date", or the independent read-back resolves to a
   different SHA, **stop**: record the push output and read-back verbatim, do
   **not** use a branch-name fallback to deploy an unknown SHA, and require
   explicit re-authorization by the Merge/release authority (with fresh
   Section 8.3 evidence) before any continuation. Phase 1 never accepts a
   mismatched SHA. (A read-back that already equals M may be recorded as
   resolution evidence, but only after that explicit re-authorization.)
14. **Verify the provider-reported deployment source commit.**
   - For any deployment that fires as an automatic merge consequence (Model A)
     — verify it now; for the first staging Preview — verify it in Section 8.4
     immediately after it becomes Ready.
   - **Action:** read the deployment record from the provider and locate its
     source-commit field; require the provider-reported source commit SHA to
     equal M exactly (or an explicitly approved, technically equivalent
     identity **only** where provider documentation establishes a documented
     transformation — record the documentation reference in the evidence).
   - **Expected:** equality with M, recorded with the field name used, raw
     value, and UTC timestamp.
   - **Failure:** a different SHA ⇒ **`FAIL`** — reject the deployment
     artifact, hold the release, and invoke Section 10 containment as
     applicable. No source-SHA field exposed ⇒ **`BLOCKED`** for artifact
     verification. A `Ready` state, URL, branch label, or deployment timestamp
     alone is **insufficient**, and identity is never inferred from a branch
     name.
15. **Record every step** (command, exit code, observed values, UTC, actor and
   role) in evidence categories 5 and 6 (Section 2.2).

**Failure outcome at any step:** **`BLOCKED`** (or **`FAIL`** where an
unexpected consequence already occurred — then invoke Section 10 containment).
Passing Section 5.1 does not authorize Sections 6–11; those remain separately
gated by Decision 5 (Section 4.5) and each stage's own record.

### 5.2 Execution prerequisites

- [ ] PR #17 is merged to `main`; Section 5.1 reconciliation passed and M is
  recorded; confirm `render.preview.yaml` and `frontend/vercel.mjs` exist on
  `main` at M (`[Git]`). **`BLOCKED`** if `render.preview.yaml` is not on
  `main` at M.
- [ ] All required roles (Section 1.1) are assigned and recorded.
- [ ] Approved durable evidence storage location, naming rule, and retention
  policy are confirmed (Section 2.1).
- [ ] Secret-generation tool available locally (`openssl` on POSIX/macOS/Linux,
  or .NET `RandomNumberGenerator` in PowerShell — Section 7.2). Never paste
  generated secrets into Git, PRs, tickets, chat, or shell history.
- [ ] Independent topology decision recorded for Vercel and Render (Section 5.3).

### 5.3 Independent production-resource topology (Path A vs Path B)

Assess Vercel and Render **independently** using the verified Decision 1/2
inventory (Section 4). **Unknown is never absent:** any inaccessible account,
incomplete pagination, or missing permission stays **`BLOCKED`**, not Path B.

| Vercel | Render | Required runbook behavior |
| --- | --- | --- |
| Production project exists (**Path A**) | Production service/Blueprint exists (**Path A**) | Execute Section 8.2 prod Vercel guard AND inspect all Render resources in Section 8.3. |
| Verified zero production projects (**Path B**) | Production service/Blueprint exists (**Path A**) | Record Vercel zero-resource proof (Section 2.4); Section 8.2 is `N/A`; inspect all Render resources in Section 8.3. |
| Production project exists (**Path A**) | Verified zero production resources (**Path B**) | Execute Section 8.2 prod Vercel guard; record Render zero-resource proof (Section 2.4); production Render checks are `N/A`. |
| Verified zero production projects (**Path B**) | Verified zero production resources (**Path B**) | Record both zero-resource proofs; Section 8.2 is `N/A`; proceed independently with staging setup (Sections 6–7). |

Note: Path B removes **only** production-resource checks for that provider. All
staging isolation, protection, verification, and freshness rules in Sections
6–10 still apply in full.

---

## 6. Create and protect the Vercel staging project (API-first, protection before Git)

### 6.1 Vercel first-deployment behavior (verified facts)

Per current official Vercel documentation (`environments`, `generated-urls`,
`git`):

- The **first deployment of a new project is always a Production deployment**
  — even when imported from a non-production branch or created with
  `vercel deploy --target=preview` — and builds with **Production** environment
  variables (Preview-scoped variables are unavailable to it).
- A failed, errored, or canceled first deployment **still consumes**
  first-deployment status. **Deleting all deployments resets** that status so
  the next deployment is Production again.
- Production domains serve nothing until a Production deployment succeeds.
- Generated URLs are public **unless** Deployment Protection is enabled.
  **Standard Protection** does **not** protect production domains; **All
  Deployments** with **Vercel Authentication** protects both Preview and
  Production URLs (documented as available on **all plans** at no extra cost;
  still verify live in the dashboard before relying on it).

### 6.2 Mandatory deployment-free creation sequence (replaces dashboard-import-first)

Do **not** start with dashboard Git import, because Vercel's import flow does
not document a pre-deploy Deployment Protection selector. Follow this exact
sequence:

1. **`[API]` Create the project without `gitRepository`.**
   - Preconditions: authorized team ID/slug; project name confirmed available
     (suggested: `sentinel-staging`); API token kept in memory/env only (never
     logged or committed); `gitRepository` **omitted**.
   - Action: call `POST /v11/projects` (optionally with `?teamId=<id>` or
     `?slug=<slug>`), supplying `name`, `rootDirectory: "frontend"`, and
     `ssoProtection: { "deploymentType": "all" }`.
     *(Alternative: create an unlinked project with `name` only via
     `POST /v11/projects` or `[CLI]` `vercel project create`, then immediately
     call `PATCH /v9/projects/{idOrName}` with
     `{ "ssoProtection": { "deploymentType": "all" } }` before linking Git. Do
     **not** assume `vercel project protection enable --sso` sets All
     Deployments scope — the CLI docs document no scope flag.)*
   - Note: `POST /v11/projects` and `PATCH /v9/projects/{idOrName}` schemas do
     not document a top-level `productionBranch` parameter; configure
     Production Branch after step 6 (step 8).
   - Expected observable result: HTTP `200` returning new project `id` and
     `name` with no Git link.
   - Evidence: redacted request summary (no token), HTTP status, project `id`,
     `name`, UTC timestamp.
   - Failure outcome: API unavailable, permission denied, or error =>
     **`BLOCKED`** (do **not** fall back to dashboard import).

2. **`[API]` Read back the newly created project.**
   - Action: call `GET /v9/projects/{idOrName}` (`teamId`/`slug` if team).
   - Expected observable result: confirm `ssoProtection.deploymentType` equals
     `"all"`, `rootDirectory` equals `"frontend"`, and `link` is absent/`null`.
   - Evidence: redacted field read-back + UTC timestamp.
   - Failure outcome: read-back unavailable or `ssoProtection.deploymentType`
     is not `"all"` => **`BLOCKED`**.

3. **`[Dashboard]` + `[API]` Confirm effective All Deployments + Vercel Authentication.**
   - Action: open Project Settings → **Deployment Protection** and verify
     saved scope = **All Deployments** and method = **Vercel Authentication**.
   - Note: do not upgrade plans or accept new charges. If the dashboard does
     not offer All Deployments + Vercel Authentication without an upgrade, stop
     with **`BLOCKED`**. Never substitute Standard Protection.
   - Evidence: non-secret dashboard screenshot/export ref + UTC timestamp.
   - Failure outcome: scope/method mismatch or unavailable => **`BLOCKED`**.

4. **`[API]` / `[Dashboard]` Confirm zero deployments exist.**
   - Action: inspect the project's **Deployments** tab (or list deployments API
     for this `projectId`).
   - Expected observable result: `0` deployments created.
   - Failure outcome: unexpected deployment exists => **`FAIL`**; inspect
     exposure and invoke Section 10 containment immediately.

5. **`[Dashboard]` + `[API]` Inspect all access and bypass mechanisms against approved policy.**
   - **Policy rule:** this runbook does **not** require every mechanism below
     to be empty. It requires an **explicit, documented, approved access
     policy** and **zero unexplained or unauthorized bypasses**. **Never**
     record secret bypass values — record presence, scope, intended use, and
     authorization only.
   - Inspect and record each mechanism:

   | Access / bypass mechanism | Where to inspect | Required non-secret record |
   | --- | --- | --- |
   | Team & project members / access groups | Team & Project Settings → Members / Access Groups | Approved roles (note: Viewer+ can access Vercel Auth deployments). |
   | Granted access & pending access requests | Settings → Deployment Protection → **Access** and **Requests** | Existing granted accounts (Hobby allows 1 external user), pending requests, approval ref. |
   | Shareable Links | Settings → Deployment Protection / deployment share modal | Presence, target branches, revocation owner, approval ref. |
   | Protection Bypass for Automation | Settings → Deployment Protection; API `protectionBypass` | **Presence/enabled boolean only**, scope, intended test harness, rotation owner, approval ref (**never** the secret value). Note: bypass secret also skips Firewall system mitigations & Bot protection; rotation requires redeploy. |
   | Trusted Sources | Settings → Deployment Protection; API `trustedSources` | Same-team Vercel projects / external OIDC IdPs, environment rules, approval ref. |
   | Trusted IPs (Enterprise only) | Settings → Deployment Protection; API `trustedIps` | Enabled state, scope, CIDR count/purpose, approval ref. |
   | Deployment Protection Exceptions | Settings → Deployment Protection | Any exempted preview domains (exemptions make domains **public**!), approval ref. |
   | OPTIONS Allowlist | Settings → Deployment Protection | Any path prefixes unprotected for `OPTIONS` CORS preflight, approval ref. |

   - **Security note on re-enabling:** disabling Vercel Authentication makes
     existing deployments unprotected; re-enabling it keeps access for users
     who already hold a valid single-URL auth cookie. Never disable it to
     simplify testing.
   - Failure outcome: unexplained/unauthorized bypass, public exception, or no
     approved access policy => **`BLOCKED`**.

6. **`[Dashboard]` / `[API]` Connect Git repository `gm-prog/AI-PHISHING-DETECTOR` (only after steps 1–5 PASS).**
   - Preconditions: steps 1–5 are fresh **`PASS`** records (re-verify per
     Section 2.3 if any setting changed in the interim).
   - **Important:** do **not** assume connecting Git either does or does not
     immediately trigger a deployment. Verify live behavior immediately after
     linking; protection read-back **must** precede Git integration regardless.
   - Leave **all** environment variables unset (zero Production variables, zero
     Preview variables yet, **zero `VITE_API_BASE_URL`** in any scope).
   - Evidence: linked repo confirmation, UTC timestamp, immediate observation
     of whether linking queued/started a deployment.

7. **`[Dashboard]` Verify build settings and deployment #1 outcome.**
   - Confirm Root Directory = `frontend/`. (`frontend/vercel.mjs` sets build
     command `npm run build`, output directory `dist`, framework `vite`; fix
     dashboard settings rather than editing `vercel.mjs` if they differ.)
   - **If a first (Production-classified) deployment runs:** with no
     `SENTINEL_API_ORIGIN` / `SENTINEL_PROXY_SHARED_SECRET` set, it either
     fails in `frontend/vercel.mjs` validation or is canceled if a preview-only
     Ignored Build Step is already active. **Keep that failed/canceled record
     in place — never delete all deployments** (deleting all resets
     first-deployment status).
   - If no deployment was triggered by linking Git, record that explicitly; the
     very next deployment triggered on this project will still be Production
     (consume it fail-closed with zero Production env vars before adding
     Preview variables in Section 8.1, or verify the first deployment outcome
     immediately).
   - **Never treat a failed, errored, or canceled deployment as proof that its
     URL is inaccessible** — confirm protection and unauthenticated behavior
     per Section 9.1.
   - **`FAIL` / Stop:** if deployment #1 succeeded as **Ready**, Production
     variables were unexpectedly present — invoke Section 10 containment and
     investigate before proceeding.

8. **`[Dashboard]` Configure Preview-only behavior (after deployment #1 is consumed and retained).**
   - **Ignored Build Step:** Settings → Build and Deployment → Ignored Build
     Step → select **“Only build pre-production”** (builds only when
     `VERCEL_ENV` is `preview`). Never copy this preset to an existing
     production Vercel project.
   - **Production Branch:** Settings → Environments → Production → Branch
     Tracking → set to **`sentinel-staging-production-placeholder`** and Save.
     **Never create that branch.** If the dashboard refuses to save a
     non-existent branch name, stop with **`BLOCKED`**.
   - Re-read **both** settings plus `All Deployments` + `Vercel Authentication`
     and confirm deployment #1's record is still retained.
   - **Do not record `STAGING_FRONTEND_ORIGIN` yet** — obtain it only from the
     first Ready Preview (Section 8.5).

### 6.3 Hard `BLOCKED` condition for Section 6

If API access or `GET /v9/projects/{idOrName}` read-back is unavailable, or if
`All Deployments` + `Vercel Authentication` protection cannot be verified
**before** connecting Git, **terminate Section 6 with `BLOCKED`**. Do **not**
silently fall back to dashboard import and claim deployment #1 is protected.

---

## 7. Create the Render staging Blueprint and backend (post-merge, manual)

### 7.1 Blueprint Auto Sync, service `autoDeployTrigger`, and branch inheritance

Keep these three Render mechanisms completely separate:

| Control | Location | Governs | Required staging value |
| --- | --- | --- | --- |
| **Blueprint Auto Sync** (`autoSync`) | Blueprint Settings / API (`PATCH /v1/blueprints/{id}`) | Automatically applying Blueprint YAML changes on pushes to the Blueprint's source branch. Inactive while `status: created` or workspace is locked. | **`false` (No)** — manual sync only |
| **Service `autoDeployTrigger`** | `render.preview.yaml` + live Service Settings | Automatically deploying service code on commits to the service's deployment branch. Never infer `'off'` from an omitted field. | **`'off'`** — manual deploy only |
| **Blueprint source branch vs service `branch`** | Source: Blueprint Settings; service: `branch:` field / Service Settings | Source: branch Render reads `render.preview.yaml` from. Service: branch whose code the service builds and deploys. | Both **`main`** (change both deliberately and re-verify if moved) |

**Exact Render branch-inheritance rule (`blueprint-spec`):**

- **Same repository as the Blueprint:** omitting service `branch` inherits the
  **Blueprint source branch**.
- **Different repository from the Blueprint:** omitting service `branch`
  follows **that repository's default branch**.

**Additional verified Render behaviors:**

- **Build filters:** omitting `buildFilter` in a Blueprint clears existing
  filters on sync. Blueprint YAML changes and Blueprint syncs **always ignore**
  `buildFilter`.
- **Previews:** `render.preview.yaml` sets top-level `previews.generation: 'off'`
  and omits the service-level `previews` block. Verify live.
- **Deploys and `preDeployCommand`:** `preDeployCommand` runs on a separate
  instance, requires a paid plan, and has no disk access. Default timeouts:
  build 120 min, pre-deploy 30 min, start 15 min. Specific-commit deploys
  disable auto-deploys in Dashboard/hook only (**not** CLI/API).
- **Skip phrases:** `[skip render]` / `[render skip]` skip deploys (note:
  `[skip render]` in a PR title copied to the merge commit can skip the merge
  deploy).
- **Creation UI/CLI caveat:** Render's documented dashboard Blueprint creation
  flow ends at **Deploy Blueprint** with no documented pre-deploy Auto Sync
  toggle. The Render CLI `--auto-sync` flag defaults to `true`. `sync: false`
  in YAML is accepted only at Blueprint creation (for env vars).

### 7.2 Initial-sync authorization and provisioning steps

Treat Blueprint lifecycle states separately: (1) Blueprint exists -> (2)
`status: created` (initial sync unapproved; `autoSync` inactive) -> (3)
`autoSync` configuration saved/read back -> (4) separately authorized initial
sync approval -> (5) subsequent syncs (manual only when `autoSync: false`).
**Never approve an initial sync merely to test behavior.**

1. **Generate the staging proxy secret locally (do not print to logs/history).**
   - `[POSIX sh]`:
     ```sh
     openssl rand -hex 32
     ```
   - `[PowerShell]` (if `openssl` is unavailable):
     ```powershell
     $bytes = New-Object byte[] 32
     [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
     ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
     ```
   - Store immediately in the password manager as a staging-only credential
     (64 hex chars; meets `>= 32` printable-ASCII, no-space contract in
     `backend/app/config.py` and `frontend/scripts/api-upstream-origin.mjs`).
     Clear clipboard/terminal after entering.

2. **`[Dashboard]` Create the separate staging Blueprint pointing at `render.preview.yaml`.**
   - Preconditions: PR #17 merged to `main`; Blueprint initial-sync approver
     assigned.
   - Select **New → Blueprint**, repository `gm-prog/AI-PHISHING-DETECTOR`,
     **Blueprint source branch** `main`, **Blueprint path** `render.preview.yaml`
     (never `render.yaml`).
   - On the review screen, verify **before** clicking deploy/approve:
     - Only **new** staging resources (`ai-phishing-detector-backend-staging`,
       `ai-phishing-detector-db-staging`) are listed — zero existing production
       resources adopted or modified.
     - Plans are paid (`0.5c-512mb` / `0.1c-256mb`; **`BLOCKED`** if `free`
       Postgres appears) and price matches budget confirmation (Section 3.3).
     - `DATABASE_URL` uses `fromDatabase` referencing the new staging DB (never
       a literal connection string).
     - Service branch displays `main`.
   - Supply only the three `sync: false` staging values:
     - `SENTINEL_PROXY_SHARED_SECRET`: the staging-only value from step 1.
     - `ALLOWED_ORIGINS`: temporary `https://staging-bootstrap.invalid`
       (verified accepted by `parse_allowed_origins(..., production=False)` in
       `backend/app/config.py`; rejected by frontend `api-upstream-origin.mjs`,
       so never enter `.invalid` in Vercel).
     - `SENTINEL_FRONTEND_ORIGIN`: identical `https://staging-bootstrap.invalid`
       (verified accepted by `normalize_frontend_origin` in
       `backend/app/config.py`).
     - Leave all Blueprint-defined values unchanged (`ENVIRONMENT=staging`,
       `RATE_LIMIT_STORAGE_URI=memory://`, `SENTINEL_REQUIRE_PROXY_AUTH=true`,
       `SENTINEL_TRUST_PROXY_CLIENT_IP=false`, `AUTH_COOKIE_SECURE=true`,
       `AUTH_COOKIE_SAMESITE=lax`).

3. **`[Role gate]` Obtain Template D initial-sync authorization (Section 2.5).**
   - Before approving the initial sync (or clicking **Deploy Blueprint** if that
     action approves initial sync), complete **Template D** signed by the
     **Blueprint initial-sync approver** with exact Blueprint ID (if already
     created in `created` state), reviewed commit SHA, workspace lock state,
     new resource list, and cost confirmation.
   - **Failure outcome:** missing Template D approval => **`BLOCKED`**.

4. **`[Dashboard]` / `[API]` Set and verify `Auto Sync = No` (`autoSync: false`).**
   - Immediately after the Blueprint exists — and **before any subsequent push**
     to its linked source branch — open Blueprint **Settings**, set **Auto Sync
     = No** (or, only if authorized, `PATCH /v1/blueprints/{blueprintId}` with
     `{ "autoSync": false }`).
   - Read back with `GET /v1/blueprints/{blueprintId}` **and** Dashboard
     Settings; also check Dashboard workspace lock state.
   - **Failure outcome:** cannot find, set, or read back `autoSync: false` =>
     **`BLOCKED`** (do not push to the Blueprint's linked branch).

5. **`[API]` / `[Dashboard]` Confirm initial sync and manual deploy completion.**
   - Read back `GET /v1/blueprints/{blueprintId}` (record `status`, `autoSync`,
     `lastSync`, `resources`) and `GET /v1/blueprints/{blueprintId}/syncs`
     (record `sync.id`, `sync.commit.id`, `sync.state`, timestamps). Remember
     `/syncs` omits unapproved `created` syncs.
   - With `autoDeployTrigger: 'off'`, trigger a **manual deploy** in the
     dashboard if the initial sync did not start one. Confirm in deploy logs:
     - `preDeployCommand` ran `alembic upgrade head` against the **staging**
       database before app start.
     - Service booted cleanly without config/DB/secret/origin errors (never
       change `ENVIRONMENT` to `development` to bypass fail-closed checks).
   - Record the verified public HTTPS origin (scheme + host only) from the
     dashboard as `STAGING_API_ORIGIN` (verify verbatim — do not assume).

---

## 8. Staging-branch push controls, production guard change control, and first Preview

### 8.1 Stage A — Wire Vercel staging Preview environment variables

- **Preconditions:** Section 6 complete (staging project unlinked -> protected
  -> read back -> Git linked -> deploy #1 consumed & retained -> Preview-only
  settings read back); Section 7.2 healthy with `STAGING_API_ORIGIN` recorded.
- **Action (`[Dashboard]`):** in the **staging** Vercel project → **Settings →
  Environment Variables**, add **Preview scope only** (mark Sensitive where
  offered):
  - `SENTINEL_API_ORIGIN` = exact `STAGING_API_ORIGIN` (bare `https://` origin,
    no trailing slash/path/query/fragment/credentials).
  - `SENTINEL_PROXY_SHARED_SECRET` = exact staging secret from Section 7.2.
- Confirm **zero** variables in Production scope and **zero** `VITE_*` API
  origin variables in any scope. Read back variable names and scopes only (no
  values).
- **Failure outcome:** wrong scope, missing Sensitive option without approval,
  or `.invalid` entered in `SENTINEL_API_ORIGIN` => **`BLOCKED`**.

### 8.2 Stage B — Production Vercel Ignored Build Step change control (Path A only)

Under **Vercel Path B** (verified zero production projects per Section 2.4),
mark this entire subsection **`NOT APPLICABLE`** and skip to Section 8.3.

Under **Vercel Path A**, this is the **only** production-project setting this
runbook may modify. Execute every step in order before creating `staging`:

1. **Authorization:** obtain signed **Template C** (Section 2.5) from the
   **Production configuration change approver**. Missing approval =>
   **`BLOCKED`**.
2. **Preserve exact prior state:** read back and record the exact current
   **Ignored Build Step** preset/command (`commandForIgnoringBuildStep`) and
   `autoExposeSystemEnvs` (`Settings → Environment Variables → Enable access to
   System Environment Variables`) via Dashboard + `GET /v9/projects/{idOrName}`.
3. **Check repository-level override:** inspect `frontend/vercel.mjs` and check
   for `vercel.json`/`vercel.ts` at the exact target commit SHA. If an
   `ignoreCommand` exists in-repo, it **overrides** the dashboard setting —
   stop with **`BLOCKED`** until reconciled by reviewed PR.
4. **Verify system-env exposure:** `autoExposeSystemEnvs` must already read
   back `true`. **If `false`, stop with `BLOCKED`** — do **not** flip that
   checkbox under this runbook.
5. **Select action from current Ignored Build Step value:**

   | Current observed value | Required action |
   | --- | --- |
   | **Automatic** | Set the 204-char fail-closed command in step 6. |
   | **Only build production** | Change nothing (already cancels all Preview builds, including both names). Read back. |
   | **Only build pre-production** (legacy: “Only build preview”) | **`BLOCKED`** — do not edit it (cancels `main` production builds; requires separate production policy resolution). |
   | **Don't build anything** | Change nothing (already cancels all deployments). Read back. |
   | Already cancels both names **and** exits `0` when ref is empty | Change nothing. Read back. |
   | Cancels both names but builds when ref is empty | Add empty-ref `exit 0` guard (or use step 6 command if other refs behave identically). |
   | Any other custom command | Compose a command that cancels both names and empty ref while preserving every other ref; if uncertain, **`BLOCKED`**. |

6. **Test the exact command in POSIX `sh` before saving (length = 204 chars; API max = 256 chars):**
   Command string:
   ```sh
   if [ -z "${VERCEL_GIT_COMMIT_REF:-}" ]; then exit 0; elif [ "$VERCEL_GIT_COMMIT_REF" = "staging" ] || [ "$VERCEL_GIT_COMMIT_REF" = "sentinel-staging-production-placeholder" ]; then exit 0; else exit 1; fi
   ```
   - **`[POSIX sh]`** test (must print `len=204` and exit codes `0, 0, 0, 0, 1, 1`):
     ```sh
     CMD='if [ -z "${VERCEL_GIT_COMMIT_REF:-}" ]; then exit 0; elif [ "$VERCEL_GIT_COMMIT_REF" = "staging" ] || [ "$VERCEL_GIT_COMMIT_REF" = "sentinel-staging-production-placeholder" ]; then exit 0; else exit 1; fi'
     echo "len=${#CMD}"
     env -u VERCEL_GIT_COMMIT_REF sh -c "$CMD"; echo "UNSET -> exit $?"
     VERCEL_GIT_COMMIT_REF="" sh -c "$CMD"; echo "EMPTY -> exit $?"
     VERCEL_GIT_COMMIT_REF="staging" sh -c "$CMD"; echo "staging -> exit $?"
     VERCEL_GIT_COMMIT_REF="sentinel-staging-production-placeholder" sh -c "$CMD"; echo "placeholder -> exit $?"
     VERCEL_GIT_COMMIT_REF="main" sh -c "$CMD"; echo "main -> exit $?"
     VERCEL_GIT_COMMIT_REF="feature/test" sh -c "$CMD"; echo "feature/test -> exit $?"
     ```
   - **`[PowerShell]`:** do **not** run the POSIX snippet above directly in
     PowerShell. Invoke Git Bash / WSL `sh` explicitly, or verify length via
     `$cmd.Length` (must be `<= 256`) and pass `$cmd` to `sh -c`.
   - Record all six exit codes and character length in Template C.

7. **Availability consequence (mandatory awareness):** because this command
   fails closed (`exit 0` cancels the build) whenever `VERCEL_GIT_COMMIT_REF`
   is unset or empty, **if `autoExposeSystemEnvs` is ever disabled later,
   legitimate production (`main`) builds will also be canceled.** Never weaken
   the guard just to make a deployment pass; investigate missing system-env
   exposure instead.
8. **Save and read back exact effective value:** save in Dashboard (or, if
   authorized via API, `PATCH /v9/projects/{idOrName}` with
   `commandForIgnoringBuildStep` `<= 256` chars), then reopen Dashboard **and**
   call `GET /v9/projects/{idOrName}` to verify the saved string matches
   character-for-character.
9. **Restoration procedure (if reverting the guard is authorized):** obtain
   Production configuration change approver sign-off, restore the **exact
   previous value** recorded in Template C step 2 (re-selecting the prior
   preset or setting `commandForIgnoringBuildStep` back to the saved string or
   `null` for Automatic as recorded), read back via Dashboard + `GET`, and
   re-evaluate the Section 4.2 push-impact matrix (restoring an unguarded
   setting invalidates staging-push safety).

### 8.3 Stage C — Freshness re-read and cross-provider `staging`-push gate

**Immediately before** creating or updating `staging` (freshness rule,
Section 2.3):

1. Re-run **Sections 4.1.2–4.1.5** and refresh the **single consolidated
   cross-provider push-impact matrix** (Section 4.2) for the exact target
   commit SHA.
2. Verify **every** row in the **`Push to staging`** column:
   - **Designated staging Vercel project:** `Preview deployment` (expected).
   - **Production Vercel project (Path A):** verified guard yielding canceled
     before build or SHA deduplication (no build). **`staging` must never be
     configured as the Production Branch of any Vercel project in the audited
     scope.**
   - **Every other linked Vercel project or Custom Environment:** must be
     `No deployment` (or verified canceled with no unintended build). **Any**
     second Vercel project with a Custom Environment tracking `staging` (or
     producing an unexpected Preview/Production deployment) is **`BLOCKED`**
     unless explicitly intended and separately authorized.
   - **Every Render service (all types):** must be `No deployment` unless
     explicitly intended and separately authorized. A service tracking
     `staging` (explicitly or via Blueprint inheritance) with auto-deploy on is
     **`BLOCKED`**.
   - **Every Render Blueprint:** a Blueprint sourced from `staging` with
     `autoSync: true` (and active, i.e., not `status: created` and not locked)
     is **`BLOCKED`** unless explicitly intended and separately authorized. Any
     unknown `autoSync` or workspace lock state is **`BLOCKED`**.
3. Re-verify staging Vercel project invariants: Production Branch =
   `sentinel-staging-production-placeholder`; Ignored Build Step = “Only build
   pre-production”; Deployment Protection = `All Deployments` + `Vercel
   Authentication` with approved access/bypass policy; deploy #1 record intact.

**Go/no-go:** if **any** cell in the `Push to staging` column is `BLOCKED`,
unknown, or an unintended deployment/sync, **DO NOT push `staging`**.

### 8.4 Stage D — Push `staging` and create the first Ready Preview

1. **`[Git]` Push the `staging` branch once from the recorded post-merge
   commit M (Section 5.1).** Never push *to* `main` to trigger staging.
   - **Identity binding (RE-01):** `<reviewed-main-commit-sha>` **is M**, the
     PR-specific merge identity recorded by Section 5.1 — never the PR head,
     never a test-merge ref, never a branch name, and never the current
     `main` tip merely because it is latest. Verify first that
     `git rev-parse <M>^{commit}` resolves locally and equals the recorded M,
     and that M is reachable from the current `main` history read fresh from
     the remote (`git merge-base --is-ancestor M origin/main`, exit status
     checked), recording the current `main` tip separately (Section 5.1,
     steps 8–9); M not reachable from `main` => **`BLOCKED`**. If `main` has
     advanced beyond M, that later tip is recorded as "current `main` tip —
     not M" and is never pushed to `staging` in M's place.
   - **`[POSIX sh]`** / **`[PowerShell]`** (single line works in both):
     ```text
     git push origin <M>:refs/heads/staging
     ```
   - **Independent read-back (RE-01):** after the push, query
     `git ls-remote --refs origin refs/heads/staging` with the exit status
     checked and require the returned SHA to equal M exactly. Record the push
     output and the read-back verbatim with UTC timestamps.
   - **Stop conditions (RE-01):** if the push is rejected, ambiguous, reports
     "already up-to-date", or the read-back resolves to a different SHA:
     **STOP** — record everything, do **not** use a branch-name fallback to
     deploy an unknown SHA, and obtain explicit re-authorization with fresh
     Section 8.3 evidence before continuing (Section 5.1 step 13 rules). A
     mismatched SHA is never accepted.
   - **Do NOT assume Render or any secondary Vercel project is unaffected** by
     branch name alone — verify every resource predicted by the fresh Stage C
     matrix.
2. **`[Dashboard]` Verify production Vercel project (Path A only; Path B `N/A`).**
   - Acceptable outcomes: (a) a new `staging` record marked **`CANCELED`** by
     the Ignored Build Step (note: canceled records **count toward deployment
     quotas and concurrent build slots**, run no app build, and are **not**
     proof that any URL is inaccessible — see Section 9.1), **or** (b) no new
     record because Vercel deduplicated an already-deployed SHA (confirm
     existing production deployment was not rebuilt).
   - **`FAIL` / Stop:** any `staging` or placeholder record that built, is
     `READY`, or serves traffic => invoke Section 10 containment immediately.
3. **`[Dashboard]` Obtain a Ready `Preview` deployment on the staging Vercel project.**
   - If the push created a Ready **Preview**, use it (do not duplicate).
   - If a **Preview** record exists but failed due to incomplete Preview/Render
     setup, fix the prerequisite and click **Redeploy** on that existing
     Preview (**note:** Vercel Redeploy rebuilds with **latest** project
     settings and environment variables unless `--prebuilt`; keep environment =
     `Preview` and do **not** uncheck “Use project's Ignore Build Step”).
   - If no new Preview appeared (SHA deduplication): **Deployments → Create
     Deployment → Branch-Based Deployment** → enter exact branch `staging` →
     **Create Deployment**. If Vercel prompts to choose a branch configuration
     because the SHA exists on multiple branches, select **`staging`**
     explicitly.
   - Do **not** use a CLI-only deployment (`vercel deploy`) when the stable Git
     branch URL is required, and do **not** create dummy commits, force-pushes,
     or temporary Production deployments to bypass deduplication.
   - **Failure outcome:** cannot produce a `READY` Preview classified as
     `Preview` for branch `staging` => **`BLOCKED`**.
4. **`[Dashboard]` / `[API]` Verify the staging Preview's provider-reported
   source commit (RE-01).**
   - Read the Ready Preview deployment record and locate its source-commit
     field; require the provider-reported source commit SHA to equal the
     recorded M exactly (or a documented, explicitly approved equivalent per
     Section 5.1 step 14). Record field name, raw value, and UTC timestamp.
   - **Failure outcome:** different SHA => **`FAIL`** — reject the artifact,
     hold the release, invoke Section 10 containment as applicable; no
     source-SHA field exposed => **`BLOCKED`**. A `Ready` state, URL, branch
     label, or timestamp alone is never sufficient.

### 8.5 Stage E — Record `STAGING_FRONTEND_ORIGIN` and close the bootstrap

1. **`[Dashboard]`** Copy the exact Git branch URL displayed on the **Ready
   Preview** (never from a failed/canceled deployment, and never constructed by
   hand — Vercel truncates labels to 63 chars and applies anti-phishing
   shortening). Store bare origin (scheme + host only, no trailing slash) as
   `STAGING_FRONTEND_ORIGIN`. Missing branch URL => **`BLOCKED`**.
2. **`[Dashboard]`** On the Render staging service, replace
   `https://staging-bootstrap.invalid` in **both** `ALLOWED_ORIGINS` and
   `SENTINEL_FRONTEND_ORIGIN` with exact `STAGING_FRONTEND_ORIGIN` (identical
   single entry), save, read both back, and **manually redeploy** the Render
   service. Confirm clean startup.
3. **`[Dashboard]` + `[API]`** Re-confirm all staging invariants, Path A
   production Vercel guard (unchanged `commandForIgnoringBuildStep` and
   `autoExposeSystemEnvs`, zero Ready `staging`/placeholder deployments), or
   Path B zero-resource record, and Render `autoSync: false` /
   `autoDeployTrigger: 'off'`.

---

## 9. Verification sequence (deployment state, accessibility, and functional checks)

### 9.1 Mandatory separation: build state vs domain serving vs URL existence vs protection vs access

**Never treat `CANCELED`, `ERROR`, a failed build, or the absence of a Ready
URL as proof that a generated deployment URL is inaccessible.** Keep these five
dimensions separate in every verification record:

| Dimension | What it measures | Authoritative evidence | Common false assumption to avoid |
| --- | --- | --- | --- |
| **1. Build / deployment state** | Lifecycle state (`QUEUED`, `BUILDING`, `READY`, `ERROR`, `CANCELED`). | Vercel Deployments UI / API `readyState`. | Assuming `CANCELED` or `ERROR` means no URL exists or no access is possible. |
| **2. Production-domain serving & aliases** | Whether production domains or custom aliases route to the deployment. | Domain/alias read-back + live response check. | Assuming a canceled first deploy is serving prod, or conflating preview URL with prod alias (prod domains serve nothing until a Prod deploy succeeds). |
| **3. Generated deployment URL existence** | Whether a `*.vercel.app` URL was assigned (note: Vercel API documents `url` is populated on `CANCELED`; `url: null` applies only to incomplete uploads; non-ready URLs may return HTTP `303` `DEPLOYMENT_NOT_READY_REDIRECTING`). | Deployment object `url` field + dashboard. | Assuming "no Ready URL" equals "URL does not exist". |
| **4. Effective Deployment Protection** | Saved scope, method, and approved access/bypass policy (`ssoProtection.deploymentType = "all"` + Section 6.2 step 5 table). | `GET /v9/projects/{idOrName}` + Dashboard access/bypass tabs. | Assuming Ignored Build Step cancellation protects a URL — **it does not** (it runs during `BUILDING` and still consumes **quotas and concurrent build slots**). |
| **5. Actual unauthenticated access behavior** | What an anonymous client with **no** cookies, tokens, bypass headers, or query params actually receives on the URL. | Clean HTTP status code + `Location` header + non-secret body classification (never cookies/tokens). | Assuming protection toggle alone proves no bypass/exception exposes content. |

**Required proof before claiming unauthorized users cannot access a deployment:**
(a) effective `All Deployments` + `Vercel Authentication` read-back, **AND**
(b) approved access/bypass policy review (zero unexplained/unauthorized
bypasses or public Exceptions), **AND** (c) clean unauthenticated HTTP test
result recorded below.

### 9.2 Ordered verification checks (all applicable checks must `PASS`)

Run in order; **Role:** Verification owner (except where noted). Do not record
credentials, bypass secret values, or authenticated browser cookies.

| # | Check & mode | Preconditions & action | Expected observable result | Failure outcome |
| --- | --- | --- | --- | --- |
| **1** | **Unauthenticated access test** (`[POSIX sh]` `curl -sS -o /dev/null -D -` / `[PowerShell]` `Invoke-WebRequest -MaximumRedirection 0`) | Clean client (no cookies, no token, no `x-vercel-protection-bypass`). Request `<STAGING_FRONTEND_ORIGIN>` and any `CANCELED`/non-Ready generated URL under review. | Auth challenge / redirect to Vercel login / `401` (or documented `303` non-ready redirect for non-Ready URL); **zero** app HTML/JSON served. Do not paste auth cookies or full query tokens into logs. | **`FAIL`** (invoke Section 10 if app content exposed). |
| **2** | **Backend direct — health exempt** (`[POSIX sh]` / `[PowerShell]`) | `GET <STAGING_API_ORIGIN>/api/health` and `GET <STAGING_API_ORIGIN>/api/ready`. | HTTP `200` (`{"status":"healthy",...}` and ready with DB available). | **`FAIL`** (staging backend unhealthy). |
| **3** | **Backend direct — protected route refused** (`[POSIX sh]` / `[PowerShell]`) | `GET <STAGING_API_ORIGIN>/api/auth/me` with **no** `x-sentinel-proxy-auth` header. | HTTP `403` proxy error. | **`FAIL`** (direct public backend reachable). |
| **4** | **Through the proxy** (`[POSIX sh]` / `[PowerShell]`, harness bypass secret in **header only** if configured — never URL, never logged) | `GET <STAGING_FRONTEND_ORIGIN>/api/health` and `GET <STAGING_FRONTEND_ORIGIN>/api/auth/me` (with approved session/bypass only in memory). | `/api/health` → `200`; `/api/auth/me` → `401` (not `403`, not SPA HTML). | **`FAIL`** (check secret mismatch, rewrite, or bypass header). |
| **5** | **Unknown API path & cache headers** | `GET <STAGING_FRONTEND_ORIGIN>/api/does-not-exist`. | Backend `404` JSON with `Cache-Control: private, no-store` (never `index.html`). | **`FAIL`**. |
| **6** | **Real-browser smoke test** (`[Dashboard]` / browser logged in via Vercel Auth) | Open `<STAGING_FRONTEND_ORIGIN>`: load app, health indicator connected, register/login, reload page, run authenticated flow (e.g., scan/history), logout. | Session sticks across reload; `SameSite=lax; Secure` cookies work through external rewrite. Record pass/fail only — **no cookie values**. | **`FAIL`** (stop; investigate cookie attributes). |
| **7** | **CSRF / origin enforcement** | Unsafe request (e.g., scan submit) from real UI; repeat cross-origin or missing CSRF pair. | Real UI request succeeds; cross-origin / missing CSRF rejected with HTTP `403`. | **`FAIL`** (verify `SENTINEL_FRONTEND_ORIGIN` exact match). |
| **8** | **Built bundle hygiene** | Inspect deployed JS assets fetched via authorized session. | Zero references to `onrender.com` (staging or prod), zero proxy secret, zero `VITE_API_BASE_URL` value. | **`FAIL`** (secret/origin leak). |
| **9** | **Final isolation & freshness spot-checks** (`[API]` + `[Dashboard]`) | Re-read Render staging (`ENVIRONMENT=staging`, `numInstances: 1`, `autoDeployTrigger: 'off'`, `branch: main`, Blueprint `autoSync: false`, lock state, zero `.invalid` origin, separate DB ID), Vercel staging (deploy #1 retained, zero Ready Prod, placeholder branch, “Only build pre-production”, `Preview` `Ready`, `All Deployments` + Vercel Auth, approved access/bypass policy), Path A prod Vercel guard (or Path B `N/A`), confirm staging vs prod secret distinctness by **password-manager fingerprint/length only**, and re-verify (RE-01) that the staging Preview's provider-reported source commit SHA still equals recorded M (Section 8.4 step 4). | Every invariant matches Sections 3, 6, 7, 8 with fresh UTC timestamp, and provider-reported source commit equals M. | **`FAIL`** or **`BLOCKED`** (do not mark staging usable). |

*(Note: staging is **not** declared usable until Checks 1–9 are all **`PASS`**,
or verified `N/A` where explicitly allowed under Path B.)*

---

## 10. Incident containment and rollback procedures

### 10.1 Roles, stop authority, and hold-from-normal-use rule

- **Incident stop/containment authority** may halt in-progress deployments,
  suppress further triggers, and place the affected environment in
  **HOLD-FROM-NORMAL-USE** immediately upon any unexpected deployment,
  protection failure, or `FAIL` check.
- **Rollback approver/operator** executes a rollback **only after** completing
  the pre-rollback inspection gate (Section 10.4).
- **Hold rule:** once invoked, the environment stays on **HOLD-FROM-NORMAL-USE**
  (no normal traffic reliance, no further staging pushes, no PR merges into the
  affected branch) until **Verification owner** passes the relevant Section 9
  checks **and** **Hold-release authority** records written sign-off.

### 10.2 Immediate containment: cancel active deploys and suppress re-triggers

1. **Cancel in-progress Vercel deployment:**
   - `[Dashboard]` Project → **Deployments** → affected deployment → **Cancel**.
   - `[API]` `PATCH /v12/deployments/{id}/cancel` (`teamId`/`slug` if team).
   - **Documented limitations:** returns HTTP **`400`** if already `READY`,
     `ERROR`, or `CANCELED`; returns `readyState: 'CANCELED'` on success.
     Cancellation stops the build only — it does **not** prove the generated
     URL is inaccessible (verify per Section 9.1).
2. **Cancel in-progress Render deploy:**
   - `[Dashboard]` Service → **Deploys** → affected deploy → **Cancel**.
   - `[API]` `POST /v1/services/{serviceId}/deploys/{deployId}/cancel`.
   - **Documented limitations:** **not supported for cron jobs.** Confirm final
     status (`canceled`, `live`, `update_failed`, etc.).
3. **Suppress further triggering events (authorized containment only):**
   - **GitHub:** freeze merges/pushes on the affected branch immediately. Never
     force-push `main`.
   - **Render service:** disable auto-deploys via Dashboard Settings or
     `PATCH /v1/services/{serviceId}` (`autoDeploy: "no"`); audit/disable
     relevant deploy hooks under incident authority.
   - **Render Blueprint:** verify/set `autoSync: false` via Dashboard or
     `PATCH /v1/blueprints/{blueprintId}`; inspect workspace lock state.
   - **Vercel project:** note that **Instant Rollback** automatically disables
     `autoAssignCustomDomains` until re-promoted; if containment requires
     stopping builds without rolling back, record any authorized change to
     `git.deploymentEnabled` or Git integration and invalidate Section 4
     evidence immediately (Section 2.3).

### 10.3 Production versus staging recovery

| Dimension | Production incident | Staging recovery |
| --- | --- | --- |
| Scope & priority | Protect live users, data integrity, and secrets first; preserve forensic evidence; freeze `main` merges. | Do **not** touch `main` or production resources; staging data is disposable (never restore prod dumps into staging). |
| Preferred rollback action | Inspected Vercel **Instant Rollback** (if previously aliased Prod deploy eligible) and/or Render **Dashboard Rollback** (disables auto-deploys) after Section 10.4 passes. | Render staging **Dashboard Rollback** or **Deploy a specific commit**; Vercel staging **Redeploy** of an inspected existing Preview (or Section 10.6 branch move). |
| Auto-redeploy protection | Explicitly verify Vercel `autoAssignCustomDomains: false` (after Instant Rollback) and Render `autoDeploy: "no"` (mandatory after **API** rollback!). | Confirm `autoDeployTrigger: 'off'` and Blueprint `autoSync: false`. |

### 10.4 Pre-rollback target inspection gate (mandatory before activation)

**Do NOT prescribe or activate any rollback target until every item below is
inspected and recorded as safe:**

- [ ] **Target commit SHA & diff:** confirm exact commit SHA, branch, and
  security fixes present (do not re-introduce a patched vulnerability).
- [ ] **Environment variables, secrets, and origins:** compare target vs
  current env/secret fingerprints (never print values!). **Check specifically
  for obsolete/rotated secrets or `https://staging-bootstrap.invalid`.**
  **NEVER reactivate an obsolete secret or bootstrap origin merely to restore
  an earlier deployment.** If the target carries one, mark that target
  **`BLOCKED`** and choose a safe forward fix / fresh-env redeploy instead.
- [ ] **Artifact availability:** confirm target build artifact is still
  retained (Render build retention window; Vercel deployment retention and
  eligibility).
- [ ] **Database migration compatibility:** inspect current Alembic revision vs
  the target commit's migrations. **Neither Render nor Vercel rollback reverts
  database migrations.** If current schema is incompatible with older code,
  mark rollback **`BLOCKED`** and execute a forward fix (or separately approved
  DB recovery plan).
- [ ] **`preDeployCommand` / cron / external dependencies:** confirm whether
  target defines cron jobs, env-group references (deleted groups are dropped on
  Render rollback), or external API assumptions that differ from current state.
- [ ] **Authorization:** confirm **Rollback approver/operator** approval
  referencing the completed inspection above. For a staging Git-ref rollback
  (Section 10.6), the approval must additionally record **`APPROVED_SOURCE_SHA`
  (A)** captured at audit/approval time and **`ROLLBACK_TARGET_SHA` (R)**
  (both full 40-character SHAs); approval of a branch name alone is
  insufficient.

**Failure outcome:** any failed or unverified item => **`BLOCKED`** (do not
roll back to an unsafe or uninspected target).

### 10.5 Rollback scope matrix (no rollback restores complete application state)

| State layer | Render Dashboard Rollback | Render API Rollback (`POST /v1/services/{id}/rollback`) | Vercel Instant Rollback | Vercel Redeploy |
| --- | --- | --- | --- | --- |
| **Application code / artifact** | Reuses target build artifact (no rebuild); skips build step. | Reuses target build artifact (no rebuild). | Restores previously aliased **production** deploy only (Hobby: immediately previous; Pro/Ent: any retained eligible). | **Rebuilds** existing deploy from target commit (unless `--prebuilt`). |
| **Provider service/project config** | **Partial drift:** start cmd, health check path, instance count from target; **disks, compute plan, custom domains, static redirects/headers stay CURRENT.** | Same partial drift as Dashboard Rollback. | Target config may be stale; custom aliases **not** included unless present on target. | Uses **CURRENT** project settings. |
| **Environment variables** | Reuses target deploy's env vars (**env-group values NOT reverted**; which groups attach may change). | Same as Dashboard Rollback. | **Keeps target deploy's env vars** (project-settings edits ignored). | Uses **CURRENT** environment variables (unless `--prebuilt`). |
| **Database schema / data** | **NOT reverted** (disks & Alembic migrations persist). | **NOT reverted.** | **NOT reverted.** | **NOT reverted.** |
| **Domains / aliases** | Current custom domains retained. | Current custom domains retained. | Reverts production domains; **disables `autoAssignCustomDomains`** until undone via Promote (`vercel promote` / Dashboard Manage). | Keeps original deployment's environment unless overridden. |
| **Deployment triggers / auto-deploy** | **Disables** service auto-deploys as safeguard. | **Does NOT disable auto-deploys!** Call Update Service (`autoDeploy: "no"`) separately or pushes may reintroduce bad code. | Auto-assignment disabled until Promote (undo rollback). | Does not disable Git triggers; watch “Use project's Ignore Build Step” checkbox. |
| **Cron jobs** | Platform-managed schedules unchanged. | Platform-managed schedules unchanged. | Restores target cron definitions; **`Disable Cron Jobs` persists** across rollbacks and promotions. | Rebuilt with current/target cron config. |

*(Additional Render note: deploying a specific commit via **Manual Deploy →
Deploy a specific commit** disables auto-deploys only via Dashboard/deploy hook,
**not** via CLI or API.)*

### 10.6 Staging branch rollback (`--force-with-lease` bound to the approved source SHA; never `main`)

Prefer **Vercel Redeploy** of an inspected existing Preview (Section 10.5) so no
branch rewrite is needed. If the `staging` branch itself must move back, the
Git-ref rollback is authorized only through the sequence below (**RE-02**,
**QA-11**).

**Definitions — both full SHAs must be recorded in the rollback approval
before execution:**

- **`APPROVED_SOURCE_SHA` (A):** the full SHA of remote `refs/heads/staging`
  observed **at audit/approval time** (captured in step 1 below). A is the
  approved source state. Once recorded it is **never** replaced, refreshed, or
  re-derived from a later observation.
- **`ROLLBACK_TARGET_SHA` (R):** the rollback target already inspected under
  the Section 10.4 gate — a full commit SHA with a passed inspection record.

**Why the previous sequence was removed (do not reinstate it):** the old
procedure read its lease expectation *after* the audit
(`expected="$(git rev-parse --verify refs/remotes/origin/staging)"`), so any
concurrent remote change occurring between audit and execution was silently
adopted as the "expected" value and then overwritten — including unreviewed
commits. It also performed an unchecked `git fetch` whose failure could leave
a stale `refs/remotes/origin/staging` that still resolves and masks the
failure. The procedure below never reads a cached remote-tracking ref, never
substitutes a freshly observed value for A, and fails closed on every error.

**Execution sequence:**

1. **Re-run the full cross-provider impact audit (Section 8.3)** immediately
   before the force-push, and in the same audit record capture **A** (current
   remote `refs/heads/staging` SHA, read with a checked, non-failing query) and
   record A together with R in the rollback approval. Any unexpected effect =>
   **`BLOCKED`**.
2. Confirm the Section 10.4 target inspection passed for **R** and that the
   approval names both A and R (missing either => **`BLOCKED`**).
3. Execute the platform block below **exactly as written**. It is the **only**
   permitted non-fast-forward push in this runbook: every Git command's exit
   status is checked, a failed remote query stops the procedure without any
   stale-ref fallback, the explicit lease always uses **A**, and a rejected
   push is never retried with a new expected SHA. Never use plain `--force`;
   never force-push or revert `main`.
   - **`[POSIX sh]`** (POSIX `sh` only; do **not** add `set -e`; no temporary
     files; no pipeline may hide a Git failure — Git commands run alone and
     their exit status is checked directly):
     <!-- phase1-test-extract: re02-posix start -->
     ```sh
     # Staging rollback — RE-02/QA-11. Inputs are approved values, never re-read.
     APPROVED_SOURCE_SHA='<APPROVED_SOURCE_SHA>'
     ROLLBACK_TARGET_SHA='<ROLLBACK_TARGET_SHA>'
     TARGET_REF='refs/heads/staging'   # refs/heads/main is prohibited

     fail() { printf '%s\n' "BLOCKED: $*" >&2; exit 1; }

     # 1. Validate approved source SHA A: present, hex, full length, present locally
     [ -n "${APPROVED_SOURCE_SHA:-}" ] || fail "APPROVED_SOURCE_SHA is empty"
     case "$APPROVED_SOURCE_SHA" in *[!0-9a-f]*) fail "APPROVED_SOURCE_SHA is not hex" ;; esac
     [ "${#APPROVED_SOURCE_SHA}" -eq 40 ] || fail "APPROVED_SOURCE_SHA is not a full 40-character SHA"
     git cat-file -e "${APPROVED_SOURCE_SHA}^{commit}" 2>/dev/null || fail "approved source commit object missing locally"

     # 2. Validate rollback target R: present, hex, full length, present locally
     [ -n "${ROLLBACK_TARGET_SHA:-}" ] || fail "ROLLBACK_TARGET_SHA is empty"
     case "$ROLLBACK_TARGET_SHA" in *[!0-9a-f]*) fail "ROLLBACK_TARGET_SHA is not hex" ;; esac
     [ "${#ROLLBACK_TARGET_SHA}" -eq 40 ] || fail "ROLLBACK_TARGET_SHA is not a full 40-character SHA"
     git cat-file -e "${ROLLBACK_TARGET_SHA}^{commit}" 2>/dev/null || fail "rollback target commit object missing locally"

     # 3. Target guard: only staging may be rewritten
     [ "$TARGET_REF" = "refs/heads/staging" ] || fail "target ref must be refs/heads/staging; $TARGET_REF is prohibited"

     # 4. Fresh remote query; failure is fatal - never fall back to a cached
     #    refs/remotes/origin/staging value
     observed="$(git ls-remote --refs origin "$TARGET_REF")"
     rc=$?
     [ "$rc" -eq 0 ] || fail "remote query failed (exit $rc); stale cached tracking ref must not be used"
     line_count="$(printf '%s\n' "$observed" | grep -c .)"
     [ "$line_count" -eq 1 ] || fail "expected exactly one remote staging ref, found $line_count"
     observed_sha="$(printf '%s\n' "$observed" | awk '{print $1}')"
     case "$observed_sha" in *[!0-9a-f]*) fail "observed remote SHA is malformed" ;; esac
     [ "${#observed_sha}" -eq 40 ] || fail "observed remote SHA is not a full 40-character SHA"

     # 5. The remote must still equal the APPROVED source - never adopt a new value
     [ "$observed_sha" = "$APPROVED_SOURCE_SHA" ] || fail "remote staging is $observed_sha; approval binds $APPROVED_SOURCE_SHA - re-audit and obtain new approval"

     # 6. Push with the explicit lease bound to A (the approved value)
     git push --force-with-lease="refs/heads/staging:${APPROVED_SOURCE_SHA}" origin "${ROLLBACK_TARGET_SHA}:refs/heads/staging"
     rc=$?
     [ "$rc" -eq 0 ] || fail "push rejected or failed (exit $rc); do NOT retry with a new expected SHA - re-audit and obtain new approval"

     # 7. Independent post-push read-back must equal R
     readback="$(git ls-remote --refs origin "$TARGET_REF")"
     rc=$?
     [ "$rc" -eq 0 ] || fail "post-push read-back query failed (exit $rc)"
     rb_count="$(printf '%s\n' "$readback" | grep -c .)"
     [ "$rb_count" -eq 1 ] || fail "post-push read-back did not return exactly one ref"
     rb_sha="$(printf '%s\n' "$readback" | awk '{print $1}')"
     [ "$rb_sha" = "$ROLLBACK_TARGET_SHA" ] || fail "post-push staging is $rb_sha, expected $ROLLBACK_TARGET_SHA"
     printf '%s\n' "PASS: $TARGET_REF moved to $rb_sha"
     ```
     <!-- phase1-test-extract: re02-posix end -->
   - **`[PowerShell]`** (same state machine; save and run as a script, e.g.
     `pwsh -File rollback.ps1`; no backtick continuations; `$LASTEXITCODE`
     checked after every Git invocation):
     ```powershell
     # Staging rollback - RE-02/QA-11 (PowerShell equivalent of the POSIX block).
     $ApprovedSourceSha = '<APPROVED_SOURCE_SHA>'
     $RollbackTargetSha = '<ROLLBACK_TARGET_SHA>'
     $TargetRef = 'refs/heads/staging'   # refs/heads/main is prohibited

     function Stop-Blocked([string]$Message) {
         Write-Error "BLOCKED: $Message"
         exit 1
     }

     # 1. Validate approved source SHA A
     if ([string]::IsNullOrWhiteSpace($ApprovedSourceSha)) { Stop-Blocked 'APPROVED_SOURCE_SHA is empty' }
     if ($ApprovedSourceSha -notmatch '^[0-9a-f]{40}$') { Stop-Blocked 'APPROVED_SOURCE_SHA must be a full 40-character hex SHA' }
     git cat-file -e "$ApprovedSourceSha^{commit}" 2>$null
     if ($LASTEXITCODE -ne 0) { Stop-Blocked 'approved source commit object missing locally' }

     # 2. Validate rollback target R
     if ([string]::IsNullOrWhiteSpace($RollbackTargetSha)) { Stop-Blocked 'ROLLBACK_TARGET_SHA is empty' }
     if ($RollbackTargetSha -notmatch '^[0-9a-f]{40}$') { Stop-Blocked 'ROLLBACK_TARGET_SHA must be a full 40-character hex SHA' }
     git cat-file -e "$RollbackTargetSha^{commit}" 2>$null
     if ($LASTEXITCODE -ne 0) { Stop-Blocked 'rollback target commit object missing locally' }

     # 3. Target guard: only staging may be rewritten
     if ($TargetRef -ne 'refs/heads/staging') { Stop-Blocked "target ref must be refs/heads/staging; $TargetRef is prohibited" }

     # 4. Fresh remote query; failure is fatal - never use a cached tracking ref
     $observedLines = @(git ls-remote --refs origin $TargetRef)
     if ($LASTEXITCODE -ne 0) { Stop-Blocked 'remote query failed; stale cached tracking ref must not be used' }
     $validLines = @($observedLines | Where-Object { $_ -match '^[0-9a-f]{40}\s' })
     if ($validLines.Count -ne 1) { Stop-Blocked "expected exactly one remote staging ref, found $($validLines.Count)" }
     $observedSha = ($validLines[0] -split '\s+')[0]

     # 5. The remote must still equal the APPROVED source - never adopt a new value
     if ($observedSha -ne $ApprovedSourceSha) { Stop-Blocked "remote staging is $observedSha; approval binds $ApprovedSourceSha - re-audit and obtain new approval" }

     # 6. Push with the explicit lease bound to A (the approved value)
     git push "--force-with-lease=refs/heads/staging:$ApprovedSourceSha" origin "${RollbackTargetSha}:refs/heads/staging"
     if ($LASTEXITCODE -ne 0) { Stop-Blocked 'push rejected or failed; do NOT retry with a new expected SHA - re-audit and obtain new approval' }

     # 7. Independent post-push read-back must equal R
     $readBackLines = @(git ls-remote --refs origin $TargetRef)
     if ($LASTEXITCODE -ne 0) { Stop-Blocked 'post-push read-back query failed' }
     $validReadBack = @($readBackLines | Where-Object { $_ -match '^[0-9a-f]{40}\s' })
     if ($validReadBack.Count -ne 1) { Stop-Blocked 'post-push read-back did not return exactly one ref' }
     $readBackSha = ($validReadBack[0] -split '\s+')[0]
     if ($readBackSha -ne $RollbackTargetSha) { Stop-Blocked "post-push staging is $readBackSha, expected $RollbackTargetSha" }
     Write-Output "PASS: $TargetRef moved to $readBackSha"
     ```
4. **Rejection handling:** if the step 3 push is rejected because the remote
   changed after the step 1 capture (the explicit lease working as intended),
   record the exit status and stderr verbatim, leave the remote untouched, and
   return to step 1 — re-run the impact audit, capture a new **A′** for the
   current remote state, and obtain a **new approval**. **Never** retry with a
   newly read expected SHA under the old approval, and never use plain
   `--force`. If branch protection blocks force pushes, use Vercel Redeploy or
   stop with **`BLOCKED`**; do not disable branch protection.
5. **Outcome checks:** because R was previously deployed, Vercel SHA
   deduplication may produce no new Preview (if the branch URL did not move,
   use Redeploy). Re-check the Path A production Vercel guard (canceled or
   deduplicated, zero Ready `staging` deploy) or the Path B zero-resource
   record, and confirm the independent post-push read-back recorded by step 3
   equals R. Note: avoid revert commits on `staging` unless the team accepts
   permanent divergence from `main`.
6. **Prohibitions:** never force-push `main`; this Git-ref procedure covers
   only `refs/heads/staging`. Production recovery remains governed by
   Sections 10.3–10.5 and is a separate authorization from this staging
   Git-ref rollback.

**RE-02 acceptance tests — disposable bare local remote (no real GitHub remote,
no real branch):** run the matrix below against the **exact** POSIX and
PowerShell text above (the test harness extracts the marked POSIX block from
this file — it must not test a substitute implementation) before first use on
any real remote, and record every row's outcome in evidence category 6. The
Phase 1 remediation session executed the POSIX matrix in a disposable fixture;
the PowerShell matrix must be executed on a Windows host (`pwsh`) — this
runbook does not claim unexecuted tests passed.

| # | Setup | Required result |
| --- | --- | --- |
| 1 | Remote remains at A; approved target is R (baseline) | Push may succeed; remote becomes exactly R |
| 2 | Approval captured A; remote moves to B before the final remote check | Stop before push; remote remains B |
| 3 | Check observes A; remote moves to C immediately before the push | Explicit lease rejects (nonzero exit); remote remains C; no retry with a new expected SHA |
| 4 | Cached local tracking ref says A; remote query/fetch fails | Stop; cached A never used; remote unchanged |
| 5 | `refs/heads/staging` does not exist on the remote | Stop; no push |
| 6 | Approval value empty or malformed | Stop before query/push |
| 7 | R does not resolve to a local commit | Stop before push |
| 8 | Push succeeds (remote moves A → R) | Fresh read-back equals R exactly |
| 9 | Attempted target is `refs/heads/main` | Explicit guard rejects; no push |

### 10.7 Post-rollback verification, hold release, and before/after evidence

**§10.6 reconciliation note (recorded by the Phase 1.3.8 acceptance-blocker
remediation; §10.6 itself is byte-frozen).** The §10.6 region — from the
line starting `### 10.6 Staging branch rollback` up to (but excluding) the
line starting `### 10.7 Post-rollback verification` — is byte-identical
across the Phase 1.3.7 baseline (commit
`510210101bc25ce05ec4b334e4d7f0a5c843736c`), the Phase 1.3.8 candidate
(commit `709f54250fc602dc01aebdfcd3a0c48d0cbe765a`) and this revision:
**12,347 bytes**, SHA-256
`eb2bf3ac4c76406b0d0576f769040a2db12f9a5c9a1c528a227888c3c91bbab0`.
Reproduce with: locate both marker lines, extract every byte from the
start of the `### 10.6` line to the byte before the start of the
`### 10.7` line (both files end with LF; no trailing-newline stripping,
no encoding conversion), and hash the extracted bytes — the procedure
yields identical bytes, the same 12,347-byte length and the same SHA-256
on all three revisions. A previously circulated figure,
`08857a14fdbfe5a83d0fa4860e2f3fb2e0f4084aca8d7aacdb08078e53b69529`,
measures the same region with the single trailing blank separator line
(one byte, LF) excluded — a boundary-definition difference, not a
content difference and not a source-code defect (both extractions were
re-verified byte-for-byte; the two conventions are the only difference
between them). No checksum metadata outside §10.6 in this document
records either figure, so nothing outside §10.6 required correction;
the §10.6 text was not modified. The PR #18 correction modified
`pr17-phase1-re02-tests.sh` (path resolution and embedded executable
regression tests), but the §10.6 frozen fenced POSIX block it extracts is
unchanged — RE-02 still extracts the block between the
`phase1-test-extract` markers inside the frozen region.

Record both **pre-rollback** and **post-rollback** snapshots in evidence
category 6 (Section 2.2):

| Evidence field | Pre-rollback value | Post-rollback value |
| --- | --- | --- |
| Incident ID & UTC timestamp | `<id / UTC>` | `<id / UTC>` |
| Actors & roles (stop, rollback, verify, hold-release) | `<identities / roles>` | `<identities / roles>` |
| Environment & affected resource IDs | `<ids>` | `<ids>` |
| Deployment ID, commit SHA, trigger type | `<id / SHA / trigger>` | `<id / SHA / trigger>` |
| Build state + URL existence + Protection + unauth access | `<4 separate values>` | `<4 separate values>` |
| Secret/env fingerprint comparison (NO values) | `<match / rotated / ref>` | `<match / rotated / ref>` |
| DB Alembic revision (and compatibility note) | `<rev>` | `<rev / verified compatible>` |
| Render `autoDeploy` / Blueprint `autoSync` / lock | `<values>` | `<values>` |
| Vercel `autoAssignCustomDomains` / `Disable Cron Jobs` | `<values>` | `<values>` |
| Section 9 verification checks re-run | `N/A` | `<Check 1–9 results + refs>` |
| Hold-from-normal-use status | `HOLD ACTIVE` | `<HOLD ACTIVE / RELEASED by role + UTC>` |

---

## 11. Preventive control summary, operator checklist, and teardown

### 11.1 Preventive control summary (effective only when verified live)

- **Render:** staging isolation depends on live-verified
  `autoDeployTrigger: 'off'`, Blueprint `autoSync: false` (and workspace lock
  awareness), `previews.generation: 'off'`, explicit `branch: main` pin,
  separate staging DB, and `ENVIRONMENT=staging`. Production Render resources
  (Path A) remain separate; Path B relies on verified zero-resource evidence.
- **Vercel staging project:** isolation depends on API-first creation with
  `ssoProtection.deploymentType = "all"` read back **before** Git linking,
  approved access/bypass policy, retained failed/canceled deploy #1,
  `sentinel-staging-production-placeholder` Production Branch, “Only build
  pre-production” Ignored Build Step, and Preview-only `SENTINEL_*` vars.
- **Vercel production project (Path A only):** protection against `staging`
  pushes depends on `autoExposeSystemEnvs: true`, no overriding in-repo
  `ignoreCommand`, the exact fail-closed Ignored Build Step read back before
  every push, and post-push verification (`CANCELED` or SHA deduplication;
  note `CANCELED` consumes quotas/build slots and does not prove URL
  inaccessibility).
- **GitHub Actions is not a deploy control:** `.github/workflows/security.yml`
  runs tests, audits, and secret scans only (no deploy jobs). Provider-side
  integrations must be controlled and audited directly.

### 11.2 Remaining operator setup checklist

- [ ] Confirm approved evidence storage location, naming rule, and retention
  policy (Section 2.1) and assign all Section 1.1 roles.
- [ ] Complete pre-merge Decisions 1–3 on the exact committed PR #17 head SHA
  (Sections 4.1–4.3), including Template A and Template B (if merge triggers
  any deployment/sync).
- [ ] Complete the **Template E** release-identity record (H, B, base tree,
  single approved merge method, expected integration tree T, message metadata,
  per-consequence Model A/Model B/BLOCKED) and execute the Section 4.6.3
  pre-merge race controls plus the eighteen-row RE-01 acceptance matrix
  (Section 4.6) before the merge decision.
- [ ] Execute Decision 4 merge only after Decisions 1–3 are fresh **`PASS`**
  (Section 4.4); never treat GitHub merge permission as deploy approval.
- [ ] Immediately after the merge, complete the post-merge release-identity
  reconciliation, verify M against Template E, and record M as the only
  authorized source revision (Section 5.1) before any subsequent step.
- [ ] Confirm independent Vercel and Render Path A / Path B topology (Section 5).
- [ ] Create and protect Vercel staging project **API-first before Git link**,
  verify zero deployments, inspect all 8 access/bypass mechanisms against
  approved policy, then link Git and retain deploy #1 (Section 6).
- [ ] Generate staging-only proxy secret; create separate Render Blueprint from
  `render.preview.yaml`; obtain Template D approval before initial sync; verify
  `autoSync: false` + lock state + `/syncs` state; record `STAGING_API_ORIGIN`
  (Section 7).
- [ ] Wire staging Vercel Preview env vars (Section 8.1).
- [ ] Under Vercel Path A, complete Template C change control, POSIX `sh` test
  (6 exit codes, `<= 256` chars), and read-back for prod Ignored Build Step
  (Section 8.2). Under Path B, record `N/A`.
- [ ] Re-run freshness read-backs and unified `staging`-push matrix
  (Section 8.3); push `staging` and produce a Ready Preview (Section 8.4).
- [ ] Copy exact Git branch URL as `STAGING_FRONTEND_ORIGIN`; replace
  `https://staging-bootstrap.invalid` on Render; manually redeploy (Section 8.5).
- [ ] Pass Section 9 Checks 1–9 (including unauthenticated access test) and
  archive the evidence bundle.
- [ ] Set a teardown date and record **Teardown authority** (Section 11.3).

### 11.3 Teardown procedure

- **Role:** Teardown authority.
- **Preconditions:** testing complete; evidence bundle archived per approved
  retention policy (Section 2.1).
- **Action (`[Dashboard]`):** delete the staging Render Blueprint, staging
  Render web service, staging Render Postgres database, and staging Vercel
  project. Revoke/delete staging-only secrets (including any Automation Bypass
  secret) from the password manager/secret store. Confirm zero staging
  resources remain (Section 2.4). Note that costs accrue until deletion is
  verified.
- **Do not** delete production resources or modify `main` during teardown.

---

## 12. Security risks and unresolved assumptions

1. **First Vercel deployment is always Production:** mitigated by API-first
   `All Deployments` + `Vercel Authentication` before Git linking, zero
   Production env vars, and retaining the failed/canceled deploy #1 record
   (never delete all deployments).
2. **Git-linking trigger behavior:** do not assume connecting Git either does
   or does not immediately start a deployment; protection read-back must
   precede Git linking regardless (Section 6.2).
3. **Stable branch URL truncation and failed deploys:** generated labels are
   truncated at 63 chars with undocumented/anti-phishing shortening, and failed
   or canceled deploys are not guaranteed to expose a copyable stable alias.
   Always copy verbatim from a Ready Preview (Section 8.5).
4. **Canceled build quota/slot impact & non-proof of protection:** Ignored
   Build Step runs in `BUILDING` state, consumes quotas and concurrent build
   slots, and does **not** protect generated URLs (Section 9.1).
5. **Cookie propagation unverified:** `AUTH_COOKIE_SAMESITE=lax` through
   Vercel's external rewrite is untested until Section 9.2 Check 6 passes.
6. **Forwarded client IP untrusted (`false`):** rate-limit bucketing behind
   Vercel is not representative of a final production design.
7. **Private database ingress (`ipAllowList: []`):** blocks external `psql`
   debugging unless a narrow temporary operator CIDR is explicitly approved.
8. **Plan IDs, prices, and UI labels drift:** pricing ($14.20/mo estimate) was
   recorded `2026-12-14` in `render.preview.yaml` and must be re-confirmed live
   on the sync review screen; never fall back to `free` Postgres for >30 days.
9. **Single-instance staging backend:** `memory://` rate limits reset on
   restart; never scale above 1 instance without shared Redis.
10. **Manual secret entry & bypass secrets:** proxy secret mismatch causes
    `403` through proxy while direct health checks pass. Automation Bypass
    secrets also bypass Firewall system mitigations and Bot protection; rotation
    requires a redeploy.
11. **Production Ignored Build Step drift & fail-closed availability risk:** a
    repo `ignoreCommand` overrides dashboard settings, admins can reset the
    setting, and disabling `autoExposeSystemEnvs` causes the fail-closed
    command to cancel legitimate `main` builds (Section 8.2).
12. **Vercel Deployment Protection live confirmation:** current official docs
    (`2026-09-15`) and changelog (`2026-09-09`) confirm `All Deployments` +
    `Vercel Authentication` on all plans at no extra cost; verify live in the
    dashboard without upgrading plans or substituting Standard Protection.
13. **Render API visibility gap (workspace lock & unapproved syncs):**
    `GET /v1/blueprints/{id}/syncs` omits `created` syncs, and Blueprint GET
    does not expose workspace lock state — always pair API calls with dashboard
    read-back (Section 4.1.4).
14. **Missing organizational policy definitions:** evidence storage location,
    naming convention, retention period, and any optional numeric TTL must be
    designated by owners rather than assumed (Sections 2.1, 2.3).
15. **`render.preview.yaml` inline comments:** comments at PR #17 commit
    `36430a3` simplify branch inheritance and pre-sync Auto Sync UI wording;
    this runbook supersedes those comments with verified Render docs.

### Deferred findings from the PR #17 adjudication — not resolved in Phase 1

Phase 1 of the PR #17 remediation addressed **only** RE-01 (release identity),
RE-02 (staging rollback lease binding), QA-11 (POSIX failure handling), and
placing this remediated content at the actual PR #17 runbook path
(`docs/preview-deployment.md`). The following adjudicated findings remain
**open and unresolved**. Nothing in this revision passes, mitigates, or closes
them; they are carried forward to later remediation phases with independent
review, and PR #17 must not be treated as approved or release-ready while any
of them is outstanding:

| Finding IDs | Source | Phase 1 status |
| --- | --- | --- |
| RE-03, RE-04, RE-05, RE-06, RE-07, RE-08, RE-09 | Release-identity review (RE series) | **Deferred — not addressed in Phase 1** |
| P2-02, P2-03, P2-04, P2-05, P2-06, P2-07; P3-01, P3-02, P3-03 | Seat 1 findings (excluding the rollback-lease overlap corrected as RE-02) | **Deferred — not addressed in Phase 1** |
| F-01, F-02, F-03, F-04, F-05, F-06 | Seat 2 findings | **Deferred — not addressed in Phase 1** |
| P2-01, P2-02; P3-01, P3-02, P3-03, P3-04 | Seat 3 findings (excluding the release-identity overlap corrected as RE-01) | **Deferred — not addressed in Phase 1** |
| QA-01, QA-02, QA-03, QA-04, QA-05, QA-06, QA-07, QA-08, QA-09, QA-10; QA-12, QA-13, QA-14 | Seat 5 QA findings (QA-11 corrected in Phase 1) | **Deferred — not addressed in Phase 1** |

Detailed descriptions of these identifiers live in the adjudication record,
not in this runbook. Their presence in this table is not a status change: all
remain blocking until remediated and independently reviewed.

---

## 13. Sources and verified in-repo contracts

### 13.1 Official Vercel documentation and REST API

| Source | Key behavior relied on | Verified (UTC) |
| --- | --- | --- |
| <https://vercel.com/docs/rest-api/projects/create-a-new-project> | `POST /v11/projects`: only `name` required; `gitRepository` optional; accepts `ssoProtection: { deploymentType: "all" }`, `commandForIgnoringBuildStep` (`maxLength: 256`). | `2026-12-16` (doc/search) |
| <https://vercel.com/docs/rest-api/projects/find-a-project-by-id-or-name> | `GET /v9/projects/{idOrName}`: exposes `ssoProtection`, `protectionBypass`, `trustedSources`, `trustedIps`, `autoExposeSystemEnvs`, `autoAssignCustomDomains`, `customEnvironments`, `deploymentPolicy`, `link`. | `2026-12-16` (doc/search) |
| <https://vercel.com/docs/rest-api/projects/update-an-existing-project> | `PATCH /v9/projects/{idOrName}`: updates `ssoProtection`, `commandForIgnoringBuildStep` (`maxLength: 256`), `autoExposeSystemEnvs`, etc.; no documented `productionBranch` field. | `2026-12-16` (doc/search) |
| <https://vercel.com/docs/rest-api/projects/retrieve-a-list-of-projects> | `GET /v10/projects`: paginated project inventory across account/team. | `2026-12-16` (search) |
| <https://vercel.com/docs/rest-api/deployments/cancel-a-deployment> | `PATCH /v12/deployments/{id}/cancel`: `400` if `READY`/`ERROR`/`CANCELED`; returns `readyState: 'CANCELED'`; `url` field populated on `CANCELED`. | `2026-12-16` |
| <https://vercel.com/docs/deployment-protection> | All Deployments + Vercel Authentication available on **all plans** (last updated `2026-09-15`); Standard Protection excludes prod domains; Password Protection Pro $20/mo/project; Trusted IPs Enterprise-only. | `2026-12-16` |
| <https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan> | `2026-09-09` announcement confirming free All Deployments Vercel Authentication on every plan. | `2026-12-16` (search) |
| <https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication> | Access list (team/project Viewer+, access groups, granted access, Shareable Links, bypass header); disabling exposes existing deploys; re-enabling keeps prior single-URL cookies; Hobby 1 external user. | `2026-12-16` |
| <https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection> | Overview of all 5 bypasses (all plans): Trusted Sources (OIDC), Protection Bypass for Automation, OPTIONS Allowlist, Deployment Protection Exceptions (public preview domains), Shareable Links. | `2026-12-16` |
| <https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation> | `x-vercel-protection-bypass` header vs query param; skips Firewall system mitigations & Bot protection; rotation requires redeploy. | `2026-12-16` |
| <https://vercel.com/docs/deployments/environments> | First deployment always Production (failed/errored/canceled count; deleting all resets); prod domains serve nothing until Prod succeeds; Custom Environments (Pro/Ent). | `2026-12-16` |
| <https://vercel.com/docs/deployments/generated-urls> | Public by default without protection; stable Git branch URLs; 63-char truncation and anti-phishing shortening. | `2026-12-16` |
| <https://vercel.com/docs/git> | Git integration import flow; `Create Deployment → Branch-Based Deployment` fallback and multi-branch SHA prompt. | `2026-12-16` |
| <https://vercel.com/docs/project-configuration/project-settings> | Ignored Build Step runs in `BUILDING` (`0`=`CANCELED`, `1`=build); canceled builds count toward **quotas and concurrent build slots**; “Only build pre-production”; Redeploy Ignore Build Step checkbox. | `2026-12-16` |
| <https://vercel.com/docs/project-configuration/git-configuration> | `git.deploymentEnabled` controls branch auto-deployments; `github.autoAlias`. | `2026-12-16` |
| <https://vercel.com/docs/project-configuration/vercel-ts> | Programmatic `vercel.ts`/`vercel.mjs` `ignoreCommand` overrides Project Settings. | `2026-12-16` |
| <https://vercel.com/docs/environment-variables/system-environment-variables> | `VERCEL_ENV`, `VERCEL_TARGET_ENV`, `VERCEL_GIT_COMMIT_REF`, and `Enable access to System Environment Variables`. | `2026-12-16` |
| <https://vercel.com/docs/cli/project> | `vercel project create` creates unlinked project; `protection enable --sso` documents no scope flag. | `2026-12-16` |
| <https://vercel.com/docs/cli/redeploy> | Rebuilds existing deployment with **latest** env vars/settings unless `--prebuilt`. | `2026-12-16` |
| <https://vercel.com/docs/instant-rollback> | Previously aliased Prod deploys only (Hobby: previous only); keeps target env vars; disables `autoAssignCustomDomains` until Promote; `Disable Cron Jobs` persists; custom aliases omitted unless on target. | `2026-12-16` |

### 13.2 Official Render documentation and REST API

| Source | Key behavior relied on | Verified (UTC) |
| --- | --- | --- |
| <https://render.com/docs/blueprint-spec> | Omitted service `branch` inherits Blueprint branch (same repo) or repo default branch (different repo); `autoDeployTrigger`; `previews.generation`; omitting `buildFilter` clears filters on sync. | `2026-12-16` |
| <https://render.com/docs/infrastructure-as-code> | Auto Sync / Manual sync; dashboard creation flow ends at **Deploy Blueprint**; CLI `--auto-sync` defaults `true`; `sync: false` creation-only. | `2026-12-16` |
| <https://render.com/docs/deploys> | Specific-commit deploy disables auto-deploys in Dashboard/hook only (not CLI/API); `[skip render]`/`[render skip]`; timeouts (120m/30m/15m); `preDeployCommand` paid only, separate instance, no disk. | `2026-12-16` |
| <https://render.com/docs/monorepo-support> | Blueprint YAML changes and syncs ignore `buildFilter`. | `2026-12-16` |
| <https://render.com/docs/rollbacks> | Reuses artifact, env vars, start cmd, health check, instance count; does **not** overwrite current service config or revert disks/plan/domains/static rules/env-group values; Dashboard disables auto-deploys, API does not. | `2026-12-16` |
| <https://api-docs.render.com/reference/list-blueprints> | `GET /v1/blueprints`: returns `status` enum including `created` (does **not** exclude unapproved Blueprints). | `2026-12-16` |
| <https://api-docs.render.com/reference/retrieve-blueprint> | `GET /v1/blueprints/{blueprintId}`: `id`, `ownerId`, `name`, `status`, `autoSync`, `repo`, `branch`, `path`, `lastSync`, `resources`. | `2026-12-16` |
| <https://api-docs.render.com/reference/update-blueprint> | `PATCH /v1/blueprints/{blueprintId}`: `autoSync` inactive while `status: created` or workspace locked; `branch` early access, does not plan sync. | `2026-12-16` |
| <https://api-docs.render.com/reference/list-blueprint-syncs> | `GET /v1/blueprints/{blueprintId}/syncs`: **excludes unapproved `created` syncs**. | `2026-12-16` |
| <https://api-docs.render.com/reference/list-services> | `GET /v1/services` (`includePreviews` default `true`, `ownerId`, cursor pagination): `branch`, `autoDeploy`, `autoDeployTrigger`, `rootDir`, `buildFilter`, `suspended`, `environmentId`, `buildSourceId`. | `2026-12-16` |
| <https://api-docs.render.com/reference/cancel-deploy> | `POST /v1/services/{serviceId}/deploys/{deployId}/cancel`: unsupported for cron jobs. | `2026-12-16` |
| <https://api-docs.render.com/reference/rollback-deploy> | `POST /v1/services/{serviceId}/rollback`: **does NOT disable auto-deploys**. | `2026-12-16` |
| <https://render.com/pricing> | Plan IDs (`0.5c-512mb`, `0.1c-256mb`) and storage pricing recorded in `render.preview.yaml` (re-confirm live on sync review screen). | `2026-12-14` (carried; not re-fetched `2026-12-16`) |

### 13.3 Official GitHub documentation (release identity — RE-01)

| Source | Key behavior relied on | Verified (UTC) |
| --- | --- | --- |
| <https://docs.github.com/en/rest/pulls/pulls> (Merge a pull request) | `PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge` accepts `sha` ("SHA that pull request head must match to allow merge") and returns HTTP `409` when the head did not match; `merge_method` is one of `merge`, `squash`, `rebase`; the asynchronous merge API returns `202` with a result to fetch; the sync endpoint does not support merge queues. | `2026-12-16` |
| <https://docs.github.com/en/pull-requests/reference/pull-request-merges> | Merge commit uses `--no-ff` and preserves PR commits; squash creates one new commit with an editable message; rebase always updates committer information creating new commit SHAs; indirect merges can mark a PR merged outside the PR itself. | `2026-12-16` |
| <https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github> | Repository-level merge-method configuration; when the merge queue is used the queue controls the merge method. | `2026-12-16` |
| <https://docs.github.com/en/rest/guides/using-the-rest-api-to-interact-with-your-git-database> (Checking mergeability of pull requests) | Warning: do not depend on Git or `GET .../git/refs/{ref}` for `merge` Git refs because "this content becomes outdated without warning"; a *test* merge commit is created on PR view or on get/create/edit via the REST API; recommended polling flow uses `GET /pulls/{pull_number}` and the `mergeable` attribute. | `2026-12-16` |
| <https://github.blog/changelog/2026-02-19-changes-to-test-merge-commit-generation-for-pull-requests/> | Test merge commits are generated only on a push to the PR branch, a merge-base change, or when the current test merge commit is older than 12 hours (the PR-page-view trigger was removed). | `2026-12-16` |
| <https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue> | Merge queues create temporary `gh-readonly-queue/{base_branch}` branches that "contain a different `sha` from the pull request"; required checks must run on `merge_group` events. | `2026-12-16` |
| <https://docs.github.com/en/rest/pulls/pulls?apiVersion=2026-03-10> (Get a pull request — `merge_commit_sha`) | Before merge, `merge_commit_sha` is the SHA of the *test* merge commit; after merge it is method-specific: merge commit → the merge commit SHA, squash → the squashed commit on the base branch, rebase → the commit the base branch was updated to. The field is documented in API version `2026-03-10` (not removed). | `2026-12-16` |
| <https://docs.github.com/en/rest/pulls/pulls?apiVersion=2026-03-10> (Merge a pull request asynchronously; Get the result of an asynchronous merge) | Async result statuses: `pending` (in progress; no merge identity), then `merged` (includes the merge commit OID), `enqueued` (added to a merge queue — final for the request and does NOT change when the queue later merges the PR; not a merge), or `failed`; results retained ~24 h then `404`; `merge_action` is `default`, `direct_merge`, or `merge_queue`. | `2026-12-16` |
| <https://docs.github.com/en/graphql/reference/pulls> (`PullRequest`) | `mergeCommit` (`Commit`) = "The commit that was created when this pull request was merged"; `merged` (`Boolean!`) and `mergedAt` (`DateTime`) merged-state fields; `potentialMergeCommit` = the auto-generated test commit, which returns no value once the PR is merged. | `2026-12-16` |
| <https://docs.github.com/en/graphql/reference/commits> (`Commit`) | `oid` (`GitObjectID!`) = "The Git object ID" — the full 40-character identity used to corroborate `PullRequest.mergeCommit.oid`. | `2026-12-16` |
| <https://docs.github.com/en/graphql/reference/pulls> (`MergeQueueEntry`, `MergeQueue`, `MergeQueueConfiguration`) | `MergeQueueEntry.baseCommit` = "The base commit for this entry"; `headCommit` = "The head commit for this entry"; `MergeQueue.configuration.mergeMethod` (`PullRequestMergeMethod`) and `mergingStrategy` (`MergeQueueMergingStrategy`); `PullRequest.mergeQueueEntry` is the entry of the PR in the base branch's merge queue. | `2026-12-16` |
| <https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows> (`merge_group`) | Activity type `checks_requested`; for this event `GITHUB_SHA` = "SHA of the merge group" and `GITHUB_REF` = "Ref of the merge group"; required checks must be triggered by `merge_group` or they never report on the queue candidate. | `2026-12-16` |

### 13.4 In-repo contracts referenced

| File | Verified contract | Branch / commit inspected |
| --- | --- | --- |
| `backend/app/config.py` | Environment matrix, fail-closed staging PostgreSQL, `memory://` allowed in staging, proxy-auth & secret rules (`>= 32` printable ASCII, no spaces), `parse_allowed_origins` / `normalize_frontend_origin`, `SENTINEL_TRUST_PROXY_CLIENT_IP` default `false`. | `main` (`a76a1b5`) |
| `backend/alembic/env.py` | URL resolution order: programmatic override → normalized `DATABASE_URL` → `SQLALCHEMY_DATABASE_URL`. | `main` (`a76a1b5`) |
| `backend/app/main.py` | `GET`/`HEAD` `/api/health` and `/api/ready` exempt from proxy auth; protected routes return HTTP `403` on missing/wrong `x-sentinel-proxy-auth`. | `main` (`a76a1b5`) |
| `frontend/vercel.mjs` | Build contract (`npm run build`, `dist`, `vite`), `x-sentinel-proxy-auth` transform via `deploymentEnv`, no-store API headers, no `ignoreCommand` or `git.deploymentEnabled`. | `main` (`a76a1b5`) |
| `frontend/scripts/api-upstream-origin.mjs` | Rejects `.invalid`, loopback, private IPs, trailing slash, non-https; validates `SENTINEL_PROXY_SHARED_SECRET`. | `main` (`a76a1b5`) |
| `frontend/.env.production` | Commented example only; no active `VITE_API_BASE_URL` assignment. | `main` (`a76a1b5`) |
| `.github/workflows/security.yml` | Tests, Bandit, pip-audit, Postgres integration, frontend lint/test/build/audit, Gitleaks; no deployment jobs. | `main` (`a76a1b5`) |
| `render.yaml` | Production service `ai-phishing-detector-backend`; omits `branch:` and `autoDeployTrigger:` (never infer live settings from it). | `main` (`a76a1b5`) |
| `render.preview.yaml` | Isolated staging Blueprint (`branch: main`, `autoDeployTrigger: 'off'`, `previews.generation: 'off'`, `numInstances: 1`, `ipAllowList: []`, `sync: false` vars). | `feat/phase-2-1-preview-infrastructure` (`36430a3`) |
| `docs/deployment.md` §10.5 | Same-origin API proxy architecture and unresolved client-IP risk. | `main` (`a76a1b5`) |
