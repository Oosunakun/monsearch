# 地域判定のHTTP契約

**対象** FR-001、FR-005、NFR-002、NFR-004、SC-001、SC-005

## リクエスト

| 項目 | 契約 |
| --- | --- |
| メソッドとURL | `GET /api/consent-region`。同一origin、末尾スラッシュなし、queryとbodyなし |
| ブラウザー | `cache:'no-store'`、`referrerPolicy:'no-referrer'`、`mode:'same-origin'`、`redirect:'error'`、`credentials:'same-origin'` |
| 期限 | 1,500 ms（開始からJSON検証まで）。期限に達したらabortし遅延結果を無効化 |
| 入力 | Cloudflare側で受信した `request.cf.country` のみ。任意の国・IPヒントをquery、body、独自ヘッダーから入力しない |

既存Cloudflare Accessを通るPreviewで同一origin資格情報を維持する。ユーザーが見ていたURLの検索値やreferrerを伝送せず、FunctionはCookieを判定や記録に使わない。

## レスポンス

```json
{ "region": "jp" }
```

- HTTP `200`、`Content-Type: application/json; charset=utf-8`、`Cache-Control: no-store`。フィールドは `region` の1個のみ。IP、国コードの生値、アクセス元URL等を含めない。
- `JP` を `jp`、認識済みISO 3166-1 alpha-2のJP以外を `non_jp` に変換する。欠落、未確定、型不一致、未知コード、Cloudflare特殊値 `XX`／`T1` は `unknown`。国コードの一覧はAdapter側に限定する。
- 契約外メソッドは `405`、`Allow: GET`。余分なqueryは `400` とし、値を返さず記録しない。Functionが生成するエラーにもno-storeを設定する。
- ブラウザーは非200、3xx、304、予期しない型やキー、欠落したno-store、HTML、JSON破損、オフライン、タイムアウト、404／429／5xxを `unknown` に正規化する。Functionのない静的ホストでSPA fallback HTMLを受け取った場合も同じ。検索機能への再試行・ルート移動を要求しない。

CDN・ブラウザーに地域結果をキャッシュする設定は不要。Localの模擬応答とDevelop Previewを公開前の確認範囲とし、Production実測の結果は受入証跡に含めない。 `_routes.json` の公開契約は以下で、静的ページ・データ等を対象に含めない。

```json
{"version":1,"include":["/api/consent-region"],"exclude":[]}
```
