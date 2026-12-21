<template>
  <div class="profile-page" v-loading="loading">
    <h2>个人中心</h2>

    <!-- ═══ 用户信息卡片 ═══ -->
    <div class="user-card">
      <div class="user-header">
        <el-avatar :size="64">{{ user?.nickname?.charAt(0) }}</el-avatar>
        <div class="user-main">
          <div class="user-name">{{ user?.nickname }}</div>
          <div class="user-id">学号 {{ user?.studentId }}</div>
          <div class="user-meta">
            <el-tag :type="creditLevel.type" size="small" effect="dark">{{ creditLevel.label }}</el-tag>
            <span v-if="user?.college">{{ user.college }}</span>
            <span v-if="user?.campus">{{ user.campus }}</span>
            <span v-if="user?.enrollmentYear">入学 {{ user.enrollmentYear }}</span>
          </div>
        </div>
        <el-button @click="editVisible = true">编辑资料</el-button>
      </div>
    </div>

    <!-- ═══ 信用分三维 ═══ -->
    <div class="credit-section" v-if="credit">
      <h3>信用评分</h3>
      <el-row :gutter="20">
        <el-col :span="6" v-for="d in creditDims" :key="d.key">
          <div class="credit-dim">
            <el-progress type="dashboard" :percentage="d.score / 10" :color="d.color" :width="100">
              <span class="dim-score">{{ d.score }}</span>
            </el-progress>
            <div class="dim-label">{{ d.label }}</div>
          </div>
        </el-col>
      </el-row>
    </div>

    <!-- ═══ 我的评价 ═══ -->
    <div class="reviews-section">
      <h3>收到的评价</h3>
      <div v-if="reviews.length > 0">
        <div class="review-card" v-for="r in reviews" :key="r.reviewId">
          <div class="review-top">
            <el-rate :model-value="r.star" disabled show-score text-color="#ff9900" />
            <span class="review-time">{{ fmt(r.createTime) }}</span>
          </div>
          <p class="review-content" v-if="r.content">{{ r.content }}</p>
          <div class="review-meta">
            <span>守时 {{ r.punctualScore }}分</span>
            <span>沟通 {{ r.communicationScore }}分</span>
            <span>完成 {{ r.completionScore }}分</span>
            <span class="reviewer">—— {{ r.reviewer?.nickname }}</span>
          </div>
        </div>
      </div>
      <el-empty v-else description="暂无评价" :image-size="60" />
    </div>

    <!-- ═══ 编辑资料弹窗 ═══ -->
    <el-dialog v-model="editVisible" title="编辑资料" width="440px">
      <el-form :model="editForm" label-position="top" size="large">
        <el-form-item label="昵称">
          <el-input v-model="editForm.nickname" maxlength="20" />
        </el-form-item>
        <el-form-item label="简介">
          <el-input v-model="editForm.bio" type="textarea" :rows="3" maxlength="100" />
        </el-form-item>
        <el-form-item label="联系方式">
          <el-input v-model="editForm.contact" placeholder="手机号等" />
        </el-form-item>
        <el-form-item label="宿舍楼">
          <el-input v-model="editForm.dormitory" placeholder="如：15栋402" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import api from '@/api/request';
import { useUserStore } from '@/stores/user';

const userStore = useUserStore();

const user    = ref(null);
const credit  = ref(null);
const reviews = ref([]);
const loading = ref(true);
const saving  = ref(false);
const editVisible = ref(false);

const editForm = reactive({ nickname: '', bio: '', contact: '', dormitory: '' });

const creditLevel = computed(() => {
  const s = credit.value?.totalScore || user.value?.creditScore || 0;
  if (s >= 800) return { label: '信用极好', type: 'success' };
  if (s >= 600) return { label: '信用良好', type: '' };
  if (s >= 400) return { label: '信用一般', type: 'warning' };
  if (s >= 200) return { label: '信用较差', type: 'danger' };
  return { label: '已冻结', type: 'danger' };
});

const creditDims = computed(() => [
  { key:'total', label:'综合', score: credit.value?.totalScore || 0, color: '#409eff' },
  { key:'punctual', label:'守时', score: credit.value?.punctualityScore || 0, color: '#67c23a' },
  { key:'comm', label:'沟通', score: credit.value?.communicationScore || 0, color: '#e6a23c' },
  { key:'complete', label:'完成度', score: credit.value?.completionScore || 0, color: '#f56c6c' },
]);

function fmt(t) { return t ? new Date(t).toLocaleDateString('zh-CN') : ''; }

async function load() {
  loading.value = true;
  try {
    const [uRes, cRes, rRes] = await Promise.all([
      api.get('/users/profile'),
      api.get(`/users/${userStore.userInfo?.userId}/credit`).catch(() => ({ data: null })),
      api.get(`/users/${userStore.userInfo?.userId}/reviews`).catch(() => ({ data: { records:[] } })),
    ]);
    if (uRes.code === 200) user.value = uRes.data;
    if (cRes.code === 200) credit.value = cRes.data;
    if (rRes.code === 200) reviews.value = rRes.data.records;

    Object.assign(editForm, {
      nickname: user.value?.nickname || '',
      bio: user.value?.bio || '',
      contact: user.value?.contact || '',
      dormitory: user.value?.dormitory || '',
    });
  } catch { /* */ }
  finally { loading.value = false; }
}

async function handleSave() {
  saving.value = true;
  try {
    const res = await api.put('/users/profile', editForm);
    if (res.code === 200) {
      ElMessage.success('资料已更新');
      editVisible.value = false;
      user.value = res.data;
      await userStore.fetchProfile();
    }
  } catch { /* */ }
  finally { saving.value = false; }
}

onMounted(() => load());
</script>

<style scoped>
.profile-page { max-width: 760px; margin: 0 auto; }
.profile-page h2 { margin-bottom: 20px; }

/* ── 用户卡片 ── */
.user-card {
  background: #fff; border-radius: 12px; padding: 28px;
  margin-bottom: 20px; border: 1px solid #f0f0f0;
}
.user-header { display: flex; align-items: center; gap: 20px; }
.user-main { flex: 1; }
.user-name { font-size: 20px; font-weight: 700; }
.user-id   { font-size: 13px; color: #999; margin: 4px 0 8px; }
.user-meta { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #666; }

/* ── 信用分 ── */
.credit-section {
  background: #fff; border-radius: 12px; padding: 24px;
  margin-bottom: 20px; border: 1px solid #f0f0f0;
}
.credit-section h3 { margin: 0 0 16px; }
.credit-dim { text-align: center; }
.dim-score { font-size: 22px; font-weight: 700; }
.dim-label { margin-top: 4px; font-size: 13px; color: #666; }

/* ── 评价 ── */
.reviews-section {
  background: #fff; border-radius: 12px; padding: 24px;
  border: 1px solid #f0f0f0;
}
.reviews-section h3 { margin: 0 0 16px; }
.review-card {
  padding: 14px 0; border-bottom: 1px solid #f5f5f5;
}
.review-card:last-child { border-bottom: none; }
.review-top { display: flex; justify-content: space-between; align-items: center; }
.review-time { font-size: 12px; color: #bbb; }
.review-content { margin: 8px 0; color: #555; font-size: 14px; line-height: 1.6; }
.review-meta { display: flex; gap: 12px; font-size: 12px; color: #999; }
.reviewer { margin-left: auto; color: #666; }
</style>
