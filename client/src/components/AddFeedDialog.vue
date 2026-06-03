<script setup>
import { ref, reactive } from 'vue';
import { api } from '../api.js';

const emit = defineEmits(['close', 'added']);

const mode = ref('rss'); // 'rss' | 'scrape'（スクレイプ）
const submitting = ref(false);
const error = ref('');

// --- RSSフォーム ---
const rssUrl = ref('');

// --- スクレイプフォーム ---
const scrape = reactive({
  title: '',
  pageUrl: '',
  item: '',
  titleSel: '',
  linkSel: '',
  summarySel: '',
});
const preview = ref(null);
const previewing = ref(false);

function selectorsFromForm() {
  const s = { item: scrape.item.trim() };
  if (scrape.titleSel.trim()) s.title = scrape.titleSel.trim();
  if (scrape.linkSel.trim()) s.link = scrape.linkSel.trim();
  if (scrape.summarySel.trim()) s.summary = scrape.summarySel.trim();
  return s;
}

async function runPreview() {
  error.value = '';
  preview.value = null;
  if (!scrape.pageUrl.trim() || !scrape.item.trim()) {
    error.value = 'ページURLと「記事のセレクタ」を入力してください。';
    return;
  }
  previewing.value = true;
  try {
    preview.value = await api.previewScrape(scrape.pageUrl.trim(), selectorsFromForm());
  } catch (err) {
    error.value = err.message;
  } finally {
    previewing.value = false;
  }
}

async function submit() {
  error.value = '';
  submitting.value = true;
  try {
    if (mode.value === 'rss') {
      if (!rssUrl.value.trim()) throw new Error('RSSのURLを入力してください。');
      await api.addRssFeed(rssUrl.value.trim());
    } else {
      if (!scrape.title.trim() || !scrape.pageUrl.trim() || !scrape.item.trim()) {
        throw new Error('フィード名・ページURL・記事のセレクタは必須です。');
      }
      await api.addScrapeFeed(scrape.title.trim(), scrape.pageUrl.trim(), selectorsFromForm());
    }
    emit('added');
  } catch (err) {
    error.value = err.message;
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h2>フィードを追加</h2>
        <button class="icon-btn" aria-label="閉じる" @click="emit('close')">×</button>
      </div>

      <div class="tabs">
        <button class="tab" :class="{ active: mode === 'rss' }" @click="mode = 'rss'">RSS / Atom</button>
        <button class="tab" :class="{ active: mode === 'scrape' }" @click="mode = 'scrape'">
          RSSの無いサイト
        </button>
      </div>

      <!-- RSSモード -->
      <form v-if="mode === 'rss'" class="form" @submit.prevent="submit">
        <label class="field">
          <span class="field-label">フィードURL</span>
          <input v-model="rssUrl" type="url" placeholder="https://example.com/feed.xml" />
          <span class="field-help">タイトルはフィードから自動取得します。</span>
        </label>
      </form>

      <!-- スクレイプモード -->
      <form v-else class="form" @submit.prevent="submit">
        <p class="form-intro">
          RSSが無いサイトは、記事一覧ページのHTMLからCSSセレクタで記事を取り出します。
          下の「テスト」で取得結果を確認してから保存できます。
        </p>

        <label class="field">
          <span class="field-label">フィード名</span>
          <input v-model="scrape.title" type="text" placeholder="例: 〇〇ニュース" />
        </label>

        <label class="field">
          <span class="field-label">記事一覧ページのURL</span>
          <input v-model="scrape.pageUrl" type="url" placeholder="https://example.com/news" />
        </label>

        <label class="field">
          <span class="field-label">記事のセレクタ（各記事の要素）<span class="req">必須</span></span>
          <input v-model="scrape.item" type="text" placeholder="例: article.post, li.news-item" />
        </label>

        <div class="field-row">
          <label class="field">
            <span class="field-label">タイトルのセレクタ</span>
            <input v-model="scrape.titleSel" type="text" placeholder="例: h2 a（省略可）" />
          </label>
          <label class="field">
            <span class="field-label">リンクのセレクタ</span>
            <input v-model="scrape.linkSel" type="text" placeholder="例: h2 a（省略可）" />
          </label>
        </div>

        <label class="field">
          <span class="field-label">要約のセレクタ（任意）</span>
          <input v-model="scrape.summarySel" type="text" placeholder="例: p.excerpt" />
        </label>

        <div class="preview-row">
          <button type="button" class="btn" :disabled="previewing" @click="runPreview">
            {{ previewing ? 'テスト中…' : 'テスト（取得結果を確認）' }}
          </button>
          <span v-if="preview" class="preview-count">{{ preview.count }} 件ヒット</span>
        </div>

        <ul v-if="preview && preview.items.length" class="preview-list">
          <li v-for="(it, i) in preview.items" :key="i">
            <span class="preview-title">{{ it.title }}</span>
            <span class="preview-link">{{ it.link }}</span>
          </li>
        </ul>
        <p v-else-if="preview" class="preview-empty">
          一致する記事が見つかりませんでした。セレクタを見直してください。
        </p>
      </form>

      <p v-if="error" class="form-error">{{ error }}</p>

      <div class="modal-footer">
        <button class="btn" @click="emit('close')">キャンセル</button>
        <button class="btn btn-primary" :disabled="submitting" @click="submit">
          {{ submitting ? '追加中…' : '追加' }}
        </button>
      </div>
    </div>
  </div>
</template>
