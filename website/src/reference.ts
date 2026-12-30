/** Each public import path points to a guide that uses it. */
export const entries: Record<string, [purpose: string, guide: string]> = {
  "@sewed/core": [
    "Define contracts and bindings that main, workers and renderers can import.",
    "binding-composition",
  ],
  "@sewed/core/desktop": [
    "Open windows, start workers and use native controls on either host.",
    "desktop-hosts",
  ],
  "@sewed/core/main": [
    "Manage Electron windows, native events, sessions and permissions in main.",
    "getting-started",
  ],
  "@sewed/core/worker": [
    "Define worker handlers and read the current thread ID.",
    "worker-bindings",
  ],
  "@sewed/core/utility": ["Run handlers in a separate utility process.", "utility-processes"],
  "@sewed/core/testing": [
    "Run tests with in-memory windows, simulated policies and real workers.",
    "testing",
  ],
  "@sewed/electron": [
    "Start Electron and access Chromium APIs that require ElectronContext.",
    "desktop-hosts",
  ],
  "@sewed/electrobun": [
    "Run a Bun entry point and access Electrobun views, windows and updates.",
    "electrobun",
  ],
  "@sewed/electrobun/vite": ["Resolve Electrobun SDK imports in Vite.", "development"],
  "@sewed/electrobun/aot": [
    "Compile a built Electrobun app to bytecode or an executable.",
    "desktop-hosts",
  ],
  "@sewed/react": [
    "Mount a React renderer and use bound clients and streams in components.",
    "getting-started",
  ],
  "@sewed/react/testing": ["Render components with test bindings.", "testing"],
  "@sewed/vite": [
    "Run a desktop host during development and bundle Electron entries.",
    "development",
  ],
  "@sewed/devtools": ["Collect runtime snapshots and trace calls through Effect.", "devtools"],
  "@sewed/devtools/vite": ["Expose diagnostics during Vite development.", "devtools"],
  "@sewed/forge": ["Configure Electron updates and crash reports.", "forge"],
  "@sewed/forge/config": ["Build the Electron Forge configuration for a packaged app.", "forge"],
  "@sewed/builder": [
    "Build and package Electron and Electrobun apps with aligned updater metadata.",
    "builder",
  ],
  "@sewed/mcp": ["Define Model Context Protocol tools and transports.", "mcp"],
  "@sewed/mcp/main": ["Serve MCP tools in the main process.", "mcp"],
};

export function referenceTitle(title: string) {
  const match = /^(.+) \((@sewed\/[^)]+)\)$/.exec(title);
  return match ? { module: match[1], path: match[2] } : { module: "", path: title };
}

/** Portable objects use one declaration per page, without headings for their methods.
 * Only index the first level of the generated type, excluding nested result fields. */
export function objectMembers(name: string, source: string) {
  const start = `\nconst ${name}: {\n`;
  const offset = source.indexOf(start);
  if (offset < 0) {
    return [];
  }
  const body = source.slice(offset + start.length).split("\n};", 1)[0];
  return Array.from(body.matchAll(/^ {4}(?:readonly )?(\w+):/gm), ([, key]) => `${name}.${key}`);
}
