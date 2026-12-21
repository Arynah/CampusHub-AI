<template>
  <div class="chat-page">
    <!-- 返回按钮 -->
    <div class="chat-header">
      <el-button text @click="$router.push('/messages')">
        <el-icon><ArrowLeft /></el-icon> 返回消息
      </el-button>
      <span class="peer-name">{{ peerName }}</span>
    </div>

    <!-- 消息列表 -->
    <div class="chat-messages" ref="msgListRef" v-loading="loading">
      <div v-if="messages.length === 0 && !loading" class="empty-chat">
        <el-empty description="暂无聊天记录，发送第一条消息吧" :image-size="80" />
      </div>

      <div
        v-for="m in messages" :key="m.messageId"
        :class="['msg-bubble', m.senderId === myId ? 'msg-mine' : 'msg-peer']"
      >
        <el-avatar :size="28" v-if="m.senderId !== myId">
          {{ m.sender?.nickname?.charAt(0) }}
        </el-avatar>
        <div class="bubble">
          <img v-if="m.imageUrl" :src="m.imageUrl" class="chat-img" />
          <span v-else>{{ m.content }}</span>
        </div>
        <el-avatar :size="28" v-if="m.senderId === myId">
          {{ userStore.nickname?.charAt(0) }}
        </el-avatar>
      </div>
    </div>

    <!-- 输入区 -->
    <div class="chat-input">
      <el-input
        v-model="input"
        placeholder="输入消息..."
        @keyup.enter="handleSend"
        :disabled="sending"
      >
        <template #append>
          <el-button :icon="Promotion" @click="handleSend" :loading="sending" />
        </template>
      </el-input>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, nextTick, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { ElMessage } from 'element-plus';
import { ArrowLeft, Promotion } from '@element-plus/icons-vue';
import api from '@/api/request';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

const peerId = ref(Number(route.params.peerId));
const peerName = ref('聊天');
const messages = ref([]);
const input = ref('');
const loading = ref(false);
const sending = ref(false);
const msgListRef = ref(null);
const myId = ref(userStore.userInfo?.userId);

// 加载聊天记录
async function loadMessages() {
  loading.value = true;
  try {
    const res = await api.get(`/chat/history/${peerId.value}`);
    if (res.code === 200) {
      messages.value = (res.data.records || []).reverse();
      // 从最后一条消息推断对方昵称
      const peerMsg = messages.value.find(m => m.senderId === peerId.value);
      if (peerMsg?.sender?.nickname) peerName.value = peerMsg.sender.nickname;
    }
  } catch { messages.value = []; }
  finally {
    loading.value = false;
    await nextTick();
    scrollBottom();
  }
}

function scrollBottom() {
  const el = msgListRef.value;
  if (el) el.scrollTop = el.scrollHeight;
}

async function handleSend() {
  const text = input.value.trim();
  if (!text || sending.value) return;

  sending.value = true;
  try {
    const res = await api.post('/chat/send', {
      receiverId: peerId.value,
      content: text,
    });
    if (res.code === 200) {
      // 本地追加消息
      messages.value.push({
        messageId: Date.now(),
        senderId: myId.value,
        content: text,
        type: 'CHAT',
        sendTime: new Date().toISOString(),
      });
      input.value = '';
      await nextTick();
      scrollBottom();
    }
  } catch { /* */ }
  finally { sending.value = false; }
}

onMounted(() => loadMessages());
</script>

<style scoped>
.chat-page {
  max-width: 650px; margin: 0 auto; display: flex; flex-direction: column;
  height: calc(100vh - 140px);
}

.chat-header {
  display: flex; align-items: center; gap: 12px; padding: 12px 0;
  border-bottom: 1px solid #f0f0f0; margin-bottom: 12px;
}
.peer-name { font-size: 16px; font-weight: 600; }

.chat-messages {
  flex: 1; overflow-y: auto; padding: 8px 0;
  display: flex; flex-direction: column; gap: 12px;
}

.empty-chat { margin: auto; }

.msg-bubble { display: flex; align-items: flex-end; gap: 8px; max-width: 80%; }
.msg-mine  { align-self: flex-end; flex-direction: row-reverse; }
.msg-peer  { align-self: flex-start; }

.bubble {
  padding: 8px 14px; border-radius: 14px; font-size: 14px;
  line-height: 1.5; word-break: break-word;
}
.msg-mine .bubble  { background: #409eff; color: #fff; border-bottom-right-radius: 4px; }
.msg-peer .bubble { background: #f0f0f0; color: #333; border-bottom-left-radius: 4px; }

.chat-img { max-width: 200px; border-radius: 8px; }

.chat-input { padding: 10px 0; background: #fff; border-top: 1px solid #f0f0f0; }
</style>
