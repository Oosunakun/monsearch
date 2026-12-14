# Phase 7 ローカル最終検証

- 基準ブランチ `feature/regional-consent-management`
- 基準HEAD `fac3fbb7e08d66cef3093b75dac78d7f37a5b96e`
- 実施日 2026-12-12（JST）。Phase 6の承認は[既存証跡](phase-6-analytics-delivery.md#human-review承認)へ追記。
- `speckit-implement` と前提確認スクリプトを使用。Feature 020と要件チェックリスト15件の完了を確認。Implementationのhook登録なし。

## 公開説明と運用資料

- **T028**　Aboutの日英説明を更新。正常JP・保存済み拒否・非JP／判定不能の扱い、目的別の選択と撤回、共通期限182日、保存失敗時の現文書と手動再読み込みの制約を説明する。大会ページの埋め込みと別タブの外部リンク操作を分け、Google Fonts・jsDelivrが同意制御の範囲外であることを明記した。Aboutのテスト4件で文言・英語開示・リンク・安全な描画を確認。ローカルPagesの生成済みAboutでも日英の内容を確認。
- **T029**　READMEへCookieConsent v3.3.1を記載。既存第三者表示を保持し、インストール済み3.3.1の著作権表示とMIT全文を追記。 `package.json`、lockfile、インストール済みバージョンが一致することを確認。
- **T030**　固定title、3イベント、整形するURLとreferrer、Production環境条件、目的別ゲート、非遡及、撤回・失効を現行コードと照合した。同意の182日とGA4の保持14か月を区別し、GA4管理画面の設定表は過去のHuman確認として保持。実環境QAと実GA4への試験送信は別の承認として記載した。

## 品質・検索・通信・配信入力

| タスク | 実行・観測結果 |
| --- | --- |
| T031 品質 | Node `22.23.5`、既設の `npm.cmd 12.2.1`。lint、Nuxt typecheck、全Vitest 62ファイル1,654件、Production・Preview相当のgenerateがPASS。PATH上の既定 `npm.cmd` は10.9.9で `devEngines` により停止したため、既設の固定版を明示して再実行した |
| T032 検索回帰 | 実データ45件・マスター17件のVitestを含む全件がPASS。固定版CMP 11シナリオと実アプリ16シナリオもPASS。正常JPの既定許可からの撤回・取消・保存失敗、保存回復、別タブ、BFCache、合成IME、検索、404、Calendar外部リンクを検証 |
| T032 統合ブラウザー | 生成済み両環境でPASS。Production相当の模擬要求はGA4タグ13件、計測29件、Calendar 6件。Preview相当はタグ0件・計測0件・Calendar 2件。通常JPのCMP専用JS／CSS 0件。非JPの4通り、API障害時の検索継続・許可前データの非遡及、同意がSPA遷移中に成立したときのPV、撤回・失効・保存障害・遅延load後の増分0件を確認。実GA4送信0件 |
| T033 成果物監査 | 両環境で静的8ページ・各87ファイル・カード482件・コピー照合8件がPASS。Functionsの実行パスが `/api/consent-region` のみであること、および生成HTMLからCMP専用資産を先行取得しないことを監査。複製した配信入力と生成直後のSHA-256およびbuild-infoを環境ごとに照合 |
| T033 Functions・負例 | Wrangler 4.156.1でFunctionの独立ビルドがPASS。ルート対象を全パスへ変えた複製を検証が拒否し、復元後は指紋が再一致した。ローカルPagesではAPI 200・`no-store`、クエリ付き400、About／404用HTML／カードJSONの200とカード482件を観測。地域APIの503模擬時にも静的検索が継続した |
| T033 差分 | CRLFを許容した `git -c core.whitespace=cr-at-eol diff --check` がPASS。通常の差分検査が指すCRLFは `docs/analytics.md` の既存改行形式。ステージ済み差分は0件 |

Production相当ではテスト用IDとレスポンス差し替えを使用した。タグ・計測要求の件数はローカルで捕捉した模擬試行数。外部への配信やGitHub Actionsの実行は行っていない。generateは両環境でNitroのcache-driver解決に関する警告を出したが、静的生成、監査、ローカル配信、ブラウザー試験は合格した。

- Production相当の配信入力 `51ffec5db3ec1ad27c5f5ed55412b2b937ea329100f87f04beeeece16b7522bd`
- Preview相当の配信入力 `4bc6403f48753886b6a9f2d7bacdd4f2eea4b3398fd8148af1353ffb8977e6d4`

## T034 PII事故対応の机上検証

架空の `nm` 検索値がGA4の `page_location` に混入した想定。実値、実GA4送信、管理画面の設定変更、削除依頼は使用していない。以下のPASSは手順と判断点を追跡できたことを示す。

| 工程 | 机上検証で確認した手順・記録 |
| --- | --- |
| 停止 | 権限者がHuman承認後に無効設定で成果物を再生成・監査して切り替える。Variables変更のみでは既存の静的配信に反映されない。停止時刻・配信artifactを記録し、新規文書の要求試行0件を遮断環境で確認する。稼働中の旧文書は別途残存として記録 |
| 範囲特定 | 対象property／stream、propertyのタイムゾーンでの発生・検知・停止、該当releaseと検索キーを確認。手動3イベントの `page_location`、`page_referrer` と自動イベントの経路を調べ、標準除去の対象外となり得ることと連携先への波及を確認する。証跡には個人情報を転記しない |
| 削除可否・追跡 | Editor以上の担当が対象期間・項目と削除タイプの選択可否を確認する。個別指定の可否や広範囲削除・モデリングへの影響はHuman判断に留める。承認が得られた実事故では、受付・プレビュー・取消猶予・完了と、残り得る集計を追跡する。 |
| 再発防止と再開 | 原因と対策をレビューし、合成値でURL加工、referrer、標準除去の前提、対象要求の停止を確認する。削除の進捗と残存範囲を添え、Humanが再開を承認してから配信担当が再開・証跡記録を行う。今回の再開承認・操作は未実施 |

[GA4運用手順](../../../docs/analytics.md#pii混入時の対応) · [Googleのデータ削除リクエストの手順と制約](https://support.google.com/analytics/answer/9940393?hl=ja)

## 後続Human QAへの引き継ぎ

- 日本語のCMP・大会ページの実画面、Calendarの実際の埋め込み、MDI、monsearch本体の実機IMEは実環境で未確認。日本語自動試験・合成IMEと [T009の実機IME確認](t009-go.md) はそれぞれの観測範囲で記録する。
- 実環境のCookie削除範囲、Google実タグの自動イベント・ping・beacon、実際のGA4受信・標準データ除去は未確認。保存不能のまま利用者が手動再読み込みした場合の旧許可と、撤回前に開始済みの通信は残存リスク。
- 実Pages Functions、配信・Access経路・地域判定・無料枠の実挙動は未確認。地域API障害はローカル模擬で確認した。
- 当時のタスク編成ではT028〜T034完了、全38件中34件完了。当時のT035〜T038、実環境QA、公開承認、Issue完了は保留。

## Human Review承認とProduction公開前の残件

> この節はPhase 7のローカル検証を承認した時点の記録。後続のAboutの表示・文言は[最終仕様](../spec.md#機能要件)と[PR #40](https://github.com/Oosunakun/monsearch/pull/40)を参照する。以下の承認・結果・残件は当時の記録として読む。

HumanはPhase 7（T028〜T034）のローカル最終検証結果を承認した。過去の検証結果は上記のとおり。Aboutの文章表現・英語対応はHumanが別途最終調整を予定している。現時点のAboutを維持してPreviewの機能確認を優先し、最終調整・確認はProduction公開承認前の残件とする。[T035 Preview配信・Human QA計画](t035-preview-plan.md)

## T035完了記録時点の進捗（2026-12-14 JST、再編前）

上記はPhase 7までのローカル検証と当時の引き継ぎを記録している。PR #39後の初回Preview QA、PR #40後の詳細QA、PR #41後のDevelop Preview最終確認の結果は[T035の完了記録](t035-preview-plan.md#t035の完了記録2026-12-14-jst)に集約した。Humanの最終承認により`ae9ec6ef04d9af3cc33dca793bcd4cb97fe365aa`でT035が完了し、T001〜T035の35/38件が完了。当時のT036〜T038、Production公開・実環境検証、実GA4送信およびIssue #19の完了は後続管理とする。

同日のHuman Decisionによる再編後の状態と、Phase 7の結果を含む全23要件の証跡は[新T036最終検証結果](t036-final-acceptance.md)を参照する。
