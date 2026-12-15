import { readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { assertInsideRoot } from "@saw/shared";
import { WorkspaceRegistry, NotFoundError } from "./workspace-registry.js";
import { executeCommand, resolveWorkspaceCwd as resolveTerminalCwd } from "./terminal.js";
import type { ModelRouter } from "@saw/model-router";
import type {
  ReviewCodeRequest,
  ReviewIssue,
  GenerateTestsRequest,
  RunTestsRequest,
  FixLoopRequest,
} from "@saw/contracts";

const DEFAULT_MAX_ITERATIONS = 3;

export class ReviewError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "ReviewError";
  }
}

function resolveWorkspacePath(
  rootPath: string,
  relativePath: string
): { resolved: string; error: string | null } {
  const target = join(rootPath, relativePath);
  let resolved: string;
  try {
    resolved = assertInsideRoot(target, rootPath);
  } catch {
    return { resolved: "", error: "path is outside workspace root" };
  }
  return { resolved, error: null };
}

function parseIssues(raw: string): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  const lines = raw.split("\n");
  let currentFile: string | null = null;
  let currentLine: number | undefined;
  let currentCol: number | undefined;
  let currentSeverity: "error" | "warning" | "info" = "warning";
  let currentCategory: "bug" | "security" | "style" | "performance" | "maintainability" = "style";
  let currentMessage = "";
  let currentSuggestion: string | undefined;

  const flush = () => {
    if (currentMessage.trim() && currentFile) {
      issues.push({
        file: currentFile,
        line: currentLine,
        column: currentCol,
        severity: currentSeverity,
        category: currentCategory,
        message: currentMessage.trim(),
        suggestion: currentSuggestion?.trim() || undefined,
      });
    }
    currentFile = null;
    currentLine = undefined;
    currentCol = undefined;
    currentSeverity = "warning";
    currentCategory = "style";
    currentMessage = "";
    currentSuggestion = undefined;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const fileMatch = trimmed.match(/^(?:File|file):\s*(.+)$/i);
    if (fileMatch) {
      flush();
      currentFile = fileMatch[1]!.trim();
      continue;
    }

    const sevMatch = trimmed.match(/^(?:Severity|severity):\s*(error|warning|info)$/i);
    if (sevMatch) {
      currentSeverity = sevMatch[1]!.toLowerCase() as any;
      continue;
    }

    const catMatch = trimmed.match(/^(?:Category|category):\s*(bug|security|style|performance|maintainability)$/i);
    if (catMatch) {
      currentCategory = catMatch[1]!.toLowerCase() as any;
      continue;
    }

    const msgMatch = trimmed.match(/^(?:Message|message):\s*(.+)$/i);
    if (msgMatch) {
      currentMessage = msgMatch[1]!.trim();
      continue;
    }

    const sugMatch = trimmed.match(/^(?:Suggestion|suggestion):\s*(.+)$/i);
    if (sugMatch) {
      currentSuggestion = sugMatch[1]!.trim();
      continue;
    }

    const locMatch = trimmed.match(/^(?:Line|line):\s*(\d+)(?:\s*,\s*col(?:umn)?\s*:\s*(\d+))?$/i);
    if (locMatch) {
      currentLine = parseInt(locMatch[1]!, 10);
      if (locMatch[2]) currentCol = parseInt(locMatch[2]!, 10);
      continue;
    }
  }
  flush();
  return issues;
}

export async function reviewCode(
  registry: WorkspaceRegistry,
  modelRouter: ModelRouter,
  workspaceId: string,
  request: ReviewCodeRequest
): Promise<{
  ok: boolean;
  issues: ReviewIssue[];
  summary: string;
  filesReviewed: number;
}> {
  let record;
  try {
    record = registry.get(workspaceId);
  } catch (e) {
    if (e instanceof NotFoundError) {
      throw new ReviewError(404, `Workspace not found: ${workspaceId}`);
    }
    throw new ReviewError(500, "internal error");
  }

  if (!registry.isWriteEnabled(workspaceId)) {
    throw new ReviewError(403, "Write permission is not enabled for this workspace");
  }

  const { resolved, error } = resolveWorkspacePath(record.rootPath, request.path);
  if (error) {
    throw new ReviewError(400, error);
  }

  if (!existsSync(resolved)) {
    throw new ReviewError(400, "path does not exist");
  }

  let content: string;
  try {
    content = readFileSync(resolved, "utf8");
  } catch {
    throw new ReviewError(400, "unable to read file");
  }

  const systemPrompt = `You are an expert code reviewer. Review the following code for bugs, security issues, style problems, performance issues, and maintainability concerns.

Return your review in this exact format:
File: <file path>
Line: <line number or "N/A">
Column: <column number or "N/A">
Severity: error|warning|info
Category: bug|security|style|performance|maintainability
Message: <description of the issue>
Suggestion: <how to fix it, or "N/A">

Repeat for each issue found. If no issues, say "No issues found."`;

  const userPrompt = `File: ${request.path}

\`\`\`
${content}
\`\`\``;

  let modelOutput: string;
  try {
    const result = await modelRouter.route("reviewer", [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ]);
    modelOutput = result.content;
  } catch (e) {
    throw new ReviewError(502, `Model router failed: ${e instanceof Error ? e.message : String(e)}`);
  }

  const issues = parseIssues(modelOutput);
  const summary = issues.length === 0
    ? "No issues found."
    : `Found ${issues.length} issue(s) in ${request.path}.`;

  return {
    ok: true,
    issues,
    summary,
    filesReviewed: 1,
  };
}

export async function generateTests(
  registry: WorkspaceRegistry,
  modelRouter: ModelRouter,
  workspaceId: string,
  request: GenerateTestsRequest
): Promise<{
  ok: boolean;
  testPath: string;
  testContent: string;
  summary: string;
}> {
  let record;
  try {
    record = registry.get(workspaceId);
  } catch (e) {
    if (e instanceof NotFoundError) {
      throw new ReviewError(404, `Workspace not found: ${workspaceId}`);
    }
    throw new ReviewError(500, "internal error");
  }

  if (!registry.isWriteEnabled(workspaceId)) {
    throw new ReviewError(403, "Write permission is not enabled for this workspace");
  }

  const { resolved, error } = resolveWorkspacePath(record.rootPath, request.path);
  if (error) {
    throw new ReviewError(400, error);
  }

  if (!existsSync(resolved)) {
    throw new ReviewError(400, "path does not exist");
  }

  let content: string;
  try {
    content = readFileSync(resolved, "utf8");
  } catch {
    throw new ReviewError(400, "unable to read file");
  }

  const ext = resolved.split(".").pop() ?? "ts";
  const testExt = ext === "ts" ? "test.ts" : ext === "js" ? "test.js" : "test.txt";
  const testPath = `${request.path.replace(/\.[^/.]+$/, "")}.${testExt}`;

  const systemPrompt = `You are an expert test engineer. Write comprehensive unit tests for the following code using ${request.testFramework}.

Return ONLY the test file content, no markdown fences, no explanations.`;

  const userPrompt = `Source file: ${request.path}

\`\`\`
${content}
\`\`\``;

  let modelOutput: string;
  try {
    const result = await modelRouter.route("developer", [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ]);
    modelOutput = result.content;
  } catch (e) {
    throw new ReviewError(502, `Model router failed: ${e instanceof Error ? e.message : String(e)}`);
  }

  return {
    ok: true,
    testPath,
    testContent: modelOutput.trim(),
    summary: `Generated tests for ${request.path} at ${testPath}`,
  };
}

export async function runTests(
  registry: WorkspaceRegistry,
  workspaceId: string,
  request: RunTestsRequest
): Promise<{
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  passed: number;
  failed: number;
}> {
  if (!registry.isWriteEnabled(workspaceId)) {
    throw new ReviewError(403, "Write permission is not enabled for this workspace");
  }

  const result = await executeCommand(registry, workspaceId, {
    command: request.command,
    cwd: request.cwd,
    timeoutMs: request.timeoutMs,
  });

  // Parse test results from output (simple heuristic)
  let passed = 0;
  let failed = 0;
  const passMatch = result.stdout.match(/(\d+)\s+passed/gi);
  if (passMatch) passed = parseInt(passMatch[0].match(/\d+/)![0], 10);
  const failMatch = result.stdout.match(/(\d+)\s+failed/gi);
  if (failMatch) failed = parseInt(failMatch[0].match(/\d+/)![0], 10);

  return {
    ok: result.ok,
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
    timedOut: result.timedOut,
    passed,
    failed,
  };
}

export async function fixLoop(
  registry: WorkspaceRegistry,
  modelRouter: ModelRouter,
  workspaceId: string,
  request: FixLoopRequest
): Promise<{
  ok: boolean;
  iterations: number;
  issuesResolved: number;
  issuesRemaining: number;
  finalSummary: string;
}> {
  let record;
  try {
    record = registry.get(workspaceId);
  } catch (e) {
    if (e instanceof NotFoundError) {
      throw new ReviewError(404, `Workspace not found: ${workspaceId}`);
    }
    throw new ReviewError(500, "internal error");
  }

  if (!registry.isWriteEnabled(workspaceId)) {
    throw new ReviewError(403, "Write permission is not enabled for this workspace");
  }

  const { resolved, error } = resolveWorkspacePath(record.rootPath, request.path);
  if (error) {
    throw new ReviewError(400, error);
  }

  if (!existsSync(resolved)) {
    throw new ReviewError(400, "path does not exist");
  }

  let content: string;
  try {
    content = readFileSync(resolved, "utf8");
  } catch {
    throw new ReviewError(400, "unable to read file");
  }

  let currentContent = content;
  let totalIssuesResolved = 0;
  let iterations = 0;
  const maxIterations = request.maxIterations ?? DEFAULT_MAX_ITERATIONS;

  for (let i = 0; i < maxIterations; i++) {
    iterations = i + 1;

    // Review current content
    const reviewResult = await reviewCode(registry, modelRouter, workspaceId, {
      path: request.path,
      cwd: request.cwd,
    });

    if (reviewResult.issues.length === 0) {
      break;
    }

    totalIssuesResolved += reviewResult.issues.filter(
      (issue) => issue.severity === "error" || issue.severity === "warning"
    ).length;

    // Ask model to fix issues
    const fixPrompt = `You are an expert developer. Fix the following code issues in the file at ${request.path}.

Current code:
\`\`\`
${currentContent}
\`\`\`

Issues to fix:
${reviewResult.issues.map((issue, idx) => `${idx + 1}. [${issue.severity}] ${issue.category}: ${issue.message}${issue.suggestion ? ` (Suggestion: ${issue.suggestion})` : ""}`).join("\n")}

Return ONLY the fixed file content, no markdown fences, no explanations.`;

    try {
      const fixResult = await modelRouter.route("developer", [
        { role: "system", content: "You are an expert developer who fixes code issues." },
        { role: "user", content: fixPrompt },
      ]);
      currentContent = fixResult.content.trim();
    } catch (e) {
      throw new ReviewError(502, `Model router failed during fix: ${e instanceof Error ? e.message : String(e)}`);
    }

    // Write fixed content back to file
    try {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(resolved, currentContent, "utf8");
    } catch {
      throw new ReviewError(500, "unable to write fixed file");
    }
  }

  // Final review
  const finalReview = await reviewCode(registry, modelRouter, workspaceId, {
    path: request.path,
    cwd: request.cwd,
  });

  return {
    ok: true,
    iterations,
    issuesResolved: totalIssuesResolved,
    issuesRemaining: finalReview.issues.length,
    finalSummary: finalReview.summary,
  };
}
