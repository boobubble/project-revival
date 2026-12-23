import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SeoAdminSection } from "@/lib/seo/seo.constants";
import { useSocialIdentity } from "@/lib/social/identity";
import { cn } from "@/lib/utils";
import type { SeoScope } from "./use-seo-action";
import { SeoApprovalQueue } from "./seo-approval-queue";
import { SeoCategories } from "./seo-categories";
import { SeoContentEditor, type SeoEditTarget } from "./seo-content-editor";
import { SeoContentList } from "./seo-content-list";
import { KEYWORD_SECTIONS } from "@/lib/seo/keywords";
import { KeywordWorkspace, KeywordDashboard } from "./keyword-workspace";
import { SeoDashboard } from "./seo-dashboard";
import { SeoMediaLibrary } from "./seo-media-library";
import { SeoReviewSchedule } from "./seo-review-schedule";
import { SeoSitemap } from "./seo-sitemap";

const tabs: Array<{ section: SeoAdminSection; label: string; title: string; description: string }> =
  [
    {
      section: "seo",
      label: "Dashboard",
      title: "SEO dashboard",
      description: "Counts, pending approvals, upcoming reviews and content problems.",
    },
    ...KEYWORD_SECTIONS.map((tab) => ({
      section: tab.section,
      label: tab.label,
      title: tab.label,
      description: "Saved keyword evidence, exact-version review and shared Yaarzo URL ownership.",
    })),
    {
      section: "landing-pages",
      label: "Landing pages",
      title: "Landing pages",
      description:
        "Create and edit landing pages. Nothing is public until an approved revision is published.",
    },
    {
      section: "blog",
      label: "Blog",
      title: "Blog manager",
      description:
        "Create and edit blog posts. Nothing is public until an approved revision is published.",
    },
    {
      section: "categories",
      label: "Categories",
      title: "Categories",
      description: "Group pages and posts, with optional sub-categories.",
    },
    {
      section: "seo-media",
      label: "Media library",
      title: "Media library",
      description: "Upload images, describe them and see where they are used.",
    },
    {
      section: "seo-approvals",
      label: "Approvals",
      title: "Approval queue",
      description: "Approve, reject and publish exact revisions.",
    },
    {
      section: "seo-reviews",
      label: "Review schedule",
      title: "Review schedule",
      description: "Published pages that are due to be re-read.",
    },
    {
      section: "sitemap",
      label: "Sitemap",
      title: "Sitemap",
      description: "What search engines are told about.",
    },
  ];

/** Dedicated workspace for the Content & SEO admin sections. Other admin sections are untouched. */
export function SeoAdminWorkspace({ section }: { section: SeoAdminSection }) {
  const { id, revision } = useSocialIdentity();
  const [editing, setEditing] = useState<SeoEditTarget | null>(null);
  useEffect(() => setEditing(null), [section]);
  const current = tabs.find((tab) => tab.section === section) ?? tabs[0];
  if (!current) return null;
  const open = (contentId: string) => setEditing({ mode: "edit", id: contentId });
  return (
    <section className="space-y-5" data-testid="seo-admin-workspace">
      <header>
        <p className="mb-1 text-xs font-bold uppercase text-primary">
          Yaarzo control center · Content & SEO
        </p>
        <h1 className="font-display text-2xl font-bold md:text-3xl">
          {editing ? "Content editor" : current.title}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{current.description}</p>
      </header>
      <nav aria-label="SEO sections" className="flex flex-wrap gap-1 border-b pb-2">
        {tabs.map((tab) => (
          <Link
            key={tab.section}
            to="/admin/$section"
            params={{ section: tab.section }}
            onClick={() => setEditing(null)}
            aria-current={tab.section === section ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
              tab.section === section && "bg-accent text-accent-foreground",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {id === undefined ? (
        <p role="status" className="text-sm text-muted-foreground">
          Checking account…
        </p>
      ) : !id ? (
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
        <Workspace
          key={`${id}:${revision}`}
          scope={["seo", id, revision]}
          section={section}
          editing={editing}
          setEditing={setEditing}
          open={open}
        />
      )}
    </section>
  );
}

function Workspace({
  scope,
  section,
  editing,
  setEditing,
  open,
}: {
  scope: SeoScope;
  section: SeoAdminSection;
  editing: SeoEditTarget | null;
  setEditing: (target: SeoEditTarget | null) => void;
  open: (id: string) => void;
}) {
  if (editing)
    return (
      <SeoContentEditor
        key={editing.mode === "edit" ? editing.id : `new-${editing.contentType}`}
        scope={scope}
        target={editing}
        onClose={() => setEditing(null)}
        onCreated={open}
      />
    );
  switch (section) {
    case "seo":
      return (
        <>
          <KeywordDashboard scope={scope} />
          <SeoDashboard scope={scope} onOpen={open} />
        </>
      );
    case "keyword-research":
    case "keyword-bank":
    case "keyword-clusters":
    case "competitor-keywords":
    case "keyword-mapping":
    case "ranking-tracker":
    case "keyword-opportunities":
      return <KeywordWorkspace scope={scope} section={section} />;
    case "landing-pages":
      return (
        <SeoContentList
          scope={scope}
          contentType="landing_page"
          onOpen={open}
          onCreate={() => setEditing({ mode: "new", contentType: "landing_page" })}
        />
      );
    case "blog":
      return (
        <SeoContentList
          scope={scope}
          contentType="blog_post"
          onOpen={open}
          onCreate={() => setEditing({ mode: "new", contentType: "blog_post" })}
        />
      );
    case "categories":
      return <SeoCategories scope={scope} />;
    case "seo-media":
      return <SeoMediaLibrary scope={scope} />;
    case "seo-approvals":
      return <SeoApprovalQueue scope={scope} onOpen={open} />;
    case "seo-reviews":
      return <SeoReviewSchedule scope={scope} onOpen={open} />;
    case "sitemap":
      return <SeoSitemap scope={scope} />;
  }
}
