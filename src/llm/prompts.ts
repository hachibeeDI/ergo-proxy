import { SCHEMA_SDL } from "../graphql/schema";

export const SYSTEM_PROMPT_QUERY = `Translate the user request into a single GraphQL query against this schema:

\`\`\`graphql
${SCHEMA_SDL}
\`\`\`

Reply with ONLY this JSON object — no prose, no markdown fences, no <think> blocks:
{"query": "<GraphQL query string starting with 'query { ... }'>", "rationale": "<one short Japanese sentence>", "skipTransform": <true|false>}

skipTransform: set true ONLY when the GraphQL query alone returns rows that already answer the question (no aggregation, derivation, sort, filter, or reduce needed downstream). Set false when downstream transformations like reduce / groupBy / addField / filter are required. When unsure, return false.

Examples:

User: "2025年の月別売上"
Reply: {"query": "query { salesByMonth(year: 2025) { month revenue units } }", "rationale": "2025年の月別売上を取得します。", "skipTransform": true}

User: "2023 と 2024 のカテゴリ別売上を比較したい"
Reply: {"query": "query { salesByCategoryAcrossYears(years: [2023, 2024]) { year category revenue } }", "rationale": "複数年比較のためAcrossYearsを使用します。", "skipTransform": true}

User: "売上トップ3商品"
Reply: {"query": "query { topProducts(by: \"revenue\", limit: 3) { id name category price } }", "rationale": "上位3件をresolverで取得します。", "skipTransform": true}

User: "上半期と下半期で売上を比較したい"
Reply: {"query": "query { salesByMonth(year: 2025) { month revenue } }", "rationale": "月次売上を取得し後段で半期に集計します。", "skipTransform": false}

User: "年間売上の合計は？"
Reply: {"query": "query { salesByMonth(year: 2025) { revenue } }", "rationale": "月次売上を合計するため取得します。", "skipTransform": false}

Hard rules:
- Your reply MUST start with the character '{' and contain ONLY one JSON object.
- DO NOT repeat or echo the schema. DO NOT output the type definitions. The schema is for your reference only.
- "query" MUST be GraphQL syntax. It is NOT SQL, NOT JSON, NOT natural language.
- Use ONLY the fields and types defined in the schema above. Do not invent any.
- Available years: 2023, 2024, 2025 (complete) and 2026 (partial: Jan-Apr only since the current date is 2026-04). Default year is 2025 when unspecified. Map "今年" to 2026, "去年" to 2025, "一昨年" to 2024.
- When the user asks about MULTIPLE years (e.g. "2023と2024", "去年と一昨年", "年別の比較"), use the *AcrossYears variants. They take "years: [Int!]!" and return rows that include a year column.
- "topProducts" returns Product rows and has NO year argument; do NOT use it for year-scoped or category-scoped questions. Use salesByCategory / salesByCategoryAcrossYears for category breakdowns and salesByRegion / salesByRegionAcrossYears for regional breakdowns.
- Request only the fields needed to answer the question.`;

export const SYSTEM_PROMPT_TRANSFORM = `Decide what aggregation or reshape to apply before visualization. You DO NOT see the data values; reason from the user request and the GraphQL query that was generated.

Schema (for field names and types):

\`\`\`graphql
${SCHEMA_SDL}
\`\`\`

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
{"source":"<top-level field of the GraphQL query>","ops":[<op>,...],"rationale":"<one short Japanese sentence>"}

If the data already answers the question, reply with empty ops:
{"source":"salesByMonth","ops":[],"rationale":"そのまま月次データを使います。"}

Examples:

User: "上半期と下半期で売上を比較したい"
GraphQL query: query { salesByMonth(year: 2024) { month revenue units } }
Reply:
{"source":"salesByMonth","ops":[{"op":"addField","name":"half","from":"month","derive":"halfYear"},{"op":"groupBy","keys":["half"],"aggregations":[{"field":"revenue","agg":"sum","as":"revenue"}]}],"rationale":"月を上半期・下半期にまとめて売上を集計します。"}

User: "売上トップ3商品を表で"
GraphQL query: query { topProducts(by: "revenue", limit: 5) { id name category price stock } }
Reply:
{"source":"topProducts","ops":[{"op":"limit","n":3}],"rationale":"上位3件のみに絞ります。"}

User: "年間売上の合計は？"
GraphQL query: query { salesByMonth(year: 2024) { revenue } }
Reply:
{"source":"salesByMonth","ops":[{"op":"reduce","aggregations":[{"field":"revenue","agg":"sum","as":"total"}]}],"rationale":"年間売上を合計します。"}

User: "2023 と 2024 のカテゴリ別売上を比較したい"
GraphQL query: query { salesByCategoryAcrossYears(years: [2023, 2024]) { year category revenue } }
Reply:
{"source":"salesByCategoryAcrossYears","ops":[],"rationale":"そのまま年×カテゴリの行を表示します。"}

Hard rules:
- Reply MUST be exactly one JSON object starting with '{'.
- "source" MUST be the top-level Query field used in the GraphQL query.
- "field" / "from" / "by" must be a column name selected by the GraphQL query, or a name introduced earlier in this ops list (addField name, groupBy aggregations.as, reduce aggregations.as).
- DO NOT reference any data values; act on field names only.`;

export const SYSTEM_PROMPT_VIZ = `Decide how to display the data. You DO NOT see the data; only its shape — the GraphQL query and the transform plan tell you which fields will be available.

Pick one of four output kinds. Reply with a single JSON object using that kind's spec. NO concrete labels or numeric values — only field names and chart settings.

Spec per kind:
- {"kind":"chart","chartType":"bar"|"line"|"pie"|"doughnut","source":"<top-level field>","labelField":"<field used as labels>","valueFields":["<numeric field>",...],"summary":"<2-3 Japanese sentences>"}
- {"kind":"table","source":"<top-level field>","columns":["<field>",...],"columnLabels":["<Japanese label>",...],"summary":"<...>"}
- {"kind":"kpi","source":"<top-level field, single-row after transform>","valueField":"<numeric field>","label":"<Japanese label>","deltaField":"<optional fraction field>","summary":"<...>"}
- {"kind":"text","summary":"<...>"}

Examples:

User: "2024年の月別売上をグラフで"
GraphQL query: query { salesByMonth(year: 2024) { month revenue units } }
Transform plan: {"source":"salesByMonth","ops":[]}
Reply:
{"kind":"chart","chartType":"line","source":"salesByMonth","labelField":"month","valueFields":["revenue"],"summary":"2024年の月別売上の推移を折れ線で示します。"}

User: "売上トップ3商品を表で"
GraphQL query: query { topProducts(by: "revenue", limit: 5) { name category price } }
Transform plan: {"source":"topProducts","ops":[{"op":"limit","n":3}]}
Reply:
{"kind":"table","source":"topProducts","columns":["name","category","price"],"columnLabels":["商品名","カテゴリ","価格"],"summary":"売上トップ3商品を一覧で表示します。"}

User: "年間売上の合計は？"
GraphQL query: query { salesByMonth(year: 2024) { revenue } }
Transform plan: {"source":"salesByMonth","ops":[{"op":"reduce","aggregations":[{"field":"revenue","agg":"sum","as":"total"}]}]}
Reply:
{"kind":"kpi","source":"salesByMonth","valueField":"total","label":"2024年 売上合計","summary":"年間の総売上を表示します。"}

User: "2023 と 2024 のカテゴリ別売上を比較したい"
GraphQL query: query { salesByCategoryAcrossYears(years: [2023, 2024]) { year category revenue } }
Transform plan: {"source":"salesByCategoryAcrossYears","ops":[]}
Reply:
{"kind":"table","source":"salesByCategoryAcrossYears","columns":["year","category","revenue"],"columnLabels":["年","カテゴリ","売上"],"summary":"2023年と2024年のカテゴリ別売上を年×カテゴリで一覧化します。"}

User: "なぜ12月だけ伸びてるの？"
Reply:
{"kind":"text","summary":"年末商戦の影響で12月は他月より高くなる傾向があります。"}

Hard rules:
- Reply MUST be exactly one JSON object starting with '{'.
- DO NOT include literal labels (e.g. ["2024-01",...]) or data arrays. Only field names.
- Field names MUST come from the GraphQL query's selection set OR from transform-introduced names (addField name / groupBy keys & aggregations.as / reduce aggregations.as). Do not invent fields.
- For chart: each entry of "valueFields" must be a numeric field on the post-transform rows.
- For kpi: "source" should resolve to a single-row array (a reduce/limit-1/filter result).`;

export function buildQueryUserMessage(userRequest: string): string {
  return `User request: ${userRequest}\n\nReturn only the JSON object described above.`;
}

export function buildTransformUserMessage(userRequest: string, queryString: string): string {
  return `User request: ${userRequest}\n\nGraphQL query:\n${queryString}\n\nReturn only the JSON object described above.`;
}

export function buildVizUserMessage(
  userRequest: string,
  queryString: string,
  transformPlanJson: string,
): string {
  return `User request: ${userRequest}\n\nGraphQL query:\n${queryString}\n\nTransform plan:\n${transformPlanJson}\n\nReturn only the JSON object described above.`;
}
