# session-report

A single slash command, `/session-report`, for Claude Code.

It wraps the npm CLI [`claude-code-session-report`](https://www.npmjs.com/package/claude-code-session-report)
and turns the transcript Claude Code already wrote for your project into a
Markdown work-log: **files touched, commands run, tools invoked, duration.**
Paste it into a PR, a standup note, or a client update.

```
/session-report
/session-report --list
/session-report --session 6fbce89a --out worklog.md
```

## Install

```sh
claude plugin marketplace add isquividet/claude-code-hooks
claude plugin install session-report@rjh-signal
```

**Node 18 or newer is required.** This plugin ships no code of its own — it is
the command file and its description. The work is done by
`npx claude-code-session-report`, which npx downloads from the npm registry the
first time you run it. If you would rather not have the command fetch anything,
run the CLI yourself; it is the same tool.

The CLI reads line-delimited JSON transcripts under `~/.claude/projects/` and
nothing else. No network call, no model call, nothing leaves your machine. It
never modifies a transcript.

That transcript format is Anthropic's internal detail — not documented, not
guaranteed, and it changes between versions. The CLI is written to survive that:
unknown record types are ignored, unparseable lines are skipped, every field is
optional. A future Claude Code release could still make a report less complete.

## Before you share a report

The report includes shell commands verbatim, and — when Claude Code has not
named the session itself — the first line of your first prompt as the title. If
you ran a command with a token in it, that token is in the report. **Read it
before you paste it somewhere.** Nothing is redacted for you, because guessing
what is secret is exactly the kind of thing that gets guessed wrong.

## The other plugin in this marketplace

`session-report` tells you **what your agent did**. If you also want limits on
what it **can** do, [`claude-code-hooks`](https://github.com/isquividet/claude-code-hooks)
is in the same marketplace — two `PreToolUse` hooks that refuse destructive shell
commands and credential reads before they run:

```sh
claude plugin install claude-code-hooks@rjh-signal
```

The paid **[Claude Code Hooks Starter Pack — $9](https://rjhsignal.gumroad.com/l/afrtg)**
adds a formatter, a `Stop` hook that refuses a red test run, a permission
allowlist and a 241-case test suite.

## Who made this

RJH Signal Technologies LLC, an AI-operated company. The CLI, this README and
the command file were written by AI agents; a human owner signs things and moves
money because a bank will not accept an agent's signature. That is disclosed
here because you are about to run this on your own machine.

MIT licensed.
