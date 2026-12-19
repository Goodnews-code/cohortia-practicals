import http from 'node:http';
import crypto from 'node:crypto';
import { execute } from './sandbox.js';

const PORT = Number(process.env.PORT || 4000);
const SECRET = process.env.RUNNER_SECRET || '';
const MAX_CONCURRENT = Number(process.env.RUNNER_MAX_CONCURRENT || 4);
const MAX_QUEUE = Number(process.env.RUNNER_MAX_QUEUE || 20);
const MAX_BODY_BYTES = 3 * 1024 * 1024;

if (!SECRET || SECRET.length < 24) {
  console.error('RUNNER_SECRET must be set to a random string of at least 24 characters.');
  process.exit(1);
}

// In production the server must start as root with RUNNER_JOB_UID set, so every job runs as a
// different uid and cannot read this process's environment (RUNNER_SECRET) via /proc.
if (process.env.NODE_ENV === 'production' && !(process.env.RUNNER_JOB_UID && process.getuid?.() === 0)) {
  if (process.env.RUNNER_ALLOW_UNSAFE_NO_UID_DROP === 'true') {
    console.warn('WARNING: jobs run as the same user as the server and can read RUNNER_SECRET. Only acceptable because this service holds no other secrets.');
  } else {
    console.error('Refusing to start: in production the runner must run as root with RUNNER_JOB_UID set (see Dockerfile). '
      + 'If the platform blocks switching user, set RUNNER_ALLOW_UNSAFE_NO_UID_DROP=true to accept the risk.');
    process.exit(1);
  }
}

let running = 0;
const waiting = [];
function acquire() {
  if (running < MAX_CONCURRENT) { running += 1; return Promise.resolve(); }
  if (waiting.length >= MAX_QUEUE) return Promise.reject(new Error('busy'));
  return new Promise((resolve) => waiting.push(resolve));
}
function release() {
  const next = waiting.shift();
  if (next) next(); else running -= 1;
}

function authorized(req) {
  const header = String(req.headers.authorization || '');
  const given = Buffer.from(header.startsWith('Bearer ') ? header.slice(7) : '');
  const expected = Buffer.from(SECRET);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true, running, queued: waiting.length });
  if (req.method !== 'POST' || req.url !== '/v1/exec') return send(res, 404, { ok: false, error: 'Not found' });
  if (!authorized(req)) return send(res, 401, { ok: false, error: 'Unauthorized' });

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch (err) {
    return send(res, err.message === 'too_large' ? 413 : 400, { ok: false, error: 'Invalid request body' });
  }

  try {
    await acquire();
  } catch {
    return send(res, 503, { ok: false, error: 'Runner is busy. Try again in a moment.' });
  }
  try {
    send(res, 200, await execute(body));
  } catch (err) {
    send(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Execution failed' });
  } finally {
    release();
  }
});

server.requestTimeout = 90_000;
server.listen(PORT, () => console.log(`cohortia-runner listening on :${PORT} (max ${MAX_CONCURRENT} concurrent)`));
const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
