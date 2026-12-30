import { Schema } from "effect";
import { Rules, compile as navigationCompile } from "../Navigation.ts";
import { protocolError } from "./ProtocolError.ts";

const decodeRules = Schema.decodeUnknownSync(Rules);

/** Validates and compiles a guest's navigation rules; `Protocol` on invalid input. */
export const compile = (rules: Rules): ReadonlyArray<(url: URL) => boolean> => {
  try {
    return navigationCompile(decodeRules(rules));
  } catch (error) {
    throw protocolError("Invalid navigation policy", error);
  }
};

/**
 * The guest's rule set, fixed at creation: `navigate` and history moves consult it. `check` serves
 * main's own `navigate`; a target outside the policy is main's mistake and fails with `Protocol`
 * without reaching the `blocked` stream, which reports only what the page started.
 */
export interface Policy {
  readonly allows: (url: URL) => boolean;
  readonly check: (raw: string) => URL;
}

export const make = (initial: Rules): Policy => {
  const rules = compile(initial);
  const allows = (url: URL) => rules.some((matches) => matches(url));
  return {
    allows,
    check: (raw) => {
      const url = URL.parse(raw);
      if (url === null) {
        throw protocolError("Invalid navigation URL");
      }
      if (!allows(url)) {
        throw protocolError("Navigation target is outside the navigation policy");
      }
      return url;
    },
  };
};
