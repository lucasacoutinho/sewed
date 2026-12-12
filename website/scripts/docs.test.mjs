import assert from "node:assert/strict";
import { test } from "node:test";
import { commandGroups, commandPanel, managers } from "../src/commands.ts";
import { objectMembers } from "../src/reference.ts";

const blocks = managers.map((manager) =>
  [
    '```sh title="' + manager + '"',
    'cd "$PWD/my-app"',
    manager + ' run build && echo "<ok>"',
    "```",
  ].join("\n"),
);

test("manager groups preserve line breaks, flags and shell quoting", () => {
  const result = commandGroups(blocks.join("\n\n"), commandPanel);
  for (const manager of managers) {
    assert.ok(
      result.includes(
        `data-command="${manager}"><code>cd "$PWD/my-app"&#10;${manager} run build &amp;&amp; echo "&lt;ok&gt;"</code>`,
      ),
    );
  }
});

test("incomplete groups cannot consume the next example or intervening prose", () => {
  const source = [blocks[0], "Next example", ...blocks].join("\n\n");
  assert.throws(() => commandGroups(source, commandPanel), /npm, pnpm, Bun/);
});

test("reference search indexes object members without leaking nested fields", () => {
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
