# Cohortia runner: executes untrusted student code. Holds NO application
# secrets (no database URL, JWT secret, AI keys). Only RUNNER_SECRET.
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    clang g++ gcc make python3 sqlite3 bash tini ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Unprivileged identity that student code runs as. The server itself starts as
# root only so it can drop each job to this uid; jobs cannot read the server's
# environment because they run under a different uid.
RUN groupadd --gid 10002 jobs && useradd --uid 10002 --gid 10002 --no-create-home --shell /usr/sbin/nologin jobs

WORKDIR /srv/runner
COPY package.json ./
COPY src ./src

RUN mkdir -p /sandbox && chmod 755 /sandbox
ENV NODE_ENV=production \
    PORT=4000 \
    RUNNER_WORK_DIR=/sandbox \
    RUNNER_JOB_UID=10002 \
    RUNNER_JOB_GID=10002

EXPOSE 4000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "src/server.js"]
