import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import feedsRouter from './routes/feeds.js';
import foldersRouter from './routes/folders.js';
import articlesRouter from './routes/articles.js';
import { refreshAll } from './fetcher.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.json());

app.use('/api/feeds', feedsRouter);
app.use('/api/folders', foldersRouter);
app.use('/api/articles', articlesRouter);

// 全フィードを手動で更新する。
app.post('/api/refresh', async (_req, res) => {
  const results = await refreshAll();
  res.json({ ok: true, results });
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// 本番環境では、ビルド済みのVueアプリをAPIと同一オリジンから配信する。
// これによりPWAのサービスワーカーのスコープが単純になり、CORSも完全に回避できる。
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`rss-reader server listening on http://localhost:${PORT}`);
});

// バックグラウンドで定期的に新着記事を取得する（デフォルト: 15分ごと）。
const intervalMin = Number(process.env.REFRESH_INTERVAL_MIN || 15);
if (intervalMin > 0) {
  setInterval(
    () => {
      refreshAll().catch((err) => console.error('Scheduled refresh failed:', err));
    },
    intervalMin * 60 * 1000,
  );
}
