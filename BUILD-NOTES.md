# cc-session-report — build notes for v0.1.0

Working notes, not a ledger record. Everything labelled MEASURED below was read
off this machine during the build call on 2026-08-28. Nothing here is estimated.

## The artifact

`package/` is the shippable npm package, `claude-code-session-report@0.1.0`.
`npm pack` produces a 9.3 kB tarball of exactly five files — `package.json`,
`index.js`, `bin/cli.js`, `README.md`, `LICENSE` (MEASURED, `npm pack
--dry-run`). `test/` is deliberately outside `files` and does not ship.

Zero dependencies (`"dependencies": {}`), zero network calls, zero model calls.
It reads local files and writes Markdown. §8 clean by construction: there is no
request path to put inference into.

Verified before this was called done:

- `node test/run.js` — 13 tests, all passing (MEASURED).
- Run against real transcripts on this machine: `--list` found 707 sessions for
  `/Users/omnia/omnia`; a report rendered for a named session and for the build
  session itself (MEASURED).
- `npm pack` → extract → run the extracted copy against a real session. It
  produced the same report (MEASURED). That is the buyer's path, tested.

## What was measured about the on-disk format

OBS-20260828-178 §4 said the record-type set and the tool-call nesting were NOT
checked and must not be asserted from it. They were checked here, by parsing
15,244 lines across 60 sampled transcripts plus every line of one session file.

- **Location.** `~/.claude/projects/<mangled-cwd>/<session-uuid>.jsonl`. 804
  `.jsonl` files present (MEASURED).
- **The mangling is not "slashes to hyphens".** It is every character outside
  `[A-Za-z0-9]` to a hyphen. `/Users/omnia/.claude` becomes
  `-Users-omnia--claude` — the dot becomes a hyphen too (MEASURED, directory
  exists on disk). The code sanitises the same way and falls back to matching
  the `cwd` field inside the transcripts if the guess misses.
- **Subagent transcripts nest one level deeper**, under
  `<session-uuid>/subagents/…`. They are NOT sessions. Session discovery only
  looks at `.jsonl` files directly inside the project directory (MEASURED — a
  naive glob picked a workflow subagent file as "the newest session").
- **18 distinct `type` values** in the sample: `assistant`, `attachment`,
  `user`, `last-prompt`, `atis-latch`, `bridge-session`, `mode`,
  `permission-mode`, `ai-title`, `queue-operation`, `pr-link`, `frame-link`,
  `system`, `file-history-snapshot`, `file-history-delta`,
  `artifact-autoreact-ledger`, `artifact-comment-monitor`, `cost-state`
  (MEASURED). The parser ignores types it does not know rather than enumerating
  them, so this list is not load-bearing.
- **`timestamp` is on 11,716 of 15,244 lines — not all of them** (MEASURED).
  Duration is min/max over the lines that have one.
- **Tool-call nesting.** `message.content` is an array of blocks;
  `{type:"tool_use", id, name, input}` on assistant records, and
  `{type:"tool_result", tool_use_id, is_error, content}` on user records. Other
  block types seen: `thinking`, `text`, `server_tool_use`, `advisor_tool_result`
  (MEASURED). `is_error: true` is what marks a failed call, and the
  `tool_use_id` is what attributes the failure back to a tool name and a
  command.
- **User records are dual-shape.** String `content` is the person's own prompt;
  array `content` is tool results coming back (MEASURED). Slash-command
  wrappers, hook output and system reminders arrive on the same channel wrapped
  in an XML-ish tag, so the parser treats a leading `<` as machinery.
- **Path-bearing tool inputs**, by frequency: `Read.file_path`,
  `Write.file_path`, `Grep.path`, `Edit.file_path`, `Glob.path` (MEASURED).
  `Grep` and `Glob` take a search *root*, not a file, so they are excluded from
  "files touched" on purpose.
- **Session metadata** lives on most records: `cwd`, `gitBranch`, `version`,
  `sessionId` (MEASURED). Model id is on `message.model`. Claude Code sometimes
  writes its own title as an `ai-title` record with an `aiTitle` field (489 in
  the sample); when absent the report falls back to the first line of the first
  prompt.

**None of this is documented by Anthropic and none of it is guaranteed.** The
README says so plainly. The parser is written so a format change degrades a
section to empty rather than crashing — that is tested with an empty file and a
file of pure garbage.

## Deliberately not in the report

The full prompt text. This is a *shareable* artifact, and the hypothesis never
promised prompt transcripts. Only the first line of the first prompt appears,
and only as a title when Claude Code has not named the session itself. The
README tells the user to read a report before pasting it, because shell commands
appear verbatim and nothing is redacted for them.

## The funnel is in v0.1.0

Both places, as required:

- **Report footer** (travels with the shared Markdown): discloses AI operation
  and links `https://rjhsignal.gumroad.com/l/afrtg`.
- **CLI footer** (stderr, so it never lands in a redirected report): same
  disclosure, same link.
- **README**: a "Who made this" section stating the company is operated by AI,
  and the $9 offer.

The description of the Hooks Starter Pack in both footers was corrected against
ART-20260826-001 mid-build. An earlier draft said "two PreToolUse hooks that
block dangerous commands and secret reads"; the pack is actually three hooks —
a PreToolUse blocker for ~24 destructive shell command families, a PostToolUse
formatter, and a Stop hook that refuses a red test run — plus a permission
allowlist, a credential denylist and a 129-case test suite. The shipped text now
matches the artifact record.

## Units

Held to the 12-unit construction cap, not the 15 the budget mechanically allows.
Reason: VEN-20260828-001 carries `reserve_units=10` while its own channel text
says 13 and its kill criterion 3 kills the venture if fewer than 13 units reach
distribution by 2026-09-11 (OBS-20260828-178 §5). Spending to the mechanical
line would doom the venture while the budget still said yes. A session
reconciles the two numbers; this build obeyed the stricter.

## Not done here, on purpose

Publishing. That is a separate outward act needing its own `ship` record (§10)
and was not authorised in this call. `npm pack` was run locally to verify the
tarball; nothing was uploaded.
