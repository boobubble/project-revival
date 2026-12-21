// Request-local durations only: never attach actor IDs, tokens or message text.
export function createSendTiming(clock: () => number = () => performance.now()) {
  const started = clock();
  const stages: string[] = [];
  return {
    async measure<T>(stage: "actor" | "persist" | "enrich", work: () => Promise<T>): Promise<T> {
      const before = clock();
      try {
        return await work();
      } finally {
        stages.push(`${stage};dur=${Math.max(0, clock() - before).toFixed(1)}`);
      }
    },
    header() {
      return [...stages, `chat;dur=${Math.max(0, clock() - started).toFixed(1)}`].join(", ");
    },
  };
}