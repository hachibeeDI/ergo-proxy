# Ergo Proxy

ブラウザ完結型の **Text → LLM → GraphQL → Transform → Visualization** パイプライン。
質問を入力すると、ブラウザ内で動く Qwen3.5 が「GraphQL クエリ生成」「集計プラン生成」「可視化プラン生成」の 3 段を順にこなし、用途に応じて chart / table / kpi / text のいずれかで結果を表示します。サーバー送信は一切なく、推論もデータも全てクライアント側で完結します。

## 仕組み

```
📝 テキスト入力
     │
     ▼
🧠 LLM (planQuery)            ── スキーマを渡してクエリ生成
     │
     ▼
🔎 GraphQL クエリ
     │
     ▼
📦 graphql-js (インメモリのモックデータ)
     │
     ▼
🧠 LLM (planTransform)        ── filter / sort / groupBy / addField (halfYear, quarter, ...) / reduce の DSL を生成 (データは見せない、planQuery が skipTransform=true を返したときはバイパス)
     │
     ▼
🛠 applyTransform              ── クライアント側で DSL を適用
     │
     ▼
🧠 LLM (planVisualization)    ── kind と参照フィールド名のみ出力 (データは見せない)
     │
     ▼
🛠 materializeViz              ── spec + transformed data → 確定的に labels / values を埋める
     │
     ▼
📊 出力 (Chart.js / table / kpi / text)
```

LLM 推論は専用の Web Worker (`src/llm/worker.ts`) で実行されるためメインスレッドをブロックしません。WebGPU 必須なので、対応ブラウザ (Chrome / Edge など) で実行してください。

## 主要ファイル

| パス | 役割 |
| --- | --- |
| `src/main.ts` | Svelte アプリのマウントポイント |
| `src/App.svelte` | 状態管理とパイプラインのオーケストレーション (runes ベース) |
| `src/llm/client.ts` | WebLLM エンジンのロード、planQuery / planTransform / planVisualization、ストリーミング、キャッシュ操作 |
| `src/llm/prompts.ts` | 各ステージのシステムプロンプト (JSON のみを返すよう厳格化) |
| `src/llm/transform.ts` | 集計 DSL の型定義と `applyTransform` ランタイム |
| `src/llm/worker.ts` | WebLLM 推論用 Web Worker |
| `src/graphql/schema.ts` | LLM に渡す GraphQL スキーマ (SDL) |
| `src/graphql/server.ts` | graphql-js によるインメモリリゾルバ + ダミーデータ |
| `src/chart.ts` | Chart.js のセットアップとレンダリング (`renderChart`) |
| `src/lib/Controls.svelte` | モデル選択 / モデルロード |
| `src/lib/InputBar.svelte` | 質問入力 / 送信。CacheStatus の直下に配置 |
| `src/lib/CacheStatus.svelte` | モデル重みのキャッシュ状況表示と削除ボタン |
| `src/lib/Messages.svelte` | 会話ログ。ストリーミング中はカーソルを点滅表示 |
| `src/lib/OutputCard.svelte` | `viz.kind` で ChartCard / TableCard / KpiCard / text に dispatch |
| `src/lib/ChartCard.svelte` | Chart.js (bar / line / pie / doughnut) |
| `src/lib/TableCard.svelte` | sticky header + 数値右寄せの表 |
| `src/lib/KpiCard.svelte` | ヘッドライン数値 + 任意の delta 表示 |

## GraphQL スキーマ

LLM はこのスキーマだけを根拠にクエリを組み立てます。

```graphql
type Query {
  products(category: String, limit: Int = 10): [Product!]!
  topProducts(by: String = "revenue", limit: Int = 5): [Product!]!
  salesByMonth(year: Int!): [SalesByMonth!]!
  salesByCategory(year: Int!): [SalesByCategory!]!
  salesByRegion(year: Int!): [SalesByRegion!]!
  salesByMonthAcrossYears(years: [Int!]!): [MonthSalesAcrossYears!]!
  salesByCategoryAcrossYears(years: [Int!]!): [CategorySalesAcrossYears!]!
  salesByRegionAcrossYears(years: [Int!]!): [RegionSalesAcrossYears!]!
}
```

`*AcrossYears` 系は複数年比較用のリゾルバで、各行に `year` フィールドが付いた flat な配列を返します (例: `[{year, category, revenue}, ...]`)。「2023 と 2024 のカテゴリ別」のような cross-year 質問は LLM 側で field alias を組み立てる必要がなくなり、resolver 側で確定的に処理されます。

データは 2023 / 2024 / 2025 (完全な 12 ヶ月分) と 2026 (1〜4 月の部分データ) を用意。年を指定しないと LLM プロンプト側で 2025 がデフォルトになり、「今年」→ 2026 / 「去年」→ 2025 / 「一昨年」→ 2024 にマッピングされます。

## 集計 DSL (planTransform)

`runQuery` の戻りをそのまま可視化に渡すのではなく、間に LLM が組み立てる小さな DSL を 1 段挟みます。`src/llm/transform.ts` で型と `applyTransform` ランタイムを定義しており、eval は使わず純粋関数のみで合成されます。

オペレーション一覧:

| op | 説明 |
| --- | --- |
| `filter` | `equals` / `in` / `gte` / `lte` で行を絞り込み |
| `sort` | フィールドで昇順/降順ソート |
| `limit` | 先頭 N 件のみ残す |
| `addField` | 既存フィールドから派生フィールドを生成 (`derive: halfYear \| quarter \| yearMonth`) |
| `groupBy` | キーごとに集約 (`sum` / `avg` / `count` / `min` / `max`) |
| `reduce` | グループ化なしで全体集約 → 1 行配列 |

例: 「上半期と下半期で売上を比較したい」

```json
{
  "source": "salesByMonth",
  "ops": [
    { "op": "addField", "name": "half", "from": "month", "derive": "halfYear" },
    { "op": "groupBy", "keys": ["half"], "aggregations": [
      { "field": "revenue", "agg": "sum", "as": "revenue" }
    ] }
  ],
  "rationale": "月を上半期・下半期にまとめて売上を集計します。"
}
```

ops が空配列のときは素通しなので、追加集計が不要な質問にも対応できます。

## 出力形式 (planVisualization)

可視化プランはタグ付きユニオンになっており、LLM が質問のニュアンスから kind を選びます。LLM はデータを見ず、フィールド名と表示設定だけを `VizSpec` として返します。実際の labels / values は、クライアント側の `materializeViz` が変換後データから引き出して `VizPlan` を組み立てます (`src/llm/client.ts`)。

| `kind` | LLM が返す主なフィールド | レンダラ | 想定用途 |
| --- | --- | --- | --- |
| `chart` | `chartType`, `source`, `labelField`, `valueFields[]` | `ChartCard` (Chart.js) | 時系列・カテゴリ比較・構成比 |
| `table` | `source`, `columns[]`, `columnLabels[]?` | `TableCard` | ランキング / 一覧 |
| `kpi` | `source`, `valueField`, `label`, `deltaField?` | `KpiCard` | 単一の見出し数値 |
| `text` | `summary` のみ | テキストカード | 可視化不要の説明・解釈 |

データ値は LLM のプロンプトに一切載らないため、コンテキスト消費は (ユーザー質問 + 生成済 GraphQL クエリ + 集計プラン JSON) でほぼ一定です。

## モデル

`src/llm/client.ts` の `MODELS` で定義しています。Qwen3.5 ファミリーから複数候補を用意しています。

- `Qwen3.5-2B-q4f16_1-MLC` — Qwen3.5 2B (デフォルト、JSON 出力安定)
- `Qwen3.5-0.8B-q4f16_1-MLC` — Qwen3.5 0.8B (最軽量、ロード高速)
- `Qwen3.5-0.8B-q4f32_1-MLC` — Qwen3.5 0.8B (q4f32 スケール、若干重め)

その他のメモ:

- 初回ロード時に WebLLM が重みをダウンロード・キャッシュします (Cache Storage、数百MB〜1.5GB)。一度ロードしたモデルはモデル ID 単位でキャッシュされ、UI のキャッシュ状態表示から削除できます (`src/lib/CacheStatus.svelte`)。
- `temperature: 0.1` / `max_tokens: 1024` で JSON 安定性重視。
- Qwen3 ファミリーの thinking モードは `extra_body.enable_thinking: false` で無効化しています。`max_tokens` を思考に食われて JSON が出ないのを防ぐため。
- 戻りからは ```json``` フェンスや `<think>...</think>` ブロック (未閉じ含む) を `extractJson` で剥がし、`{"` を起点に括弧バランスを取ってオブジェクトを切り出してパースします。SDL の `{` は `{"` で始まらないため自動的にスキップされる作りです。
- プロンプトは各ステージで具体例を 1 つずつ与え、kind 選択や DSL 構成の手がかりを明示しています (`src/llm/prompts.ts`)。
- `planQuery` / `planTransform` / `planVisualization` は `chat.completions.create({ stream: true })` でストリーミングし、生成中のトークンを会話ログに直接流して体感レイテンシを抑えています。

## 開発

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm run build
npm run preview
```

`vite.config.ts` で COOP/COEP ヘッダを付けているのは WebLLM (SharedArrayBuffer) のため。

## 使い方

1. ブラウザで開いて、必要に応じて使うモデルを選び「モデルをロード」を押す (初回はダウンロード待ち、2 回目以降は Cache Storage から即時)。
2. ロード完了後、入力欄から日本語/英語で質問して `Enter` または「送信」。会話ログに `planQuery` → GraphQL の戻り → `planTransform` → 集計後の戻り → `planVisualization` の順で生成中トークンがストリーミング表示され、最終的に右側カードに結果が描画される。
3. 質問例:
   - **chart**: 「2024年の月別売上をグラフで」「カテゴリ別の売上構成を円グラフで」
   - **table**: 「売上トップ3の商品を表で」「地域別売上を一覧で」
   - **kpi**: 「12月の売上は？」「年間売上の合計は？」
   - **transform を伴うもの**: 「上半期と下半期で売上を比較して」「四半期ごとの売上推移を見せて」

## 制限事項

- WebGPU 非対応ブラウザでは WebLLM の初期化に失敗する。
- 0.8B モデルはロードと推論が速い反面、JSON 形式や DSL の制約から外れやすい (例: 円グラフ指定でも line を返す、ops の field 名を間違える)。安定動作には 2B 推奨。
- 集計 DSL は意図的に小さく抑えており、任意式の評価や複数ソースの join は行いません。`derive` も `halfYear` / `quarter` / `yearMonth` の 3 種のみ。
- パイプラインを 3 段化したため LLM 呼び出しは 1 リクエストあたり 3 回。実時間の総計はモデルとマシンスペックに依存します (ストリーミングで体感は緩和)。
- データは `src/graphql/server.ts` にハードコードされたサンプルのみ。
