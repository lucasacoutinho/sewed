import { failure, isRecord, loadOwner, subprocessBoot } from "./OwnerEntry.ts";
import { isUtilityInit, type UtilityInitMessage } from "./SubprocessIpc.ts";

let loading = false;
const initialize = async (data: unknown) => {
  try {
    if (isRecord(data) && data._tag === "Shutdown") process.exit(0);
    if (loading || !isUtilityInit(data)) throw new Error("Invalid utility initialization message");
    loading = true;
    const start = await loadOwner<UtilityInitMessage>(
      data.url,
      subprocessBoot,
      async () => (await import("./subprocess-utility-boot.ts")).bootSubprocessUtility,
    );
    process.off("message", initialize);
    start(data);
  } catch (cause) {
    process.send?.(failure(cause));
    process.exitCode = 1;
    process.disconnect?.();
  }
};
process.on("message", initialize);
