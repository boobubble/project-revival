import { useLayoutEffect, useMemo } from "react";
export function createOperationFence(key = "") {
  let generation = 0;
  return {
    key,
    capture() {
      const request = generation;
      return () => request === generation;
    },
    invalidate() {
      generation++;
    },
  };
}
export function useOperationFence(key: string) {
  const fence = useMemo(() => createOperationFence(key), [key]);
  useLayoutEffect(() => () => fence.invalidate(), [fence]);
  return fence;
}
