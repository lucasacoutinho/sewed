import assert from "node:assert/strict";
import type { EventEmitter } from "node:events";
import type { Session, WebContents } from "electron";

// Electron's classes cannot be constructed in Node. Validate the fixture surface each
// adapter requires here and keep the object itself for listener and WeakMap identity.
type SessionFixture = EventEmitter & {
  setPermissionCheckHandler(...args: Array<never>): void;
  setPermissionRequestHandler(...args: Array<never>): void;
  setDevicePermissionHandler(...args: Array<never>): void;
};

function checkSession(fixture: SessionFixture): asserts fixture is SessionFixture & Session {
  assert.equal(typeof fixture.on, "function");
  assert.equal(typeof fixture.setPermissionCheckHandler, "function");
  assert.equal(typeof fixture.setPermissionRequestHandler, "function");
  assert.equal(typeof fixture.setDevicePermissionHandler, "function");
}

export const sessionDouble = (fixture: SessionFixture): Session => {
  checkSession(fixture);
  return fixture;
};

type CoreFixture = EventEmitter &
  Pick<
    WebContents,
    | "isDestroyed"
    | "getOSProcessId"
    | "getURL"
    | "isLoadingMainFrame"
    | "getZoomFactor"
    | "isAudioMuted"
    | "isCurrentlyAudible"
  > & {
    setWindowOpenHandler(...args: Array<never>): void;
    readonly navigationHistory: Pick<
      WebContents["navigationHistory"],
      "getAllEntries" | "getActiveIndex" | "canGoBack" | "canGoForward"
    >;
  };

type FramesFixture = EventEmitter &
  Pick<WebContents, "isOffscreen" | "isDestroyed" | "endFrameSubscription" | "getFrameRate"> & {
    beginFrameSubscription(...args: Array<never>): void;
  };

type PageFixture = EventEmitter &
  Pick<
    WebContents,
    "isLoading" | "isWaitingForResponse" | "isCrashed" | "isBeingCaptured" | "getDevToolsTitle"
  >;

type InspectionFixture = Pick<WebContents, "getProcessId" | "getZoomLevel"> & {
  readonly mainFrame: Pick<WebContents["mainFrame"], "processId" | "routingId" | "url">;
};

type ContentsFixture = CoreFixture | FramesFixture | PageFixture | InspectionFixture;

function checkContents(fixture: ContentsFixture): asserts fixture is ContentsFixture & WebContents {
  if ("navigationHistory" in fixture) {
    assert.equal(typeof fixture.setWindowOpenHandler, "function");
    assert.equal(typeof fixture.navigationHistory.getAllEntries, "function");
    assert.equal(typeof fixture.navigationHistory.getActiveIndex, "function");
    assert.equal(typeof fixture.navigationHistory.canGoBack, "function");
    assert.equal(typeof fixture.navigationHistory.canGoForward, "function");
    assert.equal(typeof fixture.getZoomFactor, "function");
    assert.equal(typeof fixture.isAudioMuted, "function");
    assert.equal(typeof fixture.isCurrentlyAudible, "function");
  } else if ("beginFrameSubscription" in fixture) {
    assert.equal(typeof fixture.beginFrameSubscription, "function");
    assert.equal(typeof fixture.endFrameSubscription, "function");
    assert.equal(typeof fixture.isOffscreen, "function");
  } else if ("mainFrame" in fixture) {
    assert.equal(typeof fixture.mainFrame.routingId, "number");
    assert.equal(typeof fixture.mainFrame.url, "string");
    assert.equal(typeof fixture.getProcessId, "function");
  } else {
    assert.equal(typeof fixture.isLoading, "function");
    assert.equal(typeof fixture.isCrashed, "function");
    assert.equal(typeof fixture.getDevToolsTitle, "function");
  }
}

export const contentsDouble = (fixture: ContentsFixture): WebContents => {
  checkContents(fixture);
  return fixture;
};
