import "dotenv/config"
import { resolve } from "node:path"
import { defineConfig } from "prisma/config"

const file = process.env.DATABASE_URL ?? "file:./db/local-movieroll.db"
if (!file.startsWith("file:")) throw new Error("DATABASE_URL must reference a local SQLite file.")

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: { url: "file:" + resolve(file.slice(5)).replaceAll("\\", "/") },
})
