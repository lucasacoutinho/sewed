#!/usr/bin/env node
import {
  cpSync,
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const usage =
  "Usage: create-sewed <directory> [--name <package-name>] [--runtime electron|electrobun] [--local-packages <directory>]";
const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const template = join(packageRoot, "template");
const agent = process.env.npm_config_user_agent?.split("/")[0];
const manager = agent === "pnpm" || agent === "bun" ? agent : "npm";
const execute = { npm: "npx", pnpm: "pnpm exec", bun: "bunx" }[manager];

/**
 * @typedef {{ directory: string; name?: string; runtime?: "electron" | "electrobun"; localPackages?: string }} ScaffoldOptions
 * @param {readonly string[]} argv
 * @returns {{ kind: "help" } | { kind: "error"; error: string } | { kind: "create"; options: ScaffoldOptions }}
 */
const parse = (argv) => {
  let directory;
  let name;
  /** @type {"electron" | "electrobun" | undefined} */
  let runtime;
  let localPackages;
  const arguments_ = argv.values();
  for (const argument of arguments_) {
    if (argument === "--name") {
      const next = arguments_.next();
      if (next.done || next.value.startsWith("-")) {
        return { kind: "error", error: "--name requires a package name" };
      }
      name = next.value;
    } else if (argument === "--runtime") {
      const next = arguments_.next();
      if (next.done || (next.value !== "electron" && next.value !== "electrobun")) {
        return { kind: "error", error: "--runtime must be electron or electrobun" };
      }
      runtime = next.value;
    } else if (argument === "--local-packages") {
      const next = arguments_.next();
      if (next.done || next.value.startsWith("-")) {
        return { kind: "error", error: "--local-packages requires a directory" };
      }
      localPackages = resolve(next.value);
    } else if (argument === "--help" || argument === "-h") {
      return { kind: "help" };
    } else if (argument.startsWith("-")) {
      return { kind: "error", error: `Unknown option ${argument}` };
    } else if (directory === undefined) {
      directory = argument;
    } else {
      return { kind: "error", error: `Unexpected argument ${argument}` };
    }
  }
  if (directory === undefined) {
    return { kind: "error", error: "A target directory is required" };
  }
  return {
    kind: "create",
    options: {
      directory: resolve(directory),
      ...(name === undefined ? null : { name }),
      ...(runtime === undefined ? null : { runtime }),
      ...(localPackages === undefined ? null : { localPackages }),
    },
  };
};

/** @param {string} name */
const validName = (name) => /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/.test(name);

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** @param {string} source @param {string} directory @param {string} version */
const localDependencies = (source, directory, version) => {
  /** @type {unknown} */
  const manifest = JSON.parse(source);
  if (!isRecord(manifest)) {
    throw new Error("Scaffold package.json must contain an object");
  }
  for (const field of ["dependencies", "devDependencies"]) {
    const dependencies = manifest[field];
    if (dependencies === undefined) {
      continue;
    }
    if (!isRecord(dependencies)) {
      throw new Error(`Scaffold ${field} must contain an object`);
    }
    for (const name of Object.keys(dependencies)) {
      if (!name.startsWith("@sewed/")) {
        continue;
      }
      const archive = resolve(
        directory,
        `${name.replace(/^@/, "").replaceAll("/", "-")}-${version}.tgz`,
      );
      if (!existsSync(archive) || !statSync(archive).isFile()) {
        throw new Error(`Missing local package archive ${archive}`);
      }
      const file = process.platform === "win32" ? archive.replaceAll("\\", "/") : archive;
      dependencies[name] = `file:${file}`;
    }
  }
  return `${JSON.stringify(manifest, null, 2)}\n`;
};

/** @param {string} staging @param {string} packageName @param {string} version @param {string | undefined} localPackages */
const applyElectrobunRuntime = (staging, packageName, version, localPackages) => {
  const manifestPath = join(staging, "package.json");
  const raw = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (!isRecord(raw)) {
    throw new Error("Scaffold package.json must contain an object");
  }
  const deps = isRecord(raw.dependencies) ? raw.dependencies : {};
  const devDeps = isRecord(raw.devDependencies) ? raw.devDependencies : {};
  if (!isRecord(raw.scripts)) {
    throw new Error("Scaffold package.json requires scripts");
  }
  raw.description = "An Electrobun application built with Sewed.";
  raw.scripts.start = raw.scripts.dev;
  deps["@sewed/electrobun"] = version;
  delete devDeps.electron;
  delete devDeps.esbuild;
  devDeps.electrobun = "^2.0.8";
  raw.dependencies = deps;
  raw.devDependencies = devDeps;
  const formatted = `${JSON.stringify(raw, null, 2)}\n`;
  writeFileSync(
    manifestPath,
    localPackages === undefined ? formatted : localDependencies(formatted, localPackages, version),
  );
  writeFileSync(
    join(staging, "electrobun.config.ts"),
    `export default {
  app: {
    name: ${JSON.stringify(packageName)},
    identifier: ${JSON.stringify(`dev.sewed.${packageName.replaceAll(/[^a-z0-9]+/gi, "-").replaceAll(/^-|-$/g, "") || "app"}`)},
    version: "0.0.1",
  },
  build: {
    mainProcess: "bun",
    bun: { entrypoint: "src/main/app.ts" },
    copy: {
      "dist/bun-worker/clock.js": "bun/worker/clock.js",
      ...(process.env.SEWED_RENDERER_URL ? {} : { "dist/renderer": "views/mainview" }),
    },
  },
  scripts: { preBuild: "scripts/bundle-worker.ts" },
};
`,
  );
  writeFileSync(
    join(staging, "src/main/app.ts"),
    `import { Effect } from "effect";
import { Binding } from "@sewed/core";
import { App, BrowserWindow, Capability, WindowControls, Worker } from "@sewed/core/desktop";
import { run } from "@sewed/electrobun";
import { Clock, Controls, bindings } from "../shared/bindings.js";
import { ClockProtocol } from "../shared/contracts.js";

const program = Effect.gen(function* () {
  const clock = yield* Worker.spawn(
    Worker.entry(yield* App.asset("worker/clock"), ClockProtocol),
  );
  const win = yield* BrowserWindow.make({ title: ${JSON.stringify(packageName)}, width: 960, height: 640 });
  const controls = yield* Capability.serve(WindowControls.capability).pipe(
    Effect.provide(WindowControls.native(win)),
  );
  const entry = yield* App.renderer({ bindings });
  yield* win.webContents.load(entry, {
    bindings: [Binding.to(Clock, clock), Binding.to(Controls, controls)],
  });
});

run(program);
`,
  );
};

/** @param {ScaffoldOptions} options */
export const scaffold = ({ directory, name, runtime = "electron", localPackages }) => {
  const packageName = name ?? basename(directory);
  if (!validName(packageName)) {
    throw new Error(`Invalid package name ${packageName}`);
  }
  if (existsSync(directory) && readdirSync(directory).length > 0) {
    throw new Error(`${directory} exists and is not empty`);
  }
  /** @type {unknown} */
  const own = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));
  if (
    own === null ||
    typeof own !== "object" ||
    !("version" in own) ||
    typeof own.version !== "string" ||
    own.version === ""
  ) {
    throw new Error("@sewed/create package.json requires a version string");
  }
  const version = own.version;
  /** @param {string} path */
  const render = (path) =>
    readFileSync(path, "utf8")
      .replaceAll("{{name}}", packageName)
      .replaceAll("{{version}}", version)
      .replaceAll("{{manager}}", manager)
      .replaceAll("{{exec}}", execute);
  const localManifest =
    localPackages === undefined
      ? undefined
      : localDependencies(render(join(template, "package.json")), localPackages, version);
  const mode = existsSync(directory) ? statSync(directory).mode & 0o777 : 0o777 & ~process.umask();
  mkdirSync(dirname(directory), { recursive: true });
  const staging = mkdtempSync(join(dirname(directory), ".create-sewed-"));
  let removedEmpty = false;
  try {
    cpSync(template, staging, { recursive: true });
    if (runtime === "electrobun") {
      cpSync(join(packageRoot, "template-electrobun"), staging, { recursive: true });
    }
    renameSync(join(staging, "_gitignore"), join(staging, ".gitignore"));
    for (const file of ["package.json", "README.md"]) {
      const path = join(staging, file);
      const source =
        file === "package.json" && localManifest !== undefined ? localManifest : render(path);
      writeFileSync(path, source);
    }
    if (runtime === "electrobun") {
      applyElectrobunRuntime(staging, packageName, version, localPackages);
    }
    chmodSync(staging, mode);
    if (existsSync(directory)) {
      rmdirSync(directory);
      removedEmpty = true;
    }
    renameSync(staging, directory);
  } catch (error) {
    if (removedEmpty && !existsSync(directory)) {
      mkdirSync(directory, { mode });
    }
    throw error;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  return { directory, packageName };
};

const main = () => {
  const options = parse(process.argv.slice(2));
  if (options.kind === "help") {
    console.log(usage);
    return 0;
  }
  if (options.kind === "error") {
    console.error(`${options.error}\n${usage}`);
    return 1;
  }
  try {
    const result = scaffold(options.options);
    console.log(`Created ${result.packageName} in ${result.directory}`);
    console.log("Next steps:");
    console.log(`  cd ${result.directory}`);
    console.log(`  ${manager} install`);
    console.log(`  ${manager} run dev`);
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
};

// A package manager's bin link and a symlinked directory both reach this file by another path.
if (
  process.argv[1] !== undefined &&
  realpathSync(process.argv[1]) === realpathSync(import.meta.filename)
) {
  process.exitCode = main();
}
