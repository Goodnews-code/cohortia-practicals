FROM node:22-bookworm-slim

# Install compilers and script runtimes for the Unified Terminal
RUN apt-get update && apt-get install -y --no-install-recommends \
    clang \
    g++ \
    gcc \
    python3 \
    sqlite3 \
    bash \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY src ./src

# Run as non-root user in production
RUN useradd --create-home --shell /bin/bash cohortia && chown -R cohortia:cohortia /app
USER cohortia

ENV NODE_ENV=production
EXPOSE 3000

CMD ["npm", "start"]
