# Phase 0 調査 — Feature 020

**確認日** 2026-12-10 | **基準** `7d2a4fd10d79c1f4701981ecc1088626a34d6643`

以下は実装前の調査時点の記録。実タグの観測や実環境への引き継ぎ案を含む。2026-12-14 JSTのHuman Decisionで確定した現行の受入範囲・未検証事項は[T036最終検証結果](verification/t036-final-acceptance.md)を参照する。

[仕様の承認済み判断](spec.md#前提承認済みの判断)を前提に、実装に必要な判断をまとめた。ソース、既存テスト、CIとベンダー文書を読み取り確認した。

## R1 地域判定の境界と期限

- **判断** Pages Functionは `GET /api/consent-region` のみ。リクエスト元の国をサーバー内で三値へ縮約する。取得・応答ともにno-store、元ページreferrerとqueryの抑止、1,500 msを上限とする。HTTPクライアントはページに属さない単一のPromiseを持ち、その先を差し替えてテストする。
- **理由** `nuxt.config.ts` はSSGで `/api/**` をprerenderしない。専用ルートなら既存の静的配信、DNS、検索と分離でき、障害時に狭い範囲でunknownに遷移できる。1,500 msは応答なしでUIを保留する上限の初期値。実測SLAを表す値ではない。
- **検討した実装手段** ページ単位の取得は競合とSPA遷移時の再通信を増やす。ブラウザーへの国コード返却・地域キャッシュは承認済みの最小化と文書単位の契約に不要。Pages Functionsは地域取得を専用APIに限定でき、既存のDNS・静的配信を維持しながら、同じ実装をローカルとPreviewでも検証しやすい。カスタムドメインのTransform Rulesに依存する方式は既存のPreviewホストで同じ設定を使えない。国外遮断では海外から検索を利用できなくなるため、地域に応じて同意を求める方式を採用した。 [Pages Functions routing](https://developers.cloudflare.com/pages/functions/routing/) · [Workers Request.cf](https://developers.cloudflare.com/workers/runtime-apis/request/#incomingrequestcfproperties)

## R2 標準CMPの設定と固定版

- **判断** パッケージ `vanilla-cookieconsent@3.3.1` を完全固定。 `opt-in`、`cookie.name:'monsearch_consent'`、`useLocalStorage:true`、`expiresAfterDays:182`、`revision:1`、`manageScriptTags:false`、`autoClearCookies:false`、`autoShow:false`、`disablePageInteraction:false`、`hideFromBots:false`。 `analytics`・`calendar` は選択可能で初期未許可。言語は `ja`・`en`、ブラウザー言語が日本語なら `ja`、その他は `en`。標準バナーと詳細設定を使用し、アプリ側のヒント・障害案内だけ既存UIに追加する。
- **理由** 固定版の公開APIとソースに共通期限、ローカルストレージ、revision、callback、標準UIがある。実際の選択変更保存で期限が更新され、通常の復元・無変更保存は更新しない保存経路を固定版の試験に含める。manifestにランタイム依存・peer依存はない。配布済みminifiedのJSは24,542 B、CSSは32,175 B（生ファイル）。Nuxt成果物の転送量・分割は実装後に計測する。
- **検討した実装手段** Cookie保存ではサーバー行きCookieの付帯やスコープの検討が増える。通常JPで常に `run()` するとUIのJS/CSS取得が発生する。設定を無効化するだけではbundle縮小にならない。既存ページに個別CMPや独自の永続レイヤーを増やす理由はない。 [設定リファレンス](https://cookieconsent.orestbida.com/reference/configuration-reference.html) · [固定版manifest](https://github.com/orestbida/cookieconsent/blob/v3.3.1/package.json) · [固定版配布物](https://github.com/orestbida/cookieconsent/tree/v3.3.1/dist) · [MITライセンス](https://github.com/orestbida/cookieconsent/blob/v3.3.1/LICENSE)

## R3 保存・撤回・非同期競合

- **固定版で確認した実装** v3.3.1は選択をメモリーへ反映し、正規レコードの書込みを同期で試みる。localStorageへの書込み例外はライブラリ内で吸収され、旧レコードが残ってもメモリー上の選択は変わり得る。標準UIで同意callbackは表示更新後に回る。詳細設定の確定は受理・保存処理のあとに閉じ、初回バナーの確定は閉じたあとに受理・保存処理を行う。いずれも同じイベント処理内だが、`onModalHide` の呼出し時点で新選択を読めるとは限らない。詳細設定の閉じる操作では未保存トグルを破棄する。 [標準バナー](https://github.com/orestbida/cookieconsent/blob/v3.3.1/src/core/modals/consentModal.js#L68-L73) · [詳細設定](https://github.com/orestbida/cookieconsent/blob/v3.3.1/src/core/modals/preferencesModal.js#L44-L53) · [localStorage処理](https://github.com/orestbida/cookieconsent/blob/v3.3.1/src/utils/localstorage.js) · [保存とcallback](https://github.com/orestbida/cookieconsent/blob/v3.3.1/src/utils/cookies.js#L145-L205)
- **判断** 最新の操作に対応する非表示通知で新規通信を一時保留し、同一イベント後のmicrotaskで `acceptedCategory()` の変化を撤回の捕捉に使う。受理状態は停止の判断に使い、通信再開・再読み込みは正規レコードを直接照合してからにする。描画後callback・別タブ通知・タグloadの順は固定せず、各処理が現在の世代を確認する。保存ができない場合に当該文書で停止を維持する。旧許可を変えられなかった状態での手動再読み込みには承認済み仕様どおりの限界がある。 [公開API](https://cookieconsent.orestbida.com/reference/api-reference.html) · [callback仕様](https://cookieconsent.orestbida.com/advanced/callbacks-events.html)
- **成立条件と代替案** 実パッケージのブラウザー試験で、確定操作と単なる閉じる操作の区別、非表示通知とmicrotaskの順、失敗時の受理状態、通信開始前の停止を観測する。成立しなければ該当の確定操作をアプリで受け、同期停止後に公開 `acceptCategory()` を呼ぶ案をHumanに提示する。内部DOMのクラスや非公開の状態、fork、独自保存を前提にしない。

## R3補足 期限切れと再同意の同期

- **固定版で確認した実装** v3.3.1は初期化時に `Date.now() > expirationTime` 相当で保存値を失効として扱う。 `validConsent()` は初期化済みのメモリー状態を返す。 `show(true)` は未生成のバナーを表示できるが、有効判定を初期化し直さない。失敗した保存の選択がメモリーに残った場合、同じ選択の再試行が無変更として扱われ得る。 [固定版API実装](https://github.com/orestbida/cookieconsent/blob/v3.3.1/src/core/api.js#L517-L577) · [標準保存分岐](https://github.com/orestbida/cookieconsent/blob/v3.3.1/src/utils/cookies.js#L145-L174)
- **判断** 仕様の182日到来に合わせてアプリは等号を含めて失効を確定する。境界の同一msだけライブラリ判定が遅れ得るため、ゲートを閉じたまま時刻が期限を超えたことを確認し、必要なら `reset(false)` と `run()` で再同期する。その後、未選択・失効・revision不一致が確かめられた非JP／unknownで `show(true)` を明示呼出しする。別タブで最新の有効な選択が入った場合はそれを反映する。保存失敗時は、再試行前に同じ再初期化で未保存のメモリー状態を置き換える。復旧不能時は停止を維持して案内し、保存値を強制削除したり期限を書き換えたりしない。
- **フォーカス** 標準バナーは `disablePageInteraction:false` でも表示後に遅延してフォーカスを移動する。検索入力中の表示保留と、表示直後に入力を開始した場合の遅延フォーカス対策を検証する。キーボードで利用者が明示的に設定を開いた場合は設定UIへフォーカスを移し、終了後に操作元へ戻す。 [固定版の表示処理](https://github.com/orestbida/cookieconsent/blob/v3.3.1/src/core/api.js#L184-L219)

## R4 GA4の既存契約と通信停止

- **判断** `app/utils/analytics/policy.ts` の恒久的な環境判定と `app/plugins/analytics.client.ts` からの動的ゲートを組み合わせる。初回は `onNuxtReady` 後にその時点の確定画面。手動PVと2検索イベントは現行契約を維持する。 `pageContext.ts` と `searchTracking.ts` の既存加工・意図を再利用する。検索開始世代を取り、許可前に始まった非同期結果の遡及を防ぐ。
- **理由** 現行 `app/pages/cards/index.vue` の `pending` watcherは連続要求の `pending → pending` を識別できない。 `useCardSearch.ts` の実要求ごとに採取して競合を排除する。 `transport.ts` の50件／30秒queueは許可後のタグ待ちに限定できる。Basic Consent Modeでは初期未許可時にタグ、同意ping、Cookieを発生させない。稼働済みタグの停止に `ga-disable-<ID>` と送信ゲートを併用する。Cookie名・Domain・Pathは実環境で確かめ、共有スコープの削除は帰属確認を条件とする。
- **検討した実装手段** ライブラリのタグ自動制御では既存transport、URL加工、初期化・撤回を一体で検証しにくい。Advanced方式、失効済みイベントの再送、独自 `first_visit` は承認範囲外。タグを除去するだけでは送信停止の根拠にならず、停止後の新規要求を実タグで観測する。 [Basic Consent Mode](https://developers.google.com/tag-platform/security/concepts/consent-mode) · [Googleタグの送信無効化](https://developers.google.com/tag-platform/security/guides/privacy) · [GA4のCookieとタグ設定](https://developers.google.com/analytics/devguides/collection/ga4/tag-options)

## R5 Calendarのリンクと表示

- **判断** `app/pages/tournaments/index.vue` の既存iframeに実効許可を適用する。 `ExternalLinkCard.vue` の別タブ・安全属性、外部URL、画像・クレジットを維持する。未許可や初期化失敗時の説明から共通設定へ進めるようにし、リンクは常設する。
- **理由** 調査時のiframeは初回SSGでも生成され得る。条件付き生成ならreferrer抑止と既存のカレンダー内容を継承し、離脱・失効時に取り除ける。明示リンクは地域障害時にも利用できる。
- **検討した実装手段** `loading="lazy"` やCSS非表示は通信抑止の根拠にならない。リンクのクリックを埋め込み同意として扱うと独立した選択を失う。

## R6 検証済み入力による配信

- **判断** `public/_routes.json` のAPI限定、公開成果物外のWranglerコンパイル、入力ハッシュ照合を既存のDirect Uploadに追加する。
- **理由** `.github/workflows/pages-ci-cd.yml` は既に品質・配信を分け、build-infoとSHAを照合する。Direct Uploadでrepo rootの `functions/` をバンドルできる。 `scripts/verify-pages-artifact.mjs` のFunction・ルート拒否は厳密な対象のみ緩和し、静的生成の監査を維持する。Functions無料枠はWorkersと共有され、到達する初期判定だけに限定する。
- **検討した実装手段** すべてのリクエストを通すWorker、Functionソースを公開成果物に入れる方法、Pagesのビルド方式変更は影響が大きい。管理画面のfail-open／fail-closed等の現行値と環境での正確な挙動は未確認。どちらでもAPIに異常があればクライアントをunknownへ倒し、静的提供の継続はPreviewで確認する。 [Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/#functions) · [Wrangler Pages commands](https://developers.cloudflare.com/workers/wrangler/commands/pages/) · [Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/)

## R7 PII対策と運用

- **判断** 公開検索URL・検索値とGA4 Allowlist、注意喚起、標準データ除去を維持する。 `docs/analytics.md` へ停止・影響調査・削除・再発防止・承認後再開を反映する。
- **理由** 現行GA4の標準除去・拡張計測OFFは過去のHuman確認値。疎通試験と設定確認を区別する。手動／標準自動イベントで加工済み `page_location`・`page_referrer`・固定 `page_title` を確認し、運用では計測停止を先行する。GA4データ削除はプロパティEditor以上が対象で、管理画面のデータ削除リクエストから期間・パラメーター等を指定する。プロパティのタイムゾーン、対象データの経過条件、7日の取消猶予、処理に要する期間と完了後の不可逆性を手順に含める。テキストの削除に伴っても集計件数や下流のコピーが残り得る。
- **検討した実装手段** 独自PII検知、自由入力値の除外、GA設定変更は承認済み方針に含まれない。 [GoogleのPII送信回避](https://support.google.com/analytics/answer/6366371?hl=en) · [GA4標準データ除去](https://support.google.com/analytics/answer/13544947?hl=en) · [データ削除リクエスト](https://support.google.com/analytics/answer/9940393?hl=en)

## 後続検証と残存リスク

- VPN・Proxy・TorやIP分類による誤判定、Cloudflare枠消費・API障害。フォールバックで検索は保てるが、JP利用者にも共通UIが表示され得る。最初の許可成立前の訪問・操作・検索結果は計測欠測を許容する。
- 固定版の操作と描画後callbackの順序、無変更保存、失敗後の同一選択再試行、別タブ・BFCacheでの再同意、バナーの遅延フォーカスは [固定版ブラウザー試験](quickstart.md#固定版cmpの境界試験) で要確認。挙動が契約を満たさない場合は実装を通さず、最小限の対処案をHumanに提示する。
- 実タグの撤回以前に開始済みのリクエストやGoogle側の既存データ、Google側のCalendar Cookieはアプリから取り消せない。共有DomainのGA Cookieは削除による他用途への影響を確認する。すべての保存処理が失敗した後の手動再読込の限界は承認仕様どおり。
- GA4の保持期間・標準除去・拡張計測、Pagesの管理画面設定、Production・Previewの現行実通信を独立確認していない。本計画は通信・UX・運用要件の確認を定める。個別法令への完全適合の保証は扱わない。
