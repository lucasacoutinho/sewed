import { Predicate } from "effect";

// A slot is callable and exposes the Context service of its tag. Own function
// members (including the literal slot key) take precedence over the service.
export function taggedFunction<
  Tag extends object,
  Result,
  Fn extends (...args: Array<never>) => Result,
>(tag: Tag, fn: Fn): Tag & Fn;
export function taggedFunction(tag: object, fn: object): object {
  return new Proxy(fn, {
    get: (target, property) =>
      Predicate.hasProperty(target, property)
        ? target[property]
        : Predicate.hasProperty(tag, property)
          ? tag[property]
          : undefined,
    has: (target, property) => Reflect.has(target, property) || Reflect.has(tag, property),
  });
}
