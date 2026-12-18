<script setup>
// 导入计算属性、生命周期和响应式变量。
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
// 导入校园地图和 SSE 工具。
import comFlyMap from '@/components/comFlyMap.vue'
import { openStream, streamUrls } from '@/utils/sse'

// 保存学校概况页面建立的全部实时连接。
let sources = []
// 保存课堂动态轮播的定时器。
let statusTimer = null

// 控制首次加载提示。
const isLoading = ref(true)
// 保存学生、教师、院系和班级总量。
const studentCount = ref(0)
const teacherCount = ref(0)
const departments = ref([])
const classes = ref([])
// 保存学生明细，用来生成动态与班级覆盖数据。
const studentRows = ref([])
// 保存性别比例和楼栋人数。
const genderRatio = ref([])
const peopleCountList = ref([])
// 记录当前轮播到第几条课堂动态。
const statusIndex = ref(0)

// 七个楼栋或区域与人数接口返回数组的位置一一对应。
const buildingNames = ['创新楼', '科学楼', '领航中心', '求实楼', '图书馆', '航天食堂', '德润食府']

// 根据当前时间生成更有场景感的校园状态说明。
const getSceneLabel = () => {
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 9) return '清晨 · 校园正在醒来'
  if (hour >= 9 && hour < 12) return '上午 · 课堂全面展开'
  if (hour >= 12 && hour < 14) return '午间 · 校园片刻放慢'
  if (hour >= 14 && hour < 18) return '下午 · 校园持续在线'
  if (hour >= 18 && hour < 22) return '傍晚 · 灯火逐一点亮'
  return '深夜 · 校园安静守护'
}

// 页面打开时记录一次当前场景，避免模板中重复获取时间。
const sceneLabel = getSceneLabel()

// 当前所有楼栋的实时人数总和。
const peopleFlowTotal = computed(() =>
  peopleCountList.value.reduce((total, value) => total + Number(value || 0), 0),
)

// 楼栋人数中的最高值，用于计算每条进度条长度。
const maxBuildingFlow = computed(() => Math.max(1, ...peopleCountList.value))

// 把楼栋名称、当前人数和相对比例排列成榜单。
const buildingStats = computed(() =>
  peopleCountList.value
    .map((value, index) => ({
      // 建筑或区域名称。
      name: buildingNames[index] || `监测点 ${index + 1}`,
      // 当前进出人数。
      value,
      // 人数在全部楼栋中的相对占比。
      percent: Math.round((value / maxBuildingFlow.value) * 100),
    }))
    .sort((left, right) => right.value - left.value),
)

// 当前人数最多的建筑。
const busiestBuilding = computed(() => buildingStats.value[0] ?? { name: '--', value: 0 })

// 男生人数来自后端的 gender 事件。
const maleCount = computed(() => genderRatio.value.find((item) => item.name === '男')?.value ?? 0)

// 女生人数来自后端的 gender 事件。
const femaleCount = computed(() => genderRatio.value.find((item) => item.name === '女')?.value ?? 0)

// 性别总数，用于计算比例条。
const genderTotal = computed(() => maleCount.value + femaleCount.value)

// 男生在已统计学生中的占比。
const malePercent = computed(() => {
  if (!genderTotal.value) return 50
  return (maleCount.value / genderTotal.value) * 100
})

// 已经有学生记录的班级数量。
const activeClassCount = computed(
  () => new Set(studentRows.value.map((student) => student.class_id).filter(Boolean)).size,
)

// 从学生列表中筛选出有课堂状态的记录，形成动态消息流。
const statusFeed = computed(() => studentRows.value.filter((student) => student.class_status))

// 当前展示的课堂动态。
const activeStatus = computed(() => {
  if (!statusFeed.value.length) return null
  return statusFeed.value[statusIndex.value % statusFeed.value.length]
})

// 学生与教师的数量比例。
const studentTeacherRatio = computed(() => {
  if (!teacherCount.value) return '--'
  return (studentCount.value / teacherCount.value).toFixed(1)
})

// 四个大屏入口会带上对应页面的实时指标。
const routeCards = computed(() => [
  {
    code: '01',
    to: '/student',
    title: '学生画像',
    description: '生源、性别与课堂状态',
    value: studentCount.value,
    unit: '名学生',
    color: '#32c5e9',
  },
  {
    code: '02',
    to: '/teacher',
    title: '教师力量',
    description: '职称结构与院系分布',
    value: teacherCount.value,
    unit: '名教师',
    color: '#96bfff',
  },
  {
    code: '03',
    to: '/dept',
    title: '院系生态',
    description: '学生与教师双维对比',
    value: departments.value.length,
    unit: '个院系',
    color: '#e690d1',
  },
  {
    code: '04',
    to: '/class',
    title: '班级编队',
    description: '专业集群与课堂切片',
    value: classes.value.length,
    unit: '个班级',
    color: '#fb7293',
  },
])

// 手动查看下一条课堂动态。
const showNextStatus = () => {
  if (!statusFeed.value.length) return
  statusIndex.value = (statusIndex.value + 1) % statusFeed.value.length
}

// 点击底部圆点可以直接切换课堂动态。
const selectStatus = (index) => {
  statusIndex.value = index
}

// 进入页面后连接五个已有接口，组合成校园综合态势。
onMounted(() => {
  // 院系列表提供院系总数。
  const deptSource = openStream(streamUrls.dept, {
    depts(data) {
      departments.value = data
    },
  })

  // 班级列表提供班级总数。
  const classSource = openStream(streamUrls.class, {
    classes(data) {
      classes.value = data
    },
  })

  // 学生接口提供总数、性别比例、明细和课堂动态。
  const studentSource = openStream(streamUrls.student, {
    students(data) {
      studentRows.value = data
    },
    count(data) {
      studentCount.value = data.count
    },
    gender(data) {
      genderRatio.value = data
    },
  })

  // 教师接口只需要总数。
  const teacherSource = openStream(streamUrls.teacher, {
    count(data) {
      teacherCount.value = data.count
    },
  })

  // 楼栋人数接口提供校园空间热度。
  const peopleSource = openStream(streamUrls.people, {
    people(data) {
      peopleCountList.value = data
    },
  })

  // 保存连接对象，页面销毁时统一关闭。
  sources = [deptSource, classSource, studentSource, teacherSource, peopleSource]

  // 每四秒自动切换一条课堂动态，让页面保持轻微流动。
  statusTimer = window.setInterval(() => {
    if (statusFeed.value.length) {
      statusIndex.value = (statusIndex.value + 1) % statusFeed.value.length
    }
  }, 4000)

  // 页面主体已经渲染，关闭整页加载提示。
  isLoading.value = false
})

// 离开页面时关闭 SSE 和动态定时器。
onBeforeUnmount(() => {
  sources.forEach((source) => source.close())
  window.clearInterval(statusTimer)
})
</script>

<template>
  <!-- 首次进入时显示加载提示。 -->
  <dv-loading v-if="isLoading">数据加载中...</dv-loading>

  <!-- 学校概况页面采用运行指数、数字沙盘、校园动态三栏布局。 -->
  <main v-else class="school-screen">
    <!-- 左栏显示校园运行指数和教学版图。 -->
    <aside class="school-column school-column--left">
      <dv-border-box3 class="theme-panel command-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">校园实时运行</p>
            <h2 class="screen-panel__title">运行指挥</h2>
          </div>
          <span class="screen-panel__tag">实时</span>
        </header>

        <!-- 雷达圆环让页面中心数据更有“监测”感。 -->
        <div class="command-scene">
          <div class="command-radar">
            <span></span>
            <span></span>
            <span></span>
            <i></i>
          </div>
          <div class="command-scene__copy">
            <small>当前校园场景</small>
            <strong>{{ sceneLabel }}</strong>
          </div>
        </div>

        <!-- 楼栋人数总和作为学校概况的核心运行指标。 -->
        <div class="command-flow">
          <div>
            <span>实时校园流量</span>
            <strong>{{ peopleFlowTotal.toLocaleString() }}</strong>
            <small>人次</small>
          </div>
          <p>来自 {{ buildingStats.length }} 个校园监测点</p>
        </div>

        <!-- 最活跃建筑和课堂覆盖情况。 -->
        <div class="command-insights">
          <div>
            <span>最活跃区域</span>
            <strong>{{ busiestBuilding.name }}</strong>
            <small>{{ busiestBuilding.value.toLocaleString() }} 人次</small>
          </div>
          <div>
            <span>课堂数据覆盖</span>
            <strong>{{ activeClassCount }} / {{ classes.length }}</strong>
            <small>个班级已有学生</small>
          </div>
        </div>
      </dv-border-box3>

      <!-- 四项总量让用户快速掌握学校规模。 -->
      <dv-border-box12 class="theme-panel map-overview-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">全校数据</p>
            <h2 class="screen-panel__title">教学版图</h2>
          </div>
          <span class="screen-panel__tag">全校数据</span>
        </header>

        <div class="overview-grid">
          <article style="--metric-color: #32c5e9">
            <span>学生规模</span>
            <strong>{{ studentCount }}</strong>
            <p>在籍学生</p>
            <i></i>
          </article>
          <article style="--metric-color: #96bfff">
            <span>教师规模</span>
            <strong>{{ teacherCount }}</strong>
            <p>教师团队</p>
            <i></i>
          </article>
          <article style="--metric-color: #e690d1">
            <span>院系规模</span>
            <strong>{{ departments.length }}</strong>
            <p>教学院系</p>
            <i></i>
          </article>
          <article style="--metric-color: #fb7293">
            <span>班级规模</span>
            <strong>{{ classes.length }}</strong>
            <p>活跃班级</p>
            <i></i>
          </article>
        </div>

        <!-- 学生与教师比例显示在四宫格底部。 -->
        <div class="ratio-strip">
          <div>
            <span>学生 / 教师</span>
            <strong>{{ studentTeacherRatio }} : 1</strong>
          </div>
          <div class="ratio-strip__line">
            <span></span>
          </div>
          <p>数据由各业务大屏实时汇总</p>
        </div>
      </dv-border-box12>
    </aside>

    <!-- 中间区域以数字沙盘为中心，下面连接四个专题页面。 -->
    <section class="school-column school-column--center">
      <div class="school-map">
        <!-- 沙盘标题叠加在地图上边缘。 -->
        <div class="school-map__heading">
          <div>
            <p class="screen-panel__eyebrow">校园实时位置</p>
            <h2>校园数字沙盘</h2>
          </div>
          <span>
            <i></i>
            五个数据源已接入
          </span>
        </div>

        <!-- 校园地图作为学校概况的主视觉。 -->
        <comFlyMap class="school-map__canvas" />

        <!-- 左下角悬浮显示当前校园场景。 -->
        <div class="school-map__caption">
          <span>当前场景</span>
          <strong>{{ sceneLabel }}</strong>
        </div>
      </div>

      <!-- 四张入口卡把学校概况与其他大屏连接起来。 -->
      <dv-border-box13 class="theme-panel routes-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">快捷切换</p>
            <h2 class="screen-panel__title">专题入口</h2>
          </div>
          <span class="screen-panel__tag">四屏联动</span>
        </header>

        <div class="route-grid">
          <RouterLink
            v-for="route in routeCards"
            :key="route.to"
            :to="route.to"
            class="route-card"
            :style="{ '--route-color': route.color }"
          >
            <span class="route-card__code">{{ route.code }}</span>
            <span class="route-card__arrow">↗</span>
            <h3>{{ route.title }}</h3>
            <p>{{ route.description }}</p>
            <div>
              <strong>{{ route.value }}</strong>
              <span>{{ route.unit }}</span>
            </div>
          </RouterLink>
        </div>
      </dv-border-box13>
    </section>

    <!-- 右栏显示楼栋热度和实时课堂动态。 -->
    <aside class="school-column school-column--right">
      <dv-border-box6 class="theme-panel vitality-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">楼栋实时人数</p>
            <h2 class="screen-panel__title">空间热度</h2>
          </div>
          <span class="screen-panel__tag">实时人数</span>
        </header>

        <!-- 按人数从高到低显示七个楼栋。 -->
        <div class="building-list">
          <article
            v-for="(building, index) in buildingStats"
            :key="building.name"
            class="building-row"
          >
            <span class="building-row__rank">{{ String(index + 1).padStart(2, '0') }}</span>
            <div class="building-row__content">
              <div>
                <strong>{{ building.name }}</strong>
                <span>{{ building.value.toLocaleString() }}</span>
              </div>
              <div class="building-row__track">
                <span :style="{ width: `${building.percent}%` }"></span>
              </div>
            </div>
          </article>
        </div>
      </dv-border-box6>

      <dv-border-box8 class="theme-panel status-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">学生动态</p>
            <h2 class="screen-panel__title">正在发生</h2>
          </div>
          <span class="screen-panel__tag">{{ statusFeed.length }} 条动态</span>
        </header>

        <!-- 当前课堂状态会每四秒自动轮换。 -->
        <div v-if="activeStatus" class="moment-card">
          <span class="moment-card__quote">“</span>
          <p>{{ activeStatus.class_status }}</p>
          <div class="moment-card__person">
            <span>{{ activeStatus.name.slice(0, 1) }}</span>
            <div>
              <strong>{{ activeStatus.name }}</strong>
              <small>{{ activeStatus.class_name }} · {{ activeStatus.dept_name }}</small>
            </div>
          </div>
        </div>

        <!-- 圆点表示轮播位置，也可以手动点击切换。 -->
        <div class="moment-dots">
          <button
            v-for="index in Math.min(statusFeed.length, 5)"
            :key="index"
            type="button"
            :class="{ 'is-active': statusIndex % Math.min(statusFeed.length, 5) === index - 1 }"
            @click="selectStatus(index - 1)"
          ></button>
          <button type="button" class="moment-next" @click="showNextStatus">下一条</button>
        </div>

        <!-- 学生性别比例补充学校整体画像。 -->
        <div class="student-profile">
          <div class="student-profile__heading">
            <span>学生构成</span>
            <small>{{ maleCount }} 男 · {{ femaleCount }} 女</small>
          </div>
          <div class="student-profile__track">
            <span class="student-profile__male" :style="{ width: `${malePercent}%` }"></span>
            <span class="student-profile__female"></span>
          </div>
        </div>
      </dv-border-box8>
    </aside>
  </main>
</template>

<style scoped>
/* 学校概况页面同样使用三栏布局，但强调金色与青色的指挥中心氛围。 */
.school-screen {
  display: grid;
  grid-template-columns: minmax(17.5rem, 0.24fr) minmax(0, 0.49fr) minmax(20rem, 0.27fr);
  gap: 0.75rem;
  height: calc(100vh - 7.5rem);
  min-height: 0;
  color: #c7dbfc;
  font-family:
    'Microsoft YaHei',
    'PingFang SC',
    system-ui,
    -apple-system,
    sans-serif;
}

/* 每列纵向排列内部面板。 */
.school-column {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  min-height: 0;
}

/* 左上运行指挥面板占稍多空间。 */
.command-panel {
  flex: 1.08 1 0;
  min-height: 0;
  padding: 1rem;
}

/* 左下教学版图面板。 */
.map-overview-panel {
  flex: 0.92 1 0;
  min-height: 0;
  padding: 1rem;
}

/* 雷达和场景说明横向排布。 */
.command-scene {
  display: flex;
  gap: 0.85rem;
  align-items: center;
  margin-top: 0.9rem;
}

.command-radar {
  position: relative;
  flex: 0 0 5.4rem;
  width: 5.4rem;
  height: 5.4rem;
  overflow: hidden;
  background: radial-gradient(circle, rgba(50, 197, 233, 0.1), transparent 68%);
  border: 1px solid rgba(50, 197, 233, 0.24);
  border-radius: 50%;
}

.command-radar span {
  position: absolute;
  border: 1px solid rgba(50, 197, 233, 0.16);
  border-radius: 50%;
  inset: 22%;
}

.command-radar span:nth-child(2) {
  inset: 38%;
}

.command-radar span:nth-child(3) {
  inset: 4%;
}

.command-radar i {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 50%;
  height: 1px;
  background: linear-gradient(90deg, #32c5e9, transparent);
  transform-origin: left center;
  animation: radar-sweep 4s linear infinite;
}

.command-radar::after {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 0.42rem;
  height: 0.42rem;
  content: '';
  background: #96dfff;
  border-radius: 50%;
  box-shadow: 0 0 0.75rem #32c5e9;
  transform: translate(-50%, -50%);
}

.command-scene__copy small,
.command-scene__copy strong {
  display: block;
}

.command-scene__copy small {
  color: #728da8;
  font-size: 0.61rem;
  letter-spacing: 0.08em;
}

.command-scene__copy strong {
  margin-top: 0.32rem;
  color: #e4f7ff;
  font-size: 0.84rem;
  font-weight: 500;
  line-height: 1.5;
}

/* 实时总人数的排版像仪表盘主读数。 */
.command-flow {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-top: 0.8rem;
  padding: 0.7rem 0;
  border-top: 1px solid rgba(110, 171, 215, 0.12);
  border-bottom: 1px solid rgba(110, 171, 215, 0.12);
}

.command-flow span,
.command-flow strong,
.command-flow small {
  display: block;
}

.command-flow span {
  color: #7f9db7;
  font-size: 0.62rem;
  letter-spacing: 0.08em;
}

.command-flow strong {
  margin-top: 0.28rem;
  color: #f0fbff;
  font-size: 2.1rem;
  font-weight: 300;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 0 1.1rem rgba(73, 220, 255, 0.42);
}

.command-flow small {
  margin-top: 0.2rem;
  color: #5cb4d4;
  font-size: 0.58rem;
}

.command-flow p {
  max-width: 8rem;
  color: #6f8ca7;
  font-size: 0.58rem;
  line-height: 1.5;
  text-align: right;
}

/* 两项补充结论并排显示。 */
.command-insights {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem;
  margin-top: 0.72rem;
}

.command-insights div {
  padding: 0.55rem 0.62rem;
  background: rgba(37, 67, 99, 0.24);
  border: 1px solid rgba(107, 162, 207, 0.09);
}

.command-insights span,
.command-insights strong,
.command-insights small {
  display: block;
}

.command-insights span {
  color: #6f8ba6;
  font-size: 0.55rem;
}

.command-insights strong {
  margin-top: 0.25rem;
  overflow: hidden;
  color: #d8edfb;
  font-size: 0.72rem;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.command-insights small {
  margin-top: 0.15rem;
  color: #5e8ca6;
  font-size: 0.53rem;
}

/* 教学版图四宫格。 */
.overview-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.52rem;
  margin-top: 0.8rem;
}

.overview-grid article {
  position: relative;
  min-height: 5.35rem;
  padding: 0.62rem 0.68rem;
  overflow: hidden;
  background: rgba(4, 21, 42, 0.58);
  border: 1px solid rgba(50, 197, 233, 0.14);
}

.overview-grid article > span {
  color: var(--metric-color);
  font-size: 0.49rem;
  letter-spacing: 0.11em;
}

.overview-grid article strong {
  display: block;
  margin-top: 0.32rem;
  color: #eef8ff;
  font-size: 1.45rem;
  font-weight: 300;
  line-height: 1;
}

.overview-grid article p {
  margin-top: 0.28rem;
  color: #718da8;
  font-size: 0.56rem;
}

.overview-grid article i {
  position: absolute;
  right: -0.65rem;
  bottom: -0.8rem;
  width: 2.8rem;
  height: 2.8rem;
  background: color-mix(in srgb, var(--metric-color) 11%, transparent);
  border: 1px solid color-mix(in srgb, var(--metric-color) 22%, transparent);
  border-radius: 50%;
}

/* 底部学生教师比例条。 */
.ratio-strip {
  margin-top: 0.72rem;
  padding-top: 0.62rem;
  border-top: 1px solid rgba(110, 151, 190, 0.12);
}

.ratio-strip > div:first-child {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ratio-strip span {
  color: #748fa8;
  font-size: 0.58rem;
}

.ratio-strip strong {
  color: #d9f6ec;
  font-size: 0.68rem;
  font-weight: 500;
}

.ratio-strip__line {
  height: 0.25rem;
  margin-top: 0.42rem;
  overflow: hidden;
  background: rgba(108, 149, 187, 0.13);
  border-radius: 99px;
}

.ratio-strip__line span {
  display: block;
  width: 68%;
  height: 100%;
  background: linear-gradient(90deg, #32c5e9, #96bfff);
}

.ratio-strip p {
  margin-top: 0.3rem;
  color: #5f7e99;
  font-size: 0.53rem;
}

/* 中央校园数字沙盘。 */
.school-map {
  position: relative;
  display: flex;
  flex: 1.16 1 0;
  flex-direction: column;
  min-height: 0;
}

.school-map__heading {
  position: absolute;
  top: 0.95rem;
  right: 1rem;
  left: 1rem;
  z-index: 3;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  pointer-events: none;
}

.school-map__heading h2 {
  color: #f0f8ff;
  font-size: 1.1rem;
  letter-spacing: 0.08em;
}

.school-map__heading > span {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.34rem 0.58rem;
  color: #9dc8dc;
  font-size: 0.61rem;
  background: rgba(5, 20, 38, 0.78);
  border: 1px solid rgba(89, 227, 180, 0.2);
  border-radius: 999px;
}

.school-map__heading i {
  width: 0.34rem;
  height: 0.34rem;
  background: #32c5e9;
  border-radius: 50%;
  box-shadow: 0 0 0.55rem #32c5e9;
}

.school-map__canvas {
  flex: 1;
  min-height: 0;
}

/* 地图左下角显示当前场景。 */
.school-map__caption {
  position: absolute;
  bottom: 1rem;
  left: 1rem;
  z-index: 3;
  padding: 0.5rem 0.68rem;
  pointer-events: none;
  background: rgba(4, 17, 34, 0.8);
  border-left: 2px solid #0ab2f7;
  backdrop-filter: blur(8px);
}

.school-map__caption span,
.school-map__caption strong {
  display: block;
}

.school-map__caption span {
  color: #577f9b;
  font-size: 0.5rem;
  letter-spacing: 0.18em;
}

.school-map__caption strong {
  margin-top: 0.22rem;
  color: #dff5ff;
  font-size: 0.68rem;
  font-weight: 500;
}

/* 中央下方四个专题入口。 */
.routes-panel {
  display: flex;
  flex: 0.84 1 0;
  flex-direction: column;
  min-height: 0;
  padding: 0.9rem 1rem 1rem;
}

.route-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.52rem;
  min-height: 0;
  margin-top: 0.72rem;
}

.route-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 0.7rem 0.62rem 0.62rem;
  overflow: hidden;
  color: inherit;
  text-decoration: none;
  background: rgba(4, 21, 42, 0.58);
  border: 1px solid rgba(50, 197, 233, 0.16);
  border-radius: 3px;
  transition:
    transform 180ms ease,
    border-color 180ms ease,
    background-color 180ms ease;
}

.route-card::after {
  position: absolute;
  right: -1.4rem;
  bottom: -1.9rem;
  width: 4.2rem;
  height: 4.2rem;
  content: '';
  background: color-mix(in srgb, var(--route-color) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--route-color) 14%, transparent);
  border-radius: 50%;
}

.route-card:hover {
  background: rgba(10, 48, 78, 0.72);
  border-color: color-mix(in srgb, var(--route-color) 50%, transparent);
  transform: translateY(-0.16rem);
}

.route-card__code {
  color: var(--route-color);
  font-size: 0.56rem;
  letter-spacing: 0.12em;
}

.route-card__arrow {
  position: absolute;
  top: 0.58rem;
  right: 0.62rem;
  color: var(--route-color);
  font-size: 0.75rem;
}

.route-card h3 {
  margin-top: 0.5rem;
  color: #e5f1fb;
  font-size: 0.78rem;
  font-weight: 600;
}

.route-card p {
  margin-top: 0.28rem;
  color: #718da8;
  font-size: 0.55rem;
  line-height: 1.45;
}

.route-card > div {
  display: flex;
  align-items: baseline;
  gap: 0.28rem;
  margin-top: auto;
  padding-top: 0.58rem;
}

.route-card strong {
  color: #f0f8ff;
  font-size: 1.08rem;
  font-weight: 400;
  line-height: 1;
}

.route-card div span {
  color: #7793ad;
  font-size: 0.53rem;
}

/* 右上空间热度面板。 */
.vitality-panel {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  min-height: 0;
  padding: 1rem;
}

.building-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.42rem;
  min-height: 0;
  margin-top: 0.76rem;
}

.building-row {
  display: grid;
  grid-template-columns: 1.4rem minmax(0, 1fr);
  gap: 0.45rem;
  align-items: center;
}

.building-row__rank {
  color: #7a94ad;
  font-size: 0.56rem;
  font-variant-numeric: tabular-nums;
}

.building-row__content > div:first-child {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}

.building-row__content strong {
  overflow: hidden;
  color: #cee2f2;
  font-size: 0.65rem;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.building-row__content > div:first-child span {
  color: #9bb3ca;
  font-size: 0.59rem;
  font-variant-numeric: tabular-nums;
}

.building-row__track {
  height: 0.22rem;
  margin-top: 0.26rem;
  overflow: hidden;
  background: rgba(106, 146, 185, 0.12);
  border-radius: 99px;
}

.building-row__track span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #32c5e9, #e690d1);
  border-radius: inherit;
  transition: width 320ms ease;
}

/* 右下正在发生面板。 */
.status-panel {
  display: flex;
  flex: 0.9 1 0;
  flex-direction: column;
  min-height: 0;
  padding: 1rem;
}

.moment-card {
  position: relative;
  flex: 1;
  min-height: 0;
  margin-top: 0.72rem;
  padding: 0.72rem 0.75rem 0.66rem;
  overflow: hidden;
  background: rgba(4, 21, 42, 0.62);
  border: 1px solid rgba(50, 197, 233, 0.16);
  border-left: 2px solid #32c5e9;
}

.moment-card__quote {
  position: absolute;
  top: -0.2rem;
  right: 0.45rem;
  color: rgba(89, 227, 180, 0.13);
  font-family: Georgia, serif;
  font-size: 3.4rem;
  line-height: 1;
}

.moment-card > p {
  position: relative;
  min-height: 2.9rem;
  color: #d9ebf3;
  font-size: 0.67rem;
  line-height: 1.65;
}

.moment-card__person {
  display: flex;
  gap: 0.52rem;
  align-items: center;
  margin-top: 0.58rem;
}

.moment-card__person > span {
  display: grid;
  flex: 0 0 1.8rem;
  width: 1.8rem;
  height: 1.8rem;
  color: #e5fdf7;
  font-size: 0.68rem;
  background: rgba(89, 227, 180, 0.16);
  border: 1px solid rgba(89, 227, 180, 0.3);
  border-radius: 50%;
  place-items: center;
}

.moment-card__person strong,
.moment-card__person small {
  display: block;
}

.moment-card__person strong {
  color: #e0f4fa;
  font-size: 0.67rem;
  font-weight: 500;
}

.moment-card__person small {
  margin-top: 0.14rem;
  color: #718da6;
  font-size: 0.53rem;
}

/* 圆点允许用户暂停视觉阅读后手动切换。 */
.moment-dots {
  display: flex;
  gap: 0.3rem;
  align-items: center;
  margin-top: 0.58rem;
}

.moment-dots button {
  width: 0.36rem;
  height: 0.36rem;
  padding: 0;
  cursor: pointer;
  background: #405d78;
  border: 0;
  border-radius: 50%;
  transition:
    width 180ms ease,
    background-color 180ms ease;
}

.moment-dots button.is-active {
  width: 1rem;
  background: #32c5e9;
  border-radius: 99px;
}

.moment-dots .moment-next {
  width: auto;
  height: auto;
  margin-left: auto;
  padding: 0.23rem 0.45rem;
  color: #8db8c4;
  font-size: 0.54rem;
  background: rgba(54, 91, 111, 0.28);
  border-radius: 2px;
}

/* 学生性别比例条位于右下角。 */
.student-profile {
  margin-top: 0.64rem;
  padding-top: 0.62rem;
  border-top: 1px solid rgba(107, 145, 183, 0.12);
}

.student-profile__heading {
  display: flex;
  justify-content: space-between;
  color: #758fa8;
  font-size: 0.56rem;
}

.student-profile__track {
  display: flex;
  height: 0.24rem;
  margin-top: 0.36rem;
  overflow: hidden;
  background: rgba(104, 144, 182, 0.13);
  border-radius: 99px;
}

.student-profile__track span {
  display: block;
  height: 100%;
}

.student-profile__male {
  background: #32c5e9;
}

.student-profile__female {
  flex: 1;
  background: #fb7293;
}

/* 雷达扫描线持续旋转。 */
@keyframes radar-sweep {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}
</style>
