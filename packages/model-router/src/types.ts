export type Message = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type RouterConfig = {
  provider?: string;
  apiKey?: string;
  defaultModel?: string;
};

export type ModelRouter = {
  readonly route: (model: string, messages: Message[]) => Promise<{ content: string; model: string }>;
  readonly listModels: () => Promise<string[]>;
};
