// Keep this module free of runtime imports. Bundled entries bring their own Effect runtime.
import type { WorkerData } from "./WorkerBindings.ts";

export const workerBoot = Symbol.for("sewed/internal/worker-boot/v1");
export const utilityBoot = Symbol.for("sewed/internal/utility-boot/v1");
export const subprocessBoot = Symbol.for("sewed/internal/subprocess-utility-boot/v1");

// File launchers must work without Effect. Each reader checks its own fields.
export interface OwnerFields extends EntryModule {
  readonly _tag?: unknown;
  readonly url?: unknown;
  readonly ownerId?: unknown;
  readonly key?: unknown;
  readonly bindings?: unknown;
}

export const isRecord = (value: unknown): value is OwnerFields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isOwnerData = (
  data: unknown,
): data is Pick<typeof WorkerData.Type, "url" | "ownerId" | "bindings"> => {
  if (
    !isRecord(data) ||
    typeof data.url !== "string" ||
    typeof data.ownerId !== "string" ||
    !Array.isArray(data.bindings)
  ) {
    return false;
  }
  for (const binding of data.bindings) {
    if (
      !isRecord(binding) ||
      typeof binding.key !== "string" ||
      typeof binding.ownerId !== "string"
    ) {
      return false;
    }
  }
  return true;
};

export const isWorkerData = (data: unknown): data is typeof WorkerData.Type =>
  isOwnerData(data) &&
  "diagnostics" in data &&
  typeof data.diagnostics === "boolean" &&
  "tracing" in data &&
  typeof data.tracing === "boolean";

export interface EntryModule {
  readonly default?: unknown;
}

export const unwrapDefault = (module: EntryModule): object | undefined => {
  const value = module.default;
  const definition =
    isRecord(value) && "default" in value && !("protocol" in value) ? value.default : value;
  // Only objects can be registered owner definitions. start reports invalid entries.
  return typeof definition === "object" && definition !== null ? definition : undefined;
};

export const failure = (cause: unknown) => ({
  _tag: "Failed" as const,
  message: (cause instanceof Error ? cause.message : String(cause)).slice(0, 256),
});

type Boot<Data> = (module: EntryModule, data: Data) => void;

// Only Sewed's own define() writes these versioned symbols, and always with that owner's Boot.
const isBoot = <Data>(value: unknown): value is Boot<Data> => typeof value === "function";

// The entry's public define() registers its own boot function. Only legacy definitions
// without that registration need the copy of Sewed next to the launcher.
export const loadOwner = async <Data>(
  url: string,
  key: symbol,
  fallback: () => Promise<Boot<Data>>,
) => {
  const module: unknown = await import(url);
  if (!isRecord(module)) {
    throw new TypeError("The owner entry is not a module");
  }
  const registered: unknown = Object.getOwnPropertyDescriptor(globalThis, key)?.value;
  const boot = isBoot<Data>(registered) ? registered : await fallback();
  return (data: Data): void => {
    boot(module, data);
  };
};
