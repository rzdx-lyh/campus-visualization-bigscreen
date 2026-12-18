import { createRouter, createWebHashHistory } from 'vue-router'

// 集中声明大屏的页面路由。
const routes = [
  {
    // 访问根路径时默认进入学生大屏。
    path: '/',
    redirect: '/student',
  },
  {
    // 学生数据大屏。
    path: '/student',
    name: 'student',
    // 路由懒加载，只有进入该页面时才下载对应代码。
    component: () => import('../views/student-view/index.vue'),
  },
  {
    // 教师数据大屏。
    path: '/teacher',
    name: 'teacher',
    component: () => import('../views/teacher-view/index.vue'),
  },
  {
    // 院部数据大屏。
    path: '/dept',
    name: 'dept',
    component: () => import('../views/dept-view/index.vue'),
  },
  {
    // 班级数据大屏。
    path: '/class',
    name: 'class',
    component: () => import('../views/class-view/index.vue'),
  },
  {
    // 学校概况页面。
    path: '/school',
    name: 'school',
    component: () => import('../views/school-view/index.vue'),
  },
  {
    // 没有匹配到任何路由时显示 404 页面。
    path: '/:pathMatch(.*)',
    name: '404',
    component: () => import('../views/error-view/404.vue'),
  },
]

// 使用 Hash 模式，部署到普通静态服务器时不需要额外配置重定向。
const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes,
})

// 导出路由实例，供 main.js 注册。
export default router
