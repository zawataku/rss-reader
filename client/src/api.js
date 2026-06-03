// JSON API向けのfetchの薄いラッパー。すべてのリクエストは同一オリジン
// （Vite開発サーバーが /api を Express バックエンドへプロキシする）。

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  listFeeds: () => request('/api/feeds'),

  addRssFeed: (feedUrl, title) =>
    request('/api/feeds', {
      method: 'POST',
      body: JSON.stringify({ type: 'rss', feedUrl, title }),
    }),

  addScrapeFeed: (title, pageUrl, selectors) =>
    request('/api/feeds', {
      method: 'POST',
      body: JSON.stringify({ type: 'scrape', title, pageUrl, selectors }),
    }),

  previewScrape: (pageUrl, selectors) =>
    request('/api/feeds/preview-scrape', {
      method: 'POST',
      body: JSON.stringify({ pageUrl, selectors }),
    }),

  refreshFeed: (id) => request(`/api/feeds/${id}/refresh`, { method: 'POST' }),

  refreshAll: () => request('/api/refresh', { method: 'POST' }),

  deleteFeed: (id) => request(`/api/feeds/${id}`, { method: 'DELETE' }),

  // フィードを別フォルダへ移動する（folderId に null を渡すと未分類に戻す）。
  setFeedFolder: (id, folderId) =>
    request(`/api/feeds/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ folderId }),
    }),

  // --- フォルダ ---
  listFolders: () => request('/api/folders'),

  createFolder: (name) =>
    request('/api/folders', { method: 'POST', body: JSON.stringify({ name }) }),

  renameFolder: (id, name) =>
    request(`/api/folders/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),

  deleteFolder: (id) => request(`/api/folders/${id}`, { method: 'DELETE' }),

  listArticles: ({ feedId, folderId, filter } = {}) => {
    const params = new URLSearchParams();
    if (feedId) params.set('feedId', feedId);
    if (folderId) params.set('folderId', folderId);
    if (filter) params.set('filter', filter);
    return request(`/api/articles?${params.toString()}`);
  },

  setRead: (id, isRead) =>
    request(`/api/articles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isRead }),
    }),

  markAllRead: ({ feedId, folderId } = {}) => {
    const params = new URLSearchParams();
    if (feedId) params.set('feedId', feedId);
    if (folderId) params.set('folderId', folderId);
    return request(`/api/articles/mark-all-read?${params.toString()}`, { method: 'POST' });
  },
};
