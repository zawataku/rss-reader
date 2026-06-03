import express from 'express';
import db from '../db.js';

const router = express.Router();

// GET /api/articles?feedId=&folderId=&filter=unread|all&limit=  ->  記事一覧を返す
router.get('/', (req, res) => {
  const { feedId, folderId, filter = 'all', limit = '200' } = req.query;

  const where = [];
  const params = {};
  if (feedId) {
    where.push('a.feed_id = @feedId');
    params.feedId = Number(feedId);
  } else if (folderId) {
    // フォルダ選択時はそのフォルダに属する全フィードの記事をまとめて表示する。
    where.push('f.folder_id = @folderId');
    params.folderId = Number(folderId);
  }
  if (filter === 'unread') {
    where.push('a.is_read = 0');
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT a.*, f.title AS feed_title
         FROM articles a
         JOIN feeds f ON f.id = a.feed_id
         ${whereSql}
        ORDER BY COALESCE(a.published_at, a.created_at) DESC
        LIMIT @limit`,
    )
    .all({ ...params, limit: Number(limit) });

  res.json(rows.map(serializeArticle));
});

// PATCH /api/articles/:id  ->  既読状態を更新する { "isRead": true|false }
router.patch('/:id', (req, res) => {
  const { isRead } = req.body || {};
  const info = db
    .prepare('UPDATE articles SET is_read = ? WHERE id = ?')
    .run(isRead ? 1 : 0, req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Article not found' });
  res.json({ ok: true });
});

// POST /api/articles/mark-all-read?feedId=&folderId=
//   feedId / folderId は任意。どちらも省略すると全フィードを既読にする。
router.post('/mark-all-read', (req, res) => {
  const { feedId, folderId } = req.query;
  let info;
  if (feedId) {
    info = db
      .prepare('UPDATE articles SET is_read = 1 WHERE feed_id = ? AND is_read = 0')
      .run(feedId);
  } else if (folderId) {
    info = db
      .prepare(
        `UPDATE articles SET is_read = 1
          WHERE is_read = 0
            AND feed_id IN (SELECT id FROM feeds WHERE folder_id = ?)`,
      )
      .run(folderId);
  } else {
    info = db.prepare('UPDATE articles SET is_read = 1 WHERE is_read = 0').run();
  }
  res.json({ ok: true, updated: info.changes });
});

function serializeArticle(a) {
  return {
    id: a.id,
    feedId: a.feed_id,
    feedTitle: a.feed_title,
    title: a.title,
    link: a.link,
    summary: a.summary,
    publishedAt: a.published_at,
    isRead: a.is_read === 1,
  };
}

export default router;
