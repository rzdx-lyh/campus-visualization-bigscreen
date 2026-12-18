// 加载全局重置样式和响应式字号。
import './assets/base.css'
// 导入 Vue 创建应用所需的入口方法。
import { createApp } from 'vue'
// 导入 DataV 大屏组件库。
import DataVVue3 from '@kjgl77/datav-vue3'
// 导入项目根组件和路由配置。
import App from './App.vue'
import router from './router'

// 创建 Vue 应用实例。
const app = createApp(App)

// 启用路由，使页面可以通过地址栏切换。
app.use(router)
// 注册 DataV 组件，模板里可以直接使用 dv- 开头的组件。
app.use(DataVVue3)

// 把应用挂载到 index.html 中的 #app 节点。
app.mount('#app')
