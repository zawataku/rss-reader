<script setup>
defineProps({
  articles: { type: Array, required: true },
  selectedArticleId: { type: [Number, null], default: null },
  filter: { type: String, default: 'all' },
  loading: { type: Boolean, default: false },
});

const emit = defineEmits(['select', 'set-filter', 'mark-all-read']);

function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
</script>

<template>
  <section class="article-list">
    <div class="list-toolbar">
      <div class="filter-group">
        <button
          class="btn-toggle"
          :class="{ active: filter === 'unread' }"
          @click="emit('set-filter', 'unread')"
        >未読</button>
        <button
          class="btn-toggle"
          :class="{ active: filter === 'all' }"
          @click="emit('set-filter', 'all')"
        >すべて</button>
      </div>
      <button class="btn" @click="emit('mark-all-read')">すべて既読</button>
    </div>

    <div class="list-body">
      <p v-if="loading" class="list-status">読み込み中…</p>
      <p v-else-if="articles.length === 0" class="list-status">記事がありません。</p>

      <button
        v-for="article in articles"
        :key="article.id"
        class="article-item"
        :class="{ active: selectedArticleId === article.id, unread: !article.isRead }"
        @click="emit('select', article)"
      >
        <span class="article-item-title">{{ article.title }}</span>
        <span class="article-item-meta">
          <span class="article-item-feed">{{ article.feedTitle }}</span>
          <span v-if="article.publishedAt" class="article-item-date">{{ formatDate(article.publishedAt) }}</span>
        </span>
      </button>
    </div>
  </section>
</template>
