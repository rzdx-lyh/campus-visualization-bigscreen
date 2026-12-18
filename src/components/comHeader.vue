<script setup>
// 导入生命周期、响应式变量，以及路由、全屏和日期工具。
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import screenfull from 'screenfull'
import dayjs from 'dayjs'
// 导入顶部按钮控制的背景音乐文件。
import bgMusic from '@/assets/bgMusic.mp3'

// 读取当前路由，用来判断哪个导航按钮处于选中状态。
const route = useRoute()
// 创建路由跳转方法，点击导航按钮时使用。
const router = useRouter()

// 顶部导航的显示名称和对应地址。
const navItems = [
  { label: '学生大屏', path: '/student' },
  { label: '教师大屏', path: '/teacher' },
  { label: '院部大屏', path: '/dept' },
  { label: '班级大屏', path: '/class' },
  { label: '学校概况', path: '/school' },
]

// 按统一格式生成当前日期和时间。
const formatTime = () => dayjs().format('YYYY年MM月DD日 HH:mm:ss')

// 记录当前是否处于全屏状态，并据此切换按钮文字。
const isFullscreen = ref(false)
// 保存顶部显示的实时时间。
const currentTime = ref(formatTime())
// 记录背景音乐是否正在播放。
const musicOn = ref(false)

// 保存时间定时器的编号，离开页面时需要清除。
let timer = null
// 保存音频对象，初始时还没有创建。
let audio = null

// 浏览器进入或退出全屏时，同步组件里的状态。
const handleFullscreenChange = () => {
  isFullscreen.value = screenfull.isFullscreen
}

// 点击按钮时切换浏览器的全屏状态。
const toggleFullscreen = () => {
  // 只有浏览器支持全屏时才执行切换。
  if (screenfull.isEnabled) {
    screenfull.toggle()
  }
}

// 浏览器不允许无交互自动播放，所以背景音乐默认关闭，由用户手动开启。
const toggleMusic = async () => {
  // 音频还没有初始化时直接返回。
  if (!audio) return

  // 正在播放时再次点击，就暂停并更新按钮状态。
  if (musicOn.value) {
    audio.pause()
    musicOn.value = false
    return
  }

  // 浏览器可能拒绝播放，因此用 try/catch 接收结果。
  try {
    await audio.play()
    musicOn.value = true
  } catch {
    musicOn.value = false
  }
}

// 组件出现在页面后，注册全屏监听、时钟和音频对象。
onMounted(() => {
  // 浏览器切换全屏时调用处理函数。
  screenfull.on('change', handleFullscreenChange)

  // 每秒刷新一次顶部时间。
  timer = window.setInterval(() => {
    currentTime.value = formatTime()
  }, 1000)

  // 创建音频对象，并设置为播放结束后循环。
  audio = new Audio(bgMusic)
  audio.loop = true
})

// 离开页面或切换大屏时，释放定时器、监听器和音频。
onBeforeUnmount(() => {
  // 移除全屏监听，避免组件销毁后继续更新状态。
  screenfull.off('change', handleFullscreenChange)
  // 清除每秒执行的时间定时器。
  window.clearInterval(timer)

  // 停止音乐并释放音频对象。
  audio?.pause()
  audio = null
})
</script>

<template>
  <!-- 顶部整体分为左、中、右三栏。 -->
  <header class="title-box flex">
    <!-- 左栏放置导航按钮和装饰线。 -->
    <div class="title-left">
      <dv-decoration-10 class="width100 decoration-10" />
      <dv-decoration3 class="width100 decoration-3" />

      <nav class="title-btns flex">
        <!-- 根据路由配置循环生成五个大屏切换按钮。 -->
        <dv-button
          v-for="item in navItems"
          :key="item.path"
          color="#0ab2f7"
          :bg="route.path === item.path"
          @click="router.push(item.path)"
        >
          {{ item.label }}
        </dv-button>
      </nav>
    </div>

    <!-- 中栏显示大屏标题和左右对称的装饰。 -->
    <div class="title-center flex">
      <dv-decoration8 class="width100 decoration-8" />
      <dv-decoration-11>
        <div class="title">智慧校园数据可视化大屏</div>
      </dv-decoration-11>
      <dv-decoration8 class="width100 decoration-8" reverse />
    </div>

    <!-- 右栏放置全屏、音乐、天气和时间。 -->
    <div class="title-right">
      <dv-decoration-10 class="width100 decoration-10 reverse" />
      <dv-decoration3 class="width100 decoration-3" />

      <div class="title-btns flex">
        <!-- 全屏按钮的文字会跟随当前状态变化。 -->
        <dv-button
          border="dv-border-box7"
          class="screen-full"
          color="#0ab2f7"
          :bg="false"
          @click="toggleFullscreen"
        >
          {{ isFullscreen ? '退出' : '全屏' }}
        </dv-button>
        <!-- 音乐按钮用来播放或暂停背景音乐。 -->
        <dv-button
          border="dv-border-box7"
          class="screen-full"
          color="#0ab2f7"
          :bg="false"
          @click="toggleMusic"
        >
          {{ musicOn ? '关闭音乐' : '开启音乐' }}
        </dv-button>
        <!-- 当前页面展示固定的天气信息。 -->
        <dv-button
          border="dv-border-box6"
          class="screen-full"
          color="#0ab2f7"
          font-color="#c7dbfc"
          :bg="false"
        >
          多云 26°C
        </dv-button>
        <!-- 时间每秒更新一次。 -->
        <dv-button
          border="dv-border-box6"
          class="screen-full"
          color="#0ab2f7"
          font-color="#c7dbfc"
          :bg="false"
        >
          {{ currentTime }}
        </dv-button>
      </div>
    </div>
  </header>
</template>

<style scoped>
/* 头部与下方内容之间留出一点间距。 */
.title-box {
  margin-bottom: 0.6rem;
}

/* 左右栏各占四分之一，标题区占一半。 */
.title-left,
.title-right {
  flex: 1 1 25%;
}

.title-center {
  flex: 1 1 50%;
}

/* 按钮组横向排列，并在栏内均匀分布。 */
.title-btns {
  display: flex;
  justify-content: space-evenly;
  align-items: center;
  margin-top: 1rem;
}

/* 右栏按钮组稍微向右移动，避免贴近中间标题。 */
.title-right .title-btns {
  margin-left: 0.5rem;
}

/* 穿透修改 DataV 按钮内部文字大小。 */
.title-btns :deep(.dv-button) {
  font-size: 0.8rem !important;
}

/* 左栏按钮之间保留一点距离。 */
.title-left .screen-full {
  margin-right: 1rem;
}

/* 大屏标题的字体、颜色和阴影。 */
.title {
  line-height: 3.5rem;
  text-align: center;
  font-size: 1.2rem;
  font-weight: bold;
  color: #c7dbfc;
  text-shadow: 5px 5px 10px #000;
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

/* 装饰线的高度；反向线条通过翻转保持左右对称。 */
.decoration-10 {
  height: 0.3rem;
}

.decoration-10.reverse {
  transform: rotateY(180deg);
}

.decoration-3 {
  height: 0.6rem;
}

.decoration-8 {
  height: 3rem;
}
</style>
