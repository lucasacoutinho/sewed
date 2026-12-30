import { Exit, Schema } from "effect";
import type { SchemaAST, SchemaGetter } from "effect";

const isSyncGetter = (getter: SchemaGetter.Getter<unknown, unknown, unknown>): boolean => {
  const tag = getter._tag;
  return tag === "Passthrough" || tag === "Transform" || tag === "TransformOptional";
};

const isPureSyncAst = (ast: SchemaAST.AST, visited: Set<SchemaAST.AST>): boolean => {
  if (visited.has(ast)) {
    return true;
  }
  visited.add(ast);
  if (
    ast.context?.constructorDefault !== undefined &&
    !Exit.isExit(ast.context.constructorDefault)
  ) {
    return false;
  }
  if (ast.encoding !== undefined) {
    for (const link of ast.encoding) {
      if (link.transformation._tag !== "Transformation") {
        return false;
      }
      if (!isSyncGetter(link.transformation.decode) || !isSyncGetter(link.transformation.encode)) {
        return false;
      }
      if (!isPureSyncAst(link.to, visited)) {
        return false;
      }
    }
  }
  switch (ast._tag) {
    case "Arrays":
      return (
        ast.elements.every((el) => isPureSyncAst(el, visited)) &&
        ast.rest.every((el) => isPureSyncAst(el, visited))
      );
    case "Objects":
      return (
        ast.propertySignatures.every((sig) => isPureSyncAst(sig.type, visited)) &&
        ast.indexSignatures.every(
          (sig) => isPureSyncAst(sig.parameter, visited) && isPureSyncAst(sig.type, visited),
        )
      );
    case "Union":
      return ast.types.every((member) => isPureSyncAst(member, visited));
    case "Declaration":
      return ast.typeParameters.every((param) => isPureSyncAst(param, visited));
    case "Suspend":
      return isPureSyncAst(ast.thunk(), visited);
    default:
      return true;
  }
};

/**
 * Reports whether `schema` uses only synchronous, service-free transformations (no effectful
 * getters, middleware transformations, or effectful constructor defaults; recursive `Suspend`
 * thunks are checked with cycle detection). When true, `DecodingServices` and `EncodingServices`
 * are empty so synchronous codecs can run directly without allocating an Effect fiber per RPC call.
 */
export const isPureSyncSchema = (
  schema: Schema.Top,
): schema is Schema.Codec<unknown, unknown, never, never> => isPureSyncAst(schema.ast, new Set());

const isPlainStructuralAst = (ast: SchemaAST.AST, visited: Set<SchemaAST.AST>): boolean => {
  if (visited.has(ast)) {
    return true;
  }
  visited.add(ast);
  if (ast.context?.constructorDefault !== undefined || ast.encoding !== undefined) {
    return false;
  }
  switch (ast._tag) {
    case "Arrays":
      return (
        ast.elements.every((el) => isPlainStructuralAst(el, visited)) &&
        ast.rest.every((el) => isPlainStructuralAst(el, visited))
      );
    case "Objects":
      return (
        ast.propertySignatures.every((sig) => isPlainStructuralAst(sig.type, visited)) &&
        ast.indexSignatures.every(
          (sig) =>
            isPlainStructuralAst(sig.parameter, visited) && isPlainStructuralAst(sig.type, visited),
        )
      );
    case "Union":
      return ast.types.every((member) => isPlainStructuralAst(member, visited));
    case "Declaration":
    case "Suspend":
      return false;
    default:
      return true;
  }
};

/**
 * Reports whether `schema` is a plain structural schema with no `Declaration` constructors,
 * transformations, or constructor defaults, so `encodeUnknownSync(toCodecJson(schema))` validates
 * and encodes `input` identically to `encode(schema.make(input))` in a single pass.
 */
export const isPlainStructuralSchema = (schema: Schema.Top): boolean =>
  isPlainStructuralAst(schema.ast, new Set());

export const makeSyncEncoder = <T, E>(
  schema: Schema.Codec<T, E, never, never>,
  parseOptions?: SchemaAST.ParseOptions,
): ((input: unknown) => E) => Schema.encodeUnknownSync(schema, parseOptions);

export const makeSyncDecoder = <T, E>(
  schema: Schema.Codec<T, E, never, never>,
  parseOptions?: SchemaAST.ParseOptions,
): ((input: unknown) => T) => Schema.decodeUnknownSync(schema, parseOptions);

export const decodeDefectSync = Schema.decodeUnknownSync(Schema.toCodecJson(Schema.Defect()));
