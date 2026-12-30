import { parentPort, workerData } from "node:worker_threads";
import { failure, isRecord, isWorkerData, loadOwner, workerBoot } from "./OwnerEntry.ts";

const port = parentPort;
if (!port) {
  throw new Error("Invalid Sewed worker bootstrap");
}

// A module can suspend indefinitely in top-level await before the runtime subscribes.
const stopDuringImport = (message: unknown) => {
  if (isRecord(message) && message._tag === "Shutdown") {
    process.exit(0);
  }
};
try {
  if (!isWorkerData(workerData)) {
    throw new Error("Invalid worker initialization data");
  }
  port.on("message", stopDuringImport);
  const start = await loadOwner<void>(
    workerData.url,
    workerBoot,
    async () => (await import("./worker-boot.ts")).bootWorker,
  );
  port.off("message", stopDuringImport);
  start();
} catch (error) {
  port.postMessage(failure(error));
  process.exitCode = 1;
  port.close();
}
