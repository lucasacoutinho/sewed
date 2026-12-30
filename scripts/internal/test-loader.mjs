// Only load tsx in Node's test workers. The suite also starts standalone
// compilers, application fixtures and CLIs that need their own loaders.
if (process.env.NODE_TEST_CONTEXT) {
  const options = process.env.NODE_OPTIONS?.replace(`--import=${import.meta.url}`, "").trim();
  if (options) {
    process.env.NODE_OPTIONS = options;
  } else {
    delete process.env.NODE_OPTIONS;
  }
  await import(import.meta.resolve("tsx"));
}
