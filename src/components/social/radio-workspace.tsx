import { Suspense, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listRadioStations, saveRadioStation } from "@/lib/social/radio.functions";
import { radioWriteSchema, type RadioStation } from "@/lib/social/radio";
import { useSocialIdentity } from "@/lib/social/identity";
export function RadioWorkspace({ admin = false }: { admin?: boolean }) {
  const identity = useSocialIdentity();
  return (
    <section className="space-y-5">
      <h2 className="text-xl font-bold">Yaarzo Radio</h2>
      {!identity.id ? (
        <p>Sign in to listen to configured stations.</p>
      ) : (
        <Suspense fallback={<p role="status">Loading stations…</p>}>
          <StationWorkspace admin={admin} />
        </Suspense>
      )}
    </section>
  );
}
function StationWorkspace({ admin }: { admin: boolean }) {
  const load = useServerFn(listRadioStations),
    save = useServerFn(saveRadioStation),
    client = useQueryClient();
  const { data: stations } = useSuspenseQuery({
    queryKey: ["radio-stations"],
    queryFn: () => load(),
  });
  const [selected, setSelected] = useState<RadioStation | null>(null),
    [status, setStatus] = useState("Stopped"),
    [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<RadioStation | null>(null),
    [name, setName] = useState(""),
    [url, setUrl] = useState(""),
    [enabled, setEnabled] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["radio-stations"] });
      setEditing(null);
      setName("");
      setUrl("");
      setEnabled(false);
      setError(null);
    },
  });
  const active =
    selected &&
    stations.find(
      (station) =>
        station.id === selected.id && station.enabled && station.version === selected.version,
    );
  return (
    <div className="space-y-5">
      {!stations.length && <p role="status">No authorized radio stations have been configured.</p>}
      <div className="space-y-3">
        {stations.map((station) => (
          <article
            key={station.id}
            className="grid min-w-0 gap-3 rounded-xl border border-border p-4 sm:flex sm:items-center sm:justify-between"
          >
            <span className="min-w-0 break-words">
              {station.name}
              {!station.enabled && " · Disabled"}
            </span>
            <div className="grid min-w-0 gap-2 sm:flex">
              <Button
                className="h-auto min-h-9 min-w-0 whitespace-normal break-words"
                disabled={!station.enabled}
                onClick={() => {
                  audio.current?.pause();
                  setSelected(station);
                  setStatus("Stopped");
                  setError(null);
                }}
              >
                Listen to {station.name}
              </Button>
              {admin && (
                <Button
                  className="h-auto min-h-9 min-w-0 whitespace-normal break-words"
                  variant="outline"
                  onClick={() => {
                    setEditing(station);
                    setName(station.name);
                    setUrl(station.streamUrl);
                    setEnabled(station.enabled);
                  }}
                >
                  Edit {station.name}
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
      {active && (
        <div className="space-y-3 rounded-xl border border-border p-4">
          <p className="font-semibold">{active.name}</p>
          <audio
            className="w-full"
            key={`${active.id}:${active.version}`}
            ref={audio}
            aria-label={`Radio player · ${active.name}`}
            controls
            preload="none"
            src={active.streamUrl}
            onPlaying={() => setStatus("Playing")}
            onWaiting={() => setStatus("Buffering")}
            onPause={() => setStatus("Paused")}
            onEnded={() => setStatus("Ended")}
            onError={() => {
              setStatus("Playback failed");
              setError("This audio stream could not be played. Check the station or try again.");
            }}
          />
          <p role="status">{status}</p>
          <Button
            onClick={() => {
              if (!audio.current) return;
              if (!audio.current.paused) {
                audio.current.pause();
                return;
              }
              setError(null);
              void audio.current.play().catch(() => {
                setStatus("Playback failed");
                setError("Playback could not start. Check the station and try again.");
              });
            }}
          >
            {status === "Playing" ? "Pause radio" : "Play radio"}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              audio.current?.pause();
              setSelected(null);
              setStatus("Stopped");
            }}
          >
            Stop radio
          </Button>
        </div>
      )}
      {admin && (
        <form
          className="space-y-3 rounded-xl border border-border p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = radioWriteSchema.safeParse({
              ...(editing ? { id: editing.id } : {}),
              name,
              streamUrl: url,
              enabled,
              expectedVersion: editing?.version ?? 0,
            });
            if (!parsed.success) {
              setError(parsed.error.issues[0]?.message ?? "Check the station details.");
              return;
            }
            mutation.mutate({ data: parsed.data });
          }}
        >
          <h3 className="font-semibold">{editing ? "Edit station" : "Add authorized station"}</h3>
          <p className="text-sm text-muted-foreground">
            Only add audio you are authorized to share with signed-in members. No station is
            invented or started automatically.
          </p>
          <Label htmlFor="radio-name">Station name</Label>
          <Input id="radio-name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Label htmlFor="radio-url">HTTPS audio URL</Label>
          <Input
            id="radio-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            Enable station
          </label>
          <Button disabled={mutation.isPending} type="submit">
            {mutation.isPending ? "Saving…" : "Save station"}
          </Button>
        </form>
      )}
      {(error || mutation.error) && (
        <p role="alert" className="text-destructive">
          {error ?? mutation.error?.message}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Radio uses your browser’s audio controls. Live broadcasting and video sessions still require
        a connected provider. Listening does not award XP.
      </p>
    </div>
  );
}
