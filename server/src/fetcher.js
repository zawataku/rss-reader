import Parser from 'rss-parser';
import * as cheerio from 'cheerio';
import db from './db.js';

const rssParser = new Parser({ timeout: 15000 });
const USER_AGENT = 'rss-reader/1.0 (+self-hosted)';

// ---------------------------------------------------------------------------
// RSS / Atom
// ---------------------------------------------------------------------------

export async function fetchRss(feedUrl) {
  const feed = await rssParser.parseURL(feedUrl);
  const items = (feed.items || []).map((item) => ({
    // 本来の guid を優先し、無ければ link を使うことで重複保存を防ぐ。
    guid: item.guid || item.id || item.link || item.title,
    title: item.title || '(no title)',
    link: item.link || null,
    summary: item.contentSnippet || stripHtml(item.content) || null,
    published_at: normalizeDate(item.isoDate || item.pubDate),
  }));
  return { title: feed.title || feedUrl, siteUrl: feed.link || null, items };
}

// ---------------------------------------------------------------------------
// スクレイピング（RSSを提供していないサイト向け）
// ---------------------------------------------------------------------------
//
// スクレイプ設定はフィードに保存される小さなJSONオブジェクト:
//   {
//     "item":    "article.post",   // 各記事コンテナのCSSセレクタ
//     "title":   "h2 a",           // タイトルテキストのセレクタ（item基準の相対指定）
//     "link":    "h2 a",           // リンク<a>のセレクタ（item基準の相対指定）
//     "summary": "p.excerpt"       // 短い要約のセレクタ（任意）
//   }
// "title"/"link" を省略した場合は item 要素そのものを使う。

export async function fetchScrape(pageUrl, selectors) {
  const res = await fetch(pageUrl, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`Failed to fetch page: HTTP ${res.status}`);
  }
  const html = await res.text();
  const $ = cheerio.load(html);

  const cfg = typeof selectors === 'string' ? JSON.parse(selectors) : selectors || {};
  if (!cfg.item) {
    throw new Error('Scrape config requires an "item" selector');
  }

  const items = [];
  const seen = new Set();

  $(cfg.item).each((_, el) => {
    const $el = $(el);

    const $titleEl = cfg.title ? $el.find(cfg.title).first() : $el;
    const $linkEl = cfg.link ? $el.find(cfg.link).first() : $el;

    const title = ($titleEl.text() || '').trim();
    let href = $linkEl.attr('href') || $linkEl.find('a').first().attr('href') || null;
    const summary = cfg.summary ? ($el.find(cfg.summary).first().text() || '').trim() : null;

    if (href) {
      // 相対URLを取得元ページを基準に絶対URLへ解決する。
      try {
        href = new URL(href, pageUrl).href;
      } catch {
        /* パースできない場合は href をそのままにする */
      }
    }

    if (!title || !href) return;
    if (seen.has(href)) return;
    seen.add(href);

    items.push({
      guid: href, // スクレイプ記事では絶対リンクを安定したIDとして使う
      title,
      link: href,
      summary: summary || null,
      published_at: null, // ページは信頼できる日付を持つことが稀なので取得時刻にフォールバックする
    });
  });

  return { items };
}

// 「セレクタのテスト」UIで使用し、スクレイプフィードを保存する前に
// 取得される内容をユーザーがプレビューできるようにする。
export async function previewScrape(pageUrl, selectors) {
  const { items } = await fetchScrape(pageUrl, selectors);
  return { count: items.length, items: items.slice(0, 10) };
}

// ---------------------------------------------------------------------------
// 取得した記事の永続化
// ---------------------------------------------------------------------------

const insertArticle = db.prepare(`
  INSERT OR IGNORE INTO articles (feed_id, guid, title, link, summary, published_at)
  VALUES (@feed_id, @guid, @title, @link, @summary, @published_at)
`);

const touchFeedOk = db.prepare(
  `UPDATE feeds SET last_fetched_at = datetime('now'), last_error = NULL WHERE id = ?`,
);
const touchFeedErr = db.prepare(
  `UPDATE feeds SET last_fetched_at = datetime('now'), last_error = ? WHERE id = ?`,
);

// 1つのフィードを取得し、新着記事を保存する。新たに挿入された記事数を返す。
// 例外は投げない — エラーはフィードの行に記録される。
export async function refreshFeed(feed) {
  try {
    const result =
      feed.type === 'scrape'
        ? await fetchScrape(feed.feed_url, feed.selectors)
        : await fetchRss(feed.feed_url);

    const insertMany = db.transaction((items) => {
      let added = 0;
      for (const item of items) {
        const info = insertArticle.run({ feed_id: feed.id, ...item });
        added += info.changes;
      }
      return added;
    });

    const added = insertMany(result.items);
    touchFeedOk.run(feed.id);
    return { ok: true, added };
  } catch (err) {
    touchFeedErr.run(String(err.message || err), feed.id);
    return { ok: false, error: String(err.message || err) };
  }
}

export async function refreshAll() {
  const feeds = db.prepare('SELECT * FROM feeds').all();
  const results = [];
  for (const feed of feeds) {
    results.push({ id: feed.id, ...(await refreshFeed(feed)) });
  }
  return results;
}

// ---------------------------------------------------------------------------
// ヘルパー
// ---------------------------------------------------------------------------

function stripHtml(html) {
  if (!html) return null;
  return cheerio.load(html).root().text().trim() || null;
}

function normalizeDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
