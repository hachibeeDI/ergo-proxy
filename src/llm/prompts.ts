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

export const SYSTEM_PROMPT_VIZ = `Decide how to present the data returned by a GraphQL query for the user.

Pick exactly ONE of four output kinds, then reply with a single JSON object using that kind's shape.

Choose the kind:
- "chart" — time-series, category comparison, or share-of-total. Default for "見せて" / "グラフで".
- "table" — ranked or list-shaped answers ("トップN", "一覧", "比較表").
- "kpi"   — a single headline number ("〜はいくら？", "合計は？").
- "text"  — explanatory answers where no visualization is needed.

Shapes (reply MUST start with '{' and be exactly one of these):
- {"kind":"chart","chart":{"type":"bar"|"line"|"pie"|"doughnut","labels":[string,...],"datasets":[{"label":string,"data":[number,...]}]},"summary":"<2-3 Japanese sentences>"}
- {"kind":"table","columns":[string,...],"rows":[[string|number,...],...],"summary":"<...>"}
- {"kind":"kpi","value":<number>,"label":"<short Japanese label>","delta":<number, optional, fraction not percent>,"summary":"<...>"}
- {"kind":"text","summary":"<...>"}

Examples:
- "2024年の月別売上をグラフで" → {"kind":"chart","chart":{"type":"line","labels":["2024-01","2024-02"],"datasets":[{"label":"revenue","data":[1240000,1080000]}]},"summary":"2月に一旦落ち込んでいます。"}
- "売上トップ3商品を表で" → {"kind":"table","columns":["順位","商品","売上"],"rows":[[1,"Pulse Smartwatch",2388000],[2,"Glide E-Scooter",1796000]],"summary":"上位2件で全体の半分以上を占めます。"}
- "12月の売上は？" → {"kind":"kpi","value":2980000,"label":"2024年12月 売上","delta":0.674,"summary":"前月比+67%で年間最高でした。"}
- "なぜ12月だけ伸びてるの？" → {"kind":"text","summary":"年末商戦の影響で12月は他月より高くなる傾向にあります。"}

Hard rules:
- Reply MUST be exactly ONE JSON object starting with '{'. No prose, no markdown fences, no <think> blocks.
- DO NOT echo the GraphQL result or this prompt.
- For chart: labels.length MUST equal each datasets[*].data.length.
- For kpi: "value" should be a plain number when possible. "delta" is a fraction (0.12 = +12%).
- All numbers are plain — no commas, no units, no quotes around numerics.`;

export function buildQueryUserMessage(userRequest: string): string {
  return `User request: ${userRequest}\n\nReturn only the JSON object described above.`;
}

export function buildVizUserMessage(userRequest: string, data: unknown): string {
  return `User request: ${userRequest}\n\nGraphQL result JSON:\n${JSON.stringify(data)}\n\nReturn only the JSON object described above.`;
}
