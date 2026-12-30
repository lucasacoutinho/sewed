import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { commandGroups, commandPanel, managers } from "../src/commands.ts";
import { renderDiagrams } from "../src/diagrams.ts";
import { objectMembers } from "../src/reference.ts";

const blocks = managers.map((manager) =>
  [
    '```sh title="' + manager + '"',
    'cd "$PWD/my-app"',
    manager + ' run build && echo "<ok>"',
    "```",
  ].join("\n"),
);

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

void test("manager groups preserve line breaks, flags and shell quoting", () => {
  const result = commandGroups(blocks.join("\n\n"), commandPanel);
  for (const manager of managers) {
    assert.ok(
      result.includes(
        `data-command="${manager}"><code>cd "$PWD/my-app"&#10;${manager} run build &amp;&amp; echo "&lt;ok&gt;"</code>`,
      ),
    );
  }
});

void test("incomplete groups cannot consume the next example or intervening prose", () => {
  const source = [blocks[0], "Next example", ...blocks].join("\n\n");
  assert.throws(() => commandGroups(source, commandPanel), /npm, pnpm, Bun/);
});

void test("installation examples use the npm registry for both hosts", () => {
  const guide = read("../../docs/installation.md");
  const { version } = JSON.parse(read("../../packages/create/package.json"));
  const initializer = {
    npm: `npm create @sewed@${version}`,
    pnpm: `pnpm dlx @sewed/create@${version}`,
    bun: `bunx @sewed/create@${version}`,
  };
  const groups = [];
  commandGroups(guide, (commands) => {
    groups.push(commands);
    return "";
  });
  assert.equal(groups.length, 4);
  for (const file of ["../../README.md", "../../packages/create/README.md"]) {
    const readme = read(file);
    for (const manager of managers) {
      assert.ok(readme.includes(groups[0][manager]));
    }
  }
  for (const [index, host] of ["electron", "electrobun"].entries()) {
    const start = groups[index];
    const add = groups[index + 2];
    for (const manager of managers) {
      const first = start[manager].split("\n")[0];
      assert.ok(first.startsWith(initializer[manager] + " "));
      if (host === "electrobun") {
        assert.ok(
          first.endsWith(manager === "npm" ? " -- --runtime electrobun" : " --runtime electrobun"),
        );
      } else {
        assert.doesNotMatch(first, /--runtime/);
      }
      assert.ok(add[manager].includes(`@sewed/core@${version}`));
      assert.ok(add[manager].includes(`@sewed/${host}@${version}`));
      assert.doesNotMatch(start[manager] + add[manager], /https?:|\.tgz|--local-packages/);
    }
  }
});

void test("Mermaid charts keep accessible names, local styles and separate arrowheads", () => {
  const chart = [
    "```mermaid",
    "sequenceDiagram",
    '    accDescr: A "thread" request & reply.',
    "    Renderer->>Worker: thread()",
    "    Worker-->>Renderer: Thread ID",
    "```",
  ].join("\n");
  const code = "```ts\nconst clock = useClient(Clock);\n```";
  const html = renderDiagrams([chart, code, chart].join("\n\n"), "example");
  assert.ok(html.includes(code));
  assert.match(html, /role="img" aria-label="A &quot;thread&quot; request &amp; reply\."/);
  assert.doesNotMatch(html, /<style|<script|fonts\.googleapis|accDescr:|```mermaid/);
  const ids = Array.from(html.matchAll(/ id="([^"]+)"/g), ([, id]) => id);
  assert.equal(new Set(ids).size, ids.length);
  const arrows = Array.from(html.matchAll(/url\(#([^)]+)\)/g), ([, id]) => id);
  assert.equal(arrows.length, 4);
  for (const id of arrows) {
    assert.ok(ids.includes(id));
  }
});

void test("an unlabeled Mermaid diagram identifies the guide at build time", () => {
  assert.throws(
    () => renderDiagrams("```mermaid\nflowchart TD\nA --> B\n```", "overview"),
    /accDescr in overview-1/,
  );
});

void test("reference search indexes object members without leaking nested fields", () => {
  const source = `\nconst App: {
    info: Effect.Effect<{
        readonly version: string;
    }>;
    renderer: typeof resolveRenderer;
};
const Other: {
    method: () => void;
};`;
  assert.deepEqual(objectMembers("App", source), ["App.info", "App.renderer"]);
  assert.deepEqual(objectMembers("Screen", source), []);
});
