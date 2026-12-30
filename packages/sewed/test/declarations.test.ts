import assert from "node:assert/strict";
import { test } from "node:test";
import { make as declarationMake } from "../src/Declaration.ts";
import { definition as declarationStoreDefinition } from "../src/internal/DeclarationStore.ts";
import {
  apply as declarationsApply,
  commandLine,
  paths,
  gpu,
  identity,
  commandLineArgument,
  commandLineRemoval,
} from "../src/internal/Declarations.ts";
import type {
  CommandLineNative,
  PathsNative,
  GpuNative,
  IdentityNative,
} from "../src/internal/Declarations.ts";

const notReady = { isReady: () => false };

void test("a declaration is inert when made, frozen, and readable through its internal store", () => {
  let applied = 0;
  const value = declarationMake("counter", () => {
    applied++;
  });
  assert.equal(applied, 0);
  assert.ok(Object.isFrozen(value));
  const definition = declarationStoreDefinition(value);
  assert.equal(definition?.name, "counter");
  definition?.apply();
  assert.equal(applied, 1);
  // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
  assert.equal(declarationStoreDefinition({ name: "forged", apply() {} }), undefined);
});

void test("apply walks the list in order, calling thunks where they stand", () => {
  const order: Array<string> = [];
  const step = (name: string) => declarationMake(name, () => order.push(name));
  const error = declarationsApply([step("a"), () => step("b"), step("c")], notReady);
  assert.equal(error, undefined);
  assert.deepEqual(order, ["a", "b", "c"]);
});

void test("a failing declaration stops the walk with Startup naming it, and later ones do not apply", () => {
  const order: Array<string> = [];
  const error = declarationsApply(
    [
      declarationMake("first", () => order.push("first")),
      declarationMake("broken", () => {
        throw new Error("no");
      }),
      declarationMake("never", () => order.push("never")),
    ],
    notReady,
  );
  assert.equal(error?.code, "Startup");
  assert.match(error?.message ?? "", /"broken"/);
  assert.ok(error?.cause instanceof Error);
  assert.equal(error.cause.message, "no");
  assert.deepEqual(order, ["first"]);
});

void test("a thunk that throws fails Startup with its position, and a foreign value is refused", () => {
  const thrown = declarationsApply(
    [
      declarationMake("ok", () => {}),
      () => {
        throw new Error("cannot compute");
      },
    ],
    notReady,
  );
  assert.equal(thrown?.code, "Startup");
  assert.match(thrown?.message ?? "", /1/);
  // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
  const foreign = declarationsApply([{ name: "x", apply() {} }], notReady);
  assert.equal(foreign?.code, "Startup");
});

void test("apply refuses a non-empty list once Electron is ready, applying nothing", () => {
  const order: Array<string> = [];
  const step = (name: string) => declarationMake(name, () => order.push(name));
  const error = declarationsApply([step("a"), step("b")], { isReady: () => true });
  assert.equal(error?.code, "Startup");
  assert.match(error?.message ?? "", /App\.run was called after Electron was ready/);
  assert.deepEqual(order, [], "the fake natives record no call");
});

void test("apply allows an empty list once Electron is ready; it declares nothing", () => {
  assert.equal(declarationsApply([], { isReady: () => true }), undefined);
});

void test("apply behaves as today when Electron is not ready", () => {
  const order: Array<string> = [];
  const step = (name: string) => declarationMake(name, () => order.push(name));
  assert.equal(declarationsApply([step("a")], { isReady: () => false }), undefined);
  assert.deepEqual(order, ["a"]);
});

void test("commandLine appends a switch with or without a value, and refuses a bad name at apply", () => {
  const appended: Array<Array<unknown>> = [];
  const native: CommandLineNative = {
    appendSwitch: (...args) => {
      appended.push(args);
    },
    appendArgument: (value) => {
      appended.push(["argument", value]);
    },
    removeSwitch: (name) => {
      appended.push(["remove", name]);
    },
  };
  assert.equal(
    declarationsApply(
      [
        commandLine(native, { name: "lang", value: "en" }),
        commandLine(native, { name: "enable-logging" }),
      ],
      notReady,
    ),
    undefined,
  );
  assert.deepEqual(appended, [["lang", "en"], ["enable-logging"]]);
  const bad = declarationsApply([commandLine(native, { name: "--lang", value: "en" })], notReady);
  assert.equal(bad?.code, "Startup");
  assert.equal(appended.length, 2);
});

void test("paths decodes every entry before setting any, so a bad name sets nothing", () => {
  const set: Array<[string, string]> = [];
  const native: PathsNative = {
    setPath: (name, path) => {
      set.push([name, path]);
    },
    ensureDirectory: () => {},
  };
  assert.equal(
    declarationsApply([paths(native, { sessionData: "/s", crashDumps: "/c" })], notReady),
    undefined,
  );
  assert.deepEqual(set, [
    ["sessionData", "/s"],
    ["crashDumps", "/c"],
  ]);
  const bad = declarationsApply(
    // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
    [paths(native, { userData: "/u", cache: "/x" })],
    notReady,
  );
  assert.equal(bad?.code, "Startup");
  assert.equal(set.length, 2);
  const empty = declarationsApply([paths(native, { userData: "" })], notReady);
  assert.equal(empty?.code, "Startup");
});

void test("paths creates every declared directory before setting any path, in declaration order, and never for exe or module", () => {
  const created: Array<string> = [];
  const set: Array<[string, string]> = [];
  const native: PathsNative = {
    setPath: (name, path) => {
      set.push([name, path]);
    },
    ensureDirectory: (path) => {
      created.push(path);
    },
  };
  const error = declarationsApply(
    [
      paths(native, {
        sessionData: "/deep/session",
        logs: "/deep/logs",
        exe: "/opt/app/app",
        module: "/opt/app/app.node",
      }),
    ],
    notReady,
  );
  assert.equal(error, undefined);
  assert.deepEqual(
    created,
    ["/deep/session", "/deep/logs"],
    "exe and module are files, not created",
  );
  assert.deepEqual(set, [
    ["sessionData", "/deep/session"],
    ["logs", "/deep/logs"],
    ["exe", "/opt/app/app"],
    ["module", "/opt/app/app.node"],
  ]);
});

void test("a throwing ensureDirectory fails Startup naming paths, with the path in its message, and sets nothing", () => {
  const set: Array<[string, string]> = [];
  const native: PathsNative = {
    setPath: (name, path) => {
      set.push([name, path]);
    },
    ensureDirectory: (path) => {
      throw new Error(`ENOENT: no such file or directory, mkdir '${path}'`);
    },
  };
  const error = declarationsApply(
    [paths(native, { sessionData: "/missing/three/levels/deep" })],
    notReady,
  );
  assert.equal(error?.code, "Startup");
  assert.match(error?.message ?? "", /"paths"/);
  assert.ok(error?.cause instanceof Error);
  assert.match(error.cause.message, /\/missing\/three\/levels\/deep/);
  assert.deepEqual(set, [], "the fake's setPath log is empty");
});

void test("gpu disables acceleration only when told to, and refuses a non-boolean", () => {
  let disabled = 0;
  let unblocked = 0;
  const native: GpuNative = {
    disableHardwareAcceleration: () => {
      disabled++;
    },
    disableDomainBlockingFor3DAPIs: () => {
      unblocked++;
    },
  };
  assert.equal(
    declarationsApply(
      [gpu(native, { acceleration: true, domainBlockingFor3DAPIs: false })],
      notReady,
    ),
    undefined,
  );
  assert.equal(unblocked, 1, "3D API blocking is lifted only when asked");
  assert.equal(disabled, 0);
  assert.equal(declarationsApply([gpu(native, { acceleration: true })], notReady), undefined);
  assert.equal(disabled, 0);
  assert.equal(declarationsApply([gpu(native, { acceleration: false })], notReady), undefined);
  assert.equal(disabled, 1);
  assert.equal(
    // @ts-expect-error Exercise invalid input that JavaScript callers can supply.
    declarationsApply([gpu(native, { acceleration: "no" })], notReady)?.code,
    "Startup",
  );
});

void test("identity sets the user model id, and refuses an empty one", () => {
  const ids: Array<string> = [];
  const calls: Array<Array<unknown>> = [];
  const native: IdentityNative = {
    setAppUserModelId: (id) => {
      ids.push(id);
    },
    setName: (name) => calls.push(["name", name]),
    setDesktopName: (name) => calls.push(["desktop", name]),
    enableSandbox: () => calls.push(["sandbox"]),
  };
  assert.equal(
    declarationsApply(
      [
        identity(native, {
          name: "Sewed",
          desktopName: "sewed.desktop",
          sandbox: true,
        }),
      ],
      notReady,
    ),
    undefined,
  );
  assert.deepEqual(
    calls,
    process.platform === "linux"
      ? [["name", "Sewed"], ["desktop", "sewed.desktop"], ["sandbox"]]
      : [["name", "Sewed"], ["sandbox"]],
    "the desktop name applies on Linux alone",
  );
  assert.equal(
    declarationsApply([identity(native, { userModelId: "dev.sewed.app" })], notReady),
    undefined,
  );
  assert.deepEqual(ids, ["dev.sewed.app"]);
  assert.equal(declarationsApply([identity(native, {})], notReady), undefined);
  assert.equal(
    declarationsApply([identity(native, { userModelId: "" })], notReady)?.code,
    "Startup",
  );
  assert.deepEqual(ids, ["dev.sewed.app"]);
});

void test("a bare argument and a switch removal apply before readiness and refuse bad input", () => {
  const calls: Array<Array<unknown>> = [];
  const native: CommandLineNative = {
    appendSwitch: () => {},
    appendArgument: (value) => {
      calls.push(["argument", value]);
    },
    removeSwitch: (name) => {
      calls.push(["remove", name]);
    },
  };
  assert.equal(
    declarationsApply(
      [commandLineArgument(native, "--inspect=0"), commandLineRemoval(native, "enable-logging")],
      notReady,
    ),
    undefined,
  );
  assert.deepEqual(calls, [
    ["argument", "--inspect=0"],
    ["remove", "enable-logging"],
  ]);
  assert.equal(declarationsApply([commandLineArgument(native, "")], notReady)?.code, "Startup");
  assert.equal(
    declarationsApply([commandLineRemoval(native, "bad name")], notReady)?.code,
    "Startup",
  );
});
