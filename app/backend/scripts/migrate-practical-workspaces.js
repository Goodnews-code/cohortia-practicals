#!/usr/bin/env node
// Creates the practical_workspaces table (idempotent). Run once per database:
//   npm run db:migrate-practical-workspaces
import 'dotenv/config';
import { createClient } from '@libsql/client';

const client = createClient({
  url: process.env.DATABASE_URL || 'file:./cohortia.db',
  authToken: process.env.DATABASE_AUTH_TOKEN,
});

await client.execute(`CREATE TABLE IF NOT EXISTS practical_workspaces (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  practical_id TEXT NOT NULL,
  files TEXT NOT NULL DEFAULT '{}',
  cwd TEXT NOT NULL DEFAULT '.',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`);
await client.execute(
  'CREATE UNIQUE INDEX IF NOT EXISTS practical_workspaces_user_practical_unique ON practical_workspaces (user_id, practical_id)',
);
console.log('practical_workspaces ready.');
client.close();
