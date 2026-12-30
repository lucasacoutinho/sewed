import { cpSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { DesktopTarget, EntryConfig } from "../Config.ts";

export interface DeclaredEntryAsset {
  readonly kind: "worker" | "utility";
  readonly output: string;
  readonly source: string;
}

export const posixDirname = (value: string): string => {
  const slash = value.lastIndexOf("/");
  return slash === -1 ? "." : value.slice(0, slash);
};

export const posixBasename = (value: string): string => {
  const slash = value.lastIndexOf("/");
  return slash === -1 ? value : value.slice(slash + 1);
};

export const normalizeEntryPath = (value: string, label: string): string => {
  if (
    value === "" ||
    value.trim() !== value ||
    value.includes("\0") ||
    isAbsolute(value) ||
    value.startsWith("/") ||
    /^[a-zA-Z]:/.test(value)
  ) {
    throw new Error(`Invalid ${label} path: ${JSON.stringify(value)}`);
  }
  let normalized = value.replaceAll("\\", "/");
  while (normalized.startsWith("./")) normalized = normalized.slice(2);
  normalized = normalized.replace(/\/+$/, "");
  const segments = normalized.split("/");
  if (
    normalized === "" ||
    segments.some((segment) => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error(`Invalid ${label} path: ${JSON.stringify(value)}`);
  }
  return normalized;
};

export const normalizeOutputAssetPath = (value: string, label: string): string => {
  if (
    value === "" ||
    value.trim() !== value ||
    value.includes("\0") ||
    value.includes("\\") ||
    isAbsolute(value) ||
    value.startsWith("/") ||
    value.endsWith("/") ||
    /^[a-zA-Z]:/.test(value)
  ) {
    throw new Error(`Invalid ${label} output path: ${JSON.stringify(value)}`);
  }
  const segments = value.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    throw new Error(`Invalid ${label} output path: ${JSON.stringify(value)}`);
  }
  return value;
};

export const normalizeAssetSourcePath = (value: string, label: string): string => {
  if (value === "" || value.trim() !== value || value.includes("\0")) {
    throw new Error(`Invalid ${label} source path: ${JSON.stringify(value)}`);
  }
  let normalized = value.replaceAll("\\", "/");
  while (normalized.startsWith("./")) normalized = normalized.slice(2);
  normalized = normalized.replace(/\/+$/, "");
  if (normalized === "") {
    throw new Error(`Invalid ${label} source path: ${JSON.stringify(value)}`);
  }
  return normalized;
};

export const isTypeScriptSource = (filePath: string): boolean => /\.(?:[cm]?ts|tsx)$/i.test(filePath);

export const hasModuleFormatMismatch = (source: string, output: string): boolean =>
  (/\.mjs$/i.test(source) && /\.cjs$/i.test(output)) ||
  (/\.cjs$/i.test(source) && /\.mjs$/i.test(output));

export const collectEntryAssets = (entry: EntryConfig): readonly DeclaredEntryAsset[] => {
  const assets: DeclaredEntryAsset[] = [];
  const seenOutputs = new Map<string, DeclaredEntryAsset>();

  const add = (kind: "worker" | "utility", entries: Readonly<Record<string, string>> | undefined) => {
    if (entries === undefined) return;
    const field = kind === "worker" ? "entry.workers" : "entry.utilities";
    for (const [rawOutput, rawSource] of Object.entries(entries)) {
      const output = normalizeOutputAssetPath(rawOutput, field);
      const source = normalizeAssetSourcePath(rawSource, `${field}[${JSON.stringify(output)}]`);
      const existing = seenOutputs.get(output);
      if (existing !== undefined) {
        throw new Error(
          `Conflicting ${existing.kind} and ${kind} output path ${JSON.stringify(output)} (${JSON.stringify(existing.source)} vs ${JSON.stringify(source)}).`,
        );
      }
      const asset: DeclaredEntryAsset = { kind, output, source };
      seenOutputs.set(output, asset);
      assets.push(asset);
    }
  };

  add("worker", entry.workers);
  add("utility", entry.utilities);
  return assets;
};

export const validateNonAotAsset = (target: DesktopTarget, asset: DeclaredEntryAsset): void => {
  const field = asset.kind === "worker" ? "entry.workers" : "entry.utilities";
  if (isTypeScriptSource(asset.source)) {
    if (target === "electron") {
      throw new Error(
        `Electron build cannot package TypeScript ${asset.kind} source ${JSON.stringify(asset.source)} for ${JSON.stringify(asset.output)}. Compile it to JavaScript first (for example via @sewed/vite's bundleElectron or hooks.beforeBuild) and point ${field} at the built JavaScript file.`,
      );
    }
    throw new Error(
      `Electrobun build without electrobun.aot cannot compile TypeScript ${asset.kind} source ${JSON.stringify(asset.source)} for ${JSON.stringify(asset.output)}. Point ${field} at built JavaScript files (for example via hooks.beforeBuild) or enable electrobun.aot.`,
    );
  }
  if (hasModuleFormatMismatch(asset.source, asset.output)) {
    const label = target === "electron" ? "Electron" : "Electrobun";
    throw new Error(
      `${label} build without AOT cannot convert ${asset.kind} module format from ${JSON.stringify(asset.source)} to ${JSON.stringify(asset.output)}. Match the built module extension or compile with electrobun.aot.`,
    );
  }
};

export const resolveElectronAssetRoot = (entry: EntryConfig): string => {
  const main = normalizeEntryPath(entry.main, "entry.main");
  const renderer = normalizeEntryPath(entry.renderer, "entry.renderer");
  const mainDir = posixDirname(main);
  const rendererDir = posixDirname(renderer);
  const mainParent = mainDir === "." ? "." : posixDirname(mainDir);
  if (mainDir !== "." && rendererDir !== "." && mainParent === rendererDir) {
    return rendererDir;
  }
  return mainDir;
};

export const assertDeclaredAssetsExist = (
  target: DesktopTarget,
  cwd: string,
  assets: readonly DeclaredEntryAsset[],
): void => {
  const label = target === "electron" ? "Electron" : "Electrobun";
  for (const asset of assets) {
    const sourcePath = resolve(cwd, asset.source);
    if (!existsSync(sourcePath) || !statSync(sourcePath).isFile()) {
      throw new Error(
        `Declared ${label} ${asset.kind} asset ${JSON.stringify(asset.output)} not found at ${sourcePath}.`,
      );
    }
  }
};

export const stageDeclaredBunAssets = (
  assets: readonly DeclaredEntryAsset[],
  options: { readonly cwd: string; readonly resourcesDir: string },
): readonly string[] => {
  if (assets.length === 0) return [];
  const bunDir = resolve(options.resourcesDir, "app", "bun");
  mkdirSync(bunDir, { recursive: true });
  const staged: string[] = [];
  for (const asset of assets) {
    const sourcePath = resolve(options.cwd, asset.source);
    if (!existsSync(sourcePath) || !statSync(sourcePath).isFile()) {
      throw new Error(
        `Declared Electrobun ${asset.kind} asset ${JSON.stringify(asset.output)} not found at ${sourcePath}.`,
      );
    }
    const destPath = resolve(bunDir, ...asset.output.split("/"));
    const rel = relative(bunDir, destPath);
    if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
      throw new Error(
        `Declared Electrobun ${asset.kind} output escapes Resources/app/bun: ${JSON.stringify(asset.output)}`,
      );
    }
    mkdirSync(dirname(destPath), { recursive: true });
    cpSync(sourcePath, destPath, { force: true });
    staged.push(asset.output);
  }
  return staged;
};
