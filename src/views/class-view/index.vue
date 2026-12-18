<script setup>
// 导入计算属性、生命周期和响应式变量。
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
// 导入校园地图和 SSE 工具。
import comFlyMap from '@/components/comFlyMap.vue'
import { useAutoScroll } from '@/composables/useAutoScroll'
import { openStream, streamUrls } from '@/utils/sse'

// 保存班级页面建立的所有实时连接。
let sources = []

// 控制首次加载提示。
const isLoading = ref(true)
// 保存班级、学生、教师和院系列表。
const classes = ref([])
const studentRows = ref([])
const teacherRows = ref([])
const departments = ref([])
// 记录当前筛选的院系编号，空字符串表示全部。
const selectedDeptCode = ref('')
// 记录当前查看详情的班级号。
const selectedClassNo = ref('')
// 绑定班级卡片墙，让超出容器的班级自动轮播出现。
const classWallRef = ref(null)

// 每次滚动接近一行卡片的高度。
useAutoScroll([classWallRef], { step: 102, interval: 3500 })

// 院系编号与颜色一一对应，方便在筛选列表和班级卡片之间辨认。
const deptPalette = {
  D01: '#32c5e9',
  D02: '#96bfff',
  D03: '#e690d1',
  D04: '#fb7293',
  D05: '#e062ae',
  D06: '#6f7df8',
  D07: '#2cf7f1',
  D08: '#5ea7ff',
}

// 把院系列表转换成编号到名称的映射。
const departmentNames = computed(() =>
  Object.fromEntries(
    departments.value.map((department) => [department.dept_number, department.name]),
  ),
)

// 把班级、学生和教师数据合并成班级卡片需要的完整资料。
const classProfiles = computed(() =>
  classes.value.map((classItem, index) => {
    // 班级号前三位保存所属院系编号。
    const deptCode = classItem.class_number.slice(0, 3)
    // 找到这个班级下的全部学生。
    const students = studentRows.value.filter(
      (student) => student.class_id === classItem.class_number,
    )
    // 找到担任该班课程的教师，并排除管理员账号。
    const teachers = teacherRows.value.filter(
      (teacher) => teacher.class_id === classItem.class_number && teacher.role !== 'admin',
    )
    // 去掉“24级”和末尾“1班”，留下专业名称。
    const major = classItem.name.replace(/^\d+级/, '').replace(/\d+班$/, '')

    return {
      // 数据库 id，用作稳定的唯一键。
      id: classItem.id,
      // 班级号，例如 D012401。
      code: classItem.class_number,
      // 完整班级名称。
      name: classItem.name,
      // 所属院系编号。
      deptCode,
      // 所属院系名称，接口未返回时先用编号占位。
      deptName: departmentNames.value[deptCode] || deptCode,
      // 专业名称。
      major,
      // 这个班级当前关联到的学生。
      students,
      // 这个班级当前关联到的教师。
      teachers,
      // 班级在列表中的显示序号。
      order: index + 1,
      // 当前班级使用的主题色。
      color: deptPalette[deptCode] || '#32c5e9',
    }
  }),
)

// 按院系把班级分组，左侧编队面板使用这份数据。
const departmentGroups = computed(() => {
  // 用 Map 归并同一个院系编号下的班级。
  const groups = new Map()

  classProfiles.value.forEach((classItem) => {
    if (!groups.has(classItem.deptCode)) {
      groups.set(classItem.deptCode, {
        code: classItem.deptCode,
        name: classItem.deptName,
        count: 0,
        color: classItem.color,
      })
    }

    // 每遇到一个班级，对应院系的数量加一。
    groups.get(classItem.deptCode).count += 1
  })

  // 转成数组并按院系编号排序。
  return [...groups.values()].sort((left, right) => left.code.localeCompare(right.code))
})

// 当前院系筛选下可以看到的班级。
const visibleClasses = computed(() => {
  if (!selectedDeptCode.value) return classProfiles.value
  return classProfiles.value.filter((classItem) => classItem.deptCode === selectedDeptCode.value)
})

// 当前选中的班级，筛选项变化后如果原班级不可见就回到第一项。
const activeClass = computed(
  () =>
    visibleClasses.value.find((classItem) => classItem.code === selectedClassNo.value) ??
    visibleClasses.value[0],
)

// 当前班级的学生列表，详情面板会逐条显示他们的课堂状态。
const activeStudents = computed(() => activeClass.value?.students ?? [])

// 当前班级关联的教师。
const activeTeachers = computed(() => activeClass.value?.teachers ?? [])

// 已经有学生记录的班级数量。
const coveredClassCount = computed(
  () => new Set(studentRows.value.map((student) => student.class_id).filter(Boolean)).size,
)

// 已经有教师关联的班级数量。
const teacherCoveredClassCount = computed(
  () =>
    new Set(
      teacherRows.value
        .filter((teacher) => teacher.role !== 'admin')
        .map((teacher) => teacher.class_id)
        .filter(Boolean),
    ).size,
)

// 从班级号中提取入学年份，例如 24。
const cohortLabel = computed(() => {
  const years = new Set(
    classes.value.map((classItem) => classItem.class_number.slice(3, 5)).filter(Boolean),
  )
  return years.size ? `${[...years].join(' / ')} 级` : '-- 级'
})

// 当前班级中的男生人数。
const activeMaleCount = computed(
  () => activeStudents.value.filter((student) => student.gender === '男').length,
)

// 当前班级中的女生人数。
const activeFemaleCount = computed(
  () => activeStudents.value.filter((student) => student.gender === '女').length,
)

// 当前班级男生占学生总数的一半时，比例条显示为 50%。
const activeMalePercent = computed(() => {
  if (!activeStudents.value.length) return 50
  return (activeMaleCount.value / activeStudents.value.length) * 100
})

// 左侧院系数量最多的一组，用来计算进度条比例。
const maxGroupCount = computed(() =>
  Math.max(1, ...departmentGroups.value.map((group) => group.count)),
)

// 选择院系筛选，同时把详情面板切到该院系的第一个班级。
const selectDepartment = (departmentCode) => {
  selectedDeptCode.value = departmentCode
  const firstClass = classProfiles.value.find(
    (classItem) => !departmentCode || classItem.deptCode === departmentCode,
  )
  if (firstClass) selectedClassNo.value = firstClass.code
}

// 点击班级卡片时更新右侧详情。
const selectClass = (classCode) => {
  selectedClassNo.value = classCode
}

// 在当前筛选结果中切换到下一个班级，到最后一项后回到第一项。
const showNextClass = () => {
  if (!visibleClasses.value.length) return
  const currentIndex = visibleClasses.value.findIndex(
    (classItem) => classItem.code === activeClass.value?.code,
  )
  const nextIndex = (currentIndex + 1) % visibleClasses.value.length
  selectedClassNo.value = visibleClasses.value[nextIndex].code
}

// 进入页面后连接院系、班级、学生和教师数据。
onMounted(() => {
  // 院系名称用于给班级归属做中文说明。
  const deptSource = openStream(streamUrls.dept, {
    depts(data) {
      departments.value = data
    },
  })

  // 班级列表到达后默认选中第一个班级。
  const classSource = openStream(streamUrls.class, {
    classes(data) {
      classes.value = data
      if (data.length && !selectedClassNo.value) {
        selectedClassNo.value = data[0].class_number
      }
    },
  })

  // 学生数据用于显示班级人数和课堂切片。
  const studentSource = openStream(streamUrls.student, {
    students(data) {
      studentRows.value = data
    },
  })

  // 教师数据用于显示每个班级的任课教师。
  const teacherSource = openStream(streamUrls.teacher, {
    teachers(data) {
      teacherRows.value = data
    },
  })

  // 收好连接对象，离开页面时统一关闭。
  sources = [deptSource, classSource, studentSource, teacherSource]
  // 页面主体已经渲染，关闭整页加载提示。
  isLoading.value = false
})

// 离开班级大屏时关闭所有 SSE 连接。
onBeforeUnmount(() => {
  sources.forEach((source) => source.close())
})
</script>

<template>
  <!-- 数据准备期间显示加载提示。 -->
  <dv-loading v-if="isLoading">数据加载中...</dv-loading>

  <!-- 班级大屏采用编队总览、班级墙和课堂切片三栏布局。 -->
  <main v-else class="class-screen">
    <!-- 左栏显示班级总数、专业集群和院系筛选。 -->
    <aside class="class-column class-column--left">
      <dv-border-box3 class="theme-panel overview-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">班级总览</p>
            <h2 class="screen-panel__title">班级编队</h2>
          </div>
          <span class="screen-panel__tag">{{ cohortLabel }}</span>
        </header>

        <!-- 用大数字展示当前班级总数。 -->
        <div class="overview-total">
          <div>
            <strong>{{ classes.length }}</strong>
            <span>个班级</span>
          </div>
          <p>每一间教室，都是校园运行中的一个活跃节点</p>
        </div>

        <!-- 三项指标概括班级数据覆盖情况。 -->
        <div class="overview-metrics">
          <div>
            <strong>{{ departmentGroups.length }}</strong>
            <span>专业集群</span>
          </div>
          <div>
            <strong>{{ coveredClassCount }}</strong>
            <span>已有学生</span>
          </div>
          <div>
            <strong>{{ teacherCoveredClassCount }}</strong>
            <span>已配教师</span>
          </div>
        </div>
      </dv-border-box3>

      <!-- 点击院系可以筛选中间班级墙和右侧详情。 -->
      <dv-border-box12 class="theme-panel group-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">按院系查看班级</p>
            <h2 class="screen-panel__title">院系编队</h2>
          </div>
          <span class="screen-panel__tag">点击筛选</span>
        </header>

        <div class="group-list screen-scroll">
          <!-- “全部”用于清除院系筛选。 -->
          <button
            type="button"
            class="group-item"
            :class="{ 'is-active': !selectedDeptCode }"
            style="--group-color: #c7dbfc"
            @click="selectDepartment('')"
          >
            <span class="group-item__dot"></span>
            <span class="group-item__copy">
              <strong>全部班级</strong>
              <small>全部院系</small>
            </span>
            <span class="group-item__count">{{ classes.length }}</span>
          </button>

          <!-- 每个院系显示班级数量和相对长度。 -->
          <button
            v-for="group in departmentGroups"
            :key="group.code"
            type="button"
            class="group-item"
            :class="{ 'is-active': selectedDeptCode === group.code }"
            :style="{ '--group-color': group.color }"
            @click="selectDepartment(group.code)"
          >
            <span class="group-item__dot"></span>
            <span class="group-item__copy">
              <strong>{{ group.name }}</strong>
              <small>{{ group.code }}</small>
            </span>
            <span class="group-item__count">{{ group.count }}</span>
            <span
              class="group-item__bar"
              :style="{ width: `${(group.count / maxGroupCount) * 100}%` }"
            ></span>
          </button>
        </div>
      </dv-border-box12>
    </aside>

    <!-- 中栏上方是校园地图，下方是班级编队墙。 -->
    <section class="class-column class-column--center">
      <div class="class-map">
        <!-- 地图标题和当前筛选状态叠加在地图上。 -->
        <div class="class-map__heading">
          <div>
            <p class="screen-panel__eyebrow">校园实时位置</p>
            <h2>班级空间航迹</h2>
          </div>
          <span>
            {{ selectedDeptCode ? departmentNames[selectedDeptCode] : '全部院系' }}
          </span>
        </div>

        <!-- 校园地图作为班级分布的空间背景。 -->
        <comFlyMap class="class-map__canvas" />

        <!-- 地图底部突出当前筛选结果。 -->
        <div class="class-map__signal">
          <span class="class-map__signal-dot"></span>
          <div>
            <small>当前可见班级</small>
            <strong>{{ visibleClasses.length }}</strong>
          </div>
          <div>
            <small>当前年级</small>
            <strong>{{ cohortLabel }}</strong>
          </div>
        </div>
      </div>

      <!-- 班级卡片墙支持点击，并与右侧课堂详情联动。 -->
      <dv-border-box13 class="theme-panel wall-panel">
        <header class="screen-panel__head">
          <div>
            <p class="screen-panel__eyebrow">班级列表</p>
            <h2 class="screen-panel__title">班级编队墙</h2>
          </div>
          <span class="screen-panel__tag">{{ visibleClasses.length }} 个班级</span>
        </header>

        <div ref="classWallRef" class="class-wall screen-scroll">
          <button
            v-for="classItem in visibleClasses"
            :key="classItem.code"
            type="button"
            class="class-card"
            :class="{ 'is-active': selectedClassNo === classItem.code }"
            :style="{ '--class-color': classItem.color }"
            @click="selectClass(classItem.code)"
          >
            <span class="class-card__top">
              <span>{{ String(classItem.order).padStart(2, '0') }}</span>
              <span>{{ classItem.code }}</span>
            </span>
            <strong>{{ classItem.name }}</strong>
            <small>{{ classItem.deptName }}</small>
            <span class="class-card__footer">
              <span
                ><b>{{ classItem.students.length }}</b> 学生</span
              >
              <span
                ><b>{{ classItem.teachers.length }}</b> 教师</span
              >
              <span
                class="class-card__live"
                :class="{ 'has-data': classItem.students.length }"
              ></span>
            </span>
          </button>
        </div>
      </dv-border-box13>
    </section>

    <!-- 右栏显示选中班级的实时切片。 -->
    <aside class="class-column class-column--right">
      <dv-border-box8
        class="theme-panel spotlight-panel"
        :style="{ '--panel-accent': activeClass?.color || '#32c5e9' }"
      >
        <template v-if="activeClass">
          <header class="screen-panel__head">
            <div>
              <p class="screen-panel__eyebrow">当前选中</p>
              <h2 class="screen-panel__title">课堂实时切片</h2>
            </div>
            <span class="screen-panel__tag">{{ activeClass.code }}</span>
          </header>

          <!-- 当前班级名称和所属院系。 -->
          <div class="spotlight-title">
            <span>{{ String(activeClass.order).padStart(2, '0') }}</span>
            <div>
              <h3>{{ activeClass.name }}</h3>
              <p>{{ activeClass.deptName }} · {{ activeClass.major }}</p>
            </div>
          </div>

          <!-- 班级人数、教师数量和性别构成。 -->
          <div class="spotlight-metrics">
            <div>
              <strong>{{ activeStudents.length }}</strong>
              <span>学生</span>
            </div>
            <div>
              <strong>{{ activeTeachers.length }}</strong>
              <span>教师</span>
            </div>
            <div>
              <strong>{{ activeMaleCount }} : {{ activeFemaleCount }}</strong>
              <span>男女比例</span>
            </div>
          </div>

          <!-- 用双色比例条展示当前班级的性别构成。 -->
          <div class="gender-balance">
            <div class="gender-balance__labels">
              <span>男生 {{ activeMaleCount }}</span>
              <span>女生 {{ activeFemaleCount }}</span>
            </div>
            <div class="gender-balance__track">
              <span class="gender-balance__male" :style="{ width: `${activeMalePercent}%` }"></span>
              <span class="gender-balance__female"></span>
            </div>
          </div>

          <!-- 显示负责该班级的教师。 -->
          <div class="teacher-card">
            <span class="teacher-card__label">任课教师</span>
            <template v-if="activeTeachers.length">
              <div v-for="teacher in activeTeachers" :key="teacher.id" class="teacher-card__row">
                <span class="teacher-card__avatar">{{ teacher.name.slice(0, 1) }}</span>
                <div>
                  <strong>{{ teacher.name }}</strong>
                  <small
                    >{{ teacher.professional }} ·
                    {{ teacher.role === 'headteacher' ? '班主任' : '任课教师' }}</small
                  >
                </div>
              </div>
            </template>
            <p v-else class="empty-copy">暂未关联教师数据</p>
          </div>

          <!-- 展示学生实时填写的课堂状态。 -->
          <div class="status-section">
            <div class="status-section__heading">
              <span>课堂正在发生</span>
              <small>{{ activeStudents.length }} 条动态</small>
            </div>

            <div v-if="activeStudents.length" class="status-list screen-scroll">
              <article v-for="student in activeStudents" :key="student.id" class="status-item">
                <span class="status-item__avatar">{{ student.name.slice(0, 1) }}</span>
                <div>
                  <div class="status-item__name">
                    <strong>{{ student.name }}</strong>
                    <span>{{ student.gender }}</span>
                  </div>
                  <p>{{ student.class_status || '暂无课堂状态' }}</p>
                </div>
              </article>
            </div>
            <p v-else class="empty-copy">这个班级暂时没有学生动态</p>
          </div>

          <!-- 班级号被拆成三个有意义的区段。 -->
          <div class="code-decoder">
            <div>
              <span>{{ activeClass.code.slice(0, 3) }}</span>
              <small>院系</small>
            </div>
            <div>
              <span>{{ activeClass.code.slice(3, 5) }}</span>
              <small>年级</small>
            </div>
            <div>
              <span>{{ activeClass.code.slice(5) }}</span>
              <small>班序</small>
            </div>
            <button type="button" @click="showNextClass">下一个班级</button>
          </div>
        </template>

        <!-- 数据还没有同步完成时保留面板结构，避免右侧突然消失。 -->
        <div v-else class="spotlight-empty">
          <header class="screen-panel__head">
            <div>
              <p class="screen-panel__eyebrow">实时同步</p>
              <h2 class="screen-panel__title">课堂实时切片</h2>
            </div>
          </header>
          <div class="spotlight-empty__body">
            <span></span>
            <strong>正在同步班级数据</strong>
            <p>其他大屏标签页共享的数据到达后会自动显示</p>
          </div>
        </div>
      </dv-border-box8>
    </aside>
  </main>
</template>

<style scoped>
/* 班级页面使用三栏网格，与院部页面保持体系一致但主题色更明亮。 */
.class-screen {
  display: grid;
  grid-template-columns: minmax(17rem, 0.23fr) minmax(0, 0.5fr) minmax(20rem, 0.27fr);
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

/* 每一栏纵向排列自己的面板。 */
.class-column {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  min-height: 0;
}

/* 左上概览卡保持紧凑，把更多空间留给院系编队。 */
.overview-panel {
  flex: 0 0 auto;
  height: auto;
  padding: 1rem;
}

/* 左侧院系编队面板占满剩余高度。 */
.group-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  height: auto;
  min-height: 0;
  padding: 1rem;
}

/* 班级总数的大数字。 */
.overview-total {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-top: 0.72rem;
}

.overview-total div {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
}

.overview-total strong {
  color: #f2f8ff;
  font-size: 2.45rem;
  font-weight: 300;
  line-height: 1;
  text-shadow: 0 0 1.1rem rgba(104, 168, 255, 0.46);
}

.overview-total span {
  color: #91adc9;
  font-size: 0.74rem;
}

.overview-total p {
  max-width: 10rem;
  color: #718da9;
  font-size: 0.62rem;
  line-height: 1.55;
  text-align: right;
}

/* 三个小指标均匀占据一行。 */
.overview-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.42rem;
  margin-top: 0.78rem;
}

.overview-metrics div {
  padding: 0.48rem 0.4rem;
  text-align: center;
  background: rgba(65, 104, 147, 0.18);
  border: 1px solid rgba(117, 170, 221, 0.09);
}

.overview-metrics strong,
.overview-metrics span {
  display: block;
}

.overview-metrics strong {
  color: #e9f3ff;
  font-size: 0.98rem;
  font-weight: 500;
}

.overview-metrics span {
  margin-top: 0.15rem;
  color: #748fa9;
  font-size: 0.56rem;
}

/* 院系筛选列表在内容过多时可以滚动。 */
.group-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.42rem;
  min-height: 0;
  margin-top: 0.78rem;
  padding-right: 0.2rem;
  overflow-y: auto;
}

/* 每个院系按钮底部带有一条表示班级数量的细线。 */
.group-item {
  position: relative;
  display: grid;
  grid-template-columns: 0.7rem minmax(0, 1fr) auto;
  gap: 0.55rem;
  align-items: center;
  width: 100%;
  padding: 0.66rem 0.6rem 0.76rem;
  overflow: hidden;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: rgba(4, 21, 42, 0.58);
  border: 1px solid transparent;
  border-radius: 3px;
  transition:
    background-color 180ms ease,
    border-color 180ms ease;
}

.group-item:hover,
.group-item.is-active {
  background: color-mix(in srgb, var(--group-color) 10%, rgba(15, 31, 55, 0.74));
  border-color: color-mix(in srgb, var(--group-color) 42%, transparent);
}

.group-item__dot {
  width: 0.42rem;
  height: 0.42rem;
  background: var(--group-color);
  border-radius: 50%;
  box-shadow: 0 0 0.55rem color-mix(in srgb, var(--group-color) 65%, transparent);
}

.group-item__copy {
  min-width: 0;
}

.group-item__copy strong,
.group-item__copy small {
  display: block;
}

.group-item__copy strong {
  overflow: hidden;
  color: #dce8f8;
  font-size: 0.72rem;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-item__copy small {
  margin-top: 0.12rem;
  color: #7089a5;
  font-size: 0.55rem;
  letter-spacing: 0.08em;
}

.group-item__count {
  color: #c7d9ed;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.group-item__bar {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 1px;
  background: linear-gradient(90deg, var(--group-color), transparent);
  transition: width 260ms ease;
}

/* 中间地图区域占上方空间。 */
.class-map {
  position: relative;
  display: flex;
  flex: 1.05 1 0;
  flex-direction: column;
  min-height: 0;
}

.class-map__heading {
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

.class-map__heading h2 {
  color: #f0f7ff;
  font-size: 1.08rem;
  letter-spacing: 0.08em;
}

.class-map__heading > span {
  padding: 0.32rem 0.58rem;
  color: #a9c5ff;
  font-size: 0.63rem;
  background: rgba(6, 20, 42, 0.76);
  border: 1px solid rgba(121, 153, 255, 0.27);
  border-radius: 999px;
}

.class-map__canvas {
  flex: 1;
  min-height: 0;
}

/* 地图底部的筛选信号卡。 */
.class-map__signal {
  position: absolute;
  right: 1rem;
  bottom: 0.95rem;
  left: 1rem;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 1.1rem;
  padding: 0.55rem 0.72rem;
  pointer-events: none;
  background: rgba(5, 18, 39, 0.8);
  border: 1px solid rgba(129, 173, 255, 0.16);
  backdrop-filter: blur(8px);
}

.class-map__signal-dot {
  width: 0.42rem;
  height: 0.42rem;
  background: #32c5e9;
  border-radius: 50%;
  box-shadow: 0 0 0.7rem #32c5e9;
  animation: class-pulse 1.8s ease-in-out infinite;
}

.class-map__signal div {
  display: flex;
  align-items: baseline;
  gap: 0.4rem;
}

.class-map__signal small {
  color: #718ca9;
  font-size: 0.58rem;
}

.class-map__signal strong {
  color: #e7f4ff;
  font-size: 0.78rem;
  font-weight: 500;
}

/* 下方班级墙占中栏剩余空间。 */
.wall-panel {
  display: flex;
  flex: 0.95 1 0;
  flex-direction: column;
  min-height: 0;
  padding: 0.9rem 1rem 1rem;
}

/* 班级卡片按四列排列，超出部分可以滚动。 */
.class-wall {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.48rem;
  min-height: 0;
  margin-top: 0.72rem;
  padding-right: 0.2rem;
  padding-bottom: 0.15rem;
  overflow: auto;
}

/* 每张班级卡片显示编号、名称、院系和数据状态。 */
.class-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 5.7rem;
  padding: 0.55rem 0.56rem;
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

.class-card:hover,
.class-card.is-active {
  background: color-mix(in srgb, var(--class-color) 10%, rgba(12, 26, 50, 0.7));
  border-color: color-mix(in srgb, var(--class-color) 48%, transparent);
  transform: translateY(-0.12rem);
}

.class-card__top {
  display: flex;
  justify-content: space-between;
  color: var(--class-color);
  font-size: 0.54rem;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.05em;
}

.class-card > strong {
  display: -webkit-box;
  min-height: 2rem;
  margin-top: 0.42rem;
  overflow: hidden;
  color: #dfebfa;
  font-size: 0.66rem;
  line-height: 1.45;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.class-card > small {
  margin-top: 0.16rem;
  overflow: hidden;
  color: #7089a5;
  font-size: 0.52rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.class-card__footer {
  display: flex;
  gap: 0.48rem;
  align-items: center;
  margin-top: auto;
  color: #718aa5;
  font-size: 0.52rem;
}

.class-card__footer b {
  color: #d6e8ff;
  font-size: 0.68rem;
  font-weight: 500;
}

.class-card__live {
  width: 0.28rem;
  height: 0.28rem;
  margin-left: auto;
  background: #465e78;
  border-radius: 50%;
}

.class-card__live.has-data {
  background: #32c5e9;
  box-shadow: 0 0 0.42rem #32c5e9;
}

/* 右侧课堂切片占据整个右栏。 */
.spotlight-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding: 1rem;
}

/* 数据同步期间保持右侧面板完整，并提示用户当前状态。 */
.spotlight-empty {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.spotlight-empty__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #6f94b3;
  text-align: center;
}

.spotlight-empty__body > span {
  width: 2.3rem;
  height: 2.3rem;
  margin-bottom: 0.75rem;
  border: 2px solid rgba(50, 197, 233, 0.22);
  border-top-color: #32c5e9;
  border-radius: 50%;
  animation: class-loading 1.1s linear infinite;
}

.spotlight-empty__body strong {
  color: #c7dbfc;
  font-size: 0.78rem;
  font-weight: 500;
}

.spotlight-empty__body p {
  max-width: 13rem;
  margin-top: 0.4rem;
  font-size: 0.58rem;
  line-height: 1.6;
}

/* 当前班级的大序号和名称。 */
.spotlight-title {
  display: flex;
  gap: 0.7rem;
  align-items: center;
  margin-top: 0.78rem;
  padding: 0.72rem;
  background: linear-gradient(
    105deg,
    color-mix(in srgb, var(--panel-accent) 14%, transparent),
    rgba(21, 41, 70, 0.16)
  );
  border-left: 2px solid var(--panel-accent);
}

.spotlight-title > span {
  color: var(--panel-accent);
  font-size: 1.55rem;
  font-weight: 200;
  line-height: 1;
}

.spotlight-title h3 {
  color: #eff7ff;
  font-size: 0.92rem;
  line-height: 1.35;
}

.spotlight-title p {
  margin-top: 0.2rem;
  color: #7891ac;
  font-size: 0.58rem;
}

/* 班级学生、教师和男女比例三项数据。 */
.spotlight-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.42rem;
  margin-top: 0.6rem;
}

.spotlight-metrics div {
  padding: 0.5rem 0.35rem;
  text-align: center;
  background: rgba(47, 74, 112, 0.22);
  border: 1px solid rgba(128, 166, 217, 0.09);
}

.spotlight-metrics strong,
.spotlight-metrics span {
  display: block;
}

.spotlight-metrics strong {
  color: #f0f6ff;
  font-size: 0.84rem;
  font-weight: 500;
}

.spotlight-metrics span {
  margin-top: 0.15rem;
  color: #728ba6;
  font-size: 0.54rem;
}

/* 男女比例使用蓝粉双色条。 */
.gender-balance {
  margin-top: 0.62rem;
}

.gender-balance__labels {
  display: flex;
  justify-content: space-between;
  color: #7891ac;
  font-size: 0.56rem;
}

.gender-balance__track {
  display: flex;
  height: 0.24rem;
  margin-top: 0.34rem;
  overflow: hidden;
  background: rgba(106, 142, 183, 0.14);
  border-radius: 99px;
}

.gender-balance__track span {
  display: block;
  height: 100%;
}

.gender-balance__male {
  background: #67b5ff;
}

.gender-balance__female {
  flex: 1;
  background: #fb7293;
}

/* 任课教师卡片。 */
.teacher-card {
  margin-top: 0.68rem;
  padding: 0.66rem;
  background: rgba(22, 43, 70, 0.42);
  border: 1px solid rgba(124, 163, 211, 0.1);
}

.teacher-card__label {
  display: block;
  margin-bottom: 0.46rem;
  color: #6f89a5;
  font-size: 0.56rem;
  letter-spacing: 0.1em;
}

.teacher-card__row {
  display: flex;
  gap: 0.55rem;
  align-items: center;
}

.teacher-card__row + .teacher-card__row {
  margin-top: 0.5rem;
}

.teacher-card__avatar {
  display: grid;
  flex: 0 0 1.75rem;
  width: 1.75rem;
  height: 1.75rem;
  color: #dff4ff;
  font-size: 0.7rem;
  place-items: center;
  background: color-mix(in srgb, var(--panel-accent) 20%, #152e4b);
  border: 1px solid color-mix(in srgb, var(--panel-accent) 42%, transparent);
  border-radius: 50%;
}

.teacher-card__row strong,
.teacher-card__row small {
  display: block;
}

.teacher-card__row strong {
  color: #dceafa;
  font-size: 0.69rem;
  font-weight: 500;
}

.teacher-card__row small {
  margin-top: 0.12rem;
  color: #718aa4;
  font-size: 0.54rem;
}

/* 课堂状态承担右侧面板的主要信息量。 */
.status-section {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  margin-top: 0.72rem;
}

.status-section__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.status-section__heading span {
  color: #c9dff0;
  font-size: 0.68rem;
  font-weight: 600;
}

.status-section__heading small {
  color: #6c859f;
  font-size: 0.55rem;
}

.status-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.42rem;
  min-height: 0;
  margin-top: 0.5rem;
  padding-right: 0.2rem;
  overflow-y: auto;
}

.status-item {
  display: flex;
  gap: 0.55rem;
  padding: 0.55rem;
  background: rgba(16, 35, 61, 0.5);
  border-left: 1px solid color-mix(in srgb, var(--panel-accent) 55%, transparent);
}

.status-item__avatar {
  display: grid;
  flex: 0 0 1.65rem;
  width: 1.65rem;
  height: 1.65rem;
  color: #e2f3ff;
  font-size: 0.68rem;
  background: rgba(107, 171, 226, 0.16);
  border-radius: 50%;
  place-items: center;
}

.status-item__name {
  display: flex;
  gap: 0.35rem;
  align-items: center;
}

.status-item__name strong {
  color: #d9eaf9;
  font-size: 0.65rem;
  font-weight: 500;
}

.status-item__name span {
  color: #7089a3;
  font-size: 0.52rem;
}

.status-item p {
  margin-top: 0.22rem;
  color: #8ea7bf;
  font-size: 0.57rem;
  line-height: 1.55;
}

/* 没有数据时给出明确提示。 */
.empty-copy {
  padding: 0.65rem 0;
  color: #657f99;
  font-size: 0.6rem;
}

/* 班级号拆解码和下一班级按钮。 */
.code-decoder {
  display: grid;
  grid-template-columns: repeat(3, 1fr) auto;
  gap: 0.35rem;
  align-items: stretch;
  margin-top: 0.68rem;
  padding-top: 0.62rem;
  border-top: 1px solid rgba(113, 150, 190, 0.12);
}

.code-decoder div {
  padding: 0.34rem;
  text-align: center;
  background: rgba(40, 68, 102, 0.2);
}

.code-decoder div span,
.code-decoder div small {
  display: block;
}

.code-decoder div span {
  color: var(--panel-accent);
  font-size: 0.62rem;
  font-weight: 600;
}

.code-decoder div small {
  margin-top: 0.12rem;
  color: #647e98;
  font-size: 0.5rem;
}

.code-decoder button {
  padding: 0 0.62rem;
  color: #e4f4ff;
  font-size: 0.58rem;
  cursor: pointer;
  background: color-mix(in srgb, var(--panel-accent) 16%, #12233d);
  border: 1px solid color-mix(in srgb, var(--panel-accent) 38%, transparent);
  border-radius: 2px;
  transition:
    background-color 180ms ease,
    transform 180ms ease;
}

.code-decoder button:hover {
  background: color-mix(in srgb, var(--panel-accent) 26%, #12233d);
  transform: translateY(-0.05rem);
}

/* 地图信号点持续呼吸。 */
@keyframes class-pulse {
  0%,
  100% {
    opacity: 0.45;
    transform: scale(0.8);
  }

  50% {
    opacity: 1;
    transform: scale(1);
  }
}

/* 数据同步提示使用旋转圆环。 */
@keyframes class-loading {
  to {
    transform: rotate(360deg);
  }
}
</style>
