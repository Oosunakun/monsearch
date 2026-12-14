# GA4計測の設定・確認

## 計測契約

gtag.jsはクライアントのanalyticsプラグインが読み込む。計測処理の例外は検索へ伝播させない。公開検索URL、検索結果、件数、ページ送り、履歴、再試行は計測の成否に依存しない。

| イベント | 記録条件 |
| --- | --- |
| `page_view` | 許可確定時の現在画面に初回1件。以降は許可中に確定したSPA画面遷移ごとに1件 |
| `search_submit` | 許可中の簡易／詳細検索ごとに1件。同一URLへの再検索を含む |
| `search_results` | 許可中に開始した現リクエストが有効な許可世代で成功したときに1件。許可中は直リンク・履歴復帰の検索も対象。 `search_mode`、`result_count`（全件数）、`zero_results`（0/1）、検索結果URLを送る |

固定 `page_title` は「モンさーち！｜モンコレカード検索サイト」。直リンクは `direct`、履歴復帰は `history`、その他は `other`。ページ送り・sort・表示件数・refreshは新しい結果イベントにしない。失敗・古い応答は記録せず、現在の許可世代で再試行が初めて成功した場合に記録する。訪問単位の重複抑止は、Googleへの到達回数まで保証するものではない。

## 有効化条件

`runtimeConfig.public.analytics` は既定で無効・IDなし。次の環境条件とアクセス解析目的の実効許可をすべて満たした場合にタグを取得する。

| 環境変数 | 条件 |
|---|---|
| `NUXT_PUBLIC_ANALYTICS_ENABLED` | `true` |
| `NUXT_PUBLIC_ANALYTICS_MEASUREMENT_ID` | 有効な `G-` 形式の測定ID |
| `NUXT_PUBLIC_ANALYTICS_ALLOWED_ORIGIN` | `https://monsearch.gifumoko.net` |
| `NUXT_PUBLIC_ANALYTICS_ENVIRONMENT` | `production` |
| ブラウザー | dev build以外で、現在originが許可originと一致 |

元Repository `Oosunakun/monsearch` の `main` pushに対応するGitHub Actionsだけが Repository Variablesの `GA4_ENABLED=true` と `GA4_MEASUREMENT_ID` を使用する。未登録時、Preview（develop）、Local、通常CI、PR、Forkでは実GA4送信を無効とする。CMPは環境を問わず同じ2カテゴリを提供し、Calendarは独立した実効許可に従う。

**実測定IDの入力先はGitHub Repository Variablesのみ。Repository・ローカルファイル（`.env` を含む）には保存しない。** 測定IDは配信されたJSから閲覧可能で、API token等の認証情報と区別する。公開IDを用いた第三者の送信はこの仕組みの範囲外。

静的artifactに設定を埋め込むため、Variablesの変更を配信へ反映するには再生成・監査・Direct Uploadが必要。実配信と外部設定は権限を持つ担当者が承認後に行う。

## 地域・同意・撤回

- ページ起動時に1文書につき1回、同一originの `/api/consent-region` を取得してSPA遷移で共有する。要求は `no-store`、 `no-referrer` とし、元ページのURL・検索クエリは渡さない。Cloudflare側の国コードを `jp`、`non_jp`、`unknown` に縮約する。タイムアウト・不正応答・API障害・APIのないホスティングは `unknown` として扱う。
- 判定・保存値・CMPの準備が必要な間は対象通信を保留する。通常JPは同意UIを表示せず、有効な保存済み拒否は目的別に適用する。非JP・不明は有効な選択を復元し、未選択・失効・revision不一致では再同意まで対象通信を保留する。保存値の破損・読取不能時はJPでも通信を保留し、設定の再試行を案内する。
- CookieConsentはアクセス解析とCalendarを別の選択肢として、単一のブラウザー保存レコード（localStorage）に保存する。許可・拒否とも共通期限182日。閲覧と無変更保存では延長せず、変更を明示保存すると共通期限を更新できる。重要な目的・送信先変更時は、共通revisionの変更で必要な再同意を扱う。GA4側のデータ保持14か月は別の設定。
- Basic Consent Modeでは許可前にタグを取得せず、許可前の閲覧と検索を蓄積・再送しない。タグの初期化は、同意パラメーター4項目の既定値を `denied`、 `analytics_storage` のみ `granted` へ更新、 `js`、 `config` の順。 `ad_storage`、 `ad_user_data`、 `ad_personalization` は `denied`、 `send_page_view:false` として手動PVに統一する。
- 撤回・許可喪失で新規送信を停止し、旧世代の待機コマンドと遅延ロード通知を無効にする。停止経路から同意pingを開始しない。管理可能な `_ga` と現ストリームの `_ga_<suffix>` を対象にCookie削除を試みる。退役したタグは同一文書で再利用せず、再許可後の計測再開には新しい文書が必要。正常JPで期限切れだけを理由に強制再読み込みしない。
- 明示的なGA4撤回後、有効な拒否をブラウザーの永続レコードで確認し、次の文書でも拒否が適用されるときだけ、他目的の選択、現在URLのquery・hashを維持して再読み込みする。正常JPではレコードを削除しただけだと既定許可に戻り得る。保存・確認不能時は当該文書で拒否を維持し、案内を表示して自動再読み込みを抑止する。保存不能のまま利用者が手動で再読み込みした場合、旧許可が適用され得る。撤回前に開始済みの要求は取り消せない。

Aboutの「アクセス解析とプライバシー」では日本語の基本説明を常時表示する。ブラウザーの第1優先言語が日本語以外の場合だけ英語版の折りたたみを表示し、英語版で地域別同意、選択の保存期間182日、共通設定からの変更を案内する。その他の外部通信は日英ともフォント・アイコン等の一般的な説明とする。Google Fonts・jsDelivrは同意ゲートの対象外。Google Calendarを別タブで開く際の情報送信とGoogleのプライバシーポリシーへの案内は大会情報ページに掲載する。

## Google側設定・Variablesの確認状況

以下は運用担当者（Human）による管理画面での実施・確認報告を記録したもの。Codexが外部API等で独立検証した結果ではない。測定IDの実値は記載しない。

| 項目 | Human確認済みの設定・結果 |
|---|---|
| GA4アカウント／property・Web stream | `gifumoko`／`monsearch` |
| 拡張計測 | OFF（`view_search_results`は不採用） |
| ユーザー単位・イベント単位データ保持 | 14か月、新しいユーザーアクティビティによる保持期間リセットOFF |
| メールアドレスの除去 | ON |
| URLパラメーター除去 | ON、対象キーは`email`・`phone`・`name`・`address` |
| データ除去プレビュー | 対象4キーが`(redacted)`となり、検索条件`nm`・`kw`等は維持されることを確認済み |
| Googleシグナル／ユーザー提供データの収集 | ともにOFF |
| 地域・デバイスの詳細データ収集 | ON |
| 広告パーソナライズ | 全307地域OFF |
| event scope custom dimension | `search_mode`・`zero_results`・`query_truncated`登録済み |
| custom metric | `result_count`登録済み |
| GitHub Repository Variables | `GA4_ENABLED=true`・`GA4_MEASUREMENT_ID`登録済み |

保持期間14か月・リセットOFFはHuman確認済みで、About掲載文と一致する。ただし、この保持期間は標準の集計レポートやCookieの期間とは別である。公開前にも正しいpropertyの設定とAbout掲載文を照合する。[Google公式のデータ保持仕様](https://support.google.com/analytics/answer/7667196?hl=ja)

データ除去プレビューは管理画面の合成入力による確認であり、実イベントでの除去・Google側受信の検証ではない。実イベント送信・本番計測・自動イベントを含む標準データ除去の実挙動・Cloudflareの実効設定確認は未完了。公開後の確認は後述の手順で行う。文書更新自体を外部設定の実施証拠とは扱わない。

拡張計測OFFの設定は、コードの`send_page_view:false`とは別に必要である。分析対象の検索キーを丸ごと除去しない。コードもsignals／広告パーソナライズを無効にしている。[Google公式PV仕様](https://developers.google.com/analytics/devguides/collection/ga4/views)／[標準データ除去仕様](https://support.google.com/analytics/answer/13544947?hl=en)

## URL・PIIの扱いと残存リスク

検索query値（日本語・自由入力含む）は保持する。独自PII検知・置換は実装しない。既知の検索キーを計測URLへ転記し、未知キー・hashは送らない。非検索画面は固定path、外部referrerはoriginのみ。長さ上限はencode後URL 1,000文字、referrer 420文字。超過時はparameter単位で省略し`query_truncated=1`とする。

同一サイトの前画面を参照元として渡す場合も、計測用に整形した値を使う。送信経路の確認は3イベントの `page_location`、 `page_referrer` と、自動イベントのpage contextも対象とする。タグ待機中のqueueは最大50コマンド・最大30秒。永続化、console出力、自動再送は行わない。

メールアドレス除去はbest effortで、検索値に含まれる電話番号・氏名・住所等を網羅的に除去しない。同意取得とPII対策は個別に確認する。Googleは識別可能な個人情報の送信を禁止しており、検索欄への入力を避けるよう日英で案内する。[GoogleのPII送信防止ガイド](https://support.google.com/analytics/answer/6366371?hl=ja)・[標準データ除去](https://support.google.com/analytics/answer/13544947?hl=ja)

## PII混入時の対応

1. **停止・連絡。** 運用担当に範囲と緊急度を報告し、権限を持つリリース担当が承認を得て `GA4_ENABLED=false` で生成・監査し、無効artifactへ切り替える。停止時刻、対象artifactと配信経路を記録し、タグ・計測要求を遮断したブラウザーで新しい文書からの要求試行0件を確認する。開いたままの旧文書には配信切り替えが即時反映されない。
2. **影響調査。** 該当property／stream、発生・検知・停止時刻、propertyのタイムゾーン、releaseと発生画面を確認する。 `page_location`、 `page_referrer`、Googleの自動イベントを含む影響範囲、検索キー、標準除去と拡張計測の実設定、連携先・出力がある場合の波及を調べる。共有証跡には値そのものを残さず、日時・キー・イベント名・再現条件を記録する。再現には合成値を使う。
3. **削除の検討・追跡。** 対象propertyで編集者（Editor）以上の権限を持つ担当が、管理の「データの収集と修正」からデータ削除リクエストを開く。対象の期間、イベント・パラメーターに使える削除タイプ、必要に応じて大文字小文字を区別しない部分一致で絞り込む範囲を確認し、承認を得て申請する。個別の項目を指定できない場合は削除範囲の拡大や別の手段をHumanに判断してもらう。テキスト削除後も集計カウントが残り得る。申請後は受付、プレビュー、影響、完了を追跡する。公式案内では取消猶予は7日、完了に7〜63日かかり、削除できるデータは12日より古いことが条件。Consent Modeのモデリングに関係する場合は終了日への7日加算の要否も検討する。[Googleのデータ削除リクエストの手順と制約](https://support.google.com/analytics/answer/9940393?hl=ja)
4. **再発防止・再開承認。** 原因と対策をレビューし、合成値でURL・referrer・イベント送信経路を検証する。標準除去の設定は権限者が確認する。削除の追跡状況、残存する範囲、回帰検証結果を添えてHumanの再開承認を得る。担当者が承認済みの配信手順で再開し、停止・再開時のartifactと確認結果を記録する。

## ローカルと実環境の検証

Windowsでは `npm.cmd run lint`、 `.\node_modules\.bin\nuxt.cmd typecheck`、 `npm.cmd test -- --run`、 `npm.cmd run generate` を使用する。統合ブラウザー試験は生成済みartifactをPlaywrightで配信し、対象通信を模擬応答に差し替える。実際の測定IDをローカルへ保存・入力しない。次は専用PowerShellプロセスで行うダミー設定の例。

```powershell
$env:NUXT_PUBLIC_SITE_URL='https://monsearch.gifumoko.net'
$env:NUXT_PUBLIC_ANALYTICS_ENABLED='true'
$env:NUXT_PUBLIC_ANALYTICS_MEASUREMENT_ID='G-TEST123456'
$env:NUXT_PUBLIC_ANALYTICS_ALLOWED_ORIGIN='https://monsearch.gifumoko.net'
$env:NUXT_PUBLIC_ANALYTICS_ENVIRONMENT='production'
npm.cmd run generate
node scripts/verify-pages-artifact.mjs
node scripts/verify-pages-inputs.mjs
node scripts/verify-analytics-browser.mjs
```

生成と監査・ブラウザー試験に同じ設定を使う。無効設定のPreview相当でも生成・監査・ブラウザー試験を行う。試験用artifactは公開せず、専用プロセスを閉じる。模擬タグではアプリのタグ取得・イベント・遮断の判断を確認できる。実Googleタグの自動イベント、ping・beacon、実環境のCookie動作とGoogle側の受信・除去結果は未検証として扱う。[検証手順](../specs/020-regional-consent-management/quickstart.md)

2026-12-14 JSTのHuman Decisionにより、Feature 020の受入はLocal・CI・Develop Previewで完結する。Productionはサービス提供環境とし、受入目的での実GA4送信やGoogle実タグによる試験操作は行わない。公開後の配信成功確認と通常監視は運用記録として扱い、検証記録の更新だけを目的とした再リリースは行わない。[受入範囲と未検証事項](../specs/020-regional-consent-management/verification/t036-final-acceptance.md)を参照する。

0件率は `zero_results=1` の結果イベント数を全結果イベント数で割る。直リンク・履歴を含む集計と簡易／詳細検索の集計を分ける。
