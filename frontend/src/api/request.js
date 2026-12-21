import axios from 'axios';
import { ElMessage } from 'element-plus';

const request = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// ==================== 请求拦截器 ====================
request.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error),
);

// ==================== 响应拦截器 ====================
request.interceptors.response.use(
  (response) => {
    const body = response.data;
    if (body.code === 200) return body;
    // 业务级错误 → 轻提示
    ElMessage.warning(body.message || '操作失败');
    return Promise.reject(body);
  },
  (error) => {
    if (error.response) {
      const { status, data } = error.response;

      switch (status) {
        case 401:
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          if (window.location.pathname !== '/login') {
            window.location.href = '/login';
          }
          ElMessage.warning('登录已过期，请重新登录');
          break;
        case 403:
          ElMessage.warning(data?.message || '权限不足');
          break;
        case 404:
          ElMessage.info(data?.message || '资源不存在');
          break;
        case 409:
          ElMessage.warning(data?.message || '操作冲突');
          break;
        case 429:
          ElMessage.warning(data?.message || '操作频繁，请稍后');
          break;
        case 500:
        default:
          // 服务器/未知错误 → 只在控制台输出，不弹红框
          console.warn(`[API ${status}] ${data?.message || '请求失败'}`);
      }

      return Promise.reject(data || { code: status, message: '请求失败' });
    }

    // 网络不通 → 静默
    console.warn('[API] 网络异常');
    return Promise.reject({ code: 0, message: '网络异常' });
  },
);

export default request;
