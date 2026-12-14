# Tasks — Feature 020 地域別同意管理

**状態** APPROVED\
**対象** Feature 020／Issue #19、`feature/regional-consent-management`\
**設計資料** [APPROVED仕様](spec.md)、[APPROVED Plan](plan.md)、[調査](research.md)、[状態モデル](data-model.md)、[地域判定API](contracts/consent-region.md)、[共通CMP契約](contracts/consent-behavior.md)、[検証手順](quickstart.md)、[要求チェックリスト](checklists/requirements.md)

このチェックリストは実装承認後の作業順序と、各タスクのチェック欄による進捗を示す。実環境での検証は記載の個別承認を得てから行う。

**進捗（2026-12-14 JSTのHuman Decision反映）** 現行36件完了／36件（100%、未完了0件）。[最終検証結果](verification/t036-final-acceptance.md)。旧タスク2件は[再編履歴](#タスク再編履歴2026-12-14-jst)に記録する。

## 形式と配置

`[P]` は記載の前提を満たせば、他の対象ファイルを編集するタスクと並行できる。パスはリポジトリルート基準。`[US1]`〜`[US4]` は仕様のストーリーに対応する。テストはConstitutionと仕様に従い、単体・統合・ブラウザーを区別する。Phase 2はPhase 1完了後に着手し、Phase 3以降はT009合格を共通の前提とする。

## Phase 1 — 準備

実装を承認された後、固定依存と外部通信を遮断した試験入口を準備する。

- [X] T001 MITの帰属と実行時依存を確認し、`vanilla-cookieconsent@3.3.1` を完全固定して `package.json` と `package-lock.json` を更新する。既存Node／npm／Wranglerには変更を加えず、Windows PowerShellでは `npm.cmd` を使用する。
- [X] T002 [P] 既存のPlaywright起動方式を流用し、`scripts/verify-cmp-browser.mjs` からローカルの試験専用Nuxt fixture（`tests/fixtures/consent-browser/nuxt.config.ts`、`tests/fixtures/consent-browser/app/app.vue`）を起動する。fixtureには設定・再試行のボタン、検索用input、目的別ゲートの観測用カウンターを置く。Playwright側で地域応答・保存故障を制御し、外部通信を遮断する起動枠を用意する。T002の完了はT008に依存しない。プラグインの登録と操作・観測の結線はT009で行い、fixtureは通常の生成・配信経路から分ける。

## Phase 2 — 共通基盤と早期Go/No-Go

三値の地域判定と単一同意レコードを整備し、固定版の標準UIが必要な停止・再同意を実現できるか、実サービス統合前に判定する。

- [X] T003 [P] 判定API契約、国コードの縮約、互換ホストの404／HTML、429・5xx、期限後の応答、no-store・referrer抑止を `tests/integration/consentRegionFunction.test.ts` と `app/utils/consent/region-client.test.ts` に追加する。Cloudflare接続を使わず、リクエストの `cf` とfetchを模擬する。公開バンドル対象の `functions/` にテストを置かない。
- [X] T004 [P] 正常JPの不在・期限切れ・有効な拒否、非JP／不明の4選択、保留、破損・読取不能、版不一致、時刻境界、保存失敗・旧世代を `app/utils/consent/consent-record.test.ts` と `app/plugins/consent.test.ts` の単体・統合ケースにする。
- [X] T005 [P] `shared/consent/region.ts`、`functions/api/consent-region.ts`、`app/utils/consent/region-client.ts`、`public/_routes.json` に共有三値、Cloudflare専用Adapter、固定経路のno-store GET、1,500 ms期限と `unknown` フォールバックを実装する。Functionだけが `request.cf.country` を扱い、IP・生の国コード・検索値を保存または応答しない。 （前提 T003）
- [X] T006 [P] `app/utils/consent/consent-record.ts` で `monsearch_consent` の読取結果を分類する。正規レコードの共通期限・revision・目的別の選択を検証し、種別ごとの実効許可を計算できるようにする。期限到来の等号、欠落と読取不能、有効なJP拒否を区別し、追加の永続ストレージを作らない。 （前提 T004）
- [X] T007 `app/plugins/consent.client.ts` に1文書1回の判定とSPA内共有、hydration前の閉鎖、目的別ゲート、絶対期限と各復帰イベントでの再評価を実装する。期限や世代が古い応答を捨て、ルーターと検索は待機させない。 （前提 T005、T006）
- [X] T008 `app/utils/consent/cmp-ui.ts` と `app/plugins/consent.client.ts` を接続する。固定版、単一のlocalStorageキー、182日、revision、日英、非モーダル標準UI、遅延JS／CSSを設定する。目的別ゲートの読取と設定表示・再試行を、T011の共通設定UIとT002のfixtureが同じ公開操作で利用できるようにする。最新操作の `onModalHide` で新規通信を保留し、microtaskの受理状態と永続値の照合を分ける。失効・別タブ・保存失敗では `reset(false)` → `run()` を直列化し、必要な初回・再同意を明示表示する。遅延フォーカス対策を含める。 （前提 T001、T007）
- [X] T009 `scripts/verify-cmp-browser.mjs` でT002のfixtureにT008の同意プラグインを登録し、設定・再試行の公開操作と目的別ゲートの観測を結線する。T011に先立って固定版UIをクリック・キーボード操作する。設定を開き、閉じる／撤回、描画後callback前の停止、旧許可が残る保存失敗後の同じ選択の再試行、期限・revisionの再同意、長時間タブ・BFCache・別タブを [quickstart.md](quickstart.md#固定版cmpの境界試験) に従って確認する。操作・callback・目的別ゲートの時系列とカウンターを照合し、検索用inputの `activeElement`、入力値、`composition` イベントを遅延フォーカスの前後で記録する。IME変換は同じfixtureで実機確認する。 （前提 T002、T008）

**Phase 1・Phase 2 完了**　T009の判定は **GO（Human承認）**。[検証証跡](verification/t009-go.md)

**Go/No-Go（T009）**　固定版の標準UI／公開APIで撤回と無変更・取消を区別し、確定した拒否を描画後callbackより前に停止できること。旧許可が残っても停止を維持し、同じ選択を再試行して保存できること。期限切れ・revision不一致で再選択でき、遅延フォーカスで検索入力・IMEを妨げないこと。試験は固定版CMPと本番と同じ同意プラグインを使い、地域応答・保存故障・外部サービスを試験側で制御する。検証用のボタン・検索用input・ゲート観測はfixture内に置く。本番公開用のテスト経路や地域上書きは追加しない。**1項目でも不成立ならT010以降を停止**し、失敗した経路・証跡と、[承認済みPlanの代替案](plan.md#再同意と保存失敗からの復旧)をHuman Reviewに戻す。代替UIの採用は別承認。

## Phase 3 — US1 地域に応じて検索を始められる（P1・MVP）

**独立検証**　日本、非JP、不明、API障害に直接流入とSPA遷移でアクセスする。通常JPは同意UIとCMP専用JS／CSSが0件で、保存済み有効拒否は設定導線を保って適用する。通常の404への直接流入とSPAのエラー画面遷移でも、共有状態に従い設定変更・撤回・復旧ができる。Nuxtや同意プラグインの初期化失敗で共有状態を利用できない場合は、対象通信を開始しない。正常JPでも破損・読取不能で拒否が確認できない場合は、両目的を保留し障害案内と復旧導線を出す。保留・障害でも検索URL、結果集合、件数、ページ送り、再試行、履歴は現行と一致する。接続前の目的別の許可は観測用ゲートで確認する。

- [X] T010 [P] [US1] `app/components/layout/ConsentSettingsAccess.test.ts`、`app/layouts/default.test.ts`、`app/error.test.ts` に共通設定導線・障害案内の表示条件とキーボード操作のテストを追加する。通常JPのUI非表示、保存済み有効拒否、破損・読取不能時の復旧導線を区別し、非JP・不明の表示、日英・英語fallbackを確認する。通常404で共有状態と設定・撤回・再試行操作を使える場合と、Nuxt／同意プラグインの初期化失敗で共有状態を使えない場合を分ける。 （前提 T009）
- [X] T011 [US1] `app/components/layout/ConsentSettingsAccess.vue` を `app/layouts/default.vue` と `app/error.vue` から再利用する。`app/plugins/consent.client.ts` の共有状態とT008の公開操作から設定・撤回・明示的な再試行へつなぎ、地域判定やCMPを重複起動しない。非JP・不明の初回バナーと設定導線、正常JPの有効拒否時の設定導線、破損・読取不能時の通信保留と障害案内を維持する。通常JPは同意UIを出さず、CMP専用JS／CSSを先行取得しない。共有状態を使えない初期化失敗では対象通信を開始せず、利用できる復旧操作または既存のトップへの導線を案内する。 （前提 T010）
- [X] T012 [US1] `scripts/verify-cmp-browser.mjs` と `tests/integration/cardSearchRealData.test.ts` に独立した地域・検索シナリオを追加し、T1／T2／T3と検索非干渉を検証する。実アプリで地域APIなし、応答遅延、地域切替後の保存済み拒否を確認する。通常JPのUI・CMP専用JS／CSS取得が0件であることと、正常JPの破損・読取不能で両ゲートが閉じ、障害案内から明示的に復旧を試せることを確認する。破損値が除去されても同じ文書で通常JPの既定許可に移らず、検索結果を維持する。通常404への直接流入とSPA内のエラー画面遷移で、保存済み拒否、設定変更・撤回、復旧導線、同一文書の判定1回を確認する。共有状態がない初期化失敗では対象通信の開始0件と既存の復旧経路を確認する。通常404で共有状態を利用できない場合は、条件と証跡をHuman Reviewに戻す。 （前提 T011）

## Phase 4 — US2 大会カレンダーを埋め込みまたは外部リンクで見る（P1）

**独立検証**　GA4のみ、Calendarのみ、両拒否でページを往復する。大会ページにだけ許可中のiframeが1件で、離脱・撤回・実効失効で0件。エラー時を含め既存リンクは利用でき、クリック前の通信と同意書換えは0件。

- [X] T013 [P] [US2] 許可の組合せ、離脱・撤回／失効、障害時の外部リンク、既存のURL・title・referrer・安全属性を `app/pages/tournaments/index.test.ts` で観測するテストを追加する。 （前提 T009）
- [X] T014 [P] [US2] `app/pages/tournaments/index.vue` を目的別ゲートに接続し、有効なCalendar許可と大会ページの両条件でだけiframeを生成する。非表示理由と設定導線を作る。既存URL・別タブ・安全属性・クレジットと外部リンクを保ち、先行通信・prefetch・リンクによる同意変更を防ぐ。 （前提 T013）
- [X] T015 [US2] `app/pages/tournaments/index.test.ts` でT6のコンポーネント検証を行う。初期化失敗を含め、iframe生成と明示リンクのDOM・操作の独立性を確認する。ブラウザーの先行通信は統合後のT026で観測する。 （前提 T014）

## Phase 5 — US3 選択を保存し、再訪時や設定変更時に確認できる（P1）

**独立検証**　時計と保存故障を模擬し、182日・revision・無変更保存、撤回後の通信停止、自動再読込回数とURL、他目的の選択を確認する。CMP成立性の確認後、T017／T018の実transportと停止処理を使って独立検証する。模擬するのはタグのロードと完了通知、送信先などの外部依存だけとする。実アプリの初回タグ挿入から撤回までの通信はT026で検証する。

- [X] T016 [P] [US3] 撤回・失効、無効／遅延ロード、queue破棄、 `ga-disable-<ID>`、Cookie削除、拒否確認後の同URL再読込、保存不能時の停止を `app/utils/analytics/transport.test.ts` と `app/plugins/analytics.test.ts` に追加する。 （前提 T009）
- [X] T017 [US3] `app/utils/analytics/transport.ts` に許可世代と停止経路を実装する。新規送信を止めてからqueue・timer・load通知を無効にし、対象Cookieのみを管理する。既に実行されたタグを当該文書で再利用せず、停止経路で同意通知pingを発生させない。 （前提 T016）
- [X] T018 [US3] `app/plugins/analytics.client.ts` を同意ゲートの停止と保存照合に接続する。正常JPの既定許可への復帰を防ぐ拒否を確認した場合だけ現在URLを再読み込みし、確認不能なら停止と日英通知を維持する。Cookieの削除対象は管理可能な `_ga` と現stream分に限定し、他目的を保持する。 （前提 T011、T017）
- [X] T019 [US3] `app/plugins/analytics.test.ts` と `app/utils/analytics/transport.test.ts` でT017／T018の停止経路を独立検証する。T017／T018で実装した実transportと停止処理を実行し、タグロード・ロード完了通知・送信先などの外部依存だけを模擬する。非JP・不明で期限到来により実効許可を失う場合と、正常JPの確認済み期限切れで既定許可に戻る場合、保存失敗による文書内の拒否ラッチが残る場合を分ける。旧revision・JPの有効拒否・再試行・別タブによる許可喪失も検証する。`ga-disable-<ID>`、新規送信禁止、旧世代のload・queue失効、管理可能なCookieの削除、保存確認後の同URL再読込、失敗時の再読込抑止と他目的の維持を照合する。transport全体を置き換えた試験だけでは停止を合格としない。正常JPの期限切れだけで自動再読込しないことと、退役済みタグを同じ文書で再利用しないことを確認する。初回タグ挿入からの通信観測はT026で行う。 （前提 T018）

## Phase 6 — US4 既存の計測と静的配信を検証して公開できる（P2）

**独立検証**　ローカル成果物と外部通信を遮断した環境で、GA4の3イベント、既存PII加工、環境別の同意動作、静的出力と配信入力の対応を確認する。

- [X] T020 [P] [US4] 現在画面の初回PV、成功したSPA遷移、固定title・referrer・Allowlist、同一URL検索、0件・結果件数、許可前の結果除外、要求連続・遅着、環境抑止の回帰ケースを `app/utils/analytics/analytics.test.ts`、`app/pages/cards/index.test.ts`、`app/composables/useCardSearch.test.ts` に追加する。 （前提 T009）
- [X] T021 [P] [US4] ルート過剰指定、静的ページへのタグ・iframe・先行接続、公開物へのFunctionや秘密の混入、Function検証入力と配信入力の不一致を `scripts/verify-analytics-artifact.test.ts`、`scripts/verify-build-info-artifact.test.ts`、`scripts/analytics-workflow.test.ts` と `scripts/production-release-workflow.test.ts` の検証対象に加える。 （前提 T009）
- [X] T022 [US4] `app/plugins/analytics.client.ts` と `app/utils/analytics/policy.ts` にProduction条件と同意許可を接続する。 `onNuxtReady` 後の確定画面・遷移を1回ずつ計測し、既存 `app/utils/analytics/pageContext.ts` の固定title・URL加工・referrerを利用する。 `app/utils/analytics/transport.ts` でBasic Consent Modeの初期化順、広告抑止、自動PV無効、許可世代のqueueを完成させる。 （前提 T019、T020）
- [X] T023 [US4] `app/pages/cards/index.vue`、`app/composables/useCardSearch.ts`、`app/utils/analytics/searchTracking.ts` で実要求開始時の許可世代・要求ID・visit・検索意図を成功時と照合する。既存の両検索イベント・項目を継承し、許可前に始まった検索、古い要求、ページ送り・sortだけによる結果送信を除外する。検索操作の結果は変えない。 （前提 T022）
- [X] T024 [P] [US4] `scripts/verify-pages-artifact.mjs` と `scripts/verify-analytics-artifact.mjs` でルート完全一致、既存の内部資産・秘密の拒否、prerenderとfallback内の対象自動通信要素を検証する。API限定の `_routes.json` の例外だけを追加する。 （前提 T005、T021）
- [X] T025 [P] [US4] `.github/workflows/pages-ci-cd.yml` でFunctionsを公開外に既存Wranglerでコンパイルし、Functionと共有依存閉包・設定・lockfile・公開ルートのハッシュを品質ジョブと配信ジョブで照合する。既存commit、artifact ID／digest、build-info、branch tipの検証、Direct Upload、ValueDomainとブランチ運用を維持する。 （前提 T024）
- [X] T026 [US4] `scripts/verify-analytics-browser.mjs` を拡張し、T022の初期化・通信ゲートまで統合した実アプリで、ダミーIDと外部通信の遮断下にT3〜T6を検証する。GA4・Calendarの4許可組合せ、許可前後のタグ・collect・cookieなしのping・beacon・Cookie、ロード中／稼働後の撤回、保存失敗・再試行、同URL再読込後の停止を観測する。非JP・不明の期限切れ・再同意、正常JPの期限切れ後の既定動作と自動再読込0件、保存障害時の拒否ラッチ、実効許可喪失後の停止を区別する。退役済みタグの同一文書での再利用0件、新規文書で許可成立時の初回PV1回、許可前のイベント・検索結果の再送0件を確認する。正常JPの破損・読取不能時の両目的の通信抑止、大会ページのiframe、既存イベントと検索回帰も確認する。 （前提 T015、T019、T023）
- [X] T027 [US4] `quickstart.md` のLocal／通常CI手順と `scripts/verify-analytics-browser.mjs` でUS4を独立検証する。Production相当・Preview・Localの両カテゴリと保存動作、実GA4要求0件、計測の非遡及、API枠障害を模擬した静的提供継続、検査済み配信入力の照合を確認する。 （前提 T025、T026）

## Phase 7 — 横断対応と検証・Human QA

ドキュメント・帰属と品質ゲートを揃える。ローカル実装検証の結果、実環境QAの結果、公開承認、Issue完了はそれぞれ別に記録する。

- [X] T028 [P] `app/pages/about/index.vue`、`app/utils/mockData/about.ts`、`app/pages/about/index.test.ts` の日英説明に目的・送信先、182日、撤回、JP拒否時の設定、Google外部遷移、PII注意、Google Fonts／jsDelivrの既存開示を反映する。 （前提 T011、T014） v1.2.0の最終表示・開示範囲は[FR-013](spec.md#機能要件)を参照。
- [X] T029 [P] `README.md` と `public/third-party-notices.txt` に使用技術および固定版の必要な著作権表示とMIT全文を既存形式で追記する。 （前提 T001）
- [X] T030 [P] `docs/analytics.md` に固定title等の既存計測契約、環境と同意、停止・調査・削除検討／追跡・再発防止・承認後再開、保持14か月と同意182日の扱い、標準除去と実設定の確認区分を反映する。 （前提 T018、T023）
- [X] T031 `quickstart.md` と `.github/workflows/pages-ci-cd.yml` に従い、実装後の品質Gateとしてlint・Nuxt typecheck・Vitest全体（既存＋新規単体）・generateを実行し、個別の合否と未実施を記録する。Windowsでは `npm.cmd` と `.\\node_modules\\.bin\\nuxt.cmd typecheck` を使用する。 （前提 T012、T027、T028、T029、T030）
- [X] T032 `tests/integration/cardSearchRealData.test.ts`、`tests/integration/cardSearchMaster.test.ts` と `scripts/verify-analytics-browser.mjs` で統合・ブラウザー回帰Gateを確認する。検索結果・公開URL・履歴、既存GA4の3イベント・加工済みパラメーターと撤回後の抑止を比較し、Google側への送信は遮断する。 （前提 T031）
- [X] T033 `scripts/verify-pages-artifact.mjs` と `.github/workflows/pages-ci-cd.yml` の静的成果物Gateを確認する。無効設定・有効ダミー設定で監査し、通常JPのアセット、既存静的ルート、Functionビルド・ハッシュ、異常入力時の失敗、枠超過模擬での静的提供を記録する。生成物を共有する実行はT032と直列化する。 （前提 T031）
- [X] T034 [P] `docs/analytics.md` と `quickstart.md` に従いPII事故手順を机上試験する。停止・影響調査・権限・削除範囲と制約・再発防止・再開承認の証跡を架空事例で確認し、生PII、実送信、実削除申請は使用しない。 （前提 T030）
- [X] T035 別途承認済みのPreview配信後に `quickstart.md` のPreview Human QAを行う。地域判定・キャッシュ・既存Access、日英・キーボード／IME・Calendarリンク、実GA4要求0件を確認する。実判定と模擬、設定確認済みと未確認を分ける。 （前提 T032、T033） 2026-12-14 JSTにHumanが最終承認。[T035の完了記録](verification/t035-preview-plan.md#t035の完了記録2026-12-14-jst)を参照。
- [X] T036 [最終検証結果](verification/t036-final-acceptance.md)に全23要件の実装・証跡と、Local・CI・Develop Previewの既存結果、Human Decision、未検証事項と残存リスクを集約し、developで公開前の受入条件を確認する。 （前提 T032、T033、T034、T035）

## 依存関係と実行順

### Phase・ストーリー依存

```text
Phase 1 準備 → Phase 2 共通基盤・T009 Go/No-Go
                            ├─ US1 共通設定・検索非干渉
                            ├─ US2 大会Calendar
                            ├─ US3 保存・撤回（最終接続 T018 はUS1の T011 後）
                            └─ US4 計測回帰と配信（T019 → T022 → T023 → T026。T026はUS2のT015後）
US1〜US4 → Local・CIの品質／静的成果物ゲート → Develop Preview QA（T035） → 最終集約（T036）
```

- US1は地域・CMP・検索と観測用ゲートで完結する。US2は共通設定の契約とCalendarゲートを使用し、GA4本体の実装を待たずに独立検証できる。
- US3のT019は実transportと停止経路を使い、タグロードや送信先等の外部依存を模擬して独立して完了できる。T019の停止経路を確認してからUS4のT022で初期化と通信ゲートを統合し、T023の検索連携後にT026でGA4・Calendarを合わせてブラウザー検証する。
- 各ストーリーは振る舞いのテスト、対象の実装、独立検証の順で進める。配信の証明はCIの検証入力と配信入力を照合できる範囲とし、Workerバンドルのバイト単位の一致は対象に含めない。

### 並行実行の例

| 開始条件 | 同時に進められる作業 |
| --- | --- |
| 実装承認 | 依存固定T001とブラウザー入口T002 |
| Phase 1完了 | 地域契約テストT003と同意状態テストT004 |
| T003／T004完了 | 地域契約とAdapter T005、同意レコードT006 |
| T009合格 | US1のUIテストT010、US2の大会テストT013、US3の撤回テストT016、US4の回帰・配信テストT020／T021 |
| 各個別前提の完了 | US2の大会実装T014とUS3のtransport T017、US4の静的監査T024。US1の共通UI T011とUS3の接続T018は共通の設定・停止契約があるため順序を守る |
| 対応する動作が確定 | About T028、README／ライセンスT029、計測運用T030。ブラウザー・生成物検証T032／T033は共有する `.output/public` を再生成する工程を直列化 |

### 実装戦略

最初の増分はT009を通過したUS1まで。地域判定・CMP・検索の維持を確かめるレビュー単位とし、公開は残るサービス統合と受入判定を経る。続いてUS2の大会画面、US3の保存・停止、US4の計測と配信を統合する。Local・CIと遮断下のブラウザー検証、Develop Preview QA、T036の最終集約でdevelopの受入を完結させる。Productionの公開・配信成功確認・通常監視とIssue #19の完了判断は、それぞれ受入と区別して管理する。

## 要件と検証証跡の対応

`T1`〜`T8` は [quickstart.md](quickstart.md#2-合格条件) の検証名、`T001`〜`T036` はこの文書のタスクID。T036は全23要件の集約タスク。各要件の直接検証タスクは下表、根拠と観測範囲は[最終検証結果](verification/t036-final-acceptance.md)に記録する。

| 要件 | 実装・検証タスク | 主な証跡 |
| --- | --- | --- |
| FR-001 | T003、T005、T007、T012、T035 | T1 |
| FR-002 | T004、T006〜T012、T015、T026 | T2、T3、T4、T6 |
| FR-003 | T008〜T012、T026、T035 | T2、T3 |
| FR-004 | T004、T006〜T009、T019 | T2、T3、T4 |
| FR-005 | T003〜T009、T014〜T019、T026、T033 | T1〜T4、T6、T7 |
| FR-006 | T016〜T019、T022、T026、T035 | T4、T7 |
| FR-007 | T020、T022〜T023、T026〜T027、T032 | T4、T5 |
| FR-008 | T009、T016〜T019、T026 | T2、T3、T4 |
| FR-009 | T013〜T015、T026、T033、T035 | T3、T6、T7 |
| FR-010 | T013〜T015、T026、T028、T035 | T6〜T8 |
| FR-011 | T003〜T006、T020、T022〜T023、T026、T028、T030 | T1、T2、T5、T8 |
| FR-012 | T030、T034 | T8 |
| FR-013 | T008、T028〜T030、T034〜T035 | T3、T6、T8 |
| NFR-001 | T005〜T007、T012、T023、T026、T032 | T1、T3、T5 |
| NFR-002 | T003、T005、T007、T012、T024〜T025、T033 | T1、T2、T7 |
| NFR-003 | T008〜T012、T026、T035 | T3 |
| NFR-004 | T005、T021、T024〜T025、T027、T031、T033、T035 | T7、配信入力の照合 |
| NFR-005 | T001〜T009、T011〜T012、T026、T031〜T035 | T2、T3、T7、証跡レビュー |
| SC-001 | T009、T012、T026、T032、T035 | T1〜T3、T5 |
| SC-002 | T015、T019、T026、T033、T035 | T4、T6、T7 |
| SC-003 | T009、T019、T026 | T2〜T4 |
| SC-004 | T019〜T020、T022〜T023、T026〜T027、T032、T035 | T3〜T5 |
| SC-005 | T005、T012、T024〜T025、T028〜T035 | T1、T3、T7、T8 |

## 残存リスクと停止条件

固定版の実ブラウザー成立性はT009で判定する。保存先が変更不能で旧許可が残る場合、手動再読み込み後に撤回を識別できないという仕様上の限界を維持する。実タグの撤回前に開始済みの通信、共有Cookieの帰属、Pagesの実枠・キャッシュ、現GA4設定、実機のIME／BFCacheは検証の観測範囲を示して扱う。技術的受入条件と法令・規約への完全適合の判断は分ける。

## タスク再編履歴（2026-12-14 JST）

Human DecisionによりProductionをサービス提供環境とし、Feature 020の開発・受入をProduction公開前にdevelopで完結させる。以下は再編前の番号と当時の扱い。

| 旧番号 | 当初の内容 | 再編結果 |
| --- | --- | --- |
| 旧T036 | Production Human QA（外向きの実GA4通信を遮断） | 未実施のまま取り下げ。Productionを開発・受入の検証先から外す |
| 旧T037 | 個別承認後の実GA4送信試験 | 未実施のまま取り下げ。受入はダミーIDと遮断・模擬試験で完結する |
| 旧T038 | 全要件の検証結果の集約 | 新T036へ繰り上げ、受入範囲をLocal・CI・Develop Previewに揃える |

旧38件のうちT001〜T035が完了していた時点の記録は保持する。取り下げ2件は現行の分母と完了件数に含めない。
