import express from 'express';
import db from '../db.js';

const router = express.Router();

// GET /api/folders  ->  全フォルダを名前順で返す
router.get('/', (_req, res) => {
  const folders = db.prepare('SELECT * FROM folders ORDER BY name COLLATE NOCASE').all();
  res.json(folders.map(serializeFolder));
});

// POST /api/folders  ->  フォルダを作成する { "name": "..." }
router.post('/', (req, res) => {
  const name = (req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'name is required' });
  const info = db.prepare('INSERT INTO folders (name) VALUES (?)').run(name);
  res.status(201).json(serializeFolder(getFolder.get(info.lastInsertRowid)));
});

// PATCH /api/folders/:id  ->  フォルダ名を変更する { "name": "..." }
router.patch('/:id', (req, res) => {
  const name = (req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'name is required' });
  const info = db.prepare('UPDATE folders SET name = ? WHERE id = ?').run(name, req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Folder not found' });
  res.json(serializeFolder(getFolder.get(req.params.id)));
});

// DELETE /api/folders/:id  ->  フォルダを削除する。
// 中のフィードは削除されず、folder_id が NULL（未分類）に戻る（ON DELETE SET NULL）。
router.delete('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM folders WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Folder not found' });
  res.json({ ok: true });
});

const getFolder = db.prepare('SELECT * FROM folders WHERE id = ?');

function serializeFolder(folder) {
  return { id: folder.id, name: folder.name };
}

export default router;
