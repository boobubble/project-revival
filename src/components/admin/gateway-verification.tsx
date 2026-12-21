import type { Check, Integration } from "@/lib/system/contracts";
import { AdminStatus } from "./admin-ui";

/** Transport health never stands in for authenticated chat acceptance. */
export function GatewayVerification({
  integration,
  checks,
}: {
  integration: Integration | undefined;
  checks: Check[];
}) {
  const healthy = checks.some(
    (check) => check.name === "Gateway health" && check.status === "success",
  );
  return (
    <section
      aria-label="WebSocket activation verification"
      className="space-y-3 rounded-lg border p-4"
    >
      <h3 className="font-semibold">WebSocket activation verification</h3>
      <AdminStatus tone="warning">Existing Supabase delivery active</AdminStatus>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-xs">
        <dt>Gateway HTTPS health</dt>
        <dd>{healthy ? "Responding — transport only" : "Not verified in this check"}</dd>
        <dt>Authenticated socket session</dt>
        <dd>Not verified</dd>
        <dt>Chatroom messaging</dt>
        <dd>Not verified on hosted gateway</dd>
        <dt>Private DM isolation</dt>
        <dd>Not verified on hosted gateway</dd>
        <dt>Multi-device presence</dt>
        <dd>Not verified on hosted gateway</dd>
        <dt>Gateway persistence & receipts</dt>
        <dd>Not verified on hosted gateway</dd>
        <dt>Durable receipt schema</dt>
        <dd>Prepared only — not applied to LIVE</dd>
        <dt>Last recorded endpoint check</dt>
        <dd className="max-w-48 break-all">{integration?.last_tested_at ?? "No recorded check"}</dd>
        <dt>Last successful chat acceptance test</dt>
        <dd>None recorded</dd>
      </dl>
      <p className="text-xs text-muted-foreground">
        Testing endpoint configuration does not activate WebSocket delivery. Hosted two-account
        messaging, a third-account privacy check and gateway-failure recovery must pass first. Guest
        gateway access remains disabled. Multiplayer stays independent.
      </p>
    </section>
  );
}
