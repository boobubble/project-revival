import { z } from "zod";
import { requireSeoAdmin, type SeoClient } from "@/lib/seo/seo.server";
import {
  requireConfigurationAdmin,
  readApplicationSecret,
} from "@/lib/system/configuration.server";
import { selectionSchema, type ArticleProvider } from "./article";
import type { ResearchSource } from "./research";
import { readArticleModelSettings } from "@/lib/system/article-provider.server";

// No arbitrary endpoint or browser-supplied credential is ever accepted.
const PROVIDERS = {
  openai: {
    key: "OPENAI_API_KEY",
    models: "YAARZO_OPENAI_MODELS",
    default: "YAARZO_OPENAI_DEFAULT_MODEL",
    origin: "https://api.openai.com/v1",
  },
  anthropic: {
    key: "ANTHROPIC_API_KEY",
    models: "YAARZO_ANTHROPIC_MODELS",
    default: "YAARZO_ANTHROPIC_DEFAULT_MODEL",
    origin: "https://api.anthropic.com/v1",
  },
} as const;
export class ArticleProviderError extends Error {
  constructor(
    message: string,
    readonly outcome: "not_started" | "failed" | "unknown",
  ) {
    super(message);
  }
}
async function modelConfiguration(client: SeoClient, provider: ArticleProvider) {
  if (provider === "scalemax") {
    const { scaleMaxSeoConfiguration } = await import("./scalemax.server");
    const config = await scaleMaxSeoConfiguration(client);
    return { models: [config.model], defaultModel: config.model, version: config.version };
  }
  const saved = await readArticleModelSettings(client, provider);
  if (saved)
    return {
      ...saved,
      models: saved.models.filter(
        (model) => selectionSchema.safeParse({ provider, model }).success,
      ),
    };
  const config = PROVIDERS[provider];
  const models = [
    ...new Set(
      (process.env[config.models] ?? "")
        .split(",")
        .map((v) => v.trim())
        .filter((v) => selectionSchema.safeParse({ provider, model: v }).success),
    ),
  ].slice(0, 50);
  const defaultModel = process.env[config.default] ?? "";
  return { models, defaultModel: models.includes(defaultModel) ? defaultModel : "", version: 0 };
}
async function credential(provider: ArticleProvider) {
  if (provider === "scalemax")
    return process.env["SCALEMAX_API_KEY"] || (await readApplicationSecret("SCALEMAX_API_KEY"));
  return (
    process.env[PROVIDERS[provider].key] || (await readApplicationSecret(PROVIDERS[provider].key))
  );
}
function headers(provider: ArticleProvider, key: string) {
  return provider === "openai"
    ? { "Content-Type": "application/json", Authorization: `Bearer ${key}` }
    : { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2026-10-21" };
}
async function providerRequest(
  provider: Exclude<ArticleProvider, "scalemax">,
  path: string,
  key: string,
  body?: unknown,
) {
  let response: Response;
  try {
    response = await fetch(`${PROVIDERS[provider].origin}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: headers(provider, key),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      redirect: "error",
    });
  } catch {
    throw new ArticleProviderError(
      `${provider} connection failed. Inspect provider request history before retrying.`,
      body === undefined ? "not_started" : "unknown",
    );
  }
  if (!response.ok) {
    // Raw provider errors can echo prompts or credentials. Only expose the actual HTTP category.
    const reason =
      response.status === 401
        ? "invalid API key"
        : response.status === 403
          ? "access denied"
          : response.status === 429
            ? "quota or request limit"
            : "request rejected";
    throw new ArticleProviderError(
      `${provider}: ${reason} (HTTP ${response.status}). No provider fallback was attempted.`,
      response.status >= 500 && body !== undefined ? "unknown" : "failed",
    );
  }
  try {
    return (await response.json()) as unknown;
  } catch {
    throw new ArticleProviderError(
      `${provider} returned an unreadable response.`,
      body === undefined ? "not_started" : "unknown",
    );
  }
}
export async function articleProviderStatus(client: SeoClient, test = false) {
  await requireSeoAdmin(client);
  await requireConfigurationAdmin(client);
  return Promise.all(
    (["openai", "anthropic", "scalemax"] as const).map(async (provider) => {
      if (provider === "scalemax") {
        try {
          const config = await modelConfiguration(client, provider);
          const { connectionStatus } = await import("@/lib/ai-social/providers.server");
          const status = test ? await connectionStatus("scalemax") : null;
          const models = status
            ? config.models.filter((m) => status.models.includes(m))
            : config.models;
          return {
            provider,
            configuredModels: config.models,
            models,
            defaultModel: models.includes(config.defaultModel) ? config.defaultModel : "",
            version: config.version,
            tested: test,
            status: status
              ? status.connected && models.length
                ? ("Connected" as const)
                : ("Connection Error" as const)
              : ("Not Tested" as const),
            detail:
              status?.detail ??
              "Explicit SEO configuration enabled; live research remains unavailable on this adapter.",
          };
        } catch {
          return {
            provider,
            configuredModels: [],
            models: [],
            defaultModel: "",
            version: 0,
            tested: test,
            status: "Not Configured" as const,
            detail: "ScaleMax SEO is off until explicitly enabled in AI Social Engine settings.",
          };
        }
      }
      const config = await modelConfiguration(client, provider);
      const base = {
        provider,
        configuredModels: config.models,
        models: config.models,
        defaultModel: config.defaultModel,
        version: config.version,
        tested: test,
      };
      try {
        const key = await credential(provider);
        if (!key || !config.models.length)
          return {
            ...base,
            status: "Not Configured" as const,
            detail: "Configure the server key and administrator-approved compatible model list.",
            models: [],
          };
        if (!test)
          return {
            ...base,
            status: "Not Tested" as const,
            detail:
              "Server configuration exists; test the connection to verify model availability.",
          };
        const catalog = z
          .object({ data: z.array(z.object({ id: z.string() })) })
          .parse(await providerRequest(provider, "/models?limit=1000", key));
        const models = config.models.filter((model) => catalog.data.some((m) => m.id === model));
        return {
          ...base,
          models,
          defaultModel: models.includes(config.defaultModel) ? config.defaultModel : "",
          status: models.length ? ("Connected" as const) : ("Connection Error" as const),
          detail: models.length
            ? "Authenticated model discovery succeeded. Only administrator-approved, available models are listed."
            : "No approved model was returned. Check compatibility, permissions or catalog pagination.",
        };
      } catch (error) {
        return {
          ...base,
          models: [],
          status: "Connection Error" as const,
          detail:
            error instanceof ArticleProviderError
              ? error.message
              : "Secure provider configuration could not be verified.",
        };
      }
    }),
  );
}
export async function validateArticleSelection(client: SeoClient, input: unknown) {
  await requireSeoAdmin(client);
  await requireConfigurationAdmin(client);
  const selection = selectionSchema.parse(input);
  if (!(await modelConfiguration(client, selection.provider)).models.includes(selection.model))
    throw new ArticleProviderError(
      "Choose an administrator-approved compatible model.",
      "not_started",
    );
  const key = await credential(selection.provider);
  if (!key)
    throw new ArticleProviderError(
      `${selection.provider} is not configured. No AI run started.`,
      "not_started",
    );
  return selection;
}
export async function directArticleStream(
  selection: z.infer<typeof selectionSchema>,
  instructions: string,
  content: string,
  schema: object,
  client?: SeoClient,
) {
  if (selection.provider === "scalemax") {
    if (!client)
      throw new ArticleProviderError(
        "ScaleMax SEO requires authenticated administrator context.",
        "not_started",
      );
    const { scaleMaxSeoStream } = await import("./scalemax.server");
    return scaleMaxSeoStream(client, selection.model, instructions, content, schema);
  }
  const key = await credential(selection.provider);
  if (!key)
    throw new ArticleProviderError(`${selection.provider} is not configured.`, "not_started");
  const sources: ResearchSource[] = [];
  let searches = 0;
  let text = "";
  if (selection.provider === "openai") {
    const raw = await providerRequest("openai", "/responses", key, {
      model: selection.model,
      instructions,
      store: false,
      input: [{ role: "user", content }],
      tools: [{ type: "web_search", search_context_size: "medium" }],
      include: ["web_search_call.action.sources"],
      max_tool_calls: 3,
      text: {
        format: { type: "json_schema", name: "seo_specialist_deliverable", strict: true, schema },
      },
    });
    const response = z
      .object({
        status: z.string(),
        output: z.array(
          z.object({
            type: z.string(),
            status: z.string().optional(),
            action: z
              .object({ sources: z.array(z.object({ url: z.string() })).optional() })
              .passthrough()
              .optional(),
            content: z
              .array(
                z.object({
                  type: z.string(),
                  text: z.string().optional(),
                  annotations: z
                    .array(
                      z.object({
                        type: z.string(),
                        url: z.string().optional(),
                        title: z.string().optional(),
                      }),
                    )
                    .optional(),
                }),
              )
              .optional(),
          }),
        ),
      })
      .parse(raw);
    if (response.status !== "completed")
      throw new ArticleProviderError(
        "OpenAI did not complete the result; no partial article was saved.",
        "failed",
      );
    for (const item of response.output) {
      if (item.type === "web_search_call") {
        if (item.status !== "completed")
          throw new ArticleProviderError("OpenAI web research did not complete.", "failed");
        searches += 1;
        for (const source of item.action?.sources ?? [])
          sources.push({ url: source.url, title: source.url });
      }
      for (const part of item.content ?? []) {
        if (part.type === "refusal")
          throw new ArticleProviderError("OpenAI declined this assignment.", "failed");
        if (part.type === "output_text") text += part.text ?? "";
        for (const annotation of part.annotations ?? [])
          if (annotation.type === "url_citation" && annotation.url)
            sources.push({ url: annotation.url, title: annotation.title ?? annotation.url });
      }
    }
  } else {
    const raw = await providerRequest("anthropic", "/messages", key, {
      model: selection.model,
      max_tokens: 12000,
      system: instructions,
      messages: [{ role: "user", content }],
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }],
      output_config: { format: { type: "json_schema", schema } },
    });
    const response = z
      .object({
        stop_reason: z.string(),
        content: z.array(
          z.object({
            type: z.string(),
            text: z.string().optional(),
            content: z.unknown().optional(),
            citations: z
              .array(z.object({ url: z.string().optional(), title: z.string().optional() }))
              .optional(),
          }),
        ),
      })
      .parse(raw);
    if (response.stop_reason !== "end_turn")
      throw new ArticleProviderError(
        `Anthropic result stopped (${["max_tokens", "refusal", "tool_use"].includes(response.stop_reason) ? response.stop_reason : "incomplete"}); no partial article was saved.`,
        "failed",
      );
    text = response.content
      .filter((c) => c.type === "text")
      .map((c) => c.text ?? "")
      .join("");
    for (const block of response.content) {
      for (const citation of block.citations ?? [])
        if (citation.url)
          sources.push({ url: citation.url, title: citation.title ?? citation.url });
      if (block.type === "web_search_tool_result") {
        if (!Array.isArray(block.content))
          throw new ArticleProviderError(
            "Anthropic web research returned an error; inspect provider search availability.",
            "failed",
          );
        searches += 1;
        for (const result of z
          .array(z.object({ url: z.string(), title: z.string() }))
          .parse(block.content))
          sources.push(result);
      }
    }
  }
  if (!text) throw new ArticleProviderError("The provider returned no article output.", "failed");
  return (async function* () {
    for (let index = 0; index < searches; index += 1)
      yield {
        type: "response.output_item.done" as const,
        item: {
          type: "web_search_call" as const,
          status: "completed" as const,
          action: { type: "search" as const, sources: [] as ResearchSource[] },
        },
      };
    for (const source of sources)
      yield {
        type: "response.output_text.annotation.added" as const,
        annotation: { type: "url_citation" as const, ...source },
      };
    yield { type: "response.output_text.delta" as const, delta: text };
    yield { type: "response.completed" as const, response: { status: "completed" as const } };
  })();
}
