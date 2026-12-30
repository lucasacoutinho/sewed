import { cpSync, mkdirSync, statSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import type { DesktopTarget, EntryConfig } from "../Config.ts";

interface DeclaredEntryAsset {
  readonly kind: "worker" | "utility";
  readonly output: string;
  readonly source: string;
}

// A manifest can target a different OS. Use portable, app-relative paths for packaged files.
export const normalizeEntryPath = (value: string, label: string): string => {
  const path = value
    .replaceAll("\\", "/")
    .replace(/^(?:\.\/)+/, "")
    .replace(/\/+$/, "");
  if (
    value.trim() !== value ||
    value.includes("\0") ||
    /^[a-z]:/i.test(path) ||
    path.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new Error(`Invalid ${label} path: ${JSON.stringify(value)}`);
  }
  return path;
};

export const collectEntryAssets = (entry: EntryConfig): ReadonlyArray<DeclaredEntryAsset> => {
  const assets: Array<DeclaredEntryAsset> = [];
  const outputs = new Set<string>();
  for (const [kind, entries] of [
    ["worker", entry.workers],
    ["utility", entry.utilities],
  ] as const) {
    for (const [output, source] of Object.entries(entries ?? {})) {
      const field = kind === "worker" ? "entry.workers" : "entry.utilities";
      if (normalizeEntryPath(output, field) !== output) {
        throw new Error(`Invalid ${field} output path: ${JSON.stringify(output)}`);
      }
      if (!source.trim() || source.includes("\0")) {
        throw new Error(`Invalid ${field} source for ${output}`);
      }
      if (outputs.has(output)) {
        throw new Error(`Conflicting worker and utility output path ${output}`);
      }
      outputs.add(output);
      assets.push({ kind, output, source: source.replaceAll("\\", "/").replace(/^(?:\.\/)+/, "") });
    }
  }
  return assets;
};

export const validateNonAotAsset = (target: DesktopTarget, asset: DeclaredEntryAsset): void => {
  const { kind, source, output } = asset;
  const host = target === "electron" ? "Electron build" : "Electrobun build without electrobun.aot";
  if (/\.(?:[cm]?ts|tsx)$/i.test(source)) {
    throw new Error(
      `${host} cannot ${target === "electron" ? "package" : "compile"} TypeScript ${kind} source ${source} as ${output}. Compile it to JavaScript first.`,
    );
  }
  if (
    (/\.mjs$/i.test(source) && /\.cjs$/i.test(output)) ||
    (/\.cjs$/i.test(source) && /\.mjs$/i.test(output))
  ) {
    throw new Error(`${host} cannot convert ${kind} module format from ${source} to ${output}.`);
  }
};

export const resolveElectronAssetRoot = (entry: EntryConfig): string => {
  const mainDir = posix.dirname(normalizeEntryPath(entry.main, "entry.main"));
  const rendererDir = posix.dirname(normalizeEntryPath(entry.renderer, "entry.renderer"));
  // dist/main/app.js and dist/renderer share dist. A flat dist/main.js already lives there.
  return rendererDir !== "." && posix.dirname(mainDir) === rendererDir ? rendererDir : mainDir;
};

export const assertDeclaredAssetsExist = (
  target: DesktopTarget,
  cwd: string,
  assets: ReadonlyArray<DeclaredEntryAsset>,
): void => {
  for (const { kind, source, output } of assets) {
    const path = resolve(cwd, source);
    if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Declared ${target} ${kind} asset ${output} not found at ${path}.`);
    }
  }
};

export const stageDeclaredBunAssets = (
  assets: ReadonlyArray<DeclaredEntryAsset>,
  options: { readonly cwd: string; readonly resourcesDir: string },
): void => {
  for (const { source, output } of assets) {
    const dest = join(options.resourcesDir, "app", "bun", output);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(resolve(options.cwd, source), dest);
  }
};
