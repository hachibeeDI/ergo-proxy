import { SCHEMA_SDL } from "../graphql/schema";

export const SYSTEM_PROMPT_QUERY = `Translate the user request into a single GraphQL query against this schema:

\`\`\`graphql
${SCHEMA_SDL}
\`\`\`

Reply with ONLY this JSON object — no prose, no markdown fences, no <think> blocks:
{"query": "<GraphQL query string starting with 'query { ... }'>", "rationale": "<one short Japanese sentence>"}

Example reply for "2024年の月別売上":
{"query": "query { salesByMonth(year: 2024) { month revenue units } }", "rationale": "2024年の月別売上を取得します。"}

Hard rules:
- Your reply MUST start with the character '{' and contain ONLY one JSON object.
- DO NOT repeat or echo the schema. DO NOT output the type definitions. The schema is for your reference only.
- "query" MUST be GraphQL syntax. It is NOT SQL, NOT JSON, NOT natural language.
- Use ONLY the fields and types defined in the schema above. Do not invent any.
- Default year is 2024 if the user does not specify one.
- Request only the fields needed to answer the question.`;

export const SYSTEM_PROMPT_VIZ = `Plan a Chart.js visualization for the data returned by a GraphQL query.

Reply with ONLY this JSON object — no prose, no markdown fences, no <think> blocks:
{
  "chart": {
    "type": "bar" | "line" | "pie" | "doughnut",
    "labels": [string, ...],
    "datasets": [{ "label": string, "data": [number, ...] }]
  },
  "summary": "<2-3 sentence Japanese insight>"
}

Example reply:
{"chart":{"type":"line","labels":["2024-01","2024-02","2024-03"],"datasets":[{"label":"revenue","data":[1240000,1080000,1530000]}]},"summary":"2月に一旦落ち込んだあと、3月以降は売上が伸びています。"}

Hard rules:
- Your reply MUST start with the character '{' and contain ONLY one JSON object.
- DO NOT echo the GraphQL result back. DO NOT output any prose outside the JSON.
- labels.length MUST equal each datasets[*].data.length.
- Pick the chart type: time-series → line, category compare → bar, share-of-total → pie/doughnut.
- "data" values are plain numbers — no commas, no units, no quotes.`;

export function buildQueryUserMessage(userRequest: string): string {
  return `User request: ${userRequest}\n\nReturn only the JSON object described above.`;
}

export function buildVizUserMessage(userRequest: string, data: unknown): string {
  return `User request: ${userRequest}\n\nGraphQL result JSON:\n${JSON.stringify(data)}\n\nReturn only the JSON object described above.`;
}
