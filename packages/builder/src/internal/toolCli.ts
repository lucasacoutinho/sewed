import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { JsonObject } from "../Config.ts";

export interface ResolvedToolCommand {
  readonly command: string;
  readonly args: ReadonlyArray<string>;
}

export interface ResolveBuilderToolOptions {
  readonly cwd: string;
  readonly packageName: string;
  readonly binName: string;
  readonly explicitBin?: string;
  readonly args: ReadonlyArray<string>;
}

const isRecord = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isJsScript = (filePath: string): boolean => /\.[cm]?js$/i.test(filePath);

const toInvocation = (target: string, args: ReadonlyArray<string>): ResolvedToolCommand =>
  isJsScript(target)
    ? { command: process.execPath, args: [target, ...args] }
    : { command: target, args: [...args] };

export const resolveBuilderTool = (options: ResolveBuilderToolOptions): ResolvedToolCommand => {
  const cwd = resolve(options.cwd);
  const args = [...options.args];

  if (options.explicitBin !== undefined) {
    const raw = options.explicitBin;
    if (raw.trim() === "") {
      throw new Error(`Explicit ${options.binName} binary path must be non-empty`);
    }
    const resolved = isAbsolute(raw) ? raw : resolve(cwd, raw);
    const hasSeparator = raw.includes("/") || raw.includes("\\");
    const target = isAbsolute(raw) || hasSeparator || existsSync(resolved) ? resolved : raw;
    return toInvocation(target, args);
  }

  const req = createRequire(join(cwd, "package.json"));
  let manifestPath: string;
  try {
    manifestPath = req.resolve(`${options.packageName}/package.json`);
  } catch {
    return { command: options.binName, args };
  }

  const raw: unknown = JSON.parse(readFileSync(manifestPath, "utf8"));
  const bin = isRecord(raw) ? raw["bin"] : undefined;
  let entry: string | undefined;
  if (typeof bin === "string") {
    if (bin.trim() !== "") {
      entry = bin.trim();
    }
  } else if (isRecord(bin)) {
    const candidate = bin[options.binName];
    if (typeof candidate === "string" && candidate.trim() !== "") {
      entry = candidate.trim();
    }
  }
  if (entry === undefined) {
    throw new Error(
      `@sewed/builder found ${options.packageName} at ${manifestPath}, but its package.json declares no "${options.binName}" bin entry.`,
    );
  }

  const pkgDir = dirname(manifestPath);
  const resolved = resolve(pkgDir, entry);
  const rel = relative(pkgDir, resolved);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(
      `@sewed/builder resolved ${options.packageName} bin ${JSON.stringify(entry)} outside ${pkgDir}.`,
    );
  }
  if (!existsSync(resolved)) {
    throw new Error(
      `@sewed/builder resolved ${options.packageName} bin ${resolved} from ${manifestPath}, but the file does not exist.`,
    );
  }
  return toInvocation(resolved, args);
};
