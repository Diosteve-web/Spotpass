import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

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

let localPrisma: PrismaClient | undefined;

function getPrismaClient() {
  const cachedPrisma = globalForPrisma.prisma ?? localPrisma;
  if (cachedPrisma && "payout" in cachedPrisma) {
    return cachedPrisma;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add it to the Vercel project environment variables to use database features.",
    );
  }

  const pool =
    globalForPrisma.prismaPool ??
    new Pool({
      connectionString: getConnectionStringWithExplicitSslMode(connectionString),
      max: 5,
      connectionTimeoutMillis: 15_000,
      idleTimeoutMillis: 30_000,
    });

  if (!globalForPrisma.prismaPool) {
    pool.on("error", (err) => {
      console.warn("PostgreSQL pool error:", err.message);
    });
  }

  const adapter = globalForPrisma.prismaAdapter ?? new PrismaPg(pool);
  const prismaClient = new PrismaClient({ adapter });
  localPrisma = prismaClient;

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = prismaClient;
    globalForPrisma.prismaPool = pool;
    globalForPrisma.prismaAdapter = adapter;
  }

  return prismaClient;
}

// Keep database setup out of module initialization. Next.js imports this module
// while collecting routes during builds, when database environment variables
// may not be available yet.
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = getPrismaClient();
    const value = Reflect.get(client, property, client);

    return typeof value === "function" ? value.bind(client) : value;
  },
});

export default prisma;
