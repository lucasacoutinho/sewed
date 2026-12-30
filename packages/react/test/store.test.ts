import assert from "node:assert/strict";
import { test } from "node:test";
import { storeSelector, subscribers } from "../src/internal/Store.ts";

const ignore = () => {};
const makeStore = () => subscribers();

void test("only a committed subscription changes the store selected by dependencies", () => {
  const select = storeSelector<ReturnType<typeof makeStore>>();
  const owner = {};
  const stable = {};
  const original = select(owner, [stable, Number.NaN, 0], makeStore);
  const unsubscribe = original.subscribe(ignore);
  assert.equal(select(owner, [stable, Number.NaN, 0], makeStore), original);
  assert.notEqual(select(owner, [stable, Number.NaN, -0], makeStore), original);
  assert.notEqual(select(owner, [stable, Number.NaN], makeStore), original);
  assert.notEqual(select({}, [stable, Number.NaN, 0], makeStore), original);
  // New object identities in speculative renders never displace the active subscription.
  for (let index = 0; index < 30; index++) {
    assert.notEqual(select(owner, [{}, Number.NaN, 0], makeStore), original);
  }
  assert.equal(select(owner, [stable, Number.NaN, 0], makeStore), original);
  const next = select(owner, [], makeStore);
  unsubscribe();
  const stop = next.subscribe(ignore);
  assert.equal(select(owner, [], makeStore), next);
  assert.notEqual(select(owner, [stable, Number.NaN, 0], makeStore), original);
  stop();
});
