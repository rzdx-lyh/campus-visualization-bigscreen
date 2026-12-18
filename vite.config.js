// 用 Node 的 URL 工具计算 src 目录的绝对路径。
import { fileURLToPath, URL } from 'node:url'
// 导入 Vite 配置函数和 Vue 插件。
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 导出当前项目的 Vite 配置。
export default defineConfig({
  // 使用相对资源路径，让构建产物既能部署到网页，也能被 Electron 通过 file 协议加载。
  base: './',
  // 启用 Vue 单文件组件解析。
  plugins: [vue()],
  // 配置路径别名，模板和脚本中可以用 @ 表示 src。
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
