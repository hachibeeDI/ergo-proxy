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

export const SYSTEM_PROMPT_TRANSFORM = `Decide what aggregation or reshape to apply to the GraphQL result before visualization.

The input is an object whose keys are GraphQL field names and whose values are arrays of rows. Pick one key as "source" and list ops to run in order.

Available ops:
- {"op":"filter","field":"<f>","equals":<value>}                   keep rows where field === value
- {"op":"filter","field":"<f>","in":[<value>,...]}                 keep rows where field is in the list
- {"op":"filter","field":"<f>","gte":<n>} or "lte":<n>             numeric range
- {"op":"sort","by":"<f>","order":"asc"|"desc"}
- {"op":"limit","n":<int>}
- {"op":"addField","name":"<new>","from":"<existing>","derive":"halfYear"|"quarter"|"yearMonth"}
    halfYear: "2024-01".."2024-06" → "H1", "2024-07".."2024-12" → "H2"
    quarter:  "2024-01" → "Q1", "2024-04" → "Q2", ...
- {"op":"groupBy","keys":["<f>"],"aggregations":[{"field":"<f>","agg":"sum"|"avg"|"count"|"min"|"max","as":"<rename>"}]}
- {"op":"reduce","aggregations":[{"field":"<f>","agg":"sum"|...,"as":"<rename>"}]}   global reduction → single-row array

Reply with ONLY this JSON (no prose, no fences, no <think> blocks):
{"source":"<key in the input object>","ops":[<op>,...],"rationale":"<one short Japanese sentence>"}

If the data already answers the question, reply with empty ops:
{"source":"salesByMonth","ops":[],"rationale":"そのまま月次データを使います。"}

Examples:

User: "上半期と下半期で売上を比較したい"
Input: {"salesByMonth":[{"month":"2024-01","revenue":1240000,"units":320}, ...]}
Reply:
{"source":"salesByMonth","ops":[{"op":"addField","name":"half","from":"month","derive":"halfYear"},{"op":"groupBy","keys":["half"],"aggregations":[{"field":"revenue","agg":"sum","as":"revenue"}]}],"rationale":"月を上半期・下半期にまとめて売上を集計します。"}

User: "売上トップ3商品を表で"
Input: {"topProducts":[{"id":"p1","name":"...","price":24800,"stock":120},...]}
Reply:
{"source":"topProducts","ops":[{"op":"limit","n":3}],"rationale":"上位3件のみに絞ります。"}

User: "年間売上の合計は？"
Input: {"salesByMonth":[...]}
Reply:
{"source":"salesByMonth","ops":[{"op":"reduce","aggregations":[{"field":"revenue","agg":"sum","as":"total"}]}],"rationale":"年間売上を合計します。"}

Hard rules:
- Reply MUST be exactly one JSON object starting with '{'.
- "source" MUST be a key present in the input object.
- "field" / "from" / "by" must reference a column on the input rows or a previously-added field.
- DO NOT echo the input data or this prompt.`;

export function buildQueryUserMessage(userRequest: string): string {
  return `User request: ${userRequest}\n\nReturn only the JSON object described above.`;
}

export function buildVizUserMessage(userRequest: string, data: unknown): string {
  return `User request: ${userRequest}\n\nGraphQL result JSON:\n${JSON.stringify(data)}\n\nReturn only the JSON object described above.`;
}

export function buildTransformUserMessage(userRequest: string, data: unknown): string {
  return `User request: ${userRequest}\n\nGraphQL result JSON:\n${JSON.stringify(data)}\n\nReturn only the JSON object described above.`;
}
