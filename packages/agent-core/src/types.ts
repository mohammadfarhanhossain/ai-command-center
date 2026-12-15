export type AgentState = {
  input: string;
  output: string;
  steps: number;
  workspaceId: string;
};

export type Agent = {
  readonly id: string;
  readonly workspaceId: string;
  run(input: string): Promise<{ output: string; steps: number }>;
};
