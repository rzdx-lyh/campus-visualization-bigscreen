// 导入跨标签页共享的 SSE 管理器。
import { openSharedStream } from './sharedStream'

// 本地联调时可通过 VITE_API_BASE 指向自己的后端。
// 优先读取环境变量，没有配置时使用线上地址。
const configuredApiBase = import.meta.env.VITE_API_BASE || 'https://carain.cloud/edu'
// 去掉末尾可能多出的斜杠，避免拼接出双斜杠。
const apiBase = configuredApiBase.replace(/\/$/, '')

// 保存各个大屏页面使用的 SSE 接口地址。
export const streamUrls = {
  // 学生明细、性别、籍贯和姓氏等事件。
  student: `${apiBase}/api/students/stream`,
  // 教师明细、职称和所属院系等事件。
  teacher: `${apiBase}/api/teachers/stream`,
  // 院系列表事件。
  dept: `${apiBase}/api/depts/stream`,
  // 班级列表事件。
  class: `${apiBase}/api/classes/stream`,
  // 校园楼栋进出人数事件。
  people: `${apiBase}/api/people/stream`,
}

/**
 * 建立一条 SSE 连接。
 * handlers 的键是事件名，值是对应的处理函数；这里统一完成 JSON 解析。
 */
export const openStream = (url, handlers) => {
  // 所有页面统一走共享连接，避免多开标签页时超过浏览器连接上限。
  return openSharedStream(url, handlers)
}
