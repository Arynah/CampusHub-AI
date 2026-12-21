<template>
  <div class="login-page">
    <!-- 左侧装饰 -->
    <div class="login-left">
      <div class="brand">
        <div class="brand-icon">🏫</div>
        <h1>CampusHub</h1>
        <p>校园互助服务平台</p>
      </div>
      <div class="features">
        <div class="feature" v-for="f in features" :key="f.text">
          <span class="feature-icon">{{ f.icon }}</span>
          <span>{{ f.text }}</span>
        </div>
      </div>
    </div>

    <!-- 右侧登录表单 -->
    <div class="login-right">
      <div class="form-wrapper">
        <h2>欢迎回来</h2>
        <p class="subtitle">请使用学号登录</p>

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          size="large"
          @submit.prevent="handleLogin"
        >
          <el-form-item label="学号" prop="studentId">
            <el-input
              v-model="form.studentId"
              placeholder="请输入9位学号"
              :prefix-icon="User"
              maxlength="9"
              clearable
            />
          </el-form-item>

          <el-form-item label="密码" prop="password">
            <el-input
              v-model="form.password"
              type="password"
              placeholder="请输入密码"
              :prefix-icon="Lock"
              show-password
              @keyup.enter="handleLogin"
            />
          </el-form-item>

          <el-form-item>
            <el-button
              type="primary"
              :loading="loading"
              native-type="submit"
              class="submit-btn"
            >
              {{ loading ? '登录中...' : '登 录' }}
            </el-button>
          </el-form-item>
        </el-form>

        <div class="form-footer">
          还没有账号？
          <router-link to="/register" class="link">立即注册</router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { ElMessage } from 'element-plus';
import { User, Lock } from '@element-plus/icons-vue';

const router = useRouter();
const route = useRoute();
const userStore = useUserStore();

const form = reactive({ studentId: '', password: '' });
const formRef = ref(null);
const loading = ref(false);

const features = [
  { icon: '📦', text: '快递代取，足不出户' },
  { icon: '📚', text: '学习辅导，互帮互助' },
  { icon: '🛒', text: '二手交易，物尽其用' },
  { icon: '👥', text: '组队匹配，找到伙伴' },
];

const rules = {
  studentId: [
    { required: true, message: '请输入学号', trigger: 'blur' },
    { pattern: /^\d{9}$/, message: '学号为9位数字', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
  ],
};

async function handleLogin() {
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;
  try {
    const res = await userStore.login(form.studentId, form.password);
    if (res.code === 200) {
      ElMessage.success(`欢迎回来，${res.data.user.nickname}`);
      const redirect = route.query.redirect || '/';
      router.push(redirect);
    }
  } catch {
    // 错误由 request.js 拦截器统一提示
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
}

/* ── 左侧 ── */
.login-left {
  flex: 1;
  background: linear-gradient(135deg, #409eff 0%, #6366f1 100%);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 60px;
  color: #fff;
}

.brand { text-align: center; margin-bottom: 60px; }
.brand-icon { font-size: 56px; margin-bottom: 16px; }
.brand h1 { font-size: 36px; font-weight: 700; margin: 0 0 8px; }
.brand p  { font-size: 16px; opacity: 0.85; }

.features { display: flex; flex-direction: column; gap: 20px; }
.feature { display: flex; align-items: center; gap: 12px; font-size: 15px; opacity: 0.9; }
.feature-icon { font-size: 22px; }

/* ── 右侧 ── */
.login-right {
  width: 480px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fff;
  padding: 40px;
}

.form-wrapper {
  width: 100%;
  max-width: 380px;
}

.form-wrapper h2 {
  font-size: 26px;
  color: #1a1a1a;
  margin-bottom: 4px;
}

.subtitle {
  color: #999;
  font-size: 14px;
  margin-bottom: 36px;
}

.submit-btn {
  width: 100%;
  height: 44px;
  font-size: 16px;
  letter-spacing: 4px;
}

.form-footer {
  text-align: center;
  font-size: 14px;
  color: #999;
  margin-top: 8px;
}

.link {
  color: #409eff;
  text-decoration: none;
  font-weight: 500;
}

.link:hover { color: #6366f1; }

/* ── 移动端适配 ── */
@media (max-width: 768px) {
  .login-left { display: none; }
  .login-right { width: 100%; }
}
</style>
