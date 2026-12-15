import type { Message, ModelRouter, RouterConfig } from "./types.js";

function resolveApiKey(config: RouterConfig): string | undefined {
  return (
    config.apiKey ??
    process.env.SAW_LLM_API_KEY ??
    undefined
  );
}

function resolveProvider(config: RouterConfig): string | undefined {
  return config.provider ?? process.env.SAW_LLM_PROVIDER ?? undefined;
}

function resolveBaseUrl(config: RouterConfig): string {
  const provider = resolveProvider(config);
  if (provider) {
    return `https://${provider}.litellm.ai`;
  }
  return process.env.SAW_LLM_BASE_URL ?? "http://127.0.0.1:4000";
}

type ChatCompletionResponse = {
  choices?: Array<{ message?: { content?: unknown } }>;
};

export function createRouter(config: RouterConfig = {}): ModelRouter {
  const apiKey = resolveApiKey(config);
  const defaultModel = config.defaultModel ?? "gpt-4o-mini";
  const baseUrl = resolveBaseUrl(config);

  return {
    async route(model: string, messages: Message[]) {
      const resolvedModel = model ?? defaultModel;
      if (!apiKey) {
        throw new Error(
          "LiteLLM API key is not configured. Set SAW_LLM_API_KEY (or pass apiKey in RouterConfig).",
        );
      }
      // LiteLLM is used as an OpenAI-compatible proxy: POST {baseUrl}/v1/chat/completions.
      const res = await fetch(`${baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model: resolvedModel, messages }),
      });
      if (!res.ok) {
        throw new Error(`LiteLLM request failed: HTTP ${res.status} ${await res.text()}`.trim());
      }
      const data = (await res.json()) as ChatCompletionResponse;
      const content = typeof data.choices?.[0]?.message?.content === "string"
        ? data.choices[0].message.content
        : "";
      return { content, model: resolvedModel };
    },
    async listModels() {
      // LiteLLM does not expose a public model list without an API key.
      // Return an empty array when no key is configured.
      return apiKey ? [] : [];
    },
  };
}
