import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";

const files = globSync([
  "packages/*/test/*.test.ts",
  "packages/*/test/*.test.tsx",
  "scripts/test/*.test.mjs",
]).sort();
if (files.length === 0) {
  throw new Error("No test files found");
}

const env = { ...process.env };
function full() {
  const result = spawnSync(
    process.execPath,
    ["--import", import.meta.resolve("tsx"), "--test", "--test-timeout=60000", ...files],
    { env, stdio: "inherit" },
  );
  if (result.error) {
    throw result.error;
  }
  return result.status ?? 1;
}

async function affected() {
  try {
    const { tia } = await import("@lucasacoutinho/tiacore/node");
    // Record whole files so suite hooks and shared fixtures run together.
    process.env.TIACORE_NODE_DISCOVERY_HOOKS = "0";
    const loader = new URL("./internal/test-loader.mjs", import.meta.url);
    process.env.NODE_OPTIONS = [env.NODE_OPTIONS, `--import=${loader.href}`]
      .filter(Boolean)
      .join(" ");
    const result = await tia({ files, cacheDir: ".artifacts/tiacore" }).run();
    if (result.success) {
      return 0;
    }
    if (result.executedTests.some((test) => test.state === "failed")) {
      return 1;
    }
    // Tiacore 3.0 can time out a whole file at 30s before Node reports a case.
    console.warn("Incomplete test run. Retrying the full suite with Node's 60s per-test timeout.");
  } catch (error) {
    console.warn("Selective tests unavailable. Running the full suite.", error);
  }
  return full();
}

process.exitCode = process.argv.includes("--affected") ? await affected() : full();
