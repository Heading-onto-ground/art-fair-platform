import { readFileSync } from "fs";

const sql = readFileSync("prisma/sql/add-instagram-sync.sql", "utf8");
const forbidden = [/DROP\s+TABLE/i, /TRUNCATE/i, /DELETE\s+FROM/i];
const required = [
  'CREATE TABLE IF NOT EXISTS "InstagramConnection"',
  'CREATE TABLE IF NOT EXISTS "InstagramMedia"',
  'CREATE TABLE IF NOT EXISTS "InstagramDeletionRequest"',
  'CREATE TABLE IF NOT EXISTS "InstagramApiUsage"',
  'CREATE UNIQUE INDEX IF NOT EXISTS "InstagramMedia_connectionId_externalMediaId_key"',
];
const problems = [];
for (const pattern of forbidden) {
  if (pattern.test(sql)) problems.push(`forbidden ${pattern}`);
}
for (const phrase of required) {
  if (!sql.includes(phrase)) problems.push(`missing ${phrase}`);
}
if (!sql.includes("to_regclass('public.\"DiscoverReport\"')")) problems.push("discover report alter is not guarded");
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(JSON.stringify({
  dryRun: "static",
  appliedToDatabase: false,
  tablesPreservedOnRollback: ["InstagramConnection", "InstagramMedia", "InstagramDeletionRequest", "InstagramApiUsage"],
  statements: required.length,
}));
