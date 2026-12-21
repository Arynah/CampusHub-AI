<template>
  <div class="detail-page" v-loading="loading">
    <template v-if="task">
      <!-- 返回 -->
      <el-button text @click="$router.back()" class="back-btn">
        <el-icon><ArrowLeft /></el-icon> 返回
      </el-button>

      <!-- 标题区 -->
      <div class="detail-header">
        <span class="cat-tag" :style="catStyle">{{ catLabel }}</span>
        <h1>{{ task.title }}</h1>
        <div class="header-meta">
          <span><el-icon><Clock /></el-icon> {{ formatTime(task.publishTime) }} 发布</span>
          <span v-if="task.deadline">截止 {{ formatTime(task.deadline) }}</span>
          <span><el-icon><View /></el-icon> {{ task.status === 'OPEN' ? '待接单' : task.status }}</span>
        </div>
      </div>

      <el-row :gutter="24">
        <!-- 主内容 -->
        <el-col :span="16">
          <!-- 基本信息 -->
          <div class="section">
            <h3>任务详情</h3>
            <div class="info-grid">
              <div class="info-item" v-if="task.reward != null">
                <span class="label">{{ task.category === 'ERRAND' ? '报酬' : '酬劳' }}</span>
                <span class="value" :class="{ 'reward-text': !isNaN(task.reward) }">{{ isNaN(task.reward) ? task.reward : '¥' + task.reward }}</span>
              </div>
              <div class="info-item" v-if="task.location">
                <span class="label">地点</span>
                <span class="value">{{ task.location }}</span>
              </div>
              <div class="info-item">
                <span class="label">接单人数</span>
                <span class="value">{{ task.currentAcceptors || 0 }} / {{ task.maxAcceptors || 1 }} 人</span>
              </div>
              <div class="info-item" v-if="task.genderLimit !== 'NONE'">
                <span class="label">接单限制</span>
                <span class="value">{{ task.genderLimit === 'FEMALE_ONLY' ? '仅限女生' : '仅限男生' }}</span>
              </div>
            </div>

            <div class="description" v-if="task.description">
              <h4>详细描述</h4>
              <p>{{ task.description }}</p>
            </div>

            <!-- 分类特定信息 -->
            <div class="category-info" v-if="catFields.length > 0">
              <h4>{{ catLabel }}信息</h4>
              <div class="info-grid">
                <div class="info-item" v-for="f in catFields" :key="f.label">
                  <span class="label">{{ f.label }}</span>
                  <span class="value">{{ f.value }}</span>
                </div>
              </div>
            </div>
          </div>
        </el-col>

        <!-- 侧边栏 -->
        <el-col :span="8">
          <!-- 发布者 -->
          <div class="section publisher-card">
            <h3>发布者</h3>
            <div class="pub-info">
              <el-avatar :size="48">{{ task.publisher?.nickname?.charAt(0) }}</el-avatar>
              <div>
                <div class="pub-name">{{ task.publisher?.nickname }}</div>
                <div class="pub-college" v-if="task.publisher?.college">{{ task.publisher.college }}</div>
              </div>
            </div>
            <div class="pub-stats">
              <div class="stat">
                <span class="stat-num">{{ task.publisher?.creditScore }}</span>
                <span class="stat-label">信用分</span>
              </div>
              <div class="stat" v-if="task.publisher?.dormitory">
                <span class="stat-num">{{ task.publisher?.dormitory }}</span>
                <span class="stat-label">宿舍楼</span>
              </div>
            </div>
          </div>

          <!-- 接单按钮 -->
          <div class="section action-card" v-if="task.status === 'OPEN'">
            <!-- 接单人数 -->
            <div class="acceptor-info" v-if="task.maxAcceptors > 1">
              已接 {{ task.currentAcceptors || 0 }} / {{ task.maxAcceptors }} 人
              <span style="color:#67c23a">（还可接 {{ task.maxAcceptors - (task.currentAcceptors || 0) }} 人）</span>
            </div>

            <!-- 聊一聊：登录 + 非自己任务 → 可在接单前联系发布者 -->
            <el-button
              v-if="userStore.isLoggedIn && !isOwnTask"
              size="large"
              style="width:100%;margin-bottom:10px"
              @click="handleChat"
            >
              <el-icon><ChatDotRound /></el-icon> 聊一聊
            </el-button>

            <template v-if="!userStore.isLoggedIn">
              <el-button type="primary" size="large" style="width:100%"
                @click="$router.push('/login')">
                登录后接单
              </el-button>
            </template>
            <template v-else-if="isOwnTask">
              <el-tag type="info" size="large" style="width:100%;text-align:center;margin-bottom:12px">
                这是您发布的任务
              </el-tag>
              <el-button
                type="danger"
                size="large"
                style="width:100%"
                :loading="cancelling"
                @click="handleCancelTask"
              >
                取消任务
              </el-button>
            </template>
            <template v-else-if="userStore.creditScore < 400">
              <el-button type="primary" size="large" style="width:100%" disabled>
                信用分不足（需≥400）
              </el-button>
            </template>
            <template v-else>
              <el-button
                type="primary"
                size="large"
                style="width:100%"
                :loading="accepting"
                @click="handleAccept"
              >
                我要接单
              </el-button>
            </template>
          </div>

          <div class="section action-card" v-else-if="task.status !== 'OPEN'">
            <el-tag type="warning" size="large" style="width:100%;text-align:center">
              {{ statusLabel(task.status) }}
            </el-tag>
            <template v-if="isOwnTask && task.status === 'IN_PROGRESS'">
              <el-button
                type="danger"
                size="large"
                style="width:100%;margin-top:12px"
                :loading="cancelling"
                @click="handleCancelTask"
              >
                取消任务
              </el-button>
            </template>
          </div>
        </el-col>
      </el-row>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { ElMessage, ElMessageBox } from 'element-plus';
import { ArrowLeft, ChatDotRound, Clock, View } from '@element-plus/icons-vue';
import api from '@/api/request';

const route  = useRoute();
const router = useRouter();
const userStore = useUserStore();

const task       = ref(null);
const loading    = ref(true);
const accepting  = ref(false);
const cancelling = ref(false);

const isOwnTask = computed(() =>
  userStore.userInfo?.userId === task.value?.publisherId,
);

const catMap = {
  ERRAND:      { label: '跑腿代取', color: '#409eff', bg: '#ecf5ff' },
  STUDY:       { label: '学习辅导', color: '#67c23a', bg: '#f0f9eb' },
  SECOND_HAND: { label: '二手交易', color: '#e6a23c', bg: '#fdf6ec' },
  TEAM:        { label: '组队匹配', color: '#f56c6c', bg: '#fef0f0' },
  OTHER:       { label: '其他',     color: '#909399', bg: '#f4f4f5' },
};

const catLabel = computed(() => catMap[task.value?.category]?.label || '');
const catStyle = computed(() => {
  const t = catMap[task.value?.category] || catMap.OTHER;
  return { color: t.color, background: t.bg, border: `1px solid ${t.color}` };
});

// 分类特定字段
const catFields = computed(() => {
  const t = task.value; if (!t) return [];
  const cat = t.category;
  if (cat === 'ERRAND') {
    const f = [];
    const typeLabel = { EXPRESS: '代取快递', MEAL: '代买饭', OTHER: '其他跑腿' };
    f.push({ label: '跑腿类型', value: typeLabel[t.subType] || t.subType });
    if (t.expressStation) f.push({ label: '取货点', value: t.expressStation });
    if (t.location)       f.push({ label: '送货点', value: t.location });
    if (t.subType === 'EXPRESS') {
      if (t.pickupCode)   f.push({ label: '取件码', value: t.pickupCode });
      if (t.packageCount) f.push({ label: '包裹数', value: t.packageCount + '件' });
    }
    if (t.subType === 'MEAL') {
      if (t.foodList)        f.push({ label: '餐品', value: t.foodList });
      if (t.tastePreference) f.push({ label: '口味', value: t.tastePreference });
    }
    return f;
  }
  if (cat === 'STUDY') {
    const f = [];
    if (t.courseName)    f.push({ label: '课程', value: t.courseName });
    if (t.studyMode)     f.push({ label: '形式', value: t.studyMode === 'ONLINE' ? '线上' : '线下' });
    if (t.expectedHours) f.push({ label: '时长', value: t.expectedHours + '小时' });
    if (t.hourlyRate)    f.push({ label: '时薪', value: '¥' + t.hourlyRate });
    return f;
  }
  if (cat === 'SECOND_HAND') {
    const f = [];
    if (t.itemName)       f.push({ label: '商品', value: t.itemName });
    if (t.originalPrice)  f.push({ label: '原价', value: '¥' + t.originalPrice });
    if (t.sellingPrice)   f.push({ label: '售价', value: '¥' + t.sellingPrice });
    if (t.itemCondition)  f.push({ label: '成色', value: t.itemCondition });
    if (t.tradeLocation)  f.push({ label: '交易地点', value: t.tradeLocation });
    return f;
  }
  if (cat === 'TEAM') {
    const f = [];
    if (t.teamType)        f.push({ label: '类型', value: t.teamType });
    if (t.memberLimit)     f.push({ label: '人数上限', value: t.memberLimit + '人' });
    if (t.currentMembers)  f.push({ label: '已加入', value: t.currentMembers + '人' });
    if (t.joinRequirement) f.push({ label: '加入条件', value: t.joinRequirement });
    return f;
  }
  return [];
});

function statusLabel(s) {
  return { OPEN:'待接单', IN_PROGRESS:'进行中', PENDING_CONFIRM:'待确认',
    COMPLETED:'已完成', CANCELLED:'已取消', DISPUTED:'争议中' }[s] || s;
}

function formatTime(t) {
  if (!t) return '';
  return new Date(t).toLocaleString('zh-CN', {
    month:'short', day:'numeric', hour:'2-digit', minute:'2-digit',
  });
}

async function loadTask() {
  loading.value = true;
  try {
    const res = await api.get(`/tasks/${route.params.taskId}`);
    if (res.code === 200) task.value = res.data;
  } catch {
    task.value = null;
  } finally {
    loading.value = false;
  }
}

async function handleAccept() {
  try {
    await ElMessageBox.confirm('确认接单？接单后可在10分钟内无责取消。', '确认接单', {
      confirmButtonText: '确认接单',
      cancelButtonText: '再想想',
      type: 'info',
    });
  } catch {
    return;
  }

  accepting.value = true;
  try {
    const res = await api.post(`/tasks/${task.value.taskId}/accept`);
    if (res.code === 200) {
      ElMessage.success('接单成功！');
      loadTask(); // 刷新状态
    }
  } catch {
    // 拦截器处理
  } finally {
    accepting.value = false;
  }
}

function handleChat() {
  if (task.value?.publisherId) {
    router.push(`/chat/${task.value.publisherId}`);
  }
}

async function handleCancelTask() {
  try {
    await ElMessageBox.confirm(
      '确定要取消这个任务吗？如果已有接单者，取消可能会扣除信用分。',
      '确认取消',
      { confirmButtonText: '确认取消', cancelButtonText: '再想想', type: 'warning' },
    );
  } catch {
    return;
  }

  cancelling.value = true;
  try {
    const res = await api.post(`/tasks/${task.value.taskId}/cancel`);
    if (res.code === 200) {
      ElMessage.success(res.message || '任务已取消');
      router.push('/orders');
    }
  } catch {
    // 拦截器处理
  } finally {
    cancelling.value = false;
  }
}

onMounted(() => loadTask());
</script>

<style scoped>
.acceptor-info {
  text-align: center; font-size: 14px; color: #666;
  padding-bottom: 12px; margin-bottom: 12px;
  border-bottom: 1px solid #f0f0f0;
}

.detail-page { max-width: 900px; margin: 0 auto; }

.back-btn { margin-bottom: 16px; }

.detail-header { margin-bottom: 24px; }
.detail-header h1 { font-size: 24px; margin: 12px 0 8px; }
.cat-tag {
  display: inline-block; padding: 2px 10px; border-radius: 4px;
  font-size: 12px; border: 1px solid;
}
.header-meta { display: flex; gap: 16px; font-size: 13px; color: #999; }
.header-meta span { display: flex; align-items: center; gap: 3px; }

.section {
  background: #fff; border-radius: 10px; padding: 20px; margin-bottom: 16px;
  border: 1px solid #f0f0f0;
}
.section h3 { font-size: 16px; margin: 0 0 16px; color: #333; }
.section h4 { font-size: 14px; margin: 16px 0 8px; color: #666; }

.info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.info-item { display: flex; flex-direction: column; gap: 2px; }
.info-item .label { font-size: 12px; color: #999; }
.info-item .value { font-size: 14px; color: #333; }
.reward-text { color: #f56c6c; font-weight: 700; font-size: 20px !important; }

.description p { color: #555; line-height: 1.7; font-size: 14px; white-space: pre-wrap; }

.publisher-card .pub-info {
  display: flex; align-items: center; gap: 12px; margin-bottom: 16px;
}
.pub-name   { font-size: 16px; font-weight: 600; }
.pub-college { font-size: 12px; color: #999; }
.pub-stats {
  display: flex; gap: 24px; padding-top: 12px; border-top: 1px solid #f0f0f0;
}
.stat { text-align: center; }
.stat-num  { font-size: 18px; font-weight: 700; color: #333; display: block; }
.stat-label { font-size: 12px; color: #999; }

.action-card { text-align: center; }
</style>
