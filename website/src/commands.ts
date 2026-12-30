/** Consecutive shell fences remain independently copyable on GitHub and in /markdown/. */
export const managers = ["npm", "pnpm", "bun"] as const;
export type Manager = (typeof managers)[number];
export type Commands = Record<Manager, string>;

const group =
  /^```sh title="npm"\n((?:(?!^```)[\s\S])+)\n```\n\n```sh title="pnpm"\n((?:(?!^```)[\s\S])+)\n```\n\n```sh title="bun"\n((?:(?!^```)[\s\S])+)\n```$/gm;

export function commandGroups(source: string, render: (commands: Commands) => string) {
  const result = source.replaceAll(group, (_, npm: string, pnpm: string, bun: string) =>
    render({ npm, pnpm, bun }),
  );
  if (/^```sh title="(?:npm|pnpm|bun)"/m.test(result)) {
    throw new Error("Keep command examples together in npm, pnpm, Bun order.");
  }
  return result;
}

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// Keep the npm separator, flag and value together without changing the copied command.
const renderCommand = (command: string) =>
  escape(command)
    .replaceAll(/(?:-- )?--[\w-]+(?: [\w-]+)?/g, '<span class="cmd-flag">$&</span>')
    .replaceAll("\n", "&#10;");

export function commandPanel(commands: Commands) {
  const buttons = managers.map(
    (name) =>
      `<button type="button" data-manager="${name}">${name === "bun" ? "Bun" : name}</button>`,
  );
  const panels = managers.map(
    (name) => `<pre data-command="${name}"><code>${renderCommand(commands[name])}</code></pre>`,
  );
  return `<div class="cmd-panel"><div class="cmd-controls" role="group" aria-label="Package manager" hidden>${buttons.join("")}<button type="button" class="copy-command" aria-live="polite">Copy</button></div>${panels.join("")}</div>`;
}
