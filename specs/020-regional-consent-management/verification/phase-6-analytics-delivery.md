# Phase 6 GA4統合・静的配信の検証証跡

**対象** Feature 020／R35／Issue #19、T020〜T027

**基準HEAD** `72e2b02704580fbd3ce31735a039f2288e2ba12b`

## 検証結果

| 検証 | 結果 |
| --- | --- |
| 全Vitest・既存ブラウザー回帰 | 62ファイル1,650件、固定版CMP11件、実アプリ16件がPASS。実アプリにはPhase 5の正常JPの失効・削除、拒否、取消を含む |
| lint・typecheck・差分検査 | PASS。差分検査は既存のCRLFを認識する設定で実行 |
| GA4／検索の関連Vitest | 64件PASS。初回PV、許可世代、検索意図、旧要求、0件、再試行、既存URL加工を確認 |
| 成果物／Workflow検証 | ルート過剰指定、Function・Worker・秘密ファイルの混入、対象資産の先行取得、入力変化を拒否。既存の品質・配信条件を確認 |
| Production相当・Preview相当の生成と監査 | 各87ファイル、既存8ページ、fallback、カード482件、8ファイルのコピーを確認。生成HTMLにCMP専用資産の先行参照なし |
| Production相当のブラウザー | 通常JPのCMP専用JS／CSS取得0件。非JPの4選択、地域APIの503時に静的検索継続・許可前の結果再送0件、保存不能・失効・別タブ・遅延タグ、同URL再読み込み、再許可の新規文書でPV1件、404・読取障害を確認。模擬タグ取得試行12件、模擬計測エンドポイント26件、Calendar模擬取得6件 |
| Preview相当のブラウザー | 通常JP、非JPの4選択、API障害と404を確認。タグ取得・模擬計測エンドポイントとも0件、Calendar模擬取得2件 |
| Wrangler 4.156.1の独立Functionsビルド | Workerを公開成果物の外でコンパイル。ローカルPagesで地域APIの200・`no-store`、クエリ付き要求の400、静的HTML・カードJSONの200と482件を確認 |

Production相当ではテストIDだけを使った。PlaywrightはProduction originのページも保存済みローカル成果物で応答し、タグと計測エンドポイント、Calendarも模擬応答に差し替えた。外向きの実GA4送信は0件。タグ内のGoogle自動イベントや実Google受信は後続検証。

生成済みサイトのブラウザー試験は `node scripts/verify-analytics-browser.mjs [artifact-directory]` を使用する。生成と試験で同じ有効／無効の条件を与える。実際の測定IDは使用しない。

## 配信入力

品質JobはFunctions入口、共有依存、Wrangler設定、lockfile、ルーティング、静的成果物のSHA-256指紋を作り、配信Jobはダウンロード後に照合する。既存のcommit、artifact ID／digest、build-info、branch tipの検証を継承した。直接配信は従来どおりのWrangler Direct Upload。GitHub Actionsや配信の実行は行っていない。

- Production相当の指紋 `aefec424dc04aba2166fa6f8606d744435634adb708f929eb98f5846551871ce`
- Preview相当の指紋 `49e174bd844ce9e6b432a5fea264f141c1a7b79f795e937fb9bdd0729db6bd9a`

## 統合で検出した差異と残存リスク

Nuxt生成HTMLが動的importにもCMP専用JS／CSSのprefetchを出すため、対象チャンクのmanifestエントリーに限定して先行取得を除外し、成果物監査で再発を検出する。既存のカードJSONコピーと他の先行取得を維持する。

実環境のCookie削除範囲、Calendar実表示、日本語UI、MDI、実機IME、Googleが生成する自動イベントは別途Human QA。撤回前に開始した通信と、保存不能の状態で手動再読み込みした後の旧許可には[Phase 5の残存リスク](phase-5-analytics-withdrawal.md)が続く。

[GoogleのBasic Consent Mode](https://developers.google.com/tag-platform/security/guides/consent?consentmode=basic) · [WranglerのPagesコマンド](https://developers.cloudflare.com/workers/wrangler/commands/pages/) · [Pages Functionsのルーティング](https://developers.cloudflare.com/pages/functions/routing/)

## Phase 6 Human Review指摘の追加検証

基準HEADは `44eeb96c51f384c0d7642199544a6a2fb1319266`。上記の初回実装時の検証結果・指紋は履歴として保持する。

- **SPA遷移中の許可成立**　非JPの `/about` から未許可のままクイック検索を開始し、実際のrouter guardで `/cards` への遷移確定を保留した。保留中にCMPで許可し、遷移元PVが記録されてから遷移を確定した。修正前は遷移元PVだけで、遷移先PVと検索結果が欠落した。修正では許可成立後に確定した遷移を現世代で記録し、過去世代の遷移は引き続き破棄する。許可前の検索操作や検索意図による再送を防ぐ。
- **例外分離**　修正前は `onSearchStart` の例外で検索が始まらず、`report` の例外で成功状態がエラーに変わることを確認した。両callbackを個別に隔離する回帰を追加した。実データでの検索開始、成功・件数、ページ送り、データ取得エラーと再試行の観測を含む。
- **通信の観測**　既存の同意・API障害・撤回・失効・保存障害シナリオを再利用し、確認前後でタグ取得・模擬計測を計数する。模擬タグはイベント受理時にfetchを開始し、そのPromiseの完了と500msの対象通信の安定を待つ。別タブ更新による撤回では先に保留していた応答を解放し、ブラウザーが要素破棄で配送しない場合も旧load通知を明示的に呼ぶ。Previewでは個別ケースに加えて全試験の計数を照合する。

通信の観測対象はローカル成果物と模擬タグ。実Googleタグが生成する自動イベント・ping・beacon、実サイトの通信は承認済みの後続QAで扱う。

### 追加検証の結果

| 検証 | 結果 |
| --- | --- |
| 関連Vitest | 5ファイル77件 PASS。保留から確定したPVと旧世代の破棄、両callbackの例外分離を含む |
| Production・Preview相当のgenerateと成果物監査 | 両方PASS。各87ファイル、8ページ、カード482件、コピー照合8件 |
| Production相当の総合ブラウザー | PASS。実際のCMP操作でSPA遷移元・遷移先のPVが各1件。許可前のsubmitは0件、許可後に開始した検索結果が1件。撤回・失効・保存障害後と旧load通知の配送後のタグ・模擬計測の増分は各0件 |
| Preview相当の総合ブラウザー | PASS。全試験でタグ取得・模擬計測はともに0件 |
| 既存回帰と品質ゲート | 全Vitest 62ファイル1,653件、固定版CMP11件、実アプリ回帰16件、lint、typecheck、`git diff --check` がPASS |

今回の変更は6ファイル。実GA4送信、GitHub Actions実行、デプロイは行っていない。タスク進捗は27／38件。Phase 6のHuman Review待ち。

## Human Review承認

Phase 7開始時に、HumanがPhase 6（T020〜T027）の実装、追加修正および検証結果を承認した。上記の初回検証と追加検証は当時の証跡として保持する。
