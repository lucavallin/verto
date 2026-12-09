import { existsSync, readFileSync } from "fs";
import path from "path";
import { parseEnv } from "util";

// Env files read by `npm run prebuild`, highest precedence first. A variable that is already set
// is never overridden, so the shell wins over .env.local, which wins over .env.
const ENV_FILES = [".env.local", ".env"];

type Env = Record<string, string | undefined>;

/**
 * Loads GH_PAT (and any other variables) from the env files in `dir`, if they exist.
 * Next.js does this for the app, but prebuild runs outside Next.js and has to do it itself.
 * @returns The paths of the files that were loaded.
 */
export const loadEnvFiles = (dir: string = process.cwd()): string[] => {
  const loaded: string[] = [];
  for (const file of ENV_FILES) {
    const filePath = path.join(dir, file);
    if (!existsSync(filePath)) continue;

    const variables = parseEnv(readFileSync(filePath, "utf8")) as Record<string, string>;
    for (const [key, value] of Object.entries(variables)) {
      if (process.env[key] === undefined) process.env[key] = value;
    }
    loaded.push(filePath);
  }
  return loaded;
};

/**
 * Returns the GitHub token, or undefined when GH_PAT is unset or blank.
 */
export const getGitHubToken = (env: Env = process.env): string | undefined =>
  env.GH_PAT?.trim() || undefined;

const isTruthy = (value?: string) => !!value && !["0", "false"].includes(value.toLowerCase());

/**
 * Whether prebuild runs in CI or on Vercel, where a failure must fail the build instead of
 * silently deploying the committed (stale) data/data.json.
 */
export const isCI = (env: Env = process.env): boolean => isTruthy(env.CI) || isTruthy(env.VERCEL);
