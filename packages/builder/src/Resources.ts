import { cpSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { expandResourceTemplate } from "./Config.ts";
import type { BuildArch, BuildPlatform, ExtraResourceSpec } from "./Config.ts";

const isWithin = (root: string, candidate: string): boolean => {
  const rel = relative(root, candidate);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
};

const toPosix = (value: string): string => value.split(sep).join("/");

const expandBraces = (pattern: string): ReadonlyArray<string> => {
  const match = /\{([^{}]+)\}/.exec(pattern);
  const group = match?.[1];
  if (match === null || group === undefined) {
    return [pattern];
  }
  const prefix = pattern.slice(0, match.index);
  const suffix = pattern.slice(match.index + match[0].length);
  return group.split(",").flatMap((part) => expandBraces(`${prefix}${part}${suffix}`));
};

const globToRegExp = (pattern: string): RegExp => {
  let out = "^";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern.charAt(i);
    const next = pattern[i + 1];
    if (ch === "*" && next === "*") {
      if (pattern[i + 2] === "/") {
        out += "(?:.*/)?";
        i += 2;
      } else {
        out += ".*";
        i += 1;
      }
    } else if (ch === "*") {
      out += "[^/]*";
    } else if (ch === "?") {
      out += "[^/]";
    } else if (/[.+^$()|[\]\\]/.test(ch)) {
      out += `\\${ch}`;
    } else {
      out += ch;
    }
  }
  out += "$";
  return new RegExp(out);
};

interface CompiledFilter {
  readonly includes: ReadonlyArray<RegExp>;
  readonly excludes: ReadonlyArray<RegExp>;
}

const compileFilter = (patterns: ReadonlyArray<string> | undefined): CompiledFilter | undefined => {
  if (patterns === undefined || patterns.length === 0) {
    return undefined;
  }
  const includes: Array<RegExp> = [];
  const excludes: Array<RegExp> = [];
  for (const raw of patterns) {
    const negated = raw.startsWith("!");
    const body = (negated ? raw.slice(1) : raw).replace(/^\/+/, "");
    for (const expanded of expandBraces(body)) {
      const re = globToRegExp(expanded);
      if (negated) {
        excludes.push(re);
      } else {
        includes.push(re);
      }
    }
  }
  return { includes, excludes };
};

const matchesFilter = (
  relPosix: string,
  isDir: boolean,
  filter: CompiledFilter | undefined,
): boolean => {
  if (filter === undefined) {
    return true;
  }
  if (filter.excludes.some((re) => re.test(relPosix))) {
    return false;
  }
  if (isDir) {
    return true;
  }
  if (filter.includes.length === 0) {
    return true;
  }
  return filter.includes.some((re) => re.test(relPosix));
};

const copyFilteredTree = (
  sourceRoot: string,
  destRoot: string,
  filter: CompiledFilter | undefined,
  copied: Array<string>,
  currentRel = "",
): void => {
  const sourceDir = currentRel === "" ? sourceRoot : join(sourceRoot, currentRel);
  const destDir = currentRel === "" ? destRoot : join(destRoot, currentRel);
  for (const entry of readdirSync(sourceDir, { withFileTypes: true })) {
    const rel = currentRel === "" ? entry.name : `${currentRel}/${entry.name}`;
    const src = join(sourceDir, entry.name);
    const dst = join(destDir, entry.name);
    if (entry.isDirectory()) {
      if (!matchesFilter(rel, true, filter)) {
        continue;
      }
      copyFilteredTree(sourceRoot, destRoot, filter, copied, rel);
    } else if (entry.isFile() || entry.isSymbolicLink()) {
      if (!matchesFilter(rel, false, filter)) {
        continue;
      }
      mkdirSync(destDir, { recursive: true });
      cpSync(src, dst, { force: true, dereference: true });
      copied.push(dst);
    }
  }
};

/**
 * Stages `extraResources` into a target `resourcesDir` (used by Electrobun builds and shared
 * resource verification), honoring `${os}`/`${arch}` templates, include/exclude globs, and strict
 * root containment.
 */
export const stageExtraResources = (
  resources: ReadonlyArray<ExtraResourceSpec> | undefined,
  options: {
    readonly cwd: string;
    readonly resourcesDir: string;
    readonly platform: BuildPlatform;
    readonly arch: BuildArch;
  },
): ReadonlyArray<string> => {
  if (resources === undefined || resources.length === 0) {
    return [];
  }
  const resolvedResourcesDir = resolve(options.resourcesDir);
  mkdirSync(resolvedResourcesDir, { recursive: true });
  const copied: Array<string> = [];

  for (const spec of resources) {
    const expandedFrom = expandResourceTemplate(spec.from, options.platform, options.arch);
    const expandedTo = expandResourceTemplate(spec.to, options.platform, options.arch);
    if (expandedTo.includes("\0") || isAbsolute(expandedTo)) {
      throw new Error(`Invalid extraResource destination: ${JSON.stringify(spec.to)}`);
    }
    const sourcePath = resolve(options.cwd, expandedFrom);
    const destPath = resolve(resolvedResourcesDir, expandedTo);
    if (!isWithin(resolvedResourcesDir, destPath)) {
      throw new Error(
        `extraResource destination escapes Resources dir: ${JSON.stringify(spec.to)}`,
      );
    }
    if (!existsSync(sourcePath)) {
      throw new Error(`extraResource source not found: ${sourcePath}`);
    }
    const st = statSync(sourcePath);
    if (st.isFile()) {
      mkdirSync(resolve(destPath, ".."), { recursive: true });
      cpSync(sourcePath, destPath, { force: true });
      copied.push(toPosix(relative(resolvedResourcesDir, destPath)));
    } else if (st.isDirectory()) {
      const filter = compileFilter(spec.filter);
      const before = copied.length;
      copyFilteredTree(sourcePath, destPath, filter, copied);
      for (let i = before; i < copied.length; i++) {
        const item = copied[i];
        if (item !== undefined) {
          copied[i] = toPosix(relative(resolvedResourcesDir, item));
        }
      }
    }
  }

  return copied;
};
