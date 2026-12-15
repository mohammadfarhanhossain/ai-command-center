export type BrowserEngine = {
  readonly navigate: (url: string) => Promise<void>;
  readonly extract: (selector: string) => Promise<string>;
  readonly close: () => Promise<void>;
};
