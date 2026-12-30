import { statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { protocolError } from "./ProtocolError.ts";

export const isSafeRelativePath = (value: string): boolean => {
  if (value === "" || isAbsolute(value) || value.includes("\\") || value.includes("\0")) {
    return false;
  }
  const segments = value.split("/");
  return !segments.some((segment) => segment === "" || segment === "." || segment === "..");
};

export const isWithin = (root: string, candidate: string): boolean => {
  const rel = relative(root, candidate);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
};

export const electronRoots = (
  appRoot: string,
  launch: string | undefined,
): ReadonlyArray<string> => {
  const root = resolve(appRoot);
  const entry = launch ? resolve(launch) : undefined;
  const roots = new Set<string>();
  if (entry && isWithin(root, entry) && statSync(entry, { throwIfNoEntry: false })?.isFile()) {
    const dir = dirname(entry);
    roots.add(dir);
    if (dir !== root) {
      roots.add(dirname(dir));
    }
  }
  roots.add(root);
  roots.add(resolve(root, "dist"));
  return [...roots];
};

export const assetUrl = (asset: string, roots: ReadonlyArray<string>): URL => {
  if (!isSafeRelativePath(asset)) {
    throw protocolError(`Invalid asset path: ${asset}`);
  }
  const candidates = /\.[a-z0-9]+$/i.test(asset)
    ? [asset]
    : [asset, `${asset}.mjs`, `${asset}.js`, `${asset}.cjs`];
  for (const root of roots) {
    for (const name of candidates) {
      const file = resolve(root, name);
      if (!isWithin(root, file)) {
        throw protocolError(`Invalid asset path: ${asset}`);
      }
      if (statSync(file, { throwIfNoEntry: false })?.isFile()) {
        return new URL(pathToFileURL(file).href);
      }
    }
  }
  return new URL(pathToFileURL(resolve(roots[0] ?? process.cwd(), asset)).href);
};

export const rendererOverride = (
  name: string,
  overrides?: Readonly<Record<string, URL | string>>,
): URL | undefined => {
  if (!isSafeRelativePath(name)) {
    throw protocolError(`Invalid renderer surface name: ${name}`);
  }
  const override = overrides?.[name];
  if (override !== undefined) {
    return typeof override === "string" ? new URL(override) : override;
  }
  const envUrl = process.env["SEWED_RENDERER_URL"];
  if (typeof envUrl === "string" && envUrl.length > 0) {
    const base = new URL(envUrl);
    if (name === "main" || name === "mainview" || name === "mainview/index.html") {
      return base;
    }
    return new URL(name.endsWith(".html") ? name : `${name}/index.html`, base);
  }
  return undefined;
};
