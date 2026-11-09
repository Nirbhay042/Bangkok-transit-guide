import { defineConfig } from "drizzle-kit";
import path from "path";
import { resolveDatabaseConnectionConfig } from "./src/environment";

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: {
    url: resolveDatabaseConnectionConfig().connectionString,
  },
});
