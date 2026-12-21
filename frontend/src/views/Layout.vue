<template>
  <el-container class="layout">
    <!-- ═══ 顶部导航栏 ═══ -->
    <el-header class="header">
      <div class="header-left">
        <router-link to="/" class="logo">
          <el-icon :size="24"><School /></el-icon>
          <span>CampusHub</span>
        </router-link>
      </div>

      <el-menu
        :default-active="activeMenu"
        mode="horizontal"
        :ellipsis="false"
        router
        class="nav-menu"
      >
        <el-menu-item index="/">
          <el-icon><HomeFilled /></el-icon>
          <span>首页</span>
        </el-menu-item>
        <el-menu-item index="/tasks">
          <el-icon><List /></el-icon>
          <span>任务列表</span>
        </el-menu-item>
        <el-menu-item index="/publish" v-if="userStore.isLoggedIn">
          <el-icon><Plus /></el-icon>
          <span>发布需求</span>
        </el-menu-item>
        <el-menu-item index="/orders" v-if="userStore.isLoggedIn">
          <el-icon><Document /></el-icon>
          <span>订单</span>
        </el-menu-item>
        <el-menu-item index="/messages" v-if="userStore.isLoggedIn">
          <el-icon><ChatDotRound /></el-icon>
          <span>消息</span>
          <span v-if="userStore.unreadCount > 0" class="unread-badge">{{ userStore.unreadCount > 99 ? '99+' : userStore.unreadCount }}</span>
        </el-menu-item>
      </el-menu>

      <div class="header-right">
        <template v-if="userStore.isLoggedIn">
          <el-dropdown>
            <span class="user-info">
              <el-avatar :size="32" :src="userStore.userInfo?.avatar">
                {{ userStore.nickname?.charAt(0) }}
              </el-avatar>
              <span class="nickname">{{ userStore.nickname }}</span>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="$router.push('/profile')">
                  <el-icon><User /></el-icon> 个人中心
                </el-dropdown-item>
                <el-dropdown-item divided @click="handleLogout">
                  <el-icon><SwitchButton /></el-icon> 退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
        <template v-else>
          <el-button type="primary" size="small" @click="$router.push('/login')">
            登录
          </el-button>
          <el-button size="small" @click="$router.push('/register')">
            注册
          </el-button>
        </template>
      </div>
    </el-header>

    <!-- ═══ 主内容区 ═══ -->
    <el-main class="main-content">
      <router-view />
    </el-main>

    <!-- ═══ 底部 ═══ -->
    <el-footer class="footer">
      <span>CampusHub 校园互助服务平台 © 2026</span>
    </el-footer>
  </el-container>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { ElMessage } from 'element-plus';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

// 定时刷新未读数
onMounted(() => {
  if (userStore.isLoggedIn) userStore.fetchUnread();
  setInterval(() => { if (userStore.isLoggedIn) userStore.fetchUnread(); }, 30000);
});

const activeMenu = computed(() => {
  const path = route.path;
  if (path === '/' || path.startsWith('/tasks')) return '/' + path.split('/')[1] || '/';
  for (const prefix of ['/publish', '/orders', '/messages']) {
    if (path.startsWith(prefix)) return prefix;
  }
  return '/';
});

function handleLogout() {
  userStore.logout();
  ElMessage.success('已退出登录');
  router.push('/');
}
</script>

<style scoped>
.layout {
  min-height: 100vh;
  background: #f5f6fa;
}

.header {
  display: flex;
  align-items: center;
  background: #fff;
  border-bottom: 1px solid #e8e8e8;
  padding: 0 24px;
  height: 60px;
  position: sticky;
  top: 0;
  z-index: 100;
  box-shadow: 0 1px 4px rgba(0,0,0,0.04);
}

.header-left {
  flex-shrink: 0;
  margin-right: 24px;
}

.logo {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 700;
  color: #409eff;
  text-decoration: none;
}

.nav-menu {
  flex: 1;
  border-bottom: none !important;
}

.nav-menu .el-menu-item {
  border-bottom: 2px solid transparent;
}

.nav-menu .el-menu-item.is-active {
  border-bottom-color: #409eff;
}

.header-right {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 12px;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.nickname {
  font-size: 14px;
  color: #333;
}

.main-content {
  max-width: 1100px;
  margin: 0 auto;
  padding: 20px;
  min-height: calc(100vh - 120px);
}

.unread-badge {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 18px; height: 18px; padding: 0 5px;
  background: #f56c6c; color: #fff; font-size: 11px; font-weight: 600;
  border-radius: 9px; margin-left: 4px; line-height: 1;
}

.footer {
  text-align: center;
  color: #999;
  font-size: 12px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-top: 1px solid #e8e8e8;
  background: #fff;
}
</style>
