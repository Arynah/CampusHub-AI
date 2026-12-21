<template>
  <div class="orders-page">
    <h2>我的订单</h2>

    <!-- ═══ Tab 切换 ═══ -->
    <el-tabs v-model="role" @tab-change="handleTabChange" class="order-tabs">
      <el-tab-pane label="我接的单" name="receiver" />
      <el-tab-pane label="我发布的" name="publisher" />
      <el-tab-pane label="待评价" name="review" />
    </el-tabs>

    <!-- ═══ 订单列表 ═══ -->
    <div class="order-list" v-loading="loading">
      <template v-if="orders.length > 0">
        <div class="order-card" v-for="o in orders" :key="o.orderId || 'task-' + o.taskId">
          <!-- 顶部：状态 + 任务标题 -->
          <div class="card-top">
            <div class="task-title" @click="$router.push(o.orderId ? `/orders/${o.orderId}` : `/tasks/${o.taskId}`)">
              <span class="status-badge" :style="statusStyle(o.status)">{{ statusLabel(o.status) }}</span>
              <span>{{ o.task?.title }}</span>
            </div>
            <span class="reward" v-if="o.task?.reward">¥{{ o.task.reward }}</span>
          </div>

          <!-- 对方信息 -->
          <div class="card-mid">
            <div class="party" v-if="o.status !== 'TASK_OPEN' && o.status !== 'CANCELLED' || o.orderId">
              <span class="party-label">{{ role === 'receiver' ? '发布者' : role === 'review' ? '对方' : '接单者' }}</span>
              <el-avatar :size="24">{{ otherParty(o)?.nickname?.charAt(0) }}</el-avatar>
              <span class="party-name">{{ otherParty(o)?.nickname }}</span>
              <span class="party-dorm" v-if="otherParty(o)?.dormitory">{{ otherParty(o).dormitory }}</span>
            </div>
            <div class="party" v-else-if="o.status === 'TASK_OPEN'">
              <span class="party-label">状态</span>
              <span style="color:#67c23a;font-size:13px">等待接单中...</span>
            </div>
            <div class="party" v-else>
              <span class="party-label">状态</span>
              <span style="color:#909399;font-size:13px">已取消</span>
            </div>
            <div class="times">
              <span v-if="o.acceptTime">接单 {{ fmt(o.acceptTime) }}</span>
              <span v-if="o.finishTime">完成 {{ fmt(o.finishTime) }}</span>
            </div>
          </div>

          <!-- 底部：操作按钮 -->
          <div class="card-actions" v-if="canAct(o)">
            <!-- 接单方：取消 / 完成 -->
            <template v-if="role === 'receiver'">
              <template v-if="['ACCEPTED','IN_PROGRESS'].includes(o.status)">
                <span class="hint" v-if="inGracePeriod(o)">
                  ⏱ 10分钟内取消无罚（剩余{{ graceLeft(o) }}）
                </span>
                <el-button size="small" @click="handleCancel(o)"
                  :type="inGracePeriod(o) ? 'default' : 'warning'">
                  {{ inGracePeriod(o) ? '无责取消' : '取消订单' }}
                </el-button>
                <el-button size="small" type="success" @click="handleComplete(o)">
                  确认完成
                </el-button>
              </template>
              <template v-else-if="o.status === 'PENDING_CONFIRM'">
                <el-tag type="info" size="small">等待发布者确认</el-tag>
              </template>
            </template>

            <!-- 发布方：取消 / 确认完成 -->
            <template v-if="role === 'publisher'">
              <template v-if="o.status === 'TASK_OPEN'">
                <el-button size="small" type="danger" @click="handleCancelTask(o)">
                  取消任务
                </el-button>
              </template>
              <template v-else-if="['ACCEPTED','IN_PROGRESS'].includes(o.status)">
                <el-button size="small" type="warning" @click="handleCancel(o)">
                  取消订单
                </el-button>
              </template>
              <template v-else-if="o.status === 'PENDING_CONFIRM'">
                <el-button size="small" type="success" @click="handleConfirm(o)">
                  确认完成
                </el-button>
              </template>
            </template>

          </div>

          <!-- 已完成订单的操作（不受 canAct 限制） -->
          <div class="card-actions" v-if="o.status === 'COMPLETED'">
            <el-button v-if="role === 'review'" size="small" type="warning" @click="openReview(o)">
              ⭐ 评价
            </el-button>
            <el-button size="small" @click="$router.push(`/orders/${o.orderId}`)">
              查看详情
            </el-button>
            <el-button v-if="otherParty(o)" size="small" text type="primary"
              @click.stop="router.push(`/chat/${otherPartyId(o)}`)">
              💬 聊一聊
            </el-button>
          </div>
        </div>
      </template>

      <el-empty v-else-if="!loading" description="暂无订单" />
    </div>

    <!-- ═══ 分页 ═══ -->
    <div class="pagination" v-if="total > 0">
      <el-pagination v-model:current-page="page" :page-size="size" :total="total"
        layout="prev, pager, next" background @current-change="loadOrders" />
    </div>

    <!-- ═══ 取消弹窗 ═══ -->
    <el-dialog v-model="cancelDialog.visible" title="取消订单" width="400px">
      <p>确定要取消这个订单吗？</p>
      <p v-if="cancelDialog.warn" class="warn-text">{{ cancelDialog.warn }}</p>
      <el-input v-model="cancelDialog.reason" placeholder="取消原因（选填）" />
      <template #footer>
        <el-button @click="cancelDialog.visible = false">再想想</el-button>
        <el-button type="primary" @click="confirmCancel">确认取消</el-button>
      </template>
    </el-dialog>

    <!-- ═══ 评价弹窗 ═══ -->
    <el-dialog v-model="reviewDialog.visible" title="评价订单" width="440px">
      <div class="review-target">
        评价 <strong>{{ reviewDialog.targetName }}</strong>
      </div>
      <div class="review-stars">
        <span class="review-label">总体评分</span>
        <el-rate v-model="reviewDialog.star" :max="5" show-score />
      </div>
      <el-input
        v-model="reviewDialog.content"
        type="textarea"
        :rows="3"
        placeholder="写下你的评价..."
        maxlength="200"
        show-word-limit
      />
      <template #footer>
        <el-button @click="reviewDialog.visible = false">取消</el-button>
        <el-button type="primary" :loading="reviewDialog.submitting" @click="submitReview">
          提交评价
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '@/api/request';

const router = useRouter();

const role    = ref('receiver');
const orders  = ref([]);
const total   = ref(0);
const page    = ref(1);
const size    = ref(12);
const loading = ref(false);

const cancelDialog = reactive({
  visible: false, orderId: null, reason: '', warn: '',
});

const reviewDialog = reactive({
  visible: false, orderId: null, targetName: '',
  star: 0, content: '', submitting: false,
});

const statusMap = {
  TASK_OPEN:      { label: '待接单', color: '#67c23a', bg: '#f0f9eb' },
  ACCEPTED:       { label: '进行中', color: '#409eff', bg: '#ecf5ff' },
  IN_PROGRESS:    { label: '进行中', color: '#409eff', bg: '#ecf5ff' },
  PENDING_CONFIRM:{ label: '待确认', color: '#e6a23c', bg: '#fdf6ec' },
  COMPLETED:      { label: '已完成', color: '#67c23a', bg: '#f0f9eb' },
  CANCELLED:      { label: '已取消', color: '#909399', bg: '#f4f4f5' },
  DISPUTED:       { label: '争议中', color: '#f56c6c', bg: '#fef0f0' },
};
function statusLabel(s) { return statusMap[s]?.label || s; }
function statusStyle(s) {
  const t = statusMap[s] || { color:'#999', bg:'#f5f5f5' };
  return { color: t.color, background: t.bg, border: `1px solid ${t.color}` };
}

const myUserId = JSON.parse(localStorage.getItem('user') || '{}').userId;

function otherParty(o) {
  if (role.value === 'review') {
    return o.publisherId === myUserId ? o.receiver : o.publisher;
  }
  return role.value === 'receiver' ? o.publisher : o.receiver;
}
function otherPartyId(o) {
  if (role.value === 'review') {
    return o.publisherId === myUserId ? o.receiverId : o.publisherId;
  }
  return role.value === 'receiver' ? o.publisherId : o.receiverId;
}
function fmt(t) { return t ? new Date(t).toLocaleDateString('zh-CN', { month:'short', day:'numeric' }) : ''; }

function inGracePeriod(o) {
  if (!o.acceptTime) return false;
  return Date.now() - new Date(o.acceptTime).getTime() < 10 * 60 * 1000;
}
function graceLeft(o) {
  const left = 10 * 60 * 1000 - (Date.now() - new Date(o.acceptTime).getTime());
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return `${m}分${s}秒`;
}

function canAct(o) {
  return !['COMPLETED', 'CANCELLED', 'DISPUTED'].includes(o.status);
}

// ── 加载 ──
async function loadOrders() {
  loading.value = true;
  try {
    if (role.value === 'review') {
      const res = await api.get('/orders/pending-review', {
        params: { page: page.value, size: size.value },
      });
      if (res.code === 200) {
        orders.value = res.data.records;
        total.value  = res.data.total;
      }
    } else {
      const res = await api.get('/orders/history', {
        params: { page: page.value, size: size.value, role: role.value },
      });
      if (res.code === 200) {
        orders.value = res.data.records;
        total.value  = res.data.total;
      }
    }
  } catch { orders.value = []; }
  finally { loading.value = false; }
}

function handleTabChange() {
  page.value = 1;
  loadOrders();
}

// ── 取消 ──
function handleCancel(o) {
  cancelDialog.orderId = o.orderId;
  cancelDialog.reason  = '';
  cancelDialog.visible = true;

  if (role.value === 'receiver' && !inGracePeriod(o)) {
    cancelDialog.warn = '已超过10分钟无责取消期，取消将扣除20信用分（UR-09）';
  } else if (role.value === 'publisher' && o.receiverArrived) {
    cancelDialog.warn = '接单方已到达，取消将扣除30信用分（UR-10）';
  } else {
    cancelDialog.warn = '';
  }
}

async function confirmCancel() {
  try {
    const res = await api.post(`/orders/${cancelDialog.orderId}/cancel`, {
      reason: cancelDialog.reason || undefined,
    });
    if (res.code === 200) {
      ElMessage.success(res.message || '已取消');
      cancelDialog.visible = false;
      loadOrders();
    }
  } catch { /* 拦截器 */ }
}

// ── 接单方点完成 ──
async function handleComplete(o) {
  try {
    await ElMessageBox.confirm('确认任务已完成？', '确认完成', {
      confirmButtonText: '确认', cancelButtonText: '取消', type: 'success',
    });
  } catch { return; }

  try {
    const res = await api.post(`/orders/${o.orderId}/complete`);
    if (res.code === 200) {
      ElMessage.success('已确认，等待发布者确认');
      loadOrders();
    }
  } catch { /* 拦截器 */ }
}

// ── 取消未接单的任务 ──
async function handleCancelTask(o) {
  try {
    await ElMessageBox.confirm(
      '确定要取消这个任务吗？',
      '确认取消',
      { confirmButtonText: '确认取消', cancelButtonText: '再想想', type: 'warning' },
    );
  } catch { return; }

  try {
    const res = await api.post(`/tasks/${o.taskId}/cancel`);
    if (res.code === 200) {
      ElMessage.success(res.message || '任务已取消');
      loadOrders();
    }
  } catch { /* 拦截器 */ }
}

// ── 评价 ──
function openReview(o) {
  reviewDialog.orderId = o.orderId;
  const isPublisher = o.publisherId === myUserId;
  reviewDialog.targetName = isPublisher ? (o.receiver?.nickname || '接单者') : (o.publisher?.nickname || '发布者');
  reviewDialog.star = 0;
  reviewDialog.content = '';
  reviewDialog.visible = true;
}

async function submitReview() {
  if (!reviewDialog.star) { ElMessage.warning('请选择评分'); return; }
  reviewDialog.submitting = true;
  try {
    const res = await api.post('/reviews', {
      orderId: reviewDialog.orderId,
      star: reviewDialog.star,
      content: reviewDialog.content || undefined,
    });
    if (res.code === 200) {
      ElMessage.success('评价成功！');
      reviewDialog.visible = false;
      loadOrders();
    }
  } catch { /* 拦截器 */ }
  finally { reviewDialog.submitting = false; }
}

// ── 发布方确认 ──
async function handleConfirm(o) {
  try {
    await ElMessageBox.confirm('确认任务完成并同意互评？', '确认完成', {
      confirmButtonText: '确认', type: 'success',
    });
  } catch { return; }

  try {
    const res = await api.post(`/orders/${o.orderId}/complete`);
    if (res.code === 200) {
      ElMessage.success('订单已完成！');
      loadOrders();
    }
  } catch { /* 拦截器 */ }
}

onMounted(() => loadOrders());
</script>

<style scoped>
.orders-page { max-width: 800px; margin: 0 auto; }
.orders-page h2 { margin-bottom: 16px; }

.order-tabs { margin-bottom: 16px; }

.order-card {
  background: #fff; border-radius: 10px; padding: 16px 20px;
  margin-bottom: 12px; border: 1px solid #f0f0f0;
}

.card-top {
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 12px;
}
.task-title {
  display: flex; align-items: center; gap: 10px; font-size: 15px;
  font-weight: 600; color: #333; cursor: pointer;
}
.task-title:hover { color: #409eff; }

.status-badge {
  font-size: 11px; padding: 1px 8px; border-radius: 3px; border: 1px solid;
  white-space: nowrap;
}
.reward { font-size: 18px; font-weight: 700; color: #f56c6c; }

.card-mid {
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 12px; font-size: 13px;
}
.party { display: flex; align-items: center; gap: 6px; }
.party-label { color: #999; margin-right: 4px; }
.party-name  { font-weight: 500; }
.party-dorm  { color: #999; font-size: 12px; }
.times { display: flex; gap: 12px; color: #bbb; font-size: 12px; }

.card-actions {
  display: flex; align-items: center; gap: 8px;
  padding-top: 10px; border-top: 1px solid #f5f5f5;
}
.hint { font-size: 12px; color: #67c23a; margin-right: auto; }

.warn-text { color: #e6a23c; font-size: 13px; margin-bottom: 12px; }

.review-target { font-size: 15px; margin-bottom: 16px; }
.review-stars { margin-bottom: 16px; display: flex; align-items: center; gap: 12px; }
.review-label { font-size: 14px; color: #666; }

.pagination { display: flex; justify-content: center; margin-top: 24px; }
</style>
