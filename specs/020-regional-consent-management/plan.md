# 実装計画 — Feature 020 地域別同意管理

**ブランチ** `feature/regional-consent-management` | **調査・計画日** 2026-12-10 | **状態** APPROVED\
**基準HEAD** `7d2a4fd10d79c1f4701981ecc1088626a34d6643` | **承認済み仕様** [spec.md](spec.md) | **対象** Feature 020／Issue #19

## 概要

Cloudflare Pages Functionsの地域判定を1ドキュメントにつき1回共有する。正常JPでは有効な保存済み拒否を目的別に尊重し、通常JPは既存UXを維持する。非JP・不明ではCookieConsent v3でGA4とGoogle Calendarの選択を保存する。アプリが通信を制御し、検索と静的配信は地域判定・CMPから独立して継続する。

## 技術コンテキスト

| 項目 | 設計 |
| --- | --- |
| 言語・実行環境 | TypeScript strict、Vue SFC、Node.js 22.23.5、npm 12.2.1 |
| 主な依存 | 既存Nuxt 4.6.4／Vue 3.5.45／Vuetify／Wrangler 4.156.1。新規は `vanilla-cookieconsent@3.3.1` を完全固定し、lockfileをレビューする |
| 保存 | CMPが管理する `localStorage` の単一キー `monsearch_consent`。地域は文書内メモリーのみ |
| テスト | 既存Vitest、Vueテスト、Playwrightベースの成果物検証、Develop Preview Human QA、LocalのProduction相当での遮断・模擬試験 |
| 対象環境 | 受入はLocal・通常CI・Develop Preview、静的ホストの判定APIなしを模擬。Productionはサービス提供 |
| プロジェクト構成 | 現行SSG＋CSRに判定用Pages Functionを1本追加 |
| 性能・範囲 | 判定取得は1文書1件・期限1,500 ms。保留中も検索を開始できる。通常JPはCMP UI専用JS／CSSの取得0件。全ページ共通CMP、埋め込みは大会ページのみ |
| 制約 | GA4実通信は現行のProduction条件を維持。ValueDomain、Direct Upload、既存品質ゲート・ブランチ運用を継承 |

依頼記載の `6c4f35c75c643666d526c7a93c4406b9ad8b6cbd` から作業開始時HEADまでの差分はFeature 020の仕様と要求チェックリスト。実際の開始時HEADにあるAPPROVEDの仕様を使用した。 地域判定はPages Functionsを採用し、実行範囲を判定APIだけに限定する。これにより、既存のDNSと静的配信を継承しながら、判定障害時も検索を継続できる。方式の採用理由は[調査](research.md#r1-地域判定の境界と期限)、要求・応答とフォールバックは[地域判定API契約](contracts/consent-region.md)を参照する。

## Constitution Check

計画着手時とPhase 1設計後の双方で通過。例外申請なし。

| 原則 | 着手時／設計後 | 根拠 |
| --- | --- | --- |
| I 型安全性 | 通過／通過 | 外部JSON・`request.cf`・保存値を `unknown` から狭める。共通判定型・目的型を定義し `any` を導入しない |
| II テストで保証 | 通過／通過 | 判定、保存状態、安全な失効・撤回、レースを単体と統合で検証し、静的成果物と配信入力、遮断・模擬下のタグ連携を照合する |
| III 段階的な変更 | 通過／通過 | 地域API1本・依存1件・既存ゲートへの統合。旧機能や公開検索URLの改変を抑える |
| IV 既存アーキテクチャ | 通過／通過 | Nuxtプラグイン・レイアウト、AnalyticsPolicy・transport、既存成果物配信を拡張。同意・検索・Cloudflareの依存を分ける |
| V Human Review | 通過／通過 | APPROVEDの仕様を維持。計画、依存／コード差分、実配信QAは各承認境界で扱う |

## 構成と変更範囲

### Feature資料

`plan.md`、[research.md](research.md)、[data-model.md](data-model.md)、[判定API契約](contracts/consent-region.md)、[共通CMP・通信契約](contracts/consent-behavior.md)、[quickstart.md](quickstart.md)。

### 実装時に変更する範囲

| パス | 役割と依存方向 |
| --- | --- |
| `shared/consent/region.ts`、`functions/api/consent-region.ts` | 共有判定型・レスポンス検証。Pagesの実行入口でのみ `request.cf.country` を狭めて共有型へ変換しJSONを返す |
| `app/utils/consent/region-client.ts`、`app/plugins/consent.client.ts` | 同一origin HTTPクライアントを起動時に1回作る。文書の同意状態を所有し、Nuxt appスコープで読み取りと設定を公開する |
| `app/utils/consent/consent-record.ts`、`app/utils/consent/cmp-ui.ts` | 正規レコードを読む軽量処理と、標準UI／翻訳／CSSの遅延読込を分離する。パッケージ参照は後者に集約 |
| `app/components/layout/ConsentSettingsAccess.vue`、`app/layouts/default.vue`、`app/error.vue` | 共通の設定・撤回への導線と障害案内。通常レイアウトとエラー画面から表示コンポーネントを再利用し、同意プラグインの状態・操作を共有する |
| `app/pages/tournaments/index.vue` | iframeの条件付き生成と既存外部リンク。未許可時は共通設定へ案内する |
| `app/plugins/analytics.client.ts`、`app/utils/analytics/{policy,transport,pageContext,searchTracking}.ts` | Policyの既存環境判定を維持し、クライアント起動とtransportにゲートを接続する。URL加工・固定titleは既存関数を再利用し、必要箇所だけ変更する |
| `app/pages/cards/index.vue`、`app/composables/useCardSearch.ts` | 実検索の開始・完了を要求IDで結び付ける小さなアプリ側接点。実検索のcomposableはCMPに依存しない |
| `public/_routes.json`、`.github/workflows/pages-ci-cd.yml`、`scripts/verify-pages-artifact.mjs` | APIだけにFunctions実行を限定。品質ジョブの検証済み資産とFunction入力を配信ジョブで照合 |
| `scripts/verify-analytics-{artifact,browser}.mjs` と既存・近接テスト | SSG資産・通信ゲート・既存分析の回帰。ブラウザーテストは実通信を遮断する |
| `package.json`／`package-lock.json`、`README.md`、`public/third-party-notices.txt` | バージョン固定とnpmの整合性、使用技術、パッケージに同梱された著作権・MIT全文を既存形式で記載 |
| `docs/analytics.md`、`app/pages/about/index.vue`、`app/utils/mockData/about.ts` | 計測契約・事故対応手順、日英プライバシー説明と関連リンク。既存Google Fonts／jsDelivrの開示とGoogle Calendar外部移動の説明を照合 |

共通契約の依存はPages入口とブラウザー取得側からのみ。関数型の `RegionResolver = () => Promise<Region>` を文書の初期化へ渡し、単体では直接差し替える。フレームワーク、将来用Adapter、CookieConsentの永続状態を写す別ストレージは追加しない。

## Phase 0 — 調査結果

[research.md](research.md) に現行ソースとの照合、技術判断、採らない実装手段、実環境の未確認事項を記録した。

## Phase 1 — 設計と契約

### 1. 地域判定

クライアント専用プラグインがドキュメント起動時に固定パスへ同一originでGETする。1,500 msの期限で中断し、最初の確定結果を文書内で固定する。二重起動・中断後の遅延応答を捨て、SPA遷移・BFCache復帰では同じ処理／結果を使用する。検索・ルーターは待機しない。公開APIと障害時の扱いは[判定API契約](contracts/consent-region.md)に従う。

### 2. CMPと通信許可

- 起動時に判定とレコード読み取りを進める。hydration完了かつ判定・保存状態が確定するまでは両ゲートを閉じる。正常JP＋記録なし／確実に期限切れ／旧revision／有効な全許可はCMP UIを読み込まず既定動作。有効な拒否を持つJPは拒否を即時反映し、共通設定を操作したときにUIを読み込む。有効な混合レコードの許可側は独立して扱う。
- 非JP・不明の共通CMPは初期化と保存値の確認が済むまで対象通信を閉じる。初回・再同意は非モーダルの標準バナーを明示的に表示する。バナーの自動表示は検索入力・IME中に保留し、表示開始後にも発生する固定版の遅延フォーカスを含めて入力を保護する。
- `storage`、可視化・フォーカス復帰、`pageshow.persisted`、絶対期限タイマーで再評価する。アプリは `Date.now() >= expirationTime` で失効とする。非JP／不明で記録なし・期限切れ・revision不一致になったときはゲートを閉じ、必要なら後述の再初期化後に `show(true)` を呼ぶ。期限ちょうどでライブラリがまだ有効と判定する場合は次の実時刻で失効を再確認し、それまでは停止を維持する。別タブに有効な最新記録がある場合は復元し、不要なバナーを出さない。
- 正常JPの記録なしと読み取り不能を区別する。破損で拒否の有無を確定できない場合は当該文書の自動通信を保留し、明示操作による復旧を案内する。ライブラリが破損値を除去した場合も同じ文書で通常JPに昇格させない。期限切れ・revision不一致の正常JPは仕様どおり既定動作に戻る。有効な拒否や現在文書の停止ラッチは維持する。 [状態モデル](data-model.md)

#### 通常レイアウトとエラー画面の設定導線

`ConsentSettingsAccess.vue` は共有同意プラグインの状態と設定・再試行の公開操作を参照し、導線と案内を表示する。`app/layouts/default.vue` と `app/error.vue` の両方から利用する。通常の404へ直接流入した場合も、SPAでエラー画面へ遷移した場合も、その文書の地域・同意状態に従って共通設定の変更・撤回・復旧ができる。同一文書内の画面遷移だけを理由に、地域判定やCMPをやり直さない。通常JPの同意UI非表示とCMP専用JS／CSSの遅延取得を維持する。

Nuxtや同意プラグインの初期化失敗で共有状態を使えない場合、地域や許可を推定せず対象通信を開始しない。表示可能な範囲で障害を案内し、共有の再試行操作が利用できる場合は明示操作で案内する。利用できない場合は既存のトップへ戻る導線を維持する。エラー画面から独自に地域判定やCMPを起動しない。通常404で共有状態に接続できないなど、現行構成で受入条件が成立しない場合は証跡を添えてHuman Reviewに戻す。

#### 撤回操作から停止まで

1. 設定を開いた時点で、CMPインスタンス世代、操作ID、`acceptedCategory()` の両目的の値、正規レコードの読み取り結果を記録する。アプリが直接所有する確定操作では選択内容を同期取得し、該当目的を止めてから公開API `acceptCategory()` に渡す。標準UIの操作は下記の順で連携する。
2. 現在のCMP世代・モーダル種別・操作IDに対応する `onModalHide` を受けたら、その場で新規のタグ・iframe開始、queueのflush、アプリからの送信を一時保留する。試行中の保留ではタグの退役・Cookie削除・再読み込みを確定しない。同じクリック処理の後、描画後callbackや次のタスクを待たずmicrotaskで、同じCMP世代の公開APIによる受理済み選択と、両目的の操作前の受理状態を比較する。切り替え途中のトグル値は使用しない。
3. 標準経路の成立条件は、クリック・キーボードの各確定操作で受理済み選択の更新が同一操作内に終わり、更新後の値をmicrotaskから読めること。保存失敗で正規レコードに旧許可が残っていても、受理済み選択が許可から拒否に変わった目的は、この段階で当該文書の拒否として確定する。GA4は直ちに `ga-disable-<ID>` と世代無効化、Calendarはiframeの除去へ進む。通常の閉じる・Esc・無変更保存では撤回処理を起こさず、一時保留を解く。別タブ同期や再初期化で操作を無効にした場合は閉じる通知を保存と扱わず、最新状態を再評価する。
4. その後、保存を直接再読取りする。新しく通信を許可するには最新世代で初期化と永続化の照合が必要。GA4の自動再読込は次の文書でも有効な拒否が続くと確認したときだけ行う。読み取りや操作の対応付けを確認できない場合は、未確認の目的の新規通信を保留して再試行を案内する。旧許可を読めても、失敗で立てた拒否ラッチを解除しない。
5. `onFirstConsent`、`onConsent`、`onChange` は再評価の通知として処理し、遅延・欠落・重複を許容する。旧世代のcallback、`storage` イベントの古い値、遅着したタグloadとそのqueueからゲートを開かない。別タブの変更は現在の保存値を読み直し、編集中の旧状態は保存させず再操作を案内する。通信を開始・再開する直前にも最新の許可・世代・期限を確認する。

#### 再同意と保存失敗からの復旧

`autoShow:false` のまま、初回・失効・revision不一致は、実レコードと公開API `validConsent()` を確認する。ライブラリに古い状態が残る場合は、操作と旧callbackを無効化し `reset(false)` → `run()` を直列に実行する。期限を過ぎた実時刻で新規に読み込んでも未選択にならない場合はゲートを閉じ、復旧導線を表示する。 `show(true)` だけで失効状態や保存可能性を回復した扱いにしない。保存失敗後は失敗案内から最新の保存値を読み直して設定を開く。ライブラリ内の未保存状態を再初期化で破棄することで、同じ選択を再度確定できるようにする。再試行時も停止ラッチは保持し、明示操作と保存の照合後だけ更新する。

**Go/No-Go**　[固定版ブラウザー試験](quickstart.md#固定版cmpの境界試験)に合格した経路だけを採用する。標準UIで同一操作内の停止・保存失敗と単なる閉じる操作の区別・再選択のいずれかが成立しない場合は、その経路のまま公開しない。代替は該当する選択確定だけをアプリが明示的に受け取り、同期停止後に `acceptCategory()` で保存する最小限の共通設定UI。初回バナーと標準保存・revisionは活用する。標準UIに安全に捕捉できない並行の撤回経路を残さず、必要な表示変更はHumanに戻す。fork、非公開状態の書き換え、別の永続ストレージは採用しない。

#### v1.2.0の確定操作と破損レコードの復旧

- [同意プラグイン](../../app/plugins/consent.client.ts)は標準モーダルの確定ボタンをクリックの捕捉段階で確認する。キーボードでボタンを作動させた場合も同じ経路を通る。現在のCMP世代とモーダル操作を照合し、閉じる操作や別モーダルに連動した非表示通知だけでは確定しない。`onModalHide` で新規通信を一時保留し、同じ操作のmicrotaskで公開APIの受理済み選択を取得する。この順序は固定版CMPが選択保存を同じ操作内で試みることを前提とする。
- 未選択、期限切れ、revision不一致等の初回選択では、確定前に正規レコードを読み直し、操作前の実効許可を取得する。CMPが未選択でも正常JPの既定動作で許可されていた目的は、明示的な拒否で停止できる。設定操作と永続レコードの選択が一致する場合にだけ保存成功を確認し、失敗時は旧許可の読み直しで拒否ラッチを解除しない。
- 保存値がアプリには破損と判定され、初期化したCMPには有効に見える場合、利用者の明示的な再試行に限り、初期化後に取得した破損スナップショットと削除直前の保存値が同一か確認する。同一の破損値に限って公開API `reset(true)` を使用する。再読取り後も破損が残れば復旧を確定せず、破損が解消した場合に再試行を続ける。削除直前の照合で有効な保存値、または開始時と異なる値が見つかった場合は削除しない。

### 3. GA4

- 既存 `createAnalyticsPolicy` の環境判定と動的同意ゲートを分ける。Preview・Local・通常CIではCMPの全機能を検証でき、実GA4 transportは生成しない。通常JPは既定許可、非JP／不明は有効なanalytics許可を条件とする。
- 起動時に既存処理でorigin化した外部referrerだけをメモリーに保持する。ルーターの確定画面と `onNuxtReady` のクエリ復元を待ち、最初の実効許可時点の確定画面を一度だけ計測する。以後は成功したSPA遷移の visit を使用し、二重PVを防ぐ。既存の固定title、ページ／検索キーのAllowlist、上限・省略・referrer加工を全送信経路で使用する。
- 許可世代内だけ実タグをロードする。同世代で有効なload時に `consent default`（`analytics_storage`、`ad_storage`、`ad_user_data`、`ad_personalization` をすべて `denied`）、`consent update`（`analytics_storage` のみ `granted`）、`js`、`config`、許可世代のqueueの順に処理する。`send_page_view:false` と既存の広告パーソナライズ抑止を維持する。タグ待ちのメモリーqueueは既存上限50件・30秒を継承し、許可前の記録を積まない。期限・中断・例外では破棄する。
- `search_submit` は既存の操作単位を維持し、`search_results` は同期的な実検索開始時に採取したゲート世代と要求ID・訪問・検索意図を成功時に照合する。保留中の検索、許可をまたいだ旧検索、離脱後の同一URLへの戻り、pendingが連続する要求、意図のない表示変更を区別する。データ取得・検索計算は通信判定を待たない。
- GA4撤回または実効許可喪失の時点で、同期ゲート、`ga-disable-<ID>`、世代更新、queue／timer／load通知の無効化を先に実施する。script nodeは後始末として除去する。停止経路で同意通知pingを発生させず、当該文書で退役したタグを再利用しない。管理可能な `_ga` と現streamの `_ga_<suffix>` の対象スコープを確認して削除する。
- 明示的な撤回では有効な拒否を正規レコードから再読取りし、他目的を保ち、次の文書でも拒否が適用されると確認してから現在URLを再読み込みする。正常JPで単にキーを削除すると既定許可に戻るため、削除だけでは確認成立としない。保存不能または確認不能時は文書内の拒否を維持し、日英で通知し、自動再読み込みを抑止する。自然失効・revision不一致では地域と拒否ラッチから実効許可を再評価し、許可を失う場合は停止・Cookie削除を行う。非JP・不明では再同意が必要となる。正常JPで確認できた期限切れは既定動作に戻すが、文書内の拒否ラッチは維持し、期限切れだけを理由に自動再読み込みしない。退役済みタグは、既定許可への復帰時や許可を再保存した場合も同じ文書で再利用しない。明示的な再許可では保存を照合し、再開に新規文書が必要な場合は案内する。新規文書で実効許可が確認できた時点の初回PVは1回とし、許可前のイベントや検索結果は再送しない。

### 4. Google Calendar

大会ページがアクティブで実効許可があるときだけiframeを1件生成し、離脱・拒否・実効失効時に除去する。既存iframeのURL、title、`referrerpolicy="no-referrer"`、クレジットを維持する。通常の未許可時は非表示案内と共通設定への導線を出す。障害時はカレンダー枠とフッターに同じ原因別説明と共通再試行を表示し、ライブ通知は枠内に限定する。既存外部リンクはどちらでも利用できる。既存別タブのURL・安全属性・表示を維持し、事前通信、Nuxt prefetch、リンク操作による同意変更を防ぐ。

### 5. 静的成果物と配信

- `public/_routes.json` はAPIの完全一致のみを含める。既存 `wrangler.toml` の互換日・フラグを使い、品質ジョブで `wrangler pages functions build functions` を公開ディレクトリ外に実行してコンパイル可否を確認する。 `.output/public` にFunctionソース・Workerバンドルを格納しない。
- 品質ジョブはFunctionディレクトリ内の許可リスト、共有モジュールの依存閉包、`wrangler.toml`、`package-lock.json` と公開ルーティングのハッシュを記録する。許可リストにない依存を検出したら品質ゲートを失敗させる。配信ジョブは既存のcommit、artifact ID・digest、build-info、branch tip、ダウンロード済み静的資産の検証に入力ハッシュ照合を加え、同じlockfileとWranglerで既存repo rootからDirect Uploadする。ローカルに生成したWorkerとCloudflareが実行するバンドルのバイト同一性はこの鎖で証明しない。
- 成果物監査は `_routes.json` の厳密な1ファイル例外と品質側のFunction入口に限定して拡張する。余分なルート、内部ファイル、秘密、対象iframe／タグ・先行接続を拒否し、既存の静的出力要件を維持する。通常CIでは障害・枠超過相当を模擬し、Develop Previewでは承認・証跡がある範囲の配信を確認する。

**2026-12-14 追記**　Repository整合性改善に伴う文書調整。上記の監査範囲は当初計画の記録。現行の監査・ブラウザー検証の範囲は[仕様のNFR-004](spec.md#非機能要件)に従い、判定Functionと同梱ルートの検証に加え、CMP専用JS・CSS双方を識別し、生成HTMLからの先行参照と通常JPでの取得がないことを確認する。

### 6. 開示と運用

Aboutの日本語基本説明は常時表示し、英語の折りたたみはブラウザーの第1優先言語が日本語以外の場合に表示する。地域別同意、保存期間182日、設定の変更方法は英語版で案内し、外部資産の開示は日英ともフォント・アイコン等の一般的な説明とする。Calendarを別タブで開く際の説明は大会情報ページに置く。[FR-013](spec.md#機能要件)の開示方針と[GA4運用資料](../../docs/analytics.md)を参照する。READMEと公開第三者表示は採用分を既存形式で追加する。第三者ライセンス管理の自動化（Issue #18）は別工程。

## 検証とレビュー出口

2026-12-14 JSTのHuman Decisionにより、Local・CI・Develop Previewの検証をもってdevelopで受入を完結させる。[quickstart.md](quickstart.md)の要件対応表と[T036最終検証結果](verification/t036-final-acceptance.md)を受入証跡の索引とする。単体・統合、静的成果物、遮断下の通信・保存、Develop Preview Human QA、PII事故の机上試験を区別する。旧Production Human QAと旧実GA4送信試験は未実施のまま取り下げた。実Googleタグ内部の自動通信、実際のCookie有効範囲、Productionの実環境は受入の未検証事項として扱い、公開後の配信成功確認と通常監視を開発タスクから分離する。
