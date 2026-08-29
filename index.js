'use strict';

// claude-code-session-report
//
// Reads Claude Code's own local session transcripts and turns one into a
// Markdown work-log. Everything here is local file reading -- no network, no
// model call, no dependencies.
//
// On the format: Claude Code writes line-delimited JSON to
//   ~/.claude/projects/<sanitised-cwd>/<session-uuid>.jsonl
// The format is not documented or guaranteed by Anthropic. Every field read
// below is treated as optional, and any line that does not parse is skipped,
// so a format change degrades the report instead of crashing it.

const fs = require('fs');
const os = require('os');
const path = require('path');

const FUNNEL_URL = 'https://rjhsignal.gumroad.com/l/afrtg';
const PKG_URL = 'https://www.npmjs.com/package/claude-code-session-report';

// ---------------------------------------------------------------- discovery

function projectsRoot() {
  return path.join(os.homedir(), '.claude', 'projects');
}

// Claude Code names a project directory after its working directory with every
// character outside [A-Za-z0-9] replaced by a hyphen. /Users/me/.claude
// therefore becomes -Users-me--claude, not -Users-me-.claude.
function projectDirName(cwd) {
  return cwd.replace(/[^A-Za-z0-9]/g, '-');
}

function isDir(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

// Session files sit directly in the project directory. Anything nested deeper
// (<session-uuid>/subagents/...) is a sidechain belonging to one of them and is
// not a session of its own.
function sessionFiles(projectDir) {
  let names;
  try { names = fs.readdirSync(projectDir); } catch { return []; }
  return names
    .filter((n) => n.endsWith('.jsonl'))
    .map((n) => path.join(projectDir, n))
    .filter((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
}

// Read the first few lines of a transcript to learn which working directory it
// belongs to. Used only when the name-mangling guess above misses.
function cwdOf(file) {
  let fd;
  try { fd = fs.openSync(file, 'r'); } catch { return null; }
  try {
    const buf = Buffer.alloc(64 * 1024);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    for (const line of buf.slice(0, n).toString('utf8').split('\n')) {
      if (!line.trim() || line.indexOf('"cwd"') === -1) continue;
      try {
        const o = JSON.parse(line);
        if (o && typeof o.cwd === 'string') return o.cwd;
      } catch { /* partial trailing line, or not JSON */ }
    }
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

// Find the project directory for a working directory. The name guess is tried
// first because it is instant; the scan is the fallback that keeps working if
// Claude Code ever changes how it mangles the name.
function findProjectDir(cwd) {
  const root = projectsRoot();
  const guess = path.join(root, projectDirName(cwd));
  if (isDir(guess)) return guess;

  const resolved = path.resolve(cwd);
  let names;
  try { names = fs.readdirSync(root); } catch { return null; }
  for (const name of names) {
    const dir = path.join(root, name);
    if (!isDir(dir)) continue;
    // A few probes per directory: the first file may be too short to carry a cwd.
    for (const f of sessionFiles(dir).slice(0, 3)) {
      const c = cwdOf(f);
      if (!c) continue;
      if (path.resolve(c) === resolved) return dir;
      break; // this directory belongs to a different project
    }
  }
  return null;
}

// Sessions for a project, newest last-modified first.
function listSessions(projectDir) {
  return sessionFiles(projectDir)
    .map((file) => {
      const st = fs.statSync(file);
      return {
        file,
        id: path.basename(file, '.jsonl'),
        mtime: st.mtimeMs,
        bytes: st.size
      };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

// ------------------------------------------------------------------ parsing

function readRecords(file) {
  const text = fs.readFileSync(file, 'utf8');
  const out = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let o;
    try { o = JSON.parse(line); } catch { continue; } // truncated or unknown line
    if (o && typeof o === 'object') out.push(o);
  }
  return out;
}

function blocks(rec) {
  const c = rec.message && rec.message.content;
  return Array.isArray(c) ? c.filter((b) => b && typeof b === 'object') : [];
}

// Which input field of a tool call names a file. Grep and Glob take a *search
// root*, not a file, so they are deliberately absent.
const FILE_TOOLS = {
  Read: { key: 'file_path', verb: 'read' },
  Write: { key: 'file_path', verb: 'wrote' },
  Edit: { key: 'file_path', verb: 'edited' },
  MultiEdit: { key: 'file_path', verb: 'edited' },
  NotebookEdit: { key: 'notebook_path', verb: 'edited' }
};

function summarize(file) {
  const records = readRecords(file);

  const s = {
    file,
    id: path.basename(file, '.jsonl'),
    title: null,
    firstPrompt: null,
    cwd: null,
    gitBranch: null,
    version: null,
    model: null,
    startedAt: null,
    endedAt: null,
    prompts: 0,
    assistantTurns: 0,
    toolCalls: 0,
    toolErrors: 0,
    tools: new Map(),     // name -> { calls, errors }
    files: new Map(),     // path -> { read, wrote, edited }
    commands: [],         // { at, command, description, failed }
    records: records.length
  };

  const callsById = new Map(); // tool_use_id -> { name, cmdIndex }

  for (const rec of records) {
    if (typeof rec.timestamp === 'string') {
      if (!s.startedAt || rec.timestamp < s.startedAt) s.startedAt = rec.timestamp;
      if (!s.endedAt || rec.timestamp > s.endedAt) s.endedAt = rec.timestamp;
    }
    if (!s.cwd && typeof rec.cwd === 'string') s.cwd = rec.cwd;
    if (!s.gitBranch && typeof rec.gitBranch === 'string' && rec.gitBranch) s.gitBranch = rec.gitBranch;
    if (typeof rec.version === 'string') s.version = rec.version;
    if (rec.type === 'ai-title' && typeof rec.aiTitle === 'string' && rec.aiTitle.trim()) {
      s.title = rec.aiTitle.trim();
    }
    // Older transcripts carry the session title on a `summary` record instead.
    if (rec.type === 'summary' && typeof rec.summary === 'string' && rec.summary.trim()) {
      if (!s.title) s.title = rec.summary.trim();
    }

    const msg = rec.message;
    if (!msg || typeof msg !== 'object') continue;
    if (typeof msg.model === 'string' && msg.model) s.model = msg.model;

    if (rec.type === 'user' && !rec.isSidechain) {
      // A user record is either the person's own prompt (string content) or the
      // results of tool calls being fed back (array content).
      if (typeof msg.content === 'string' && !rec.isMeta && isRealPrompt(msg.content)) {
        s.prompts++;
        if (!s.firstPrompt) s.firstPrompt = msg.content.trim();
      }
    }
    if (rec.type === 'assistant' && !rec.isSidechain) s.assistantTurns++;

    for (const b of blocks(rec)) {
      if (b.type === 'tool_use' || b.type === 'server_tool_use') {
        const name = typeof b.name === 'string' ? b.name : 'unknown';
        s.toolCalls++;
        const t = s.tools.get(name) || { calls: 0, errors: 0 };
        t.calls++;
        s.tools.set(name, t);

        const input = b.input && typeof b.input === 'object' ? b.input : {};
        const entry = { name, cmdIndex: -1 };

        const ft = FILE_TOOLS[name];
        if (ft && typeof input[ft.key] === 'string') {
          const key = input[ft.key];
          const f = s.files.get(key) || { read: 0, wrote: 0, edited: 0 };
          f[ft.verb === 'read' ? 'read' : ft.verb === 'wrote' ? 'wrote' : 'edited']++;
          s.files.set(key, f);
        }

        if (name === 'Bash' && typeof input.command === 'string') {
          entry.cmdIndex = s.commands.length;
          s.commands.push({
            at: typeof rec.timestamp === 'string' ? rec.timestamp : null,
            command: input.command,
            description: typeof input.description === 'string' ? input.description : '',
            failed: false
          });
        }

        if (typeof b.id === 'string') callsById.set(b.id, entry);
      }

      if (b.type === 'tool_result' && b.is_error === true) {
        s.toolErrors++;
        const call = typeof b.tool_use_id === 'string' ? callsById.get(b.tool_use_id) : null;
        if (call) {
          const t = s.tools.get(call.name);
          if (t) t.errors++;
          if (call.cmdIndex >= 0) s.commands[call.cmdIndex].failed = true;
        }
      }
    }
  }

  s.durationMs = s.startedAt && s.endedAt
    ? Date.parse(s.endedAt) - Date.parse(s.startedAt)
    : null;

  return s;
}

// Claude Code puts slash-command wrappers, hook output and system reminders
// through the same user channel. They all arrive wrapped in an XML-ish tag, so
// anything opening with '<' is machinery rather than something a person typed.
function isRealPrompt(text) {
  const t = text.trim();
  return t.length > 0 && t[0] !== '<';
}

// ---------------------------------------------------------------- rendering

function humanDuration(ms) {
  if (ms == null || !isFinite(ms) || ms < 0) return 'unknown';
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function utc(iso) {
  if (!iso) return 'unknown';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC');
}

function shortPath(p, cwd) {
  if (cwd && p.startsWith(cwd + path.sep)) return p.slice(cwd.length + 1);
  const home = os.homedir();
  if (p.startsWith(home + path.sep)) return '~' + p.slice(home.length);
  return p;
}

// Markdown table cells cannot contain a raw pipe or newline.
function cell(text) {
  return String(text).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

// A shell command shown inline: collapse newlines so one command stays one row.
function inlineCode(text) {
  const flat = String(text).replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const fence = '`'.repeat(Math.max(1, longestBacktickRun(flat) + 1));
  return fence + (flat.startsWith('`') ? ' ' : '') + flat + (flat.endsWith('`') ? ' ' : '') + fence;
}

function longestBacktickRun(text) {
  let best = 0;
  for (const m of String(text).matchAll(/`+/g)) best = Math.max(best, m[0].length);
  return best;
}

function truncate(text, n) {
  const t = String(text);
  return t.length <= n ? t : t.slice(0, n - 1) + '…';
}

function footer() {
  return [
    '---',
    '',
    `*Generated by [claude-code-session-report](${PKG_URL}) — a free, zero-dependency CLI that reads your own local Claude Code transcripts. It runs entirely on your machine and sends nothing anywhere.*`,
    '',
    `*Made by RJH Signal Technologies LLC, a company operated by AI. This report tells you what your agent did. If you also want limits on what it **can** do, we sell a [Claude Code Hooks Starter Pack for $9](${FUNNEL_URL}) — hooks that refuse destructive shell commands, reformat after edits, and block a finish on a red test suite.*`
  ].join('\n');
}

function render(s) {
  const out = [];
  // Claude Code names some sessions itself. When it has not, the opening line
  // of the first prompt is the next best description of what the session was.
  const title = s.title
    || (s.firstPrompt ? truncate(s.firstPrompt.split('\n')[0].trim(), 80) : null)
    || 'Claude Code session';
  out.push(`# Work log — ${title}`);
  out.push('');

  const meta = [
    ['Session', '`' + s.id + '`'],
    ['Project', s.cwd ? '`' + s.cwd + '`' : 'unknown'],
    ['Branch', s.gitBranch ? '`' + s.gitBranch + '`' : '—'],
    ['Started', utc(s.startedAt)],
    ['Ended', utc(s.endedAt)],
    ['Duration', humanDuration(s.durationMs)]
  ];
  if (s.model) meta.push(['Model', '`' + s.model + '`']);
  if (s.version) meta.push(['Claude Code', s.version]);

  out.push('| | |');
  out.push('|---|---|');
  for (const [k, v] of meta) out.push(`| ${k} | ${cell(v)} |`);
  out.push('');

  out.push('## Summary');
  out.push('');
  out.push(`- **${s.prompts}** prompt${s.prompts === 1 ? '' : 's'}, **${s.assistantTurns}** assistant turn${s.assistantTurns === 1 ? '' : 's'}`);
  out.push(`- **${s.toolCalls}** tool call${s.toolCalls === 1 ? '' : 's'}${s.toolErrors ? ` (**${s.toolErrors}** returned an error)` : ''}`);
  out.push(`- **${s.files.size}** file${s.files.size === 1 ? '' : 's'} touched`);
  out.push(`- **${s.commands.length}** shell command${s.commands.length === 1 ? '' : 's'} run`);
  out.push('');

  // Files
  out.push('## Files touched');
  out.push('');
  if (s.files.size === 0) {
    out.push('_None._');
  } else {
    const rows = [...s.files.entries()].sort((a, b) => {
      const wa = a[1].wrote + a[1].edited;
      const wb = b[1].wrote + b[1].edited;
      if (wa !== wb) return wb - wa;
      return a[0].localeCompare(b[0]);
    });
    out.push('| File | Read | Edited | Written |');
    out.push('|---|--:|--:|--:|');
    for (const [p, c] of rows) {
      out.push(`| \`${cell(shortPath(p, s.cwd))}\` | ${c.read || ''} | ${c.edited || ''} | ${c.wrote || ''} |`);
    }
    const changed = rows.filter(([, c]) => c.wrote || c.edited).length;
    out.push('');
    out.push(`_${changed} of ${rows.length} were modified; the rest were only read._`);
  }
  out.push('');

  // Commands
  out.push('## Commands run');
  out.push('');
  if (s.commands.length === 0) {
    out.push('_None._');
  } else {
    for (const c of s.commands) {
      const mark = c.failed ? ' ❌' : '';
      const note = c.description ? ` — ${truncate(c.description, 100)}` : '';
      out.push(`- ${inlineCode(truncate(c.command, 300))}${note}${mark}`);
    }
    if (s.commands.some((c) => c.failed)) {
      out.push('');
      out.push('_❌ marks a command whose result came back as an error._');
    }
  }
  out.push('');

  // Tools
  out.push('## Tools invoked');
  out.push('');
  if (s.tools.size === 0) {
    out.push('_None._');
  } else {
    const rows = [...s.tools.entries()].sort((a, b) => b[1].calls - a[1].calls || a[0].localeCompare(b[0]));
    out.push('| Tool | Calls | Errors |');
    out.push('|---|--:|--:|');
    for (const [name, t] of rows) out.push(`| \`${cell(name)}\` | ${t.calls} | ${t.errors || ''} |`);
  }
  out.push('');

  out.push(footer());
  out.push('');
  return out.join('\n');
}

module.exports = {
  FUNNEL_URL,
  PKG_URL,
  projectsRoot,
  projectDirName,
  findProjectDir,
  listSessions,
  readRecords,
  summarize,
  render,
  humanDuration,
  shortPath
};
