import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    // Prisma generate does not connect to the database, so keep this optional
    // for build environments. Database commands still require DIRECT_URL.
    url: process.env.DIRECT_URL,
  },
});
