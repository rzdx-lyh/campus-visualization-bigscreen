<script setup>
// 引入大屏顶部导航组件。
import comHeader from '@/components/comHeader.vue'
</script>

<template>
  <!-- 让大屏始终占满浏览器可视区域。 -->
  <dv-full-screen-container>
    <!-- 固定在页面顶部的标题、导航和功能按钮。 -->
    <comHeader />
    <!-- 根据当前路由显示学生、教师、院部等页面。 -->
    <RouterView />
  </dv-full-screen-container>
</template>

<style>
/* 大屏最外层容器。 */
#dv-full-screen-container {
  /* 纵向排列头部和页面内容。 */
  display: flex;
  flex-direction: column;
  /* 高度始终与浏览器窗口一致。 */
  height: 100vh;
  /* 留出大屏四周的间距。 */
  padding: 0.6rem;
  /* padding 不额外撑大容器。 */
  box-sizing: border-box;
  /* 统一页面默认文字颜色。 */
  color: #c7dbfc;
  /* 使用校园主题背景图，并让图片铺满整个容器。 */
  background: url('@/assets/images/bg.png') no-repeat;
  background-size: 100% 100%;
}
</style>
