import { Fragment, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronRight } from "lucide-react";
import { BrandLogo } from "@/components/branding/brand-logo";
import {
  SEO_VERIFIED_DESTINATIONS,
  countryLabel,
  languageLabel,
  seoContentPath,
} from "@/lib/seo/seo.constants";
import { hrefPath, isInternalHref, isSafeExternalHref, parseInline } from "@/lib/seo/seo.document";
import type {
  SeoBlock,
  SeoContentType,
  SeoDocument,
  SeoRenderLink,
  SeoRenderMedia,
} from "@/lib/seo/seo.types";

export type SeoArticleData = {
  contentType: SeoContentType;
  languageCode: string;
  countryCode: string | null;
  direction: "ltr" | "rtl";
  document: SeoDocument;
  media: SeoRenderMedia[];
  links: SeoRenderLink[];
  publishedAt: string | null;
  updatedAt: string | null;
  category: { name: string; slug: string } | null;
};

type LinkContext = { links: SeoRenderLink[]; preview: boolean };

/** In-app link to a destination known to exist; anything else is shown as plain text. */
function InternalLink({
  href,
  context,
  className,
  children,
}: {
  href: string;
  context: LinkContext;
  className?: string;
  children: ReactNode;
}) {
  const path = hrefPath(href);
  if (context.preview) return <span className={className}>{children}</span>;
  const target = context.links.find((link) => seoContentPath(link.contentType, link.slug) === path);
  if (target)
    return target.contentType === "blog_post" ? (
      <Link to="/blog/$slug" params={{ slug: target.slug }} className={className}>
        {children}
      </Link>
    ) : (
      <Link to="/$slug" params={{ slug: target.slug }} className={className}>
        {children}
      </Link>
    );
  if (!(SEO_VERIFIED_DESTINATIONS as readonly string[]).includes(path)) return <>{children}</>;
  if (path === "/blog")
    return (
      <Link to="/blog" className={className}>
        {children}
      </Link>
    );
  if (path === "/chatroom")
    return (
      <Link to="/chatroom" search={{}} className={className}>
        {children}
      </Link>
    );
  if (path === "/games")
    return (
      <Link to="/games" search={{}} className={className}>
        {children}
      </Link>
    );
  return (
    <Link to="/" className={className}>
      {children}
    </Link>
  );
}

const inlineLink = "font-medium text-primary underline underline-offset-4 hover:text-highlight";

function Inline({ text, context }: { text: string; context: LinkContext }) {
  return (
    <>
      {parseInline(text).map((part, i) => {
        if (part.kind === "strong") return <strong key={i}>{part.text}</strong>;
        if (part.kind === "em") return <em key={i}>{part.text}</em>;
        if (part.kind === "link") {
          if (isInternalHref(part.href))
            return (
              <InternalLink key={i} href={part.href} context={context} className={inlineLink}>
                {part.text}
              </InternalLink>
            );
          if (isSafeExternalHref(part.href))
            return context.preview ? (
              <span key={i} className={inlineLink}>
                {part.text}
              </span>
            ) : (
              <a
                key={i}
                href={part.href}
                target="_blank"
                rel="noopener noreferrer"
                className={inlineLink}
              >
                {part.text}
              </a>
            );
          return <Fragment key={i}>{part.text}</Fragment>;
        }
        return <Fragment key={i}>{part.text}</Fragment>;
      })}
    </>
  );
}

function Picture({
  media,
  priority,
  className,
  sizes,
}: {
  media: SeoRenderMedia;
  priority: boolean;
  className?: string;
  sizes?: string;
}) {
  return (
    <picture>
      {media.avifSrc ? <source srcSet={media.avifSrc} type="image/avif" /> : null}
      <img
        src={media.src}
        alt={media.decorative ? "" : media.alt}
        width={media.width}
        height={media.height}
        sizes={sizes}
        {...(priority ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
        className={className}
      />
    </picture>
  );
}

function Block({
  block,
  data,
  context,
}: {
  block: SeoBlock;
  data: SeoArticleData;
  context: LinkContext;
}) {
  switch (block.type) {
    case "heading": {
      const Tag = block.level === 2 ? "h2" : block.level === 3 ? "h3" : "h4";
      const size =
        block.level === 2 ? "text-2xl mt-10" : block.level === 3 ? "text-xl mt-8" : "text-lg mt-6";
      return (
        <Tag className={`font-display font-bold text-foreground ${size}`}>
          <Inline text={block.text} context={context} />
        </Tag>
      );
    }
    case "paragraph":
      return (
        <p className="mt-4 text-base leading-7 text-foreground/90">
          <Inline text={block.text} context={context} />
        </p>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag
          className={`mt-4 space-y-2 ps-6 text-base leading-7 text-foreground/90 ${block.ordered ? "list-decimal" : "list-disc"}`}
        >
          {block.items.map((item, i) => (
            <li key={i}>
              <Inline text={item} context={context} />
            </li>
          ))}
        </Tag>
      );
    }
    case "quote":
      return (
        <figure className="mt-6 border-s-2 border-highlight ps-4">
          <blockquote className="text-lg italic leading-8 text-foreground">
            <Inline text={block.text} context={context} />
          </blockquote>
          {block.cite ? (
            <figcaption className="mt-2 text-sm text-muted-foreground">— {block.cite}</figcaption>
          ) : null}
        </figure>
      );
    case "image": {
      const media =
        data.media.find((m) => m.id === block.mediaId && m.role === "body") ??
        data.media.find((m) => m.id === block.mediaId);
      if (!media) return null;
      const caption = block.caption || media.caption;
      return (
        <figure className="mt-6">
          <Picture
            media={media}
            priority={false}
            sizes="(min-width: 768px) 720px, 100vw"
            className="h-auto w-full rounded-lg border"
          />
          {caption || media.attribution ? (
            <figcaption className="mt-2 text-sm text-muted-foreground">
              {caption}
              {caption && media.attribution ? " · " : ""}
              {media.attribution}
            </figcaption>
          ) : null}
        </figure>
      );
    }
    case "faq":
      return (
        <dl className="mt-6 space-y-4">
          {block.items.map((item, i) => (
            <div key={i} className="premium-panel rounded-lg border bg-card p-4">
              <dt className="font-display font-semibold text-foreground">{item.question}</dt>
              <dd className="mt-2 text-base leading-7 text-foreground/90">
                <Inline text={item.answer} context={context} />
              </dd>
            </div>
          ))}
        </dl>
      );
  }
}

function formatDate(value: string | null, language: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return date.toLocaleDateString(language, {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/** The page body. Used for published pages and, with `preview`, inside the admin editor. */
export function SeoArticle({ data, preview = false }: { data: SeoArticleData; preview?: boolean }) {
  const { document } = data;
  const context: LinkContext = { links: data.links, preview };
  const hero = data.media.find((m) => m.role === "hero");
  const isPost = data.contentType === "blog_post";
  const related = data.links.filter((link) => link.relationType === "related");
  const published = formatDate(data.publishedAt, data.languageCode);
  const updated = formatDate(data.updatedAt, data.languageCode);
  return (
    <article lang={data.languageCode} dir={data.direction} className="mx-auto w-full max-w-3xl">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <InternalLink href="/" context={context} className="hover:text-foreground">
              Home
            </InternalLink>
          </li>
          {isPost ? (
            <li className="flex items-center gap-1">
              <ChevronRight className="size-3 rtl:rotate-180" aria-hidden />
              <InternalLink href="/blog" context={context} className="hover:text-foreground">
                Blog
              </InternalLink>
            </li>
          ) : null}
          <li className="flex min-w-0 items-center gap-1" aria-current="page">
            <ChevronRight className="size-3 shrink-0 rtl:rotate-180" aria-hidden />
            <span className="truncate text-foreground">{document.title || "Untitled"}</span>
          </li>
        </ol>
      </nav>
      <header className="mt-6">
        {data.category ? (
          <p className="text-xs font-bold uppercase text-primary">{data.category.name}</p>
        ) : null}
        <h1 className="mt-2 font-display text-3xl font-extrabold text-foreground md:text-4xl">
          {document.h1 || document.title || "Untitled"}
        </h1>
        {document.summary ? (
          <p className="mt-4 text-lg leading-8 text-muted-foreground">{document.summary}</p>
        ) : null}
        {isPost ? (
          <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {document.authorName ? <span>By {document.authorName}</span> : null}
            {published && data.publishedAt ? (
              <span>
                Published <time dateTime={data.publishedAt}>{published}</time>
              </span>
            ) : null}
            {updated && data.updatedAt && updated !== published ? (
              <span>
                Updated <time dateTime={data.updatedAt}>{updated}</time>
              </span>
            ) : null}
          </p>
        ) : null}
      </header>
      {hero ? (
        <div className="mt-8">
          <Picture
            media={hero}
            priority={!preview}
            sizes="(min-width: 768px) 768px, 100vw"
            className="aspect-video w-full rounded-lg border object-cover"
          />
        </div>
      ) : null}
      <div className="mt-6">
        {document.blocks.map((block) => (
          <Block key={block.id} block={block} data={data} context={context} />
        ))}
      </div>
      {related.length > 0 ? (
        <section aria-labelledby="seo-related-heading" className="mt-12">
          <h2 id="seo-related-heading" className="font-display text-xl font-bold text-foreground">
            {isPost ? "Explore more on Yaarzo" : "Related reading"}
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {related.map((link) => (
              <li key={link.id} className="premium-panel rounded-lg border bg-card p-4">
                <InternalLink
                  href={seoContentPath(link.contentType, link.slug)}
                  context={context}
                  className="font-display font-semibold text-foreground hover:text-primary"
                >
                  {link.title}
                </InternalLink>
                {link.summary ? (
                  <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{link.summary}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {document.primaryCta.label && document.primaryCta.href ? (
        <div className="mt-12 flex justify-center">
          <InternalLink
            href={document.primaryCta.href}
            context={context}
            className="accent-button inline-flex items-center gap-2 rounded-md px-6 py-3 font-semibold"
          >
            {document.primaryCta.label}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </InternalLink>
        </div>
      ) : null}
      {preview ? (
        <p className="mt-8 text-xs text-muted-foreground">
          Preview · {languageLabel(data.languageCode)} · {countryLabel(data.countryCode)} · links
          are switched off here.
        </p>
      ) : null}
    </article>
  );
}

/** Header and footer shared by the public blog and landing pages. */
export function SeoPublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-background/90 backdrop-blur-xl">
        <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <Link to="/" aria-label="Yaarzo home" className="min-w-0">
            <BrandLogo compact />
          </Link>
          <nav aria-label="Main" className="flex items-center gap-4 text-sm font-medium">
            <Link to="/blog" className="text-muted-foreground hover:text-foreground">
              Blog
            </Link>
            <Link to="/chatroom" search={{}} className="accent-button rounded-md px-3 py-1.5">
              Open chat
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-10">{children}</main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted-foreground">
          <span>Yaarzo — free online chatrooms and communities.</span>
          <span className="flex gap-4">
            <Link to="/" className="hover:text-foreground">
              Home
            </Link>
            <Link to="/blog" className="hover:text-foreground">
              Blog
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}

export function SeoNotFound({ kind }: { kind: "page" | "post" }) {
  return (
    <SeoPublicShell>
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="font-display text-3xl font-bold">
          {kind === "post" ? "Post not found" : "Page not found"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {kind === "post"
            ? "This post does not exist or is no longer available."
            : "The page you're looking for doesn't exist or has been moved."}
        </p>
        <Link
          to={kind === "post" ? "/blog" : "/"}
          className="accent-button mt-6 inline-flex rounded-md px-4 py-2 font-semibold"
        >
          {kind === "post" ? "Back to the blog" : "Go home"}
        </Link>
      </div>
    </SeoPublicShell>
  );
}
