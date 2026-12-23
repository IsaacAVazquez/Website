/** An in-memory Netlify Blobs store with conditional writes, for tests that mock `@netlify/blobs`. */
export function fakeBlobStore() {
  const entries = new Map<string, { data: unknown; etag: string }>();
  let version = 0;
  return {
    entries,
    get: jest.fn(async (key: string) => structuredClone(entries.get(key)?.data ?? null)),
    getWithMetadata: jest.fn(async (key: string) => {
      const saved = entries.get(key);
      return saved ? { ...structuredClone(saved), metadata: {} } : null;
    }),
    setJSON: jest.fn(async (key: string, data: unknown, options: { onlyIfMatch?: string; onlyIfNew?: boolean } = {}) => {
      const saved = entries.get(key);
      if (options.onlyIfNew && saved) return { modified: false };
      if (options.onlyIfMatch && options.onlyIfMatch !== saved?.etag) return { modified: false };
      version += 1;
      entries.set(key, { data: structuredClone(data), etag: `v${version}` });
      return { modified: true, etag: `v${version}` };
    }),
  };
}
