import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execute, safeRelativePath } from '../src/sandbox.js';

test('rejects unsafe paths', () => {
  assert.equal(safeRelativePath('../etc/passwd'), null);
  assert.equal(safeRelativePath('/etc/passwd'), 'etc/passwd');
  assert.equal(safeRelativePath('node_modules/x.js'), null);
  assert.equal(safeRelativePath('a/b.c'), 'a/b.c');
});

test('python success and persists new files', async () => {
  const r = await execute({ files: { 'main.py': 'open("out.txt","w").write("hi")\nprint("ok")' }, action: 'run', activeFile: 'main.py' });
  assert.equal(r.ok, true);
  assert.equal(r.stdout, 'ok');
  assert.equal(r.changedFiles['out.txt'], 'hi');
});

test('compile error is returned, not faked', async () => {
  const r = await execute({ files: { 'main.c': 'int main( { return 0 }' }, action: 'run', activeFile: 'main.c' });
  assert.equal(r.ok, false);
  assert.match(r.stderr, /error/i);
});

test('c program compiles and runs', async () => {
  const r = await execute({ files: { 'main.c': '#include <stdio.h>\nint main(){printf("hello\\n");return 0;}' }, action: 'run', activeFile: 'main.c' });
  assert.equal(r.ok, true);
  assert.equal(r.stdout, 'hello');
  assert.equal(r.changedFiles.program, undefined);
});

test('cwd persists across commands', async () => {
  const a = await execute({ files: { 'x.txt': 'x' }, command: 'mkdir lab && cd lab && echo hi > n.txt', cwd: '.' });
  assert.equal(a.cwd, 'lab');
  const b = await execute({ files: { 'x.txt': 'x', ...a.changedFiles }, command: 'cat n.txt', cwd: a.cwd });
  assert.equal(b.stdout, 'hi');
});

test('infinite loop is killed', async () => {
  const r = await execute({ files: { 'a.sh': 'while true; do :; done' }, action: 'run', activeFile: 'a.sh' });
  assert.equal(r.exitCode, 124);
}, { timeout: 20000 });

test('deleted files are reported', async () => {
  const r = await execute({ files: { 'old.txt': 'x' }, command: 'rm old.txt' });
  assert.deepEqual(r.deletedFiles, ['old.txt']);
});
