import express from 'express';
import db from '../db.js';
import { fetchRss, refreshFeed, previewScrape } from '../fetcher.js';

const router = express.Router();

// GET /api/feeds  ->  各フィードを未読件数付きで返す
router.get('/', (req, res) => {
  const feeds = db
    .prepare(
      `SELECT f.*,
              (SELECT COUNT(*) FROM articles a
                WHERE a.feed_id = f.id AND a.is_read = 0) AS unread_count
         FROM feeds f
        ORDER BY f.title COLLATE NOCASE`,
    )
    .all();
  res.json(feeds.map(serializeFeed));
});

// POST /api/feeds  ->  RSSフィードまたはスクレイプフィードを追加する
//   RSS:    { "type": "rss", "feedUrl": "https://...", "title"?: "..." }
//   scrape: { "type": "scrape", "title": "...", "pageUrl": "https://...",
//             "selectors": { "item": "...", "title": "...", "link": "..." } }
router.post('/', async (req, res) => {
  const { type = 'rss' } = req.body || {};

  try {
    if (type === 'scrape') {
      const { title, pageUrl, selectors } = req.body || {};
      if (!title || !pageUrl || !selectors || !selectors.item) {
        return res
          .status(400)
          .json({ error: 'title, pageUrl and selectors.item are required for scrape feeds' });
      }
      const info = insertFeed.run({
        title,
        type: 'scrape',
        feed_url: pageUrl,
        site_url: pageUrl,
        selectors: JSON.stringify(selectors),
      });
      return finishCreate(res, info.lastInsertRowid);
    }

    // デフォルト: RSS
    const { feedUrl } = req.body || {};
    let { title } = req.body || {};
    if (!feedUrl) {
      return res.status(400).json({ error: 'feedUrl is required for rss feeds' });
    }

    // フィードを一度試し読みして、タイトルを自動補完し、不正なURLを早期に弾く。
    let siteUrl = null;
    try {
      const probed = await fetchRss(feedUrl);
      if (!title) title = probed.title;
      siteUrl = probed.siteUrl;
    } catch (err) {
      return res.status(400).json({ error: `Could not read feed: ${err.message}` });
    }

    const info = insertFeed.run({
      title: title || feedUrl,
      type: 'rss',
      feed_url: feedUrl,
      site_url: siteUrl,
      selectors: null,
    });
    return finishCreate(res, info.lastInsertRowid);
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'This feed already exists' });
    }
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/feeds/preview-scrape  ->  保存前にセレクタをテストする
//   { "pageUrl": "...", "selectors": { ... } }
router.post('/preview-scrape', async (req, res) => {
  const { pageUrl, selectors } = req.body || {};
  if (!pageUrl || !selectors || !selectors.item) {
    return res.status(400).json({ error: 'pageUrl and selectors.item are required' });
  }
  try {
    const preview = await previewScrape(pageUrl, selectors);
    res.json(preview);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/feeds/:id  ->  フィードのフォルダを変更する { "folderId": 数値 | null }
//   folderId を null（または省略）にすると未分類に戻す。
router.patch('/:id', (req, res) => {
  const raw = req.body?.folderId;
  const folderId = raw === null || raw === undefined || raw === '' ? null : Number(raw);
  if (folderId !== null && !db.prepare('SELECT 1 FROM folders WHERE id = ?').get(folderId)) {
    return res.status(400).json({ error: 'Folder not found' });
  }
  const info = db.prepare('UPDATE feeds SET folder_id = ? WHERE id = ?').run(folderId, req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Feed not found' });
  res.json(serializeFeed(getFeed.get(req.params.id)));
});

// POST /api/feeds/:id/refresh  ->  単一フィードを今すぐ更新する
router.post('/:id/refresh', async (req, res) => {
  const feed = getFeed.get(req.params.id);
  if (!feed) return res.status(404).json({ error: 'Feed not found' });
  const result = await refreshFeed(feed);
  res.json(result);
});

// DELETE /api/feeds/:id  ->  フィードとその記事を削除する（ON DELETE CASCADE）
router.delete('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM feeds WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Feed not found' });
  res.json({ ok: true });
});

// --- プリペアドステートメントとヘルパー ----------------------------------------

const insertFeed = db.prepare(`
  INSERT INTO feeds (title, type, feed_url, site_url, selectors)
  VALUES (@title, @type, @feed_url, @site_url, @selectors)
`);

const getFeed = db.prepare('SELECT * FROM feeds WHERE id = ?');

async function finishCreate(res, id) {
  const feed = getFeed.get(id);
  // 追加直後にフィードが空にならないよう、記事をすぐ取得する。
  await refreshFeed(feed);
  res.status(201).json(serializeFeed(getFeed.get(id)));
}

function serializeFeed(feed) {
  return {
    id: feed.id,
    title: feed.title,
    type: feed.type,
    folderId: feed.folder_id ?? null,
    feedUrl: feed.feed_url,
    siteUrl: feed.site_url,
    selectors: feed.selectors ? JSON.parse(feed.selectors) : null,
    lastFetchedAt: feed.last_fetched_at,
    lastError: feed.last_error,
    unreadCount: feed.unread_count ?? 0,
  };
}

export default router;
