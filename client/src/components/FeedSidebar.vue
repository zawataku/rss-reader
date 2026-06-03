<script setup>
import { computed, reactive, ref } from 'vue';
import FeedRow from './FeedRow.vue';

const props = defineProps({
  feeds: { type: Array, required: true },
  folders: { type: Array, default: () => [] },
  selectedFeedId: { type: [Number, null], default: null },
  selectedFolderId: { type: [Number, null], default: null },
  totalUnread: { type: Number, default: 0 },
  // 現在更新中のフィードIDの集合。各行でスピナーを表示するために使う。
  refreshingFeedIds: { type: Set, default: () => new Set() },
});

const emit = defineEmits([
  'select',
  'select-folder',
  'delete',
  'add',
  'refresh-all',
  'refresh-feed',
  'create-folder',
  'rename-folder',
  'delete-folder',
  'set-feed-folder',
]);

// フォルダの折りたたみ状態。リロードしても保つよう localStorage に保存する。
const COLLAPSE_KEY = 'rss-collapsed-folders';
const collapsed = reactive(new Set(loadCollapsed()));

function loadCollapsed() {
  try {
    return JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '[]');
  } catch {
    return [];
  }
}

function toggleCollapse(folderId) {
  if (collapsed.has(folderId)) collapsed.delete(folderId);
  else collapsed.add(folderId);
  localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...collapsed]));
}

// フォルダIDごとのフィード一覧。
const feedsByFolder = computed(() => {
  const map = new Map();
  for (const feed of props.feeds) {
    if (feed.folderId == null) continue;
    if (!map.has(feed.folderId)) map.set(feed.folderId, []);
    map.get(feed.folderId).push(feed);
  }
  return map;
});

// どのフォルダにも属さないフィード。
const looseFeeds = computed(() => props.feeds.filter((f) => f.folderId == null));

function folderUnread(folderId) {
  return (feedsByFolder.value.get(folderId) || []).reduce(
    (sum, f) => sum + (f.unreadCount || 0),
    0,
  );
}

const noSelection = computed(() => props.selectedFeedId === null && props.selectedFolderId === null);

// --- ドラッグ＆ドロップでフォルダ分け ---
// ドラッグ中のフィードと、現在ホバー中のドロップ先（フォルダID または 'unfiled'）。
const draggedFeed = ref(null);
const dropTarget = ref(null); // number（フォルダID） | 'unfiled' | null

function onDragStart(feed) {
  draggedFeed.value = feed;
}

function onDragEnd() {
  draggedFeed.value = null;
  dropTarget.value = null;
}

// target: フォルダID（数値） または null（未分類）
function onDrop(target) {
  const feed = draggedFeed.value;
  dropTarget.value = null;
  draggedFeed.value = null;
  if (!feed) return;
  // 既に同じ場所にあるなら何もしない。
  const current = feed.folderId ?? null;
  if (current === target) return;
  emit('set-feed-folder', feed, target);
}
</script>

<template>
  <aside class="sidebar">
    <div class="sidebar-header">
      <h1 class="logo">RSS Reader</h1>
      <div class="sidebar-actions">
        <button class="btn" title="すべて更新" @click="emit('refresh-all')">更新</button>
        <button class="btn btn-primary" title="フィードを追加" @click="emit('add')">＋ 追加</button>
      </div>
    </div>

    <nav class="feed-list" :class="{ dragging: draggedFeed }">
      <button class="feed-item" :class="{ active: noSelection }" @click="emit('select', null)">
        <span class="feed-title">すべての記事</span>
        <span v-if="totalUnread > 0" class="badge">{{ totalUnread }}</span>
      </button>

      <div class="folder-bar">
        <span class="folder-bar-label">フォルダ</span>
        <button class="folder-add" title="フォルダを作成" @click="emit('create-folder')">＋ フォルダ</button>
      </div>

      <p v-if="feeds.length === 0" class="empty-hint">
        まだフィードがありません。「＋ 追加」から登録してください。
      </p>

      <!-- フォルダ（折りたたみ可能・フィードのドロップ先） -->
      <div
        v-for="folder in folders"
        :key="`folder-${folder.id}`"
        class="folder"
        :class="{ 'drop-target': dropTarget === folder.id }"
        @dragover.prevent="dropTarget = folder.id"
        @drop.prevent="onDrop(folder.id)"
      >
        <div class="folder-row">
          <button
            class="folder-caret"
            :class="{ collapsed: collapsed.has(folder.id) }"
            :title="collapsed.has(folder.id) ? '展開' : '折りたたむ'"
            @click="toggleCollapse(folder.id)"
          >▾</button>
          <button
            class="feed-item folder-name"
            :class="{ active: selectedFolderId === folder.id }"
            @click="emit('select-folder', folder.id)"
          >
            <span class="feed-title">📁 {{ folder.name }}</span>
            <span v-if="folderUnread(folder.id) > 0" class="badge">{{ folderUnread(folder.id) }}</span>
          </button>
          <button class="feed-icon-btn" title="フォルダ名を変更" @click.stop="emit('rename-folder', folder)">✎</button>
          <button class="feed-icon-btn danger" title="フォルダを削除" @click.stop="emit('delete-folder', folder)">×</button>
        </div>

        <div v-show="!collapsed.has(folder.id)" class="folder-feeds">
          <FeedRow
            v-for="feed in feedsByFolder.get(folder.id) || []"
            :key="feed.id"
            :feed="feed"
            :active="selectedFeedId === feed.id"
            :refreshing="refreshingFeedIds.has(feed.id)"
            @select="emit('select', $event)"
            @refresh-feed="emit('refresh-feed', $event)"
            @delete="emit('delete', $event)"
            @dragstart="onDragStart"
            @dragend="onDragEnd"
          />
          <p v-if="!(feedsByFolder.get(folder.id) || []).length" class="folder-empty">
            ここにフィードをドロップ
          </p>
        </div>
      </div>

      <!-- 未分類のフィード（フォルダ外へ戻すドロップ先も兼ねる） -->
      <div
        class="unfiled"
        :class="{ 'drop-target': dropTarget === 'unfiled' }"
        @dragover.prevent="dropTarget = 'unfiled'"
        @drop.prevent="onDrop(null)"
      >
        <FeedRow
          v-for="feed in looseFeeds"
          :key="feed.id"
          :feed="feed"
          :active="selectedFeedId === feed.id"
          :refreshing="refreshingFeedIds.has(feed.id)"
          @select="emit('select', $event)"
          @refresh-feed="emit('refresh-feed', $event)"
          @delete="emit('delete', $event)"
          @dragstart="onDragStart"
          @dragend="onDragEnd"
        />
        <!-- ドラッグ中のみ、フォルダ外へ戻すための領域を示す。 -->
        <p v-if="draggedFeed && looseFeeds.length === 0" class="unfiled-hint">
          ここにドロップでフォルダ解除
        </p>
      </div>
    </nav>
  </aside>
</template>
