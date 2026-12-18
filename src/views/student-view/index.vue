<script setup>
// 导入生命周期和响应式变量。
import { onBeforeUnmount, onMounted, ref } from 'vue'
// 导入学生页面使用的各个数据面板。
import comDeptRank from '@/components/comDeptRank.vue'
import comFlyMap from '@/components/comFlyMap.vue'
import comPeopleCount from '@/components/comPeopleCount.vue'
import comProvinceRank from '@/components/comProvinceRank.vue'
import comRatio from '@/components/comRatio.vue'
import comTable from '@/components/comTable.vue'
// 导入共享 SSE 方法和统一接口地址。
import { openStream, streamUrls } from '@/utils/sse'

// 保存学生和人数两条实时连接，离开页面时可以关闭。
let studentSource = null
let peopleSource = null

// 控制加载提示是否显示。
const isLoading = ref(true)
// 学生明细表格。
const studentTable = ref([])
// 学生总人数。
const studentCount = ref(0)
// 性别比例环形图数据。
const genderRatio = ref([])
// 籍贯比例环形图数据。
const provinceRatio = ref([])
// 籍贯排名数据。
const provinceRankList = ref([])
// 学生姓氏统计，用于同名饼图。
const surnameList = ref([])
// 各院系人数排名。
const deptRankList = ref([])
// 各楼栋当前进出人数。
const peopleCountList = ref([])

// 表格每一列的名称。
const tableTitle = ['学号', '姓名', '性别', '籍贯', '班级', '院部', '上课状态']

// 从后端学生对象中取出表格需要的字段。
const extractStudentInfo = (list) =>
  list.map((item) => [
    // 学号。
    item.student_number,
    // 姓名。
    item.name,
    // 性别。
    item.gender,
    // 籍贯。
    item.province,
    // 所在班级。
    item.class_name,
    // 所属院部。
    item.dept_name,
    // 上课状态，后端没有数据时显示两个短横线。
    item.class_status ?? item.status ?? '--',
  ])

// 后端把明细和统计项拆成了不同事件，收到哪一项就只更新对应区域。
const connectStudentStream = () => {
  // 多个学生标签页会共用真正连接后端的那一条 SSE。
  studentSource = openStream(streamUrls.student, {
    // 收到学生列表后转换成表格行。
    students(data) {
      studentTable.value = extractStudentInfo(data)
    },
    // 更新学生总人数。
    count(data) {
      studentCount.value = data.count
    },
    // 更新性别比例，供第一个环形图使用。
    gender(data) {
      genderRatio.value = data
    },
    // 籍贯数据同时供环形图和胶囊排名使用。
    origin(data) {
      provinceRatio.value = data
      provinceRankList.value = data
    },
    // 更新学生姓氏饼图。
    surname(data) {
      surnameList.value = data
    },
    // 更新院系人数排名。
    dept(data) {
      deptRankList.value = data
    },
  })
}

// 建立校园楼栋人数连接。
const connectPeopleStream = () => {
  // 所有大屏共享同一个楼栋人数连接。
  peopleSource = openStream(streamUrls.people, {
    // 收到人数数组后更新折线图。
    people(data) {
      peopleCountList.value = data
    },
  })
}

// 进入页面时同时连接两条数据流。
onMounted(() => {
  connectStudentStream()
  connectPeopleStream()
  // 页面已经可以展示，关闭整页加载提示。
  isLoading.value = false
})

// 离开页面时关闭连接，避免后台继续接收数据。
onBeforeUnmount(() => {
  studentSource?.close()
  peopleSource?.close()
})
</script>

<template>
  <!-- 首次进入时显示加载提示。 -->
  <dv-loading v-if="isLoading">数据加载中...</dv-loading>

  <!-- 加载完成后分为左侧统计、中间地图表格和右侧排名三栏。 -->
  <main v-else class="main-box flex">
    <!-- 左侧显示人数、性别、籍贯和姓氏。 -->
    <section class="main-left">
      <comRatio
        :student-count="studentCount"
        :gender-ratio="genderRatio"
        :province-ratio="provinceRatio"
        :sur-name-list="surnameList"
      />
    </section>

    <!-- 中间上方是校园地图，下方是学生明细。 -->
    <section class="main-center">
      <comFlyMap />
      <comTable :header="tableTitle" :data="studentTable" />
    </section>

    <!-- 右侧依次显示院系、籍贯和楼栋人数。 -->
    <aside class="main-right">
      <comDeptRank :data="deptRankList" />
      <comProvinceRank :data="provinceRankList" />
      <comPeopleCount :data="peopleCountList" />
    </aside>
  </main>
</template>

<style scoped>
/* 页面高度减去顶部栏占用的空间。 */
.main-box {
  width: 100%;
  height: calc(100vh - 7.5rem);
}

/* 左栏占四分之一，三个统计模块纵向排列。 */
.main-left {
  display: flex;
  flex: 0 0 25%;
  flex-direction: column;
  overflow: hidden;
}

/* 中间区域占一半，上下排列地图和表格。 */
.main-center {
  display: flex;
  flex: 0 0 calc(50% - 0.625rem);
  flex-direction: column;
  margin: 0 0.3rem;
  overflow: hidden;
}

/* 右栏占四分之一，三个排名组件纵向排列。 */
.main-right {
  display: flex;
  flex: 0 0 25%;
  flex-direction: column;
  overflow: hidden;
}
</style>
