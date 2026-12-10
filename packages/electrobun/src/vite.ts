import { readFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

export interface ViteAlias {
  readonly find: RegExp;
  readonly replacement: string;
}

interface DevkitManifest {
  readonly exports?: Record<string, unknown>;
}

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isWithin = (root: string, candidate: string): boolean => {
  const child = relative(root, candidate);
  return child !== ".." && !child.startsWith(`..${sep}`) && !isAbsolute(child);
};

/**
 * Maps `electrobun/*` SDK imports to the Hutch-projected `.hutch/devkit` sysroot for Vite builds.
 */
export const electrobunAliases = (devkitRoot: string = ".hutch/devkit"): ViteAlias[] => {
  const absoluteRoot = resolve(devkitRoot);
  const apiRoot = resolve(absoluteRoot, "api");
  const manifestPath = resolve(absoluteRoot, "package.json");
  let manifest: DevkitManifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as DevkitManifest;
  } catch (cause) {
    throw new Error(
      `Electrobun devkit not found at ${absoluteRoot}; run \`npx electrobun prepare\` before starting Vite`,
      { cause },
    );
  }
  if (!manifest.exports || Array.isArray(manifest.exports))
    throw new Error(`Electrobun devkit has no export map at ${manifestPath}`);

  return Object.entries(manifest.exports).map(([subpath, target]) => {
    if (subpath !== "." && !subpath.startsWith("./"))
      throw new Error(`Invalid Electrobun SDK export ${JSON.stringify(subpath)}`);
    if (typeof target !== "string" || !target.startsWith("./api/"))
      throw new Error(`Invalid Electrobun SDK target for ${JSON.stringify(subpath)}`);
    const replacement = resolve(absoluteRoot, target);
    if (!isWithin(apiRoot, replacement))
      throw new Error(`Electrobun SDK target escapes devkit api root: ${subpath}`);
    const specifier = subpath === "." ? "electrobun" : `electrobun/${subpath.slice(2)}`;
    return { find: new RegExp(`^${escapeRegex(specifier)}$`), replacement };
  });
};
