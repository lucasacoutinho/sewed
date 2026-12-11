import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export type AotMode = "compile" | "bytecode" | "native";

export type AotExplainMode = "text" | "json" | "guards" | "allocations" | "forms" | "trim";

export type AotHardenOption = "proof-checks" | "ignore-told-ranges";

export interface AotTrimOptions {
  /** Keep specific features/builtins that `--trim` would otherwise strip. */
  readonly allow?: readonly string[];
  /** Explicitly strip specific features/builtins under `--trim`. */
  readonly remove?: readonly string[];
  /** Restrict bundled ICU/Intl locales (e.g. `"en"` or `"en,pt-BR"`). */
  readonly locales?: string;
}

export interface AotBuildOptions {
  /** Built Electrobun app bundle directory (e.g. `build/dev-linux-x64/MyApp-dev` or `MyApp.app/Contents`). */
  readonly appDir: string;
  /** Sewed Electrobun main entrypoint (e.g. `src/main/app.ts`). */
  readonly entrypoint: string;
  /**
   * AOT mode:
   * - `"compile"` (default): compiles the native launcher and Sewed main entrypoint into a single
   *   native executable with embedded JavaScriptCore bytecode (`bun build --compile --bytecode --format=esm`).
   * - `"bytecode"`: compiles the main entrypoint to precompiled `.jsc` bytecode (`bun build --target=bun --bytecode --format=cjs`)
   *   inside `Resources/app/bun/` for Electrobun's default launcher.
   * - `"native"`: compiles using Bun's native machine-code AOT compiler (`bun build --compile --aot`),
   *   resolving package `"aot"` TypeScript exports directly (requires Bun with `--aot` support).
   */
  readonly mode?: AotMode;
  /** Path to `.hutch/devkit` for mapping `electrobun/*` imports during AOT builds (default `".hutch/devkit"`). */
  readonly devkitRoot?: string;
  /** Optional map of output filename (e.g. `"worker.cjs"`) to source entrypoint, AOT-compiled to `.cjs` + `.cjs.jsc` in `Resources/app/bun/`. */
  readonly workers?: Readonly<Record<string, string>>;
  /** Optional map of output filename (e.g. `"utility.cjs"`) to source entrypoint, AOT-compiled to `.cjs` + `.cjs.jsc` in `Resources/app/bun/`. */
  readonly utilities?: Readonly<Record<string, string>>;
  /** Explicit Bun binary path; defaults to the bundle's own `bin/bun` or `MacOS/bun` so bytecode ABI matches exactly. */
  readonly bunPath?: string;
  /** Output executable name in `"compile"` and `"native"` modes (defaults to `"launcher"` or `"launcher.exe"` on Windows). */
  readonly binaryName?: string;
  /** Remove `bin/bun`, `Resources/main.js`, and `Resources/app/bun/index.js` after standalone compilation succeeds (default `true`). */
  readonly pruneInterpreter?: boolean;
  /** Remove Electrobun's optional updater/uninstaller tools (`Resources/uninstall`, `bin/zig-zstd`, `bin/bspatch`, ~26 MB on Linux) for apps that distribute externally (default `false`). */
  readonly pruneUpdaterTools?: boolean;
  /** Optional relative filenames inside `Resources/app/bun/` to delete after compiling sidecar workers/utilities (e.g. stale `.mjs` sources replaced by AOT `.cjs` + `.cjs.jsc`). */
  readonly pruneBundleAssets?: readonly string[];
  /** Minify bundled code before compilation (default `true`). */
  readonly minify?: boolean;
  /** Optional Bun `--bytecode-depth` value (used in `"compile"` and `"bytecode"` modes). */
  readonly bytecodeDepth?: number;
  /** Optional Bun `--bytecode-order` profile files for PGO bytecode layout (used in `"compile"` mode). */
  readonly bytecodeOrder?: readonly string[];
  /** Optional Bun `--compile-jit-policy` multiplier (used in `"compile"` mode; paired with automatic `Bun.unsafe.setJITPolicy(1)` after startup). */
  readonly jitPolicy?: number;
  /** Enable runtime `.env` autoloading in standalone executables (default `false` -> passes `--no-compile-autoload-dotenv`). */
  readonly autoloadDotenv?: boolean;
  /** Enable runtime `bunfig.toml` autoloading in standalone executables (default `false` -> passes `--no-compile-autoload-bunfig`). */
  readonly autoloadBunfig?: boolean;
  /** Enable runtime `tsconfig.json` autoloading in standalone executables (default `false`). */
  readonly autoloadTsconfig?: boolean;
  /** Enable runtime `package.json` autoloading in standalone executables (default `false`). */
  readonly autoloadPackageJson?: boolean;
  /** Retain deprecated mutable setters on bundled ESM namespace objects (default `false` -> passes `--no-deprecated-namespace-object-setters`). */
  readonly deprecatedNamespaceSetters?: boolean;
  /** Enable Bun AOT binary trimming (`--trim`, plus optional `allow`, `remove`, `locales`) in `"native"` mode. */
  readonly trim?: boolean | AotTrimOptions;
  /** Optional Bun native AOT PGO order files (`--aot-order=...`) in `"native"` mode. */
  readonly aotOrder?: readonly string[];
  /** Record native AOT startup order (`--aot-record-order`) in `"native"` mode. */
  readonly aotRecordOrder?: boolean;
  /** Optional Bun native AOT hardening passes (`--aot-harden=...`) in `"native"` mode. */
  readonly aotHarden?: readonly AotHardenOption[];
  /** Emit Bun native AOT compiler diagnostics (`--explain` or `--explain=<mode>`) in `"native"` mode. */
  readonly explain?: boolean | AotExplainMode;
  /** Disallow `eval`/`new Function` code generation (`--disallow-code-generation-from-strings` or `=strict`) in `"native"` mode. */
  readonly disallowCodeGenerationFromStrings?: boolean | "strict";
  /** Working directory for resolving relative paths (default `process.cwd()`). */
  readonly cwd?: string;
}

export interface RecordBytecodeOrderOptions {
  /** Path to the compiled Electrobun AOT executable (e.g. `result.outputPath` from `buildAot`). */
  readonly binaryPath: string;
  /** Destination path for the recorded Bun PGO bytecode order file. */
  readonly outputPath: string;
  /** Startup sampling duration in milliseconds before the launcher flushes the order file (default `800`). */
  readonly durationMs?: number;
  /** Maximum wall-clock timeout in milliseconds for the recording process (default `15000`). */
  readonly timeoutMs?: number;
  /** Optional extra environment variables passed to the recording process. */
  readonly env?: Readonly<Record<string, string>>;
  /** Working directory for resolving relative paths (default `process.cwd()`). */
  readonly cwd?: string;
}

export interface RecordBytecodeOrderResult {
  readonly outputPath: string;
  readonly bytes: number;
  readonly entries: number;
}

export interface CheckAotOptions {
  /** Sewed Electrobun main entrypoint to analyze with `bun check --aot`. */
  readonly entrypoint: string;
  /** Optional path to `.hutch/devkit` for mapping `electrobun/*` imports (default `".hutch/devkit"`). */
  readonly devkitRoot?: string;
  /** Explicit Bun binary path (default `"bun"`). */
  readonly bunPath?: string;
  /** Optional `--explain` mode for AOT diagnostics. */
  readonly explain?: boolean | AotExplainMode;
  /** Working directory for resolving relative paths (default `process.cwd()`). */
  readonly cwd?: string;
}

export interface CheckAotResult {
  readonly ok: boolean;
  readonly supported: boolean;
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface BundleLayout {
  readonly appDir: string;
  readonly binDir: string;
  readonly resourcesDir: string;
  readonly bunDir: string;
  readonly bundledBun: string;
  readonly defaultBinaryName: string;
}

export interface AotBuildResult {
  readonly mode: AotMode;
  readonly appDir: string;
  readonly outputPath: string;
  readonly outputBytes: number;
  readonly compiledAssets: readonly string[];
  readonly prunedFiles: readonly string[];
}

interface DevkitManifest {
  readonly exports?: Record<string, unknown>;
}

const isWithin = (root: string, candidate: string): boolean => {
  const rel = relative(root, candidate);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
};

const safeAssetName = (name: string): string => {
  if (
    name === "" ||
    name.includes("/") ||
    name.includes("\\") ||
    name === "." ||
    name === ".." ||
    name.includes("\0")
  ) {
    throw new Error(`Invalid AOT asset filename: ${JSON.stringify(name)}`);
  }
  return name;
};

/**
 * Resolves the binary, Resources, and `app/bun` directories inside a built Electrobun app bundle
 * on Linux, Windows, and macOS (`.app` or `.app/Contents`).
 */
export const resolveBundleLayout = (appDir: string): BundleLayout => {
  const resolved = resolve(appDir);
  const macContents = existsSync(join(resolved, "Contents", "MacOS"))
    ? join(resolved, "Contents")
    : resolved;
  const isMacBundle = existsSync(join(macContents, "MacOS"));
  const binDir = isMacBundle ? join(macContents, "MacOS") : join(resolved, "bin");
  const resourcesDir = isMacBundle ? join(macContents, "Resources") : join(resolved, "Resources");
  const bunDir = join(resourcesDir, "app", "bun");
  const exeExt = process.platform === "win32" ? ".exe" : "";
  const bundledBun = join(binDir, `bun${exeExt}`);
  return {
    appDir: resolved,
    binDir,
    resourcesDir,
    bunDir,
    bundledBun,
    defaultBinaryName: `launcher${exeExt}`,
  };
};

const readDevkitPaths = (devkitRoot: string): Record<string, readonly [string]> => {
  const absoluteRoot = resolve(devkitRoot);
  const apiRoot = resolve(absoluteRoot, "api");
  const manifestPath = resolve(absoluteRoot, "package.json");
  let manifest: DevkitManifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as DevkitManifest;
  } catch (cause) {
    throw new Error(
      `Electrobun devkit not found at ${absoluteRoot}; run \`npx electrobun prepare\` before building AOT`,
      { cause },
    );
  }
  if (!manifest.exports || Array.isArray(manifest.exports)) {
    throw new Error(`Electrobun devkit has no export map at ${manifestPath}`);
  }
  const paths: Record<string, readonly [string]> = {};
  for (const [subpath, target] of Object.entries(manifest.exports)) {
    if (subpath !== "." && !subpath.startsWith("./")) {
      throw new Error(`Invalid Electrobun SDK export ${JSON.stringify(subpath)}`);
    }
    if (typeof target !== "string" || !target.startsWith("./api/")) {
      throw new Error(`Invalid Electrobun SDK target for ${JSON.stringify(subpath)}`);
    }
    const replacement = resolve(absoluteRoot, target);
    if (!isWithin(apiRoot, replacement)) {
      throw new Error(`Electrobun SDK target escapes devkit api root: ${subpath}`);
    }
    const specifier = subpath === "." ? "electrobun" : `electrobun/${subpath.slice(2)}`;
    paths[specifier] = [replacement];
  }
  return paths;
};

/**
 * Generates the minimal native FFI launcher source used by `bun build --compile --bytecode`
 * to start `libElectrobunCore` on the main OS thread while running the AOT-compiled Sewed
 * entrypoint in its embedded Worker.
 */
export const generateAotLauncherSource = (
  workerSpecifier: string,
): string => `import { dirname, join, resolve } from "node:path";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { dlopen, ptr, suffix } from "bun:ffi";

const binDir = dirname(process.execPath);
const resourcesDir = join(binDir, "..", "Resources");
const versionJson = join(resourcesDir, "version.json");
const meta = existsSync(versionJson)
  ? JSON.parse(readFileSync(versionJson, "utf8"))
  : {};
const identifier = typeof meta.identifier === "string" && meta.identifier.length > 0 ? meta.identifier : "dev.sewed.app";
const name = typeof meta.name === "string" && meta.name.length > 0 ? meta.name : "SewedApp";
const channel = meta.channel === "stable" || meta.channel === "canary" || meta.channel === "dev" ? meta.channel : "dev";
const preloadedLibs: unknown[] = [];

const tryPreloadAsar = (): boolean => {
  const asarPath = join(binDir, "libasar.so");
  if (!existsSync(asarPath)) return true;
  try {
    preloadedLibs.push(
      dlopen(resolve(asarPath), {
        asar_close: { args: ["ptr"], returns: "void" },
      }),
    );
    return true;
  } catch {
    return false;
  }
};

if (process.platform === "linux" && process.env["__SEWED_AOT_ENV_READY"] !== "1") {
  const envPatch: Record<string, string> = {};
  const currentLd = process.env["LD_LIBRARY_PATH"] ?? "";
  const ldEntries = currentLd === "" ? [] : currentLd.split(":");
  const hasBinInLd = ldEntries.includes(binDir);
  const cefLibs = [join(binDir, "libcef.so"), join(binDir, "libvk_swiftshader.so")].filter((file) =>
    existsSync(file),
  );
  const needsLdPreload = cefLibs.length > 0 && !process.env["LD_PRELOAD"];
  const knownSharedLibs = new Set(["libElectrobunCore.so", "libNativeWrapper.so", "libasar.so"]);
  const hasExtraSharedLibs = (() => {
    try {
      return readdirSync(binDir).some(
        (entry) => (entry.endsWith(".so") || entry.includes(".so.")) && !knownSharedLibs.has(entry),
      );
    } catch {
      return true;
    }
  })();

  let needsReexec = needsLdPreload;
  if (!hasBinInLd) {
    const nextLd = currentLd === "" ? binDir : binDir + ":" + currentLd;
    if (needsLdPreload || hasExtraSharedLibs || !tryPreloadAsar()) {
      envPatch["LD_LIBRARY_PATH"] = nextLd;
      needsReexec = true;
    } else {
      // Preloading libasar.so registers its SONAME in glibc's link-map without re-execing;
      // still export LD_LIBRARY_PATH so any spawned child processes resolve sibling libs.
      process.env["LD_LIBRARY_PATH"] = nextLd;
    }
  }
  if (needsLdPreload) {
    envPatch["LD_PRELOAD"] = cefLibs.join(":");
  }
  if (needsReexec) {
    const child = spawn(process.execPath, process.argv.slice(1), {
      env: { ...process.env, ...envPatch, __SEWED_AOT_ENV_READY: "1" },
      stdio: "inherit",
    });
    child.on("exit", (code, signal) => {
      if (signal) process.kill(process.pid, signal);
      else process.exit(code ?? 1);
    });
  } else {
    runCore();
  }
} else {
  runCore();
}

function runCore() {
  process.chdir(binDir);
  const recordOrderRaw = process.env["SEWED_AOT_RECORD_ORDER"];
  const recordOrder =
    recordOrderRaw !== undefined && recordOrderRaw !== "" && recordOrderRaw !== "0";
  const coreLib = join(binDir, process.platform === "win32" ? "ElectrobunCore.dll" : "libElectrobunCore." + suffix);
  let lib:
    | {
        readonly symbols: {
          readonly electrobun_core_run_main_thread: (
            identifier: unknown,
            name: unknown,
            channel: unknown,
            flags: number,
          ) => number;
          readonly electrobun_core_last_error: () => { toString(): string } | null;
        };
      }
    | undefined;
  try {
    lib = dlopen(resolve(coreLib), {
      electrobun_core_run_main_thread: { args: ["cstring", "cstring", "cstring", "i32"], returns: "i32" },
      electrobun_core_last_error: { args: [], returns: "cstring" },
    });
  } catch (cause) {
    if (!recordOrder) throw cause;
  }
  process.on("SIGINT", () => {});
  process.on("SIGTERM", () => {});
  const worker = new Worker(${JSON.stringify(workerSpecifier)});
  if (recordOrder) {
    const parsed = Number(recordOrderRaw);
    const waitMs = Number.isFinite(parsed) && parsed >= 50 ? Math.min(parsed, 30000) : 800;
    const finish = () => {
      try {
        worker.terminate();
      } catch {
        // Ignore worker shutdown errors during order recording.
      }
      process.exit(0);
    };
    worker.onerror = () => {
      finish();
    };
    setTimeout(finish, waitMs);
    return;
  }
  worker.onerror = (event) => {
    console.error("[SEWED AOT] Main worker error:", event.message);
    process.exit(1);
  };
  if (lib === undefined) {
    console.error("[SEWED AOT] ElectrobunCore failed to load");
    process.exit(1);
  }
  const status = lib.symbols.electrobun_core_run_main_thread(
    ptr(new Uint8Array(Buffer.from(identifier + "\\0", "utf8"))),
    ptr(new Uint8Array(Buffer.from(name + "\\0", "utf8"))),
    ptr(new Uint8Array(Buffer.from(channel + "\\0", "utf8"))),
    0,
  );
  if (status !== 0) {
    const detail = lib.symbols.electrobun_core_last_error();
    console.error("[SEWED AOT] ElectrobunCore failed:", detail ? detail.toString() : "Unknown error");
    process.exit(status);
  }
}
`;

const runBunBuild = (
  bunBinary: string,
  args: readonly string[],
  cwd: string,
  mode?: AotMode,
): void => {
  const result = spawnSync(bunBinary, [...args], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
  if (result.error !== undefined) {
    throw new Error(`Failed to execute ${bunBinary}: ${result.error.message}`, {
      cause: result.error,
    });
  }
  if (result.status !== 0) {
    const detail = [result.stderr, result.stdout].filter(Boolean).join("\n").trim();
    if (mode === "native" && /--aot|unknown flag|unexpected flag/i.test(detail)) {
      throw new Error(
        `bun build --compile --aot is not supported by ${bunBinary}; upgrade to a Bun release with native AOT or use mode: "compile" for bytecode AOT.\n${detail}`,
      );
    }
    throw new Error(`bun build failed (exit ${result.status}):\n${detail}`);
  }
};

/**
 * Builds the `bun build` argument list for standalone `"compile"` (JSC bytecode AOT) and
 * `"native"` (machine-code AOT) modes. Exported for deterministic inspection and testing.
 */
export const buildStandaloneCompileArgs = (params: {
  readonly mode: "compile" | "native";
  readonly bunBinary: string;
  readonly tsconfigPath: string;
  readonly launcherPath: string;
  readonly entryStubPath: string;
  readonly outfile: string;
  readonly options: AotBuildOptions;
  readonly cwd: string;
}): readonly string[] => {
  const { mode, bunBinary, tsconfigPath, launcherPath, entryStubPath, outfile, options, cwd } =
    params;
  const minify = options.minify ?? true;
  const args: string[] = ["build", "--compile", "--format=esm"];
  if (mode === "native") {
    args.push("--aot");
  } else {
    args.push("--bytecode");
    if (options.bytecodeDepth !== undefined) {
      args.push(`--bytecode-depth=${options.bytecodeDepth}`);
    }
  }
  if (minify) args.push("--minify");
  if (options.deprecatedNamespaceSetters !== true) {
    args.push("--no-deprecated-namespace-object-setters");
  }
  if (options.autoloadDotenv !== true) args.push("--no-compile-autoload-dotenv");
  if (options.autoloadBunfig !== true) args.push("--no-compile-autoload-bunfig");
  if (options.autoloadTsconfig === true) args.push("--compile-autoload-tsconfig");
  if (options.autoloadPackageJson === true) args.push("--compile-autoload-package-json");
  args.push(`--compile-executable-path=${bunBinary}`, `--tsconfig-override=${tsconfigPath}`);

  if (mode === "compile") {
    if (options.bytecodeOrder !== undefined && options.bytecodeOrder.length > 0) {
      args.push(
        `--bytecode-order=${options.bytecodeOrder.map((file) => resolve(cwd, file)).join(",")}`,
      );
    }
    if (options.jitPolicy !== undefined) {
      args.push(`--compile-jit-policy=${options.jitPolicy}`);
    }
  } else {
    if (options.trim === true) {
      args.push("--trim");
    } else if (typeof options.trim === "object") {
      args.push("--trim");
      if (options.trim.allow !== undefined && options.trim.allow.length > 0) {
        args.push(`--trim-allow=${options.trim.allow.join(",")}`);
      }
      if (options.trim.remove !== undefined && options.trim.remove.length > 0) {
        args.push(`--trim-remove=${options.trim.remove.join(",")}`);
      }
      if (options.trim.locales !== undefined && options.trim.locales !== "") {
        args.push(`--trim-locales=${options.trim.locales}`);
      }
    }
    if (options.aotOrder !== undefined && options.aotOrder.length > 0) {
      args.push(`--aot-order=${options.aotOrder.map((file) => resolve(cwd, file)).join(",")}`);
    }
    if (options.aotRecordOrder === true) {
      args.push("--aot-record-order");
    }
    if (options.aotHarden !== undefined && options.aotHarden.length > 0) {
      args.push(`--aot-harden=${options.aotHarden.join(",")}`);
    }
    if (options.explain === true) {
      args.push("--explain");
    } else if (typeof options.explain === "string") {
      args.push(`--explain=${options.explain}`);
    }
    if (options.disallowCodeGenerationFromStrings === true) {
      args.push("--disallow-code-generation-from-strings");
    } else if (options.disallowCodeGenerationFromStrings === "strict") {
      args.push("--disallow-code-generation-from-strings=strict");
    }
  }

  args.push(launcherPath, entryStubPath, `--outfile=${outfile}`);
  return args;
};

/**
 * Records a Bun PGO bytecode order file (`BUN_BYTECODE_ORDER_OUT`) from a compiled Electrobun
 * AOT executable without entering the native GUI event loop (whose C++ `_exit(0)` bypasses
 * Bun's exit flush). Pass the resulting file to `buildAot({ bytecodeOrder: [result.outputPath] })`.
 */
export const recordBytecodeOrder = (
  options: RecordBytecodeOrderOptions,
): RecordBytecodeOrderResult => {
  const cwd = resolve(options.cwd ?? process.cwd());
  const binaryPath = resolve(cwd, options.binaryPath);
  if (!existsSync(binaryPath)) {
    throw new Error(`Compiled Electrobun AOT binary not found: ${binaryPath}`);
  }
  const outputPath = resolve(cwd, options.outputPath);
  mkdirSync(resolve(outputPath, ".."), { recursive: true });
  rmSync(outputPath, { force: true });

  const durationMs = options.durationMs ?? 800;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const binDir = dirname(binaryPath);
  const currentLd = options.env?.["LD_LIBRARY_PATH"] ?? process.env["LD_LIBRARY_PATH"] ?? "";
  const recordEnv: Record<string, string | undefined> = {
    ...process.env,
    ...options.env,
    BUN_BYTECODE_ORDER_OUT: outputPath,
    SEWED_AOT_RECORD_ORDER: String(durationMs),
  };
  if (process.platform === "linux" && !currentLd.split(":").includes(binDir)) {
    recordEnv["LD_LIBRARY_PATH"] = currentLd === "" ? binDir : `${binDir}:${currentLd}`;
  }
  const result = spawnSync(binaryPath, [], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
    timeout: timeoutMs,
    env: recordEnv,
  });
  if (result.error !== undefined) {
    throw new Error(
      `Failed to execute ${binaryPath} for order recording: ${result.error.message}`,
      {
        cause: result.error,
      },
    );
  }
  if (!existsSync(outputPath)) {
    const detail = [result.stderr, result.stdout].filter(Boolean).join("\n").trim();
    throw new Error(
      `Bytecode order recording did not write ${outputPath} (exit ${result.status ?? "signal"})${detail ? `:\n${detail}` : ""}`,
    );
  }
  const content = readFileSync(outputPath, "utf8");
  const lines = content.split("\n").filter((line) => line.trim() !== "");
  const entries = lines.length > 0 && /^v\d+$/i.test(lines[0]!) ? lines.length - 1 : lines.length;
  return {
    outputPath,
    bytes: statSync(outputPath).size,
    entries,
  };
};

/**
 * Runs `bun check --aot` against a Sewed Electrobun entrypoint to verify Bun native AOT
 * compatibility and optionally report `--explain` diagnostics. Returns `supported: false` cleanly
 * on Bun versions that do not ship `bun check --aot` yet.
 */
export const checkAot = (options: CheckAotOptions): CheckAotResult => {
  const cwd = resolve(options.cwd ?? process.cwd());
  const entrypoint = resolve(cwd, options.entrypoint);
  if (!existsSync(entrypoint)) {
    throw new Error(`AOT entrypoint not found: ${entrypoint}`);
  }
  const bunBinary = options.bunPath === undefined ? "bun" : resolve(cwd, options.bunPath);
  const devkitDir = resolve(cwd, options.devkitRoot ?? ".hutch/devkit");
  const staging = mkdtempSync(join(tmpdir(), "sewed-electrobun-aot-check-"));
  try {
    const args: string[] = ["check", "--aot"];
    if (existsSync(join(devkitDir, "package.json"))) {
      const tsconfigPath = join(staging, "tsconfig.aot.json");
      writeFileSync(
        tsconfigPath,
        JSON.stringify({ compilerOptions: { paths: readDevkitPaths(devkitDir) } }, null, 2),
      );
      args.push(`--tsconfig-override=${tsconfigPath}`);
    }
    if (options.explain === true) {
      args.push("--explain");
    } else if (typeof options.explain === "string") {
      args.push(`--explain=${options.explain}`);
    }
    args.push(entrypoint);

    const result = spawnSync(bunBinary, args, {
      cwd,
      encoding: "utf8",
      stdio: "pipe",
    });
    if (result.error !== undefined) {
      throw new Error(`Failed to execute ${bunBinary}: ${result.error.message}`, {
        cause: result.error,
      });
    }
    const stdout = result.stdout ?? "";
    const stderr = result.stderr ?? "";
    const exitCode = result.status ?? 1;
    const unsupported =
      exitCode !== 0 &&
      /Script not found "check"|unknown command|unknown flag|--aot/i.test(`${stderr}\n${stdout}`);
    return {
      ok: exitCode === 0,
      supported: !unsupported,
      exitCode,
      stdout,
      stderr,
    };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
};

/**
 * AOT-compiles a built Electrobun application using the bundle's own Bun binary so JavaScriptCore
 * bytecode ABI always matches the shipped runtime.
 *
 * Supports both `"compile"` (single standalone native executable with embedded ESM bytecode via
 * `bun build --compile --bytecode --format=esm`, eliminating `bin/bun`, `Resources/main.js`, and
 * `Resources/app/bun/index.js`) and `"bytecode"` (precompiled `.jsc` bytecode in `Resources/app/bun/`).
 */
export const buildAot = (options: AotBuildOptions): AotBuildResult => {
  const cwd = resolve(options.cwd ?? process.cwd());
  const mode: AotMode = options.mode ?? "compile";
  const layout = resolveBundleLayout(resolve(cwd, options.appDir));
  const entrypoint = resolve(cwd, options.entrypoint);
  if (!existsSync(entrypoint)) {
    throw new Error(`AOT entrypoint not found: ${entrypoint}`);
  }
  const bunBinary = resolve(cwd, options.bunPath ?? layout.bundledBun);
  if (!existsSync(bunBinary)) {
    throw new Error(
      `Bun binary not found at ${bunBinary}; pass bunPath or build the Electrobun app bundle first`,
    );
  }

  const devkitPaths = readDevkitPaths(resolve(cwd, options.devkitRoot ?? ".hutch/devkit"));
  const minify = options.minify ?? true;
  const compiledAssets: string[] = [];
  const prunedFiles: string[] = [];

  const prunePath = (file: string, protectedPath?: string): void => {
    if (protectedPath !== undefined && resolve(file) === resolve(protectedPath)) return;
    if (existsSync(file)) {
      rmSync(file, { force: true });
      prunedFiles.push(file);
    }
  };

  const pruneExtra = (protectedPath?: string): void => {
    if (options.pruneBundleAssets !== undefined) {
      for (const name of options.pruneBundleAssets) {
        prunePath(join(layout.bunDir, safeAssetName(name)), protectedPath);
      }
    }
    if (options.pruneUpdaterTools) {
      const exeExt = process.platform === "win32" ? ".exe" : "";
      for (const candidate of [
        join(layout.resourcesDir, `uninstall${exeExt}`),
        join(layout.binDir, `zig-zstd${exeExt}`),
        join(layout.binDir, `bspatch${exeExt}`),
        join(layout.binDir, `bsdiff${exeExt}`),
      ]) {
        prunePath(candidate, protectedPath);
      }
    }
  };

  const staging = mkdtempSync(join(tmpdir(), "sewed-electrobun-aot-"));
  try {
    const tsconfigPath = join(staging, "tsconfig.aot.json");
    writeFileSync(
      tsconfigPath,
      JSON.stringify({ compilerOptions: { paths: devkitPaths } }, null, 2),
    );

    const commonBytecodeFlags: string[] = ["--bytecode"];
    if (minify) commonBytecodeFlags.push("--minify");
    if (options.deprecatedNamespaceSetters !== true) {
      commonBytecodeFlags.push("--no-deprecated-namespace-object-setters");
    }
    if (options.bytecodeDepth !== undefined) {
      commonBytecodeFlags.push(`--bytecode-depth=${options.bytecodeDepth}`);
    }

    mkdirSync(layout.bunDir, { recursive: true });

    const compileSidecar = (entries: Readonly<Record<string, string>> | undefined) => {
      if (entries === undefined) return;
      for (const [assetName, sourcePath] of Object.entries(entries)) {
        const cleanName = safeAssetName(assetName);
        const resolvedSource = resolve(cwd, sourcePath);
        if (!existsSync(resolvedSource)) {
          throw new Error(`AOT worker/utility entrypoint not found: ${resolvedSource}`);
        }
        runBunBuild(
          bunBinary,
          [
            "build",
            "--target=bun",
            "--format=cjs",
            ...commonBytecodeFlags,
            `--tsconfig-override=${tsconfigPath}`,
            `--outdir=${layout.bunDir}`,
            `--entry-naming=${cleanName}`,
            resolvedSource,
          ],
          cwd,
        );
        compiledAssets.push(join(layout.bunDir, cleanName));
      }
    };

    compileSidecar(options.workers);
    compileSidecar(options.utilities);

    if (mode === "bytecode") {
      runBunBuild(
        bunBinary,
        [
          "build",
          "--target=bun",
          "--format=cjs",
          ...commonBytecodeFlags,
          `--tsconfig-override=${tsconfigPath}`,
          `--outdir=${layout.bunDir}`,
          "--entry-naming=index.js",
          entrypoint,
        ],
        cwd,
      );
      const outputPath = join(layout.bunDir, "index.js");
      pruneExtra(outputPath);
      return {
        mode,
        appDir: layout.appDir,
        outputPath,
        outputBytes: statSync(outputPath).size,
        compiledAssets,
        prunedFiles,
      };
    }

    const binaryName = safeAssetName(options.binaryName ?? layout.defaultBinaryName);
    const entryStubPath = join(staging, "entry-aot.ts");
    const launcherPath = join(staging, "launcher-aot.ts");
    writeFileSync(entryStubPath, `import ${JSON.stringify(entrypoint)};\n`);
    writeFileSync(launcherPath, generateAotLauncherSource("./entry-aot.ts"));

    const tempOut = join(staging, binaryName);
    const compileArgs = buildStandaloneCompileArgs({
      mode,
      bunBinary,
      tsconfigPath,
      launcherPath,
      entryStubPath,
      outfile: tempOut,
      options,
      cwd,
    });

    runBunBuild(bunBinary, compileArgs, cwd, mode);

    const outputPath = join(layout.binDir, binaryName);
    mkdirSync(layout.binDir, { recursive: true });
    writeFileSync(outputPath, readFileSync(tempOut));
    if (process.platform !== "win32") chmodSync(outputPath, 0o755);

    if (options.pruneInterpreter ?? true) {
      const toRemove = [
        layout.bundledBun,
        join(layout.resourcesDir, "main.js"),
        join(layout.bunDir, "index.js"),
        join(layout.bunDir, "index.js.jsc"),
      ];
      for (const file of toRemove) {
        prunePath(file, outputPath);
      }
    }
    pruneExtra(outputPath);

    return {
      mode,
      appDir: layout.appDir,
      outputPath,
      outputBytes: statSync(outputPath).size,
      compiledAssets,
      prunedFiles,
    };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
};
