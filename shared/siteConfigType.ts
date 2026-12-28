// site.config.ts の項目の型と説明。

export type AreaConfig = {
  // URL(?area=)に使う英数字の名前。公開後は変えないこと。'online' と 'other' は使えない
  key: string;
  // 絞り込みに出す名前
  label: string;
  // 市町村名と、そのローマ字(小文字。住所がローマ字で登録されたイベントの判定に使う。使わなければ null)
  municipalities: Record<string, string | null>;
};

export type SiteConfig = {
  site: {
    name: string;
    // name の先頭のうち、ロゴで太字にする部分
    nameEmphasis: string;
    // ホーム画面に追加したときの短い名前
    shortName: string;
    // 末尾に / を付けない
    url: string;
    // イベントの記録がある最初の年
    firstEventYear: number;
  };
  region: {
    // 「○○のITコミュニティ」のように文中で使う名前
    name: string;
    // 住所の先頭に出てくる都道府県名
    prefecture: string;
    kana: string;
    romaji: string;
    // 絞り込みに出す順。「オンライン」と「その他」は自動で最後に付く
    areas: AreaConfig[];
  };
  operator: {
    name: string;
    profileUrl: string;
    // 掲載の相談などの連絡先
    xUrl: string;
  };
  // GitHub の「所有者/リポジトリ名」。フッターの一覧に、この順で出す
  repositories: {
    frontend: string;
    others: string[];
  };
  // 末尾に / を付けない
  apiOrigin: string;
  // 使わない機能は null にする。リンクやボタンも出なくなる
  features: {
    // connpass 以外の過去のイベントを持つ、アーカイブのリポジトリ名(uid の @ より後ろ)
    archiveSource: string | null;
    // サイト全体のカレンダー(iCalendar)を購読する URL。登録した人が使い続けるので、公開後は変えないこと
    icalUrl: string | null;
    // カレンダーのファイルが実際に置いてある URL。このサイトの /event.ics で、その中身を返す。
    // icalUrl でファイルを直接案内するときは null にする
    icalSourceUrl: string | null;
    // RSS を配信するサーバー
    feedOrigin: string | null;
    // プッシュ通知のサーバー。使うときは .env.sample の環境変数も設定する
    notifyOrigin: string | null;
    // 星を付けた記録をほかの端末へ引き継ぐサーバー
    syncOrigin: string | null;
    // 新着イベントを知らせる X のアカウント(@ は付けない)
    xAccount: string | null;
    // Cloudflare Web Analytics のトークン
    analyticsToken: string | null;
  };
  // フッターとスライドに富士山の影絵を出すか
  showFuji: boolean;
  // connpass 以外で、画像を読み込んでよいホスト名(ロゴやイベント画像の置き場所)
  extraImageHosts: string[];
};
