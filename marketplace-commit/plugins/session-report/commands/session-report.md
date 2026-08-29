---
description: Turn this project's Claude Code session into a Markdown work-log (files touched, commands run, tools invoked, duration)
argument-hint: "[--list] [--session <id>] [--out <file>]"
allowed-tools: Bash(npx claude-code-session-report:*)
---

Run this command in the project directory, passing through the user's arguments:

```
npx --yes claude-code-session-report $ARGUMENTS
```

Then show the user its output verbatim. It is already Markdown; do not summarise,
reformat, or rewrite it. If `--out` was passed, the tool wrote a file instead of
printing a report — say which file, and do not read it back unless asked.

What it does: reads the line-delimited JSON transcript Claude Code itself wrote
for this working directory under `~/.claude/projects/`, and renders a work-log —
files touched, commands run, tools invoked, duration. It reads local files only.
No network call, no model call, nothing leaves the machine.

Requires **Node 18 or newer**. `npx` downloads `claude-code-session-report` from
the npm registry the first time it runs; that download is the only network access
involved.

If it fails, the two likely reasons are worth checking before anything else:

- `node`/`npx` not installed, or Node older than 18 — the tool cannot run at all.
- no transcript for this directory — that is what "no sessions found" means.
  Sessions are stored per working directory, so run this from the project you
  were working in, or pass `--project <path>`.

Useful arguments to pass through: `--list` (this project's sessions, newest
first), `--session <id-or-prefix>` (an older session), `--project <path>`
(a different project), `--out <file>` (write to a file instead of printing).

One caution worth passing on before the user shares a report: it contains shell
commands verbatim, so a command that carried a token has that token in the
report. Nothing is redacted for them.
