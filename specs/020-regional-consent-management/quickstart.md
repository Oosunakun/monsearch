# Phase 1 検証ガイド — Feature 020

Feature 020の検証手順をまとめる。判定APIは[HTTP契約](contracts/consent-region.md)、画面は[共通CMP契約](contracts/consent-behavior.md)、判定・保存の組合せは[data-model.md](data-model.md)を参照する。初回の実装前計画と各Phaseの実施結果はPlanと検証証跡に記録している。

## 1. Local・通常CI

Node.js 22.23.5、npm 12.2.1とローカルChromium系ブラウザーを使用する。Cloudflareへの認証、GA4の実ID、実データは不要。リポジトリルートで、実装後に次を実行する。Windows PowerShellでは既存の運用どおり `npm.cmd` を明示して `npm.ps1` の実行制限を回避し、実行ポリシーは変更しない。Nuxtのtypecheckは [Pages CI/CD](../../.github/workflows/pages-ci-cd.yml#L52) と同じ、インストール済みのNuxt CLIを使う。

```powershell
npm.cmd ci --include=dev --no-audit --no-fund
npm.cmd run lint
.\node_modules\.bin\nuxt.cmd typecheck
npm.cmd run test -- --run
$env:NUXT_PUBLIC_SITE_URL = ''
$env:NUXT_PUBLIC_ANALYTICS_ENABLED = 'false'
$env:NUXT_PUBLIC_ANALYTICS_MEASUREMENT_ID = ''
$env:NUXT_PUBLIC_ANALYTICS_ALLOWED_ORIGIN = ''
$env:NUXT_PUBLIC_ANALYTICS_ENVIRONMENT = ''
npm.cmd run generate
node scripts/verify-pages-artifact.mjs
node scripts/verify-analytics-browser.mjs
```

ここで生成するPreview相当の成果物では、品質Workflowと同じく公開originと測定IDを設定しない。静的監査とブラウザー試験は、CMP専用JSとCSSをどちらも識別できた場合だけ取得抑制の検証に進む。次に[GA4運用資料](../../docs/analytics.md#ローカルと実環境の検証)と同じダミー値でProduction相当の成果物を別に生成し、生成時の環境を維持して両試験を実行する。

```powershell
$env:NUXT_PUBLIC_SITE_URL = 'https://monsearch.gifumoko.net'
$env:NUXT_PUBLIC_ANALYTICS_ENABLED = 'true'
$env:NUXT_PUBLIC_ANALYTICS_MEASUREMENT_ID = 'G-TEST123456'
$env:NUXT_PUBLIC_ANALYTICS_ALLOWED_ORIGIN = 'https://monsearch.gifumoko.net'
$env:NUXT_PUBLIC_ANALYTICS_ENVIRONMENT = 'production'
npm.cmd run generate
node scripts/verify-pages-artifact.mjs
node scripts/verify-analytics-browser.mjs
```

統合ブラウザー試験はPlaywrightのroute interceptでProduction想定originをローカル成果物へ、Googleタグ・計測・Calendarを模擬応答へ差し替え、残る外部要求を遮断する。**ダミーを入れた成果物を実サイトに配信しない。** 検証後は通常の未設定シェルに戻す。ブラウザー試験は送信意図と要求を観測する。実Googleライブラリの内部動作やGA管理画面への集計は実環境で別途確認する。

### CMPのブラウザー試験

依存がインストール済みの状態で、リポジトリルートから実行する。スクリプト自身がローカルNuxtを起動するため、同じ対象ディレクトリで起動中の開発サーバーと並行して実行する場合は作業ディレクトリを分ける。

| コマンド | 対象と合格条件 |
| --- | --- |
| `node scripts/verify-cmp-browser.mjs` | 実パッケージの固定版CMPを専用fixtureで実行する。[保存・遮断・フォーカス等の境界ケース](#固定版cmpの境界試験)がすべて通ること |
| `node scripts/verify-cmp-browser.mjs --app` | 実アプリで地域別の表示、検索・404、Calendarの埋め込みと別タブ導線、障害時の復旧が全ケースで期待と一致すること |
| `node scripts/verify-cmp-browser.mjs --consent-faults` | 実アプリの読取り障害に絞る。日英の文言、カレンダー枠とフッターの表示順、操作領域、キーボードフォーカス、ライブ通知1箇所、両ボタンからの再試行と復旧を確認する |

地域APIは試験側で差し替える。外部通信を遮断し、Calendarの通信を観測するケースではローカルの模擬応答を返す。実GA4を送信しない。

### ブラウザーの実行環境

CMP試験とGA4統合ブラウザー試験はローカルにインストール済みのChromium系ブラウザーを使用する。既定値は標準Windows版Edgeの `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`。別の配置やOSでは、実行前に `ANALYTICS_BROWSER_PATH` を利用可能なブラウザー実行ファイルの絶対パスに設定する。

### 地域判定APIのローカル確認

Function単体は `request.cf` の模擬を使用する。品質ジョブが本番と同じWrangler・互換日・フラグで、公開外の出力へFunctionをコンパイルする。必要に応じて、生成物とFunctionのルート接続を以下で確認する。LocalのCloudflare地域メタデータで実地域を証明しない。

```powershell
.\node_modules\.bin\wrangler.cmd pages dev .output/public --port 8788
```

## 2. 合格条件

| 検証 | 手順と合格条件 |
| --- | --- |
| T1 判定の単体・統合 | `JP`、サポート対象非JP、`XX`、`T1`、欠落、無効型・未知コード、契約外method/queryを確認する。クライアントは遅延、非JSON、304、404、429／5xx、リダイレクト、欠落no-store、タイムアウト・中断後の応答を `unknown` とする。直リンクと複数SPA遷移で取得1回。hard reloadは新規、BFCache復帰は元の判定を共有。Network上でquery、Referer、再利用がない |
| T2 保存・実効許可の単体とブラウザー | 正常JPの記録なし、期限切れ、保存済みの片側・両側拒否、非JP／不明の未選択・4組合せ、旧revision、破損、読み取り例外で表に一致。182日の直前と到来、通常閲覧、無変更保存、実変更、地域切替を時計モックや別文書で比較。期限と設定が意図せず更新されない。アプリは正規キー1個だけを参照 |
| T3 CMPの状態・UX | 初期化失敗、保存・読取り失敗、同時callback、遅延callback、保存直後と別タブ変更の競合、キー消去、BFCache、タイマー休止からの復帰、失敗後の同一選択再試行。古い結果で拒否ゲートが開かない。日英・英語fallback、通常画面と404・エラー画面の直接流入／SPA遷移、PC／モバイル、キーボード操作とフォーカス、IME中のバナーを確認。通常JPのCMP専用JS／CSS要求は0。Preview・Local・Production相当で両カテゴリ・文言・保存動作が一致 |
| T4 GA4の抑止・撤回 | Production相当のローカルmockでタグ、collect、ping、beaconを捕捉。未許可、Preview・Local・CI、別originで実通信0。遅延loadと撤回でqueueを無効にする。4同意パラメーター、config順序、広告抑止を確認する。JPで拒否保存に成功した場合は同じquery／hashへ1回再読込して通信0、他目的維持。保存不能・削除のみでは再読込0・当該文書の停止とメッセージを確認。長時間タブの期限切れは下のT4追加ケースに従い、地域・実効許可・拒否ラッチ・タグ世代ごとに判定 |
| T5 GA4と検索の回帰 | 既存mockで初回・成功遷移ごとのPV1件。固定title、origin化した外部referrer、加工済み内部referrer、Allowlist・hash除外、上限1,000／420文字とフラグを比較。簡易・詳細、同一URL、0件、全件数、表示条件変更、履歴、retry、pending連続、許可前に開始した検索、遅延・離脱後の結果を検査。遡及0。地域保留・失敗、CMP失敗で検索URL・結果集合・ページ送り・再試行が既存と一致 |
| T6 Calendar | 大会ページのみ許可後iframe1件、拒否・実効失効・離脱で0件。通常の未許可時は非表示案内、障害時はカレンダー枠とフッターで同じ原因別説明と再読み込みボタンを確認する。枠内だけがライブ通知し、両方から共通の再試行を実行できる。どちらも同一URLの外部リンク、別タブ、安全属性、Google方針導線、クレジットを確認。iframe titleとno-referrer維持。hover・viewport・focus時に外部先行通信0。クリックに伴う埋め込み選択変更0 |
| T7 静的監査と配信 | 既存prerender画面とfallbackにタグ／iframe／preconnect等がない。ルート設定がAPIのみ、Function・Workerソースや内部資産等は公開外。CMPアセットに初期HTMLの先行読込・通常JPの要求がない。品質・配信間の入力ハッシュと静的成果物IDが一致し、変更済み入力や不正ルーティングでは失敗。障害時もHTML・画像・カードデータが利用可能 |
| T8 開示・PII事故手順 | 日本語の基本説明、非日本語優先時だけ表示する英語の折りたたみ、英語版の地域・182日・変更方法、その他の外部通信の一般説明、大会ページのCalendar別タブの注意書き、README・公開MIT帰属、運用手順を照合。PII混入を架空事例で机上演習し、停止、証跡・対象期間の特定、権限者の削除手順、再発防止、承認後再開を追える。Googleへの架空PII試験送信や削除申請は不要 |

### T3 404・エラー画面の設定導線

| ケース | 操作と合格条件 |
| --- | --- |
| 通常の404への直接アクセスとSPA内のエラー画面遷移 | 通常JPの記録なしと確認済み期限切れでは同意UIとCMP専用JS／CSS要求は0件。有効な拒否を持つ正常JPと、有効な選択を持つ非JP・不明は共通設定から変更・撤回できる。地域・保存状態に応じて通信を制御し、同一文書の判定は1回。非JP・不明の未選択は共通バナーから選べる |
| 破損・読取不能 | 通常404とSPA内のエラー画面で設定の復旧を試す。拒否の有無を確認できない正常JPでも両目的を保留し、通常の初回バナーを自動表示せず、障害案内から明示的に再試行できる。破損値が消えるだけでは通信を再開しない |
| Nuxt／同意プラグインの初期化失敗 | 共有状態が提供されない故障を模擬し、新規の対象通信が0件、地域判定やCMPの独自起動が0件であることを観測する。表示できる場合は障害案内から利用可能な明示的な復旧操作へ進める。共有操作が使えない場合は既存のトップへの案内を確認する。通常404で共有状態を使えない場合は再現条件と証跡をHuman Reviewへ戻す |

### T4 期限切れ・計測再開の追加ケース

| ケース | 操作と合格条件 |
| --- | --- |
| 非JP・不明の期限切れと再同意 | 有効な許可の期限を越えた長時間タブや復帰で実効許可を失ったら、新規計測0件・待機中の旧世代の送信0件。再同意前は通信を開始せず、再選択できる |
| 正常JPの確認済み期限切れ | 拒否ラッチと読取り障害がなければ既定動作に戻り、同意UIと期限切れを理由とする強制再読込は0件。従来のProduction計測条件は維持し、退役済みタグを同じ文書で再利用しない |
| 保存障害と文書内の拒否ラッチ | 旧許可が残っていても停止を維持し、期限到来・復帰・別タブからの旧許可通知だけでラッチを解除しない。拒否を確認できない自動再読込も0件 |
| 新規文書での再開 | 同一文書では退役済みタグの再初期化0件。新規文書で環境条件と実効許可が成立した時点の初回PVは1回。以前の文書や許可前に観測したイベント、許可前に開始した検索結果の再送は0件 |

### 固定版CMPの境界試験

対象は実装に組み込んだ `vanilla-cookieconsent@3.3.1` のUIと公開API。CMP自体をモックに差し替えず、地域・外部ネットワーク・故障条件を模擬する。初回バナーと詳細設定の操作をクリックとキーボードで試し、時系列の記録とNetwork・Cookie・正規レコードを照合する。T2／T3／T4／T6は次を満たせば合格。

| ケース | 操作と合格条件 |
| --- | --- |
| 保存成功・描画後callbackの遅延 | 両目的を許可し、片方の拒否・全拒否を確定する。非表示通知、microtaskでの判定、callback、遅延したタグload、queue、iframe除去、永続化確認、再読み込みの順を記録する。通知直後から新規開始・flushを保留し、確定した拒否は同じ操作のmicrotaskまでに停止する。描画後callbackを保留しても、撤回後の新規計測要求・同意ping・新規タグ開始／iframe生成は、拒否した目的で0件。他目的の実効許可は維持する。以前から開始済みの要求は別記する |
| 書込み不能・旧許可あり | 正規キーの `getItem` は成功し、 `setItem` だけを失敗させる。旧許可の値・期限が残っていても、拒否を確定した目的は停止し、自動再読込0回。読み取りも不能なケースは別に試し、通信停止と案内を確認する。書込みを復旧して同じ拒否を再度保存でき、永続化後の挙動が通常撤回と一致する |
| 閉じる・無変更・並行操作 | 詳細設定をEsc、閉じるボタン、未保存編集の取消で閉じ、無変更保存も試す。撤回・Cookie削除・期限延長・再読込は0回。一方、拒否を確定した直後に旧callback・タグload・別タブの旧許可通知を到着させても停止が解除されない。最新の別タブ変更と衝突した編集は無効化され、古い編集の上書きを避けて再操作できる |
| 期限境界・revision | `expirationTime - 1` ms、等号、次の観測時刻を検査する。非JP／unknownでは等号から対象通信0件。次の時刻で再同意バナーが現れ、期限前と同じ選択でも実際に保存できる。初回未選択・旧revisionも再選択可能。通常JPの不在・期限切れはバナー0件で、有効な拒否は尊重する |
| 長時間タブ・BFCache・別タブ | タイマーを休止して期限を超え、可視化・ `pageshow.persisted` で復帰する。保存値の削除・無効化、別タブでの有効な変更を試す。無効なら再同意、有効なら最新値を反映し重複バナー0回。BFCacheの模擬イベントとは別に、実ブラウザーで `persisted=true` の復帰も観測する |
| 遅延フォーカス・IME | 検索入力中とIME変換中の自動表示、およびバナー表示直後から固定版の遅延フォーカス発火までに検索入力を始める場合を試す。入力・変換・フォーカスを失わず、キーボードで共通設定を開いた場合は設定内を操作でき、閉じた後に操作元へ戻れる。IMEは実機でも確認する |

標準UI経路で撤回を同一操作内に識別できない、保存不能状態で旧許可を復活させる、または再選択を保存できない場合はNo-Go。[計画の代替案](plan.md#再同意と保存失敗からの復旧)をHumanに提示する。

## 3. Human QA

### Preview

承認されたデプロイ後に `develop.monsearch.pages.dev` を既存Access手順で開く。NetworkのPreserve logとStorageを使用し、直接アクセス／SPA、ページ消失時のfallback、no-store・referrer抑止、通常JPのJS／CSS、Calendarの既存外部リンクを確認する。海外・不明は資格情報が許す試験経路またはブラウザー応答差し替えを使う。実Cloudflare判定と差し替え結果は証跡上で区別する。GA4の選択操作は同じUIで確認し、実GA4要求0件とする。429／503・SPA fallback・遅延は模擬し、実無料枠の消費試験は行わない。

### Production

1. **実サイトでのQAの承認**を得てから `monsearch.gifumoko.net` で検証する。専用ブラウザープロファイルで最初の遷移前にGAタグ・測定エンドポイントへの外向き要求を遮断し、試行された要求と実送信0件を記録する。未許可時の要求の試行が0件であること、許可・撤回・期限・外部リンク・画面の挙動を先に確認する。許可後のアプリによる要求順・Cookie制御は上記のローカルmockでも検証し、この段階の結果を実Googleタグの挙動とは区別する。
2. **実GA4への検証データ送信の個別承認**を別に取得した場合のみ、対象プロパティ、試験時間帯、操作者、件数・合成検索値を記録して、対象ブラウザーの遮断を解除する。実タグと同意の条件下で既存3イベントと標準 `first_visit`、`session_start`、`user_engagement` を観測する。 `dl`、`dr`、`dt` 等を既存契約と比較し、未知値・hash・外部referrerのpath/queryの混入、重複PVがないことを確認する。撤回より前に開始済みの要求と、撤回・離脱・再読込後の新規要求を区別し、後者0件を合格とする。Cookieの名前・Domain・Path、既存の除去と拡張計測の前提は権限を持つHumanが確認する。入力・証跡に個人情報を含めない。個別の送信承認がなければ、この段階は未実施として記録する。

各QAは環境、commit／artifact、時刻、地域・同意状態、Network許可／抑止とCookieの観測範囲、模擬の有無、結果、未確認点を記録する。現行の配信ルール・GA4設定に観測だけでは解決できない差があれば、設定変更の承認を独立して扱う。

## 4. 要件と証跡の対応

| 要件 | 検証 |
| --- | --- |
| FR-001 | T1、T7、Preview |
| FR-002 | T2、T3、T4、T6 |
| FR-003 | T2、T3、Preview・Production |
| FR-004 | T2、T3、T4 |
| FR-005 | T1、T2、T3、T4、T6、T7 |
| FR-006 | T4、T7、Preview・Production |
| FR-007 | T4、T5、Production |
| FR-008 | T2、T3、T4、Production |
| FR-009 | T3、T6、T7、Preview |
| FR-010 | T6、T7、T8、Preview |
| FR-011 | T1、T2、T5、T8、Production |
| FR-012 | T8 |
| FR-013 | T3、T6、T8 |
| NFR-001 | T1、T3、T5 |
| NFR-002 | T1、T2、T7、静的ホスト模擬 |
| NFR-003 | T3 |
| NFR-004 | T7、Preview・Production |
| NFR-005 | T2、T3、T7、証跡レビュー |
| SC-001 | T1、T2、T3、T5、Preview |
| SC-002 | T4、T6、T7、Preview・Production |
| SC-003 | T2、T3、T4、Production |
| SC-004 | T3、T4、T5、Preview・Production |
| SC-005 | T1、T3、T7、T8、Preview・Production |
