import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getVisibleXp } from "@/lib/social/xp.functions";
import { useSocialIdentity } from "@/lib/social/identity";
import { XpSummary } from "./xp-summary";

export function useMemberXp(ids: string[]) {
  const { id, revision } = useSocialIdentity();
  const load = useServerFn(getVisibleXp);
  const targets = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["social", id, revision, "member-xp", targets],
    enabled: !!id && targets.length > 0,
    queryFn: async () => {
      const rows: { id: string; xp: number | null }[] = [];
      for (let offset = 0; offset < targets.length; offset += 30)
        rows.push(...(await load({ data: { ids: targets.slice(offset, offset + 30) } })));
      return Object.fromEntries(rows.map((row) => [row.id, row.xp]));
    },
    staleTime: 15000,
    refetchInterval: 60000,
    retry: false,
  });
}

export function MemberXp({ userId, compact = false }: { userId: string; compact?: boolean }) {
  const query = useMemberXp([userId]);
  return <XpSummary xp={query.data?.[userId]} compact={compact} />;
}
