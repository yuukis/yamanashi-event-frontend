# OGP画像サーバー

イベントのページ（`/event/…`）とコミュニティのページ（`/groups/…`）が共有されたときに出す画像を、1つずつ作る小さなサーバーです。API（`api.event.yamanashi.dev`）と同じサーバーで動かします。

## 仕組み

```text
共有先 → hub.yamanashi.dev/ogp/event/415940.jpg?v=…   … functions/ogp/event/[file].ts
          ├ Cloudflare に保存済みなら、それを返す
          ├ api.event.yamanashi.dev/ogp/event/415940.jpg  … このサーバー
          │   └ 作ってあればそれを返し、なければ API から情報を取って作る
          └ 応答がなければ、イベント自身の画像、それもなければ /ogp.png
```

コミュニティの画像も同じ流れです（`hub.yamanashi.dev/ogp/group/jaws-ug-yamanashi.jpg?v=…` → `functions/ogp/group/[file].ts`）。応答がなければ `/ogp.png` を返します。

- `v` は、画像に出る内容（タイトル、日時、会場など）から決まります。内容が変わると URL も変わります。
- コミュニティの画像のキーワードは、/groups のテーマと同じく、ほとんどのコミュニティに付く語（「初心者歓迎」など）を除きます。除く語は全コミュニティの直近12か月から決まるため、1時間ごとに取り直し、変わったら同じ `v` でも作り直します。
- 画像は `cache` に1イベント・1コミュニティ1枚だけ残します（コミュニティは `cache/group`）。消しても、次に共有されたときに作り直します。
- デザインを変えたら、`shared/eventOgp.ts`（イベント）か `shared/groupOgp.ts`（コミュニティ）の `DESIGN_VERSION` を増やし、サイトとこのサーバーの両方を更新してください。
- X は共有カードの左下にタイトルを重ねるため、フッターの左側には何も置きません。フッターの高さは、その文字が上下中央あたりに来るように決めています。

## 手元で動かす

```bash
cd ogp
npm install
npm run fonts   # フォントを取得する（最初だけ）
npm run build
npm start
```

http://localhost:8002/ogp/event/415940.jpg と http://localhost:8002/ogp/group/jaws-ug-yamanashi.jpg で確認できます。

## サーバーに置く

Docker と Nginx が動いているサーバーで、sudo を使えるユーザーで実行します。API のファイルは変更しません。

### 1. 起動する

```bash
sudo git clone https://github.com/yuukis/yamanashi-event-frontend.git /opt/yamanashi-event-frontend
cd /opt/yamanashi-event-frontend/ogp
sudo docker compose up -d --build
curl -fsS -o /tmp/ogp.jpg -w '%{http_code} %{content_type}\n' http://127.0.0.1:8002/ogp/event/415940.jpg
```

`200 image/jpeg` と出れば動いています。

### 2. Nginx に加える

`/etc/nginx/sites-available/` にある `api.event.yamanashi.dev` の設定を開き、HTTPS の `server` ブロックにある `location / {` の前に足します。

```nginx
location /ogp/ {
    proxy_pass http://127.0.0.1:8002;
    proxy_set_header Host $host;
    proxy_read_timeout 15s;
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
curl -fsS -o /tmp/ogp.jpg -w '%{http_code} %{content_type}\n' https://api.event.yamanashi.dev/ogp/event/415940.jpg
```

### 更新する

```bash
cd /opt/yamanashi-event-frontend && sudo git pull && cd ogp && sudo docker compose build --pull && sudo docker compose up -d
```

`ogp/` を変える PR（Dependabot の更新も含む）は、マージしただけでは反映されません。上のコマンドで更新してください。イメージに入っている OS の部品は、同じ版のまま中身だけ更新されることもあるため、変更がなくても定期的に実行してください。

### 止める

```bash
cd /opt/yamanashi-event-frontend/ogp && sudo docker compose down
```

止めている間は、共有カードにイベント自身の画像が出ます。
