// 导入组件挂载和卸载时会执行的生命周期。
import { onBeforeUnmount, onMounted } from 'vue'

/**
 * 让内容超过容器高度的列表自动向下滚动。
 * targets 是元素 ref 组成的数组，step 表示每次滚动的距离。
 */
export const useAutoScroll = (targets, { step = 52, interval = 3200 } = {}) => {
  // 保存定时器编号，方便离开页面时清除。
  let timer = null

  // 每次依次检查所有列表，只滚动确实出现溢出的元素。
  const scrollNext = () => {
    targets.forEach((target) => {
      // 元素还没有挂载时跳过。
      const element = target.value
      if (!element) return

      // 内容没有超过可视高度时不需要滚动。
      const maxScrollTop = element.scrollHeight - element.clientHeight
      if (maxScrollTop <= 2) return

      // 到达底部后回到开头，否则继续向下滚动一行。
      const nextScrollTop =
        element.scrollTop + step >= maxScrollTop - 2 ? 0 : element.scrollTop + step

      element.scrollTo({
        top: nextScrollTop,
        behavior: 'smooth',
      })
    })
  }

  // 组件出现后启动定时滚动。
  onMounted(() => {
    timer = window.setInterval(scrollNext, interval)
  })

  // 页面切换或关闭时清除定时器。
  onBeforeUnmount(() => {
    window.clearInterval(timer)
  })
}
