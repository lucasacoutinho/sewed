import { createHash } from "node:crypto";
import { Schema } from "effect";

/** A browser partition selected by a Sewed caller. */
export const Partition = Schema.Struct({
  kind: Schema.Literals(["memory", "persistent"]),
  name: Schema.String.check(Schema.isMinLength(1)),
  /**
   * `raw` hands the native runtime `name` unchanged (`persist:`-prefixed for a persistent
   * partition), for an application that already has users under a native partition name. Omitted
   * or `"hashed"` keeps the default `sewed-v1-<sha256>` mapping.
   */
  mapping: Schema.optionalKey(Schema.Literals(["hashed", "raw"])),
}).check(
  Schema.makeFilter(
    (partition) =>
      partition.kind !== "memory" ||
      partition.mapping !== "raw" ||
      !partition.name.startsWith("persist:") ||
      'A memory partition with raw mapping cannot use a name beginning with "persist:"',
  ),
);
export type Partition = typeof Partition.Type;
export const decodePartition = Schema.decodeUnknownSync(Partition);

/**
 * The literal string a partition selector resolves to, before the native host sees it.
 */
export const partitionKey = (partition: Partition): string => {
  const body =
    partition.mapping === "raw"
      ? partition.name
      : `sewed-v1-${createHash("sha256").update(partition.name, "utf16le").digest("hex")}`;
  return partition.kind === "persistent" ? `persist:${body}` : body;
};
