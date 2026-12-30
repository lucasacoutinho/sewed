import type { WebContents } from "electron";
import { Effect, Scope } from "effect";
import { WebContents as DecidablesWebContents } from "../Decidables.ts";
import { generateInstanceId } from "../InstanceId.ts";
import type { Blocked } from "../WebContents.ts";
import { install } from "./ContentsDownloads.ts";
import { install as contentsInputInstall } from "./ContentsInput.ts";
import { guestFallbacks } from "./ContentsPosture.ts";
import { register as contentsRegistryRegister } from "./ContentsRegistry.ts";
import { make as registryMake } from "./DecisionRegistry.ts";
import { make as observersMake } from "./Observers.ts";
import { core } from "./WebContentsCore.ts";
import type { Owner } from "./WebContentsCore.ts";

/** Popups and attached webviews share guest policy. Each owner controls when the scope closes. */
export const acquire = (
  guest: WebContents,
  owner: Pick<Owner, "imageOf" | "displayScaleFactor" | "popup" | "allows">,
) =>
  Effect.gen(function* () {
    const lifetime = yield* Scope.make();
    const blocked = observersMake<Blocked>("Blocked");
    const registry = registryMake({
      owner: "contents",
      fallbacks: guestFallbacks(undefined),
    });
    const { contents, control } = yield* core(guest, {
      ...owner,
      registry,
      blocked: (kind, url) => blocked.publish({ kind, url }),
    }).pipe(Scope.provide(lifetime));
    const id = yield* generateInstanceId();
    const unregister = contentsRegistryRegister(guest.id, id);
    const uninstallDownloads = install(guest.session, guest.id, {
      sourceId: id,
      onBlocked: (url) => blocked.publish({ kind: "download", url }),
      decide: (offer) => registry.resolveSync(DecidablesWebContents.Download, offer),
    });
    const input = contentsInputInstall(guest, registry);
    const release = (unpublish?: () => void) => {
      uninstallDownloads();
      unregister();
      unpublish?.();
      input.uninstall();
    };
    return { lifetime, blocked, registry, contents, control, id, release };
  });
