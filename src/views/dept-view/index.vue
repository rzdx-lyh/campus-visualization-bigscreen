<script setup>
// 导入计算属性、生命周期和响应式变量。
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
// 导入校园地图、楼栋人数图表和 SSE 工具。
import comFlyMap from '@/components/comFlyMap.vue'
import comPeopleCount from '@/components/comPeopleCount.vue'
import { useAutoScroll } from '@/composables/useAutoScroll'
import { openStream, streamUrls } from '@/utils/sse'

// 保存院部页面建立的所有实时连接。
let sources = []

// 控制首次加载提示。
const isLoading = ref(true)
// 保存院系列表。
const departments = ref([])
// 保存学生列表，用来统计每个院系的人数。
const studentRows = ref([])
// 保存教师列表，用来统计每个院系的教师人数。
const teacherRows = ref([])
// 保存全部学生人数，后端会单独推送。
const studentTotal = ref(0)
// 保存各楼栋的进出人数。
const peopleCountList = ref([])
// 记录当前选中的院系编号。
const selectedDeptNo = ref('')
// 绑定左侧院系列表和右侧对比列表，用于自动滚动。
const directoryListRef = ref(null)
const compareListRef = ref(null)

// 两列采用不同间隔，避免同时开始滚动造成画面跳动。
useAutoScroll([directoryListRef], { step: 56, interval: 3200 })
useAutoScroll([compareListRef], { step: 53, interval: 3600 })

// 给每个院系分配一种颜色，方便在列表和矩阵之间对应。
const deptColors = [
  '#32c5e9',
  '#96bfff',
  '#6f7df8',
  '#e690d1',
  '#fb7293',
  '#e062ae',
  '#2cf7f1',
  '#5ea7ff',
  '#a9c8ff',
  '#d8b4fe',
]

// 把院系、学生和教师数据合并成页面上可直接使用的资料。
const departmentProfiles = computed(() =>
  departments.value.map((department, index) => {
    // 该院系当前的学生数量。
    const students = studentRows.value.filter(
      (student) => student.dept_id === department.dept_number,
    ).length
    // 管理员不属于授课教师，这里排除掉。
    const teachers = teacherRows.value.filter(
      (teacher) => teacher.dept_id === department.dept_number && teacher.role !== 'admin',
    ).length

    return {
      // 院系编号，例如 D01。
      code: department.dept_number,
      // 院系名称。
      name: department.name,
      // 院系在接口列表中的顺序。
      order: index + 1,
      // 实时学生人数。
      students,
      // 实时教师人数。
      teachers,
      // 学生和教师的总人数，用于排序。
      total: students + teachers,
      // 当前院系在页面中使用的强调色。
      color: deptColors[index % deptColors.length],
    }
  }),
)

// 按学生与教师总数从高到低排列，右侧对比图使用这份数据。
const rankingProfiles = computed(() =>
  [...departmentProfiles.value].sort((left, right) => right.total - left.total),
)

// 当前高亮的院系资料。
const activeProfile = computed(
  () =>
    departmentProfiles.value.find((department) => department.code === selectedDeptNo.value) ??
    departmentProfiles.value[0],
)

// 学生最多的院系。
const studentPeak = computed(
  () =>
    [...departmentProfiles.value].sort((left, right) => right.students - left.students)[0] ??
    departmentProfiles.value[0],
)

// 教师最多的院系。
const teacherPeak = computed(
  () =>
    [...departmentProfiles.value].sort((left, right) => right.teachers - left.teachers)[0] ??
    departmentProfiles.value[0],
)

// 已有学生数据覆盖的院系数量。
const studentCoverage = computed(
  () => new Set(studentRows.value.map((student) => student.dept_id).filter(Boolean)).size,
)

// 至少有一名教师的院系数量。
const teacherCoverage = computed(
  () =>
    new Set(
      teacherRows.value
        .filter((teacher) => teacher.role !== 'admin')
        .map((teacher) => teacher.dept_id)
        .filter(Boolean),
    ).size,
)

// 所有院系中最高的学生人数，用于计算进度条长度。
const maxStudentCount = computed(() =>
  Math.max(1, ...departmentProfiles.value.map((department) => department.students)),
)

// 所有院系中最高的教师人数，用于计算进度条长度。
const maxTeacherCount = computed(() =>
  Math.max(1, ...departmentProfiles.value.map((department) => department.teachers)),
)

// 选中一个院系后，同步更新左侧详情和中心矩阵。
const selectDepartment = (departmentCode) => {
  selectedDeptNo.value = departmentCode
}

// 根据人数计算学生条形图宽度，非零数据至少保留一小段可见长度。
const getStudentBarWidth = (value) => {
  if (!value) return '0%'
  return `${Math.max(10, (value / maxStudentCount.value) * 100)}%`
}

// 根据人数计算教师条形图宽度，非零数据至少保留一小段可见长度。
const getTeacherBarWidth = (value) => {
  if (!value) return '0%'
  return `${Math.max(10, (value / maxTeacherCount.value) * 100)}%`
}

// 进入页面后同时连接院系、学生、教师和楼栋人数数据。
onMounted(() => {
  // 院系列表到达后默认选中第一个院系。
  const deptSource = openStream(streamUrls.dept, {
    depts(data) {
      departments.value = data
      if (!selectedDeptNo.value && data.length) {
        selectedDeptNo.value = data[0].dept_number
      }
    },
  })

  // 学生列表用于统计各院系人数，count 事件提供全校总数。
  const studentSource = openStream(streamUrls.student, {
    students(data) {
      studentRows.value = data
    },
    count(data) {
      studentTotal.value = data.count
    },
  })

  // 教师列表用于统计各院系教师人数。
  const teacherSource = openStream(streamUrls.teacher, {
    teachers(data) {
      teacherRows.value = data
    },
  })

  // 楼栋人数用于右下角的实时折线图。
  const peopleSource = openStream(streamUrls.people, {
    people(data) {
      peopleCountList.value = data
    },
  })

  // 收好连接对象，页面离开时统一关闭。
  sources = [deptSource, studentSource, teacherSource, peopleSource]
  // 页面主体已经渲染，关闭整页加载提示。
  isLoading.value = false
})

// 离开院部大屏时关闭所有 SSE 连接。
onBeforeUnmount(() => {
  sources.forEach((source) => source.close())
})
</script>

<template>
  <!-- 首次进入页面时先显示加载状态。 -->
  <dv-loading v-if="isLoading">数据加载中...</dv-loading>

  <!-- 院部大屏采用左导航、中间矩阵、右侧对比的三栏布局。 -->
  <main v-else class="dept-screen">
    <!-- 左栏：院系目录和当前院系详情。 -->
    <aside class="dept-column dept-column--left">
      <dv-border-box12 class="theme-panel directory-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">院系列表</p>
            <h2 class="screen-panel__title">院系目录</h2>
          </div>
          <span class="screen-panel__tag">实时联动</span>
        </header>

        <!-- 顶部用大数字强调院系总数。 -->
        <div class="directory-total">
          <div>
            <strong>{{ departments.length }}</strong>
            <span>个院系</span>
          </div>
          <p>点击院系，查看实时人数与教学力量</p>
        </div>

        <!-- 院系列表可以滚动，并高亮当前选项。 -->
        <div ref="directoryListRef" class="directory-list screen-scroll">
          <button
            v-for="department in departmentProfiles"
            :key="department.code"
            type="button"
            class="directory-item"
            :class="{ 'is-active': selectedDeptNo === department.code }"
            :style="{ '--dept-color': department.color }"
            @click="selectDepartment(department.code)"
          >
            <span class="directory-item__order">{{
              String(department.order).padStart(2, '0')
            }}</span>
            <span class="directory-item__copy">
              <strong>{{ department.name }}</strong>
              <small>{{ department.code }}</small>
            </span>
            <span class="directory-item__count">{{ department.total }} 人</span>
          </button>
        </div>
      </dv-border-box12>

      <!-- 当前院系详情会随着左侧点击切换。 -->
      <dv-border-box8
        v-if="activeProfile"
        class="theme-panel focus-panel"
        :style="{ '--panel-accent': activeProfile.color }"
      >
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">当前选中</p>
            <h2 class="screen-panel__title">院系切片</h2>
          </div>
          <span class="screen-panel__tag">{{ activeProfile.code }}</span>
        </header>

        <div class="focus-name">
          <span>{{ String(activeProfile.order).padStart(2, '0') }}</span>
          <h3>{{ activeProfile.name }}</h3>
        </div>

        <div class="focus-metrics">
          <div>
            <strong>{{ activeProfile.students }}</strong>
            <span>在籍学生</span>
          </div>
          <div>
            <strong>{{ activeProfile.teachers }}</strong>
            <span>授课教师</span>
          </div>
        </div>

        <div class="focus-balance">
          <div class="focus-balance__label">
            <span>学生 / 教师比</span>
            <strong>
              {{
                activeProfile.teachers
                  ? (activeProfile.students / activeProfile.teachers).toFixed(1)
                  : '--'
              }}
              : 1
            </strong>
          </div>
          <div class="focus-balance__track">
            <span
              :style="{
                width: `${activeProfile.total ? (activeProfile.students / activeProfile.total) * 100 : 0}%`,
              }"
            ></span>
          </div>
          <div class="focus-balance__legend">
            <span>学生</span>
            <span>教师</span>
          </div>
        </div>
      </dv-border-box8>
    </aside>

    <!-- 中栏：校园地图和全部院系矩阵。 -->
    <section class="dept-column dept-column--center">
      <div class="map-stage">
        <!-- 地图上方叠加当前数据覆盖情况。 -->
        <div class="map-stage__heading">
          <div>
            <p class="screen-panel__eyebrow">校园实时位置</p>
            <h2>校园院系分布</h2>
          </div>
          <div class="map-stage__live">
            <span></span>
            实时数据
          </div>
        </div>

        <!-- 复用校园飞线地图作为中心视觉。 -->
        <comFlyMap class="map-stage__canvas" />

        <!-- 地图底部显示数据覆盖范围。 -->
        <div class="map-stage__stats">
          <div>
            <strong>{{ studentCoverage }}/{{ departments.length }}</strong>
            <span>院系已有学生</span>
          </div>
          <div>
            <strong>{{ teacherCoverage }}/{{ departments.length }}</strong>
            <span>院系已有教师</span>
          </div>
          <div>
            <strong>{{ studentTotal }}</strong>
            <span>全校学生</span>
          </div>
        </div>
      </div>

      <!-- 每个院系对应一张可视卡片，不再只使用普通表格。 -->
      <dv-border-box13 class="theme-panel matrix-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">院系实时数据</p>
            <h2 class="screen-panel__title">院系发展矩阵</h2>
          </div>
          <span class="screen-panel__tag">{{ departmentProfiles.length }} 个单元</span>
        </header>

        <div class="department-grid screen-scroll">
          <button
            v-for="department in departmentProfiles"
            :key="department.code"
            type="button"
            class="department-card"
            :class="{ 'is-active': selectedDeptNo === department.code }"
            :style="{ '--dept-color': department.color }"
            @click="selectDepartment(department.code)"
          >
            <span class="department-card__index">{{
              String(department.order).padStart(2, '0')
            }}</span>
            <span class="department-card__code">{{ department.code }}</span>
            <strong>{{ department.name }}</strong>
            <span class="department-card__numbers">
              <span
                ><b>{{ department.students }}</b> 学生</span
              >
              <span
                ><b>{{ department.teachers }}</b> 教师</span
              >
            </span>
          </button>
        </div>
      </dv-border-box13>
    </section>

    <!-- 右栏：院系对比和楼栋人数趋势。 -->
    <aside class="dept-column dept-column--right">
      <dv-border-box6 class="theme-panel compare-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">学生与教师</p>
            <h2 class="screen-panel__title">教学力量对比</h2>
          </div>
          <span class="screen-panel__tag">学生 · 教师</span>
        </header>

        <!-- 每行同时展示学生和教师两条数据线。 -->
        <div ref="compareListRef" class="compare-list screen-scroll">
          <button
            v-for="(department, index) in rankingProfiles"
            :key="department.code"
            type="button"
            class="compare-row"
            :class="{ 'is-active': selectedDeptNo === department.code }"
            @click="selectDepartment(department.code)"
          >
            <div class="compare-row__heading">
              <span class="compare-row__rank">{{ String(index + 1).padStart(2, '0') }}</span>
              <strong>{{ department.name }}</strong>
              <span>{{ department.total }} 人</span>
            </div>
            <div class="compare-row__track">
              <span
                class="compare-row__student"
                :style="{
                  width: getStudentBarWidth(department.students),
                  backgroundColor: department.color,
                }"
              ></span>
            </div>
            <div class="compare-row__track compare-row__track--teacher">
              <span :style="{ width: getTeacherBarWidth(department.teachers) }"></span>
            </div>
          </button>
        </div>
      </dv-border-box6>

      <!-- 楼栋进出人数复用已有的 ECharts 折线图。 -->
      <div class="pulse-panel">
        <comPeopleCount :data="peopleCountList" />
      </div>
    </aside>
  </main>
</template>

<style scoped>
/* 页面整体使用三栏网格，并为院部主题设置青绿强调色。 */
.dept-screen {
  /* 三栏之间保留细窄间距。 */
  display: grid;
  grid-template-columns: minmax(17rem, 0.24fr) minmax(0, 0.49fr) minmax(20rem, 0.27fr);
  gap: 0.75rem;
  /* 高度与顶部栏以外的可视区域一致。 */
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

/* 每一栏都纵向排列内部面板。 */
.dept-column {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  min-height: 0;
}

/* 左侧目录占较大高度，详情卡占剩余高度。 */
.directory-panel {
  display: flex;
  flex: 1.45 1 0;
  flex-direction: column;
  min-height: 0;
  padding: 1rem;
}

/* 当前院系详情使用较紧凑的内边距。 */
.focus-panel {
  flex: 0.85 1 0;
  min-height: 0;
  padding: 1rem;
}

/* 目录顶部的大数字。 */
.directory-total {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin: 0.8rem 0 0.7rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid rgba(126, 190, 235, 0.12);
}

.directory-total div {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
}

.directory-total strong {
  color: #e9fbff;
  font-size: 2.3rem;
  font-weight: 300;
  line-height: 1;
  text-shadow: 0 0 1.2rem rgba(78, 217, 255, 0.4);
}

.directory-total span {
  color: #8eb5d2;
  font-size: 0.75rem;
}

.directory-total p {
  max-width: 8rem;
  color: #6f95b2;
  font-size: 0.64rem;
  line-height: 1.5;
  text-align: right;
}

/* 目录列表超出面板时使用自定义滚动条。 */
.directory-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.42rem;
  min-height: 0;
  padding-right: 0.25rem;
  overflow-y: auto;
}

/* 每个院系按钮使用透明底，选中后再显示强调色。 */
.directory-item {
  display: grid;
  grid-template-columns: 1.55rem minmax(0, 1fr) auto;
  gap: 0.55rem;
  align-items: center;
  width: 100%;
  padding: 0.58rem 0.55rem;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: rgba(31, 65, 96, 0.24);
  border: 1px solid transparent;
  border-radius: 3px;
  transition:
    border-color 180ms ease,
    background-color 180ms ease,
    transform 180ms ease;
}

.directory-item:hover,
.directory-item.is-active {
  background: color-mix(in srgb, var(--dept-color) 12%, rgba(8, 25, 45, 0.7));
  border-color: color-mix(in srgb, var(--dept-color) 45%, transparent);
}

.directory-item:hover {
  transform: translateX(0.18rem);
}

.directory-item__order {
  color: var(--dept-color);
  font-size: 0.66rem;
  font-variant-numeric: tabular-nums;
}

.directory-item__copy {
  min-width: 0;
}

.directory-item__copy strong,
.directory-item__copy small {
  display: block;
}

.directory-item__copy strong {
  overflow: hidden;
  color: #d8ebf9;
  font-size: 0.77rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.directory-item__copy small {
  margin-top: 0.16rem;
  color: #688aa5;
  font-size: 0.58rem;
  letter-spacing: 0.08em;
}

.directory-item__count {
  color: #93b7d2;
  font-size: 0.64rem;
  white-space: nowrap;
}

/* 当前院系名称使用大编号和粗体标题。 */
.focus-name {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin-top: 0.75rem;
}

.focus-name span {
  color: var(--panel-accent);
  font-size: 1.65rem;
  font-weight: 200;
  line-height: 1;
}

.focus-name h3 {
  color: #edf9ff;
  font-size: 0.98rem;
  line-height: 1.35;
}

/* 学生和教师数量并排显示。 */
.focus-metrics {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.55rem;
  margin-top: 0.82rem;
}

.focus-metrics div {
  padding: 0.55rem 0.65rem;
  background: rgba(53, 88, 119, 0.2);
  border-left: 2px solid var(--panel-accent);
}

.focus-metrics strong,
.focus-metrics span {
  display: block;
}

.focus-metrics strong {
  color: #f3fbff;
  font-size: 1.25rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.focus-metrics span {
  margin-top: 0.16rem;
  color: #7599b5;
  font-size: 0.62rem;
}

/* 学生与教师比例条。 */
.focus-balance {
  margin-top: 0.8rem;
}

.focus-balance__label,
.focus-balance__legend {
  display: flex;
  justify-content: space-between;
}

.focus-balance__label {
  color: #7fa0ba;
  font-size: 0.64rem;
}

.focus-balance__label strong {
  color: #d8edfb;
  font-weight: 500;
}

.focus-balance__track {
  height: 0.32rem;
  margin-top: 0.42rem;
  overflow: hidden;
  background: rgba(112, 163, 205, 0.16);
  border-radius: 99px;
}

.focus-balance__track span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, var(--panel-accent), rgba(255, 255, 255, 0.78));
  border-radius: inherit;
  transition: width 300ms ease;
}

.focus-balance__legend {
  margin-top: 0.28rem;
  color: #6689a4;
  font-size: 0.56rem;
}

/* 地图区域占据中栏上半部分。 */
.map-stage {
  position: relative;
  display: flex;
  flex: 1.16 1 0;
  flex-direction: column;
  min-height: 0;
}

/* 地图标题覆盖在地图上边缘，不额外占用大块高度。 */
.map-stage__heading {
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

.map-stage__heading h2 {
  color: #eaf9ff;
  font-size: 1.08rem;
  letter-spacing: 0.08em;
}

.map-stage__live {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.55rem;
  color: #c7dbfc;
  font-size: 0.64rem;
  background: rgba(5, 19, 37, 0.78);
  border: 1px solid rgba(80, 211, 204, 0.24);
  border-radius: 999px;
}

.map-stage__live span {
  width: 0.35rem;
  height: 0.35rem;
  background: #32c5e9;
  border-radius: 50%;
  box-shadow: 0 0 0.55rem #32c5e9;
  animation: live-pulse 1.8s ease-in-out infinite;
}

.map-stage__canvas {
  flex: 1;
  min-height: 0;
}

/* 地图底部叠加三项覆盖统计。 */
.map-stage__stats {
  position: absolute;
  right: 1rem;
  bottom: 0.95rem;
  left: 1rem;
  z-index: 3;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.45rem;
  pointer-events: none;
}

.map-stage__stats div {
  padding: 0.45rem 0.55rem;
  background: rgba(4, 17, 34, 0.78);
  border: 1px solid rgba(101, 183, 225, 0.13);
  backdrop-filter: blur(8px);
}

.map-stage__stats strong,
.map-stage__stats span {
  display: block;
}

.map-stage__stats strong {
  color: #e6faff;
  font-size: 0.86rem;
  font-weight: 500;
}

.map-stage__stats span {
  margin-top: 0.12rem;
  color: #7194ae;
  font-size: 0.56rem;
}

/* 院系矩阵位于中栏下方。 */
.matrix-panel {
  display: flex;
  flex: 0.84 1 0;
  flex-direction: column;
  min-height: 0;
  padding: 0.9rem 1rem 1rem;
}

/* 十张院系卡片排列成两行五列。 */
.department-grid {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-content: start;
  gap: 0.5rem;
  min-height: 0;
  margin-top: 0.72rem;
  padding-right: 0.18rem;
  padding-bottom: 0.15rem;
  overflow: auto;
}

/* 每张卡片用顶部细线和序号区分院系。 */
.department-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 5.45rem;
  padding: 0.65rem 0.58rem 0.55rem;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: rgba(4, 21, 42, 0.58);
  border: 1px solid rgba(50, 197, 233, 0.16);
  border-radius: 3px;
  transition:
    transform 180ms ease,
    border-color 180ms ease,
    background-color 180ms ease;
}

.department-card::before {
  position: absolute;
  top: 0;
  left: 0;
  width: 2rem;
  height: 2px;
  content: '';
  background: var(--dept-color);
}

.department-card:hover,
.department-card.is-active {
  background: color-mix(in srgb, var(--dept-color) 10%, rgba(8, 24, 44, 0.55));
  border-color: color-mix(in srgb, var(--dept-color) 52%, transparent);
  transform: translateY(-0.12rem);
}

.department-card__index {
  position: absolute;
  top: 0.42rem;
  right: 0.45rem;
  color: rgba(143, 186, 216, 0.25);
  font-size: 1.05rem;
  font-weight: 200;
}

.department-card__code {
  color: var(--dept-color);
  font-size: 0.58rem;
  letter-spacing: 0.12em;
}

.department-card strong {
  min-height: 2.1rem;
  margin-top: 0.36rem;
  color: #dceefa;
  font-size: 0.69rem;
  line-height: 1.45;
}

.department-card__numbers {
  display: flex;
  gap: 0.55rem;
  margin-top: auto;
  color: #7296b2;
  font-size: 0.55rem;
  white-space: nowrap;
}

.department-card__numbers b {
  color: #d8f4ff;
  font-size: 0.72rem;
  font-weight: 500;
}

/* 右侧对比面板占据该栏主要高度。 */
.compare-panel {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  min-height: 0;
  padding: 1rem;
}

/* 对比列表可以滚动，每行表示一个院系。 */
.compare-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.42rem;
  min-height: 0;
  margin-top: 0.72rem;
  padding-right: 0.22rem;
  overflow-y: auto;
}

.compare-row {
  width: 100%;
  padding: 0.48rem 0.52rem;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 3px;
}

.compare-row:hover,
.compare-row.is-active {
  background: rgba(10, 178, 247, 0.08);
  border-color: rgba(50, 197, 233, 0.24);
}

.compare-row__heading {
  display: grid;
  grid-template-columns: 1.45rem minmax(0, 1fr) auto;
  gap: 0.38rem;
  align-items: center;
  margin-bottom: 0.34rem;
}

.compare-row__rank {
  color: #96bfff;
  font-size: 0.58rem;
  font-variant-numeric: tabular-nums;
}

.compare-row__heading strong {
  overflow: hidden;
  color: #c7dfef;
  font-size: 0.65rem;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.compare-row__heading > span:last-child {
  color: #7fa0b9;
  font-size: 0.58rem;
}

.compare-row__track {
  height: 0.22rem;
  margin-top: 0.19rem;
  overflow: hidden;
  background: rgba(113, 160, 198, 0.11);
  border-radius: 99px;
}

.compare-row__track span {
  display: block;
  height: 100%;
  background: #32c5e9;
  border-radius: inherit;
  transition: width 280ms ease;
}

/* 第二条使用更暗的教师色，使两组数据不混淆。 */
.compare-row__track--teacher span {
  background: linear-gradient(90deg, rgba(230, 144, 209, 0.76), rgba(199, 219, 252, 0.52));
}

/* 右下角保留折线图，并让它自适应剩余高度。 */
.pulse-panel {
  display: flex;
  flex: 0.78 1 0;
  min-height: 0;
}

/* 实时状态点使用呼吸动画，避免页面显得完全静止。 */
@keyframes live-pulse {
  0%,
  100% {
    opacity: 0.45;
    transform: scale(0.82);
  }

  50% {
    opacity: 1;
    transform: scale(1);
  }
}
</style>
