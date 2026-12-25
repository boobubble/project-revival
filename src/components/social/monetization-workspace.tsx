import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
export function MonetizationWorkspace({ section }: { section: string }) {
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold">
        {section === "payments" ? "Payments" : "Subscriptions"}
      </h1>
      <p role="status" className="rounded-xl border border-border p-4">
        Payments are not connected. No checkout, paid subscription or payment confirmation is
        available.
      </p>
      <p>
        Saved plan descriptions do not charge members or grant paid access. A verified payment
        connection, approved products, prices and billing rules are required before taking payments.
      </p>
      <p className="text-sm text-muted-foreground">
        Your existing XP and reward history are unchanged. XP is not a cash wallet. Payment returns
        must never be accepted as proof of payment; confirmation must come from the payment service.
      </p>
      <Button asChild variant="outline">
        <Link to="/admin/$section" params={{ section: "plans" }}>
          View saved plans
        </Link>
      </Button>
      <p className="text-sm text-muted-foreground">
        No paid service was enabled and no commercial plan was changed.
      </p>
    </section>
  );
}
