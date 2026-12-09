import config from "../config.json";
import { Data, Repository as RepositoryModel, Source as SourceModel } from "../types";
import { getGitHubToken, isCI, loadEnvFiles } from "./env";
import { getFilteredLanguages, getFilteredTags, processSource } from "./shared";
import { writeDataFile } from "./utils";

const MISSING_GH_PAT_MESSAGE = [
  "GH_PAT is not set, so GitHub repositories cannot be fetched.",
  "Set it to a GitHub Personal Access Token in your shell or in .env.local, for example:",
  "  GH_PAT=<your token> npm run prebuild"
].join("\n");

/**
 * Turns an error from the data sources into a short, actionable message.
 */
export const describeError = (error: unknown): string => {
  if (!(error instanceof Error)) return String(error);

  const status = (error as { status?: unknown }).status;
  if (status === 401) {
    return `GitHub rejected GH_PAT (HTTP 401: ${error.message}). Check that the token is valid and has not expired.`;
  }
  return typeof status === "number" ? `${error.message} (HTTP ${status})` : error.message;
};

/**
 * Reports a failure. In CI and on Vercel the build fails, so that a deployment never silently
 * ships the committed data/data.json; locally the existing file is kept so the app still builds.
 */
const fail = (message: string) => {
  console.error(`❌ ${message}`);
  if (isCI()) {
    process.exitCode = 1;
  } else {
    console.error("The existing data/data.json was left unchanged.");
  }
};

export const main = async (sources: SourceModel[] = config as SourceModel[]) => {
  console.log(
    "⚠️ This command must be run from the root of the project directory with `npm run prebuild`"
  );

  loadEnvFiles();
  if (sources.some((source) => source.provider === "github") && !getGitHubToken()) {
    fail(MISSING_GH_PAT_MESSAGE);
    return;
  }

  try {
    // Get data from all sources defined in config.json
    const repositories = await sources.reduce<Promise<RepositoryModel[]>>(
      async (repoData, source) => {
        return repoData.then(async (repos) => {
          const repositories = await processSource(source);
          return [...repos, ...repositories];
        });
      },
      Promise.resolve([])
    );

    // Get a list of distinct languages with counts for use with filtering in the UI
    const filteredLanguages = getFilteredLanguages(repositories);

    // Get a list of distinct tags with counts for use with filtering in the UI
    const filteredTags = getFilteredTags(repositories);

    const data: Data = {
      // Sort the repositories randomly so that the list isn't always the same
      repositories: repositories.sort(() => Math.random() - 0.5),
      languages: filteredLanguages,
      tags: filteredTags
    };

    await writeDataFile(data);

    console.log("Data generation complete.");
  } catch (e) {
    fail(`Data generation failed: ${describeError(e)}`);
  }
};

// Run only when executed directly (`npm run prebuild`), not when imported by tests
if (require.main === module) {
  main();
}
