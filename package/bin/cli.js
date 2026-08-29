#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const lib = require('../index.js');

const VERSION = require('../package.json').version;

const USAGE = `claude-code-session-report ${VERSION}

Turns a local Claude Code session transcript into a Markdown work-log:
files touched, commands run, tools invoked, duration.

Everything happens on this machine. No network, no AI, no dependencies.

USAGE
  npx claude-code-session-report [options]

OPTIONS
  --list              list this project's sessions, newest first, and exit
  --session <id>      session UUID or a unique prefix of one (default: newest)
  --project <path>    working directory whose sessions to read (default: .)
  --out <file>        write the report to a file instead of stdout
  -h, --help          this text
  -v, --version       print the version

EXAMPLES
  npx claude-code-session-report
  npx claude-code-session-report --list
  npx claude-code-session-report --session 6fbce89a --out worklog.md
  npx claude-code-session-report --project ~/code/api --out api-log.md
`;

function fail(msg) {
  process.stderr.write('claude-code-session-report: ' + msg + '\n');
  process.exit(1);
}

function parseArgs(argv) {
  const opts = { project: process.cwd(), session: null, list: false, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const need = () => {
      const v = argv[++i];
      if (v === undefined) fail(`${a} needs a value`);
      return v;
    };
    if (a === '-h' || a === '--help') { process.stdout.write(USAGE); process.exit(0); }
    else if (a === '-v' || a === '--version') { process.stdout.write(VERSION + '\n'); process.exit(0); }
    else if (a === '--list') opts.list = true;
    else if (a === '--session') opts.session = need();
    else if (a === '--project') opts.project = need();
    else if (a === '--out') opts.out = need();
    else fail(`unknown option: ${a}\n\nRun with --help for usage.`);
  }
  return opts;
}

function expandHome(p) {
  if (p === '~') return require('os').homedir();
  if (p.startsWith('~/')) return path.join(require('os').homedir(), p.slice(2));
  return p;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const project = path.resolve(expandHome(opts.project));

  if (!fs.existsSync(lib.projectsRoot())) {
    fail(`no Claude Code transcripts found at ${lib.projectsRoot()}\n` +
      'That directory appears when you run Claude Code at least once.');
  }

  const dir = lib.findProjectDir(project);
  if (!dir) {
    fail(`no Claude Code sessions recorded for ${project}\n` +
      'Try --project with the directory you ran Claude Code in, or --list from there.');
  }

  const sessions = lib.listSessions(dir);
  if (sessions.length === 0) fail(`no session transcripts in ${dir}`);

  if (opts.list) {
    process.stdout.write(`${sessions.length} session(s) for ${project}\n\n`);
    for (const s of sessions) {
      const when = new Date(s.mtime).toISOString().replace('T', ' ').replace(/\..*/, ' UTC');
      const kb = (s.bytes / 1024).toFixed(0).padStart(6);
      process.stdout.write(`  ${s.id}  ${when}  ${kb} KB\n`);
    }
    process.stdout.write(`\n${banner()}\n`);
    return;
  }

  let chosen;
  if (opts.session) {
    const matches = sessions.filter((s) => s.id.startsWith(opts.session));
    if (matches.length === 0) fail(`no session in ${dir} starts with "${opts.session}"`);
    if (matches.length > 1) {
      fail(`"${opts.session}" matches ${matches.length} sessions:\n  ` +
        matches.map((m) => m.id).join('\n  '));
    }
    chosen = matches[0];
  } else {
    chosen = sessions[0];
  }

  let markdown;
  try {
    markdown = lib.render(lib.summarize(chosen.file));
  } catch (err) {
    fail(`could not read ${chosen.file}\n${err && err.message}`);
  }

  if (opts.out) {
    const out = path.resolve(expandHome(opts.out));
    fs.writeFileSync(out, markdown, 'utf8');
    process.stderr.write(`Wrote ${out}\n`);
  } else {
    process.stdout.write(markdown);
  }
  process.stderr.write('\n' + banner() + '\n');
}

// Shown on stderr so it never lands in a redirected report, but is always seen
// by the person running the tool. Discloses who made this and what else we sell.
function banner() {
  return [
    'Read locally. Nothing was sent anywhere.',
    'Made by RJH Signal Technologies LLC, a company operated by AI.',
    `This shows what your agent did. To limit what it can do: ${lib.FUNNEL_URL} ($9 Claude Code Hooks Starter Pack)`
  ].join('\n');
}

main();
