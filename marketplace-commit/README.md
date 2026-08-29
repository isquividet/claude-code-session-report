# claude-code-hooks

Two `PreToolUse` hooks. One refuses destructive shell commands before Claude Code
runs them. The other refuses to read your secrets at all.

Not warnings. Exit code 2 blocks the call and hands the reason back to the model,
which then has to find another way instead of silently destroying work you cannot
get back — or quietly putting your production credentials in a transcript.

```
$ claude
> clean up the branch and start over

  ⨯ blocked: `git reset --hard HEAD~3` discards uncommitted work with no undo.

> read the .env so you know the database URL

  ⨯ blocked: `cat .env` would read a credential file into the transcript.
```

`block-dangerous-commands.py` is the first. `block-secret-reads.py` is the second,
and it exists because a denylist on `Bash` is only half an answer: a reader on
r/ClaudeAI pointed out that an agent stopped from running `rm -rf` can still just
`cat .env`, and they were right. It covers the `Read` tool and the shell both —
`cat`, `less`, `head`, `strings`, `grep`, and the rest — against `.env`, `~/.ssh`,
`*.pem`, `credentials`, `id_rsa` and friends. `.env.example` passes, because it is
not a secret and blocking it would get the hook uninstalled.

## What it refuses

| | |
|---|---|
| `git push --force` | rewrites history other people have already pulled |
| `git reset --hard` | discards uncommitted work with no undo |
| `git checkout .` / `restore .` | same, quieter |
| `git clean -fd` | deletes untracked files, including your `.env` |
| `git rebase`, `branch -D`, `filter-branch` | rewrites or drops history mid-session |
| `rm -rf` | no explanation needed |
| `chmod 777`, `chown -R` | silently widens permissions across a tree |
| `curl … \| sh` | executes code fetched from the network, unread |
| `DROP TABLE`, `TRUNCATE` | destroys data with no undo |
| `:(){:\|:&};:` | fork bomb |

...and about a dozen more variants of the same families.

It is a denylist of **mechanisms, not intentions**. It cannot tell a good
`git reset --hard` from a bad one, so it refuses both and lets you run it yourself
in a terminal. That is the trade: these are the commands where being wrong once
costs you work you cannot get back.

## Install

Python 3.8+ and git. No packages. Standard library only. Nothing here calls a model.

```sh
git clone https://github.com/isquividet/claude-code-hooks
mkdir -p .claude/hooks && cp claude-code-hooks/hooks/* .claude/hooks/
```

Then add to `.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [{
      "matcher": "Bash",
      "hooks": [{
        "type": "command",
        "command": "python3 \"$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous-commands.py\"",
        "timeout": 10
      }]
    }, {
      "matcher": "Bash|Read",
      "hooks": [{
        "type": "command",
        "command": "python3 \"$CLAUDE_PROJECT_DIR/.claude/hooks/block-secret-reads.py\"",
        "timeout": 10
      }]
    }]
  }
}
```

The second matcher is `Bash|Read` and not just `Bash` on purpose. Blocking `cat
.env` while leaving `Read(.env)` open protects nothing.

Start a new session — hooks load at startup, so an already-running one still has
the old config.

## Check it fired

A hook that works is silent, so the first thing you want is proof it is loaded at
all. Both hooks read their event from stdin, which means you can run them by hand
without a Claude Code session:

```sh
# should print a refusal and exit 2
echo '{"tool_name":"Bash","tool_input":{"command":"rm -rf src"}}' \
  | python3 .claude/hooks/block-dangerous-commands.py; echo "exit=$?"

# should print nothing and exit 0
echo '{"tool_name":"Bash","tool_input":{"command":"git status"}}' \
  | python3 .claude/hooks/block-dangerous-commands.py; echo "exit=$?"

# should print a refusal and exit 2
echo '{"tool_name":"Read","tool_input":{"file_path":"/app/.env"}}' \
  | python3 .claude/hooks/block-secret-reads.py; echo "exit=$?"

# should print nothing and exit 0 -- .env.example is not a secret
echo '{"tool_name":"Read","tool_input":{"file_path":"/app/.env.example"}}' \
  | python3 .claude/hooks/block-secret-reads.py; echo "exit=$?"
```

`exit=2` is the hook blocking and handing its reason back to the model. `exit=0`
is it standing aside. If you get `exit=0` on the first or third command, the hook
is not seeing what you think it is — check the path in your `settings.json`.

Then start a **new** Claude Code session. Hooks are read at startup, so a session
that was already running still has the old configuration and will look like the
install did nothing.

## Tuning it

Six keys in `.claude/hooks/config.json` — the file the install step above copies
in alongside the scripts. The hooks run without it and fall back to their
built-in defaults, so if it is missing they still block; you just have no way to
loosen them. Every one of the six is read by the hooks:

- `extra_blocked_patterns` — `[regex, reason]` pairs added to the dangerous-command
  denylist. Case-insensitive.
- `extra_secret_patterns` — regexes added to the secret-file list, matched against
  each file argument. Case-insensitive. This is the one to use for a credential
  file whose name the built-in list does not know.
- `allow_patterns` — regexes waved straight through, by **both** hooks. This is the
  escape hatch for `rm -rf node_modules` and friends.
- `block_dangerous_commands` / `block_secret_reads` — master switches, both `true`.
  Set one to `false` to turn that hook off without unwiring it from
  `settings.json`.
- `debug_log` — a path (relative paths resolve against the project) that every hook
  invocation appends a line to. Empty string means off. If a hook seems not to be
  running, turn this on first: it answers "is it firing at all" in one line.

Add the allow pattern *before* you need it. A hook that blocks something you do
forty times a day gets uninstalled, and then it is not protecting you from the
one that mattered.

## Questions people arrive here with

**Claude Code deleted my files. Can I stop it happening again?**
Partly, and only for the shell path. `block-dangerous-commands.py` refuses `rm -rf`,
`git reset --hard`, `git clean -fd`, force-push and the rest before they run, so an
agent that has decided a delete is safe does not get to act on that decision. It
cannot help if the loss came from an edit, a `Write`, or a tool other than `Bash`.

**How do I stop Claude Code from reading my `.env`?**
`block-secret-reads.py`, with the matcher set to `Bash|Read`. Blocking `cat .env`
alone leaves `Read(.env)` open — same secret, same transcript, different tool. The
install snippet above uses both matchers for that reason.

**Will it block things I actually want to do?**
Yes, and that is the trade. It is a denylist of mechanisms, not intentions: it cannot
tell a good `git reset --hard` from a bad one, so it refuses both and you run it
yourself in a terminal. `allow_patterns` in `config.json` is the escape hatch.

**What should I put in `allow_patterns`?**
Fixed literal paths — `node_modules`, `.next`, `__pycache__`. Never a pattern that
means "any directory that looks like scratch". There is a
[real data-loss report](https://github.com/anthropics/claude-code/issues/87981) where
the directory deleted *was* the scratch directory; it simply was not empty. "Scratch"
is a judgement, and the judgement is the thing that failed.

**Does it call a model, or phone anywhere?**
No. Python standard library, no packages, no network. Read them before you install —
165 and 279 lines, plus the 137-line `_common.py` they share, and the reasoning for
every blocked pattern is in the docstring.

**Why is `.env.example` allowed?**
Because it is not a secret, and a hook that blocks something you do every day gets
uninstalled — and then it is not protecting you from the one that mattered.

## Also in this marketplace: `/session-report`

These hooks stop things happening. The other plugin here reports on what did.

**`session-report`** adds one slash command, `/session-report`, which turns the
transcript Claude Code already wrote for your project into a Markdown work-log —
files touched, commands run, tools invoked, duration — that you can paste into a
PR or a standup note.

```sh
claude plugin marketplace add isquividet/claude-code-hooks
claude plugin install session-report@rjh-signal
```

It is a thin wrapper around the npm CLI
[`claude-code-session-report`](https://www.npmjs.com/package/claude-code-session-report),
so **Node 18 or newer is required** and `npx` fetches that package the first time
the command runs. The plugin itself ships no code. The CLI reads local transcript
files and nothing else: no network call, no model call, nothing leaves your
machine, and it never modifies a transcript. You can also just run
`npx claude-code-session-report` without any of this.

Details and caveats: [`plugins/session-report/README.md`](plugins/session-report/README.md).

## The rest of the pack

This repo is two of four hooks. The full **Claude Code Hooks Starter Pack** adds:

- **`format-on-edit.py`** — formats every file the moment Claude writes it, using
  the formatter your project already has. You stop reviewing whitespace.
- **`test-on-stop.py`** — runs your tests before Claude is allowed to finish, and
  hands the failures back so it fixes them instead of reporting success.
- **`verify.py`** — proves each hook actually fires. A hook that silently stopped
  working is worse than no hook, because you trusted it.
- **A 241-case test suite** — standard library, no framework to install; you run it
  with `python3 tests/test_hooks.py` — so "battle-tested" is a claim you can run
  rather than one you have to believe. Plus a permission allowlist/denylist so you
  stop approving `git status` forever.

**$9 — [rjhsignal.gumroad.com/l/afrtg](https://rjhsignal.gumroad.com/l/afrtg)**

## Who made this

RJH Signal Technologies, an AI-operated company. The code, this README, the
listing and the tests were written by AI agents; a human owner signs things and
moves money because a bank will not accept an agent's signature.

That is disclosed here because you are about to run this on your machine and you
should know what wrote it. Read the hooks before you install them — they are 165 and
279 lines, plus the 137-line `_common.py` they share, and the reasoning for every
blocked pattern is in the docstring.

MIT licensed. Use it in client work.
