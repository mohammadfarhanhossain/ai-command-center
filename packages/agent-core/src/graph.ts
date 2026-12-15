import { StateGraph, START, END } from "@langchain/langgraph";
import type { AgentState } from "./types.js";

export function buildAgentGraph() {
  const graph = new StateGraph<AgentState>({
    channels: {
      // Binary reducers receive (current, update); the update wins.
      input: { value: (_current: unknown, update: unknown) => String(update ?? "") },
      output: { value: (_current: unknown, update: unknown) => String(update ?? "") },
      steps: { value: (_current: unknown, update: unknown) => Number(update ?? 0) },
      workspaceId: { value: (_current: unknown, update: unknown) => String(update ?? "") },
    },
  })
    .addNode("process", (state: AgentState) => ({
      output: `processed:${state.input}`,
      steps: state.steps + 1,
    }))
    .addEdge(START, "process")
    .addEdge("process", END);

  return graph.compile();
}
