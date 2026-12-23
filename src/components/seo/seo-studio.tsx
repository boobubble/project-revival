import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ShieldCheck } from "lucide-react";

/** Chatroom entry only; the administrator workspace owns saved department state. */
export function SeoStudio() {
  return (
    <section className="premium-panel space-y-5 rounded-xl border p-6">
      <ShieldCheck className="size-8 text-primary" />
      <h1 className="font-display text-3xl font-bold">SEO Studio</h1>
      <p className="text-muted-foreground">
        Seven specialists, source-backed research, exact-version reviews and CMS drafts. Research
        and execution history come from saved administrator records, never simulated results.
      </p>
      <p className="text-sm text-muted-foreground">
        ChatGPT connection must be verified separately. Automatic execution and publication remain
        off by default.
      </p>
      <Button asChild>
        <Link to="/admin/$section" params={{ section: "seo-studio" }}>
          Open SEO Department
        </Link>
      </Button>
    </section>
  );
}
