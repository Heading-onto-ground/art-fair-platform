import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Prisma CLI (migrate / db push) should use DIRECT_URL when present.
// Runtime Prisma Client continues to read DATABASE_URL in lib/prisma.ts.
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DIRECT_URL ? env("DIRECT_URL") : env("DATABASE_URL"),
  },
});
