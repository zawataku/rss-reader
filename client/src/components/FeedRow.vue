<script setup>
// サイドバーの1フィード行。フォルダ内・未分類のどちらでも使い回す。
// 行をドラッグしてフォルダ（またはフォルダ外）にドロップすると移動できる。
const props = defineProps({
  feed: { type: Object, required: true },
  active: { type: Boolean, default: false },
  refreshing: { type: Boolean, default: false },
});

const emit = defineEmits(['select', 'refresh-feed', 'delete', 'dragstart', 'dragend']);

function onDragStart(event) {
  // dataTransfer にもIDを載せておく（ブラウザがドラッグを成立させるために必要）。
  event.dataTransfer.setData('text/plain', String(props.feed.id));
  event.dataTransfer.effectAllowed = 'move';
  emit('dragstart', props.feed);
}
</script>

<template>
  <div
    class="feed-row"
    :class="{ nested: feed.folderId != null }"
    draggable="true"
    @dragstart="onDragStart"
    @dragend="emit('dragend')"
  >
    <span class="feed-grip" title="ドラッグでフォルダへ移動">⋮⋮</span>
    <button class="feed-item" :class="{ active }" @click="emit('select', feed.id)">
      <span class="feed-title">
        <span class="feed-type" :class="feed.type">{{ feed.type === 'scrape' ? 'WEB' : 'RSS' }}</span>
        {{ feed.title }}
      </span>
      <span class="feed-item-right">
        <span v-if="feed.lastError" class="feed-error" :title="`取得エラー: ${feed.lastError}`">!</span>
        <span v-if="feed.unreadCount > 0" class="badge">{{ feed.unreadCount }}</span>
      </span>
    </button>

    <button
      class="feed-refresh"
      :class="{ spinning: refreshing }"
      :disabled="refreshing"
      title="このフィードを更新"
      @click.stop="emit('refresh-feed', feed)"
    >⟳</button>
    <button class="feed-delete" title="このフィードを削除" @click.stop="emit('delete', feed)">×</button>
  </div>
</template>
