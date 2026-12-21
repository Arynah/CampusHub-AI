<template>
  <div class="register-page">
    <div class="register-card">
      <div class="card-header">
        <div class="avatar-preview">
          <el-avatar :size="72" :src="form.avatar || undefined">
            {{ form.nickname?.charAt(0) || '👤' }}
          </el-avatar>
        </div>
        <h2>注册 CampusHub</h2>
        <p>加入校园互助平台</p>
      </div>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
        size="large"
        @submit.prevent="handleRegister"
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
            placeholder="请设置登录密码，至少6位"
            :prefix-icon="Lock"
            show-password
          />
        </el-form-item>

        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="昵称">
              <el-input v-model="form.nickname" placeholder="默认使用学号" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="性别" prop="gender">
              <el-radio-group v-model="form.gender" style="padding-top:6px">
                <el-radio value="男">男</el-radio>
                <el-radio value="女">女</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="手机号" prop="phone">
          <el-input v-model="form.phone" placeholder="请输入手机号" :prefix-icon="Phone" maxlength="11" />
        </el-form-item>

        <el-form-item label="学院" prop="college">
          <el-input v-model="form.college" placeholder="如：计算机科学与技术学院" />
        </el-form-item>

        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="校区" prop="campus">
              <el-select v-model="form.campus" placeholder="选择校区" style="width:100%">
                <el-option label="仙林校区" value="仙林校区" />
                <el-option label="鼓楼校区" value="鼓楼校区" />
                <el-option label="苏州校区" value="苏州校区" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="入学年份" prop="enrollmentYear">
              <el-input v-model="form.enrollmentYear" placeholder="如：2024" maxlength="4" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item>
          <el-button type="primary" :loading="loading" native-type="submit" size="large" class="submit-btn">
            {{ loading ? '注册中...' : '注册' }}
          </el-button>
        </el-form-item>
      </el-form>

      <div class="form-footer">
        已有账号？
        <router-link to="/login" class="link">去登录</router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { User, Lock, Phone } from '@element-plus/icons-vue';
import api from '@/api/request';

const router = useRouter();
const formRef = ref(null);
const loading = ref(false);

const form = reactive({
  studentId: '',
  password: '',
  nickname: '',
  avatar: '',
  phone: '',
  gender: '',
  college: '',
  campus: '',
  enrollmentYear: '',
});

const rules = {
  studentId: [
    { required: true, message: '请输入学号', trigger: 'blur' },
    { pattern: /^\d{9}$/, message: '学号为9位数字', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少6位', trigger: 'blur' },
  ],
  gender: [
    { required: true, message: '请选择性别', trigger: 'change' },
  ],
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: /^1[3-9]\d{9}$/, message: '手机号格式不正确', trigger: 'blur' },
  ],
  college: [{ required: true, message: '请输入学院', trigger: 'blur' }],
  campus: [{ required: true, message: '请选择校区', trigger: 'change' }],
  enrollmentYear: [
    { required: true, message: '请输入入学年份', trigger: 'blur' },
    { pattern: /^\d{4}$/, message: '请输入4位年份', trigger: 'blur' },
  ],
};

async function handleRegister() {
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;
  try {
    const res = await api.post('/users/register', {
      studentId: form.studentId,
      password: form.password,
      nickname: form.nickname || undefined,
      contact: form.phone || undefined,
      gender: form.gender,
      college: form.college,
      campus: form.campus,
      enrollmentYear: Number(form.enrollmentYear),
    });

    if (res.code === 200) {
      ElMessage.success(`注册成功！昵称：${res.data.nickname}，即将跳转登录...`);
      setTimeout(() => router.push('/login'), 1500);
    }
  } catch {
    // 拦截器处理
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.register-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #e8f0fe 0%, #f0e6ff 100%);
  padding: 20px;
}

.register-card {
  width: 520px;
  padding: 40px;
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.08);
}

.card-header { text-align: center; margin-bottom: 28px; }
.avatar-preview { margin-bottom: 16px; }
.card-header h2 { font-size: 22px; color: #1a1a1a; margin: 0 0 4px; }
.card-header p  { font-size: 14px; color: #999; margin: 0; }

.submit-btn { width: 100%; }

.form-footer {
  text-align: center;
  font-size: 14px;
  color: #999;
  margin-top: 8px;
}

.link { color: #409eff; text-decoration: none; font-weight: 500; }
.link:hover { color: #6366f1; }
</style>
