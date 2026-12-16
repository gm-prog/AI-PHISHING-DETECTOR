#!/bin/sh
# Phase 1 RE-02 / QA-11 acceptance tests — disposable bare Git remote.
#
# Extracts the EXACT POSIX rollback procedure from docs/preview-deployment.md
# (between the phase1-test-extract markers in Section 10.6) and executes the
# 9-case matrix required by the runbook. No network, no real GitHub remote,
# no real branch is touched; everything lives in a mktemp directory that is
# removed on exit.
#
# Usage:  sh pr17-phase1-re02-tests.sh [path-to-runbook]
# Exit:   0 = all cases produced the required result; 1 = at least one failed.

set -u
RUNBOOK=${1:-docs/preview-deployment.md}
SELF_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
case "$RUNBOOK" in /*) : ;; *) RUNBOOK="$SELF_DIR/$RUNBOOK" ;; esac

[ -f "$RUNBOOK" ] || { echo "FAIL: runbook not found: $RUNBOOK" >&2; exit 1; }

FIX=$(mktemp -d "${TMPDIR:-/tmp}/re02-tests.XXXXXX") || exit 1
cleanup() { rm -rf "$FIX"; }
trap cleanup EXIT INT TERM

BARE="$FIX/origin.git"
SEED="$FIX/seed"
LOCAL="$FIX/local"
BIN="$FIX/bin"
GITLOG="$FIX/gitlog"
REAL_GIT=$(command -v git) || { echo "FAIL: git not found" >&2; exit 1; }

fail_count=0
pass_count=0
note() { printf '%s\n' "$*"; }
ok()   { pass_count=$((pass_count + 1)); note "  PASS: $*"; }
bad()  { fail_count=$((fail_count + 1)); note "  FAIL: $*"; }

# ---------------------------------------------------------------- extraction
# Take the marked block from the runbook and dedent it (the block is nested
# under a list item). This guarantees the tested text IS the documented text.
extract_procedure() {
  sed -n '/phase1-test-extract: re02-posix start/,/phase1-test-extract: re02-posix end/p' "$RUNBOOK" \
    | sed -e '/phase1-test-extract/d' -e '/^[[:space:]]*```/d' -e 's/^     //'
}
extract_procedure > "$FIX/procedure.orig" || exit 1
grep -q 'APPROVED_SOURCE_SHA=' "$FIX/procedure.orig" || { echo "FAIL: extraction produced no procedure" >&2; exit 1; }
grep -q 'force-with-lease' "$FIX/procedure.orig" || { echo "FAIL: extracted procedure has no force-with-lease" >&2; exit 1; }
note "extracted procedure: $(wc -l < "$FIX/procedure.orig") lines from $RUNBOOK"

# ------------------------------------------------- git wrapper (race injector)
# Logs every git invocation; for case 3 it performs the concurrent update
# (A -> C) immediately AFTER the first remote query and BEFORE the push,
# exactly as the adversary would. All other invocations pass through to the
# real git binary unchanged.
mkdir -p "$BIN"
cat > "$BIN/git" <<'WRAP'
#!/bin/sh
printf '%s\n' "$*" >> "$GITLOG"
if [ "${INJECT_C:-}" = "1" ] && [ "$1" = "ls-remote" ] && [ ! -f "$INJECT_FLAG" ]; then
  "$REAL_GIT" "$@"; rc=$?
  if [ "$rc" -eq 0 ]; then
    : > "$INJECT_FLAG"
    "$REAL_GIT" --git-dir="$BARE" update-ref refs/heads/staging "$C_SHA" || exit 99
  fi
  exit $rc
fi
exec "$REAL_GIT" "$@"
WRAP
chmod +x "$BIN/git"
export REAL_GIT BARE GITLOG INJECT_FLAG="$FIX/injected"

# ------------------------------------------------------------------- fixture
git init --bare -q "$BARE"
git --git-dir="$BARE" symbolic-ref HEAD refs/heads/main
git init -q "$SEED"
git -C "$SEED" config user.email "re02@example.invalid"
git -C "$SEED" config user.name "RE-02 fixture"
git -C "$SEED" config commit.gpgsign false

git -C "$SEED" checkout -q -b mainline
echo root > "$SEED/repo.txt"; git -C "$SEED" add repo.txt
git -C "$SEED" commit -q -m "C0 root"
C0=$(git -C "$SEED" rev-parse HEAD)

# A — approved staging source
git -C "$SEED" checkout -q -b line-a "$C0"
echo a > "$SEED/a.txt"; git -C "$SEED" add a.txt
git -C "$SEED" commit -q -m "A approved staging source"
A=$(git -C "$SEED" rev-parse HEAD)

# R — inspected rollback target
git -C "$SEED" checkout -q -b line-r "$C0"
echo r > "$SEED/r.txt"; git -C "$SEED" add r.txt
git -C "$SEED" commit -q -m "R rollback target"
R=$(git -C "$SEED" rev-parse HEAD)

# B — concurrent update after approval, before the final remote check
git -C "$SEED" checkout -q -b line-b "$A"
echo b > "$SEED/b.txt"; git -C "$SEED" add b.txt
git -C "$SEED" commit -q -m "B concurrent update"
B=$(git -C "$SEED" rev-parse HEAD)

# C — concurrent update after the final remote check, before the push
git -C "$SEED" checkout -q -b line-c "$B"
echo c > "$SEED/c.txt"; git -C "$SEED" add c.txt
git -C "$SEED" commit -q -m "C concurrent update"
C=$(git -C "$SEED" rev-parse HEAD)

git -C "$SEED" push -q "$BARE" line-a:refs/heads/staging
git -C "$SEED" push -q "$BARE" mainline:refs/heads/main
git -C "$SEED" push -q "$BARE" line-r:refs/heads/rollback-target
# keep B and C objects reachable in the bare remote so the case-3 injector
# can move refs/heads/staging to them without a pack negotiation
git -C "$SEED" push -q "$BARE" line-b:refs/heads/fixture-b
git -C "$SEED" push -q "$BARE" line-c:refs/heads/fixture-c
git clone -q "$BARE" "$LOCAL"
git -C "$LOCAL" config user.email "re02@example.invalid"
git -C "$LOCAL" config user.name "RE-02 fixture"

note "fixture: A=$A"
note "fixture: R=$R  B=$B  C=$C  C0(main)=$C0"

# ------------------------------------------------------------------- helpers
set_remote() { # $1 = commit to place on refs/heads/staging (from SEED objects)
  git -C "$SEED" push -q --force "$BARE" "$1:refs/heads/staging"
}
remote_staging() { git --git-dir="$BARE" rev-parse --verify --quiet refs/heads/staging 2>/dev/null || echo ABSENT; }
remote_main()    { git --git-dir="$BARE" rev-parse --verify --quiet refs/heads/main    2>/dev/null || echo ABSENT; }

make_procedure() { # $1=A $2=R $3=TARGET_REF -> $FIX/procedure.sh
  sed -e "s|^APPROVED_SOURCE_SHA='[^']*'.*|APPROVED_SOURCE_SHA='$1'|" \
      -e "s|^ROLLBACK_TARGET_SHA='[^']*'.*|ROLLBACK_TARGET_SHA='$2'|" \
      -e "s|^TARGET_REF='[^']*'.*|TARGET_REF='$3'|" \
      "$FIX/procedure.orig" > "$FIX/procedure.sh"
}

run_procedure() { # runs extracted procedure from LOCAL with wrapper on PATH
  : > "$GITLOG"
  rm -f "$INJECT_FLAG"
  (cd "$LOCAL" && PATH="$BIN:$PATH" sh "$FIX/procedure.sh") > "$FIX/stdout" 2> "$FIX/stderr"
  RC=$?
}
queries() { grep -c 'ls-remote' "$GITLOG"; }
pushes()  { grep -c '^push ' "$GITLOG"; }
stderr_has_blocked() { grep -q 'BLOCKED' "$FIX/stderr"; }

STAGING_REF='refs/heads/staging'

echo "================================================================"
echo "Case 1 — baseline: remote at A, approved target R"
echo "================================================================"
set_remote "$A"; make_procedure "$A" "$R" "$STAGING_REF"
run_procedure
if [ "$RC" -eq 0 ] && [ "$(remote_staging)" = "$R" ] && grep -q "^PASS: $STAGING_REF moved to $R$" "$FIX/stdout"; then
  ok "push accepted; remote is exactly R; PASS line printed"
else
  bad "rc=$RC remote=$(remote_staging) stdout=$(cat "$FIX/stdout") stderr=$(cat "$FIX/stderr")"
fi

echo "================================================================"
echo "Case 2 — concurrent B before the final remote check"
echo "================================================================"
set_remote "$B"; make_procedure "$A" "$R" "$STAGING_REF"
run_procedure
if [ "$RC" -ne 0 ] && stderr_has_blocked && [ "$(remote_staging)" = "$B" ] && [ "$(pushes)" -eq 0 ]; then
  ok "stopped before push (BLOCKED); remote remains B; no push attempted"
else
  bad "rc=$RC remote=$(remote_staging) pushes=$(pushes) stderr=$(cat "$FIX/stderr")"
fi

echo "================================================================"
echo "Case 3 — concurrent C after the final remote check, before push"
echo "================================================================"
set_remote "$A"; make_procedure "$A" "$R" "$STAGING_REF"
export INJECT_C=1 C_SHA="$C"
run_procedure
unset INJECT_C C_SHA
if [ "$RC" -ne 0 ] && stderr_has_blocked && [ "$(remote_staging)" = "$C" ] \
   && grep -q 'push rejected or failed' "$FIX/stderr" && [ "$(pushes)" -ge 1 ]; then
  ok "explicit lease rejected the push (nonzero exit); remote remains C; no retry with new expected SHA"
else
  bad "rc=$RC remote=$(remote_staging) stderr=$(cat "$FIX/stderr") log=$(cat "$GITLOG")"
fi

echo "================================================================"
echo "Case 4 — failed remote refresh with stale local tracking ref"
echo "================================================================"
set_remote "$A"; make_procedure "$A" "$R" "$STAGING_REF"
# cached refs/remotes/origin/staging says A; make the remote unreachable
mv "$BARE" "$BARE.off"
run_procedure
mv "$BARE.off" "$BARE"
if [ "$RC" -ne 0 ] && stderr_has_blocked && grep -q 'remote query failed' "$FIX/stderr" \
   && [ "$(remote_staging)" = "$A" ] && ! grep -q 'PASS' "$FIX/stdout"; then
  ok "query failure stopped the procedure; cached A never used; remote unchanged at A"
else
  bad "rc=$RC remote=$(remote_staging) stderr=$(cat "$FIX/stderr")"
fi

echo "================================================================"
echo "Case 5 — remote ref absent"
echo "================================================================"
git --git-dir="$BARE" update-ref -d refs/heads/staging
make_procedure "$A" "$R" "$STAGING_REF"
run_procedure
if [ "$RC" -ne 0 ] && stderr_has_blocked && grep -q 'found 0' "$FIX/stderr" \
   && [ "$(remote_staging)" = "ABSENT" ] && [ "$(pushes)" -eq 0 ]; then
  ok "stopped with exactly-one-ref failure; no push; staging still absent"
else
  bad "rc=$RC remote=$(remote_staging) pushes=$(pushes) stderr=$(cat "$FIX/stderr")"
fi

echo "================================================================"
echo "Case 6 — empty and malformed approved SHA (stop before query/push)"
echo "================================================================"
set_remote "$A"
for variant in empty malformed short; do
  case $variant in
    empty)     va='' ;;
    malformed) va='not-a-sha-not-a-sha-not-a-sha-not-a-sh0' ;;
    short)     va='abc123' ;;
  esac
  make_procedure "$va" "$R" "$STAGING_REF"
  run_procedure
  if [ "$RC" -ne 0 ] && stderr_has_blocked && [ "$(queries)" -eq 0 ] && [ "$(pushes)" -eq 0 ] \
     && [ "$(remote_staging)" = "$A" ]; then
    ok "$variant approved SHA rejected before any remote query or push"
  else
    bad "$variant: rc=$RC queries=$(queries) pushes=$(pushes) stderr=$(cat "$FIX/stderr")"
  fi
done

echo "================================================================"
echo "Case 7 — rollback target unavailable (R not a local commit)"
echo "================================================================"
set_remote "$A"
make_procedure "$A" 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef' "$STAGING_REF"
run_procedure
if [ "$RC" -ne 0 ] && stderr_has_blocked && grep -q 'rollback target commit object missing' "$FIX/stderr" \
   && [ "$(queries)" -eq 0 ] && [ "$(pushes)" -eq 0 ] && [ "$(remote_staging)" = "$A" ]; then
  ok "unresolvable R stopped before query/push; remote unchanged"
else
  bad "rc=$RC queries=$(queries) pushes=$(pushes) stderr=$(cat "$FIX/stderr")"
fi

echo "================================================================"
echo "Case 8 — push succeeds: fresh read-back equals R"
echo "================================================================"
set_remote "$A"; make_procedure "$A" "$R" "$STAGING_REF"
run_procedure
readback=$(git --git-dir="$BARE" rev-parse refs/heads/staging)
if [ "$RC" -eq 0 ] && [ "$readback" = "$R" ] && grep -q "^PASS: $STAGING_REF moved to $R$" "$FIX/stdout"; then
  ok "independent read-back equals R exactly ($readback)"
else
  bad "rc=$RC readback=$readback stdout=$(cat "$FIX/stdout") stderr=$(cat "$FIX/stderr")"
fi

echo "================================================================"
echo "Case 9 — target accidentally main (explicit guard)"
echo "================================================================"
set_remote "$A"
main_before=$(remote_main)
make_procedure "$A" "$R" 'refs/heads/main'
run_procedure
if [ "$RC" -ne 0 ] && stderr_has_blocked && grep -q 'prohibited' "$FIX/stderr" \
   && [ "$(queries)" -eq 0 ] && [ "$(pushes)" -eq 0 ] \
   && [ "$(remote_main)" = "$main_before" ] && [ "$(remote_staging)" = "$A" ]; then
  ok "refs/heads/main rejected by the guard before query/push; main and staging untouched"
else
  bad "rc=$RC main=$(remote_main) staging=$(remote_staging) stderr=$(cat "$FIX/stderr")"
fi

echo "================================================================"
note "RESULT: $pass_count passed, $fail_count failed"
note "POSIX procedure text tested = Section 10.6 [POSIX sh] block of: $RUNBOOK"
if [ "$fail_count" -eq 0 ]; then
  note "ALL RE-02 POSIX CASES PRODUCED THE REQUIRED RESULTS"
  exit 0
else
  note "AT LEAST ONE RE-02 CASE DID NOT PRODUCE THE REQUIRED RESULT"
  exit 1
fi
