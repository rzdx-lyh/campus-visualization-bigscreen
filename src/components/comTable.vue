<script setup>
// 使用计算属性，在父组件数据变化时重新生成表格配置。
import { computed } from 'vue'

// 接收父页面传进来的表头和数据。
const props = defineProps({
  // 表格每一行的数据。
  data: {
    type: Array,
    default: () => [],
  },
  // 表格顶部的列名称。
  header: {
    type: Array,
    default: () => [],
  },
})

// 各页面的列数不同，序号列和较长的名称列需要单独留出宽度。
const getColumnWidth = (columnCount) => {
  // 院部和班级页面只有两列业务数据，名称列需要更宽。
  if (columnCount === 2) {
    return [70, 160, 650]
  }

  // 教师页面有六列业务数据。
  if (columnCount === 6) {
    return [60, 110, 80, 60, 140, 220, 210]
  }

  // 学生页面的列数更多。
  return [60, 110, 80, 60, 100, 170, 180, 120]
}

// 把普通数组转换成 DataV 轮播表能识别的配置。
const config = computed(() => {
  // 序号列不在 header 中，因此总列数要加一。
  const columnCount = props.header.length + 1

  return {
    // 表头名称。
    header: props.header,
    // 表格显示的行数据。
    data: props.data,
    // 自动在最前面增加序号列。
    index: true,
    // 序号列的表头文字。
    indexHeader: '序号',
    // 表头高度。
    headerHeight: '55',
    // 表头透明，直接露出大屏背景。
    headerBGC: '#0bc9ef00',
    // 奇数行透明。
    oddRowBGC: '#0bc9ef00',
    // 偶数行使用很浅的蓝色区分行。
    evenRowBGC: '#0bc9ef17',
    // 屏幕中一次展示八行。
    rowNum: 8,
    // 按业务列数选择对应的列宽。
    columnWidth: getColumnWidth(props.header.length),
    // 所有单元格居中显示。
    align: Array.from({ length: columnCount }, () => 'center'),
  }
})
</script>

<template>
  <!-- 轮播表放在统一的科技风格边框中。 -->
  <dv-border-box13 class="width100 table-box">
    <!-- 表格会自动滚动展示超出当前行数的数据。 -->
    <dv-scroll-board class="dv-scroll-board" :config="config" />
  </dv-border-box13>
</template>

<style scoped>
/* 表格占满中间区域剩余高度。 */
.table-box {
  flex: 1;
  min-height: 0;
  padding: 0.6rem;
  box-sizing: border-box;
}

/* 滚动表格跟随外层容器尺寸。 */
.table-box .dv-scroll-board {
  width: 100%;
  height: 100%;
}
</style>
