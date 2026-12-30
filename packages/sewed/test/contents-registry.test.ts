import assert from "node:assert/strict";
import { test } from "node:test";
import {
  register as contentsRegistryRegister,
  handleIdOf,
} from "../src/internal/ContentsRegistry.ts";

void test("the contents registry maps native ids to handle ids until released", () => {
  const release = contentsRegistryRegister(7, "handle-a");
  assert.equal(handleIdOf(7), "handle-a");
  assert.equal(handleIdOf(8), undefined);
  assert.equal(handleIdOf(undefined), undefined);
  release();
  assert.equal(handleIdOf(7), undefined);
  release();
});

void test("a later registration for the same contents id survives an earlier release", () => {
  const first = contentsRegistryRegister(9, "old");
  const second = contentsRegistryRegister(9, "new");
  first();
  assert.equal(handleIdOf(9), "new");
  second();
  assert.equal(handleIdOf(9), undefined);
});
