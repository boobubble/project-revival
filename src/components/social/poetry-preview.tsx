import { overlayOpacity, type PoetryBackground } from "@/lib/social/poetry-backgrounds";

/**
 * Live poetry card preview. Updates immediately as the title, poetry text,
 * category or background changes, and always paints a dark wash over the
 * artwork so the words stay readable whatever the user picks.
 */
export function PoetryPreview({
  background,
  title,
  body,
  authorName,
  category,
  language,
}: {
  background: PoetryBackground | null;
  title: string;
  body: string;
  authorName: string;
  category: string;
  language: string;
}) {
  const showTitle = title.trim() || "Your title appears here";
  const showBody = body.trim() || "Write your poetry and it appears here as you type.";

  return (
    <article
      className="poetry-preview"
      style={
        background
          ? { backgroundImage: background.image, backgroundColor: background.color }
          : undefined
      }
      data-background={background?.id ?? "none"}
    >
      <span
        className="poetry-preview-scrim"
        aria-hidden="true"
        style={{
          opacity: background ? overlayOpacity(background.brightness) : 0.001,
        }}
      />
      <div className="poetry-preview-body">
        <p className="poetry-preview-eyebrow">
          {background ? `${background.category} background` : "Standard poetry card"}
        </p>
        <h5 className="poetry-preview-title">{showTitle}</h5>
        <p className="poetry-preview-text">{showBody}</p>
        <div className="poetry-preview-meta">
          <span className="poetry-preview-author">{authorName || "You"}</span>
          <span className="poetry-preview-tags">
            {category.trim() ? <span>#{category.trim()}</span> : null}
            {language.trim() ? <span>{language.trim()}</span> : null}
          </span>
        </div>
      </div>
    </article>
  );
}
