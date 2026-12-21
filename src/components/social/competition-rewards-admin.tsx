import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Lock, Settings, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { CompetitionProgress, SocialEntry } from "@/lib/social/contracts";
import { getCompetitionProgress } from "@/lib/social/social.functions";
import {
  DEFAULT_COMPETITION_REWARDS,
  configureCompetitionRewardsSchema,
  type CompetitionRewardSettings,
} from "@/lib/social/competition-rewards";
import { configureCompetitionRewards } from "@/lib/social/competition-rewards.functions";
import { FinalizeCompetitionDialog } from "./finalize-competition-dialog";

type StoredSettings = CompetitionProgress["settings"][number];

function draftFrom(settings: StoredSettings | undefined): CompetitionRewardSettings {
  if (!settings) return { ...DEFAULT_COMPETITION_REWARDS };
  return {
    entryType: settings.entryType,
    resultMode: settings.resultMode,
    rules: settings.rules,
    maxParticipants: settings.maxParticipants,
    winnerCount: settings.winnerCount,
    entryXp: settings.entryXp,
    firstXp: settings.firstXp,
    secondXp: settings.secondXp,
    thirdXp: settings.thirdXp,
    likesMissionXp: settings.likesMissionXp,
    featured: settings.featured,
  };
}

export function CompetitionRewardsAdmin({
  entries,
  userId,
  revision,
}: {
  entries: SocialEntry[];
  userId: string;
  revision: number;
}) {
  const load = useServerFn(getCompetitionProgress);
  const { data: progress } = useSuspenseQuery({
    queryKey: ["social", userId, revision, "competition-progress"],
    queryFn: () => load(),
    retry: false,
    staleTime: 15000,
  });
  const [configuring, setConfiguring] = useState<SocialEntry | null>(null);
  const [finalizing, setFinalizing] = useState<SocialEntry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const competitions = entries.filter((entry) => entry.kind === "competition");
  const finalizingSettings = finalizing
    ? progress?.settings.find((item) => item.competitionId === finalizing.id)
    : undefined;

  return (
    <section
      className="rounded-lg border border-border bg-card p-4"
      aria-label="Competition XP administration"
    >
      <h2 className="flex items-center gap-2 font-semibold">
        <Trophy className="size-5 text-amber" /> Competition XP rewards
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Configure the reviewed Proposal 08 rewards. The database validates every save and issues XP
        only for verified activity.
      </p>
      {!progress ? (
        <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <Lock className="size-4" /> Reward controls unlock after Proposal 08 is approved and
          applied. Nothing has been changed.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {competitions.map((entry) => {
            const settings = progress.settings.find((item) => item.competitionId === entry.id);
            const canFinalize =
              settings?.resultMode === "manual" &&
              !entry.winnerId &&
              !!entry.endsAt &&
              Date.now() >= Date.parse(entry.endsAt);
            return (
              <article
                key={entry.id}
                className="grid gap-3 border-t border-border pt-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <h3 className="break-words text-sm font-semibold">
                    {entry.title || "Untitled competition"}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {settings
                      ? `${settings.entryXp} XP entry · ${settings.firstXp}/${settings.secondXp}/${settings.thirdXp} XP places · ${settings.likesMissionXp} XP ten-like mission · ${settings.resultMode === "manual" ? "manual" : "vote"} results`
                      : "Unconfigured: this competition awards no XP."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!!entry.winnerId}
                    onClick={() => {
                      setNotice(null);
                      setConfiguring(entry);
                    }}
                  >
                    <Settings /> Reward settings
                  </Button>
                  {settings?.resultMode === "manual" && !entry.winnerId ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={!canFinalize}
                      title={
                        canFinalize ? undefined : "Results can be finalized after the closing time."
                      }
                      onClick={() => {
                        setNotice(null);
                        setFinalizing(entry);
                      }}
                    >
                      Choose winners
                    </Button>
                  ) : null}
                </div>
              </article>
            );
          })}
          {!competitions.length ? (
            <p className="text-sm text-muted-foreground">No competitions on this page.</p>
          ) : null}
        </div>
      )}
      {notice ? (
        <p role="status" className="mt-3 text-sm text-success">
          {notice}
        </p>
      ) : null}
      {configuring ? (
        <RewardSettingsDialog
          entry={configuring}
          settings={progress?.settings.find((item) => item.competitionId === configuring.id)}
          userId={userId}
          revision={revision}
          onClose={() => setConfiguring(null)}
          onSaved={() => {
            setConfiguring(null);
            setNotice(
              "Reward settings saved. Future eligible activity uses these server-stored amounts.",
            );
          }}
        />
      ) : null}
      {finalizing && finalizingSettings ? (
        <FinalizeCompetitionDialog
          entry={finalizing}
          settings={finalizingSettings}
          userId={userId}
          revision={revision}
          onClose={() => setFinalizing(null)}
          onSaved={(places) => {
            setFinalizing(null);
            setNotice(
              `Results finalized for ${places} ${places === 1 ? "place" : "places"}. Stored XP is now being refreshed.`,
            );
          }}
        />
      ) : null}
    </section>
  );
}

function RewardSettingsDialog({
  entry,
  settings,
  userId,
  revision,
  onClose,
  onSaved,
}: {
  entry: SocialEntry;
  settings: StoredSettings | undefined;
  userId: string;
  revision: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<CompetitionRewardSettings>(() => draftFrom(settings));
  const [error, setError] = useState<string | null>(null);
  const save = useServerFn(configureCompetitionRewards);
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (value: CompetitionRewardSettings) =>
      save({ data: { competitionId: entry.id, settings: value } }),
    onSuccess: (result) => {
      if (!result.ok) {
        setError(result.error);
        return;
      }
      void client.invalidateQueries({ queryKey: ["social", userId, revision] });
      onSaved();
    },
    onError: () =>
      setError("Reward settings were not saved. Your entries remain unchanged; please retry."),
  });
  const setNumber = (
    key: "entryXp" | "firstXp" | "secondXp" | "thirdXp" | "likesMissionXp",
    value: string,
  ) => setDraft((current) => ({ ...current, [key]: Number(value) }));

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const checked = configureCompetitionRewardsSchema.safeParse({
      competitionId: entry.id,
      settings: draft,
    });
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Check the reward settings.");
      return;
    }
    mutation.mutate(checked.data.settings);
  }

  const amounts = [
    ["entryXp", "Eligible entry XP", 10000],
    ["firstXp", "First place XP", 100000],
    ["secondXp", "Second place XP", 100000],
    ["thirdXp", "Third place XP", 100000],
    ["likesMissionXp", "Ten-like mission XP", 10000],
  ] as const;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Reward settings · {entry.title || "Competition"}</DialogTitle>
          <DialogDescription>
            {settings
              ? "These are the stored settings. Participation and finalization locks are enforced by the database."
              : "Draft a new configuration using the documented Proposal 08 defaults. Unconfigured competitions award no XP."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="reward-entry-type">Entry type</Label>
              <Select
                value={draft.entryType}
                onValueChange={(value: "text" | "poetry") =>
                  setDraft((current) => ({ ...current, entryType: value }))
                }
              >
                <SelectTrigger id="reward-entry-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Text</SelectItem>
                  <SelectItem value="poetry">Poetry</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="reward-result-mode">Result mode</Label>
              <Select
                value={draft.resultMode}
                onValueChange={(value: "votes" | "manual") =>
                  setDraft((current) => ({ ...current, resultMode: value }))
                }
              >
                <SelectTrigger id="reward-result-mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="votes">Votes</SelectItem>
                  <SelectItem value="manual">Admin chooses winners</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {amounts.map(([key, label, max]) => (
              <div key={key}>
                <Label htmlFor={`reward-${key}`}>{label}</Label>
                <Input
                  id={`reward-${key}`}
                  type="number"
                  min={0}
                  max={max}
                  step={1}
                  required
                  value={draft[key]}
                  onChange={(event) => setNumber(key, event.target.value)}
                />
              </div>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="reward-winner-count">Paid places</Label>
              <Select
                value={String(draft.winnerCount)}
                onValueChange={(value) =>
                  setDraft((current) => ({ ...current, winnerCount: Number(value) }))
                }
              >
                <SelectTrigger id="reward-winner-count">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3].map((count) => (
                    <SelectItem key={count} value={String(count)}>
                      {count}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="reward-cap">Participant cap (blank for none)</Label>
              <Input
                id="reward-cap"
                type="number"
                min={1}
                max={100000}
                step={1}
                value={draft.maxParticipants ?? ""}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    maxParticipants: event.target.value === "" ? null : Number(event.target.value),
                  }))
                }
              />
            </div>
          </div>
          <div>
            <Label htmlFor="reward-rules">Rules</Label>
            <Textarea
              id="reward-rules"
              maxLength={2000}
              value={draft.rules}
              onChange={(event) =>
                setDraft((current) => ({ ...current, rules: event.target.value }))
              }
            />
          </div>
          <label className="flex items-center gap-3 text-sm">
            <Switch
              checked={draft.featured}
              onCheckedChange={(featured) => setDraft((current) => ({ ...current, featured }))}
            />{" "}
            Featured competition
          </label>
          {error ? (
            <p role="alert" className="text-sm text-alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Save reward settings"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
