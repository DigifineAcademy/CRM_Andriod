import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "./generated/prisma/client.js";
import { config } from "./config.js";

/** MySQL 8 connection from DATABASE_URL, e.g. mysql://crm:secret@localhost:3306/digifine_crm */
function mysqlConfig(url: string) {
  const u = new URL(url);
  return {
    host: u.hostname, port: Number(u.port || 3306),
    user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ""),
    connectionLimit: Number(u.searchParams.get("connection_limit") ?? 10),
    // MySQL 8 default login method over a non-TLS local connection
    allowPublicKeyRetrieval: true,
    ssl: u.searchParams.get("ssl") === "true" ? { rejectUnauthorized: true } : undefined,
  };
}

export const prisma = new PrismaClient({ adapter: new PrismaMariaDb(mysqlConfig(config.databaseUrl)) });

export * from "./generated/prisma/client.js";
