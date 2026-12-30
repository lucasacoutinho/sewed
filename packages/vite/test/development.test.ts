import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { sewed, type SewedViteEvent } from "../src/index.js";

const typescript = fileURLToPath(new URL("../../../node_modules/typescript", import.meta.url));
const child = `process.on("message", (message) => {
  if (message === "sewed:shutdown") process.exit(0);
}); setInterval(() => {}, 1000);`;

test("a broad source include does not restart on Sewed's own staging output", async () => {
  await fixture({ include: ["**/*.ts"] }, async ({ events }) => {
    await until(() => events.some((event) => event.type === "started"));
    const settled = await quiet(events);
    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.equal(events.length, settled);
    assert.equal(events.at(-1)?.type, "started");
  });
});

test("an imported source outside files triggers an Electron rebuild", async () => {
  await fixture({ files: ["src/main/app.ts"] }, async ({ directory, events }) => {
    await until(() => events.some((event) => event.type === "started"));
    await writeFile(join(directory, "src/shared/value.ts"), "export const value = 2;\n");
    await until(() => events.filter((event) => event.type === "started").length === 2);
    assert.equal(events.filter((event) => event.type === "stopped").length, 1);
  });
});

test("changing package metadata rebuilds the staged application", async () => {
  await fixture({ files: ["src/main/app.ts"] }, async ({ directory, events }) => {
    await until(() => events.some((event) => event.type === "started"));
    await writeFile(join(directory, "package.json"), '{"type":"module","name":"changed"}\n');
    await until(() => events.filter((event) => event.type === "started").length === 2);
  });
});

test("renderer-only edits leave the Electron generation running", async () => {
  await fixture({ files: ["src/main/app.ts"] }, async ({ directory, events }) => {
    await mkdir(join(directory, "src/renderer"));
    await writeFile(join(directory, "src/renderer/app.ts"), "export const renderer = 1;\n");
    await until(() => events.some((event) => event.type === "started"));
    const settled = await quiet(events);
    await writeFile(join(directory, "src/renderer/app.ts"), "export const renderer = 2;\n");
    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.equal(events.length, settled);
    assert.equal(events.at(-1)?.type, "started");
  });
});

test("an initially invalid inherited config recovers when the parent config is fixed", async () => {
  await fixture(
    { files: ["src/main/app.ts"], extends: "./base.json" },
    async ({ directory, events }) => {
      await until(() => events.some((event) => event.type === "build-failed"));
      await writeFile(join(directory, "base.json"), '{"compilerOptions":{"target":"ES2023"}}\n');
      await until(() => events.some((event) => event.type === "started"));
    },
    (directory) =>
      writeFile(join(directory, "base.json"), '{"compilerOptions":{"target":"invalid"}}\n'),
  );
});

test(
  "electrobun runtime launches manifest bin script via Node and restarts with SIGTERM",
  { skip: process.platform === "win32" },
  async () => {
    const directory = await realpath(await mkdtemp(join(tmpdir(), "sewed-vite-electrobun-")));
    const logPath = join(directory, "events.jsonl");
    const events: SewedViteEvent[] = [];
    await mkdir(join(directory, "src/main"), { recursive: true });
    await mkdir(join(directory, "src/shared"), { recursive: true });
    await mkdir(join(directory, "node_modules/electrobun/bin"), { recursive: true });
    await symlink(typescript, join(directory, "node_modules/typescript"), "junction");
    await writeFile(join(directory, "package.json"), '{"type":"module"}\n');
    await writeFile(join(directory, "src/shared/value.ts"), "export const value = 1;\n");
    await writeFile(
      join(directory, "src/main/app.ts"),
      'import { value } from "../shared/value.js"; export const app = value;\n',
    );
    await writeFile(
      join(directory, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: { module: "NodeNext", rootDir: "src", skipLibCheck: true },
        files: ["src/main/app.ts"],
      }),
    );
    await writeFile(
      join(directory, "node_modules/electrobun/package.json"),
      JSON.stringify({ name: "electrobun", bin: { electrobun: "./bin/cli.mjs" } }),
    );
    await writeFile(
      join(directory, "node_modules/electrobun/bin/cli.mjs"),
      `import { appendFileSync } from "node:fs";
const log = process.env.ELECTROBUN_LOG;
const record = (entry) => {
  if (log !== undefined) appendFileSync(log, JSON.stringify(entry) + "\\n");
};
process.on("SIGTERM", () => {
  record({ kind: "sigterm", generation: process.env.SEWED_GENERATION });
  process.exit(0);
});
record({
  kind: "start",
  args: process.argv.slice(2),
  hasIpc: typeof process.send === "function",
  generation: process.env.SEWED_GENERATION,
  rendererUrl: process.env.SEWED_RENDERER_URL,
});
setInterval(() => {}, 1000);
`,
    );

    const readLog = async () => {
      try {
        const text = (await readFile(logPath, "utf8")).trim();
        if (text === "") return [];
        return text.split("\n").map(
          (line) =>
            JSON.parse(line) as {
              readonly kind: string;
              readonly args?: readonly string[];
              readonly hasIpc?: boolean;
              readonly generation?: string;
              readonly rendererUrl?: string;
            },
        );
      } catch {
        return [];
      }
    };
    const waitForStart = async (generation: string) => {
      const deadline = Date.now() + 4_000;
      while (Date.now() < deadline) {
        const current = await readLog();
        if (current.some((entry) => entry.kind === "start" && entry.generation === generation)) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.fail(`Timed out waiting for electrobun fixture generation ${generation}`);
    };

    const server = await createServer({
      configFile: false,
      root: directory,
      logLevel: "silent",
      server: { host: "127.0.0.1", port: 0 },
      plugins: [
        sewed({
          cwd: directory,
          main: "src/main/app.ts",
          runtime: "electrobun",
          electrobunArgs: ["dev", "--watch=false"],
          env: { ELECTROBUN_LOG: logPath },
          debounceMs: 10,
          onEvent: (event) => events.push(event),
        }),
      ],
    });
    let closed = false;
    try {
      await server.listen();
      await until(() => events.some((event) => event.type === "started"));
      await waitForStart("1");
      await writeFile(join(directory, "src/shared/value.ts"), "export const value = 2;\n");
      await until(() => events.filter((event) => event.type === "started").length === 2);
      await waitForStart("2");
      await server.close();
      closed = true;
      const entries = await readLog();
      const starts = entries.filter((entry) => entry.kind === "start");
      const stops = entries.filter((entry) => entry.kind === "sigterm");
      assert.equal(starts.length, 2);
      assert.deepEqual(starts[0]?.args, ["dev", "--watch=false"]);
      assert.equal(starts[0]?.hasIpc, false);
      assert.match(starts[0]?.rendererUrl ?? "", /^http:\/\/127\.0\.0\.1:\d+\/$/);
      assert.deepEqual(
        stops.map((entry) => entry.generation),
        ["1", "2"],
      );
    } finally {
      if (!closed) await server.close();
      await rm(directory, { recursive: true, force: true });
    }
  },
);

test("electrobun runtime preserves a direct executable override", async () => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), "sewed-vite-electrobun-bin-")));
  const marker = join(directory, "started.json");
  const release = join(directory, "release");
  const events: SewedViteEvent[] = [];
  await mkdir(join(directory, "src/main"), { recursive: true });
  await mkdir(join(directory, "node_modules"), { recursive: true });
  await symlink(typescript, join(directory, "node_modules/typescript"), "junction");
  await writeFile(join(directory, "package.json"), '{"type":"module"}\n');
  await writeFile(join(directory, "src/main/app.ts"), "export const app = 1;\n");
  await writeFile(
    join(directory, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { module: "NodeNext", rootDir: "src", skipLibCheck: true },
      files: ["src/main/app.ts"],
    }),
  );

  const script = `import { existsSync, writeFileSync } from "node:fs";
writeFileSync(${JSON.stringify(marker)}, JSON.stringify({
  hasIpc: typeof process.send === "function",
  rendererUrl: process.env.SEWED_RENDERER_URL,
  generation: process.env.SEWED_GENERATION,
}));
const timer = setInterval(() => {
  if (existsSync(${JSON.stringify(release)})) {
    clearInterval(timer);
    process.exit(0);
  }
}, 20);
process.on("SIGTERM", () => process.exit(0));`;

  const server = await createServer({
    configFile: false,
    root: directory,
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0 },
    plugins: [
      sewed({
        cwd: directory,
        main: "src/main/app.ts",
        runtime: "electrobun",
        electrobunPath: process.execPath,
        electrobunArgs: ["--input-type=module", "-e", script],
        debounceMs: 10,
        onEvent: (event) => events.push(event),
      }),
    ],
  });
  try {
    await server.listen();
    await until(() => events.some((event) => event.type === "started"));
    let payload: { readonly hasIpc: boolean; readonly rendererUrl: string; readonly generation: string } | undefined;
    const deadline = Date.now() + 4_000;
    while (Date.now() < deadline && payload === undefined) {
      try {
        payload = JSON.parse(await readFile(marker, "utf8")) as {
          readonly hasIpc: boolean;
          readonly rendererUrl: string;
          readonly generation: string;
        };
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    }
    assert.ok(payload !== undefined);
    assert.equal(payload.hasIpc, false);
    assert.equal(payload.generation, "1");
    assert.match(payload.rendererUrl, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    await writeFile(release, "done");
  } finally {
    await server.close();
    await rm(directory, { recursive: true, force: true });
  }
});

async function fixture(
  sources: {
    readonly files?: readonly string[];
    readonly include?: readonly string[];
    readonly extends?: string;
  },
  run: (fixture: {
    readonly directory: string;
    readonly events: SewedViteEvent[];
  }) => Promise<void>,
  setup?: (directory: string) => Promise<void>,
): Promise<void> {
  const directory = await realpath(await mkdtemp(join(tmpdir(), "sewed-vite-development-")));
  const events: SewedViteEvent[] = [];
  await mkdir(join(directory, "src/main"), { recursive: true });
  await mkdir(join(directory, "src/shared"), { recursive: true });
  await mkdir(join(directory, "node_modules"));
  await symlink(typescript, join(directory, "node_modules/typescript"), "junction");
  await writeFile(join(directory, "package.json"), '{"type":"module"}\n');
  await writeFile(join(directory, "src/shared/value.ts"), "export const value = 1;\n");
  await writeFile(
    join(directory, "src/main/app.ts"),
    'import { value } from "../shared/value.js"; export const app = value;\n',
  );
  await writeFile(
    join(directory, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { module: "NodeNext", rootDir: "src", skipLibCheck: true },
      ...sources,
    }),
  );
  await setup?.(directory);
  const server = await createServer({
    configFile: false,
    root: directory,
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0 },
    plugins: [
      sewed({
        cwd: directory,
        main: "src/main/app.ts",
        electronPath: process.execPath,
        electronArgs: ["--input-type=module", "-e", child],
        debounceMs: 10,
        onEvent: (event) => events.push(event),
      }),
    ],
  });
  try {
    await server.listen();
    await run({ directory, events });
  } finally {
    await server.close();
    await rm(directory, { recursive: true, force: true });
  }
}

/**
 * Waits until no event has arrived for a while and answers how many there are. A watcher can
 * report the fixture's own files late, which macOS does, so a test counts from here instead of
 * pinning the startup sequence.
 */
async function quiet(events: readonly SewedViteEvent[]): Promise<number> {
  const deadline = Date.now() + 4000;
  let seen = events.length;
  let since = Date.now();
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    if (events.length !== seen) {
      seen = events.length;
      since = Date.now();
    } else if (Date.now() - since >= 300 && events.at(-1)?.type === "started") return seen;
  }
  return assert.fail("Timed out waiting for the development events to settle");
}

async function until(predicate: () => boolean): Promise<void> {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("Timed out waiting for development event");
}
