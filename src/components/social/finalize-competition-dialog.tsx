import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CompetitionProgress, SocialEntry } from "@/lib/social/contracts";
import { finalizeCompetitionSchema } from "@/lib/social/competition-rewards";
import { finalizeCompetition } from "@/lib/social/competition-rewards.functions";
import { getSocialPage } from "@/lib/social/social.functions";

type Settings = CompetitionProgress["settings"][number];

export function FinalizeCompetitionDialog({
  entry,
  settings,
  userId,
  revision,
  onClose,
  onSaved,
}: {
  entry: SocialEntry;
  settings: Settings;
  userId: string;
  revision: number;
  onClose: () => void;
  onSaved: (places: number) => void;
}) {
  const load = useServerFn(getSocialPage);
  const finalize = useServerFn(finalizeCompetition);
  const client = useQueryClient();
  const [page, setPage] = useState(0);
  const [loaded, setLoaded] = useState<SocialEntry[]>([]);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("none");
  const [third, setThird] = useState("none");
  const [error, setError] = useState<string | null>(null);
  const { data } = useSuspenseQuery({
    queryKey: ["social", userId, revision, "competitions", "detail", entry.id, page],
    queryFn: () =>
      load({
        data: {
          section: "competitions",
          search: "",
          page,
          filter: "all",
          period: "all",
          admin: true,
          entryId: entry.id,
        },
      }),
    retry: false,
  });

  useEffect(() => {
    const eligible = data.entries.filter(
      (item) => item.parentId === entry.id && item.status === "published",
    );
    setLoaded((current) => {
      const byId = new Map([...current, ...eligible].map((item) => [item.id, item]));
      return [...byId.values()].sort(
        (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
      );
    });
  }, [data, entry.id]);

  const mutation = useMutation({
    mutationFn: (input: {
      competitionId: string;
      first: string;
      second: string | null;
      third: string | null;
    }) => finalize({ data: input }),
    onSuccess: (result) => {
      if (!result.ok) {
        setError(result.error);
        return;
      }
      void client.invalidateQueries({ queryKey: ["social", userId, revision] });
      onSaved(result.data.places);
    },
    onError: () =>
      setError(
        "Results were not finalized. No XP award is acknowledged; check the entries and retry.",
      ),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const checked = finalizeCompetitionSchema.safeParse({
      competitionId: entry.id,
      first,
      second: settings.winnerCount >= 2 && second !== "none" ? second : null,
      third: settings.winnerCount >= 3 && third !== "none" ? third : null,
    });
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Choose the winning entries.");
      return;
    }
    mutation.mutate(checked.data);
  }

  function PlaceSelect({
    place,
    value,
    onChange,
    optional,
  }: {
    place: number;
    value: string;
    onChange: (value: string) => void;
    optional: boolean;
  }) {
    return (
      <div>
        <Label htmlFor={`winner-place-${place}`}>Place {place}</Label>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={`winner-place-${place}`}>
            <SelectValue placeholder="Choose a published entry" />
          </SelectTrigger>
          <SelectContent>
            {optional ? <SelectItem value="none">Not awarded</SelectItem> : null}
            {loaded.map((submission) => (
              <SelectItem key={submission.id} value={submission.id}>
                {submission.authorName} · {submission.body.slice(0, 80)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Choose winners · {entry.title || "Competition"}</DialogTitle>
          <DialogDescription>
            Select real published entries. Finalization closes the competition and awards the stored
            place XP exactly once; it cannot be edited afterwards.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <PlaceSelect place={1} value={first} onChange={setFirst} optional={false} />
          {settings.winnerCount >= 2 ? (
            <PlaceSelect place={2} value={second} onChange={setSecond} optional />
          ) : null}
          {settings.winnerCount >= 3 ? (
            <PlaceSelect place={3} value={third} onChange={setThird} optional />
          ) : null}
          {!loaded.length ? (
            <p role="status" className="text-sm text-muted-foreground">
              No published entries are available on the loaded pages.
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!page || mutation.isPending}
              onClick={() => setPage((current) => current - 1)}
            >
              <ArrowLeft /> Previous entries
            </Button>
            <span className="text-xs text-muted-foreground">Page {page + 1}</span>
            <Button
              type="button"
              variant="outline"
              disabled={!data.hasMore || mutation.isPending}
              onClick={() => setPage((current) => current + 1)}
            >
              Next entries <ArrowRight />
            </Button>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={mutation.isPending || !first}>
            {mutation.isPending ? "Finalizing…" : "Finalize results and award XP"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
