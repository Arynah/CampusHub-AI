<template>
  <div class="od-page" v-loading="loading">
    <el-button text @click="$router.push('/orders')">
      <el-icon><ArrowLeft /></el-icon> 返回订单列表
    </el-button>

    <template v-if="order">
      <div class="od-header">
        <span class="status-badge" :style="stStyle">{{ stLabel }}</span>
        <h2>{{ order.task?.title }}</h2>
      </div>

      <!-- 订单信息 -->
      <div class="section">
        <h3>订单信息</h3>
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="订单编号">#{{ order.orderId }}</el-descriptions-item>
          <el-descriptions-item label="酬劳" v-if="order.task?.reward">
            ¥{{ order.task.reward }}
          </el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ fmt(order.createTime) }}</el-descriptions-item>
          <el-descriptions-item label="接单时间">{{ fmt(order.acceptTime) }}</el-descriptions-item>
          <el-descriptions-item label="完成时间" v-if="order.finishTime">{{ fmt(order.finishTime) }}</el-descriptions-item>
          <el-descriptions-item label="取消原因" v-if="order.cancelReason">{{ order.cancelReason }}</el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 双方信息 -->
      <el-row :gutter="20">
        <el-col :span="12">
          <div class="section">
            <h3>发布者</h3>
            <div class="user-row">
              <el-avatar :size="36">{{ order.publisher?.nickname?.charAt(0) }}</el-avatar>
              <div>
                <div class="uname">{{ order.publisher?.nickname }}</div>
                <div class="umeta" v-if="order.publisher?.dormitory">{{ order.publisher.dormitory }}</div>
              </div>
            </div>
          </div>
        </el-col>
        <el-col :span="12">
          <div class="section">
            <h3>接单者</h3>
            <div class="user-row" v-if="order.receiver">
              <el-avatar :size="36">{{ order.receiver?.nickname?.charAt(0) }}</el-avatar>
              <div>
                <div class="uname">{{ order.receiver?.nickname }}</div>
                <div class="umeta" v-if="order.receiver?.dormitory">{{ order.receiver.dormitory }}</div>
              </div>
            </div>
            <div v-else class="no-receiver">等待接单</div>
          </div>
        </el-col>
      </el-row>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft } from '@element-plus/icons-vue';
import api from '@/api/request';

const route = useRoute();
const router = useRouter();
const order = ref(null);
const loading = ref(true);

const sm = {
  ACCEPTED:'进行中', IN_PROGRESS:'进行中', PENDING_CONFIRM:'待确认',
  COMPLETED:'已完成', CANCELLED:'已取消', DISPUTED:'争议中',
};
const ss = {
  ACCEPTED:{ color:'#409eff', bg:'#ecf5ff' }, IN_PROGRESS:{ color:'#409eff', bg:'#ecf5ff' },
  PENDING_CONFIRM:{ color:'#e6a23c', bg:'#fdf6ec' }, COMPLETED:{ color:'#67c23a', bg:'#f0f9eb' },
  CANCELLED:{ color:'#909399', bg:'#f4f4f5' }, DISPUTED:{ color:'#f56c6c', bg:'#fef0f0' },
};
const stLabel = computed(() => sm[order.value?.status] || order.value?.status);
const stStyle = computed(() => {
  const s = ss[order.value?.status] || { color:'#999', bg:'#f5f5f5' };
  return { color:s.color, background:s.bg, border:`1px solid ${s.color}`, padding:'2px 8px', borderRadius:'3px', fontSize:'11px' };
});

function fmt(t) { return t ? new Date(t).toLocaleString('zh-CN') : '-'; }

async function load() {
  loading.value = true;
  try {
    const res = await api.get(`/orders/${route.params.orderId}`);
    if (res.code === 200) order.value = res.data;
  } catch { /* */ }
  finally { loading.value = false; }
}

onMounted(() => load());
</script>

<style scoped>
.od-page { max-width: 720px; margin: 0 auto; }
.od-header { margin: 16px 0 20px; display: flex; align-items: center; gap: 12px; }
.od-header h2 { margin: 0; font-size: 20px; }
.section {
  background: #fff; border-radius: 10px; padding: 18px; margin-bottom: 14px;
  border: 1px solid #f0f0f0;
}
.section h3 { margin: 0 0 12px; font-size: 15px; color: #666; }
.user-row { display: flex; align-items: center; gap: 12px; }
.uname { font-weight: 600; }
.umeta { font-size: 12px; color: #999; }
.no-receiver { color: #bbb; }
</style>
