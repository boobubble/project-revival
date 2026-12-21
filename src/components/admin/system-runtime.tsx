import { createContext, useContext, type ReactNode } from "react";
import { emptyRuntime, type PublicRuntime } from "@/lib/system/contracts";
const RuntimeContext = createContext<PublicRuntime>(emptyRuntime);
export function SystemRuntimeProvider({
  value,
  children,
}: {
  value: PublicRuntime;
  children: ReactNode;
}) {
  return <RuntimeContext.Provider value={value}>{children}</RuntimeContext.Provider>;
}
export const useSystemRuntime = () => useContext(RuntimeContext);
