<script setup>
// 使用计算属性，把排名数据整理成胶囊图配置。
import { computed } from 'vue'

// 接收籍贯、职称等分类统计数据。
const props = defineProps({
  data: {
    type: Array,
    default: () => [],
  },
})

// DataV 胶囊图配置。
const config = computed(() => ({
  // 要展示的分类和对应数值。
  data: props.data,
  // 每个分类使用不同颜色，方便区分。
  colors: ['#e062ae', '#fb7293', '#e690d1', '#32c5e9', '#96bfff'],
  // 数值单位。
  unit: '人',
  // 最多同时显示八个标签。
  labelNum: 8,
}))
</script>

<template>
  <!-- 外层边框包住分类排名胶囊图。 -->
  <dv-border-box6 class="width100 province-rank-box">
    <!-- 把配置传给 DataV 组件完成绘制。 -->
    <dv-capsule-chart class="dv-capsule-chart" :config="config" />
  </dv-border-box6>
</template>

<style scoped>
/* 分类排名区域占满右侧栏中的一块空间。 */
.province-rank-box {
  flex: 1;
  min-height: 12.5rem;
  padding: 0.6rem;
  box-sizing: border-box;
}

/* 胶囊图随容器宽度和高度变化。 */
.province-rank-box .dv-capsule-chart {
  width: 100%;
  height: 100%;
}
</style>
