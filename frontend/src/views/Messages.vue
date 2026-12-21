<template>
  <div class="messages-page">
    <div class="page-header">
      <h2>消息中心</h2>
      <el-button text type="primary" :disabled="userStore.unreadCount === 0" @click="handleMarkAllRead">
        全部已读
      </el-button>
    </div>

    <!-- ═══ 消息列表 ═══ -->
    <div class="msg-list" v-loading="loading">
      <template v-if="messages.length > 0">
        <div
          v-for="m in messages" :key="m.messageId"
          :class="['msg-card', { unread: !m.isRead }]"
          @click="handleClick(m)"
        >
          <div class="msg-icon">
            <el-icon :size="20" :color="m.isRead ? '#ccc' : '#409eff'">
              <component :is="iconMap[m.type] || 'Bell'" />
            </el-icon>
          </div>
          <div class="msg-body">
            <div class="msg-title">
              <span class="title-text">
                {{ m.type === 'CHAT' ? (m.sender?.nickname || '用户') + ' 发来消息' : (m.title || '系统通知') }}
              </span>
              <span class="msg-time">{{ fmt(m.sendTime) }}</span>
            </div>
            <p class="msg-content">{{ m.content }}</p>
            <div class="msg-tags">
              <el-tag size="small" :type="tagType(m.type)">{{ typeLabel(m.type) }}</el-tag>
              <el-button v-if="m.type === 'CHAT' && m.senderId" size="small" text type="primary"
                @click.stop="router.push(`/chat/${m.senderId}`)">
                回复
              </el-button>
              <span v-if="!m.isRead" class="unread-dot" />
            </div>
          </div>
        </div>
      </template>
      <el-empty v-else-if="!loading" description="暂无消息" :image-size="60" />
    </div>

    <!-- ═══ 分页 ═══ -->
    <div class="pagination" v-if="total > 0">
      <el-pagination v-model:current-page="page" :page-size="size" :total="total"
        layout="prev, pager, next" background @current-change="loadMessages" />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { ElMessage } from 'element-plus';
import { Bell, ChatDotRound, Document, Star } from '@element-plus/icons-vue';
import api from '@/api/request';

const router = useRouter();
const userStore = useUserStore();

const messages    = ref([]);
const total       = ref(0);
const page        = ref(1);
const size        = ref(15);
const loading     = ref(false);

const iconMap = {
  SYSTEM_NOTIFICATION: Bell,
  ORDER_UPDATE: Document,
  REVIEW_NOTICE: Star,
  CHAT: ChatDotRound,
};
const typeMap = {
  SYSTEM_NOTIFICATION: '系统', ORDER_UPDATE: '订单', REVIEW_NOTICE: '评价', CHAT: '聊天',
};
function typeLabel(t) { return typeMap[t] || t; }
function tagType(t) {
  return { SYSTEM_NOTIFICATION:'info', ORDER_UPDATE:'', REVIEW_NOTICE:'success', CHAT:'' }[t] || 'info';
}
function fmt(t) { return t ? new Date(t).toLocaleString('zh-CN', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' }) : ''; }

// ── 加载 ──
async function loadMessages() {
  loading.value = true;
  try {
    const msgRes = await api.get('/messages', { params: { page: page.value, size: size.value } });
    if (msgRes.code === 200) {
      messages.value = msgRes.data.records;
      total.value    = msgRes.data.total;
    }
    await userStore.fetchUnread();
  } catch { messages.value = []; }
  finally { loading.value = false; }
}

// ── 点击 ──
async function handleClick(m) {
  if (!m.isRead) {
    try {
      await api.put(`/messages/${m.messageId}/read`);
      m.isRead = 1;
      userStore.unreadCount = Math.max(0, userStore.unreadCount - 1);
    } catch { /* */ }
  }
  // 聊天消息 → 跳转聊天页
  if (m.type === 'CHAT' && m.senderId) {
    router.push(`/chat/${m.senderId}`);
  }
}

// ── 全部已读 ──
async function handleMarkAllRead() {
  try {
    const res = await api.put('/messages/read-all');
    if (res.code === 200) {
      messages.value.forEach(m => m.isRead = 1);
      userStore.unreadCount = 0;
      ElMessage.success('已全部标记为已读');
    }
  } catch { /* */ }
}

onMounted(() => loadMessages());
</script>

<style scoped>
.messages-page { max-width: 700px; margin: 0 auto; }

.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.page-header h2 { margin: 0; }

.msg-list { min-height: 300px; }

.msg-card {
  display: flex; gap: 14px; padding: 16px 20px;
  background: #fff; border-radius: 8px; margin-bottom: 8px;
  border: 1px solid #f0f0f0; cursor: pointer;
  transition: background 0.15s;
}
.msg-card:hover { background: #fafafa; }
.msg-card.unread { background: #f0f7ff; border-left: 3px solid #409eff; }

.msg-icon { padding-top: 2px; flex-shrink: 0; }

.msg-body { flex: 1; min-width: 0; }
.msg-title { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.title-text { font-size: 14px; font-weight: 600; color: #333; }
.msg-time  { font-size: 12px; color: #bbb; white-space: nowrap; margin-left: 12px; }

.msg-content { color: #666; font-size: 13px; margin: 0 0 6px; line-height: 1.5; }

.msg-tags { display: flex; align-items: center; gap: 8px; }
.unread-dot {
  width: 6px; height: 6px; border-radius: 50%; background: #409eff;
}

.pagination { display: flex; justify-content: center; margin-top: 24px; }
</style>
