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

export type AotExplainMode =
  | "text"
  | "json"
  | "guards"
  | "guards-json"
  | "allocations"
  | "forms"
  | "trim";

export type AotHardenOption = "proof-checks" | "bounds-checks" | "ignore-told-ranges";

/** Windows executable metadata and PE subsystem options for standalone compiled launchers. */
export interface AotWindowsOptions {
  /** Build with the Windows GUI subsystem (`--windows-hide-console`). Defaults to `true` on Windows. */
  readonly hideConsole?: boolean;
  /** Path to a `.ico` icon embedded into the compiled Windows executable. */
  readonly icon?: string;
  /** Windows PE ProductName metadata string. */
  readonly title?: string;
  /** Windows PE CompanyName / publisher metadata string. */
  readonly publisher?: string;
  /** Windows PE four-part numeric FileVersion string (for example `"1.2.3.0"`). */
  readonly version?: string;
  /** Windows PE FileDescription metadata string. */
  readonly description?: string;
  /** Windows PE LegalCopyright metadata string. */
  readonly copyright?: string;
}

export interface AotTrimOptions {
  /** Keep specific features/builtins that `--trim` would otherwise strip. */
  readonly allow?: ReadonlyArray<string>;
  /** Explicitly strip specific features/builtins under `--trim`. */
  readonly remove?: ReadonlyArray<string>;
  /** Restrict bundled ICU/Intl locales (e.g. `"en"` or `"en,pt-BR"`). */
  readonly locales?: string;
}

export interface AotProjectOptions {
  /** Main module, relative to the project root. Defaults to the starter's `src/main/app.ts`. */
  readonly entrypoint?: string;
  /** Electrobun SDK directory. Defaults to `.hutch/devkit`. */
  readonly devkitRoot?: string;
  /** Override the bundle's Bun executable. A check without a bundle uses Bun on PATH. */
  readonly bunPath?: string;
  /** Project root for all relative paths. Defaults to the current working directory. */
  readonly cwd?: string;
}

export interface AotBundleOptions extends AotProjectOptions {
  /** Map worker filenames in `Resources/app/bun/` to their source modules. */
  readonly workers?: Readonly<Record<string, string>>;
  /** Map utility filenames in `Resources/app/bun/` to their source modules. */
  readonly utilities?: Readonly<Record<string, string>>;
  /** Remove the updater and uninstaller if you distribute updates yourself. */
  readonly pruneUpdaterTools?: boolean;
  /** Files to remove from `Resources/app/bun/` after compilation. */
  readonly pruneBundleAssets?: ReadonlyArray<string>;
  /** Minify bundled code. Defaults to true. */
  readonly minify?: boolean;
  /** Set Bun's bytecode depth for the main module or worker and utility bytecode. */
  readonly bytecodeDepth?: number;
  /** Retain deprecated mutable setters on bundled ESM namespace objects. */
  readonly deprecatedNamespaceSetters?: boolean;
}

export interface AotLauncherOptions extends AotBundleOptions {
  /** Executable filename. Defaults to `launcher` or `launcher.exe` on Windows. */
  readonly binaryName?: string;
  /** Remove the separate Bun interpreter and startup scripts. Native builds with utilities require Bun. */
  readonly pruneInterpreter?: boolean;
  /** Load `.env` at runtime. Defaults to false. */
  readonly autoloadDotenv?: boolean;
  /** Load `bunfig.toml` at runtime. Defaults to false. */
  readonly autoloadBunfig?: boolean;
  /** Load `tsconfig.json` at runtime. Defaults to false. */
  readonly autoloadTsconfig?: boolean;
  /** Load `package.json` at runtime. Defaults to false. */
  readonly autoloadPackageJson?: boolean;
  /** Windows PE subsystem and version metadata flags for standalone compiled launchers. */
  readonly windows?: AotWindowsOptions;
}

export interface AotCompileOptions extends AotLauncherOptions {
  /** Startup profiles from `recordBytecodeOrder` for Bun's bytecode layout. */
  readonly bytecodeOrder?: ReadonlyArray<string>;
  /** Startup JIT multiplier. Sewed restores the default policy after startup. */
  readonly jitPolicy?: number;
}

export interface AotNativeOptions extends AotLauncherOptions {
  /** Trim the native binary, optionally specifying features and locales. */
  readonly trim?: boolean | AotTrimOptions;
  /** Profile files for native code layout. */
  readonly aotOrder?: ReadonlyArray<string>;
  /** Record native startup order. */
  readonly aotRecordOrder?: boolean;
  /** Enable specific Bun native compiler hardening passes. */
  readonly aotHarden?: ReadonlyArray<AotHardenOption>;
  /** Request compiler diagnostics with `--explain`. */
  readonly explain?: boolean | AotExplainMode;
  /** Block code generation with `eval` and `new Function`. */
  readonly disallowCodeGenerationFromStrings?: boolean | "strict";
}

/** Settings for `buildAot(appDir, settings)`. The mode determines which options apply. */
export type AotBuildSettings =
  | (AotCompileOptions & { readonly mode?: "compile" })
  | (AotBundleOptions & { readonly mode: "bytecode" })
  | (AotNativeOptions & { readonly mode: "native" });

/** Single-object form of `buildAot`. */
export interface AotBuildOptions extends AotCompileOptions, AotNativeOptions {
  /** Path to a fresh copy of a built Electrobun app. The build changes it in place. */
  readonly appDir: string;
  /** Defaults to `"compile"` for a standalone launcher with embedded bytecode. */
  readonly mode?: AotMode;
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

export interface AotCheckSettings extends AotProjectOptions {
  /** Request compiler diagnostics with `--explain`. */
  readonly explain?: boolean | AotExplainMode;
}

export interface CheckAotOptions extends AotCheckSettings {
  /** Use the same Bun executable that will build this bundle. */
  readonly appDir?: string;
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
  readonly compiledAssets: ReadonlyArray<string>;
  readonly prunedFiles: ReadonlyArray<string>;
}

type DevkitExportValue =
  | string
  | number
  | boolean
  | null
  | ReadonlyArray<DevkitExportValue>
  | { readonly [key: string]: DevkitExportValue | undefined };

interface DevkitManifest {
  readonly exports?: Readonly<Record<string, DevkitExportValue | undefined>>;
}

const isDevkitExportMap = (
  value: unknown,
): value is Readonly<Record<string, DevkitExportValue | undefined>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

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
  let rawManifest: unknown;
  try {
    rawManifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    throw new Error(
      `Electrobun devkit not found at ${absoluteRoot}; run \`npx electrobun prepare\` before building AOT`,
      { cause: error },
    );
  }
  const exportsField =
    typeof rawManifest === "object" && rawManifest !== null && "exports" in rawManifest
      ? rawManifest.exports
      : undefined;
  const manifest: DevkitManifest = isDevkitExportMap(exportsField) ? { exports: exportsField } : {};
  if (!manifest.exports) {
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
        asar_close: { args: ["ptr"] as const, returns: "void" as const },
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
      electrobun_core_run_main_thread: {
        args: ["cstring", "cstring", "cstring", "i32"] as const,
        returns: "i32" as const,
      },
      electrobun_core_last_error: { args: [] as const, returns: "cstring" as const },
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

const buildAotTsconfig = (paths: Record<string, readonly [string]>) => ({
  compilerOptions: {
    target: "ESNext",
    module: "ESNext",
    moduleResolution: "bundler",
    allowImportingTsExtensions: true,
    noEmit: true,
    skipLibCheck: true,
    paths,
  },
});

const unsupportedAot = (detail: string) =>
  /Script not found "check"|unknown command|(?:unknown|unexpected|unrecognized) (?:flag|option|argument).*--aot\b/i.test(
    detail,
  );

const explainArgs = (explain: CheckAotOptions["explain"]) =>
  explain === true ? ["--explain"] : typeof explain === "string" ? [`--explain=${explain}`] : [];

const runBunBuild = (
  bunBinary: string,
  args: ReadonlyArray<string>,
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
    if (mode === "native" && unsupportedAot(detail)) {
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
  readonly platform?: NodeJS.Platform;
}): ReadonlyArray<string> => {
  const {
    mode,
    bunBinary,
    tsconfigPath,
    launcherPath,
    entryStubPath,
    outfile,
    options,
    cwd,
    platform = process.platform,
  } = params;
  const minify = options.minify ?? true;
  const args: Array<string> = ["build", "--compile", "--format=esm"];
  if (mode === "native") {
    args.push("--aot");
  } else {
    args.push("--bytecode");
    if (options.bytecodeDepth !== undefined) {
      args.push(`--bytecode-depth=${options.bytecodeDepth}`);
    }
  }
  if (minify) {
    args.push("--minify");
  }
  if (options.deprecatedNamespaceSetters !== true) {
    args.push("--no-deprecated-namespace-object-setters");
  }
  if (options.autoloadDotenv !== true) {
    args.push("--no-compile-autoload-dotenv");
  }
  if (options.autoloadBunfig !== true) {
    args.push("--no-compile-autoload-bunfig");
  }
  if (options.autoloadTsconfig === true) {
    args.push("--compile-autoload-tsconfig");
  }
  if (options.autoloadPackageJson === true) {
    args.push("--compile-autoload-package-json");
  }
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
    args.push(...explainArgs(options.explain));
    if (options.disallowCodeGenerationFromStrings === true) {
      args.push("--disallow-code-generation-from-strings");
    } else if (options.disallowCodeGenerationFromStrings === "strict") {
      args.push("--disallow-code-generation-from-strings=strict");
    }
  }

  const win = options.windows;
  if (platform === "win32" || win !== undefined) {
    if (win?.hideConsole ?? platform === "win32") {
      args.push("--windows-hide-console");
    }
    if (win?.icon !== undefined && win.icon !== "") {
      args.push(`--windows-icon=${resolve(cwd, win.icon)}`);
    }
    if (win?.title !== undefined && win.title !== "") {
      args.push(`--windows-title=${win.title}`);
    }
    if (win?.publisher !== undefined && win.publisher !== "") {
      args.push(`--windows-publisher=${win.publisher}`);
    }
    if (win?.version !== undefined && win.version !== "") {
      args.push(`--windows-version=${win.version}`);
    }
    if (win?.description !== undefined && win.description !== "") {
      args.push(`--windows-description=${win.description}`);
    }
    if (win?.copyright !== undefined && win.copyright !== "") {
      args.push(`--windows-copyright=${win.copyright}`);
    }
  }

  args.push(launcherPath, entryStubPath, `--outfile=${outfile}`);
  return args;
};

/**
 * Records a Bun PGO bytecode order file (`BUN_BYTECODE_ORDER_OUT`) from a compiled Electrobun
 * AOT executable without entering the native GUI event loop (whose C++ `_exit(0)` bypasses
 * Bun's exit flush). Pass the file to `buildAot(bundle, { bytecodeOrder: [result.outputPath] })`.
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
  const firstLine = lines[0];
  const entries =
    firstLine !== undefined && /^v\d+$/i.test(firstLine) ? lines.length - 1 : lines.length;
  return {
    outputPath,
    bytes: statSync(outputPath).size,
    entries,
  };
};

const resolveProject = (options: AotProjectOptions) => {
  const cwd = resolve(options.cwd ?? process.cwd());
  const entrypoint = resolve(cwd, options.entrypoint ?? "src/main/app.ts");
  if (!existsSync(entrypoint)) {
    throw new Error(`AOT entrypoint not found: ${entrypoint}`);
  }
  const devkitDir = resolve(cwd, options.devkitRoot ?? ".hutch/devkit");
  return { cwd, entrypoint, devkitDir };
};

const resolveBun = (cwd: string, bunPath: string | undefined, layout?: BundleLayout) => {
  const binary = bunPath === undefined ? layout?.bundledBun : resolve(cwd, bunPath);
  if (binary === undefined) {
    return "bun";
  }
  if (!existsSync(binary)) {
    throw new Error(
      `Bun binary not found at ${binary}; pass bunPath or build the Electrobun app bundle first`,
    );
  }
  return binary;
};

/**
 * Check whether Bun can compile the main module to native code. Pass the same bundle as
 * `buildAot` to check its compiler, or call `checkAot()` to use Bun on PATH.
 * An unsupported compiler returns `supported: false`. Inspect `ok` before building.
 */
export function checkAot(appDir: string, options?: AotCheckSettings): CheckAotResult;
export function checkAot(options?: CheckAotOptions): CheckAotResult;
export function checkAot(
  input: string | CheckAotOptions = {},
  settings: AotCheckSettings = {},
): CheckAotResult {
  const options = typeof input === "string" ? { ...settings, appDir: input } : input;
  const { cwd, entrypoint, devkitDir } = resolveProject(options);
  const layout =
    options.appDir === undefined ? undefined : resolveBundleLayout(resolve(cwd, options.appDir));
  const bunBinary = resolveBun(cwd, options.bunPath, layout);
  const staging = mkdtempSync(join(tmpdir(), "sewed-electrobun-aot-check-"));
  try {
    const args: Array<string> = ["check", "--aot"];
    if (existsSync(join(devkitDir, "package.json"))) {
      const tsconfigPath = join(staging, "tsconfig.aot.json");
      writeFileSync(
        tsconfigPath,
        JSON.stringify(buildAotTsconfig(readDevkitPaths(devkitDir)), null, 2),
      );
      args.push(`--tsconfig-override=${tsconfigPath}`);
    }
    args.push(...explainArgs(options.explain), entrypoint);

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
    return {
      ok: exitCode === 0,
      supported: exitCode === 0 || !unsupportedAot(`${stderr}\n${stdout}`),
      exitCode,
      stdout,
      stderr,
    };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/**
 * Compile a copy of an Electrobun bundle in place. By default, the bundle's Bun compiles
 * `src/main/app.ts` into a standalone launcher. Native builds with utilities keep Bun.
 * Use `mode: "bytecode"` to keep the original launcher or check `checkAot(appDir).ok` before
 * selecting `mode: "native"`.
 */
export function buildAot(appDir: string, options?: AotBuildSettings): AotBuildResult;
export function buildAot(options: AotBuildOptions): AotBuildResult;
export function buildAot(
  input: string | AotBuildOptions,
  settings: AotBuildSettings = {},
): AotBuildResult {
  const options: AotBuildOptions =
    typeof input === "string" ? { ...settings, appDir: input } : input;
  const { cwd, entrypoint, devkitDir } = resolveProject(options);
  const mode: AotMode = options.mode ?? "compile";
  const layout = resolveBundleLayout(resolve(cwd, options.appDir));
  const binaryName = safeAssetName(options.binaryName ?? layout.defaultBinaryName);
  const requiresBun = mode === "native" && Object.keys(options.utilities ?? {}).length > 0;
  if (
    mode !== "bytecode" &&
    join(layout.binDir, binaryName).toLowerCase() === layout.bundledBun.toLowerCase()
  ) {
    throw new Error("The launcher binaryName must differ from the Bun interpreter name");
  }
  if (requiresBun && options.pruneInterpreter) {
    throw new Error("Native utilities require Bun. Set pruneInterpreter to false.");
  }
  if (requiresBun && !existsSync(layout.bundledBun)) {
    throw new Error(`Native utilities require a bundled Bun interpreter at ${layout.bundledBun}`);
  }
  const bunBinary = resolveBun(cwd, options.bunPath, layout);
  const devkitPaths = readDevkitPaths(devkitDir);
  const minify = options.minify ?? true;
  const compiledAssets: Array<string> = [];
  const prunedFiles: Array<string> = [];

  const prunePath = (file: string, protectedPath?: string): void => {
    if (protectedPath !== undefined && resolve(file) === resolve(protectedPath)) {
      return;
    }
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
    writeFileSync(tsconfigPath, JSON.stringify(buildAotTsconfig(devkitPaths), null, 2));

    const commonBytecodeFlags: Array<string> = ["--bytecode"];
    if (minify) {
      commonBytecodeFlags.push("--minify");
    }
    if (options.deprecatedNamespaceSetters !== true) {
      commonBytecodeFlags.push("--no-deprecated-namespace-object-setters");
    }
    if (options.bytecodeDepth !== undefined) {
      commonBytecodeFlags.push(`--bytecode-depth=${options.bytecodeDepth}`);
    }

    mkdirSync(layout.bunDir, { recursive: true });

    const compileSidecar = (entries: Readonly<Record<string, string>> | undefined) => {
      if (entries === undefined) {
        return;
      }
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
    if (process.platform !== "win32") {
      chmodSync(outputPath, 0o755);
    }

    if (options.pruneInterpreter ?? !requiresBun) {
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
}
