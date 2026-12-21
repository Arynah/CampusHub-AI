import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import api from '@/api/request';

/**
 * 用户状态管理
 * 存储 token、用户信息、登录/登出逻辑
 */
export const useUserStore = defineStore('user', () => {
  // ── State ──
  const token       = ref(localStorage.getItem('token') || '');
  const userInfo    = ref(JSON.parse(localStorage.getItem('user') || 'null'));
  const unreadCount = ref(0);

  // ── Getters ──
  const isLoggedIn    = computed(() => !!token.value);
  const creditScore   = computed(() => userInfo.value?.creditScore || 0);
  const nickname      = computed(() => userInfo.value?.nickname || '未登录');
  const isAdmin       = computed(() => userInfo.value?.role === 'ADMIN');

  // ── Actions ──

  /** 登录 */
  async function login(studentId, password) {
    const res = await api.post('/auth/login', { studentId, password });
    if (res.code === 200) {
      token.value = res.data.token;
      userInfo.value = res.data.user;
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
    }
    return res;
  }

  /** 注册 */
  async function register(data) {
    const res = await api.post('/users/register', data);
    return res;
  }

  /** 获取最新用户信息 */
  async function fetchProfile() {
    if (!token.value) return;
    try {
      const res = await api.get('/users/profile');
      if (res.code === 200) {
        userInfo.value = res.data;
        localStorage.setItem('user', JSON.stringify(res.data));
      }
    } catch {
      // token 过期 → 清空
      logout();
    }
  }

  /** 获取未读消息数 */
  async function fetchUnread() {
    if (!token.value) return;
    try {
      const res = await api.get('/messages/unread');
      if (res.code === 200) unreadCount.value = res.data?.total || 0;
    } catch { /* */ }
  }

  /** 登出 */
  function logout() {
    token.value = '';
    userInfo.value = null;
    unreadCount.value = 0;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }

  return {
    token, userInfo, unreadCount, isLoggedIn, creditScore, nickname, isAdmin,
    login, register, fetchProfile, fetchUnread, logout,
  };
});
