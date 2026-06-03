import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// データベースはデフォルトで server/data/rss.db に置かれる。小規模なセルフホスト
// リーダーには単一ファイルで十分であり、バックアップも簡単になる。
const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'rss.db');
const db = new Database(dbPath);

// WALは読み書きの並行性を高める。外部キーは接続ごとに有効化する必要があり、
// これによりフィード削除時に記事へ ON DELETE CASCADE が機能する。
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  -- フォルダ（購読フィードをまとめる入れ物）。Google Reader のように
  -- サイドバーでフィードをグループ化するために使う。
  CREATE TABLE IF NOT EXISTS folders (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS feeds (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    title           TEXT NOT NULL,
    type            TEXT NOT NULL DEFAULT 'rss',  -- 'rss' | 'scrape'
    feed_url        TEXT NOT NULL,                -- RSS/AtomのURL、スクレイプ時はページのURL
    site_url        TEXT,
    selectors       TEXT,                         -- JSON形式のスクレイプ設定（type = 'scrape'）
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    last_fetched_at TEXT,
    last_error      TEXT
  );

  CREATE TABLE IF NOT EXISTS articles (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    feed_id      INTEGER NOT NULL,
    guid         TEXT NOT NULL,                 -- フィードごとの安定したID（guidまたはlink）
    title        TEXT,
    link         TEXT,
    summary      TEXT,
    published_at TEXT,
    is_read      INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (feed_id, guid),
    FOREIGN KEY (feed_id) REFERENCES feeds (id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_articles_feed ON articles (feed_id);
  CREATE INDEX IF NOT EXISTS idx_articles_read ON articles (is_read);
`);

// マイグレーション: feeds に folder_id 列を追加する。CREATE TABLE では既存DBの
// テーブルは変更されないため、列の有無を確認してから ALTER する。フォルダを削除
// してもフィード自体は残るよう ON DELETE SET NULL とする（既定値NULLなので追加可）。
const feedColumns = db.prepare(`PRAGMA table_info(feeds)`).all();
if (!feedColumns.some((c) => c.name === 'folder_id')) {
  db.exec(
    `ALTER TABLE feeds ADD COLUMN folder_id INTEGER REFERENCES folders (id) ON DELETE SET NULL`,
  );
}

db.exec(`CREATE INDEX IF NOT EXISTS idx_feeds_folder ON feeds (folder_id);`);

export default db;
