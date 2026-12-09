import { Source } from "../../types";
import { loadEnvFiles } from "../env";
import { describeError, main } from "../index";
import { processSource } from "../shared";
import { writeDataFile } from "../utils";

// Factories keep the real data sources (and the network) out of these tests
jest.mock("../shared", () => ({
  processSource: jest.fn(),
  getFilteredLanguages: jest.fn(() => []),
  getFilteredTags: jest.fn(() => [])
}));
jest.mock("../utils", () => ({ writeDataFile: jest.fn() }));
// Don't pick up a developer's own .env.local / .env
jest.mock("../env", () => ({ ...jest.requireActual("../env"), loadEnvFiles: jest.fn() }));

const githubSource: Source = {
  name: "GitHub",
  provider: "github",
  repositories: ["owner/repo"],
  labels: ["good first issue"]
};
const gitlabSource: Source = { ...githubSource, name: "GitLab", provider: "gitlab" };

const httpError = (status: number, message: string) =>
  Object.assign(new Error(message), { status });

describe("prebuild", () => {
  const originalEnv = process.env;
  let error: jest.SpyInstance;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.GH_PAT;
    delete process.env.CI;
    delete process.env.VERCEL;
    process.exitCode = undefined;
    (processSource as jest.Mock).mockResolvedValue([]);
    jest.spyOn(console, "log").mockImplementation(() => {});
    error = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = originalEnv;
    process.exitCode = undefined;
    jest.restoreAllMocks();
  });

  const errorOutput = () => error.mock.calls.map((args) => args.join(" ")).join("\n");

  it("loads the env files before checking GH_PAT", async () => {
    (loadEnvFiles as jest.Mock).mockImplementationOnce(() => {
      process.env.GH_PAT = "ghp_from_file";
      return [".env.local"];
    });
    await main([githubSource]);
    expect(processSource).toHaveBeenCalledWith(githubSource);
    expect(writeDataFile).toHaveBeenCalled();
  });

  it("explains that GH_PAT is missing instead of calling GitHub", async () => {
    await main([githubSource]);
    expect(processSource).not.toHaveBeenCalled();
    expect(writeDataFile).not.toHaveBeenCalled();
    expect(errorOutput()).toContain("GH_PAT is not set");
    expect(errorOutput()).toContain(".env.local");
    // Locally the build keeps going with the committed data
    expect(process.exitCode).toBeUndefined();
    expect(errorOutput()).toContain("data/data.json was left unchanged");
  });

  it.each(["", "   "])("treats a blank GH_PAT (%p) as missing", async (token) => {
    process.env.GH_PAT = token;
    await main([githubSource]);
    expect(processSource).not.toHaveBeenCalled();
    expect(errorOutput()).toContain("GH_PAT is not set");
  });

  it("fails the build in CI when GH_PAT is missing", async () => {
    process.env.CI = "true";
    await main([githubSource]);
    expect(process.exitCode).toBe(1);
    expect(writeDataFile).not.toHaveBeenCalled();
  });

  it("does not need GH_PAT for GitLab-only sources", async () => {
    await main([gitlabSource]);
    expect(processSource).toHaveBeenCalledWith(gitlabSource);
    expect(writeDataFile).toHaveBeenCalledWith({ repositories: [], languages: [], tags: [] });
    expect(error).not.toHaveBeenCalled();
  });

  it("reports a rejected token clearly and keeps the existing data", async () => {
    process.env.GH_PAT = "ghp_expired";
    (processSource as jest.Mock).mockRejectedValue(httpError(401, "Bad credentials"));
    await main([githubSource]);
    expect(writeDataFile).not.toHaveBeenCalled();
    expect(errorOutput()).toContain("GitHub rejected GH_PAT (HTTP 401: Bad credentials)");
    expect(process.exitCode).toBeUndefined();
  });

  it("fails the build in CI when fetching data fails", async () => {
    process.env.GH_PAT = "ghp_token";
    process.env.VERCEL = "1";
    (processSource as jest.Mock).mockRejectedValue(httpError(502, "Bad Gateway"));
    await main([githubSource]);
    expect(errorOutput()).toContain("Data generation failed: Bad Gateway (HTTP 502)");
    expect(process.exitCode).toBe(1);
  });
});

describe("describeError", () => {
  it.each([
    [httpError(401, "Bad credentials"), "GitHub rejected GH_PAT (HTTP 401: Bad credentials)"],
    [httpError(403, "Forbidden"), "Forbidden (HTTP 403)"],
    [new Error("GraphQL query is invalid"), "GraphQL query is invalid"],
    ["something odd", "something odd"]
  ])("%p", (input, expected) => {
    expect(describeError(input)).toContain(expected);
  });
});
