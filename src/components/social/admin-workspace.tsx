import { AiChatroomWorkspace } from "@/components/ai-chatroom/workspace";
import { AiSocialWorkspace } from "@/components/ai-social/workspace";
import { MonetizationWorkspace } from "./monetization-workspace";
import { BackupWorkspace } from "./backup-workspace";
import { RadioWorkspace } from "./radio-workspace";
import { BrandingSettings } from "@/components/branding/branding-settings";
import { ThemeSettings } from "@/components/admin/theme-settings";
import { SocialLoginSettings } from "@/components/admin/social-login-settings";
import { Suspense, useRef, useState } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, RefreshCw, Search, Shield, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSocialIdentity } from "@/lib/social/identity";
import {
  adminAction,
  getAdminWorkspace,
  type AdminRow,
  type AdminActionInput,
} from "@/lib/social/admin.functions";
import { CommunityWorkspace } from "./workspace";
import { RoomManager } from "@/components/chat/room-manager";
import { AdminCatalog } from "./admin-catalog";
import { catalogSections } from "@/lib/social/admin-catalog";
import { ProfilePicker } from "./profile-picker";
import { adminDraftSchema } from "@/lib/social/admin-workflows";
import { SeoStudio } from "@/components/seo-studio/studio";
import { SeoAdminWorkspace } from "@/components/seo/seo-admin-workspace";
import { isSeoAdminSection } from "@/lib/seo/seo.constants";
const socialSections = new Set([
  "feed",
  "poetry",
  "confessions",
  "competitions",
  "communities",
  "levels",
  "rewards",
  "leaderboard",
  "notifications",
  "radio",
  "features",
  "settings",
]);
export function AdminWorkbench({ section, title }: { section: string; title?: string }) {
  const identity = useSocialIdentity();
  if (section === "payments" || section === "subscriptions")
    return <MonetizationWorkspace section={section} />;
  if (section === "backup") return <BackupWorkspace />;
  if (section === "radio") return <RadioWorkspace admin />;
  if (section === "seo-studio") return <SeoStudio />;
  if (section === "ai-social") return <AiSocialWorkspace admin />;
  if (section === "ai-chatroom-members") return <AiChatroomWorkspace />;
  if (section === "branding") return <BrandingSettings />;
  if (section === "theme-settings") return <ThemeSettings />;
  if (section === "social-login") return <SocialLoginSettings />;
  if (section === "settings")
    return (
      <div className="space-y-5">
        <Button asChild variant="outline">
          <Link to="/admin/$section" params={{ section: "social-login" }}>
            Authentication → Social Login Providers
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/admin/$section" params={{ section: "theme-settings" }}>
            Appearance → Theme Settings
          </Link>
        </Button>
        <CommunityWorkspace section={section} admin />
      </div>
    );
  // Content & SEO has its own workspace; every other catalog section keeps the generic editor.
  if (isSeoAdminSection(section)) return <SeoAdminWorkspace section={section} />;
  if (catalogSections.some((catalog) => catalog === section))
    return (
      <AdminCatalog
        section={section}
        title={
          title ??
          section
            .split("-")
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(" ")
        }
      />
    );
  if (socialSections.has(section)) return <CommunityWorkspace section={section} admin />;
  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase text-muted-foreground">
          Yaarzo Control Center
        </p>
        <h1 className="mt-1 text-2xl font-extrabold">
          {title ??
            section
              .split("-")
              .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
              .join(" ")}
        </h1>
      </header>
      {identity.id === undefined ? (
        <p role="status" className="text-sm text-muted-foreground">
          Checking account…
        </p>
      ) : !identity.id ? (
        <div className="border-y border-border py-10 text-center">
          <Shield className="mx-auto mb-3 text-primary" />
          <h2 className="font-bold">Administrator sign-in required</h2>
          <Button asChild className="mt-4">
            <Link to="/chatroom" search={{ account: "signin" }}>
              Open my account
            </Link>
          </Button>
        </div>
      ) : (
        <Suspense fallback={<p role="status">Loading…</p>}>
          <AdminData
            key={`${identity.id}:${identity.revision}:${section}`}
            section={section}
            id={identity.id}
            revision={identity.revision}
          />
        </Suspense>
      )}
    </div>
  );
}
function AdminData({ section, id, revision }: { section: string; id: string; revision: number }) {
  const load = useServerFn(getAdminWorkspace);
  const act = useServerFn(adminAction);
  const queryClient = useQueryClient();
  const identity = useSocialIdentity();
  const ref = useRef(identity);
  ref.current = identity;
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [memberRoom, setMemberRoom] = useState<string | null>(null);
  const [user, setUser] = useState("");
  const [role, setRole] = useState<"member" | "moderator">("member");
  const [roleOpen, setRoleOpen] = useState(false);
  const [globalRole, setGlobalRole] = useState<"admin" | "moderator" | "user">("user");
  const [roleOperation, setRoleOperation] = useState<"grant" | "revoke">("grant");
  const roleRequests = useRef(new Map<string, string>());
  const summaryOnly = ["dashboard", "system", "live-activity", "security"].includes(section);
  const { data, refetch } = useSuspenseQuery({
    queryKey: ["admin-workspace", id, revision, section, query, page, filter],
    queryFn: () =>
      load({ data: { section, search: query, page, filter } }).catch((error: unknown) => ({
        ready: false,
        message:
          error instanceof Error && /Administrator|Unauthorized/.test(error.message)
            ? "Administrator access is required."
            : "Records could not be loaded. Please retry.",
        rows: [],
        stats: {},
        hasMore: false,
      })),
    retry: false,
    staleTime: 10000,
  });
  const visibleRows = data.rows;
  async function action(value: AdminActionInput) {
    if (busy) return;
    const checked = adminDraftSchema.safeParse(value);
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Check your selection.");
      return;
    }
    if (!data.ready) {
      setError(data.message ?? "This service is unavailable.");
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const r = await act({ data: checked.data });
      if (ref.current.id !== id || ref.current.revision !== revision) return;
      if (!r.ok) {
        setError(r.error ?? "The change could not be saved.");
        return;
      }
      setSaved(true);
      if (value.action === "role")
        roleRequests.current.delete(`${value.userId}:${value.role}:${value.operation}`);
      setMemberRoom(null);
      setRoleOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin-workspace", id, revision] });
    } catch {
      if (ref.current.id === id && ref.current.revision === revision)
        setError("The change could not be saved. Check your access and retry.");
    } finally {
      if (ref.current.id === id && ref.current.revision === revision) setBusy(false);
    }
  }
  return (
    <>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setQuery(search.trim());
        }}
      >
        {!summaryOnly ? (
          <Input
            className="min-w-0 flex-1 basis-40"
            aria-label="Search records"
            placeholder="Search…"
            maxLength={100}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        ) : null}
        {!summaryOnly ? (
          <Button size="icon" variant="outline" aria-label="Search" title="Search">
            <Search />
          </Button>
        ) : null}
        <Button
          size="icon"
          variant="outline"
          type="button"
          aria-label="Refresh"
          title="Refresh"
          onClick={() => void refetch().catch(() => setError("Records could not be refreshed."))}
        >
          <RefreshCw />
        </Button>
        {["reports", "moderation"].includes(section) ? (
          <Select
            value={filter}
            onValueChange={(v) => {
              setFilter(v);
              setPage(0);
            }}
          >
            <SelectTrigger className="w-40" aria-label="Report status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["all", "open", "reviewing", "resolved", "dismissed"].map((v) => (
                <SelectItem key={v} value={v}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </form>
      {section === "staff" ? (
        <Button
          variant="outline"
          disabled={!data.ready || busy}
          onClick={() => {
            setRoleOpen(true);
            setUser("");
            setError(null);
          }}
        >
          <Shield />
          Manage global role
        </Button>
      ) : null}
      {data.message ? (
        <p role="status" className="border-y border-border py-4 text-sm text-muted-foreground">
          {data.message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-success">
          Change saved.
        </p>
      ) : null}
      {section === "security" ? (
        <p role="status" className="text-sm text-muted-foreground">
          Current protection counts only. This is not a full security certification;
          authentication-provider settings and hosted abuse tests need separate verification.
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-5 xl:grid-cols-3">
        {Object.entries(data.stats).map(([name, value]) => (
          <div className="border-l-2 border-primary pl-4" key={name}>
            <p className="text-3xl font-bold">{value.toLocaleString()}</p>
            <p className="text-xs capitalize text-muted-foreground">{name.replaceAll("_", " ")}</p>
          </div>
        ))}
      </div>
      <div className="divide-y divide-border">
        {visibleRows.map((row) => (
          <AdminRecord
            key={row.id}
            row={row}
            section={section}
            busy={busy || !data.ready}
            resolve={(status) => void action({ action: "resolve-report", id: row.id, status })}
            member={() => {
              setUser("");
              setError(null);
              setMemberRoom(row.id);
            }}
            manageRole={() => {
              setUser(row.userId ?? "");
              setRoleOpen(true);
              setError(null);
            }}
          />
        ))}
      </div>
      {!visibleRows.length && data.ready && !summaryOnly ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No records found.</p>
      ) : null}
      {!summaryOnly ? (
        <div className="flex justify-between gap-3">
          <Button variant="outline" disabled={!page} onClick={() => setPage((p) => p - 1)}>
            <ArrowLeft />
            Previous
          </Button>
          <span className="py-2 text-xs text-muted-foreground">Page {page + 1}</span>
          <Button variant="outline" disabled={!data.hasMore} onClick={() => setPage((p) => p + 1)}>
            Next
            <ArrowRight />
          </Button>
        </div>
      ) : null}
      <Dialog
        open={memberRoom !== null}
        onOpenChange={(v) => {
          if (!v && !busy) setMemberRoom(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add room member</DialogTitle>
            <DialogDescription>
              Only eligible users and permitted room roles can be assigned.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (memberRoom)
                void action({ action: "add-member", roomId: memberRoom, userId: user, role });
            }}
          >
            <Label htmlFor="member-user">User ID</Label>
            <ProfilePicker value={user} onChange={setUser} />
            <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
              <SelectTrigger aria-label="Room role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="member">Member</SelectItem>
                <SelectItem value="moderator">Moderator</SelectItem>
              </SelectContent>
            </Select>
            {error ? (
              <p role="alert" className="text-sm text-alert">
                {error}
              </p>
            ) : null}
            <Button disabled={!data.ready || busy || !user}>Add member</Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={roleOpen}
        onOpenChange={(value) => {
          if (!busy) setRoleOpen(value);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage global role</DialogTitle>
            <DialogDescription>Audited platform access</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const signature = `${user}:${globalRole}:${roleOperation}`;
              const requestId = roleRequests.current.get(signature) ?? crypto.randomUUID();
              roleRequests.current.set(signature, requestId);
              void action({
                action: "role",
                userId: user,
                role: globalRole,
                operation: roleOperation,
                requestId,
              });
            }}
          >
            <ProfilePicker value={user} onChange={setUser} />
            <Select
              value={globalRole}
              onValueChange={(value) => {
                if (value === "admin" || value === "moderator" || value === "user")
                  setGlobalRole(value);
              }}
            >
              <SelectTrigger aria-label="Global role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="user">User</SelectItem>
                <SelectItem value="moderator">Moderator</SelectItem>
                <SelectItem value="admin">Administrator</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={roleOperation}
              onValueChange={(value) => {
                if (value === "grant" || value === "revoke") setRoleOperation(value);
              }}
            >
              <SelectTrigger aria-label="Role operation">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="grant">Grant role</SelectItem>
                <SelectItem value="revoke">Revoke role</SelectItem>
              </SelectContent>
            </Select>
            {error ? (
              <p role="alert" className="text-sm text-alert">
                {error}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Only administrators can change global roles. Every saved change is audited; the last
              administrator cannot be removed.
            </p>
            <Button disabled={!data.ready || busy || !user}>Confirm role change</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
function AdminRecord({
  row,
  section,
  busy,
  resolve,
  member,
  manageRole,
}: {
  row: AdminRow;
  section: string;
  busy: boolean;
  resolve: (s: "reviewing" | "resolved" | "dismissed") => void;
  member: () => void;
  manageRole: () => void;
}) {
  return (
    <article className="flex flex-wrap items-start gap-3 py-4">
      <div className="min-w-0 flex-1 basis-48">
        <h2 className="break-words font-semibold">{row.name}</h2>
        <p className="mt-1 text-xs text-primary">{row.status}</p>
        <p className="mt-2 break-words text-sm text-muted-foreground">{row.detail}</p>
        <time className="text-xs text-muted-foreground">
          {new Date(row.createdAt).toLocaleString()}
        </time>
      </div>
      {["reports", "moderation"].includes(section) ? (
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={busy || row.status === "reviewing"}
            onClick={() => resolve("reviewing")}
          >
            Review
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || row.status === "resolved"}
            onClick={() => resolve("resolved")}
          >
            <Check />
            Resolve
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || row.status === "dismissed"}
            onClick={() => resolve("dismissed")}
          >
            Dismiss
          </Button>
        </div>
      ) : null}
      {row.userId ? (
        <Button variant="outline" size="sm" disabled={busy} onClick={manageRole}>
          <Shield />
          Manage role
        </Button>
      ) : null}
      {row.roomId ? (
        <>
          <RoomManager roomId={row.roomId} />
          <Button variant="outline" size="sm" disabled={busy} onClick={member}>
            <UserPlus />
            Add member
          </Button>
        </>
      ) : null}
    </article>
  );
}
