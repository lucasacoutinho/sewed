// Keep this module free of runtime imports. Bundled entries bring their own Effect runtime.
import type { WorkerData } from "./WorkerBindings.ts";

export const workerBoot = Symbol.for("sewed/internal/worker-boot/v1");
export const utilityBoot = Symbol.for("sewed/internal/utility-boot/v1");
export const subprocessBoot = Symbol.for("sewed/internal/subprocess-utility-boot/v1");

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const isOwnerData = (
  data: unknown,
): data is Pick<typeof WorkerData.Type, "url" | "ownerId" | "bindings"> => {
  if (
    !isRecord(data) ||
    typeof data.url !== "string" ||
    typeof data.ownerId !== "string" ||
    !Array.isArray(data.bindings)
  )
    return false;
  for (const binding of data.bindings) {
    if (
      !isRecord(binding) ||
      typeof binding.key !== "string" ||
      typeof binding.ownerId !== "string"
    )
      return false;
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

export const unwrapDefault = (module: EntryModule): unknown => {
  const value = module.default;
  return isRecord(value) && "default" in value && !("protocol" in value) ? value.default : value;
};

export const failure = (cause: unknown) => ({
  _tag: "Failed" as const,
  message: (cause instanceof Error ? cause.message : String(cause)).slice(0, 256),
});

// The entry's public define() registers its own boot function. Only legacy definitions
// without that registration need the copy of Sewed next to the launcher.
export const loadOwner = async <Data>(
  url: string,
  key: symbol,
  fallback: () => Promise<(module: EntryModule, data: Data) => void>,
) => {
  const module: EntryModule = await import(url);
  const registered: unknown = Reflect.get(globalThis, key);
  const boot = typeof registered === "function" ? registered : await fallback();
  return (data: Data): void => {
    boot(module, data);
  };
};
