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
🧠 LLM (planQuery)            ── スキーマを渡してクエリ生成
     │
     ▼
🔎 GraphQL クエリ
     │
     ▼
📦 graphql-js (インメモリのモックデータ)
     │
     ▼
🧠 LLM (planTransform)        ── filter / sort / groupBy / addField (halfYear, quarter, ...) / reduce の DSL を生成
     │
     ▼
🛠 applyTransform              ── クライアント側で DSL を適用
     │
     ▼
🧠 LLM (planVisualization)    ── kind: chart | table | kpi | text を選択
     │
     ▼
📊 出力 (Chart.js / table / kpi / text)
```

LLM 推論は専用の Web Worker (`src/llm/worker.ts`) で実行されるためメインスレッドをブロックしません。WebGPU 必須なので、対応ブラウザ (Chrome / Edge など) で実行してください。

## 主要ファイル

| パス | 役割 |
| --- | --- |
| `src/main.ts` | UI イベントとパイプラインのオーケストレーション |
| `src/speech.ts` | Web Speech API の薄いラッパー (デフォルト `ja-JP`) |
| `src/llm/client.ts` | WebLLM エンジンのロード、planQuery / planTransform / planVisualization |
| `src/llm/prompts.ts` | 各ステージのシステムプロンプト (JSON のみを返すよう厳格化) |
| `src/llm/transform.ts` | 集計 DSL の型定義と `applyTransform` ランタイム |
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

`src/llm/client.ts` の `MODELS` で定義しています。Qwen3.5 ファミリーから複数候補を用意しています。

- `Qwen3.5-2B-q4f16_1-MLC` — Qwen3.5 2B (デフォルト、JSON 出力安定)
- `Qwen3.5-0.8B-q4f16_1-MLC` — Qwen3.5 0.8B (最軽量、ロード高速)
- `Qwen3.5-0.8B-q4f32_1-MLC` — Qwen3.5 0.8B (q4f32 スケール、若干重め)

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

## memo:
  同意です、面白い結果になっていると思います。

    特に B (タグ付きユニオン) が想像以上に機能していて、2B モデルでも chart / table / kpi / text を質問のニュアンスから選び分けできているのが良い兆候です。直近のログでも「ランキングを作って」→
    topProducts を引いて並べる、「円グラフで」→ ちゃんと pie を選ぶ、という挙動が確認できています。プロンプトに各 kind の例を 1
    つずつ載せるだけで分岐できているのは、技術検証としてはかなりポジティブな結果だと思います。

    レイテンシのトレードオフは正直で、要因を分解するとこんな感じです:

    - 2 段 LLM 呼び出し が直列 — planQuery と planVisualization の合計トークン生成時間
    - WebGPU 上の 2B モデル — マシンスペック依存で 1 推論あたり数秒〜十数秒
    - GraphQL 実行は無視できる (インメモリなので µs オーダー)

    つまり体感の遅さはほぼ全部 LLM 推論で、ここを縮める打ち手はだいたい次の方向です:

    1. ストリーミング表示 — chat.completions.create({ stream: true }) で生成中の文字を会話ログに流す。実時間は変わらないけど「動いてる感」は段違いになる。
    2. C (3 段化) の逆方向で 1 段に集約 — 「クエリ + 可視化計画を一発で出させる」プロンプト。精度とのトレードオフだけど 2 倍速くなる。
    3. モデルをさらに軽く — 0.6B / 0.8B にしてプロンプトを切り詰める。今の prompts は強めに書いてあるので軽量モデルでもいけるかも。

    「面白さを残しつつ体感を改善する」方針なら、(1) のストリーミング が最も費用対効果が高そうに見えます。実装も for await (const chunk of reply) で済むので軽い。

    C の 3 段化も「面白い結果」を更に攻めるなら自然な次の一手で、planTransform
    を挟めば「上半期と下半期で比較」「前年同月比」みたいな質問に対応できる余地が広がります。レイテンシは増えるけど、その分得られる表現力との相談ですね。