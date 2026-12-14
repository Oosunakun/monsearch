# T035 Preview配信・Human QA計画

**状態** T035完了。2026-12-14 JSTにHumanがPR #41反映後のDevelop Previewを最終承認した。[T035の完了記録](#t035の完了記録2026-12-14-jst)を参照。

**確認対象** Feature 020／Issue #19。当初の方針同期の基準HEADは `4024aab5bc190c4fd35b302e6dfb550df070c619`。当初は配信候補の最終SHAをPRで確定する計画だった。

承認済みの[仕様](../spec.md)・[Implementation Plan](../plan.md)・[タスク](../tasks.md)・[quickstart](../quickstart.md)に従う。当時の手順は以下に記録する。最新のタスク構成・完了状態は[新T036最終検証結果](t036-final-acceptance.md)を参照する。[Phase 7のHuman承認とAbout残件](phase-7-local.md#human-review承認とproduction公開前の残件)を引き継ぐ。

## v1.2.0の統合経路

当初は複数案件向けの統合ブランチ運用を想定していた。Human承認後、単独リリースでは `integration/next-release` を経由せずにdevelopへ統合する方針を採用した。[PR #39](https://github.com/Oosunakun/monsearch/pull/39)でFeature 020をdevelopへ統合し、[PR #40](https://github.com/Oosunakun/monsearch/pull/40)で最終UI・文章と更新履歴を同ブランチへ統合した。PR #40のマージコミットは `15c891a8146959cf724f4753824a0903f220bc73`。

Productionへ進む場合はdevelopからmainへの差分と候補SHA、更新履歴を照合し、Productionの公開承認を別に得る。この節に記載した時点の統合記録と、後続の[Previewの完了判定](#t035の完了記録2026-12-14-jst)はそれぞれの節に記録する。

## 確定したリリース方針（方針同期時の記録）

- **v1.2.0はFeature 020／Issue #19の単独リリース。** 他のIssueは対象外。
- 統合経路は `feature/regional-consent-management → develop → main`。 `integration/next-release` は複数Issueの統合用で、単独リリース時は使用任意。今回は経由しない。SpecificationのNFR-004に記載された経路に対し、このリリースでは今回のHuman Decisionを適用する。品質ゲートとDirect Uploadは既存の手順に従う。
- About等のHuman最終調整はProduction公開前に完了する。v1.2.0の更新履歴はPRの最終コミットで追記し、PRの差分と成果物のバージョンを照合する。今回の変更は方針・計画の同期。

## 配信候補とブランチ確認（方針同期時の記録）

| ブランチ | 方針同期開始時のローカル参照 | 今回の役割 |
| --- | --- | --- |
| `feature/regional-consent-management` | `4024aab5bc190c4fd35b302e6dfb550df070c619` | T035配信候補の基準 |
| `develop` | `0f1fddd213f23af95bb3e9d43174d3639c29fa4f` | Feature統合とPreview配信 |
| `main` | `7403a9942ca56f92f8488aadc2d19be945d54075`（`v1.1.2`） | Production配信 |
| `integration/next-release` | `0f1fddd213f23af95bb3e9d43174d3639c29fa4f` | 複数Issueの統合用。今回は使用対象外 |

方針同期前の作業ツリーはクリーン。前回の実装候補 `3a3816d` から `4024aab` までの追加差分は、Phase 7証跡と本計画の2文書のみ。Human確認済みのこの差分をローカルでも再照合した。

配信前点検時、GitHubとローカルの `origin/*` の `develop`、`main`、`integration/next-release` は一致していた。Git CLIで参照を取得できなかったためGitHub APIで照合し、同名featureブランチは確認されなかった。点検時の `develop` は `main` の祖先で、ツリー差は0。配信前にPRの差分とGitHub上の先端を改めて照合する。

現行 `develop.monsearch.pages.dev/` は未認証HTTP要求をAccessログインへ302で転送した。これは既存aliasの入口の確認。認証後の到達、実効ポリシー、候補配信の個別URLやAPI・静的資産の保護は下記のQAに残る。[Cloudflare Pages Preview](https://developers.cloudflare.com/pages/configuration/preview-deployments/)

## 承認後の配信手順（方針同期時の計画）

1. HumanがPRの候補SHA、Feature 020／Issue #19の差分、統合・Preview配信・QAの実施を承認する。 `develop` と `main` の先端を再照合し、予定外の差分があれば再確認する。既存Accessの対象者と適用先、Pages `monsearch` のProduction branchが `main` であること、既存のCloudflare認証情報が使えることを、権限のあるHumanが値を記録せず確認する。
2. `feature/regional-consent-management → develop` のPRで、最終コミットに `app/utils/mockData/items/about_release_note.json` のv1.2.0更新履歴を含める。Files changedとhead SHAを確認し、最終SHAで `monsearch-quality` の合格を待つ。品質検査は固定版Node/npm、clean install、lint、typecheck、Vitest、SSG generate、静的成果物監査、build-info照合、Functions独立ビルド、配信入力のSHA-256、作業ツリー検査を含む。PRの検査と `develop` へのpushによる配信は別の工程。
3. Preview配信承認後にdevelop宛てPRをマージする。 `develop` へのpushで品質検査を再実行し、削除イベントを除く初回実行（`run_attempt == 1`）の成功時にだけ配信へ進む。 `develop` ではGA4無効・測定IDなし。配信Jobは同一Runのartifact ID・digest、build-info、SHA-256指紋、イベントSHAと現行branch tipを照合し、 `monsearch` の `develop` へWrangler Direct Uploadする。Functionsは `functions/api/consent-region.ts` と共有型を使用し、 `_routes.json` の対象は `/api/consent-region` のみ。静的資産は検証済み `.output/public` を用いる。[Workflow](../../../.github/workflows/pages-ci-cd.yml)・[Direct Uploadの公式手順](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)
4. Actions Run、対象SHA、artifact ID、Pages Deployment ID、alias、個別URLを記録し、対象版であることを照合する。未認証時に配信資産が取得できる、品質検査が失敗する、SHA・指紋・配信先が不一致のいずれかなら後続QA・昇格を保留する。再実行での配信や手動Uploadは使わず、復旧は既存の運用手順とHuman判断に従う。 `main` への統合・本番配信・実GA4送信は個別の後続承認で扱う。
5. T035のPreview Human QA結果を記録する。About等のHuman最終調整をProduction公開前に済ませる。調整で配信内容が変わる場合は、変更後の候補を品質ゲートに通し、該当するPreview項目を再確認する。 `develop → main` のPRではFeature 020／Issue #19の単独差分、v1.2.0の更新履歴と最終候補のSHAを再照合し、Production公開の個別承認を待つ。

## Preview Human QA（計画時の確認項目）

既存のAccess許可者が、拡張機能や過去の同意・GA Cookieの影響がない専用プロファイルを用意する。GA4タグ・計測先の外向き通信を最初のページ遷移前から遮断し、遮断された**要求試行も**計数する。Calendar・MDIの確認では、その2サービスの実表示に必要な通信を観測できるようにする。NetworkのPreserve logとStorageを使い、同意操作前後の記録を比較する。

| 項目 | 操作と合格条件 | 区分 |
| --- | --- | --- |
| 配信・Access保護 | 新Deploymentのaliasと個別URLでHTML、地域API、カードJSON、代表的なJS／CSSへのアクセスを確認。未認証では既存Accessが遮断し、許可者は認証後に対象版へ到達する。認証cookie・メール・トークン・リダイレクトqueryを証跡に載せない | 実環境 |
| 地域判定・キャッシュ | 通常の同一origin GETを確認。応答200・JSONが `jp`／`non_jp`／`unknown` のいずれか、 `Cache-Control: no-store`。実要求に元ページのreferrer・検索queryがなく、1文書1回、SPA遷移では追加取得0回。再読み込みでは新規取得し、ブラウザー・CDNキャッシュから古い地域を再利用しないことをNetworkで確認。実際に利用できる接続元の結果と区分を記録する | 実環境 |
| 地域・API障害の分岐 | 実接続で観測できない地域や429／503、遅延、HTML fallbackは専用ブラウザー内で地域API応答だけを差し替える。 `unknown` 時もCMPと静的検索が継続し、未許可の対象通信は0。実際の無料枠を消費する試験は行わない | 模擬 |
| 日英CMP・目的別同意 | 日・英プロファイルで初回バナーと詳細設定、通常画面と404、両許可・GA4のみ・Calendarのみ・両拒否を比較。通常JPの初回は同意UIとCMP専用資産要求0。保存済み拒否を持つJPでは拒否した目的を保留し、設定導線が使える。英語fallback・モバイル表示・キーボード操作も確認する | 実環境のUI。作成に使った地域が模擬なら併記 |
| 保存・撤回 | 同一プロファイルで再訪し、選択が復元されること、通常閲覧・無変更保存で期限が延びないことを確認。目的別変更・撤回で他目的を維持し、Calendar撤回でiframeを除去する。GA4選択と撤回はUI・保存で検証し、Productionの実タグ・Cookie停止の合格には算入しない。期限切れ・破損・保存障害は必要に応じ専用プロファイルで模擬する | 実環境の操作と故障模擬を別記 |
| Calendar実表示・MDI | 大会ページでCalendar許可時に実内容が表示され、未許可・撤回・離脱でiframeの新規取得がなくなることを確認。明示クリックの前に外部リンクから対象への通信が始まらず、リンクは未許可・CMP障害時も利用可能。別タブ・既存リンク先・クレジットと、実画面のMDIアイコンも確認 | 実環境 |
| 実機IME・検索回帰 | monsearch本体で日本語入力のフォーカス・未確定文字・変換候補・Enter確定を確認。ほかに検索URL、結果・件数、ページ送り、履歴、必要に応じ故障模擬からの再試行を確認 | 実機。データ取得障害は模擬と明記 |
| GA4ゼロ通信 | 通常JP・非JP／不明の全選択、再訪、撤回、検索／SPA遷移を通して、GA4タグとcollect等の要求試行0件、実送信0件、新規GA Cookie 0件。Access認証画面などPreviewアプリ以外の通信とは観測元を分ける | 実環境・外向きGA4遮断 |

各ケースに実施時刻、URL種別、SHA／Deployment、ブラウザー・端末、地域の入力と実判定／模擬の区分、同意状態、結果、未確認事項を記録する。ここでの計画と配信前確認でT035を完了扱いにしない。

## T035の完了記録（2026-12-14 JST）

Humanの報告に基づく実績。初回の機能QA、UI・文章調整後の詳細QA、Repository整合性改善後の最終確認を各配信候補に対応付ける。

### 初回Preview（PR #39）

- [PR #39](https://github.com/Oosunakun/monsearch/pull/39) によるdevelop統合（`ac459fb17fa66ca537a576fbfdfb4e770404165f`）、初回Preview配信、機能に関するHuman QAはPASS。地域判定、目的別同意、保存・撤回と期限、判定API障害と破損からの復旧、日英切り替え、キーボード・IME操作、404、モバイル相当の表示について、Humanから期待どおりと報告があった。
- 初回QAで得られたUI・文章の改善事項は独立fixで扱った。

### UI・文章の最終調整後の詳細QA（PR #40）

[PR #40](https://github.com/Oosunakun/monsearch/pull/40) は `fix/refine-consent-ui` から2026-12-14 14:04 JSTにdevelopへマージ。PR Headは `9e759b11349236323f7a9c647e501572b7bbeefe`、developマージSHAは `15c891a8146959cf724f4753824a0903f220bc73`。
PR品質ゲート [Run 49214438903](https://github.com/Oosunakun/monsearch/actions/runs/49214438903)、develop品質ゲート・Preview配信 [Run 49216678722](https://github.com/Oosunakun/monsearch/actions/runs/49216678722) はPASS。ローカル検証・Human QAと、反映後のDevelop Previewの詳細なHuman QAはPASS。

Develop PreviewでHumanが確認した項目はすべてPASS。

- v1.2.0のバージョン表示と更新履歴
- 日本語CMPの文言・改行・カテゴリ名
- 英語CMPの文言・改行・カテゴリ名
- 大会情報ページの別タブ説明
- 同意データ破損時の再読み込みボタン・アイコン・説明文・配置
- 再読み込みボタンによる障害からの復旧
- About日本語の文言・並び順・英語折りたたみ非表示
- About英語の文言・並び順・折りたたみ操作
- モバイル幅での表示

このQAの後、Repository整合性の追加レビューを行うため、最終承認とT035の完了処理を一時保留した。

### Repository整合性改善後の最終確認（PR #41）

[PR #41](https://github.com/Oosunakun/monsearch/pull/41) は `fix/improve-repository-consistency` から2026-12-14 17:30 JSTにdevelopへマージ。PR Headは `49a77497a2da33588b47c23b24e1547fca3d6d49`、developマージSHAは `ae9ec6ef04d9af3cc33dca793bcd4cb97fe365aa`。
PR品質ゲート [Run 49244114716](https://github.com/Oosunakun/monsearch/actions/runs/49244114716)、develop品質ゲート・Preview配信 [Run 49244828616](https://github.com/Oosunakun/monsearch/actions/runs/49244828616) はPASS。17件の改善と最終文書補正3点は完了。関連Vitest 56件、lint、typecheck、静的成果物監査、通信遮断下のブラウザー試験、コード・文書レビューはPASS。

PR #41の変更は文書・コメント・テスト・検証スクリプト。アプリケーションの実行ロジック・UI・通信制御の変更はない。Humanは反映後のDevelop Previewを確認し、2026-12-14 JSTに問題なしと最終承認した。この判定は最終候補の確認を記録し、PR #40後の詳細項目は上の節に記録する。

### 判定と後続への引き継ぎ（T035完了記録時点、再編前）

- 上記3段階の結果と最終Human承認によりT035を完了とする。対象develop SHAは `ae9ec6ef04d9af3cc33dca793bcd4cb97fe365aa`。当時のタスク編成では35/38件完了、旧T036〜T038は未実施。Issue #19は継続。
- 個別Deployment ID、実施時刻、ブラウザー・端末、地域の実判定と模擬の内訳、通信・Cookieの実測値は、この完了記録への追加情報として提供されていない。計画上の観測項目やローカルの模擬試験結果は、Develop Previewの実測結果と区別する。
- 旧T036はProduction配信と実サイトQAの承認後に、GA4の外向き要求を初回遷移前から遮断して実施する。旧T037は旧T036後、対象プロパティ・操作者・時間帯・件数・合成値の個別承認を得た場合に実施する。旧T038は23要件の証跡と、各実環境QAの承認・実施状況・未確認事項を集約する。
- Productionの公開・実サイトQA、実GA4の自動イベント・ping・beacon、実環境のCookie削除範囲とGoogle側の受信・標準除去は、このPreview完了とは別の後続確認。

2026-12-14 JSTの追加Human Decisionで、旧T036・旧T037を未実施のまま取り下げ、旧T038を新T036に繰り上げた。Develop Previewの合否と観測範囲は上記の実績を維持する。現在の受入完了とProduction公開後の運用の区分は[新T036最終検証結果](t036-final-acceptance.md)を参照する。
