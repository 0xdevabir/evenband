import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The engine is pure: it must stay free of the database, Next.js and React.
    files: ["src/engine/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["next", "next/*", "react", "react-dom", "@/db/*", "@/server/*", "drizzle-orm*", "better-sqlite3"] },
      ],
    },
  },
  globalIgnores([".next/**", "next-env.d.ts", "coverage/**", "test-results/**", "playwright-report/**"]),
]);
