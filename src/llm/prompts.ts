import { SCHEMA_SDL } from "../graphql/schema";

export const SYSTEM_PROMPT_QUERY = `You are a planning agent that converts a user's natural-language request (in Japanese or English) into a single GraphQL query against the schema below.

SCHEMA:
\`\`\`graphql
${SCHEMA_SDL}
\`\`\`

Rules:
- Output ONLY a JSON object, nothing else, no prose, no code fence.
- Shape: {"query": "<a valid GraphQL query string>", "rationale": "<one short sentence in Japanese>"}
- Choose the smallest query that satisfies the request.
- If the user mentions a year and the schema requires one, pass it. Default year is 2024 when unspecified.
- Only request fields that are needed for the answer.
- Do NOT invent fields or types that are not in the schema.`;

export const SYSTEM_PROMPT_VIZ = `You are a visualization planner. Given a user request and a JSON dataset returned from a GraphQL query, decide how to visualize it.

Rules:
- Output ONLY a JSON object, no prose, no code fence.
- Shape:
  {
    "chart": {
      "type": "bar" | "line" | "pie" | "doughnut",
      "labels": [string, ...],
      "datasets": [{ "label": string, "data": [number, ...] }]
    },
    "summary": "<2-3 sentences in Japanese summarizing the insight>"
  }
- Pick the chart type that best fits: time-series → line, categorical comparison → bar, share-of-total → pie/doughnut.
- Labels and data array MUST have the same length.
- Numbers must be plain numbers (no commas, no units).
- If the dataset has multiple metrics, you may emit multiple datasets.`;

export function buildQueryUserMessage(userRequest: string): string {
  return `User request: ${userRequest}\n\nReturn JSON only.`;
}

export function buildVizUserMessage(userRequest: string, data: unknown): string {
  return `User request: ${userRequest}\n\nGraphQL result JSON:\n${JSON.stringify(data)}\n\nReturn JSON only.`;
}
