# ほかの地域で使う

[Yamanashi Developer Hub](https://hub.yamanashi.dev) は、山梨県のIT勉強会やコミュニティの情報を集めて紹介しているサイトです。プログラムは公開しているので、fork して書き換えれば、ほかの地域のサイトとしても使えます。

このページは、移植を始めるときの入口です。全体の構成と進め方、画面（このリポジトリ）で書き換える箇所をまとめています。

> [!NOTE]
> API は設定ファイルの書き換えだけで移植できますが、画面のほうは、まだ地域名や URL がプログラムの中に直接書かれています。ソースコードの編集が必要です。

## 全体の構成

最初に必要なのは、**API** と**画面**の2つだけです。

| リポジトリ | 役割 |
|---|---|
| [yamanashi-event-api](https://github.com/yuukis/yamanashi-event-api) | connpass などからイベントを集めて配信する API |
| [yamanashi-event-frontend](https://github.com/yuukis/yamanashi-event-frontend)（ここ） | サイトの画面 |

ほかは、必要になってから足せます。

| 機能 | リポジトリ | 使わないとき |
|---|---|---|
| connpass にない過去のイベント | [yamanashi-event-archive](https://github.com/yuukis/yamanashi-event-archive) | API の設定から `scope.archives` を消す |
| カレンダーの購読（iCalendar） | [yamanashi-event-icalendar](https://github.com/yuukis/yamanashi-event-icalendar) | [購読の案内を外す](#使わない機能を外す) |
| RSS フィード | [yamanashi-event-feed](https://github.com/yuukis/yamanashi-event-feed) | [リンクを外す](#使わない機能を外す) |
| ブラウザへのプッシュ通知 | [yamanashi-event-notify-backend](https://github.com/yuukis/yamanashi-event-notify-backend) | [購読の操作を外す](#使わない機能を外す) |
| 星を付けた記録の、ほかの端末への引き継ぎ | [yamanashi-event-sync-backend](https://github.com/yuukis/yamanashi-event-sync-backend) | [ボタンを外す](#使わない機能を外す) |
| X への自動投稿 | [yamanashi-event-stream](https://github.com/yuukis/yamanashi-event-stream) と [yamanashi-event-stream-x](https://github.com/yuukis/yamanashi-event-stream-x) | 何もしなくてよい |
| イベントごとの共有画像 | このリポジトリの [`ogp/`](../ogp/README.md) | 何もしなくてよい（イベント自身の画像が出ます） |

これらにも、山梨の API の URL や名前が書かれています。使う場合は、それぞれの README とあわせて設定を確認してください。

## 進め方

### 1. API を動かす

API の「[ほかの地域で使う](https://github.com/yuukis/yamanashi-event-api/blob/main/docs/customize.ja.md)」に沿って進めます。connpass の API キーの申請が必要なので、先に済ませておくとスムーズです。

`/events` と `/groups` で自分の地域のデータが返ってくれば、次に進めます。

### 2. 画面を手元で動かす

このリポジトリを fork して clone し、[README の手順](../README.md#getting-started)で起動します。この時点では、山梨のデータが表示されます。

### 3. 画面を書き換える

次の「[画面で書き換える箇所](#画面で書き換える箇所)」を上から順に進めます。

### 4. 公開する

本番は [Cloudflare Pages](https://pages.cloudflare.com/) を前提にしています。`functions/` にある処理（ページごとの共有用の情報、画像の中継、セキュリティ関連のヘッダー）が、Pages Functions で動くためです。

| 項目 | 値 |
|---|---|
| ビルドコマンド | `npm run build` |
| 出力ディレクトリ | `dist` |
| Node.js | [README の Prerequisites](../README.md#prerequisites) にある版 |
| 環境変数 | プッシュ通知を使う場合だけ、`.env.sample` にある2つ |

ほかのサービスに置く場合は、`functions/` に当たる処理を別に用意する必要があります。

## 画面で書き換える箇所

### 接続先

**最初に、ここをすべて書き換えてください。** 残っていると、自分のサイトから山梨のサーバーにつながります。

| ファイル | 内容 |
|---|---|
| `src/utils/api.ts` | API の URL（画面用） |
| `functions/_middleware.ts` | API の URL（共有用の情報を作る処理用） |
| `functions/ogp/event/[file].ts` | 共有画像サーバーの URL |
| `scripts/generate-sitemap.mjs` | サイトと API の URL |
| `shared/securityHeaders.ts` | 通信を許可する相手。**ここに API の URL がないと、公開後にブラウザが通信を止めます** |
| `src/utils/site.ts` | サイトの URL、RSS、X アカウント、運営者、リポジトリ |
| `src/utils/sync.ts` | 引き継ぎ用サーバーの URL |
| `ogp/src/server.ts` | 共有画像サーバーを使う場合だけ。API の URL（環境変数 `API_ORIGIN` でも指定できます） |

### サイトの名前と文言

`Yamanashi Developer Hub`、`山梨`、`hub.yamanashi.dev`、`@ymns_tech_event` を検索して書き換えます。

```sh
git grep -nE '[Yy]amanashi|山梨|ymns' -- src functions shared scripts ogp/src index.html public
```

主な場所は次のとおりです。

- `index.html`、`public/manifest.json`、`public/robots.txt`
- `src/components/Site.tsx`：ヘッダー、フッター、カレンダーの名前、GitHub リポジトリの一覧
- `src/routes/`：各ページのタイトルと説明
- `src/routes/Guide.tsx`：「はじめての方へ」。運営者の名前と、情報の集め方も直します
- `functions/_middleware.ts`、`shared/`：共有したときに出るタイトルと説明
- `scripts/generate-events-ogp.mjs`：`index.html` の文言と一字一句そろえます。ずれているとビルドが止まります
- `src/components/slides/`、`src/utils/recap.ts`、`src/utils/recapImage.ts`：スライドモードと年のふりかえり

`yamanashi-event-hub.` で始まる保存用のキーと、`yamanashi-hub:widget-resize` は、画面に出ないのでそのままでも動きます。

### 地域のデータ

| ファイル | 内容 |
|---|---|
| `src/utils/eventAreas.ts` | エリアの区分、市町村とエリアの対応、ローマ字の市町村名、県名（`HOME_PREFECTURE` と `ROMAJI_PATTERN`）。`online` と `other` は残します |
| `src/utils/communityLogo.ts` | ロゴがないコミュニティの頭文字を決めるときに、飛ばす地域名 |
| `src/utils/summarizer.ts` | ブラウザの AI で要約するときの指示文にある地域名 |
| `src/data/eventReports.ts` | 開催レポートの一覧。**山梨の記事を消して**、自分の地域のものに入れ替えます |
| `src/main.tsx`、`src/utils/api.ts`、`scripts/generate-sitemap.mjs` | イベントの記録がある最初の年（`2010`）。3か所とも同じ年にします。`functions/_middleware.ts` と `scripts/generate-events-ogp.mjs` の説明文にも出てきます |
| `src/utils/eventPage.ts` | アーカイブを使う場合だけ。`yamanashi-event-archive` を、自分のアーカイブのリポジトリ名にします。合っていないと、アーカイブのイベントのページが開きません |
| `shared/imageProxy.ts` | 中継を許可する画像の置き場所。`yuukis.github.io` は、自分のアーカイブの公開先に変えます |

### 画像

- `public/`：アイコン（`favicon.ico`、`icon-*.png`、`apple-touch-icon.png`）と共有画像（`ogp*.png`）
- `src/assets/images/`：サイトのロゴ
- `src/components/FujiBackdrop.tsx`、`src/components/slides/SlideFrame.tsx`：フッターとスライドの富士山の影絵

### 使わない機能を外す

機能を切り替える設定はまだないので、該当する部分を消します。

| 機能 | 外すもの |
|---|---|
| カレンダーの購読 | `src/components/Site.tsx` の `ICAL_URL` を使っている部分。使う場合は、`<サイトの URL>/event.ics` でカレンダーが開けるようにします（このリポジトリには含まれていません） |
| RSS | `index.html` の `feed.xml` へのリンクと、`src/routes/Group.tsx` のフィードの案内 |
| プッシュ通知 | `src/components/Notification.tsx` の購読の操作。新着イベントの一覧は、通知サーバーがなくても動きます |
| 引き継ぎ | `src/routes/Guide.tsx` などの `SyncButton` |
| X アカウント | `X_ACCOUNT_URL` を使っている部分 |

## 公開する前の確認

- [ ] ブラウザの開発者ツールの「ネットワーク」に、`yamanashi.dev` への通信が出ていない
- [ ] 公開した環境で、コンソールに Content Security Policy のエラーが出ていない（開発サーバーでは確認できません）
- [ ] 上の `git grep` で、意図しない「山梨」が残っていない
- [ ] `npm run lint` と `npm run build` が通る

`npm run test:run` は、山梨の名前や市町村を前提にしたテストがあるため、書き換えると一部が失敗します。自分の地域に合わせて直してください。

## ライセンス

このリポジトリと API は [Apache License 2.0](../LICENSE) です。`LICENSE` は残し、変更したことがわかるようにしてください。

ほかのリポジトリは、それぞれの `LICENSE` を確認してください。`yamanashi-event-archive` でライセンスの対象になるのは、プログラムと設定などです。イベントの説明文や画像（`content/` と `public/assets/`）は対象外なので、自分の地域のものに入れ替えてください。

## 相談・連絡先

わからないことがあれば、[Issue](https://github.com/yuukis/yamanashi-event-frontend/issues) か X（[@yuuki_maxio](https://x.com/yuuki_maxio)）でお気軽にどうぞ。ほかの地域で公開したときも、教えてもらえるとうれしいです。
