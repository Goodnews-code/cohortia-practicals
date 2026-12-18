import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const EXECUTION_TIMEOUT_MS = 10_000;
const COMPILE_TIMEOUT_MS = 30_000;
const MAX_OUTPUT_BYTES = 256 * 1024;
const MAX_FILES = 50;
const MAX_TOTAL_BYTES = 2 * 1024 * 1024;

function resolveSafePath(rootDir, relativePath) {
  const cleaned = String(relativePath || '').replace(/^[\\/]+/, '');
  const resolved = path.resolve(rootDir, cleaned);
  const relative = path.relative(rootDir, resolved);
  if (!cleaned || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Unsafe file path: ${relativePath}`);
  }
  return resolved;
}

function buildSanitizedEnv(tempDir) {
  // Strip process.env secrets (DATABASE_URL, JWT_SECRET, GEMINI_API_KEY, etc.)
  return {
    PATH: process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    HOME: tempDir,
    TMPDIR: tempDir,
    TEMP: tempDir,
    TMP: tempDir,
    LANG: 'C.UTF-8',
  };
}

function spawnCommand(executable, args, cwd, stdinText, options = {}) {
  const timeoutMs = options.timeoutMs ?? EXECUTION_TIMEOUT_MS;
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let truncated = false;
    let settled = false;

    const child = spawn(executable, args, {
      cwd,
      env: buildSanitizedEnv(cwd),
      shell: options.shell ?? false,
      windowsVerbatimArguments: options.windowsVerbatimArguments,
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      resolve({
        stdout,
        stderr: `${stderr}\nProcess timed out after ${timeoutMs / 1000}s.`.trim(),
        exitCode: 124,
        enoent: false,
      });
    }, timeoutMs);

    const append = (current, chunk) => {
      if (current.length >= MAX_OUTPUT_BYTES) {
        truncated = true;
        return current;
      }
      const next = current + chunk.toString('utf8');
      if (next.length > MAX_OUTPUT_BYTES) {
        truncated = true;
        return `${next.slice(0, MAX_OUTPUT_BYTES)}\n... [output truncated]`;
      }
      return next;
    };

    child.stdout.on('data', (chunk) => {
      stdout = append(stdout, chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr = append(stderr, chunk);
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        stdout,
        stderr: err.message,
        exitCode: err.code === 'ENOENT' ? 127 : 1,
        enoent: err.code === 'ENOENT',
      });
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (truncated && !stderr.includes('[output truncated]')) {
        stderr = `${stderr}\n[output truncated]`.trim();
      }
      resolve({
        stdout,
        stderr,
        exitCode: code ?? 1,
        enoent: false,
      });
    });

    if (stdinText !== undefined) {
      child.stdin.write(stdinText);
    }
    child.stdin.end();
  });
}

async function runFirstAvailable(candidates, args, cwd, stdinText, options = {}) {
  for (const tool of candidates) {
    const result = await spawnCommand(tool, args, cwd, stdinText, options);
    if (!result.enoent) {
      return { result, tool };
    }
  }
  return null;
}

async function runShellCommand(command, cwd) {
  const trimmed = command.trim();

  if (trimmed === 'ls' || trimmed === 'dir') {
    const entries = await fs.readdir(cwd);
    return {
      ok: true,
      stdout: entries.join('  '),
      stderr: '',
      exitCode: 0,
      executedCommand: trimmed,
    };
  }

  if (trimmed === 'pwd') {
    return {
      ok: true,
      stdout: cwd,
      stderr: '',
      exitCode: 0,
      executedCommand: trimmed,
    };
  }

  if (trimmed.startsWith('cat ')) {
    const target = trimmed.slice(4).trim();
    try {
      const targetPath = resolveSafePath(cwd, target);
      const content = await fs.readFile(targetPath, 'utf8');
      return {
        ok: true,
        stdout: content,
        stderr: '',
        exitCode: 0,
        executedCommand: trimmed,
      };
    } catch {
      return {
        ok: false,
        stdout: '',
        stderr: `cat: ${target}: No such file`,
        exitCode: 1,
        executedCommand: trimmed,
      };
    }
  }

  const isWin = process.platform === 'win32';
  const normalizedCommand = isWin
    ? trimmed.replace(/(^|&&\s*|\|\|\s*|;\s*)\.\/([A-Za-z0-9_.-]+)/g, '$1$2')
    : trimmed;

  const isCompileCmd = /^(?:clang\+\+|g\+\+|clang|gcc)\b/i.test(normalizedCommand);
  const res = isWin
    ? await spawnCommand('cmd.exe', ['/d', '/s', '/c', `"${normalizedCommand}"`], cwd, undefined, {
        windowsVerbatimArguments: true,
        timeoutMs: isCompileCmd ? COMPILE_TIMEOUT_MS : EXECUTION_TIMEOUT_MS,
      })
    : await spawnCommand('/bin/sh', ['-c', normalizedCommand], cwd, undefined, {
        timeoutMs: isCompileCmd ? COMPILE_TIMEOUT_MS : EXECUTION_TIMEOUT_MS,
      });

  const missingMatch = res.stderr.match(
    /'([^']+)' is not recognized as an internal or external command|([A-Za-z0-9_+-]+): command not found/,
  );
  const missingTool = missingMatch ? (missingMatch[1] || missingMatch[2]) : null;

  return {
    ok: res.exitCode === 0,
    stdout: res.stdout.trimEnd(),
    stderr: res.stderr.trimEnd(),
    exitCode: res.exitCode,
    executedCommand: trimmed,
    missingTool,
  };
}

async function runActiveFile(activeFile, cwd) {
  const safePath = resolveSafePath(cwd, activeFile);
  const relFile = path.relative(cwd, safePath);
  const ext = path.extname(relFile).toLowerCase();

  if (ext === '.py') {
    const attempt = await runFirstAvailable(
      process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python'],
      [relFile],
      cwd,
    );
    if (!attempt) {
      return {
        ok: false,
        stdout: '',
        stderr: 'Python is not installed or not on PATH.',
        exitCode: 127,
        executedCommand: `python ${relFile}`,
        missingTool: 'python',
      };
    }
    return {
      ok: attempt.result.exitCode === 0,
      stdout: attempt.result.stdout.trimEnd(),
      stderr: attempt.result.stderr.trimEnd(),
      exitCode: attempt.result.exitCode,
      executedCommand: `${attempt.tool} ${relFile}`,
    };
  }

  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
    const res = await spawnCommand(process.execPath, [relFile], cwd);
    return {
      ok: res.exitCode === 0,
      stdout: res.stdout.trimEnd(),
      stderr: res.stderr.trimEnd(),
      exitCode: res.exitCode,
      executedCommand: `node ${relFile}`,
    };
  }

  if (ext === '.ts' || ext === '.mts') {
    const res = await spawnCommand(process.execPath, ['--experimental-strip-types', relFile], cwd);
    return {
      ok: res.exitCode === 0,
      stdout: res.stdout.trimEnd(),
      stderr: res.stderr.trimEnd(),
      exitCode: res.exitCode,
      executedCommand: `node --experimental-strip-types ${relFile}`,
    };
  }

  if (ext === '.c' || ext === '.cpp' || ext === '.cc' || ext === '.cxx') {
    const isCpp = ext !== '.c';
    const compilers = isCpp ? ['clang++', 'g++', 'c++'] : ['clang', 'gcc', 'cc'];
    const exeName = process.platform === 'win32' ? 'program.exe' : 'program';
    const compileAttempt = await runFirstAvailable(compilers, [relFile, '-o', exeName], cwd, undefined, {
      timeoutMs: COMPILE_TIMEOUT_MS,
    });

    if (!compileAttempt) {
      const wanted = isCpp ? 'clang++ / g++' : 'clang / gcc';
      return {
        ok: false,
        stdout: '',
        stderr: `No ${isCpp ? 'C++' : 'C'} compiler found on PATH (looked for ${wanted}).`,
        exitCode: 127,
        executedCommand: `${compilers[0]} ${relFile} -o ${exeName}`,
        missingTool: compilers[0],
      };
    }

    const compileCmd = `${compileAttempt.tool} ${relFile} -o ${exeName}`;
    if (compileAttempt.result.exitCode !== 0) {
      return {
        ok: false,
        stdout: compileAttempt.result.stdout.trimEnd(),
        stderr: compileAttempt.result.stderr.trimEnd() || 'Compilation failed.',
        exitCode: compileAttempt.result.exitCode,
        executedCommand: compileCmd,
      };
    }

    const exePath = path.join(cwd, exeName);
    const runRes = await spawnCommand(exePath, [], cwd);
    const displayRun = process.platform === 'win32' ? exeName : `./${exeName}`;
    return {
      ok: runRes.exitCode === 0,
      stdout: [compileAttempt.result.stdout.trimEnd(), runRes.stdout.trimEnd()].filter(Boolean).join('\n'),
      stderr: [compileAttempt.result.stderr.trimEnd(), runRes.stderr.trimEnd()].filter(Boolean).join('\n'),
      exitCode: runRes.exitCode,
      executedCommand: `${compileCmd} && ${displayRun}`,
    };
  }

  if (ext === '.sh') {
    const attempt = await runFirstAvailable(['bash', 'sh'], [relFile], cwd);
    if (!attempt) {
      return {
        ok: false,
        stdout: '',
        stderr: 'bash is not installed or not on PATH.',
        exitCode: 127,
        executedCommand: `bash ${relFile}`,
        missingTool: 'bash',
      };
    }
    return {
      ok: attempt.result.exitCode === 0,
      stdout: attempt.result.stdout.trimEnd(),
      stderr: attempt.result.stderr.trimEnd(),
      exitCode: attempt.result.exitCode,
      executedCommand: `${attempt.tool} ${relFile}`,
    };
  }

  if (ext === '.ps1') {
    const attempt = await runFirstAvailable(
      ['powershell', 'pwsh'],
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', relFile],
      cwd,
    );
    if (!attempt) {
      return {
        ok: false,
        stdout: '',
        stderr: 'PowerShell is not available on PATH.',
        exitCode: 127,
        executedCommand: `powershell -File ${relFile}`,
        missingTool: 'powershell',
      };
    }
    return {
      ok: attempt.result.exitCode === 0,
      stdout: attempt.result.stdout.trimEnd(),
      stderr: attempt.result.stderr.trimEnd(),
      exitCode: attempt.result.exitCode,
      executedCommand: `${attempt.tool} -File ${relFile}`,
    };
  }

  if (ext === '.sql') {
    const sqlContent = await fs.readFile(safePath, 'utf8');
    const res = await spawnCommand('sqlite3', [':memory:'], cwd, sqlContent);
    if (res.enoent) {
      return {
        ok: false,
        stdout: '',
        stderr: 'sqlite3 is not installed or not on PATH.',
        exitCode: 127,
        executedCommand: `sqlite3 :memory: < ${relFile}`,
        missingTool: 'sqlite3',
      };
    }
    return {
      ok: res.exitCode === 0,
      stdout: res.stdout.trimEnd(),
      stderr: res.stderr.trimEnd(),
      exitCode: res.exitCode,
      executedCommand: `sqlite3 :memory: < ${relFile}`,
    };
  }

  return {
    ok: false,
    stdout: '',
    stderr: `No automatic runner configured for "${ext || relFile}". Type a command in the terminal below.`,
    exitCode: 1,
    executedCommand: relFile,
  };
}

export async function executeTerminalRequest(body = {}) {
  const files = body.files && typeof body.files === 'object' ? body.files : {};
  const activeFile = typeof body.activeFile === 'string' ? body.activeFile : '';
  const command = typeof body.command === 'string' ? body.command.trim() : '';

  const fileEntries = Object.entries(files).filter(
    ([filePath, content]) => Boolean(filePath) && typeof content === 'string',
  );
  if (fileEntries.length > MAX_FILES) {
    throw new Error(`Too many files (max ${MAX_FILES}).`);
  }
  const totalBytes = fileEntries.reduce((sum, [, content]) => sum + Buffer.byteLength(content, 'utf8'), 0);
  if (totalBytes > MAX_TOTAL_BYTES) {
    throw new Error('Workspace files exceed 2 MB limit.');
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cohortia-term-'));
  try {
    for (const [filePath, content] of fileEntries) {
      const target = resolveSafePath(tempDir, filePath);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, content, 'utf8');
    }

    return body.action === 'run' || !command
      ? await runActiveFile(activeFile, tempDir)
      : await runShellCommand(command, tempDir);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
