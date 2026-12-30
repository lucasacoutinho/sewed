import { failure, isRecord, isWorkerData, loadOwner, utilityBoot } from "./OwnerEntry.ts";
import type { UtilityData } from "./UtilityBindings.ts";

const parent = process.parentPort;
if (!parent) {
  throw new Error("Invalid Sewed utility bootstrap");
}

let loading = false;
const initialize = async (event: Electron.MessageEvent) => {
  try {
    if (event.ports.length > 0) {
      for (const port of event.ports) {
        port.close();
      }
      throw new Error("Utility control message must not transfer ports");
    }
    const data: unknown = event.data;
    if (isRecord(data) && data._tag === "Shutdown") {
      process.exit(0);
    }
    if (
      loading ||
      !isRecord(data) ||
      data._tag !== "Initialize" ||
      !isWorkerData(data) ||
      !data.url.startsWith("file:")
    ) {
      throw new Error("Invalid utility Initialize message");
    }
    loading = true;
    const start = await loadOwner<typeof UtilityData.Type>(
      data.url,
      utilityBoot,
      async () => (await import("./utility-boot.ts")).bootElectronUtility,
    );
    parent.off("message", onMessage);
    start(data);
  } catch (error) {
    parent.postMessage(failure(error));
    process.exit(1);
  }
};
const onMessage = (event: Electron.MessageEvent): void => {
  void initialize(event);
};
parent.on("message", onMessage);
