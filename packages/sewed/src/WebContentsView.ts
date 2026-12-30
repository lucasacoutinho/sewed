import type { Handle as SessionHandle } from "./Session.ts";
import type { Handle as NativeHandle } from "./internal/WebContentsView.ts";

export interface Options {
  readonly session?: SessionHandle;
  /** Whether Chromium throttles timers and animations while the view is hidden or occluded. */
  readonly backgroundThrottling?: boolean;
  /**
   * Makes the view over a clone of another view's web contents: the same render process, storage
   * and navigation history, with no page loaded until the program navigates it, and a lifetime of
   * its own. The clone takes its session and preferences from its original, so neither option
   * above may be given with it.
   */
  readonly cloneOf?: NativeHandle;
}

export { make } from "./internal/WebContentsView.ts";
export type { Handle } from "./internal/WebContentsView.ts";
