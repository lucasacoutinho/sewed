import type { WebContents } from "electron";
import { Effect, Scope } from "effect";
import * as Decidables from "../Decidables.ts";
import { generateInstanceId } from "../InstanceId.ts";
import type { Blocked } from "../WebContents.ts";
import * as ContentsDownloads from "./ContentsDownloads.ts";
import * as ContentsInput from "./ContentsInput.ts";
import * as ContentsPosture from "./ContentsPosture.ts";
import * as ContentsRegistry from "./ContentsRegistry.ts";
import * as Registry from "./DecisionRegistry.ts";
import * as Observers from "./Observers.ts";
import { core, type Owner } from "./WebContentsCore.ts";

/** Popups and attached webviews share guest policy. Each owner controls when the scope closes. */
export const acquire = (
  guest: WebContents,
  owner: Pick<Owner, "imageOf" | "displayScaleFactor" | "popup" | "allows">,
) =>
  Effect.gen(function* () {
    const lifetime = yield* Scope.make();
    const blocked = Observers.make<Blocked>("Blocked");
    const registry = Registry.make({
      owner: "contents",
      fallbacks: ContentsPosture.guestFallbacks(undefined),
    });
    const { contents, control } = yield* core(guest, {
      ...owner,
      registry,
      blocked: (kind, url) => blocked.publish({ kind, url }),
    }).pipe(Scope.provide(lifetime));
    const id = yield* generateInstanceId();
    const unregister = ContentsRegistry.register(guest.id, id);
    const uninstallDownloads = ContentsDownloads.install(guest.session, guest.id, {
      sourceId: id,
      onBlocked: (url) => blocked.publish({ kind: "download", url }),
      decide: (offer) => registry.resolveSync(Decidables.WebContents.Download, offer),
    });
    const input = ContentsInput.install(guest, registry);
    const release = (unpublish?: () => void) => {
      uninstallDownloads();
      unregister();
      unpublish?.();
      input.uninstall();
    };
    return { lifetime, blocked, registry, contents, control, id, release };
  });
