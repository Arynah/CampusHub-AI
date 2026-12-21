<template>
  <div class="home-page">
    <!-- ═══ Hero 横幅 ═══ -->
    <section class="hero">
      <div class="hero-content">
        <h1 class="hero-title">校园互助，触手可及</h1>
        <p class="hero-subtitle">发布需求，寻找帮助，连接校园每一份力量</p>
        <div class="hero-actions">
          <el-button type="primary" size="large" round @click="$router.push('/publish')">
            <el-icon><Plus /></el-icon> 立即发布需求
          </el-button>
          <el-button size="large" round class="btn-browse" @click="$router.push('/tasks')">
            <el-icon><List /></el-icon> 浏览全部任务
          </el-button>
        </div>
        <div class="hero-stats">
          <div class="stat-item">
            <span class="stat-num">{{ stats.totalTasks || '—' }}</span>
            <span class="stat-label">任务总数</span>
          </div>
          <div class="stat-divider"></div>
          <div class="stat-item">
            <span class="stat-num">4</span>
            <span class="stat-label">服务分类</span>
          </div>
          <div class="stat-divider"></div>
          <div class="stat-item">
            <span class="stat-num">100%</span>
            <span class="stat-label">信用保障</span>
          </div>
        </div>
      </div>
      <div class="hero-illustration">
        <div class="float-card card-1">🏃 跑腿代取</div>
        <div class="float-card card-2">📚 学习辅导</div>
        <div class="float-card card-3">🛒 二手交易</div>
        <div class="float-card card-4">👥 组队匹配</div>
      </div>
    </section>

    <!-- ═══ 服务分类卡片 ═══ -->
    <section class="features">
      <h2 class="section-title">选择你需要的服务</h2>
      <div class="feature-grid">
        <div
          v-for="feat in features"
          :key="feat.key"
          class="feature-card"
          :style="feat.key === activeFeature ? { borderColor: feat.color, background: feat.bg } : {}"
          @click="filterByFeature(feat.key)"
        >
          <div class="feature-icon" :style="{ background: feat.bg, color: feat.color }">
            {{ feat.icon }}
          </div>
          <div class="feature-name">{{ feat.name }}</div>
          <div class="feature-desc">{{ feat.desc }}</div>
          <div class="feature-count" :style="{ color: feat.color }" v-if="feat.count != null">
            {{ feat.count }} 个任务
          </div>
        </div>
      </div>
    </section>

    <!-- ═══ 搜索栏 ═══ -->
    <div class="search-bar">
      <el-input
        v-model="keyword"
        placeholder="搜索你需要的任务..."
        :prefix-icon="Search"
        clearable
        size="large"
        class="search-input"
        @keyup.enter="handleSearch"
        @clear="handleSearch"
      />
    </div>

    <!-- ═══ 排序 ═══ -->
    <div class="toolbar">
      <div class="toolbar-left">
        <span class="toolbar-label">排序方式：</span>
        <div class="sort-pills">
          <span
            v-for="s in sortOptions"
            :key="s.value"
            class="sort-pill"
            :class="{ active: sortBy === s.value }"
            @click="sortBy = s.value; handleFilter()"
          >
            {{ s.icon }} {{ s.label }}
          </span>
        </div>
      </div>
      <span class="result-count" v-if="total > 0">共 {{ total }} 个任务</span>
    </div>

    <!-- ═══ 任务列表 ═══ -->
    <div class="task-list" v-loading="loading" element-loading-text="加载中...">
      <template v-if="tasks.length > 0">
        <div
          class="task-card"
          v-for="task in tasks"
          :key="task.taskId"
          :style="{ borderLeft: `3px solid ${tagColor(task.category)}` }"
          @click="$router.push(`/tasks/${task.taskId}`)"
        >
          <div class="card-body">
            <div class="card-left">
              <div class="card-header">
                <span class="category-tag" :style="tagStyle(task.category)">
                  {{ catLabel(task.category) }}
                </span>
                <span class="card-deadline" v-if="task.deadline">
                  <el-icon><Clock /></el-icon>
                  {{ formatDate(task.deadline) }} 截止
                </span>
              </div>
              <h3 class="card-title">{{ task.title }}</h3>
              <p class="card-desc" v-if="task.description">
                {{ task.description.length > 80
                  ? task.description.slice(0, 80) + '...'
                  : task.description }}
              </p>
              <div class="card-footer">
                <div class="card-meta">
                  <span v-if="task.location" class="meta-item">
                    <el-icon><Location /></el-icon> {{ task.location }}
                  </span>
                  <span v-if="task.genderLimit === 'FEMALE_ONLY'" class="tag-female">
                    仅限女生
                  </span>
                </div>
                <div class="publisher">
                  <el-avatar :size="24">{{ task.publisher?.nickname?.charAt(0) }}</el-avatar>
                  <span class="pub-name">{{ task.publisher?.nickname }}</span>
                  <span class="pub-credit">
                    <el-icon><Star /></el-icon> {{ task.publisher?.creditScore }}
                  </span>
                </div>
              </div>
            </div>
            <div class="card-right">
              <div class="reward" v-if="task.reward != null">
                <template v-if="!isNaN(task.reward)">
                  <span class="reward-symbol">¥</span>{{ task.reward }}
                </template>
                <template v-else>
                  {{ task.reward }}
                </template>
              </div>
              <el-button
                type="primary"
                size="small"
                round
                @click.stop="$router.push(`/tasks/${task.taskId}`)"
              >
                查看详情
              </el-button>
            </div>
          </div>
        </div>
      </template>

      <div v-else-if="!loading" class="empty-state">
        <el-empty description="还没有人发布任务">
          <el-button type="primary" @click="$router.push('/publish')">
            发布第一个任务
          </el-button>
        </el-empty>
      </div>
    </div>

    <!-- ═══ 分页 ═══ -->
    <div class="pagination" v-if="total > 0">
      <el-pagination
        v-model:current-page="page"
        :page-size="size"
        :total="total"
        layout="prev, pager, next"
        background
        @current-change="handlePageChange"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, reactive } from 'vue';
import { Search, Location, Clock, Plus, List, Star } from '@element-plus/icons-vue';
import api from '@/api/request';

// ── State ──
const tasks    = ref([]);
const total    = ref(0);
const loading  = ref(false);
const page     = ref(1);
const size     = ref(12);
const keyword  = ref('');
const sortBy   = ref('recommend');
const activeFeature = ref('');

// ── 统计数据 ──
const stats = reactive({
  totalTasks: 0,
});

// ── 分类映射 ──
const catMap = {
  ERRAND:      { label: '跑腿',  color: '#409eff', bg: '#ecf5ff' },
  STUDY:       { label: '辅导',  color: '#67c23a', bg: '#f0f9eb' },
  SECOND_HAND: { label: '二手',  color: '#e6a23c', bg: '#fdf6ec' },
  TEAM:        { label: '组队',  color: '#f56c6c', bg: '#fef0f0' },
  OTHER:       { label: '其他',  color: '#909399', bg: '#f4f4f5' },
};

// ── 服务分类卡片 ──
const features = ref([
  { key: 'ERRAND',      icon: '🏃', name: '跑腿代取',  desc: '快递外卖，帮取帮送',     color: '#409eff', bg: '#ecf5ff', count: 0 },
  { key: 'STUDY',       icon: '📚', name: '学习辅导',  desc: '课程答疑，作业辅导',     color: '#67c23a', bg: '#f0f9eb', count: 0 },
  { key: 'SECOND_HAND', icon: '🛒', name: '二手交易',  desc: '闲置物品，自由买卖',     color: '#e6a23c', bg: '#fdf6ec', count: 0 },
  { key: 'TEAM',        icon: '👥', name: '组队匹配',  desc: '竞赛组队，项目搭子',     color: '#f56c6c', bg: '#fef0f0', count: 0 },
  { key: 'OTHER',       icon: '📌', name: '其他',      desc: '更多需求，灵活发布',     color: '#909399', bg: '#f4f4f5', count: 0 },
]);

// ── 排序选项 ──
const sortOptions = [
  { value: 'recommend', icon: '🎯', label: '推荐' },
  { value: 'distance',  icon: '🏠', label: '距离优先' },
  { value: 'time',      icon: '🕐', label: '最新发布' },
  { value: 'credit',    icon: '⭐', label: '信用优先' },
];

function catLabel(c) { return catMap[c]?.label || c; }
function tagColor(c) { return (catMap[c] || catMap.OTHER).color; }
function tagStyle(c) {
  const t = catMap[c] || catMap.OTHER;
  return { color: t.color, background: t.bg, borderColor: t.color };
}

function formatDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
}

// ── 加载任务 ──
async function loadTasks() {
  loading.value = true;
  try {
    const params = {
      page: page.value,
      size: size.value,
      keyword: keyword.value || undefined,
      sortBy: sortBy.value,
    };
    if (activeFeature.value) {
      params.category = activeFeature.value;
    }
    const res = await api.get('/tasks', { params });
    if (res.code === 200) {
      tasks.value = res.data.records;
      total.value = res.data.total;
    }
  } catch {
    tasks.value = [];
  } finally {
    loading.value = false;
  }
}

// ── 加载统计数据 ──
async function loadStats() {
  try {
    const res = await api.get('/tasks', { params: { page: 1, size: 1 } });
    if (res.code === 200) {
      stats.totalTasks = res.data.total || 0;
    }
  } catch {
    // 静默失败，使用默认值
  }
}

// ── 加载分类计数 ──
async function loadCategoryCounts() {
  try {
    const results = await Promise.all(
      features.value.map(feat =>
        api.get('/tasks', { params: { page: 1, size: 1, category: feat.key } })
      )
    );
    features.value.forEach((feat, i) => {
      if (results[i]?.code === 200) {
        feat.count = results[i].data.total || 0;
      }
    });
  } catch {
    // 静默失败
  }
}

// ── 按分类筛选 ──
function filterByFeature(key) {
  if (activeFeature.value === key) {
    activeFeature.value = '';
  } else {
    activeFeature.value = key;
  }
  page.value = 1;
  loadTasks();
}

function handleSearch() {
  page.value = 1;
  loadTasks();
}

function handleFilter() {
  page.value = 1;
  loadTasks();
}

function handlePageChange(p) {
  page.value = p;
  loadTasks();
}

onMounted(() => {
  loadTasks();
  loadStats();
  loadCategoryCounts();
});
</script>

<style scoped>
/* ═══ 整体 ═══ */
.home-page {
  max-width: 900px;
  margin: 0 auto;
}

/* ═══ Hero 横幅 ═══ */
.hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: linear-gradient(135deg, #409eff 0%, #6366f1 100%);
  border-radius: 16px;
  padding: 40px 48px;
  margin-bottom: 32px;
  position: relative;
  overflow: hidden;
}

.hero::before {
  content: '';
  position: absolute;
  top: -60px;
  right: -60px;
  width: 280px;
  height: 280px;
  background: rgba(255,255,255,0.06);
  border-radius: 50%;
}

.hero::after {
  content: '';
  position: absolute;
  bottom: -80px;
  right: 160px;
  width: 200px;
  height: 200px;
  background: rgba(255,255,255,0.04);
  border-radius: 50%;
}

.hero-content {
  position: relative;
  z-index: 1;
  flex: 1;
}

.hero-title {
  font-size: 32px;
  font-weight: 800;
  color: #fff;
  margin: 0 0 8px;
  letter-spacing: 2px;
}

.hero-subtitle {
  font-size: 15px;
  color: rgba(255,255,255,0.85);
  margin: 0 0 24px;
  line-height: 1.6;
}

.hero-actions {
  display: flex;
  gap: 12px;
  margin-bottom: 28px;
}

.hero-actions .el-button--primary {
  background: #fff;
  color: #409eff;
  border-color: #fff;
  font-weight: 600;
}

.hero-actions .el-button--primary:hover {
  background: #f0f5ff;
  color: #337ecc;
}

.btn-browse {
  background: rgba(255,255,255,0.15) !important;
  color: #fff !important;
  border: 1px solid rgba(255,255,255,0.3) !important;
}

.btn-browse:hover {
  background: rgba(255,255,255,0.25) !important;
}

.hero-stats {
  display: flex;
  align-items: center;
  gap: 0;
}

.stat-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stat-num {
  font-size: 26px;
  font-weight: 700;
  color: #fff;
}

.stat-label {
  font-size: 12px;
  color: rgba(255,255,255,0.7);
}

.stat-divider {
  width: 1px;
  height: 36px;
  background: rgba(255,255,255,0.2);
  margin: 0 28px;
}

/* Hero 浮动装饰卡片 */
.hero-illustration {
  position: relative;
  z-index: 1;
  flex-shrink: 0;
  width: 200px;
  height: 180px;
  display: none;
}

@media (min-width: 768px) {
  .hero-illustration { display: block; }
}

.float-card {
  position: absolute;
  background: rgba(255,255,255,0.95);
  color: #333;
  padding: 8px 16px;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  white-space: nowrap;
}

.card-1 { top: 10px;  right: 20px; transform: rotate(5deg); }
.card-2 { top: 55px;  right: 0;    transform: rotate(-3deg); }
.card-3 { top: 100px; right: 30px; transform: rotate(4deg); }
.card-4 { top: 145px; right: 10px; transform: rotate(-2deg); }

/* ═══ 服务分类 ═══ */
.section-title {
  font-size: 18px;
  font-weight: 700;
  color: #1a1a1a;
  margin: 0 0 16px;
}

.features {
  margin-bottom: 28px;
}

.feature-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}

@media (max-width: 640px) {
  .feature-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.feature-card {
  background: #fff;
  border-radius: 12px;
  padding: 20px 16px;
  text-align: center;
  cursor: pointer;
  border: 2px solid transparent;
  transition: all 0.25s ease;
  box-shadow: 0 1px 4px rgba(0,0,0,0.04);
}

.feature-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 6px 20px rgba(0,0,0,0.08);
}

.feature-icon {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  margin: 0 auto 10px;
}

.feature-name {
  font-size: 14px;
  font-weight: 600;
  color: #1a1a1a;
  margin-bottom: 4px;
}

.feature-desc {
  font-size: 12px;
  color: #999;
  margin-bottom: 6px;
}

.feature-count {
  font-size: 12px;
  font-weight: 600;
}

/* ═══ 搜索栏 ═══ */
.search-bar {
  margin-bottom: 16px;
}

.search-input {
  max-width: 520px;
}

/* ═══ 工具栏 ═══ */
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  flex-wrap: wrap;
  gap: 12px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.toolbar-label {
  font-size: 13px;
  color: #999;
  white-space: nowrap;
}

.sort-pills {
  display: flex;
  gap: 6px;
}

.sort-pill {
  padding: 5px 14px;
  border-radius: 20px;
  font-size: 13px;
  color: #666;
  background: #f5f5f5;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.sort-pill:hover {
  color: #409eff;
  background: #ecf5ff;
}

.sort-pill.active {
  color: #fff;
  background: #409eff;
}

.result-count {
  font-size: 13px;
  color: #999;
}

/* ═══ 任务卡片 ═══ */
.task-list { min-height: 300px; }

.task-card {
  background: #fff;
  border-radius: 10px;
  padding: 18px 22px;
  margin-bottom: 12px;
  cursor: pointer;
  transition: box-shadow 0.2s, transform 0.15s;
  border: 1px solid #f0f0f0;
  border-left: 3px solid #409eff;
}

.task-card:hover {
  box-shadow: 0 4px 18px rgba(0,0,0,0.07);
  transform: translateY(-2px);
}

.card-body {
  display: flex;
  justify-content: space-between;
  gap: 20px;
}

.card-left {
  flex: 1;
  min-width: 0;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.category-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid;
  white-space: nowrap;
  flex-shrink: 0;
  font-weight: 500;
}

.card-deadline {
  font-size: 12px;
  color: #999;
  display: flex;
  align-items: center;
  gap: 3px;
}

.card-title {
  font-size: 16px;
  font-weight: 600;
  color: #1a1a1a;
  margin: 0 0 8px;
  line-height: 1.4;
}

.card-desc {
  color: #777;
  font-size: 13px;
  margin: 0 0 12px;
  line-height: 1.5;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.card-meta {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
  color: #999;
  align-items: center;
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 3px;
}

.tag-female {
  color: #e0409d;
  background: #fef0f7;
  padding: 1px 8px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 500;
}

.publisher {
  display: flex;
  align-items: center;
  gap: 6px;
}

.pub-name {
  font-size: 12px;
  color: #333;
}

.pub-credit {
  font-size: 12px;
  color: #67c23a;
  display: flex;
  align-items: center;
  gap: 2px;
}

/* ── 右侧 ── */
.card-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 10px;
  flex-shrink: 0;
}

.reward {
  font-size: 22px;
  font-weight: 700;
  color: #f56c6c;
}

.reward-symbol {
  font-size: 13px;
  font-weight: 500;
  margin-right: 1px;
}

/* ── 分页 ── */
.pagination {
  display: flex;
  justify-content: center;
  margin-top: 24px;
  padding-bottom: 24px;
}

.empty-state {
  padding: 60px 0;
}
</style>
