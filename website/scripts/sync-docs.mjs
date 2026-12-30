import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { commandGroups, commandPanel } from "../src/commands.ts";
import { renderDiagrams } from "../src/diagrams.ts";
import { entries as entryGuides } from "../src/reference.ts";
import { docsGroups } from "../src/sidebar.ts";
import { site, withBase } from "../src/site.ts";

const website = fileURLToPath(new URL("..", import.meta.url));
const source = path.resolve(website, "../docs");
const target = path.join(website, "src/content/docs");
const markdown = path.join(website, "public/markdown");
const markdownUrl = (slug) => `${site ?? ""}${withBase(`/markdown/${slug}.md`)}`;
const repository = "https://github.com/lucasacoutinho/sewed";

const branch = process.env.GITHUB_REF_TYPE === "branch" ? process.env.GITHUB_REF_NAME : undefined;
const ref = branch || "main";

const listed = new Set(docsGroups.flatMap((group) => group.items.map((item) => item.slug)));
const files = (await readdir(source)).filter((name) => name.endsWith(".md")).sort();
const slugs = new Set(files.map((name) => name.slice(0, -".md".length)));

const missing = [...slugs].filter((slug) => !listed.has(slug));
const stale = [...listed].filter((slug) => !slugs.has(slug));
if (missing.length > 0 || stale.length > 0) {
  const lines = [
    ...missing.map((slug) => `docs/${slug}.md is not listed in website/src/sidebar.ts`),
    ...stale.map(
      (slug) => `website/src/sidebar.ts lists ${slug}, but docs/${slug}.md does not exist`,
    ),
  ];
  throw new Error(lines.join("\n"));
}

const plainText = (markdown) =>
  markdown
    .replaceAll(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replaceAll(/[`*_]/g, "")
    .replaceAll(/\s+/g, " ")
    .trim();

const describe = (lines) => {
  const paragraph = [];
  for (const line of lines) {
    if (paragraph.length === 0) {
      if (line.trim() === "") {
        continue;
      }
      if (/^(```|[|>#-]|\d+\. )/.test(line)) {
        return "";
      }
    } else if (line.trim() === "") {
      break;
    }
    paragraph.push(line);
  }
  const text = plainText(paragraph.join(" "));
  if (text.length <= 180) {
    return text;
  }
  let summary = "";
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const next = summary === "" ? sentence : `${summary} ${sentence}`;
    if (next.length > 180) {
      break;
    }
    summary = next;
  }
  return summary === "" ? `${text.slice(0, text.lastIndexOf(" ", 177))}…` : summary;
};

const rewriteLink = (url, guideUrl) => {
  if (/^(?:[a-z]+:|#)/i.test(url)) {
    return url;
  }
  const [file, fragment] = url.split("#", 2);
  const suffix = fragment === undefined ? "" : `#${fragment}`;
  if (file.endsWith(".md")) {
    const slug = path.posix.basename(file, ".md");
    if (path.posix.dirname(file) === "." && slugs.has(slug)) {
      return `${guideUrl(slug)}${suffix}`;
    }
  }
  const relative = path.posix.normalize(path.posix.join("docs", file));
  return `${repository}/blob/${ref}/${relative}${suffix}`;
};

const rewriteLinks = (body, guideUrl = (slug) => withBase(`/${slug}/`)) => {
  let fenced = false;
  return body
    .split("\n")
    .map((line) => {
      if (line.startsWith("```")) {
        fenced = !fenced;
        return line;
      }
      return fenced
        ? line
        : line.replaceAll(/\]\(([^)\s]+)\)/g, (_, url) => `](${rewriteLink(url, guideUrl)})`);
    })
    .join("\n");
};

const frontmatter = (slug, title, description) => {
  const lines = [`title: ${JSON.stringify(title)}`];
  if (description !== "") {
    lines.push(`description: ${JSON.stringify(description)}`);
  }
  lines.push(`editUrl: ${JSON.stringify(`${repository}/edit/${ref}/docs/${slug}.md`)}`);
  if (slug === "reference") {
    lines.push("tableOfContents:", "  minHeadingLevel: 2", "  maxHeadingLevel: 3");
  }
  return `---\n${lines.join("\n")}\n---\n`;
};

/**
 * The API reference is one generated file in `docs/`, far too large to serve as one page. It
 * becomes an index and a page per module: an entry point's `###` sections each get a page when
 * the entry point is large, and a small entry point is one page.
 */
const splitAbove = 30_000;
const pageSlug = (name) =>
  name
    .replaceAll("`", "")
    .replace(/^@/, "")
    .replaceAll(/[^A-Za-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "")
    .toLowerCase();
const sections = (lines, marker) => {
  const found = [];
  const preamble = [];
  for (const line of lines) {
    if (line.startsWith(marker)) {
      found.push({ name: line.slice(marker.length).trim(), lines: [] });
    } else if (found.length === 0) {
      preamble.push(line);
    } else {
      found.at(-1).lines.push(line);
    }
  }
  return { preamble, found };
};
const referencePage = (title, body) =>
  `---\ntitle: ${JSON.stringify(title)}\neditUrl: false\ntableOfContents:\n  minHeadingLevel: 2\n  maxHeadingLevel: 3\n---\n\n${body.replace(/^\n+/, "")}\n`;
/** Raises headings so a page's own sections start at level two. */
const raise = (lines, by) =>
  lines.map((line) => (/^#{3,6} /.test(line) ? line.slice(by) : line)).join("\n");
const writeReference = async (title, rest) => {
  const { preamble, found: entries } = sections(rest, "## ");
  const index = [
    "Start with [the portable desktop API](#sewedcoredesktop) for windows and workers. Use [the shared contracts](#sewedcore) to connect them to a renderer.",
    "",
  ];
  const modulesIndex = ["# Sewed API modules", ""];
  const directory = path.join(target, "reference");
  await mkdir(directory, { recursive: true });
  const raw = path.join(markdown, "reference");
  await mkdir(raw, { recursive: true });
  const taken = new Set();
  const claim = (slug) => {
    let unique = slug;
    for (let count = 2; taken.has(unique); count++) {
      unique = `${slug}-${count}`;
    }
    taken.add(unique);
    return unique;
  };
  let pages = 0;
  for (const entry of entries) {
    const entrySlug = pageSlug(entry.name);
    const label = entry.name.replaceAll("`", "");
    const [summary, guide] = entryGuides[label] ?? [];
    if (!summary || !slugs.has(guide)) {
      throw new Error(`Missing documentation for ${label}`);
    }
    index.push(`## ${entry.name}`, "", summary, "");
    modulesIndex.push(`## ${entry.name}`, "", summary, "");
    const writePage = async (slug, title, body) => {
      await writeFile(path.join(directory, `${slug}.md`), referencePage(title, body));
      await writeFile(
        path.join(raw, `${slug}.md`),
        `# ${title}\n\n${summary} [Read the guide](${markdownUrl(guide)}).\n\n${body.trim()}\n`,
      );
      modulesIndex.push(`- [${title}](${markdownUrl("reference/" + slug)})`);
    };
    const size = entry.lines.reduce((sum, line) => sum + line.length + 1, 0);
    if (size <= splitAbove) {
      const slug = claim(entrySlug);
      await writePage(slug, label, raise(entry.lines, 1));
      index.push(`[Browse exports](${withBase(`/reference/${slug}/`)})`, "");
      pages += 1;
      continue;
    }
    const { preamble: lead, found: modules } = sections(entry.lines, "### ");
    index.push(...lead);
    for (const module of modules) {
      const slug = claim(`${entrySlug}-${pageSlug(module.name)}`);
      await writePage(
        slug,
        `${module.name.replaceAll("`", "")} (${label})`,
        raise(module.lines, 2),
      );
      index.push(`- [${module.name}](${withBase(`/reference/${slug}/`)})`);
      pages += 1;
    }
    index.push("");
  }
  await writeFile(path.join(raw, "index.md"), modulesIndex.join("\n") + "\n");
  const body = index.join("\n");
  await writeFile(
    path.join(target, "reference.md"),
    `${frontmatter("reference", title, describe(preamble))}\n${body.replace(/^\n+/, "")}\n`,
  );
  return pages;
};

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await rm(markdown, { recursive: true, force: true });
await mkdir(markdown, { recursive: true });
let referencePages = 0;

for (const name of files) {
  const slug = name.slice(0, -".md".length);
  const text = await readFile(path.join(source, name), "utf8");
  await writeFile(path.join(markdown, name), rewriteLinks(text, markdownUrl));
  const lines = text.split("\n");
  const heading = lines.findIndex((line) => line.startsWith("# "));
  if (heading === -1) {
    throw new Error(`docs/${name} has no level-one heading`);
  }
  const title = lines[heading].slice(2).trim();
  const rest = lines.slice(heading + 1);
  if (slug === "reference") {
    referencePages = await writeReference(title, rest);
    continue;
  }
  const body = commandGroups(rewriteLinks(rest.join("\n")).trimStart(), commandPanel);
  const page = `${frontmatter(slug, title, describe(rest))}\n${renderDiagrams(body, slug)}`;
  await writeFile(path.join(target, name), page.endsWith("\n") ? page : `${page}\n`);
}

const { version } = JSON.parse(
  await readFile(path.resolve(website, "../packages/sewed/package.json"), "utf8"),
);
const index = [
  `# Sewed ${version}`,
  "",
  "> Build desktop apps with Effect and TypeScript. Use @sewed/core/desktop for shared code and choose @sewed/electron or @sewed/electrobun at startup.",
  "",
  `- [API by module](${markdownUrl("reference/index")})`,
];
for (const group of docsGroups) {
  index.push("", `## ${group.label}`, "");
  for (const item of group.items) {
    index.push(`- [${item.label}](${markdownUrl(item.slug)})`);
  }
}
await writeFile(path.join(website, "public/llms.txt"), index.join("\n") + "\n");

console.log(
  `Synced ${files.length} guides from docs/ into website/src/content/docs/, the API reference as ${referencePages} pages`,
);
