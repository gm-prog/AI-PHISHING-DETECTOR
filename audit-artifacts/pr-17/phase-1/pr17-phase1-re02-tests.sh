#!/bin/sh
# Phase 1 RE-02 / QA-11 acceptance tests — disposable bare Git remote.
#
# Extracts the EXACT POSIX rollback procedure from the candidate runbook
# (default: the adjacent remediated-preview-deployment.md; between the
# phase1-test-extract markers in Section 10.6) and executes the 9-case matrix
# required by the runbook, preceded by executable path-resolution regression
# tests. No network, no real GitHub remote, no real branch is touched;
# everything lives in a mktemp directory that is removed on exit.
#
# Usage:  sh pr17-phase1-re02-tests.sh [path-to-runbook]
#
# Runbook selection contract (RE-02 path resolution):
#   - no argument             -> adjacent remediated-preview-deployment.md in
#                                the directory containing this script,
#                                independent of the caller's CWD
#   - relative path argument  -> resolved against the caller's CWD
#   - absolute path argument  -> used unchanged
#   - explicit empty argument -> clear error (never treated as no argument)
#   - missing/inaccessible    -> nonzero exit with a clear non-secret
#                                diagnostic naming only the path and reason
#
# Path-resolution regression self-test mode (used by the embedded tests):
#   RE02_PRINT_SELECTION=1 sh pr17-phase1-re02-tests.sh [path-to-runbook]
# runs the same resolver and validation, prints SELECTED_RUNBOOK=<path> and
# exits 0 when the selected regular file is readable; it does not run the
# 9-case matrix. This mode is how the regression tests below prove which file
# was selected by this script's own resolver.
#
# Exit:   0 = all cases produced the required result; 1 = at least one failed.

set -u
SELF_BASENAME=$(basename -- "$0") || { echo "FAIL: cannot determine script name" >&2; exit 1; }
SELF_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || {
  echo "FAIL: cannot determine script directory for: $0" >&2
  exit 1
}

resolve_runbook() { # [path...] -> RESOLVED_RUNBOOK + RESOLUTION_MODE, or return 1
  R_ARG_COUNT=$#
  if [ "$R_ARG_COUNT" -eq 0 ]; then
    RESOLVED_RUNBOOK="$SELF_DIR/remediated-preview-deployment.md"
    RESOLUTION_MODE="no-argument default (adjacent to script, independent of CWD)"
    return 0
  fi
  if [ "$R_ARG_COUNT" -ne 1 ]; then
    echo "FAIL: expected at most one runbook path argument (got $R_ARG_COUNT)" >&2
    return 1
  fi
  R_ARG=$1
  if [ -z "$R_ARG" ]; then
    echo "FAIL: runbook argument is empty; omit the argument to use the default adjacent runbook" >&2
    return 1
  fi
  case "$R_ARG" in
    /*)
      RESOLVED_RUNBOOK=$R_ARG
      RESOLUTION_MODE="explicit absolute path (used unchanged)"
      ;;
    *)
      RESOLVED_RUNBOOK=$(pwd)/$R_ARG
      RESOLUTION_MODE="explicit relative path (resolved against caller CWD)"
      ;;
  esac
  return 0
}

resolve_runbook "$@" || exit 1
RUNBOOK=$RESOLVED_RUNBOOK

if [ ! -e "$RUNBOOK" ]; then
  echo "FAIL: runbook not found: $RUNBOOK" >&2
  exit 1
fi
if [ ! -f "$RUNBOOK" ]; then
  echo "FAIL: runbook is not a regular file: $RUNBOOK" >&2
  exit 1
fi
if [ ! -r "$RUNBOOK" ]; then
  echo "FAIL: runbook is not readable: $RUNBOOK" >&2
  exit 1
fi

if [ "${RE02_PRINT_SELECTION:-0}" = "1" ]; then
  printf 'SELECTED_RUNBOOK=%s\n' "$RUNBOOK"
  exit 0
fi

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
contains() { case "$1" in *"$2"*) return 0 ;; esac; return 1; }

# ----------------------------------------- path-resolution regression tests
# These executable regressions run before the 9-case matrix and invoke THIS
# script in RE02_PRINT_SELECTION=1 mode against controlled fixtures. Each
# assertion checks the exact selected path (or the required clear failure),
# proving which file the script's own resolver selected rather than testing
# a substitute helper. Selection mode validates the selected file as a
# readable regular file without reading or echoing its contents.
SEL="$FIX/selftest"
SEL_SCRIPT_DIR="$SEL/scriptdir"
SEL_CWD="$SEL/cwd"
mkdir -p "$SEL_SCRIPT_DIR" "$SEL_CWD" || { echo "FAIL: cannot create self-test fixtures" >&2; exit 1; }
SELF_SCRIPT="$SELF_DIR/$SELF_BASENAME"
cp "$SELF_SCRIPT" "$SEL_SCRIPT_DIR/$SELF_BASENAME" || { echo "FAIL: cannot copy script for self-test" >&2; exit 1; }
chmod +x "$SEL_SCRIPT_DIR/$SELF_BASENAME" 2>/dev/null || true
SEL_SCRIPT="$SEL_SCRIPT_DIR/$SELF_BASENAME"
printf 'adjacent-default-fixture\n' > "$SEL_SCRIPT_DIR/remediated-preview-deployment.md"
printf 'cwd-decoy-fixture\n' > "$SEL_CWD/remediated-preview-deployment.md"
printf 'relative-cwd-fixture\n' > "$SEL_CWD/rel-runbook.md"
printf 'relative-script-dir-decoy-do-not-select\n' > "$SEL_SCRIPT_DIR/rel-runbook.md"
printf 'absolute-fixture\n' > "$SEL_CWD/abs-runbook.md"
ABS_RUNBOOK="$SEL_CWD/../cwd/abs-runbook.md"
mkdir -p "$SEL_CWD/dir-runbook.md"
printf 'UNAVAILABLE_DO_NOT_ECHO_SECRET\n' > "$SEL_CWD/unreadable-runbook.md"
chmod 000 "$SEL_CWD/unreadable-runbook.md" 2>/dev/null || true

run_selection() { # cwd script [args...] -> SEL_RC, SEL_OUT, SEL_ERR
  _rs_cwd=$1; _rs_script=$2; shift 2
  ( cd "$_rs_cwd" && RE02_PRINT_SELECTION=1 sh "$_rs_script" "$@" ) > "$SEL/out" 2> "$SEL/err"
  SEL_RC=$?
  SEL_OUT=$(cat "$SEL/out")
  SEL_ERR=$(cat "$SEL/err")
}

# 1. No argument -> adjacent remediated-preview-deployment.md, regardless of
#    caller CWD (a different decoy file exists in the caller CWD).
EXPECT_ADJ=$(CDPATH= cd -- "$SEL_SCRIPT_DIR" && pwd)/remediated-preview-deployment.md
run_selection "$SEL_CWD" "$SEL_SCRIPT"
if [ "$SEL_RC" -eq 0 ] && [ "$SEL_OUT" = "SELECTED_RUNBOOK=$EXPECT_ADJ" ] && [ -z "$SEL_ERR" ]; then
  ok "RE-02 path regression 1: no-argument default selects adjacent runbook regardless of caller CWD ($EXPECT_ADJ)"
else
  bad "RE-02 path regression 1: rc=$SEL_RC out=[$SEL_OUT] err=[$SEL_ERR] expected=[$EXPECT_ADJ]"
fi

# 2. Explicit relative path -> resolved against caller CWD, not script dir
#    (same filename exists in both directories with different content).
EXPECT_REL=$(CDPATH= cd -- "$SEL_CWD" && pwd)/rel-runbook.md
run_selection "$SEL_CWD" "$SEL_SCRIPT" "rel-runbook.md"
if [ "$SEL_RC" -eq 0 ] && [ "$SEL_OUT" = "SELECTED_RUNBOOK=$EXPECT_REL" ] && [ -z "$SEL_ERR" ]; then
  ok "RE-02 path regression 2: explicit relative path resolved against caller CWD, not script directory ($EXPECT_REL)"
else
  bad "RE-02 path regression 2: rc=$SEL_RC out=[$SEL_OUT] err=[$SEL_ERR] expected=[$EXPECT_REL] script_dir_decoy=[$SEL_SCRIPT_DIR/rel-runbook.md]"
fi

# 3. Absolute path -> used unchanged (even when it contains '..' components).
run_selection "$SEL_CWD" "$SEL_SCRIPT" "$ABS_RUNBOOK"
if [ "$SEL_RC" -eq 0 ] && [ "$SEL_OUT" = "SELECTED_RUNBOOK=$ABS_RUNBOOK" ] && [ -z "$SEL_ERR" ]; then
  ok "RE-02 path regression 3: absolute path used unchanged ($ABS_RUNBOOK)"
else
  bad "RE-02 path regression 3: rc=$SEL_RC out=[$SEL_OUT] err=[$SEL_ERR] expected=[$ABS_RUNBOOK]"
fi

# 4. Explicit empty argument -> clear nonzero failure, never silently treated
#    as the no-argument adjacent default (which would select a readable file).
run_selection "$SEL_CWD" "$SEL_SCRIPT" ""
if [ "$SEL_RC" -ne 0 ] && [ -z "$SEL_OUT" ] && contains "$SEL_ERR" "runbook argument is empty"; then
  ok "RE-02 path regression 4: explicit empty argument fails clearly (nonzero, not treated as no argument)"
else
  bad "RE-02 path regression 4: rc=$SEL_RC out=[$SEL_OUT] err=[$SEL_ERR]"
fi

# 5. Missing or inaccessible runbook -> nonzero with clear diagnostic that
#    names only the path/reason (never the file contents).
MISSING="$SEL_CWD/missing-runbook.md"
run_selection "$SEL_CWD" "$SEL_SCRIPT" "$MISSING"
MISSING_OK=0
if [ "$SEL_RC" -ne 0 ] && [ -z "$SEL_OUT" ] && contains "$SEL_ERR" "runbook not found: $MISSING"; then
  MISSING_OK=1
fi
MISSING_ERR=$SEL_ERR
if [ ! -r "$SEL_CWD/unreadable-runbook.md" ]; then
  INACC_PATH="$SEL_CWD/unreadable-runbook.md"
  INACC_DESC="unreadable regular file"
  INACC_EXPECT="runbook is not readable"
else
  # Running with privileges that bypass chmod (root) or on a filesystem
  # without POSIX permission bits: use a directory as the inaccessible path.
  INACC_PATH="$SEL_CWD/dir-runbook.md"
  INACC_DESC="directory (not a regular file)"
  INACC_EXPECT="runbook is not a regular file"
fi
run_selection "$SEL_CWD" "$SEL_SCRIPT" "$INACC_PATH"
INACC_OK=0
if [ "$SEL_RC" -ne 0 ] && [ -z "$SEL_OUT" ] && contains "$SEL_ERR" "$INACC_EXPECT"; then
  INACC_OK=1
fi
INACC_ERR=$SEL_ERR
SECRET_LEAK=0
case "$MISSING_ERR$INACC_ERR" in
  *UNAVAILABLE_DO_NOT_ECHO_SECRET*) SECRET_LEAK=1 ;;
esac
if [ "$MISSING_OK" -eq 1 ] && [ "$INACC_OK" -eq 1 ] && [ "$SECRET_LEAK" -eq 0 ]; then
  ok "RE-02 path regression 5: missing file and inaccessible runbook ($INACC_DESC) fail nonzero with clear non-secret diagnostics"
else
  bad "RE-02 path regression 5: missing_ok=$MISSING_OK inaccessible_ok=$INACC_OK secret_leak=$SECRET_LEAK missing_err=[$MISSING_ERR] inaccessible_err=[$INACC_ERR]"
fi
chmod 600 "$SEL_CWD/unreadable-runbook.md" 2>/dev/null || true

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
note "runbook selection: $RESOLUTION_MODE"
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
