# RSS Reader (self-hosted)

シンプルなセルフホスト型RSSリーダーです。購読フィードと記事はSQLiteに保存され、ブラウザをリロードしても残ります。RSSが提供されていないサイトも、CSSセレクタによるスクレイピングで購読できます。

## 構成

| レイヤー | 技術 |
| --- | --- |
| フロントエンド | Vue 3 + Vite（素のCSSのみ。Tailwind / UIライブラリ不使用） |
| バックエンド | Node.js + Express |
| データベース | SQLite（`better-sqlite3`） |
| フィード取得 | RSS/Atom: `rss-parser` / スクレイピング: `cheerio` |
| 開発環境 | Docker Compose（単一Nodeコンテナ） |

フロントとAPIは**同一オリジン**で動かす設計です（本番はExpressがビルド済みフロントを配信）。これは将来のPWA化（Service Workerのスコープ簡素化・CORS回避・Web Push）を見据えたものです。`vite-plugin-pwa` の土台も入っています。

## 開発の始め方（Docker Compose）

1. コンテナを起動します（初回はイメージのビルドと `npm install` が走ります）:

   ```bash
   docker compose up
   ```

   - `npm install`（ルート＋両ワークスペース）はコンテナ起動時に自動実行されます。依存関係はnamed volumeにキャッシュされるため、2回目以降は高速です。
   - 起動すると `npm run dev` でフロントとAPIが同時に立ち上がります。

2. ブラウザでアクセスします:

   - フロント（Vite）: http://localhost:5173 ← こちらをブラウザで開きます
   - API（Express）: http://localhost:3000 （Viteが `/api` をプロキシ）

3. 終了するには `Ctrl+C`、後片付けは:

   ```bash
   docker compose down          # コンテナ停止
   docker compose down -v       # node_modules等のvolumeも削除
   ```

> ソースコードはホストからバインドマウントされるため、編集は即座に反映されます。`node_modules` はコンテナ内に保持され、ホスト（Windows）側のネイティブビルド（better-sqlite3）と衝突しません。

## 本番（セルフホスト）の起動

コンテナ内、またはローカルのNode環境で:

```bash
npm run build   # client/dist を生成
npm start       # Express が API とフロントを :3000 で配信
```

→ http://localhost:3000 にアクセス。

## 使い方

- **RSSフィードの追加**: 「＋ 追加」→「RSS / Atom」タブにフィードURLを入力。タイトルは自動取得されます。
- **RSSが無いサイトの追加**: 「＋ 追加」→「RSSの無いサイト」タブで以下を指定します。
  - フィード名（自分でつけるタグ名）
  - 記事一覧ページのURL
  - **記事のセレクタ**（各記事を囲む要素。例: `article.post`, `li.news-item`）
  - タイトル / リンク / 要約のセレクタ（記事要素からの相対。省略可）

  「テスト」ボタンで実際に取得される記事を確認してから保存できます。

- 記事を開くと自動で既読になります。フィードは15分ごとにバックグラウンド更新されます（「更新」ボタンで即時更新も可能）。

## スクレイピング設定の例

例: あるサイトの記事一覧が次のHTMLだとすると

```html
<ul class="news">
  <li class="item"><a href="/news/1">タイトル1</a></li>
  <li class="item"><a href="/news/2">タイトル2</a></li>
</ul>
```

- 記事のセレクタ: `li.item`
- タイトルのセレクタ: `a`
- リンクのセレクタ: `a`

相対URL（`/news/1`）はページURLを基準に絶対URLへ自動変換されます。

## 環境変数

| 変数 | 既定値 | 説明 |
| --- | --- | --- |
| `PORT` | `3000` | APIサーバーのポート |
| `DATA_DIR` | `server/data` | SQLiteファイルの保存先 |
| `REFRESH_INTERVAL_MIN` | `15` | バックグラウンド更新の間隔（分）。`0`で無効 |

## 注意

スクレイピングは対象サイトの利用規約・`robots.txt` を尊重してご利用ください。
