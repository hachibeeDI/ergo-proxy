# Ergo Proxy

ブラウザ完結型の **Voice → LLM → GraphQL → Chart** パイプライン。
マイクで話しかけると、ブラウザ内で動く Gemma 2 (2B) が GraphQL クエリと可視化プランを組み立て、Chart.js でグラフを描画します。サーバー送信は一切なく、推論もデータも全てクライアント側で完結します。

## 仕組み

```
🎙 音声 (Web Speech API)
     │
     ▼
📝 テキスト
     │
     ▼
🧠 Gemma 2 2B (WebLLM / WebGPU)  ── SCHEMA を渡してクエリ生成
     │
     ▼
🔎 GraphQL クエリ
     │
     ▼
📦 graphql-js (インメモリのモックデータ)
     │
     ▼
🧠 Gemma 2 2B  ── 結果から可視化プランを生成
     │
     ▼
📊 Chart.js (bar / line / pie / doughnut)
```

LLM 推論は専用の Web Worker (`src/llm/worker.ts`) で実行されるためメインスレッドをブロックしません。WebGPU 必須なので、対応ブラウザ (Chrome / Edge など) で実行してください。

## 主要ファイル

| パス | 役割 |
| --- | --- |
| `src/main.ts` | UI イベントとパイプラインのオーケストレーション |
| `src/speech.ts` | Web Speech API の薄いラッパー (デフォルト `ja-JP`) |
| `src/llm/client.ts` | WebLLM エンジンのロード、クエリ/可視化プラン生成 |
| `src/llm/prompts.ts` | システムプロンプト (JSON のみを返すよう厳格化) |
| `src/llm/worker.ts` | WebLLM 推論用 Web Worker |
| `src/graphql/schema.ts` | LLM に渡す GraphQL スキーマ (SDL) |
| `src/graphql/server.ts` | graphql-js によるインメモリリゾルバ + ダミーデータ |
| `src/chart.ts` | Chart.js のセットアップとレンダリング |

## GraphQL スキーマ

LLM はこのスキーマだけを根拠にクエリを組み立てます。

```graphql
type Query {
  products(category: String, limit: Int = 10): [Product!]!
  topProducts(by: String = "revenue", limit: Int = 5): [Product!]!
  salesByMonth(year: Int!): [SalesByMonth!]!
  salesByCategory(year: Int!): [SalesByCategory!]!
  salesByRegion(year: Int!): [SalesByRegion!]!
}
```

データは 2024 年の売上ダミーのみ。年を指定しないと LLM プロンプト側で 2024 がデフォルトになります。

## モデル

`src/llm/client.ts` の `MODELS` で定義しています。現状は Qwen3.5 2B のみをターゲットにしています。

- `Qwen3.5-2B-q4f16_1-MLC` — Qwen3.5 2B (デフォルト)

その他のメモ:

- 初回ロード時に WebLLM が重みをダウンロード・キャッシュします (数百MB〜)。一度ロードしたモデルはモデル ID 単位でキャッシュされます。
- `temperature: 0.1` / `max_tokens: 1024` で JSON 安定性重視。
- 戻りからは ```json``` フェンスや `<think>...</think>` ブロックを `extractJson` で剥がしてからパースしています。
- プロンプトは GraphQL 構文を明示し、具体例 (`query { salesByMonth(year: 2024) { ... } }`) を 1 つ与える形に揃えています (`src/llm/prompts.ts`)。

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

1. ブラウザで開いて「モデルをロード」を押す (初回はダウンロード待ち)。
2. ロード完了後、`🎙 話す` か入力欄から日本語/英語で質問する。
   - 例: 「2024年の月別売上をグラフで」「カテゴリ別の売上構成は？」「東京・大阪・名古屋の売上を比較して」
3. 会話ログに、生成された GraphQL クエリ・GraphQL の戻り・LLM のサマリが順に表示され、グラフが描画される。

## 制限事項

- 音声認識は Web Speech API 依存 (Chrome 系推奨)。
- WebGPU 非対応ブラウザでは WebLLM の初期化に失敗する。
- Gemma 2 2B はサイズが小さいため、複雑なクエリでは JSON フォーマットを崩すことがある (その場合はエラー表示が出る)。
- データは `src/graphql/server.ts` にハードコードされたサンプルのみ。
