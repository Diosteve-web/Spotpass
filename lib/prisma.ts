import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

function getConnectionStringWithExplicitSslMode(value: string) {
  const url = new URL(value);
  const sslMode = url.searchParams.get("sslmode")?.toLowerCase();

  if (sslMode && ["prefer", "require", "verify-ca"].includes(sslMode)) {
    url.searchParams.set("sslmode", "verify-full");
  }

  return url.toString();
}

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
  prismaPool?: Pool;
  prismaAdapter?: PrismaPg;
};

const pool =
  globalForPrisma.prismaPool ??
  new Pool({
    connectionString: getConnectionStringWithExplicitSslMode(connectionString),
    max: 5,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 30_000,
  });

pool.on("error", (err) => {
  console.warn("PostgreSQL pool error:", err.message);
});

const adapter = globalForPrisma.prismaAdapter ?? new PrismaPg(pool);

const cachedPrisma = globalForPrisma.prisma;
const hasLatestModels = Boolean(cachedPrisma && "payout" in cachedPrisma);

export const prisma = hasLatestModels
  ? cachedPrisma!
  : new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaPool = pool;
  globalForPrisma.prismaAdapter = adapter;
}

export default prisma;
