import { renderMermaidSVG } from "beautiful-mermaid";

const mermaidFence = /^```mermaid\n([\s\S]*?)^```$/gm;

export function diagram(source: string, id: string) {
  const description = source.match(/^ *accDescr: +(.+)$/m);
  if (!description) {
    throw new Error(`Missing Mermaid accDescr in ${id}`);
  }
  const label = description[1]
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
  const svg = renderMermaidSVG(source.replace(description[0], ""), {
    transparent: true,
    bg: "var(--sw-bg)",
    fg: "var(--sw-fg-1)",
    padding: 10,
    layerSpacing: 25,
  })
    // Use the site's local fonts and scoped colors instead of the global SVG stylesheet.
    .replace(/<style>[\s\S]*?<\/style>/, "")
    .replaceAll(/\n */g, "")
    // Multiple charts on one page otherwise share arrowhead IDs.
    .replaceAll(' id="', ` id="${id}-`)
    .replaceAll("url(#", `url(#${id}-`);
  return `<div class="sw-diagram" role="img" aria-label="${label}">${svg}</div>`;
}

export function renderDiagrams(markdown: string, slug: string) {
  let count = 0;
  return markdown.replaceAll(mermaidFence, (_, source: string) =>
    diagram(source, `${slug}-${++count}`),
  );
}
