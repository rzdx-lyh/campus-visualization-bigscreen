<script setup>
// 导入响应式工具、生命周期和 ECharts。
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'

// 接收总人数、性别比例、地区或职称比例，以及同名统计。
const props = defineProps({
  // 当前页面的总人数。
  studentCount: {
    type: Number,
    default: 0,
  },
  // 性别环形图数据。
  genderRatio: {
    type: Array,
    default: () => [],
  },
  // 第二个环形图的数据；学生端是籍贯，教师端是职称。
  provinceRatio: {
    type: Array,
    default: () => [],
  },
  // 同名饼图使用的数据。
  surNameList: {
    type: Array,
    default: () => [],
  },
})

// 性别比例环形图配置。
const genderConfig = computed(() => ({
  // 环形线条宽度。
  lineWidth: 24,
  // 中央数字和图形的颜色。
  digitalFlopStyle: {
    fill: '#32c5e9',
  },
  // 组件的数据来自父页面。
  data: props.genderRatio,
}))

// 第二个比例环形图配置。
const provinceConfig = computed(() => ({
  lineWidth: 24,
  digitalFlopStyle: {
    fill: 'pink',
  },
  data: props.provinceRatio,
}))

// 保存饼图容器、实例和尺寸监听器。
const chartRef = ref(null)
let chartInstance = null
let resizeObserver = null

// 根据姓氏数据重新绘制同名饼图。
const renderChart = () => {
  // 容器不存在时直接返回。
  if (!chartRef.value) return

  // 首次进入时初始化 ECharts。
  if (!chartInstance) {
    chartInstance = echarts.init(chartRef.value)
  }

  // 每次更新都用完整配置替换，避免旧数据残留。
  chartInstance.setOption(
    {
      // 饼图标题。
      title: {
        text: '同名数据统计',
        textStyle: {
          color: '#c7dbfc',
        },
      },
      // 鼠标停在扇区上时显示人数和百分比。
      tooltip: {
        trigger: 'item',
        formatter: '{b}: {c}人 ({d}%)',
      },
      // 图例放在底部，数量较多时可以滚动。
      legend: {
        bottom: 0,
        textStyle: {
          color: '#9db9d6',
          fontSize: 10,
        },
        itemWidth: 10,
        itemHeight: 10,
        type: 'scroll',
      },
      // 用圆环展示各个姓氏的数量。
      series: [
        {
          type: 'pie',
          radius: ['30%', '50%'],
          data: props.surNameList,
        },
      ],
    },
    true,
  )
}

// 容器尺寸改变时重新调整图表。
const resizeChart = () => {
  chartInstance?.resize()
}

// 页面挂载后立即绘图，并监听后续尺寸变化。
onMounted(() => {
  renderChart()

  // 容器尺寸变化后同步图表，避免切换窗口大小时被拉伸。
  window.addEventListener('resize', resizeChart)
  if (typeof ResizeObserver !== 'undefined' && chartRef.value) {
    resizeObserver = new ResizeObserver(resizeChart)
    resizeObserver.observe(chartRef.value)
  }
})

// 姓氏数据更新后重新设置饼图。
watch(() => props.surNameList, renderChart, { deep: true, flush: 'post' })

// 组件销毁时移除事件、监听器和 ECharts 实例。
onBeforeUnmount(() => {
  window.removeEventListener('resize', resizeChart)
  resizeObserver?.disconnect()
  chartInstance?.dispose()
  chartInstance = null
})
</script>

<template>
  <!-- 左侧综合面板包含人数、两个环形图和同名饼图。 -->
  <dv-border-box3 class="width100 ratio-box">
    <!-- 面板标题。 -->
    <div class="title">
      <dv-decoration5 :dur="20" />
      全校在籍学生实时数据
    </div>

    <!-- 中间大数字显示当前页面总人数。 -->
    <dv-decoration-9 class="dv-decoration-9">
      <div>{{ studentCount }}人</div>
    </dv-decoration-9>

    <!-- 标题与数字之间的装饰线。 -->
    <dv-decoration2 class="line" :dur="10" />

    <!-- 左右两个环形图之间有竖向装饰线。 -->
    <div class="ring-chart-box flex">
      <dv-active-ring-chart class="ring-chart" :config="genderConfig" />
      <dv-decoration2 class="reverse-line" :dur="10" reverse />
      <dv-active-ring-chart class="ring-chart" :config="provinceConfig" />
    </div>

    <!-- 环形图和饼图之间的横向装饰线。 -->
    <dv-decoration2 class="line reverse-line-horizontal" :dur="10" />

    <!-- 同名统计饼图在这里绘制。 -->
    <div ref="chartRef" class="chart"></div>
  </dv-border-box3>
</template>

<style scoped>
/* 整个面板纵向排列各个图表。 */
.ratio-box {
  display: flex;
  flex-direction: column;
  height: 100%;
  box-sizing: border-box;
}

/* 面板标题居中显示。 */
.ratio-box .title {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 0.6rem;
  text-align: center;
  font-weight: bold;
  color: #c7dbfc;
  font-family:
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    Roboto,
    Oxygen,
    Ubuntu,
    Cantarell,
    'Open Sans',
    'Helvetica Neue',
    sans-serif;
}

/* 中间的大数字区域保持为正方形。 */
.ratio-box .dv-decoration-9 {
  width: 9rem;
  height: 9rem;
  margin: 1rem auto;
}

/* 横向装饰线的宽度和高度。 */
.ratio-box .line {
  width: 90%;
  height: 0.3rem;
  margin: 0 1.5rem;
}

/* 把第二条横线水平翻转，形成上下对称效果。 */
.ratio-box .reverse-line-horizontal {
  transform: rotateY(180deg);
}

/* 两个环形图横向排列。 */
.ratio-box .ring-chart-box {
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-evenly;
}

/* 每个环形图占一半宽度。 */
.ratio-box .ring-chart {
  flex: 0 1 50%;
  height: 12rem;
  min-height: 10rem;
}

/* 调整环形图内部名称文字的大小。 */
.ratio-box .ring-chart :deep(.active-ring-name) {
  font-size: 0.9rem !important;
}

/* 环形图之间的竖向装饰线。 */
.ratio-box .reverse-line {
  width: 0.3rem;
  height: 10rem;
  min-height: 10rem;
}

/* 底部同名统计饼图的高度。 */
.ratio-box .chart {
  width: 100%;
  height: 20rem;
  min-height: 20rem;
}
</style>
