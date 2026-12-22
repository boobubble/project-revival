-- yaarzo-seo-cms: schema, integrity rules, access rules and functions (v1)
-- Additive only: creates eight seo_* tables and seo_* functions. No existing object is changed.

-- ---------------------------------------------------------------- helpers
CREATE FUNCTION public.seo_private_reserved_slugs() RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT ARRAY['admin','account','chatroom','games','install','reset-password','blog','social','api',
    'dev','sitemap','robots','favicon','downloads','assets','static','public','login','logout','signin',
    'signup','auth','settings','index','null','undefined','serverfn','health','ready','chat','www']::text[]
$$;

CREATE FUNCTION public.seo_private_checksum(_snapshot jsonb) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT encode(sha256(convert_to(_snapshot::text, 'UTF8')), 'hex')
$$;

CREATE FUNCTION public.seo_private_require_admin() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL OR NOT coalesce(public.current_user_has_role('admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'seo_admin_required' USING ERRCODE = '42501';
  END IF;
  RETURN uid;
END $$;

CREATE FUNCTION public.seo_private_block_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  RAISE EXCEPTION 'seo_immutable_record' USING ERRCODE = 'P0001',
    DETAIL = format('%s on %s is not allowed', TG_OP, TG_TABLE_NAME);
END $$;

-- ---------------------------------------------------------------- tables
CREATE TABLE public.seo_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 2 AND 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  parent_id uuid REFERENCES public.seo_categories(id) ON DELETE RESTRICT,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT seo_categories_not_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE UNIQUE INDEX seo_categories_slug_key ON public.seo_categories (lower(slug));
CREATE INDEX seo_categories_parent_idx ON public.seo_categories (parent_id);

CREATE TABLE public.seo_contents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN ('landing_page','blog_post')),
  slug text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','published','archived')),
  category_id uuid REFERENCES public.seo_categories(id) ON DELETE RESTRICT,
  language_code text NOT NULL CHECK (language_code ~ '^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$'),
  country_code text CHECK (country_code ~ '^[A-Z]{2}$'),
  published_revision_id uuid,
  review_revision_id uuid,
  original_published_at timestamptz,
  last_meaningful_update_at timestamptz,
  next_review_at timestamptz,
  last_reviewed_at timestamptz,
  last_reviewed_by uuid,
  created_by uuid NOT NULL,
  updated_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT seo_contents_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 3 AND 80),
  CONSTRAINT seo_contents_slug_not_reserved CHECK (slug <> ALL (public.seo_private_reserved_slugs())),
  CONSTRAINT seo_contents_published_has_revision CHECK ((status = 'published') = (published_revision_id IS NOT NULL)),
  CONSTRAINT seo_contents_published_dates CHECK (status <> 'published' OR (original_published_at IS NOT NULL AND last_meaningful_update_at IS NOT NULL)),
  CONSTRAINT seo_contents_review_has_revision CHECK (status <> 'in_review' OR review_revision_id IS NOT NULL),
  CONSTRAINT seo_contents_archived_not_in_review CHECK (status <> 'archived' OR review_revision_id IS NULL)
);
CREATE UNIQUE INDEX seo_contents_slug_key ON public.seo_contents (lower(slug));
CREATE INDEX seo_contents_status_type_updated_idx ON public.seo_contents (status, content_type, updated_at DESC);
CREATE INDEX seo_contents_review_queue_idx ON public.seo_contents (status, next_review_at);
CREATE INDEX seo_contents_category_idx ON public.seo_contents (category_id);
CREATE INDEX seo_contents_review_revision_idx ON public.seo_contents (review_revision_id) WHERE review_revision_id IS NOT NULL;

CREATE TABLE public.seo_content_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id uuid NOT NULL REFERENCES public.seo_contents(id) ON DELETE RESTRICT,
  revision_number integer NOT NULL CHECK (revision_number > 0),
  snapshot jsonb NOT NULL,
  checksum text NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
  change_summary text NOT NULL DEFAULT '' CHECK (char_length(change_summary) <= 500),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT seo_content_revisions_number_key UNIQUE (content_id, revision_number),
  CONSTRAINT seo_content_revisions_owner_key UNIQUE (content_id, id),
  CONSTRAINT seo_content_revisions_snapshot_shape CHECK (
    jsonb_typeof(snapshot) = 'object'
    AND jsonb_typeof(snapshot -> 'version') = 'number'
    AND jsonb_typeof(snapshot -> 'title') = 'string'
    AND jsonb_typeof(snapshot -> 'blocks') = 'array'
    AND pg_column_size(snapshot) <= 524288),
  CONSTRAINT seo_content_revisions_checksum_matches CHECK (checksum = public.seo_private_checksum(snapshot))
);

ALTER TABLE public.seo_contents
  ADD CONSTRAINT seo_contents_published_revision_fk FOREIGN KEY (id, published_revision_id)
    REFERENCES public.seo_content_revisions (content_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT seo_contents_review_revision_fk FOREIGN KEY (id, review_revision_id)
    REFERENCES public.seo_content_revisions (content_id, id) ON DELETE RESTRICT;

CREATE TABLE public.seo_content_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  content_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved','rejected','revoked')),
  approver_id uuid NOT NULL,
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT seo_content_approvals_revision_fk FOREIGN KEY (content_id, revision_id)
    REFERENCES public.seo_content_revisions (content_id, id) ON DELETE RESTRICT
);
CREATE INDEX seo_content_approvals_revision_idx ON public.seo_content_approvals (revision_id, seq DESC);
CREATE INDEX seo_content_approvals_content_idx ON public.seo_content_approvals (content_id, created_at DESC);

CREATE TABLE public.seo_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  original_path text NOT NULL UNIQUE CHECK (original_path ~ '^media/[0-9a-f-]{36}/original\.(jpg|png|webp|avif)$'),
  webp_path text NOT NULL CHECK (webp_path ~ '^media/[0-9a-f-]{36}/image\.webp$'),
  avif_path text CHECK (avif_path ~ '^media/[0-9a-f-]{36}/image\.avif$'),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp','image/avif')),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 15728640),
  width integer NOT NULL CHECK (width BETWEEN 1 AND 12000),
  height integer NOT NULL CHECK (height BETWEEN 1 AND 12000),
  alt_text text NOT NULL DEFAULT '' CHECK (char_length(alt_text) <= 300),
  caption text NOT NULL DEFAULT '' CHECK (char_length(caption) <= 500),
  attribution text NOT NULL DEFAULT '' CHECK (char_length(attribution) <= 300),
  status text NOT NULL DEFAULT 'staged' CHECK (status IN ('staged','published','archived')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX seo_media_status_created_idx ON public.seo_media (status, created_at DESC);

CREATE TABLE public.seo_content_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id uuid NOT NULL REFERENCES public.seo_contents(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES public.seo_media(id) ON DELETE RESTRICT,
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  role text NOT NULL CHECK (role IN ('hero','body','thumbnail','og')),
  alt_override text NOT NULL DEFAULT '' CHECK (char_length(alt_override) <= 300),
  decorative boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT seo_content_media_unique_role UNIQUE (content_id, media_id, role),
  CONSTRAINT seo_content_media_decorative_alt CHECK (NOT decorative OR alt_override = '')
);
CREATE INDEX seo_content_media_content_idx ON public.seo_content_media (content_id, position);
CREATE INDEX seo_content_media_media_idx ON public.seo_content_media (media_id);

CREATE TABLE public.seo_content_relations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_content_id uuid NOT NULL REFERENCES public.seo_contents(id) ON DELETE CASCADE,
  target_content_id uuid NOT NULL REFERENCES public.seo_contents(id) ON DELETE RESTRICT,
  relation_type text NOT NULL CHECK (relation_type IN ('related','contextual')),
  anchor_text text NOT NULL DEFAULT '' CHECK (char_length(anchor_text) <= 200),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT seo_content_relations_not_self CHECK (source_content_id <> target_content_id),
  CONSTRAINT seo_content_relations_unique UNIQUE (source_content_id, target_content_id, relation_type),
  CONSTRAINT seo_content_relations_anchor CHECK (
    relation_type <> 'contextual'
    OR (char_length(btrim(anchor_text)) >= 3
        AND lower(btrim(anchor_text)) NOT IN ('click here','here','read more','link','this link','more','learn more')))
);
CREATE INDEX seo_content_relations_source_idx ON public.seo_content_relations (source_content_id, position);
CREATE INDEX seo_content_relations_target_idx ON public.seo_content_relations (target_content_id);

CREATE TABLE public.seo_publishing_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  content_id uuid NOT NULL,
  revision_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('publish','unpublish','archive','restore','rollback')),
  actor_id uuid NOT NULL,
  previous_status text NOT NULL CHECK (previous_status IN ('draft','in_review','published','archived')),
  new_status text NOT NULL CHECK (new_status IN ('draft','in_review','published','archived')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT seo_publishing_history_revision_fk FOREIGN KEY (content_id, revision_id)
    REFERENCES public.seo_content_revisions (content_id, id) ON DELETE RESTRICT
);
CREATE INDEX seo_publishing_history_content_idx ON public.seo_publishing_history (content_id, created_at DESC);

-- ---------------------------------------------------------------- integrity triggers
CREATE FUNCTION public.seo_private_contents_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.content_type IS DISTINCT FROM OLD.content_type THEN
    RAISE EXCEPTION 'seo_content_type_immutable' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.original_published_at IS NOT NULL THEN
    IF NEW.slug IS DISTINCT FROM OLD.slug THEN
      RAISE EXCEPTION 'seo_published_slug_immutable' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.original_published_at IS DISTINCT FROM OLD.original_published_at THEN
      RAISE EXCEPTION 'seo_original_publication_immutable' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  IF NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'seo_immutable_record' USING ERRCODE = 'P0001';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER seo_contents_guard BEFORE UPDATE ON public.seo_contents
  FOR EACH ROW EXECUTE FUNCTION public.seo_private_contents_guard();

CREATE FUNCTION public.seo_private_categories_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE cursor_id uuid := NEW.parent_id; depth integer := 0;
BEGIN
  WHILE cursor_id IS NOT NULL LOOP
    IF cursor_id = NEW.id THEN
      RAISE EXCEPTION 'seo_category_cycle' USING ERRCODE = 'P0001';
    END IF;
    depth := depth + 1;
    IF depth > 20 THEN
      RAISE EXCEPTION 'seo_category_too_deep' USING ERRCODE = 'P0001';
    END IF;
    SELECT parent_id INTO cursor_id FROM public.seo_categories WHERE id = cursor_id;
  END LOOP;
  IF TG_OP = 'UPDATE' THEN NEW.updated_at := now(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER seo_categories_guard BEFORE INSERT OR UPDATE ON public.seo_categories
  FOR EACH ROW EXECUTE FUNCTION public.seo_private_categories_guard();

CREATE TRIGGER seo_content_revisions_immutable BEFORE UPDATE OR DELETE ON public.seo_content_revisions
  FOR EACH ROW EXECUTE FUNCTION public.seo_private_block_mutation();
CREATE TRIGGER seo_content_revisions_no_truncate BEFORE TRUNCATE ON public.seo_content_revisions
  FOR EACH STATEMENT EXECUTE FUNCTION public.seo_private_block_mutation();
CREATE TRIGGER seo_content_approvals_immutable BEFORE UPDATE OR DELETE ON public.seo_content_approvals
  FOR EACH ROW EXECUTE FUNCTION public.seo_private_block_mutation();
CREATE TRIGGER seo_content_approvals_no_truncate BEFORE TRUNCATE ON public.seo_content_approvals
  FOR EACH STATEMENT EXECUTE FUNCTION public.seo_private_block_mutation();
CREATE TRIGGER seo_publishing_history_immutable BEFORE UPDATE OR DELETE ON public.seo_publishing_history
  FOR EACH ROW EXECUTE FUNCTION public.seo_private_block_mutation();
CREATE TRIGGER seo_publishing_history_no_truncate BEFORE TRUNCATE ON public.seo_publishing_history
  FOR EACH STATEMENT EXECUTE FUNCTION public.seo_private_block_mutation();

-- ---------------------------------------------------------------- table access
REVOKE ALL ON public.seo_categories, public.seo_contents, public.seo_content_revisions,
  public.seo_content_approvals, public.seo_media, public.seo_content_media,
  public.seo_content_relations, public.seo_publishing_history
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.seo_categories, public.seo_contents, public.seo_content_revisions,
  public.seo_content_approvals, public.seo_media, public.seo_content_media,
  public.seo_content_relations, public.seo_publishing_history
  TO authenticated, service_role;

ALTER TABLE public.seo_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_content_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_content_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_content_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_content_relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_publishing_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "SEO admins can read categories" ON public.seo_categories FOR SELECT TO authenticated
  USING ((SELECT public.current_user_has_role('admin'::public.app_role)));
CREATE POLICY "SEO admins can read contents" ON public.seo_contents FOR SELECT TO authenticated
  USING ((SELECT public.current_user_has_role('admin'::public.app_role)));
CREATE POLICY "SEO admins can read revisions" ON public.seo_content_revisions FOR SELECT TO authenticated
  USING ((SELECT public.current_user_has_role('admin'::public.app_role)));
CREATE POLICY "SEO admins can read approvals" ON public.seo_content_approvals FOR SELECT TO authenticated
  USING ((SELECT public.current_user_has_role('admin'::public.app_role)));
CREATE POLICY "SEO admins can read media" ON public.seo_media FOR SELECT TO authenticated
  USING ((SELECT public.current_user_has_role('admin'::public.app_role)));
CREATE POLICY "SEO admins can read content media" ON public.seo_content_media FOR SELECT TO authenticated
  USING ((SELECT public.current_user_has_role('admin'::public.app_role)));
CREATE POLICY "SEO admins can read relations" ON public.seo_content_relations FOR SELECT TO authenticated
  USING ((SELECT public.current_user_has_role('admin'::public.app_role)));
CREATE POLICY "SEO admins can read publishing history" ON public.seo_publishing_history FOR SELECT TO authenticated
  USING ((SELECT public.current_user_has_role('admin'::public.app_role)));

-- ---------------------------------------------------------------- private workflow helpers
CREATE FUNCTION public.seo_private_media_ids(_snapshot jsonb) RETURNS SETOF uuid
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT DISTINCT (m ->> 'mediaId')::uuid
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_snapshot -> 'media') = 'array' THEN _snapshot -> 'media' ELSE '[]'::jsonb END) m
  WHERE m ->> 'mediaId' IS NOT NULL
$$;

CREATE FUNCTION public.seo_private_sync_associations(_content_id uuid, _snapshot jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE missing integer;
BEGIN
  SELECT count(*) INTO missing FROM public.seo_private_media_ids(_snapshot) mid
    WHERE NOT EXISTS (SELECT 1 FROM public.seo_media m WHERE m.id = mid);
  IF missing > 0 THEN RAISE EXCEPTION 'seo_media_missing' USING ERRCODE = 'P0001'; END IF;

  SELECT count(*) INTO missing
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_snapshot -> 'relations') = 'array' THEN _snapshot -> 'relations' ELSE '[]'::jsonb END) r
  WHERE (r ->> 'targetContentId')::uuid = _content_id
     OR NOT EXISTS (SELECT 1 FROM public.seo_contents c WHERE c.id = (r ->> 'targetContentId')::uuid);
  IF missing > 0 THEN RAISE EXCEPTION 'seo_relation_target_invalid' USING ERRCODE = 'P0001'; END IF;

  DELETE FROM public.seo_content_media WHERE content_id = _content_id;
  INSERT INTO public.seo_content_media (content_id, media_id, position, role, alt_override, decorative)
  SELECT _content_id, (m ->> 'mediaId')::uuid, coalesce((m ->> 'position')::integer, 0), m ->> 'role',
         CASE WHEN coalesce((m ->> 'decorative')::boolean, false) THEN '' ELSE coalesce(m ->> 'altOverride', '') END,
         coalesce((m ->> 'decorative')::boolean, false)
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_snapshot -> 'media') = 'array' THEN _snapshot -> 'media' ELSE '[]'::jsonb END) m;

  DELETE FROM public.seo_content_relations WHERE source_content_id = _content_id;
  INSERT INTO public.seo_content_relations (source_content_id, target_content_id, relation_type, anchor_text, position)
  SELECT _content_id, (r ->> 'targetContentId')::uuid, r ->> 'relationType', coalesce(r ->> 'anchorText', ''),
         coalesce((r ->> 'position')::integer, 0)
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_snapshot -> 'relations') = 'array' THEN _snapshot -> 'relations' ELSE '[]'::jsonb END) r;
END $$;

CREATE FUNCTION public.seo_private_latest_decision(_revision_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT decision FROM public.seo_content_approvals WHERE revision_id = _revision_id ORDER BY seq DESC LIMIT 1
$$;

CREATE FUNCTION public.seo_private_media_alt_gaps(_snapshot jsonb) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT count(*)::integer
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_snapshot -> 'media') = 'array' THEN _snapshot -> 'media' ELSE '[]'::jsonb END) m
  LEFT JOIN public.seo_media sm ON sm.id = (m ->> 'mediaId')::uuid
  WHERE NOT coalesce((m ->> 'decorative')::boolean, false)
    AND char_length(btrim(coalesce(nullif(btrim(coalesce(m ->> 'altOverride', '')), ''), sm.alt_text, ''))) < 3
$$;

-- Verifies everything a publication depends on. Raises on the first failed rule and locks the content row.
CREATE FUNCTION public.seo_private_publish_guard(_content_id uuid, _revision_id uuid, _checksum text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c public.seo_contents; r public.seo_content_revisions; latest integer; bad integer;
BEGIN
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_content_not_found' USING ERRCODE = 'P0001'; END IF;
  IF c.status NOT IN ('in_review','published') OR c.review_revision_id IS NULL THEN
    RAISE EXCEPTION 'seo_not_in_review' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO r FROM public.seo_content_revisions WHERE id = _revision_id AND content_id = _content_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_revision_mismatch' USING ERRCODE = 'P0001'; END IF;
  IF c.review_revision_id <> _revision_id THEN
    RAISE EXCEPTION 'seo_revision_not_in_review' USING ERRCODE = 'P0001';
  END IF;
  SELECT max(revision_number) INTO latest FROM public.seo_content_revisions WHERE content_id = _content_id;
  IF r.revision_number <> latest THEN RAISE EXCEPTION 'seo_revision_not_latest' USING ERRCODE = 'P0001'; END IF;
  IF coalesce(public.seo_private_latest_decision(_revision_id), '') <> 'approved' THEN
    RAISE EXCEPTION 'seo_not_approved' USING ERRCODE = 'P0001';
  END IF;
  IF _checksum IS NULL OR r.checksum <> _checksum OR r.checksum <> public.seo_private_checksum(r.snapshot) THEN
    RAISE EXCEPTION 'seo_checksum_mismatch' USING ERRCODE = 'P0001';
  END IF;
  IF c.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR c.slug = ANY (public.seo_private_reserved_slugs()) THEN
    RAISE EXCEPTION 'seo_slug_invalid' USING ERRCODE = 'P0001';
  END IF;
  IF c.category_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.seo_categories k WHERE k.id = c.category_id AND k.enabled) THEN
    RAISE EXCEPTION 'seo_category_disabled' USING ERRCODE = 'P0001';
  END IF;
  SELECT count(*) INTO bad FROM public.seo_private_media_ids(r.snapshot) mid
    WHERE NOT EXISTS (SELECT 1 FROM public.seo_media m WHERE m.id = mid AND m.status <> 'archived');
  IF bad > 0 THEN RAISE EXCEPTION 'seo_media_not_ready' USING ERRCODE = 'P0001'; END IF;
  IF public.seo_private_media_alt_gaps(r.snapshot) > 0 THEN
    RAISE EXCEPTION 'seo_media_alt_missing' USING ERRCODE = 'P0001';
  END IF;
END $$;

CREATE FUNCTION public.seo_private_content_json(c public.seo_contents) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'id', c.id, 'contentType', c.content_type, 'slug', c.slug, 'status', c.status,
    'categoryId', c.category_id, 'languageCode', c.language_code, 'countryCode', c.country_code,
    'publishedRevisionId', c.published_revision_id, 'reviewRevisionId', c.review_revision_id,
    'originalPublishedAt', c.original_published_at, 'lastMeaningfulUpdateAt', c.last_meaningful_update_at,
    'nextReviewAt', c.next_review_at, 'lastReviewedAt', c.last_reviewed_at,
    'createdAt', c.created_at, 'updatedAt', c.updated_at)
$$;

CREATE FUNCTION public.seo_private_revision_json(r public.seo_content_revisions, _with_snapshot boolean) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'id', r.id, 'contentId', r.content_id, 'revisionNumber', r.revision_number, 'checksum', r.checksum,
    'changeSummary', r.change_summary, 'createdBy', r.created_by,
    'createdByName', (SELECT coalesce(nullif(p.display_name, ''), p.username) FROM public.profiles p WHERE p.id = r.created_by),
    'createdAt', r.created_at)
    || CASE WHEN _with_snapshot THEN jsonb_build_object('snapshot', r.snapshot) ELSE '{}'::jsonb END
$$;

-- ---------------------------------------------------------------- admin write functions
CREATE FUNCTION public.seo_create_content(
  _content_type text, _slug text, _language_code text, _country_code text, _category_id uuid,
  _snapshot jsonb, _change_summary text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); normalized text := lower(btrim(coalesce(_slug, '')));
  cid uuid; rid uuid; sum text;
BEGIN
  IF _content_type IS NULL OR _content_type NOT IN ('landing_page','blog_post') THEN
    RAISE EXCEPTION 'seo_content_type_invalid' USING ERRCODE = 'P0001';
  END IF;
  IF normalized !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(normalized) NOT BETWEEN 3 AND 80 THEN
    RAISE EXCEPTION 'seo_slug_invalid' USING ERRCODE = 'P0001';
  END IF;
  IF normalized = ANY (public.seo_private_reserved_slugs()) THEN
    RAISE EXCEPTION 'seo_slug_reserved' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.seo_contents WHERE lower(slug) = normalized) THEN
    RAISE EXCEPTION 'seo_slug_taken' USING ERRCODE = 'P0001';
  END IF;
  IF _category_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.seo_categories WHERE id = _category_id) THEN
    RAISE EXCEPTION 'seo_category_not_found' USING ERRCODE = 'P0001';
  END IF;
  sum := public.seo_private_checksum(_snapshot);
  INSERT INTO public.seo_contents (content_type, slug, language_code, country_code, category_id, created_by, updated_by)
  VALUES (_content_type, normalized, _language_code, nullif(btrim(coalesce(_country_code, '')), ''), _category_id, uid, uid)
  RETURNING id INTO cid;
  INSERT INTO public.seo_content_revisions (content_id, revision_number, snapshot, checksum, change_summary, created_by)
  VALUES (cid, 1, _snapshot, sum, left(coalesce(_change_summary, ''), 500), uid) RETURNING id INTO rid;
  PERFORM public.seo_private_sync_associations(cid, _snapshot);
  RETURN jsonb_build_object('contentId', cid, 'revisionId', rid, 'revisionNumber', 1, 'checksum', sum);
END $$;

CREATE FUNCTION public.seo_save_revision(
  _content_id uuid, _expected_revision_number integer, _snapshot jsonb, _change_summary text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); c public.seo_contents; latest public.seo_content_revisions;
  rid uuid; sum text;
BEGIN
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_content_not_found' USING ERRCODE = 'P0001'; END IF;
  IF c.status = 'archived' THEN RAISE EXCEPTION 'seo_content_archived' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO latest FROM public.seo_content_revisions WHERE content_id = _content_id ORDER BY revision_number DESC LIMIT 1;
  IF latest.revision_number IS DISTINCT FROM _expected_revision_number THEN
    RAISE EXCEPTION 'seo_stale_revision' USING ERRCODE = 'P0001';
  END IF;
  sum := public.seo_private_checksum(_snapshot);
  IF sum = latest.checksum THEN RAISE EXCEPTION 'seo_no_changes' USING ERRCODE = 'P0001'; END IF;
  INSERT INTO public.seo_content_revisions (content_id, revision_number, snapshot, checksum, change_summary, created_by)
  VALUES (_content_id, latest.revision_number + 1, _snapshot, sum, left(coalesce(_change_summary, ''), 500), uid)
  RETURNING id INTO rid;
  -- A new revision always leaves review: an earlier approval can never cover it.
  UPDATE public.seo_contents SET review_revision_id = NULL,
    status = CASE WHEN status = 'in_review' THEN 'draft' ELSE status END, updated_by = uid
  WHERE id = _content_id;
  PERFORM public.seo_private_sync_associations(_content_id, _snapshot);
  RETURN jsonb_build_object('contentId', _content_id, 'revisionId', rid,
    'revisionNumber', latest.revision_number + 1, 'checksum', sum);
END $$;

CREATE FUNCTION public.seo_update_content_settings(
  _content_id uuid, _slug text, _language_code text, _country_code text, _category_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); c public.seo_contents;
  normalized text := lower(btrim(coalesce(_slug, ''))); country text := nullif(btrim(coalesce(_country_code, '')), '');
BEGIN
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_content_not_found' USING ERRCODE = 'P0001'; END IF;
  IF c.status = 'archived' THEN RAISE EXCEPTION 'seo_content_archived' USING ERRCODE = 'P0001'; END IF;
  IF normalized <> c.slug THEN
    IF c.original_published_at IS NOT NULL THEN
      RAISE EXCEPTION 'seo_published_slug_immutable' USING ERRCODE = 'P0001';
    END IF;
    IF normalized !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(normalized) NOT BETWEEN 3 AND 80 THEN
      RAISE EXCEPTION 'seo_slug_invalid' USING ERRCODE = 'P0001';
    END IF;
    IF normalized = ANY (public.seo_private_reserved_slugs()) THEN
      RAISE EXCEPTION 'seo_slug_reserved' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.seo_contents WHERE lower(slug) = normalized AND id <> _content_id) THEN
      RAISE EXCEPTION 'seo_slug_taken' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  IF c.status = 'published' AND (_language_code IS DISTINCT FROM c.language_code OR country IS DISTINCT FROM c.country_code) THEN
    RAISE EXCEPTION 'seo_published_locale_locked' USING ERRCODE = 'P0001';
  END IF;
  IF _category_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.seo_categories WHERE id = _category_id) THEN
    RAISE EXCEPTION 'seo_category_not_found' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.seo_contents SET slug = normalized, language_code = _language_code, country_code = country,
    category_id = _category_id, updated_by = uid WHERE id = _content_id RETURNING * INTO c;
  RETURN public.seo_private_content_json(c);
END $$;

CREATE FUNCTION public.seo_submit_revision(_content_id uuid, _revision_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); c public.seo_contents; r public.seo_content_revisions; latest integer;
BEGIN
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_content_not_found' USING ERRCODE = 'P0001'; END IF;
  IF c.status = 'archived' THEN RAISE EXCEPTION 'seo_content_archived' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO r FROM public.seo_content_revisions WHERE id = _revision_id AND content_id = _content_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_revision_mismatch' USING ERRCODE = 'P0001'; END IF;
  SELECT max(revision_number) INTO latest FROM public.seo_content_revisions WHERE content_id = _content_id;
  IF r.revision_number <> latest THEN RAISE EXCEPTION 'seo_revision_not_latest' USING ERRCODE = 'P0001'; END IF;
  IF c.published_revision_id = _revision_id THEN RAISE EXCEPTION 'seo_no_changes' USING ERRCODE = 'P0001'; END IF;
  IF char_length(btrim(coalesce(r.snapshot ->> 'title', ''))) = 0 THEN
    RAISE EXCEPTION 'seo_title_missing' USING ERRCODE = 'P0001';
  END IF;
  IF public.seo_private_media_alt_gaps(r.snapshot) > 0 THEN
    RAISE EXCEPTION 'seo_media_alt_missing' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.seo_contents SET review_revision_id = _revision_id,
    status = CASE WHEN status = 'draft' THEN 'in_review' ELSE status END, updated_by = uid
  WHERE id = _content_id RETURNING * INTO c;
  RETURN public.seo_private_content_json(c);
END $$;

CREATE FUNCTION public.seo_record_approval(_content_id uuid, _revision_id uuid, _decision text, _notes text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); c public.seo_contents; prior text; aid uuid;
BEGIN
  IF _decision IS NULL OR _decision NOT IN ('approved','rejected','revoked') THEN
    RAISE EXCEPTION 'seo_decision_invalid' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_content_not_found' USING ERRCODE = 'P0001'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.seo_content_revisions WHERE id = _revision_id AND content_id = _content_id) THEN
    RAISE EXCEPTION 'seo_revision_mismatch' USING ERRCODE = 'P0001';
  END IF;
  IF c.review_revision_id IS DISTINCT FROM _revision_id THEN
    RAISE EXCEPTION 'seo_revision_not_in_review' USING ERRCODE = 'P0001';
  END IF;
  prior := public.seo_private_latest_decision(_revision_id);
  IF _decision = 'approved' AND prior = 'approved' THEN
    RAISE EXCEPTION 'seo_already_approved' USING ERRCODE = 'P0001';
  END IF;
  IF _decision = 'revoked' AND coalesce(prior, '') <> 'approved' THEN
    RAISE EXCEPTION 'seo_nothing_to_revoke' USING ERRCODE = 'P0001';
  END IF;
  IF _decision IN ('rejected','revoked') AND char_length(btrim(coalesce(_notes, ''))) < 3 THEN
    RAISE EXCEPTION 'seo_notes_required' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.seo_content_approvals (content_id, revision_id, decision, approver_id, notes)
  VALUES (_content_id, _revision_id, _decision, uid, left(coalesce(_notes, ''), 2000)) RETURNING id INTO aid;
  IF _decision = 'rejected' THEN
    UPDATE public.seo_contents SET review_revision_id = NULL,
      status = CASE WHEN status = 'in_review' THEN 'draft' ELSE status END, updated_by = uid
    WHERE id = _content_id;
  END IF;
  RETURN jsonb_build_object('approvalId', aid, 'decision', _decision, 'revisionId', _revision_id);
END $$;

CREATE FUNCTION public.seo_publish_check(_content_id uuid, _revision_id uuid, _checksum text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); snap jsonb;
BEGIN
  PERFORM public.seo_private_publish_guard(_content_id, _revision_id, _checksum);
  SELECT snapshot INTO snap FROM public.seo_content_revisions WHERE id = _revision_id;
  RETURN jsonb_build_object('media', coalesce((
    SELECT jsonb_agg(jsonb_build_object('id', m.id, 'status', m.status, 'originalPath', m.original_path,
      'webpPath', m.webp_path, 'avifPath', m.avif_path))
    FROM public.seo_media m WHERE m.id IN (SELECT public.seo_private_media_ids(snap))), '[]'::jsonb));
END $$;

CREATE FUNCTION public.seo_publish_revision(_content_id uuid, _revision_id uuid, _checksum text, _meaningful boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); c public.seo_contents; r public.seo_content_revisions;
  first_publication boolean;
BEGIN
  PERFORM public.seo_private_publish_guard(_content_id, _revision_id, _checksum);
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id;
  SELECT * INTO r FROM public.seo_content_revisions WHERE id = _revision_id;
  first_publication := c.original_published_at IS NULL;
  UPDATE public.seo_media SET status = 'published'
    WHERE status = 'staged' AND id IN (SELECT public.seo_private_media_ids(r.snapshot));
  UPDATE public.seo_contents SET status = 'published', published_revision_id = _revision_id, review_revision_id = NULL,
    original_published_at = coalesce(original_published_at, now()),
    last_meaningful_update_at = CASE WHEN first_publication OR last_meaningful_update_at IS NULL OR coalesce(_meaningful, false)
      THEN now() ELSE last_meaningful_update_at END,
    next_review_at = coalesce(next_review_at, now() + interval '180 days'), updated_by = uid
  WHERE id = _content_id;
  INSERT INTO public.seo_publishing_history (content_id, revision_id, action, actor_id, previous_status, new_status, details)
  VALUES (_content_id, _revision_id, 'publish', uid, c.status, 'published',
    jsonb_build_object('revisionNumber', r.revision_number, 'checksum', r.checksum,
      'meaningful', first_publication OR coalesce(_meaningful, false), 'firstPublication', first_publication));
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id;
  RETURN public.seo_private_content_json(c);
END $$;

CREATE FUNCTION public.seo_unpublish_content(_content_id uuid, _action text, _reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); c public.seo_contents; rev uuid; next_status text; demoted jsonb;
BEGIN
  IF _action IS NULL OR _action NOT IN ('unpublish','archive') THEN
    RAISE EXCEPTION 'seo_action_invalid' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_content_not_found' USING ERRCODE = 'P0001'; END IF;
  IF _action = 'unpublish' AND c.status <> 'published' THEN
    RAISE EXCEPTION 'seo_not_published' USING ERRCODE = 'P0001';
  END IF;
  IF _action = 'archive' AND c.status = 'archived' THEN
    RAISE EXCEPTION 'seo_content_archived' USING ERRCODE = 'P0001';
  END IF;
  rev := coalesce(c.published_revision_id,
    (SELECT id FROM public.seo_content_revisions WHERE content_id = _content_id ORDER BY revision_number DESC LIMIT 1));
  next_status := CASE WHEN _action = 'archive' THEN 'archived'
                      WHEN c.review_revision_id IS NOT NULL THEN 'in_review' ELSE 'draft' END;
  UPDATE public.seo_contents SET status = next_status, published_revision_id = NULL,
    review_revision_id = CASE WHEN _action = 'archive' THEN NULL ELSE review_revision_id END, updated_by = uid
  WHERE id = _content_id;
  INSERT INTO public.seo_publishing_history (content_id, revision_id, action, actor_id, previous_status, new_status, details)
  VALUES (_content_id, rev, _action, uid, c.status, next_status, jsonb_build_object('reason', left(coalesce(_reason, ''), 500)));
  -- Published images no longer used by any published page go back to staged; the server removes their public copies.
  WITH still_used AS (
    SELECT DISTINCT mid FROM public.seo_contents pc
    JOIN public.seo_content_revisions pr ON pr.id = pc.published_revision_id
    CROSS JOIN LATERAL public.seo_private_media_ids(pr.snapshot) mid
    WHERE pc.status = 'published'
  ), changed AS (
    UPDATE public.seo_media m SET status = 'staged'
    WHERE m.status = 'published' AND NOT EXISTS (SELECT 1 FROM still_used s WHERE s.mid = m.id)
    RETURNING m.id, m.webp_path, m.avif_path
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'webpPath', webp_path, 'avifPath', avif_path)), '[]'::jsonb)
    INTO demoted FROM changed;
  RETURN jsonb_build_object('status', next_status, 'demotedMedia', demoted);
END $$;

CREATE FUNCTION public.seo_restore_content(_content_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); c public.seo_contents; rev uuid;
BEGIN
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_content_not_found' USING ERRCODE = 'P0001'; END IF;
  IF c.status <> 'archived' THEN RAISE EXCEPTION 'seo_not_archived' USING ERRCODE = 'P0001'; END IF;
  SELECT id INTO rev FROM public.seo_content_revisions WHERE content_id = _content_id ORDER BY revision_number DESC LIMIT 1;
  UPDATE public.seo_contents SET status = 'draft', updated_by = uid WHERE id = _content_id RETURNING * INTO c;
  INSERT INTO public.seo_publishing_history (content_id, revision_id, action, actor_id, previous_status, new_status)
  VALUES (_content_id, rev, 'restore', uid, 'archived', 'draft');
  RETURN public.seo_private_content_json(c);
END $$;

CREATE FUNCTION public.seo_rollback_content(_content_id uuid, _revision_id uuid, _expected_revision_number integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); c public.seo_contents; source public.seo_content_revisions;
  latest public.seo_content_revisions; rid uuid; next_status text;
BEGIN
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_content_not_found' USING ERRCODE = 'P0001'; END IF;
  IF c.status = 'archived' THEN RAISE EXCEPTION 'seo_content_archived' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO source FROM public.seo_content_revisions WHERE id = _revision_id AND content_id = _content_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_revision_mismatch' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO latest FROM public.seo_content_revisions WHERE content_id = _content_id ORDER BY revision_number DESC LIMIT 1;
  IF latest.revision_number IS DISTINCT FROM _expected_revision_number THEN
    RAISE EXCEPTION 'seo_stale_revision' USING ERRCODE = 'P0001';
  END IF;
  IF source.checksum = latest.checksum THEN RAISE EXCEPTION 'seo_no_changes' USING ERRCODE = 'P0001'; END IF;
  INSERT INTO public.seo_content_revisions (content_id, revision_number, snapshot, checksum, change_summary, created_by)
  VALUES (_content_id, latest.revision_number + 1, source.snapshot, source.checksum,
    format('Rollback to revision %s', source.revision_number), uid) RETURNING id INTO rid;
  next_status := CASE WHEN c.status = 'in_review' THEN 'draft' ELSE c.status END;
  UPDATE public.seo_contents SET review_revision_id = NULL, status = next_status, updated_by = uid WHERE id = _content_id;
  PERFORM public.seo_private_sync_associations(_content_id, source.snapshot);
  INSERT INTO public.seo_publishing_history (content_id, revision_id, action, actor_id, previous_status, new_status, details)
  VALUES (_content_id, rid, 'rollback', uid, c.status, next_status,
    jsonb_build_object('fromRevisionId', source.id, 'fromRevisionNumber', source.revision_number,
      'newRevisionNumber', latest.revision_number + 1));
  RETURN jsonb_build_object('contentId', _content_id, 'revisionId', rid,
    'revisionNumber', latest.revision_number + 1, 'checksum', source.checksum);
END $$;

CREATE FUNCTION public.seo_complete_review(_content_id uuid, _next_review_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); c public.seo_contents;
BEGIN
  IF _next_review_at IS NOT NULL AND _next_review_at <= now() THEN
    RAISE EXCEPTION 'seo_review_date_past' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.seo_contents SET last_reviewed_at = now(), last_reviewed_by = uid, next_review_at = _next_review_at,
    updated_by = uid WHERE id = _content_id AND status <> 'archived' RETURNING * INTO c;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_content_not_found' USING ERRCODE = 'P0001'; END IF;
  RETURN public.seo_private_content_json(c);
END $$;

-- ---------------------------------------------------------------- media and categories
CREATE FUNCTION public.seo_private_media_json(m public.seo_media) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object('id', m.id, 'originalPath', m.original_path, 'webpPath', m.webp_path, 'avifPath', m.avif_path,
    'mimeType', m.mime_type, 'fileSizeBytes', m.file_size_bytes, 'width', m.width, 'height', m.height,
    'altText', m.alt_text, 'caption', m.caption, 'attribution', m.attribution, 'status', m.status,
    'createdAt', m.created_at,
    'usageCount', (SELECT count(DISTINCT content_id) FROM public.seo_content_media cm WHERE cm.media_id = m.id))
$$;

CREATE FUNCTION public.seo_record_media(
  _id uuid, _original_path text, _webp_path text, _avif_path text, _mime_type text, _file_size_bytes bigint,
  _width integer, _height integer, _alt_text text, _caption text, _attribution text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); m public.seo_media;
BEGIN
  IF _id IS NULL OR _original_path NOT LIKE 'media/' || _id::text || '/%' OR _webp_path NOT LIKE 'media/' || _id::text || '/%'
     OR (_avif_path IS NOT NULL AND _avif_path NOT LIKE 'media/' || _id::text || '/%') THEN
    RAISE EXCEPTION 'seo_media_path_invalid' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.seo_media (id, original_path, webp_path, avif_path, mime_type, file_size_bytes, width, height,
    alt_text, caption, attribution, created_by)
  VALUES (_id, _original_path, _webp_path, _avif_path, _mime_type, _file_size_bytes, _width, _height,
    btrim(coalesce(_alt_text, '')), btrim(coalesce(_caption, '')), btrim(coalesce(_attribution, '')), uid)
  RETURNING * INTO m;
  RETURN public.seo_private_media_json(m);
END $$;

CREATE FUNCTION public.seo_update_media(_id uuid, _alt_text text, _caption text, _attribution text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); m public.seo_media;
BEGIN
  UPDATE public.seo_media SET alt_text = btrim(coalesce(_alt_text, '')), caption = btrim(coalesce(_caption, '')),
    attribution = btrim(coalesce(_attribution, '')) WHERE id = _id RETURNING * INTO m;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_media_missing' USING ERRCODE = 'P0001'; END IF;
  RETURN public.seo_private_media_json(m);
END $$;

CREATE FUNCTION public.seo_set_media_archived(_id uuid, _archived boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); m public.seo_media;
BEGIN
  SELECT * INTO m FROM public.seo_media WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_media_missing' USING ERRCODE = 'P0001'; END IF;
  IF coalesce(_archived, false) THEN
    IF m.status = 'published' OR EXISTS (SELECT 1 FROM public.seo_content_media WHERE media_id = _id) THEN
      RAISE EXCEPTION 'seo_media_in_use' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.seo_media SET status = 'archived' WHERE id = _id RETURNING * INTO m;
  ELSE
    IF m.status <> 'archived' THEN RAISE EXCEPTION 'seo_not_archived' USING ERRCODE = 'P0001'; END IF;
    UPDATE public.seo_media SET status = 'staged' WHERE id = _id RETURNING * INTO m;
  END IF;
  RETURN public.seo_private_media_json(m);
END $$;

CREATE FUNCTION public.seo_admin_list_media(_search text, _status text, _page integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); size integer := 24; result jsonb; total integer;
  term text := '%' || replace(replace(replace(btrim(coalesce(_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
BEGIN
  SELECT count(*) INTO total FROM public.seo_media m
    WHERE (_status IS NULL OR m.status = _status)
      AND (m.alt_text ILIKE term OR m.caption ILIKE term OR m.attribution ILIKE term);
  SELECT coalesce(jsonb_agg(public.seo_private_media_json(x) ORDER BY x.created_at DESC), '[]'::jsonb) INTO result
  FROM (SELECT m.* FROM public.seo_media m
        WHERE (_status IS NULL OR m.status = _status)
          AND (m.alt_text ILIKE term OR m.caption ILIKE term OR m.attribution ILIKE term)
        ORDER BY m.created_at DESC LIMIT size OFFSET greatest(coalesce(_page, 0), 0) * size) x;
  RETURN jsonb_build_object('rows', result, 'hasMore', total > (greatest(coalesce(_page, 0), 0) + 1) * size);
END $$;

CREATE FUNCTION public.seo_save_category(
  _id uuid, _name text, _slug text, _description text, _parent_id uuid, _enabled boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); normalized text := lower(btrim(coalesce(_slug, ''))); k public.seo_categories;
BEGIN
  IF normalized !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(normalized) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'seo_slug_invalid' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.seo_categories WHERE lower(slug) = normalized AND (_id IS NULL OR id <> _id)) THEN
    RAISE EXCEPTION 'seo_slug_taken' USING ERRCODE = 'P0001';
  END IF;
  IF _parent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.seo_categories WHERE id = _parent_id) THEN
    RAISE EXCEPTION 'seo_category_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF _id IS NULL THEN
    INSERT INTO public.seo_categories (name, slug, description, parent_id, enabled)
    VALUES (btrim(_name), normalized, btrim(coalesce(_description, '')), _parent_id, coalesce(_enabled, true)) RETURNING * INTO k;
  ELSE
    IF _parent_id = _id THEN RAISE EXCEPTION 'seo_category_cycle' USING ERRCODE = 'P0001'; END IF;
    UPDATE public.seo_categories SET name = btrim(_name), slug = normalized, description = btrim(coalesce(_description, '')),
      parent_id = _parent_id, enabled = coalesce(_enabled, true) WHERE id = _id RETURNING * INTO k;
    IF NOT FOUND THEN RAISE EXCEPTION 'seo_category_not_found' USING ERRCODE = 'P0001'; END IF;
  END IF;
  RETURN jsonb_build_object('id', k.id, 'name', k.name, 'slug', k.slug, 'description', k.description,
    'parentId', k.parent_id, 'enabled', k.enabled, 'updatedAt', k.updated_at, 'contentCount', 0);
END $$;

CREATE FUNCTION public.seo_delete_category(_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin();
BEGIN
  IF EXISTS (SELECT 1 FROM public.seo_contents WHERE category_id = _id)
     OR EXISTS (SELECT 1 FROM public.seo_categories WHERE parent_id = _id) THEN
    RAISE EXCEPTION 'seo_category_in_use' USING ERRCODE = 'P0001';
  END IF;
  DELETE FROM public.seo_categories WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_category_not_found' USING ERRCODE = 'P0001'; END IF;
  RETURN jsonb_build_object('deleted', true);
END $$;

CREATE FUNCTION public.seo_admin_list_categories() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin();
BEGIN
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'slug', k.slug,
      'description', k.description, 'parentId', k.parent_id, 'enabled', k.enabled, 'updatedAt', k.updated_at,
      'contentCount', (SELECT count(*) FROM public.seo_contents c WHERE c.category_id = k.id)) ORDER BY k.name)
    FROM public.seo_categories k), '[]'::jsonb);
END $$;

-- ---------------------------------------------------------------- admin read functions
CREATE FUNCTION public.seo_private_list_row(c public.seo_contents) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT public.seo_private_content_json(c) || jsonb_build_object(
    'title', l.snapshot ->> 'title',
    'noindex', coalesce((l.snapshot -> 'seo' ->> 'noindex')::boolean, false),
    'latestRevisionId', l.id, 'latestRevisionNumber', l.revision_number,
    'reviewDecision', CASE WHEN c.review_revision_id IS NULL THEN NULL ELSE public.seo_private_latest_decision(c.review_revision_id) END,
    'categoryName', (SELECT k.name FROM public.seo_categories k WHERE k.id = c.category_id))
  FROM (SELECT * FROM public.seo_content_revisions r WHERE r.content_id = c.id ORDER BY r.revision_number DESC LIMIT 1) l
$$;

CREATE FUNCTION public.seo_admin_list_contents(
  _content_type text, _status text, _search text, _language_code text, _country_code text, _page integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); size integer := 25; result jsonb;
  skip integer := greatest(coalesce(_page, 0), 0) * 25;
  term text := '%' || replace(replace(replace(btrim(coalesce(_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
BEGIN
  WITH paged AS (
    SELECT c.id, c.updated_at FROM public.seo_contents c
    WHERE (_content_type IS NULL OR c.content_type = _content_type)
      AND (_status IS NULL OR c.status = _status)
      AND (_language_code IS NULL OR c.language_code = _language_code)
      AND (_country_code IS NULL OR c.country_code = _country_code)
      AND (c.slug ILIKE term OR EXISTS (
        SELECT 1 FROM public.seo_content_revisions r
        WHERE r.content_id = c.id AND r.snapshot ->> 'title' ILIKE term
          AND r.revision_number = (SELECT max(x.revision_number) FROM public.seo_content_revisions x WHERE x.content_id = c.id)))
    ORDER BY c.updated_at DESC, c.id LIMIT size + 1 OFFSET skip
  ), numbered AS (
    SELECT p.id, row_number() OVER (ORDER BY p.updated_at DESC, p.id) AS ord FROM paged p
  )
  SELECT jsonb_build_object(
    'rows', coalesce(jsonb_agg(public.seo_private_list_row(c) ORDER BY n.ord) FILTER (WHERE n.ord <= size), '[]'::jsonb),
    'hasMore', count(*) > size) INTO result
  FROM numbered n JOIN public.seo_contents c ON c.id = n.id;
  RETURN result;
END $$;

CREATE FUNCTION public.seo_admin_get_content(_content_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); c public.seo_contents; latest public.seo_content_revisions;
BEGIN
  SELECT * INTO c FROM public.seo_contents WHERE id = _content_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_content_not_found' USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO latest FROM public.seo_content_revisions WHERE content_id = _content_id ORDER BY revision_number DESC LIMIT 1;
  RETURN jsonb_build_object(
    'content', public.seo_private_list_row(c),
    'latest', public.seo_private_revision_json(latest, true),
    'revisions', coalesce((SELECT jsonb_agg(public.seo_private_revision_json(r, false)
        || jsonb_build_object('decision', public.seo_private_latest_decision(r.id),
             'isPublished', r.id = c.published_revision_id, 'inReview', r.id = c.review_revision_id)
        ORDER BY r.revision_number DESC)
      FROM public.seo_content_revisions r WHERE r.content_id = _content_id), '[]'::jsonb),
    'approvals', coalesce((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'revisionId', a.revision_id,
        'revisionNumber', r.revision_number, 'decision', a.decision, 'approverId', a.approver_id,
        'approverName', (SELECT coalesce(nullif(p.display_name, ''), p.username) FROM public.profiles p WHERE p.id = a.approver_id),
        'notes', a.notes, 'createdAt', a.created_at) ORDER BY a.seq DESC)
      FROM public.seo_content_approvals a JOIN public.seo_content_revisions r ON r.id = a.revision_id
      WHERE a.content_id = _content_id), '[]'::jsonb),
    'history', coalesce((SELECT jsonb_agg(jsonb_build_object('id', h.id, 'revisionId', h.revision_id,
        'revisionNumber', r.revision_number, 'action', h.action, 'actorId', h.actor_id,
        'actorName', (SELECT coalesce(nullif(p.display_name, ''), p.username) FROM public.profiles p WHERE p.id = h.actor_id),
        'previousStatus', h.previous_status, 'newStatus', h.new_status, 'details', h.details, 'createdAt', h.created_at)
        ORDER BY h.seq DESC)
      FROM public.seo_publishing_history h JOIN public.seo_content_revisions r ON r.id = h.revision_id
      WHERE h.content_id = _content_id), '[]'::jsonb));
END $$;

CREATE FUNCTION public.seo_admin_get_revision(_revision_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); r public.seo_content_revisions;
BEGIN
  SELECT * INTO r FROM public.seo_content_revisions WHERE id = _revision_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'seo_revision_mismatch' USING ERRCODE = 'P0001'; END IF;
  RETURN public.seo_private_revision_json(r, true);
END $$;

CREATE FUNCTION public.seo_admin_approval_queue() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin();
BEGIN
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'content', public.seo_private_list_row(c),
      'revision', public.seo_private_revision_json(r, true),
      'baseline', (SELECT public.seo_private_revision_json(b, true) FROM public.seo_content_revisions b WHERE b.id = c.published_revision_id),
      'decision', public.seo_private_latest_decision(r.id)) ORDER BY r.created_at)
    FROM public.seo_contents c JOIN public.seo_content_revisions r ON r.id = c.review_revision_id
    WHERE c.review_revision_id IS NOT NULL AND c.status <> 'archived'), '[]'::jsonb);
END $$;

CREATE FUNCTION public.seo_admin_review_schedule(
  _content_type text, _country_code text, _language_code text, _before timestamptz
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin();
BEGIN
  RETURN coalesce((SELECT jsonb_agg(public.seo_private_list_row(c) ORDER BY c.next_review_at, c.id)
    FROM (SELECT * FROM public.seo_contents x
          WHERE x.status = 'published' AND x.next_review_at IS NOT NULL
            AND (_content_type IS NULL OR x.content_type = _content_type)
            AND (_country_code IS NULL OR x.country_code = _country_code)
            AND (_language_code IS NULL OR x.language_code = _language_code)
            AND (_before IS NULL OR x.next_review_at <= _before)
          ORDER BY x.next_review_at, x.id LIMIT 200) c), '[]'::jsonb);
END $$;

CREATE FUNCTION public.seo_admin_dashboard() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin(); result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'landingPages', count(*) FILTER (WHERE content_type = 'landing_page' AND status <> 'archived'),
    'blogPosts', count(*) FILTER (WHERE content_type = 'blog_post' AND status <> 'archived'),
    'draft', count(*) FILTER (WHERE status = 'draft'),
    'inReview', count(*) FILTER (WHERE status = 'in_review'),
    'published', count(*) FILTER (WHERE status = 'published'),
    'archived', count(*) FILTER (WHERE status = 'archived'),
    'pendingApprovals', count(*) FILTER (WHERE review_revision_id IS NOT NULL AND status <> 'archived'),
    'upcomingReviews', count(*) FILTER (WHERE status = 'published' AND next_review_at <= now() + interval '30 days'))
  INTO result FROM public.seo_contents;
  RETURN result || jsonb_build_object(
    'mediaTotal', (SELECT count(*) FROM public.seo_media WHERE status <> 'archived'),
    'mediaUnused', (SELECT count(*) FROM public.seo_media m WHERE m.status <> 'archived'
       AND NOT EXISTS (SELECT 1 FROM public.seo_content_media cm WHERE cm.media_id = m.id)));
END $$;

CREATE FUNCTION public.seo_admin_latest_documents(_limit integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin();
BEGIN
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('content', public.seo_private_content_json(c), 'snapshot',
      (SELECT r.snapshot FROM public.seo_content_revisions r WHERE r.content_id = c.id ORDER BY r.revision_number DESC LIMIT 1))
      ORDER BY c.updated_at DESC)
    FROM (SELECT * FROM public.seo_contents x WHERE x.status <> 'archived'
          ORDER BY x.updated_at DESC LIMIT least(greatest(coalesce(_limit, 200), 1), 300)) c), '[]'::jsonb);
END $$;

CREATE FUNCTION public.seo_admin_validation_context() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE uid uuid := public.seo_private_require_admin();
BEGIN
  RETURN jsonb_build_object(
    'contents', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'contentType', c.content_type,
        'status', c.status, 'languageCode', c.language_code, 'title', l.snapshot ->> 'title',
        'metaTitle', l.snapshot -> 'seo' ->> 'metaTitle'))
      FROM (SELECT * FROM public.seo_contents ORDER BY updated_at DESC LIMIT 2000) c
      CROSS JOIN LATERAL (SELECT r.snapshot FROM public.seo_content_revisions r WHERE r.content_id = c.id
                          ORDER BY r.revision_number DESC LIMIT 1) l), '[]'::jsonb),
    'media', coalesce((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'altText', m.alt_text, 'status', m.status,
        'width', m.width, 'height', m.height))
      FROM (SELECT * FROM public.seo_media ORDER BY created_at DESC LIMIT 2000) m), '[]'::jsonb),
    'categories', coalesce((SELECT jsonb_agg(jsonb_build_object('id', k.id, 'enabled', k.enabled)) FROM public.seo_categories k), '[]'::jsonb));
END $$;

-- ---------------------------------------------------------------- public read functions (published content only)
CREATE FUNCTION public.seo_private_public_media(_snapshot jsonb, _roles text[]) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', sm.id, 'role', m ->> 'role', 'position', coalesce((m ->> 'position')::integer, 0),
      'decorative', coalesce((m ->> 'decorative')::boolean, false),
      'alt', CASE WHEN coalesce((m ->> 'decorative')::boolean, false) THEN ''
                  ELSE coalesce(nullif(btrim(coalesce(m ->> 'altOverride', '')), ''), sm.alt_text) END,
      'webpPath', sm.webp_path, 'avifPath', sm.avif_path, 'width', sm.width, 'height', sm.height,
      'caption', sm.caption, 'attribution', sm.attribution)
    ORDER BY coalesce((m ->> 'position')::integer, 0)), '[]'::jsonb)
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_snapshot -> 'media') = 'array' THEN _snapshot -> 'media' ELSE '[]'::jsonb END) m
  JOIN public.seo_media sm ON sm.id = (m ->> 'mediaId')::uuid AND sm.status = 'published'
  WHERE _roles IS NULL OR m ->> 'role' = ANY (_roles)
$$;

CREATE FUNCTION public.seo_get_public_content(_slug text, _content_type text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'id', c.id, 'contentType', c.content_type, 'slug', c.slug,
    'languageCode', c.language_code, 'countryCode', c.country_code,
    'originalPublishedAt', c.original_published_at, 'lastMeaningfulUpdateAt', c.last_meaningful_update_at,
    'category', (SELECT jsonb_build_object('name', k.name, 'slug', k.slug) FROM public.seo_categories k
                 WHERE k.id = c.category_id AND k.enabled),
    'document', r.snapshot - 'media' - 'relations',
    'media', public.seo_private_public_media(r.snapshot, NULL),
    'links', coalesce((SELECT jsonb_agg(jsonb_build_object(
          'id', t.id, 'slug', t.slug, 'contentType', t.content_type,
          'title', tr.snapshot ->> 'title', 'summary', coalesce(tr.snapshot ->> 'summary', ''),
          'relationType', rel ->> 'relationType', 'anchorText', coalesce(rel ->> 'anchorText', ''),
          'position', coalesce((rel ->> 'position')::integer, 0))
        ORDER BY coalesce((rel ->> 'position')::integer, 0))
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.snapshot -> 'relations') = 'array' THEN r.snapshot -> 'relations' ELSE '[]'::jsonb END) rel
      JOIN public.seo_contents t ON t.id = (rel ->> 'targetContentId')::uuid AND t.status = 'published'
      JOIN public.seo_content_revisions tr ON tr.id = t.published_revision_id), '[]'::jsonb))
  FROM public.seo_contents c
  JOIN public.seo_content_revisions r ON r.id = c.published_revision_id AND r.content_id = c.id
  WHERE c.status = 'published' AND c.content_type = _content_type AND lower(c.slug) = lower(btrim(coalesce(_slug, '')))
$$;

CREATE FUNCTION public.seo_list_public_content(_content_type text, _category_slug text, _page integer) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH matched AS (
    SELECT c.id, c.slug, c.content_type, c.language_code, c.country_code, c.original_published_at,
           c.last_meaningful_update_at, c.category_id, r.snapshot
    FROM public.seo_contents c
    JOIN public.seo_content_revisions r ON r.id = c.published_revision_id AND r.content_id = c.id
    WHERE c.status = 'published' AND c.content_type = _content_type
      AND (_category_slug IS NULL OR EXISTS (SELECT 1 FROM public.seo_categories k
            WHERE k.id = c.category_id AND k.enabled AND lower(k.slug) = lower(_category_slug)))
    ORDER BY c.original_published_at DESC, c.id
    LIMIT 13 OFFSET least(greatest(coalesce(_page, 0), 0), 1000) * 12
  ), numbered AS (
    SELECT m.*, row_number() OVER (ORDER BY m.original_published_at DESC, m.id) AS ord FROM matched m
  )
  SELECT jsonb_build_object(
    'rows', coalesce(jsonb_agg(jsonb_build_object(
        'slug', n.slug, 'contentType', n.content_type, 'title', n.snapshot ->> 'title',
        'summary', coalesce(n.snapshot ->> 'summary', ''), 'languageCode', n.language_code, 'countryCode', n.country_code,
        'originalPublishedAt', n.original_published_at, 'lastMeaningfulUpdateAt', n.last_meaningful_update_at,
        'category', (SELECT jsonb_build_object('name', k.name, 'slug', k.slug) FROM public.seo_categories k
                     WHERE k.id = n.category_id AND k.enabled),
        'images', public.seo_private_public_media(n.snapshot, ARRAY['thumbnail','hero']))
      ORDER BY n.ord) FILTER (WHERE n.ord <= 12), '[]'::jsonb),
    'hasMore', count(*) > 12)
  FROM numbered n
$$;

CREATE FUNCTION public.seo_public_sitemap() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('slug', x.slug, 'contentType', x.content_type,
      'lastModified', x.last_meaningful_update_at) ORDER BY x.last_meaningful_update_at DESC), '[]'::jsonb)
  FROM (SELECT c.slug, c.content_type, c.last_meaningful_update_at
        FROM public.seo_contents c
        JOIN public.seo_content_revisions r ON r.id = c.published_revision_id AND r.content_id = c.id
        WHERE c.status = 'published' AND NOT coalesce((r.snapshot -> 'seo' ->> 'noindex')::boolean, false)
        ORDER BY c.last_meaningful_update_at DESC LIMIT 5000) x
$$;

-- ---------------------------------------------------------------- function access
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS signature, p.proname FROM pg_proc p
           JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname LIKE 'seo\_%' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f.signature);
    IF f.proname IN ('seo_get_public_content','seo_list_public_content','seo_public_sitemap') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated, service_role', f.signature);
    ELSIF f.proname NOT LIKE 'seo\_private\_%' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.signature);
    END IF;
  END LOOP;
END $$;