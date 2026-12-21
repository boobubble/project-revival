import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { SocialAction, SocialPage } from "@/lib/social/contracts";
export function FeatureSettings({
  data,
  busy,
  run,
}: {
  data: SocialPage;
  busy: boolean;
  run: (value: Omit<SocialAction, "requestId">) => Promise<boolean>;
}) {
  return (
    <section className="space-y-4 border-t border-border pt-4">
      <h2 className="font-bold">Platform features</h2>
      {["feed", "poetry", "confessions", "competitions", "communities", "live", "maintenance"].map(
        (key) => (
          <div key={key} className="flex items-center justify-between gap-3">
            <Label htmlFor={`feature-${key}`} className="capitalize">
              {key}
            </Label>
            <Switch
              id={`feature-${key}`}
              disabled={!data.ready || !data.admin || busy}
              checked={data.preferences[key] ?? key !== "maintenance"}
              onCheckedChange={(checked) =>
                run({ action: "configure", preferences: { [key]: checked } })
              }
            />
          </div>
        ),
      )}
    </section>
  );
}
