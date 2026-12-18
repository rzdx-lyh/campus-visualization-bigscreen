<script setup>
// 导入生命周期、DOM 引用、监听工具和 ECharts。
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'

// 接收每个楼栋当前进出人数。
const props = defineProps({
  data: {
    type: Array,
    default: () => [],
  },
})

// 绑定图表容器，并保存图表实例和尺寸监听器。
const chartRef = ref(null)
let chartInstance = null
let resizeObserver = null

// 根据当前数据重新绘制折线图。
const renderChart = () => {
  // 容器还没有挂载时先不初始化图表。
  if (!chartRef.value) return

  // 首次渲染时创建 ECharts 实例。
  if (!chartInstance) {
    chartInstance = echarts.init(chartRef.value)
  }

  // 传入完整配置；第二个参数 true 表示替换旧配置。
  chartInstance.setOption(
    {
      // 图表标题。
      title: {
        text: '校园楼栋进出人数统计',
        textStyle: {
          color: '#fff',
        },
      },
      // 鼠标移到数据点附近时显示提示。
      tooltip: {
        trigger: 'axis',
      },
      // 右上角提供保存为图片的功能。
      toolbox: {
        feature: {
          saveAsImage: {},
        },
      },
      // 横轴显示七个楼栋或区域。
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: ['创新楼', '科学楼', '领航中心', '求实楼', '图书馆', '航天食堂', '德润食府'],
        // 坐标文字倾斜，并保证每个楼栋名称都显示。
        axisLabel: {
          color: '#9db9d6',
          fontSize: 12,
          rotate: 30,
          interval: 0,
        },
      },
      // 纵轴表示人数。
      yAxis: {
        type: 'value',
        name: '人',
        nameTextStyle: {
          color: '#7fa6c8',
        },
        splitLine: {
          lineStyle: {
            color: '#051018',
          },
        },
      },
      // 只有一组平滑折线，没有数据时用七个零占位。
      series: [
        {
          data: props.data.length ? props.data : [0, 0, 0, 0, 0, 0, 0],
          type: 'line',
          smooth: true,
          areaStyle: {},
        },
      ],
    },
    true,
  )
}

// 图表容器尺寸变化时重新计算画布大小。
const resizeChart = () => {
  chartInstance?.resize()
}

// 组件挂载后开始绘制，并监听窗口与容器尺寸。
onMounted(() => {
  renderChart()

  // ECharts 不会跟随容器自动缩放，侧栏或窗口变化时需要手动 resize。
  window.addEventListener('resize', resizeChart)
  if (typeof ResizeObserver !== 'undefined' && chartRef.value) {
    resizeObserver = new ResizeObserver(resizeChart)
    resizeObserver.observe(chartRef.value)
  }
})

// 父页面收到新的人数后重新设置图表数据。
watch(() => props.data, renderChart, { deep: true, flush: 'post' })

// 离开页面时移除监听并销毁图表实例。
onBeforeUnmount(() => {
  window.removeEventListener('resize', resizeChart)
  resizeObserver?.disconnect()
  chartInstance?.dispose()
  chartInstance = null
})
</script>

<template>
  <!-- 折线图放在右侧栏的边框容器中。 -->
  <dv-border-box7 class="width100 people-count-box" reverse>
    <!-- ECharts 会把折线图绘制到这个 div 中。 -->
    <div ref="chartRef" class="chart"></div>
  </dv-border-box7>
</template>

<style scoped>
/* 图表占据右侧栏的一份弹性空间。 */
.people-count-box {
  flex: 1;
  min-height: 12.5rem;
}

/* 图表容器铺满外框。 */
.people-count-box .chart {
  width: 100%;
  height: 100%;
}
</style>
