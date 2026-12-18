<script setup>
// 导入校园地图底图、中心点标记和其他点位标记。
import bgImgUrl from '@/assets/images/gy_map.png'
import centerPointImg from '@/assets/images/mapCenterPoint.png'
import pointsImg from '@/assets/images/mapPoint.png'

// 坐标按底图宽高计算，换底图时需要重新调整这些位置。
const points = [
  // 各个建筑和出入口在底图上的名称与相对位置。
  { position: [0.54, 0.93], text: '东南门' },
  { position: [0.43, 0.76], text: '创新楼' },
  { position: [0.33, 0.6], text: '领航体育中心' },
  { position: [0.52, 0.56], text: '科学楼' },
  { position: [0.28, 0.39], text: '求实楼' },
  { position: [0.25, 0.3], text: '领航艺术中心' },
  { position: [0.38, 0.16], text: '知行楼' },
  { position: [0.37, 0.25], text: '中华图书馆' },
  { position: [0.25, 0.12], text: '德艺楼' },
  { position: [0.11, 0.12], text: '聚贤楼' },
  { position: [0.21, 0.2], text: '学生宿舍楼群' },
  { position: [0.45, 0.27], text: '航天食堂' },
  { position: [0.5, 0.23], text: '专家楼' },
  { position: [0.58, 0.12], text: '英才楼' },
  { position: [0.62, 0.17], text: '仁爱楼' },
  { position: [0.63, 0.23], text: '德润食府' },
  { position: [0.8, 0.17], text: '学生宿舍楼群' },
  { position: [0.62, 0.67], text: '待建' },
  { position: [0.65, 0.47], text: '待建' },
]

// 组装 DataV 飞线地图需要的配置。
const config = {
  // 地图背景图。
  bgImgUrl,
  // 地图中心点，坐标也是相对底图的比例。
  centerPoint: [0.37, 0.25],
  // 所有散点及其名称。
  points,
  // 中心点使用单独的图片标记。
  centerPointImg: {
    url: centerPointImg,
  },
  // 普通建筑点使用另一种图片标记。
  pointsImg: {
    url: pointsImg,
  },
}
</script>

<template>
  <!-- 外层边框负责地图容器的装饰。 -->
  <dv-border-box12 class="width100 fly-map-box">
    <!-- 飞线地图按照配置绘制底图和建筑标记。 -->
    <dv-flyline-chart class="dv-flyline-chart" :config="config" />
  </dv-border-box12>
</template>

<style scoped>
/* 地图放在中间内容区，并自动占满剩余高度。 */
.fly-map-box {
  flex: 1;
  min-height: 0;
  padding: 0.6rem;
  box-sizing: border-box;
}

/* 让 DataV 地图组件贴合容器宽高。 */
.fly-map-box .dv-flyline-chart {
  width: 100%;
  height: 100%;
}
</style>
