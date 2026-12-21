import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  {
    path: '/',
    component: () => import('@/views/Layout.vue'),
    children: [
      {
        path: '',
        name: 'Home',
        component: () => import('@/views/Home.vue'),
        meta: { title: '首页 - CampusHub' },
      },
      {
        path: 'tasks',
        name: 'TaskList',
        component: () => import('@/views/TaskList.vue'),
        meta: { title: '任务列表 - CampusHub' },
      },
      {
        path: 'tasks/:taskId',
        name: 'TaskDetail',
        component: () => import('@/views/TaskDetail.vue'),
        meta: { title: '任务详情 - CampusHub' },
      },
      {
        path: 'publish',
        name: 'PublishTask',
        component: () => import('@/views/PublishTask.vue'),
        meta: { title: '发布需求 - CampusHub', requiresAuth: true },
      },
      {
        path: 'orders',
        name: 'OrderList',
        component: () => import('@/views/OrderList.vue'),
        meta: { title: '我的订单 - CampusHub', requiresAuth: true },
      },
      {
        path: 'orders/:orderId',
        name: 'OrderDetail',
        component: () => import('@/views/OrderDetail.vue'),
        meta: { title: '订单详情 - CampusHub', requiresAuth: true },
      },
      {
        path: 'messages',
        name: 'Messages',
        component: () => import('@/views/Messages.vue'),
        meta: { title: '消息 - CampusHub', requiresAuth: true },
      },
      {
        path: 'chat/:peerId',
        name: 'Chat',
        component: () => import('@/views/Chat.vue'),
        meta: { title: '聊天 - CampusHub', requiresAuth: true },
      },
      {
        path: 'profile',
        name: 'Profile',
        component: () => import('@/views/Profile.vue'),
        meta: { title: '个人中心 - CampusHub', requiresAuth: true },
      },
    ],
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { title: '登录 - CampusHub' },
  },
  {
    path: '/register',
    name: 'Register',
    component: () => import('@/views/Register.vue'),
    meta: { title: '注册 - CampusHub' },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/NotFound.vue'),
    meta: { title: '404 - CampusHub' },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

// ==================== 全局导航守卫 ====================
router.beforeEach((to, _from, next) => {
  document.title = to.meta.title || 'CampusHub';

  // 需要登录的页面 → 检查 token
  if (to.meta.requiresAuth) {
    const token = localStorage.getItem('token');
    if (!token) {
      return next({ name: 'Login', query: { redirect: to.fullPath } });
    }
  }

  next();
});

export default router;
