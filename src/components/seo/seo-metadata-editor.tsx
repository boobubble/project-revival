import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SEO_COUNTRIES, SEO_LANGUAGES, SEO_LIMITS, seoContentPath } from "@/lib/seo/seo.constants";
import type { SeoCategory, SeoContentType, SeoDocument, SeoSettings } from "@/lib/seo/seo.types";
import { SeoField } from "./seo-ui";

function Count({ value, max }: { value: string; max: number }) {
  return (
    <span className={value.length > max ? "text-alert" : undefined}>
      {value.length}/{max} characters
    </span>
  );
}

/** Web address, audience, category and everything search engines and social previews read. */
export function SeoMetadataEditor({
  contentType,
  document,
  settings,
  categories,
  slugLocked,
  localeLocked,
  onDocument,
  onSettings,
}: {
  contentType: SeoContentType;
  document: SeoDocument;
  settings: SeoSettings;
  categories: SeoCategory[];
  slugLocked: boolean;
  localeLocked: boolean;
  onDocument: (document: SeoDocument) => void;
  onSettings: (settings: SeoSettings) => void;
}) {
  const seo = (patch: Partial<SeoDocument["seo"]>) =>
    onDocument({ ...document, seo: { ...document.seo, ...patch } });
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <SeoField
          label="Web address (slug)"
          htmlFor="seo-slug"
          hint={
            slugLocked
              ? `Locked: this page has been published at ${seoContentPath(contentType, settings.slug)} and its address can no longer change.`
              : `Visitors will find it at ${seoContentPath(contentType, settings.slug || "your-address")}. It cannot change after the first publication.`
          }
        >
          <Input
            id="seo-slug"
            maxLength={80}
            disabled={slugLocked}
            value={settings.slug}
            onChange={(event) =>
              onSettings({
                ...settings,
                slug: event.target.value.toLowerCase().replace(/\s+/g, "-"),
              })
            }
          />
        </SeoField>
      </div>
      <SeoField
        label="Language"
        htmlFor="seo-language"
        hint={localeLocked ? "Unpublish the page to change its language or country." : undefined}
      >
        <Select
          value={settings.languageCode}
          disabled={localeLocked}
          onValueChange={(languageCode) => onSettings({ ...settings, languageCode })}
        >
          <SelectTrigger id="seo-language">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SEO_LANGUAGES.map((language) => (
              <SelectItem key={language.code} value={language.code}>
                {language.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SeoField>
      <SeoField label="Country" htmlFor="seo-country">
        <Select
          value={settings.countryCode ?? "all"}
          disabled={localeLocked}
          onValueChange={(value) =>
            onSettings({ ...settings, countryCode: value === "all" ? null : value })
          }
        >
          <SelectTrigger id="seo-country">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All countries</SelectItem>
            {SEO_COUNTRIES.map((country) => (
              <SelectItem key={country.code} value={country.code}>
                {country.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SeoField>
      <SeoField label="Category" htmlFor="seo-category">
        <Select
          value={settings.categoryId ?? "none"}
          onValueChange={(value) =>
            onSettings({ ...settings, categoryId: value === "none" ? null : value })
          }
        >
          <SelectTrigger id="seo-category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No category</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                {category.name}
                {category.enabled ? "" : " (switched off)"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SeoField>
      <label className="flex items-center gap-3 self-end pb-2 text-sm">
        <Switch checked={document.seo.noindex} onCheckedChange={(noindex) => seo({ noindex })} />
        Hide from search engines (noindex)
      </label>
      <div className="md:col-span-2">
        <SeoField
          label="Search title"
          htmlFor="seo-meta-title"
          hint={<Count value={document.seo.metaTitle} max={SEO_LIMITS.metaTitleMax} />}
        >
          <Input
            id="seo-meta-title"
            maxLength={200}
            value={document.seo.metaTitle}
            onChange={(event) => seo({ metaTitle: event.target.value })}
          />
        </SeoField>
      </div>
      <div className="md:col-span-2">
        <SeoField
          label="Search description"
          htmlFor="seo-meta-description"
          hint={<Count value={document.seo.metaDescription} max={SEO_LIMITS.metaDescriptionMax} />}
        >
          <Textarea
            id="seo-meta-description"
            rows={3}
            maxLength={500}
            value={document.seo.metaDescription}
            onChange={(event) => seo({ metaDescription: event.target.value })}
          />
        </SeoField>
      </div>
      <div className="md:col-span-2">
        <SeoField
          label="Canonical address"
          htmlFor="seo-canonical"
          hint="Leave empty to use this page's own address. Otherwise a full https:// address."
        >
          <Input
            id="seo-canonical"
            type="url"
            maxLength={500}
            placeholder="https://…"
            value={document.seo.canonicalUrl}
            onChange={(event) => seo({ canonicalUrl: event.target.value })}
          />
        </SeoField>
      </div>
      <SeoField
        label="Share title (optional)"
        htmlFor="seo-og-title"
        hint="Shown when the page is shared. Defaults to the search title."
      >
        <Input
          id="seo-og-title"
          maxLength={200}
          value={document.seo.ogTitle}
          onChange={(event) => seo({ ogTitle: event.target.value })}
        />
      </SeoField>
      <SeoField
        label="Share description (optional)"
        htmlFor="seo-og-description"
        hint="Defaults to the search description."
      >
        <Input
          id="seo-og-description"
          maxLength={500}
          value={document.seo.ogDescription}
          onChange={(event) => seo({ ogDescription: event.target.value })}
        />
      </SeoField>
    </div>
  );
}
