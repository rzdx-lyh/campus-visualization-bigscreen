<script setup>
// 使用计算属性，把父页面传入的排名数据转换成组件配置。
import { computed } from 'vue'

// 接收院系或职称等排名数据。
const props = defineProps({
  data: {
    type: Array,
    default: () => [],
  },
})

// DataV 排名榜配置。
const config = computed(() => ({
  // 需要展示的排名列表。
  data: props.data,
  // 数值单位。
  unit: '人',
}))
</script>

<template>
  <!-- 外层边框包住自动滚动的排名榜。 -->
  <dv-border-box8 class="width100 dept-rank-box">
    <!-- 排名数据变化时，会自动重新渲染榜单。 -->
    <dv-scroll-ranking-board class="dv-scroll-ranking-board" :config="config" />
  </dv-border-box8>
</template>

<style scoped>
/* 排名区域占满右侧栏中的一块空间。 */
.dept-rank-box {
  flex: 1;
  min-height: 12.5rem;
  padding: 1rem;
  box-sizing: border-box;
}

/* 排名榜贴合容器宽高。 */
.dept-rank-box .dv-scroll-ranking-board {
  width: 100%;
  height: 100%;
}
</style>
