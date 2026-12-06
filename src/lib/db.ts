import { resolve } from "node:path"
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3"
import { PrismaClient } from "@/generated/prisma/client"

const globalForPrisma = globalThis as typeof globalThis & { prisma?: PrismaClient }
const file = process.env.DATABASE_URL ?? "file:./db/local-movieroll.db"
if (!file.startsWith("file:")) throw new Error("DATABASE_URL must reference a local SQLite file.")

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: "file:" + resolve(file.slice(5)).replaceAll("\\", "/") }, { timestampFormat: "unixepoch-ms" }),
})

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma
