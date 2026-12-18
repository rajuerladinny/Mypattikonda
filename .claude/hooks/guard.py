#!/usr/bin/env python3
"""PreToolUse guard for Bash: blocks the mistakes this repo keeps paying for (exit 2 = block, stderr goes to Claude)."""
import json, re, subprocess, sys

cmd = (json.load(sys.stdin).get("tool_input") or {}).get("command", "")

def block(msg):
    print(msg, file=sys.stderr); sys.exit(2)

if re.search(r"\bgit\s+push\b.*(--force\b|--force-with-lease|\s-f\b)", cmd):
    block("Force-push is not allowed in this repo. Push a new branch claude/<topic>-<time> instead.")
if re.search(r"\bnpx\s+(?!--no-install)\S", cmd):
    block("Use `npx --no-install …` (no package downloads here).")
if re.search(r"\bgit\s+commit\b", cmd):
    if "Co-Authored-By" in cmd or "Claude-Session" in cmd:
        block("The owner asked for no Claude attribution trailers in commits.")
    staged = subprocess.run(["git", "diff", "--cached", "--name-only"], capture_output=True, text=True).stdout.split()
    bad = [f for f in staged if f.endswith(".pyc") or f.startswith("frontend/test-results/")]
    if bad and "git add" not in cmd:
        block("Staged files that must not be committed: " + ", ".join(bad[:5]) +
              "\nRun: git checkout -- scripts/__pycache__; rm -rf frontend/test-results; git reset -q " + " ".join(bad[:5]))
sys.exit(0)
