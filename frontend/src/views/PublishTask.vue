<template>
  <div class="publish-page">
    <h2>发布需求</h2>

    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      size="large"
      @submit.prevent="handlePublish"
    >
      <!-- ═══ 选择分类 ═══ -->
      <el-form-item label="需求分类" prop="category" class="category-pick">
        <div class="cat-cards">
          <div
            v-for="c in categories"
            :key="c.key"
            :class="['cat-card', { active: form.category === c.key }]"
            @click="form.category = c.key"
          >
            <span class="cat-icon">{{ c.icon }}</span>
            <span class="cat-name">{{ c.name }}</span>
            <span class="cat-desc">{{ c.desc }}</span>
          </div>
        </div>
      </el-form-item>

      <!-- ═══ 标题（通用，必填）═══ -->
      <el-form-item label="标题" prop="title">
        <el-input v-model="form.title" placeholder="简短描述你的需求" maxlength="100" show-word-limit />
      </el-form-item>

      <!-- ══════════════════════════════════════════ -->
      <!--  跑腿代取                                 -->
      <!-- ══════════════════════════════════════════ -->
      <template v-if="form.category === 'ERRAND'">
        <!-- 跑腿类型（必填） -->
        <el-form-item label="跑腿类型" prop="subType">
          <el-radio-group v-model="form.subType">
            <el-radio value="EXPRESS">代取快递</el-radio>
            <el-radio value="MEAL">代买饭</el-radio>
            <el-radio value="OTHER">其他</el-radio>
          </el-radio-group>
        </el-form-item>

        <!-- 代取快递：多个取件码 + 包裹数量 -->
        <template v-if="form.subType === 'EXPRESS'">
          <el-form-item label="取件码">
            <div v-for="(code, i) in form.pickupCodes" :key="i" class="pickup-code-row">
              <el-input v-model="form.pickupCodes[i]" placeholder="如：1-2-3456" style="width:200px" />
              <el-button v-if="form.pickupCodes.length > 1" type="danger" :icon="Delete" circle size="small" @click="removeCode(i)" />
            </div>
            <el-button type="primary" link size="small" @click="addCode">+ 添加取件码</el-button>
          </el-form-item>
          <el-form-item label="包裹数量">
            <el-input-number v-model="form.packageCount" :min="1" />
          </el-form-item>
        </template>

        <!-- 代买饭：餐品列表 + 口味偏好 -->
        <template v-if="form.subType === 'MEAL'">
          <el-form-item label="餐品列表" prop="foodList">
            <el-input v-model="form.foodList" type="textarea" :rows="2" placeholder="如：红烧肉盖饭 + 可乐" />
          </el-form-item>
          <el-form-item label="口味偏好">
            <el-input v-model="form.tastePreference" placeholder="如：少辣、不要香菜" />
          </el-form-item>
        </template>

        <!-- 取货点 + 送货点（三种类型都必填） -->
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="取货点" prop="pickupLocation">
              <el-input v-model="form.pickupLocation" :placeholder="form.subType === 'EXPRESS' ? '如：菜鸟驿站' : form.subType === 'MEAL' ? '如：五食堂' : '取货/取件地点'" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="送货点" prop="deliveryLocation">
              <el-input v-model="form.deliveryLocation" placeholder="如：15栋宿舍楼下" />
            </el-form-item>
          </el-col>
        </el-row>
      </template>

      <!-- ══════════════════════════════════════════ -->
      <!--  学习辅导                                 -->
      <!-- ══════════════════════════════════════════ -->
      <template v-if="form.category === 'STUDY'">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="课程名称" prop="courseName">
              <el-input v-model="form.courseName" placeholder="如：数据结构" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="辅导形式">
              <el-select v-model="form.studyMode" style="width:100%">
                <el-option label="线上" value="ONLINE" />
                <el-option label="线下" value="OFFLINE" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="期望时长（小时）">
              <el-input-number v-model="form.expectedHours" :min="1" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="地点">
          <el-input v-model="form.location" placeholder="教学楼/图书馆" />
        </el-form-item>
      </template>

      <!-- ══════════════════════════════════════════ -->
      <!--  二手交易                                 -->
      <!-- ══════════════════════════════════════════ -->
      <template v-if="form.category === 'SECOND_HAND'">
        <el-form-item label="商品名称" prop="itemName">
          <el-input v-model="form.itemName" placeholder="如：Python编程书 第3版" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="原价">
              <el-input-number v-model="form.originalPrice" :min="0" :precision="0" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="售价" prop="sellingPrice">
              <el-input-number v-model="form.sellingPrice" :min="0" :precision="0" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="成色">
              <el-select v-model="form.itemCondition" style="width:100%">
                <el-option label="全新" value="BRAND_NEW" />
                <el-option label="九成新" value="NINETY_NEW" />
                <el-option label="八成新" value="EIGHTY_NEW" />
                <el-option label="七成新" value="SEVENTY_NEW" />
                <el-option label="其他" value="OTHER" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="交易地点" prop="tradeLocation">
          <el-input v-model="form.tradeLocation" placeholder="如：图书馆门口" />
        </el-form-item>
      </template>

      <!-- ══════════════════════════════════════════ -->
      <!--  组队匹配                                 -->
      <!-- ══════════════════════════════════════════ -->
      <template v-if="form.category === 'TEAM'">
        <el-form-item label="组队类型" prop="subType">
          <el-select v-model="form.subType" style="width:100%">
            <el-option label="比赛组队" value="COMPETITION" />
            <el-option label="拼单" value="GROUP_BUY" />
            <el-option label="自习搭子" value="STUDY" />
          </el-select>
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="人数上限" prop="memberLimit">
              <el-input-number v-model="form.memberLimit" :min="2" :max="10" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="加入截止时间" prop="joinDeadline">
              <el-date-picker v-model="form.joinDeadline" type="datetime"
                style="width:100%" value-format="YYYY-MM-DDTHH:mm:ss" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="加入条件">
          <el-input v-model="form.joinRequirement" placeholder="如：需有Python基础" />
        </el-form-item>
      </template>

      <!-- ═══ 详细描述（通用）═══ -->
      <el-form-item label="详细描述">
        <el-input v-model="form.description" type="textarea" :rows="3"
          placeholder="详细说明需求内容、注意事项等" maxlength="500" show-word-limit />
      </el-form-item>

      <!-- ═══ 报酬 / 截止时间 / 接单人数 / 接单限制 ═══ -->
      <el-row :gutter="16">
        <el-col :span="form.category === 'ERRAND' ? 12 : 8">
          <el-form-item :label="form.category === 'ERRAND' ? '报酬交换条件' : '酬劳（元）'">
            <el-input v-if="form.category === 'ERRAND'" v-model="form.rewardText" placeholder="如：一杯奶茶 / 10元 / 面议" />
            <el-input-number v-else v-model="form.reward" :min="0" :precision="0" style="width:100%" placeholder="0 表示面议" />
          </el-form-item>
        </el-col>
        <el-col :span="form.category === 'ERRAND' ? 6 : 8">
          <el-form-item label="截止时间" prop="deadline">
            <el-date-picker v-model="form.deadline" type="datetime" placeholder="选择"
              style="width:100%" value-format="YYYY-MM-DDTHH:mm:ss" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="接单人数" prop="maxAcceptors">
            <el-input-number v-model="form.maxAcceptors" :min="1" :max="50" style="width:100%" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="接单限制">
        <el-select v-model="form.genderLimit" style="width:200px">
          <el-option label="不限" value="NONE" />
          <el-option label="仅限女生" value="FEMALE_ONLY" />
          <el-option label="仅限男生" value="MALE_ONLY" />
        </el-select>
      </el-form-item>

      <!-- ═══ 提交 ═══ -->
      <el-form-item>
        <el-button type="primary" :loading="submitting" native-type="submit" size="large" class="submit-btn">
          {{ submitting ? '发布中...' : '发布需求' }}
        </el-button>
        <el-button size="large" @click="$router.back()">取消</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup>
import { reactive, ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Delete } from '@element-plus/icons-vue';
import api from '@/api/request';

const router = useRouter();
const formRef = ref(null);
const submitting = ref(false);

// ── 分类卡片 ──
const categories = [
  { key: 'ERRAND',      icon: '🏃', name: '跑腿代取', desc: '快递、带饭、跑腿' },
  { key: 'STUDY',       icon: '📚', name: '学习辅导', desc: '一对一、组队' },
  { key: 'SECOND_HAND', icon: '🛒', name: '二手交易', desc: '闲置买卖' },
  { key: 'TEAM',        icon: '👥', name: '组队匹配', desc: '比赛、拼单' },
  { key: 'OTHER',       icon: '📌', name: '其他', desc: '更多需求' },
];

// ── 表单 ──
const form = reactive({
  category: '',
  subType: '',
  title: '',
  description: '',
  reward: null,
  rewardText: '',
  deadline: null,
  maxAcceptors: 1,
  location: '',
  genderLimit: 'NONE',
  // 跑腿
  pickupCodes: [''],
  pickupLocation: '',
  deliveryLocation: '',
  packageCount: 1,
  foodList: '',
  tastePreference: '',
  // 辅导
  courseName: '', studyMode: '', expectedHours: null, hourlyRate: null,
  // 二手
  itemName: '', originalPrice: null, sellingPrice: null, itemCondition: '',
  tradeLocation: '',
  // 组队
  teamType: '', memberLimit: 5, joinDeadline: null, joinRequirement: '',
});

function addCode() { form.pickupCodes.push(''); }
function removeCode(i) { form.pickupCodes.splice(i, 1); }

// ── 切换分类 → 清空分类特定字段 ──
watch(() => form.category, () => {
  Object.assign(form, {
    subType: '', pickupCodes: [''], pickupLocation: '', deliveryLocation: '',
    packageCount: 1, foodList: '', tastePreference: '',
    courseName: '', studyMode: '', expectedHours: null, hourlyRate: null,
    itemName: '', originalPrice: null, sellingPrice: null, itemCondition: '', tradeLocation: '',
    memberLimit: 5, joinDeadline: null, joinRequirement: '',
    rewardText: '', location: '',
  });
  formRef.value?.clearValidate();
});

// ── 动态校验规则 ──
const rules = computed(() => {
  const base = {
    category: [{ required: true, message: '请选择分类', trigger: 'change' }],
    title: [
      { required: true, message: '请输入标题', trigger: 'blur' },
      { max: 100, message: '标题不超过100字', trigger: 'blur' },
    ],
    maxAcceptors: [
      { required: true, message: '', trigger: 'blur' },
      { type: 'number', min: 1, message: '至少1人', trigger: 'blur' },
    ],
  };
  const cat = {
    ERRAND: {
      subType: [{ required: true, message: '请选择跑腿类型', trigger: 'change' }],
      pickupLocation: [{ required: true, message: '请填写取货点', trigger: 'blur' }],
      deliveryLocation: [{ required: true, message: '请填写送货点', trigger: 'blur' }],
      ...(form.subType === 'MEAL' ? {
        foodList: [{ required: true, message: '请填写餐品列表', trigger: 'blur' }],
      } : {}),
    },
    STUDY: {
      courseName: [{ required: true, message: '请填写课程名称', trigger: 'blur' }],
    },
    SECOND_HAND: {
      itemName:      [{ required: true, message: '请填写商品名称', trigger: 'blur' }],
      sellingPrice:  [{ required: true, message: '请填写售价', trigger: 'blur' }],
      tradeLocation: [{ required: true, message: '请填写交易地点', trigger: 'blur' }],
    },
    TEAM: {
      subType:      [{ required: true, message: '请选择组队类型', trigger: 'change' }],
      memberLimit:  [
        { required: true, message: '', trigger: 'blur' },
        { type: 'number', min: 2, max: 10, message: '2-10人', trigger: 'blur' },
      ],
      joinDeadline: [{ required: true, message: '请选择截止时间', trigger: 'change' }],
    },
  };
  return { ...base, ...(cat[form.category] || {}) };
});

// ── 提交 ──
async function handlePublish() {
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  submitting.value = true;
  try {
    // 跑腿任务：取件码合并为逗号分隔字符串
    const pickupCode = form.pickupCodes.filter(c => c.trim()).join(',') || undefined;
    // 报酬：ERRAND 用文本，其他用数字
    const reward = form.category === 'ERRAND'
      ? (form.rewardText || undefined)
      : (form.reward || undefined);

    const payload = {
      category: form.category,
      title: form.title.trim(),
      description: form.description || undefined,
      maxAcceptors: form.maxAcceptors || 1,
      reward,
      deadline: form.deadline || undefined,
      location: form.category === 'ERRAND' ? form.deliveryLocation : (form.location || undefined),
      genderLimit: form.genderLimit,
      subType: form.subType || undefined,
      // 跑腿
      expressStation: form.category === 'ERRAND' ? form.pickupLocation : undefined,
      pickupCode,
      packageCount: form.packageCount || undefined,
      foodList: form.foodList || undefined,
      tastePreference: form.tastePreference || undefined,
      // 辅导
      courseName: form.courseName || undefined,
      studyMode: form.studyMode || undefined,
      expectedHours: form.expectedHours || undefined,
      hourlyRate: form.hourlyRate || undefined,
      // 二手
      itemName: form.itemName || undefined,
      originalPrice: form.originalPrice || undefined,
      sellingPrice: form.sellingPrice || undefined,
      itemCondition: form.itemCondition || undefined,
      tradeLocation: form.tradeLocation || undefined,
      // 组队
      memberLimit: form.memberLimit || undefined,
      joinDeadline: form.joinDeadline || undefined,
      joinRequirement: form.joinRequirement || undefined,
    };

    const res = await api.post('/tasks', payload);
    if (res.code === 200) {
      ElMessage.success(`发布成功！任务ID: ${res.data.taskId}`);
      router.push(`/tasks/${res.data.taskId}`);
    }
  } catch {
    // 拦截器处理
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.publish-page { max-width: 780px; margin: 0 auto; }
.publish-page h2 { margin-bottom: 24px; }

.category-pick :deep(.el-form-item__content) { display: block; }

.cat-cards {
  display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px;
}

.cat-card {
  border: 2px solid #e8e8e8; border-radius: 10px; padding: 16px 8px;
  text-align: center; cursor: pointer; transition: all 0.2s;
  display: flex; flex-direction: column; align-items: center; gap: 4px;
}
.cat-card:hover { border-color: #a0cfff; background: #f0f7ff; }
.cat-card.active { border-color: #409eff; background: #ecf5ff; }

.cat-icon { font-size: 28px; }
.cat-name { font-size: 14px; font-weight: 600; color: #333; }
.cat-desc { font-size: 11px; color: #999; }

.pickup-code-row { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }

.submit-btn { min-width: 160px; }
</style>
