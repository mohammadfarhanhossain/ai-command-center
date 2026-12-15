import { randomUUID } from "node:crypto";
import { buildAgentGraph } from "./graph.js";
import type { Agent, AgentState } from "./types.js";

export function createAgent(workspaceId: string): Agent {
  const id = randomUUID();
  const graph = buildAgentGraph();

  return {
    id,
    workspaceId,
    async run(input: string) {
      const initialState: AgentState = {
        input,
        output: "",
        steps: 0,
        workspaceId,
      };
      const result = await graph.invoke(initialState);
      return {
        output: result.output,
        steps: result.steps,
      };
    },
  };
}
