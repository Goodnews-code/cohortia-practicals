# Cohortia runner

Executes learner code for the practical terminal. It is a separate service on purpose:
the API holds every secret (database token, JWT secret, AI keys); the runner holds only
`RUNNER_SECRET`, so a student's program can never reach them.

- `POST /v1/exec` (Bearer `RUNNER_SECRET`): `{ files, action: 'run'|'command', activeFile, command, stdin, cwd }`
  returns `{ ok, stdout, stderr, exitCode, executedCommand, cwd, changedFiles, deletedFiles }`.
- Stateless: each request rebuilds the learner's files in a throw-away directory, runs, and returns what changed.
  The API stores the files and `cwd` in `practical_workspaces`, which is what gives continuity.
- Limits (run/compile timeouts adjustable via `RUNNER_RUN_TIMEOUT_MS` / `RUNNER_COMPILE_TIMEOUT_MS`): 10s run / 30s compile, 256 KB output, 2 MB workspace, CPU/memory/process/file-size ulimits,
  process-group kill, max `RUNNER_MAX_CONCURRENT` jobs (default 4) with a bounded queue.
- Jobs run as uid `RUNNER_JOB_UID` (10002 in the image), never as the server user.

Local: `RUNNER_SECRET=<24+ chars> npm start` here, and set `RUNNER_URL=http://localhost:4000` + the same
`RUNNER_SECRET` for the API. Tests: `npm test` (needs clang, python3, bash).

Not a hard security boundary: Render containers share a kernel. Before opening to untrusted public
signups, put this behind a microVM provider (Fly Machines, E2B, Cloudflare Containers) using the same
`/v1/exec` contract, and add network isolation for jobs.
