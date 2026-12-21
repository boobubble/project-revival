import { Suspense, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSocialPage } from "@/lib/social/social.functions";
import { useSocialIdentity } from "@/lib/social/identity";
export function ProfilePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const identity = useSocialIdentity();
  const [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [open, setOpen] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          aria-label="Search eligible users"
          placeholder="Search by display name…"
          value={search}
          maxLength={100}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Find eligible users"
          onClick={() => {
            setQuery(search);
            setOpen(true);
          }}
        >
          <Search />
        </Button>
      </div>
      {open && identity.id ? (
        <Suspense
          fallback={
            <p role="status" className="text-xs">
              Loading users…
            </p>
          }
        >
          <PickerResults
            key={`${identity.id}:${identity.revision}:${query}`}
            userId={identity.id}
            revision={identity.revision}
            query={query}
            value={value}
            onChange={onChange}
          />
        </Suspense>
      ) : null}
      <Input
        aria-label="Selected user ID"
        placeholder="User ID"
        value={value}
        required
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
function PickerResults({
  userId,
  revision,
  query,
  value,
  onChange,
}: {
  userId: string;
  revision: number;
  query: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const load = useServerFn(getSocialPage);
  const [page, setPage] = useState(0);
  const { data } = useSuspenseQuery({
    queryKey: ["profile-picker", userId, revision, query, page],
    queryFn: () =>
      load({
        data: {
          section: "find-friends",
          search: query,
          page,
          filter: "all",
          period: "all",
          admin: false,
        },
      })
        .then((result) => ({
          profiles: result.profiles,
          error: result.message,
          hasMore: result.hasMore,
        }))
        .catch(() => ({
          profiles: [],
          error: "Eligible users could not be loaded. Retry the search.",
          hasMore: false,
        })),
    retry: false,
  });
  return (
    <div className="max-h-40 overflow-y-auto divide-y divide-border" aria-label="Eligible users">
      {data.profiles
        .filter((profile) => profile.id !== userId)
        .map((profile) => (
          <Button
            key={profile.id}
            type="button"
            variant="ghost"
            className="h-auto w-full justify-between rounded-none py-2"
            onClick={() => onChange(profile.id)}
          >
            <span className="min-w-0 truncate">{profile.name}</span>
            {profile.id === value ? <Check /> : null}
          </Button>
        ))}
      {data.error ? (
        <p role="alert" className="text-xs text-alert">
          {data.error}
        </p>
      ) : null}
      {!data.error && !data.profiles.some((profile) => profile.id !== userId) ? (
        <p className="text-xs text-muted-foreground">No eligible profiles found.</p>
      ) : null}
      <div className="flex items-center justify-between gap-2 py-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Previous eligible users"
          disabled={page === 0}
          onClick={() => setPage((value) => value - 1)}
        >
          <ArrowLeft />
        </Button>
        <span className="text-xs text-muted-foreground">Page {page + 1}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Next eligible users"
          disabled={!data.hasMore}
          onClick={() => setPage((value) => value + 1)}
        >
          <ArrowRight />
        </Button>
      </div>
    </div>
  );
}
