import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const LIMITS = {
  maxFiles: 60,
  maxTotalBytes: 2 * 1024 * 1024,
  maxOutputBytes: 256 * 1024,
  maxReturnedFileBytes: 256 * 1024,
  maxReturnedFiles: 50,
  runTimeoutMs: Number(process.env.RUNNER_RUN_TIMEOUT_MS || 10_000),
  compileTimeoutMs: Number(process.env.RUNNER_COMPILE_TIMEOUT_MS || 30_000),
};

const SKIP_DIRS = new Set(['node_modules', '.git', '__pycache__', '.cache', '.npm']);
// Build products are never copied back into the student's saved workspace.
const SKIP_FILES = new Set(['program', 'a.out', 'program.exe']);

const JOB_UID = process.env.RUNNER_JOB_UID ? Number(process.env.RUNNER_JOB_UID) : null;
const JOB_GID = process.env.RUNNER_JOB_GID ? Number(process.env.RUNNER_JOB_GID) : JOB_UID;
const DROP_PRIVILEGES = JOB_UID !== null && typeof process.getuid === 'function' && process.getuid() === 0;

export function safeRelativePath(input) {
  const cleaned = String(input || '').replaceAll('\\', '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('\0')) return null;
  const normalized = path.posix.normalize(cleaned);
  if (normalized === '.' || normalized.startsWith('../') || normalized === '..') return null;
  if (normalized.split('/').some((part) => SKIP_DIRS.has(part))) return null;
  return normalized;
}

function shellQuote(value) {
  return `'${String(value).replaceAll("'", `'\\''`)}'`;
}

/** Shell command that runs one source file, chosen by extension. */
export function commandForFile(relFile) {
  const f = shellQuote(relFile);
  const ext = path.posix.extname(relFile).toLowerCase();
  switch (ext) {
    case '.py': return `python3 ${f}`;
    case '.js': case '.mjs': case '.cjs': return `node ${f}`;
    case '.ts': case '.mts': return `node --experimental-strip-types ${f}`;
    case '.c': return `CC=$(command -v clang || command -v gcc) && "$CC" ${f} -o program -lm && ./program`;
    case '.cpp': case '.cc': case '.cxx':
      return `CXX=$(command -v clang++ || command -v g++) && "$CXX" ${f} -o program && ./program`;
    case '.sh': return `bash ${f}`;
    case '.sql': return `sqlite3 :memory: < ${f}`;
    default: return null;
  }
}

function isCompileCommand(command) {
  return /\b(clang\+\+|clang|g\+\+|gcc|cc|make|cmake|javac|rustc|go build)\b/.test(command);
}

async function materialize(root, files) {
  for (const [name, content] of Object.entries(files)) {
    const rel = safeRelativePath(name);
    if (!rel) throw new Error(`Unsafe file path: ${name}`);
    const target = path.join(root, rel);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, 'utf8');
  }
}

async function walk(root, dir = root, out = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await walk(root, full, out);
    } else if (entry.isFile()) {
      out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  }
  return out;
}

async function collectChanges(root, before) {
  const changed = {};
  const present = new Set();
  let count = 0;
  for (const rel of await walk(root)) {
    present.add(rel);
    if (SKIP_FILES.has(rel) || rel.startsWith('.')) continue;
    if (count >= LIMITS.maxReturnedFiles) break;
    const full = path.join(root, rel);
    const stat = await fs.stat(full);
    if (stat.size > LIMITS.maxReturnedFileBytes) continue;
    const buf = await fs.readFile(full);
    if (buf.includes(0)) continue; // binary
    const text = buf.toString('utf8');
    if (before[rel] !== text) {
      changed[rel] = text;
      count += 1;
    }
  }
  const deleted = Object.keys(before).filter((rel) => !present.has(rel));
  return { changed, deleted };
}

function runShell({ script, cwd, root, stdin, timeoutMs }) {
  return new Promise((resolve) => {
    const env = {
      PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
      HOME: root,
      TMPDIR: root,
      LANG: 'C.UTF-8',
      TERM: 'dumb',
    };
    const spawnOptions = {
      cwd: root,
      env,
      detached: true, // own process group so the whole tree can be killed
      stdio: ['pipe', 'pipe', 'pipe', 'pipe'], // fd 3 reports the final cwd
    };
    if (DROP_PRIVILEGES) {
      spawnOptions.uid = JOB_UID;
      spawnOptions.gid = JOB_GID;
    }
    const wrapped = [
      'ulimit -t 20 -v 2097152 -u 512 -f 20480 -c 0 2>/dev/null',
      'umask 077',
      `cd ${shellQuote(cwd)} 2>/dev/null || cd .`,
      script,
      '__ec=$?',
      'pwd >&3',
      'exit $__ec',
    ].join('\n');

    const child = spawn('/bin/bash', ['-c', wrapped], spawnOptions);
    let stdout = '';
    let stderr = '';
    let finalCwd = '';
    let truncated = false;
    let settled = false;
    let timedOut = false;

    const cap = (current, chunk) => {
      if (current.length >= LIMITS.maxOutputBytes) { truncated = true; return current; }
      const next = current + chunk.toString('utf8');
      if (next.length > LIMITS.maxOutputBytes) { truncated = true; return next.slice(0, LIMITS.maxOutputBytes); }
      return next;
    };
    const killTree = () => {
      try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
    };

    const timer = setTimeout(() => { timedOut = true; killTree(); }, timeoutMs);
    child.stdout.on('data', (c) => {
      stdout = cap(stdout, c);
      if (truncated) killTree();
    });
    child.stderr.on('data', (c) => {
      stderr = cap(stderr, c);
      if (truncated) killTree();
    });
    child.stdio[3].on('data', (c) => { finalCwd += c.toString('utf8'); });
    child.stdin.on('error', () => { /* process exited before reading stdin */ });

    const finish = (code, signal, spawnError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      killTree(); // reap anything the command left running in the background
      let exitCode = code ?? (signal ? 137 : 1);
      if (timedOut) {
        exitCode = 124;
        stderr = `${stderr}\nProcess timed out after ${timeoutMs / 1000}s.`.trim();
      }
      if (truncated) stderr = `${stderr}\n[output truncated]`.trim();
      if (spawnError) stderr = spawnError.message;
      resolve({ stdout, stderr, exitCode, finalCwd: finalCwd.trim() });
    };
    child.on('error', (err) => finish(1, null, err));
    child.on('close', (code, signal) => finish(code, signal));

    if (typeof stdin === 'string' && stdin.length) child.stdin.write(stdin);
    child.stdin.end();
  });
}

/**
 * Run one request against a throw-away directory built from the supplied files.
 * Returns the process result plus files that were created/changed/deleted, so
 * the API can persist them and the student sees the same workspace next time.
 */
export async function execute(body) {
  const files = body.files && typeof body.files === 'object' && !Array.isArray(body.files) ? body.files : {};
  const entries = Object.entries(files).filter(([k, v]) => k && typeof v === 'string');
  if (entries.length > LIMITS.maxFiles) throw new Error(`Too many files (max ${LIMITS.maxFiles}).`);
  const total = entries.reduce((n, [, v]) => n + Buffer.byteLength(v, 'utf8'), 0);
  if (total > LIMITS.maxTotalBytes) throw new Error('Workspace files exceed the 2 MB limit.');

  const before = {};
  for (const [name, content] of entries) {
    const rel = safeRelativePath(name);
    if (!rel) throw new Error(`Unsafe file path: ${name}`);
    before[rel] = content;
  }

  let command = typeof body.command === 'string' ? body.command.trim() : '';
  let label = command;
  if (body.action === 'run' || !command) {
    const rel = safeRelativePath(body.activeFile);
    command = rel ? commandForFile(rel) : null;
    if (!command) {
      return {
        ok: false, stdout: '', stderr: `No automatic runner for "${body.activeFile || ''}". Type a command in the terminal.`,
        exitCode: 1, executedCommand: String(body.activeFile || ''), cwd: '.', changedFiles: {}, deletedFiles: [],
      };
    }
    label = command.replace(/^CC[X]?=\$\(.*?\) && "\$CC[X]?" /, 'cc ');
  }

  const stdin = typeof body.stdin === 'string' ? body.stdin.slice(0, 64 * 1024) : '';
  const cwdRel = body.cwd && safeRelativePath(body.cwd) ? safeRelativePath(body.cwd) : '.';

  const root = await fs.mkdtemp(path.join(process.env.RUNNER_WORK_DIR || os.tmpdir(), 'job-'));
  try {
    if (DROP_PRIVILEGES) await fs.chown(root, JOB_UID, JOB_GID);
    await materialize(root, before);
    if (DROP_PRIVILEGES) await chownTree(root);

    const result = await runShell({
      script: command,
      cwd: path.join(root, cwdRel),
      root,
      stdin,
      timeoutMs: isCompileCommand(command) ? LIMITS.compileTimeoutMs : LIMITS.runTimeoutMs,
    });

    const { changed, deleted } = await collectChanges(root, before);
    let nextCwd = '.';
    if (result.finalCwd) {
      const rel = path.relative(root, result.finalCwd).split(path.sep).join('/');
      if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) nextCwd = rel;
      else if (rel === '') nextCwd = '.';
    }
    return {
      ok: result.exitCode === 0,
      stdout: result.stdout.trimEnd(),
      stderr: result.stderr.trimEnd(),
      exitCode: result.exitCode,
      executedCommand: label,
      cwd: nextCwd,
      changedFiles: changed,
      deletedFiles: deleted,
    };
  } finally {
    await fs.rm(root, { recursive: true, force: true }).catch(() => {});
  }
}

async function chownTree(dir) {
  await fs.chown(dir, JOB_UID, JOB_GID);
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await chownTree(full);
    else await fs.chown(full, JOB_UID, JOB_GID);
  }
}
