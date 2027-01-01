# ほかの地域で使う

[Yamanashi Developer Hub](https://hub.yamanashi.dev) は、山梨県のIT勉強会やコミュニティの情報を集めて紹介しているサイトです。プログラムは公開しているので、fork して書き換えれば、ほかの地域のサイトとしても使えます。

このページは、移植を始めるときの入口です。全体の構成と進め方、画面（このリポジトリ）で書き換える箇所をまとめています。

地域ごとに変わる内容は、API は `app/config.yaml`、画面は [`site.config.ts`](../site.config.ts) にまとめてあります。プログラムの変更は、ほとんど必要ありません。

## 全体の構成

最初に必要なのは、**API** と**画面**の2つだけです。

| リポジトリ | 役割 |
|---|---|
| [yamanashi-event-api](https://github.com/yuukis/yamanashi-event-api) | connpass などからイベントを集めて配信する API |
| [yamanashi-event-frontend](https://github.com/yuukis/yamanashi-event-frontend)（ここ） | サイトの画面 |

ほかは、必要になってから足せます。

| 機能 | リポジトリ | 使わないとき |
|---|---|---|
| connpass にない過去のイベント | [yamanashi-event-archive](https://github.com/yuukis/yamanashi-event-archive) | API の設定から `scope.archives` を消し、`archiveSource` を `null` にする |
| カレンダーの購読（iCalendar） | [yamanashi-event-icalendar](https://github.com/yuukis/yamanashi-event-icalendar) | `icalUrl` と `icalSourceUrl` を `null` にする |
| RSS フィード | [yamanashi-event-feed](https://github.com/yuukis/yamanashi-event-feed) | `feedOrigin` を `null` にする |
| ブラウザへのプッシュ通知 | [yamanashi-event-notify-backend](https://github.com/yuukis/yamanashi-event-notify-backend) | `notifyOrigin` を `null` にする |
| 星を付けた記録の、ほかの端末への引き継ぎ | [yamanashi-event-sync-backend](https://github.com/yuukis/yamanashi-event-sync-backend) | `syncOrigin` を `null` にする |
| X への自動投稿 | [yamanashi-event-stream](https://github.com/yuukis/yamanashi-event-stream) と [yamanashi-event-stream-x](https://github.com/yuukis/yamanashi-event-stream-x) | 何もしなくてよい |
| イベントごとの共有画像 | このリポジトリの [`ogp/`](../ogp/README.md) | 何もしなくてよい（イベント自身の画像が出ます） |

`null` にするのは、`site.config.ts` の `features` の項目です。リンクやボタンも画面から消えます。

これらのリポジトリにも、山梨の API の URL や名前が書かれています。使う場合は、それぞれの README とあわせて設定を書き換えてください。次の2つは、地域ごとに変わる設定を `config.py` にまとめています。

- yamanashi-event-icalendar の [`config.py`](https://github.com/yuukis/yamanashi-event-icalendar/blob/main/config.py)：API の URL、カレンダーの名前と説明、保存先にコミットするときの名前など
- yamanashi-event-notify-backend の [`config.py`](https://github.com/yuukis/yamanashi-event-notify-backend/blob/main/config.py)：API の URL、サイトの URL、通知のタイトル

## 進め方

### 1. API を動かす

API の「[ほかの地域で使う](https://github.com/yuukis/yamanashi-event-api/blob/main/docs/customize.ja.md)」に沿って進めます。connpass の API キーの申請が必要なので、先に済ませておくとスムーズです。

`/events` と `/groups` で自分の地域のデータが返ってくれば、次に進めます。

### 2. 画面を手元で動かす

このリポジトリを fork して clone し、[README の手順](../README.md#getting-started)で起動します。この時点では、山梨のデータが表示されます。

### 3. 画面を書き換える

次の「[画面で書き換える箇所](#画面で書き換える箇所)」を進めます。最初は `features` をすべて `null` にしておき、使うものだけ後から足すのが簡単です。

### 4. 公開する

本番は [Cloudflare Pages](https://pages.cloudflare.com/) を前提にしています。`functions/` にある処理（ページごとの共有用の情報、画像の中継、セキュリティ関連のヘッダー）が、Pages Functions で動くためです。

| 項目 | 値 |
|---|---|
| ビルドコマンド | `npm run build` |
| 出力ディレクトリ | `dist` |
| Node.js | [README の Prerequisites](../README.md#prerequisites) にある版 |
| 環境変数 | プッシュ通知を使う場合だけ、`.env.sample` にある2つ |

ほかのサービスに置く場合は、`functions/` に当たる処理を別に用意する必要があります。

サイトの使われ方（元ページへ移った回数など）を数える場合は、Cloudflare D1 をつなぎます。手順は [使われ方の計測](metrics.ja.md) にあります。つながなければ何も記録しません。

## 画面で書き換える箇所

### 1. `site.config.ts`

サイト名や地域名、接続先は、すべてこのファイルにあります。各ページの文言、共有したときのタイトルと説明、サイトマップ、通信を許可する相手（Content Security Policy）にも反映されます。

| 項目 | 内容 |
|---|---|
| `site` | サイトの名前、URL、イベントの記録がある最初の年 |
| `region` | 地域の名前と、絞り込みに使うエリア（市町村との対応） |
| `operator` | 運営者の名前と連絡先 |
| `repositories` | フッターに出す GitHub のリポジトリ |
| `apiOrigin` | API の URL。**変えないと、山梨のイベントが表示されます** |
| `features` | 任意の機能の接続先。使わないものは `null` にします |
| `showFuji` | フッターとスライドに富士山の影絵を出すか |
| `extraImageHosts` | connpass 以外の画像の置き場所。アーカイブを使う場合は、その公開先のホスト名を入れます |

各項目の詳しい説明は [`shared/siteConfigType.ts`](../shared/siteConfigType.ts) にあります。間違えやすいのは次の項目です。

- `features.archiveSource`：アーカイブのリポジトリ名と同じにします。違っていると、アーカイブのイベントのページが開きません
- `features.analyticsToken`：自分の Cloudflare Web Analytics のトークンか、`null` にします
- `features.icalSourceUrl`：カレンダーのファイルを置いた URL にします。このサイトの `/event.ics` で、その中身を返します
- `features.icalUrl`：購読用に案内する URL です。`https://（サイトのホスト名）/event.ics` にします。登録した人が使い続けるので、公開した後は変えないでください
- `region.areas` の `key`：URL に使われるので、公開した後は変えないでください

### 2. 開催レポート

`src/data/eventReports.ts` の `EVENT_REPORTS` から**山梨の記事を消して**、自分の地域のものに入れ替えます。なければ空（`[]`）にします。

### 3. 画像

- `public/`：アイコン（`favicon.ico`、`icon-*.png`、`apple-touch-icon.png`）と共有画像（`ogp*.png`）
- `src/assets/images/icon.png`：サイトのロゴ

### 4. 文章の見直し

次の内容は設定では変わりません。自分のサイトに合わなければ、直接書き換えてください。

- `src/routes/Guide.tsx`：「はじめての方へ」。個人で運営していること、情報の集め方など
- `README.md`、`docs/WIDGETS.md`：サイトの名前と URL

`yamanashi-event-hub.` や `yamanashi-hub` で始まる名前がプログラムに残っていますが、画面には出ない内部用の名前なので、そのままで問題ありません。

## 公開する前の確認

- [ ] ブラウザの開発者ツールの「ネットワーク」に、`yamanashi.dev` への通信が出ていない
- [ ] 公開した環境で、コンソールに Content Security Policy のエラーが出ていない（開発サーバーでは確認できません）
- [ ] 各ページとフッターに、山梨の内容や画像が残っていない
- [ ] `npm run lint` と `npm run build` が通る

`npm run test:run` は、山梨の設定を前提にしたテストがあるため、書き換えると一部が失敗します。自分の地域に合わせて直してください。

## 元のリポジトリの更新を取り込む

```sh
git remote add upstream https://github.com/yuukis/yamanashi-event-frontend.git
git fetch upstream
git merge upstream/main
```

`site.config.ts`、`src/data/eventReports.ts`、画像は競合することがあります。自分の地域の内容を残してください。

## ライセンス

このリポジトリと API は [Apache License 2.0](../LICENSE) です。`LICENSE` は残し、変更したことがわかるようにしてください。

ほかのリポジトリは、それぞれの `LICENSE` を確認してください。`yamanashi-event-archive` でライセンスの対象になるのは、プログラムと設定などです。イベントの説明文や画像（`content/` と `public/assets/`）は対象外なので、自分の地域のものに入れ替えてください。

## 相談・連絡先

わからないことがあれば、[Issue](https://github.com/yuukis/yamanashi-event-frontend/issues) か X（[@yuuki_maxio](https://x.com/yuuki_maxio)）でお気軽にどうぞ。ほかの地域で公開したときも、教えてもらえるとうれしいです。
