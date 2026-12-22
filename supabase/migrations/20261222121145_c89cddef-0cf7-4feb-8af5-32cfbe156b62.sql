-- yaarzo-seo-cms: Phase 6.4 media authorization and foreign-key indexes
-- Public media delivery must be backed by a currently published revision, not just a leftover file.

CREATE FUNCTION public.seo_private_public_media_authorized(_media_id uuid, _variant text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.seo_media m
    JOIN public.seo_contents c
      ON c.status = 'published'
    JOIN public.seo_content_revisions r
      ON r.id = c.published_revision_id
     AND r.content_id = c.id
    WHERE m.id = _media_id
      AND m.status = 'published'
      AND ((_variant = 'webp') OR (_variant = 'avif' AND m.avif_path IS NOT NULL))
      AND EXISTS (
        SELECT 1 FROM public.seo_private_media_ids(r.snapshot) mid
        WHERE mid = m.id
      )
  )
$$;

REVOKE ALL ON FUNCTION public.seo_private_public_media_authorized(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.seo_private_public_media_authorized(uuid, text)
  TO service_role;

-- Composite foreign keys need indexes with the same leading columns.
CREATE INDEX seo_contents_published_revision_fk_idx
  ON public.seo_contents (id, published_revision_id);
CREATE INDEX seo_contents_review_revision_fk_idx
  ON public.seo_contents (id, review_revision_id);
CREATE INDEX seo_content_approvals_revision_fk_idx
  ON public.seo_content_approvals (content_id, revision_id);
CREATE INDEX seo_publishing_history_revision_fk_idx
  ON public.seo_publishing_history (content_id, revision_id);
