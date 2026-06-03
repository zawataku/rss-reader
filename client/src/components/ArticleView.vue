<script setup>
defineProps({
  article: { type: Object, default: null },
});

const emit = defineEmits(['toggle-read']);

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
  <section class="article-view">
    <div v-if="!article" class="reader-empty">
      <p>左の一覧から記事を選んでください。</p>
    </div>

    <article v-else class="reader">
      <header class="reader-header">
        <h2 class="reader-title">{{ article.title }}</h2>
        <div class="reader-meta">
          <span>{{ article.feedTitle }}</span>
          <span v-if="article.publishedAt">・{{ formatDate(article.publishedAt) }}</span>
        </div>
        <div class="reader-actions">
          <a v-if="article.link" :href="article.link" target="_blank" rel="noopener" class="btn btn-primary">
            元記事を開く
          </a>
          <button class="btn" @click="emit('toggle-read', article)">
            {{ article.isRead ? '未読にする' : '既読にする' }}
          </button>
        </div>
      </header>

      <div class="reader-body">
        <p v-if="article.summary">{{ article.summary }}</p>
        <p v-else class="reader-empty-body">
          本文の要約はありません。「元記事を開く」から全文を読めます。
        </p>
      </div>
    </article>
  </section>
</template>
