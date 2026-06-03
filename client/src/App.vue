<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { api } from './api.js';
import FeedSidebar from './components/FeedSidebar.vue';
import ArticleList from './components/ArticleList.vue';
import ArticleView from './components/ArticleView.vue';
import AddFeedDialog from './components/AddFeedDialog.vue';

const feeds = ref([]);
const folders = ref([]);
const articles = ref([]);
const selectedFeedId = ref(null); // null = フィード未選択
const selectedFolderId = ref(null); // null = フォルダ未選択（両方nullなら「すべての記事」）
const selectedArticle = ref(null);
const filter = ref('unread'); // 'unread'（未読） | 'all'（すべて）
const loadingArticles = ref(false);
const showAddDialog = ref(false);
const error = ref('');
// 単一フィードの更新が進行中のフィードID（各行のスピナー表示に使う）。
const refreshingFeedIds = reactive(new Set());

const totalUnread = computed(() => feeds.value.reduce((sum, f) => sum + (f.unreadCount || 0), 0));

async function loadFeeds() {
  try {
    feeds.value = await api.listFeeds();
  } catch (err) {
    error.value = err.message;
  }
}

async function loadFolders() {
  try {
    folders.value = await api.listFolders();
  } catch (err) {
    error.value = err.message;
  }
}

async function loadArticles() {
  loadingArticles.value = true;
  try {
    articles.value = await api.listArticles({
      feedId: selectedFeedId.value ?? undefined,
      folderId: selectedFolderId.value ?? undefined,
      filter: filter.value,
    });
  } catch (err) {
    error.value = err.message;
  } finally {
    loadingArticles.value = false;
  }
}

async function selectFeed(id) {
  selectedFeedId.value = id;
  selectedFolderId.value = null;
  selectedArticle.value = null;
  await loadArticles();
}

async function selectFolder(id) {
  selectedFolderId.value = id;
  selectedFeedId.value = null;
  selectedArticle.value = null;
  await loadArticles();
}

async function setFilter(value) {
  filter.value = value;
  await loadArticles();
}

async function selectArticle(article) {
  selectedArticle.value = article;
  // 記事を開くと既読にする。
  if (!article.isRead) {
    article.isRead = true;
    await api.setRead(article.id, true).catch(() => {});
    await loadFeeds();
    // 「未読」表示では、既読になった記事を一覧から取り除く。
    if (filter.value === 'unread') {
      articles.value = articles.value.filter((a) => a.id !== article.id);
    }
  }
}

async function toggleRead(article) {
  const next = !article.isRead;
  article.isRead = next;
  await api.setRead(article.id, next).catch(() => {});
  await loadFeeds();
  if (filter.value === 'unread' && next) {
    articles.value = articles.value.filter((a) => a.id !== article.id);
  }
}

async function refreshAll() {
  error.value = '';
  try {
    await api.refreshAll();
    await loadFeeds();
    await loadArticles();
  } catch (err) {
    error.value = err.message;
  }
}

async function refreshFeed(feed) {
  if (refreshingFeedIds.has(feed.id)) return;
  error.value = '';
  refreshingFeedIds.add(feed.id);
  try {
    const result = await api.refreshFeed(feed.id);
    if (result && result.ok === false) {
      error.value = `「${feed.title}」の更新に失敗しました: ${result.error}`;
    }
    await loadFeeds();
    // 更新したフィードが現在表示中の場合のみ、記事一覧を再読み込みする。
    if (selectedFeedId.value === null || selectedFeedId.value === feed.id) {
      await loadArticles();
    }
  } catch (err) {
    error.value = err.message;
  } finally {
    refreshingFeedIds.delete(feed.id);
  }
}

async function deleteFeed(feed) {
  if (!confirm(`「${feed.title}」を削除しますか？（記事もすべて削除されます）`)) return;
  try {
    await api.deleteFeed(feed.id);
    if (selectedFeedId.value === feed.id) selectedFeedId.value = null;
    await loadFeeds();
    await loadArticles();
  } catch (err) {
    error.value = err.message;
  }
}

async function markAllRead() {
  try {
    await api.markAllRead({
      feedId: selectedFeedId.value ?? undefined,
      folderId: selectedFolderId.value ?? undefined,
    });
    await loadFeeds();
    await loadArticles();
  } catch (err) {
    error.value = err.message;
  }
}

// --- フォルダ操作 ---

async function createFolder() {
  const name = prompt('新しいフォルダ名を入力してください');
  if (!name || !name.trim()) return;
  try {
    await api.createFolder(name.trim());
    await loadFolders();
  } catch (err) {
    error.value = err.message;
  }
}

async function renameFolder(folder) {
  const name = prompt('フォルダ名を変更', folder.name);
  if (!name || !name.trim() || name.trim() === folder.name) return;
  try {
    await api.renameFolder(folder.id, name.trim());
    await loadFolders();
  } catch (err) {
    error.value = err.message;
  }
}

async function deleteFolder(folder) {
  if (!confirm(`フォルダ「${folder.name}」を削除しますか？（中のフィードは未分類に戻ります）`)) return;
  try {
    await api.deleteFolder(folder.id);
    if (selectedFolderId.value === folder.id) selectedFolderId.value = null;
    await loadFolders();
    await loadFeeds();
    await loadArticles();
  } catch (err) {
    error.value = err.message;
  }
}

// フィードをフォルダへ移動する（folderId に null で未分類へ）。
async function setFeedFolder(feed, folderId) {
  try {
    await api.setFeedFolder(feed.id, folderId);
    await loadFeeds();
  } catch (err) {
    error.value = err.message;
  }
}

async function onFeedAdded() {
  showAddDialog.value = false;
  await loadFeeds();
  await loadArticles();
}

onMounted(async () => {
  await loadFolders();
  await loadFeeds();
  await loadArticles();
});
</script>

<template>
  <div class="app">
    <FeedSidebar
      :feeds="feeds"
      :folders="folders"
      :selected-feed-id="selectedFeedId"
      :selected-folder-id="selectedFolderId"
      :total-unread="totalUnread"
      :refreshing-feed-ids="refreshingFeedIds"
      @select="selectFeed"
      @select-folder="selectFolder"
      @delete="deleteFeed"
      @add="showAddDialog = true"
      @refresh-all="refreshAll"
      @refresh-feed="refreshFeed"
      @create-folder="createFolder"
      @rename-folder="renameFolder"
      @delete-folder="deleteFolder"
      @set-feed-folder="setFeedFolder"
    />

    <ArticleList
      :articles="articles"
      :selected-article-id="selectedArticle?.id ?? null"
      :filter="filter"
      :loading="loadingArticles"
      @select="selectArticle"
      @set-filter="setFilter"
      @mark-all-read="markAllRead"
    />

    <ArticleView :article="selectedArticle" @toggle-read="toggleRead" />

    <p v-if="error" class="global-error" @click="error = ''">{{ error }}（クリックで閉じる）</p>

    <AddFeedDialog v-if="showAddDialog" @close="showAddDialog = false" @added="onFeedAdded" />
  </div>
</template>
