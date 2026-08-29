'use strict';

// Zero-dependency tests. `node test/run.js` from the package root.
// Fixtures are written to a temp dir; nothing here touches your real ~/.claude.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const lib = require('../index.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok   ' + name);
  } catch (err) {
    console.log('  FAIL ' + name);
    console.log('       ' + (err && err.message));
    process.exitCode = 1;
  }
}

// The directory-name mangling, checked against real directory names observed on
// disk: /Users/omnia/omnia -> -Users-omnia-omnia and, note the doubled hyphen,
// /Users/omnia/.claude -> -Users-omnia--claude.
test('projectDirName replaces every non-alphanumeric character', () => {
  assert.strictEqual(lib.projectDirName('/Users/omnia/omnia'), '-Users-omnia-omnia');
  assert.strictEqual(lib.projectDirName('/Users/omnia/.claude'), '-Users-omnia--claude');
  assert.strictEqual(lib.projectDirName('/private/tmp/claude-503'), '-private-tmp-claude-503');
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ccsr-test-'));
const fixture = path.join(tmp, '11111111-2222-3333-4444-555555555555.jsonl');

const lines = [
  { type: 'queue-operation', operation: 'enqueue', timestamp: '2026-01-02T10:00:00.000Z', content: 'Do the thing' },
  { type: 'ai-title', aiTitle: 'Fixing the parser', timestamp: '2026-01-02T10:00:01.000Z' },
  {
    type: 'user', timestamp: '2026-01-02T10:00:02.000Z', cwd: '/work/repo', gitBranch: 'main',
    version: '9.9.9', message: { role: 'user', content: 'Do the thing' }
  },
  { type: 'user', timestamp: '2026-01-02T10:00:03.000Z', isMeta: true, message: { role: 'user', content: '<command-name>/init</command-name>' } },
  {
    type: 'assistant', timestamp: '2026-01-02T10:00:10.000Z', cwd: '/work/repo',
    message: {
      role: 'assistant', model: 'claude-opus-5',
      content: [
        { type: 'thinking', thinking: 'hmm' },
        { type: 'tool_use', id: 'tu_1', name: 'Read', input: { file_path: '/work/repo/src/a.js' } },
        { type: 'tool_use', id: 'tu_2', name: 'Bash', input: { command: 'npm test', description: 'Run the suite' } },
        { type: 'tool_use', id: 'tu_3', name: 'Bash', input: { command: 'ls | grep x', description: 'Pipe it' } },
        { type: 'tool_use', id: 'tu_4', name: 'Grep', input: { pattern: 'x', path: '/work/repo' } }
      ]
    }
  },
  {
    type: 'user', timestamp: '2026-01-02T10:00:20.000Z',
    message: {
      role: 'user',
      content: [
        { type: 'tool_result', tool_use_id: 'tu_1', is_error: false, content: 'ok' },
        { type: 'tool_result', tool_use_id: 'tu_2', is_error: true, content: '1 failing' },
        { type: 'tool_result', tool_use_id: 'tu_3', is_error: false, content: 'ok' },
        { type: 'tool_result', tool_use_id: 'tu_4', is_error: false, content: 'ok' }
      ]
    }
  },
  {
    type: 'assistant', timestamp: '2026-01-02T10:05:00.000Z',
    message: {
      role: 'assistant',
      content: [
        { type: 'tool_use', id: 'tu_5', name: 'Edit', input: { file_path: '/work/repo/src/a.js', old_string: 'a', new_string: 'b' } },
        { type: 'tool_use', id: 'tu_6', name: 'Write', input: { file_path: '/work/repo/src/b.js', content: 'x' } },
        { type: 'text', text: 'done' }
      ]
    }
  },
  { type: 'some-future-record-type-we-have-never-seen', timestamp: '2026-01-02T10:05:30.000Z' }
];

fs.writeFileSync(
  fixture,
  lines.map((l) => JSON.stringify(l)).join('\n') + '\n{ this line is not json\n\n',
  'utf8'
);

const s = lib.summarize(fixture);
const md = lib.render(s);

test('unparseable and unknown lines do not stop the parse', () => {
  assert.strictEqual(s.records, lines.length);
  assert.strictEqual(s.id, '11111111-2222-3333-4444-555555555555');
});

test('duration comes from the first and last timestamps', () => {
  assert.strictEqual(s.startedAt, '2026-01-02T10:00:00.000Z');
  assert.strictEqual(s.endedAt, '2026-01-02T10:05:30.000Z');
  assert.strictEqual(s.durationMs, 330000);
  assert.strictEqual(lib.humanDuration(s.durationMs), '5m 30s');
});

test('session metadata is picked up', () => {
  assert.strictEqual(s.title, 'Fixing the parser');
  assert.strictEqual(s.cwd, '/work/repo');
  assert.strictEqual(s.gitBranch, 'main');
  assert.strictEqual(s.version, '9.9.9');
  assert.strictEqual(s.model, 'claude-opus-5');
});

test('slash-command and meta user records are not counted as prompts', () => {
  assert.strictEqual(s.prompts, 1);
  assert.strictEqual(s.assistantTurns, 2);
});

test('files touched separates reads from edits and writes', () => {
  assert.strictEqual(s.files.size, 2);
  assert.deepStrictEqual(s.files.get('/work/repo/src/a.js'), { read: 1, wrote: 0, edited: 1 });
  assert.deepStrictEqual(s.files.get('/work/repo/src/b.js'), { read: 0, wrote: 1, edited: 0 });
  assert.ok(!s.files.has('/work/repo'), 'a Grep search root is not a file touched');
});

test('commands are captured in order, with failures marked', () => {
  assert.strictEqual(s.commands.length, 2);
  assert.strictEqual(s.commands[0].command, 'npm test');
  assert.strictEqual(s.commands[0].failed, true);
  assert.strictEqual(s.commands[1].failed, false);
});

test('tool counts and error attribution', () => {
  assert.strictEqual(s.toolCalls, 6);
  assert.strictEqual(s.toolErrors, 1);
  assert.strictEqual(s.tools.get('Bash').calls, 2);
  assert.strictEqual(s.tools.get('Bash').errors, 1);
  assert.strictEqual(s.tools.get('Read').errors, 0);
});

test('a command containing a pipe stays on one Markdown row', () => {
  const row = md.split('\n').find((l) => l.includes('ls | grep x'));
  assert.ok(row, 'the piped command is rendered');
  assert.ok(row.startsWith('- '), 'it is a list item, not a broken table row');
});

test('paths are shown relative to the project', () => {
  assert.ok(md.includes('`src/a.js`'), 'expected src/a.js in the report');
});

test('the report discloses AI operation and carries the link', () => {
  assert.ok(md.includes('operated by AI'), 'AI operation is disclosed');
  assert.ok(md.includes(lib.FUNNEL_URL), 'the Gumroad link is present');
});

test('an empty transcript renders rather than crashing', () => {
  const empty = path.join(tmp, '00000000-0000-0000-0000-000000000000.jsonl');
  fs.writeFileSync(empty, '', 'utf8');
  const out = lib.render(lib.summarize(empty));
  assert.ok(out.includes('# Work log'));
  assert.ok(out.includes('_None._'));
});

test('a file of pure garbage renders rather than crashing', () => {
  const junk = path.join(tmp, 'aaaaaaaa-0000-0000-0000-000000000000.jsonl');
  fs.writeFileSync(junk, 'not json\n[1,2,3]\n"a string"\n{}\n', 'utf8');
  const out = lib.render(lib.summarize(junk));
  assert.ok(out.includes('# Work log'));
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed} passed` + (process.exitCode ? ', with failures' : ''));
