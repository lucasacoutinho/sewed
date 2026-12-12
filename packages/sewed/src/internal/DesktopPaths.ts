import { isAbsolute, relative, sep } from "node:path";
import { protocolError } from "./ProtocolError.ts";

export const isSafeRelativePath = (value: string): boolean => {
  if (value === "" || isAbsolute(value) || value.includes("\\") || value.includes("\0"))
    return false;
  const segments = value.split("/");
  return !segments.some((segment) => segment === "" || segment === "." || segment === "..");
};

export const isWithin = (root: string, candidate: string): boolean => {
  const rel = relative(root, candidate);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
};

export const rendererOverride = (
  name: string,
  overrides?: Readonly<Record<string, URL | string>>,
): URL | undefined => {
  if (!isSafeRelativePath(name)) {
    throw protocolError(`Invalid renderer surface name: ${name}`);
  }
  const override = overrides?.[name];
  if (override !== undefined) return typeof override === "string" ? new URL(override) : override;
  const envUrl = process.env["SEWED_RENDERER_URL"];
  if (typeof envUrl === "string" && envUrl.length > 0) {
    const base = new URL(envUrl);
    if (name === "main" || name === "mainview" || name === "mainview/index.html") return base;
    return new URL(name.endsWith(".html") ? name : `${name}/index.html`, base);
  }
  return undefined;
};
