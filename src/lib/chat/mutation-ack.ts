// Enrichment is a read after a successful write, not part of its acknowledgment.
export async function acknowledgeMutation<T>(persisted: T, enrich: () => Promise<T>): Promise<T> {
  try {
    return await enrich();
  } catch {
    return persisted;
  }
}
