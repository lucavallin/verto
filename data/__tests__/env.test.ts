import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { getGitHubToken, isCI, loadEnvFiles } from "../env";

describe("env", () => {
  describe("loadEnvFiles", () => {
    let dir: string;
    const originalEnv = process.env;

    beforeEach(() => {
      dir = mkdtempSync(path.join(tmpdir(), "verto-env-"));
      process.env = { ...originalEnv };
      delete process.env.GH_PAT;
      delete process.env.VERTO_TEST_ONLY_IN_ENV;
    });

    afterEach(() => {
      process.env = originalEnv;
      rmSync(dir, { recursive: true, force: true });
    });

    it("loads nothing when there are no env files", () => {
      expect(loadEnvFiles(dir)).toEqual([]);
      expect(process.env.GH_PAT).toBeUndefined();
    });

    it("loads GH_PAT from .env", () => {
      writeFileSync(path.join(dir, ".env"), "GH_PAT=from-env\n");
      expect(loadEnvFiles(dir)).toEqual([path.join(dir, ".env")]);
      expect(process.env.GH_PAT).toBe("from-env");
    });

    it("prefers .env.local over .env, and still loads other variables from .env", () => {
      writeFileSync(path.join(dir, ".env"), "GH_PAT=from-env\nVERTO_TEST_ONLY_IN_ENV=yes\n");
      writeFileSync(path.join(dir, ".env.local"), "GH_PAT=from-env-local\n");
      loadEnvFiles(dir);
      expect(process.env.GH_PAT).toBe("from-env-local");
      expect(process.env.VERTO_TEST_ONLY_IN_ENV).toBe("yes");
    });

    it("never overrides a variable that is already set in the shell", () => {
      writeFileSync(path.join(dir, ".env.local"), "GH_PAT=from-env-local\n");
      process.env.GH_PAT = "from-shell";
      loadEnvFiles(dir);
      expect(process.env.GH_PAT).toBe("from-shell");
    });
  });

  describe("getGitHubToken", () => {
    it("returns the trimmed token", () => {
      expect(getGitHubToken({ GH_PAT: "  ghp_token \n" })).toBe("ghp_token");
    });

    it.each([undefined, "", "   "])("returns undefined for %p", (value) => {
      expect(getGitHubToken({ GH_PAT: value })).toBeUndefined();
    });
  });

  describe("isCI", () => {
    it.each([
      [{ CI: "true" }, true],
      [{ CI: "1" }, true],
      [{ VERCEL: "1" }, true],
      [{ CI: "false" }, false],
      [{ CI: "0" }, false],
      [{}, false]
    ])("%p -> %p", (env, expected) => {
      expect(isCI(env)).toBe(expected);
    });
  });
});
