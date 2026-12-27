import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { getStudioConnection } from "@/lib/seo-studio/studio.functions";
export function StudioConnection({ identity }: { identity: string }) {
  const load = useServerFn(getStudioConnection);
  const query = useQuery({
    queryKey: ["seo-studio-connection", identity],
    queryFn: () => load(),
    retry: false,
    staleTime: 60000,
  });
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="font-display text-lg font-bold">ChatGPT Connection Status</h2>
      <p role="status" className="mt-2 text-sm">
        {query.isPending
          ? "Checking configuration…"
          : query.isError
            ? "Connection check unavailable"
            : query.data.status}
      </p>
      {query.data && (
        <div className="mt-3 space-y-2 text-sm text-muted-foreground">
          <p>
            OpenAI API:{" "}
            {query.data.configured ? "Configured; execution not tested" : "Not configured"} · OAuth:{" "}
            {query.data.oauthReady ? "Discovery ready" : "Not ready"}
          </p>
          <p>{query.data.detail}</p>
          <p>{query.data.apiDetail}</p>
          <p>
            Remote MCP address: <code>/mcp</code>. Authenticated and operational status is confirmed
            only by a successful connection_status tool call from ChatGPT.
          </p>
        </div>
      )}
      <Button
        className="mt-4 h-auto min-h-9 max-w-full whitespace-normal"
        variant="outline"
        disabled={query.isFetching}
        onClick={() => query.refetch()}
      >
        Check connection status
      </Button>
    </section>
  );
}
