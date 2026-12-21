import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { checkWebSocketSetup } from "@/lib/system/websocket-setup.functions";
import { gatewayEnvironment, probeGateway, suggestGateway } from "@/lib/system/websocket-setup";
import type { Check, EndpointSettings } from "@/lib/system/contracts";

export function WebSocketSetup({
  input,
  onDetect,
  onChecks,
}: {
  input: EndpointSettings;
  onDetect: (value: { url: string; healthUrl: string; allowedOrigins: string[] }) => void;
  onChecks: (checks: Check[]) => void;
}) {
  const [domain, setDomain] = useState("");
  const [lastSuccess, setLastSuccess] = useState<{ endpoint: string; at: string } | null>(null);
  const [notice, setNotice] = useState("");
  const controller = useRef<AbortController | null>(null);
  const check = useServerFn(checkWebSocketSetup);
  useEffect(() => {
    setDomain(window.location.origin);
    return () => controller.current?.abort();
  }, []);
  const connect = useMutation({
    mutationFn: async () => {
      controller.current?.abort();
      const current = new AbortController();
      controller.current = current;
      // Server-side admin and trusted-host validation happen before any token is sent.
      const checks = await check({
        data: { ...input, identifier: "websocket", chatEnabled: false },
      });
      if (current.signal.aborted) throw new Error("Connection check cancelled.");
      onChecks(checks);
      if (!checks.some((value) => value.name === "Gateway health" && value.status === "success"))
        throw new Error("HTTPS health check failed. No authentication token was sent.");
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session)
        throw new Error("Sign in with a configuration-admin account first.");
      const at = await probeGateway({
        endpoint: input.url,
        accessToken: data.session.access_token,
        userId: data.session.user.id,
        timeoutMs: input.timeoutMs,
        signal: current.signal,
        createSocket: (endpoint) => new WebSocket(endpoint),
      });
      return { endpoint: input.url, at };
    },
    onSuccess: (value) => setLastSuccess(value),
  });
  const download = () => {
    try {
      const blob = new Blob([gatewayEnvironment(input)], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "gateway.env.example";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setNotice("Configuration template downloaded. Add credentials only on your gateway host.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Invalid configuration.");
    }
  };
  const verified = lastSuccess?.endpoint === input.url && !connect.isError;
  return (
    <section aria-label="WebSocket Setup" className="space-y-3 rounded-lg border p-4">
      <h3 className="font-semibold">WebSocket Setup</h3>
      <p className="break-all text-xs text-muted-foreground">
        Detected application domain: {domain || "Detecting…"}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={connect.isPending}
          onClick={() => {
            try {
              onDetect(suggestGateway(domain));
              setNotice(
                "Suggested a separate WebSocket subdomain. Review it before connecting; detection does not provision DNS.",
              );
            } catch {
              setNotice(
                "Use your published HTTPS domain; local preview is not a deployment domain.",
              );
            }
          }}
        >
          Detect Domain
        </Button>
        <Button disabled={connect.isPending} onClick={() => connect.mutate()}>
          {connect.isPending ? "Connecting…" : "Connect / Reconnect"}
        </Button>
        <Button variant="outline" onClick={download}>
          Download Environment Template
        </Button>
        <Button asChild variant="outline">
          <a href="/downloads/portable-chat-gateway.zip" download="portable-chat-gateway.zip">
            Download Gateway Package
          </a>
        </Button>
      </div>
      <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 text-xs">
        <dt>Socket authentication</dt>
        <dd>{verified ? "Verified — read-only diagnostic" : "Not verified for this endpoint"}</dd>
        <dt>Last successful connection this session</dt>
        <dd className="break-all">{lastSuccess?.at ?? "None"}</dd>
        <dt>Deployment status</dt>
        <dd>Not deployed by this panel</dd>
        <dt>Production chat activation</dt>
        <dd>OFF — hosted acceptance required</dd>
      </dl>
      <p role="status" className="text-xs">
        {connect.error instanceof Error ? connect.error.message : notice}
      </p>
      <p className="text-xs text-muted-foreground">
        Connect checks HTTPS and a real authenticated socket without sending messages or changing
        device presence. Setup downloads are not deployment. Run the installer on a separate Linux
        VPS or Docker host; ordinary shared hosting cannot run this gateway. Credentials stay on
        that host. Last connection is session-only, not an acceptance record.
      </p>
    </section>
  );
}
