# Cohortia API. Build context is the app/ directory:
#   docker build -f backend/Dockerfile -t cohortia-api app
#
# This image deliberately has NO compilers or language runtimes for learner code.
# Learner code runs in the separate runner image (app/runner), which holds no secrets.
FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app/backend

# Reproducible install from the lockfile.
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

COPY backend/src ./src
COPY backend/scripts ./scripts
# Practical manifests read by learning.js (APP_ROOT/generated/learning-board-practicals).
# Generate them first (npm run practical:generate) or point COHORTIA_PRACTICALS_DIR elsewhere.
COPY generated /app/generated

RUN apt-get update && apt-get install -y --no-install-recommends tini ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --create-home --shell /bin/bash cohortia \
  && chown -R cohortia:cohortia /app
USER cohortia

EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["npm", "start"]
