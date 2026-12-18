<script setup>
// 导入生命周期和响应式变量。
import { onBeforeUnmount, onMounted, ref } from 'vue'
// 导入教师页面使用的各个数据面板。
import comDeptRank from '@/components/comDeptRank.vue'
import comFlyMap from '@/components/comFlyMap.vue'
import comPeopleCount from '@/components/comPeopleCount.vue'
import comProvinceRank from '@/components/comProvinceRank.vue'
import comRatio from '@/components/comRatio.vue'
import comTable from '@/components/comTable.vue'
// 导入共享 SSE 方法和统一接口地址。
import { openStream, streamUrls } from '@/utils/sse'

// 保存教师和人数两条实时连接。
let teacherSource = null
let peopleSource = null

// 控制加载提示是否显示。
const isLoading = ref(true)
// 教师明细表格。
const teacherTable = ref([])
// 教师总人数。
const teacherCount = ref(0)
// 性别比例环形图数据。
const genderRatio = ref([])
// 职称比例环形图数据。
const professionalRatio = ref([])
// 职称排名数据。
const professionalRankList = ref([])
// 教师姓氏统计。
const surnameList = ref([])
// 各部门人数排名。
const deptRankList = ref([])
// 各楼栋当前进出人数。
const peopleCountList = ref([])

// 表格每一列的名称。
const tableTitle = ['工号', '姓名', '性别', '职称', '部门', '任教班级']

// 从后端教师对象中取出表格需要的字段。
const extractTeacherInfo = (list) =>
  list.map((item) => [
    // 工号。
    item.teacher_number,
    // 姓名。
    item.name,
    // 性别。
    item.gender,
    // 职称。
    item.professional,
    // 所属部门。
    item.dept_name,
    // 任教班级，没有数据时显示两个短横线。
    item.class_name || '--',
  ])

// 教师列表和统计图共用一条连接，按事件类型分别写入。
const connectTeacherStream = () => {
  // 多个教师标签页会共用真正连接后端的那一条 SSE。
  teacherSource = openStream(streamUrls.teacher, {
    // 收到教师列表后转换成表格行。
    teachers(data) {
      teacherTable.value = extractTeacherInfo(data)
    },
    // 更新教师总人数。
    count(data) {
      teacherCount.value = data.count
    },
    // 更新性别比例环形图。
    gender(data) {
      genderRatio.value = data
    },
    // 职称数据同时供环形图和胶囊排名使用。
    professional(data) {
      professionalRatio.value = data
      professionalRankList.value = data
    },
    // 更新教师姓氏饼图。
    surname(data) {
      surnameList.value = data
    },
    // 更新部门人数排名。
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
  connectTeacherStream()
  connectPeopleStream()
  // 页面已经可以展示，关闭整页加载提示。
  isLoading.value = false
})

// 离开页面时关闭连接，避免后台继续接收数据。
onBeforeUnmount(() => {
  teacherSource?.close()
  peopleSource?.close()
})
</script>

<template>
  <!-- 首次进入时显示加载提示。 -->
  <dv-loading v-if="isLoading">数据加载中...</dv-loading>

  <!-- 加载完成后分为左侧统计、中间地图表格和右侧排名三栏。 -->
  <main v-else class="main-box flex">
    <!-- 左侧显示人数、性别、职称和姓氏。 -->
    <section class="main-left">
      <comRatio
        :student-count="teacherCount"
        :gender-ratio="genderRatio"
        :province-ratio="professionalRatio"
        :sur-name-list="surnameList"
      />
    </section>

    <!-- 中间上方是校园地图，下方是教师明细。 -->
    <section class="main-center">
      <comFlyMap />
      <comTable :header="tableTitle" :data="teacherTable" />
    </section>

    <!-- 右侧依次显示部门、职称和楼栋人数。 -->
    <aside class="main-right">
      <comDeptRank :data="deptRankList" />
      <comProvinceRank :data="professionalRankList" />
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
