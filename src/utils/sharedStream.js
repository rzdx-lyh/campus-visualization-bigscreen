// 保存当前标签页里正在使用的 SSE 通道。
const channels = new Map()

// 检查浏览器是否同时支持 BroadcastChannel 和 Web Locks。
const supportsSharedStream = () =>
  typeof window !== 'undefined' &&
  typeof window.BroadcastChannel === 'function' &&
  typeof navigator !== 'undefined' &&
  'locks' in navigator

// 把一条事件依次交给当前标签页里的所有订阅者。
const dispatchEvent = (subscriptions, eventName, payload) => {
  subscriptions.forEach((handlers) => {
    // 某个页面只监听自己关心的事件，其他事件直接忽略。
    handlers[eventName]?.(payload)
  })
}

// 浏览器不支持共享能力时，仍然按原来的方式直接建立 EventSource。
const openDirectStream = (url, handlers) => {
  // 每个页面单独维护自己的连接。
  const source = new EventSource(url)

  // 注册传入的事件处理函数，并统一解析 JSON。
  Object.entries(handlers).forEach(([eventName, handler]) => {
    source.addEventListener(eventName, (event) => {
      handler(JSON.parse(event.data))
    })
  })

  // 保持和共享连接一致的 close 接口。
  return {
    close() {
      source.close()
    },
  }
}

/**
 * 创建一个跨标签页共享的 SSE 通道。
 * 同一个接口只允许一个标签页真正连接后端，其余标签页通过 BroadcastChannel 接收数据。
 */
const createSharedChannel = (url) => {
  // 当前标签页里所有订阅这个接口的页面。
  const subscriptions = new Set()
  // 需要监听的 SSE 事件名称。
  const eventNames = new Set()
  // 缓存最近一次事件，方便新打开的标签页立即拿到当前数据。
  const latestEvents = new Map()
  // 通道名称直接包含接口地址，不同接口不会混在一起。
  const broadcast = new BroadcastChannel(`smart-campus-stream:${url}`)

  // 只有领导标签页会创建 EventSource。
  let source = null
  let isLeader = false
  let disposed = false
  // 调用它可以主动释放 Web Lock，让排队的标签页接管连接。
  let releaseLeadership = null

  // 把领导标签页缓存的全部数据广播给其他标签页。
  const broadcastState = () => {
    if (!isLeader) return
    broadcast.postMessage({
      type: 'state',
      entries: [...latestEvents.entries()],
    })
  }

  // 当前标签页收到某个事件后，更新缓存并通知本页订阅者。
  const handleLocalEvent = (eventName, payload) => {
    latestEvents.set(eventName, payload)
    dispatchEvent(subscriptions, eventName, payload)
  }

  // 一条 SSE 事件到达后，先更新当前页，再广播给其他标签页。
  const attachEvent = (eventName) => {
    source.addEventListener(eventName, (event) => {
      const payload = JSON.parse(event.data)
      handleLocalEvent(eventName, payload)
      broadcast.postMessage({
        type: 'event',
        eventName,
        payload,
      })
    })
  }

  // 领导标签页建立真正的 SSE 连接。
  const startLeader = () => {
    if (disposed) return
    isLeader = true
    source = new EventSource(url)
    eventNames.forEach(attachEvent)
  }

  // 不再担任领导标签页时关闭真正的连接。
  const stopLeader = () => {
    isLeader = false
    source?.close()
    source = null
  }

  // 接收其他标签页广播的数据和同步请求。
  broadcast.addEventListener('message', (message) => {
    const data = message.data
    if (!data) return

    if (data.type === 'event') {
      // 普通事件直接交给当前标签页里对应的页面处理。
      latestEvents.set(data.eventName, data.payload)
      dispatchEvent(subscriptions, data.eventName, data.payload)
      return
    }

    if (data.type === 'state') {
      // 新标签页收到领导标签页的完整缓存后补齐各块内容。
      data.entries.forEach(([eventName, payload]) => {
        latestEvents.set(eventName, payload)
        dispatchEvent(subscriptions, eventName, payload)
      })
      return
    }

    if (data.type === 'request-state') {
      // 领导标签页收到请求后，把最新数据重新广播一次。
      broadcastState()
    }
  })

  // 删除通道，并释放它占用的 Web Lock。
  const disposeChannel = () => {
    if (disposed) return
    disposed = true
    channels.delete(url)

    // 如果当前标签页正在领导连接，结束等待后锁会自动释放。
    releaseLeadership?.()
    releaseLeadership = null

    stopLeader()
    broadcast.close()
  }

  // 同一接口在跨标签页间只允许一个标签页进入这段逻辑。
  navigator.locks
    .request(`smart-campus-stream-lock:${url}`, async () => {
      // 标签页已经离开时，不再创建废弃连接。
      if (disposed) return

      startLeader()
      // 保持锁，直到当前标签页不再使用这个接口。
      await new Promise((resolve) => {
        releaseLeadership = resolve
      })
      stopLeader()
    })
    .catch(() => {
      // 浏览器回收页面或关闭标签页时，锁请求可能被取消。
    })

  // 给当前页面增加一个订阅。
  const subscribe = (handlers) => {
    subscriptions.add(handlers)

    Object.keys(handlers).forEach((eventName) => {
      if (eventNames.has(eventName)) return
      eventNames.add(eventName)

      // 如果已经是领导标签页，新事件类型可以立即绑定到连接上。
      if (isLeader && source) {
        attachEvent(eventName)
      }
    })

    if (isLeader) {
      // 同标签页内新进入的页面，直接从缓存恢复已有数据。
      latestEvents.forEach((payload, eventName) => {
        handlers[eventName]?.(payload)
      })
    } else {
      // 其他标签页中的新订阅需要向领导标签页请求一份最新缓存。
      broadcast.postMessage({ type: 'request-state' })
    }

    return {
      close() {
        subscriptions.delete(handlers)
        if (!subscriptions.size) {
          disposeChannel()
        }
      },
    }
  }

  return { subscribe }
}

/**
 * 建立共享 SSE 订阅。
 * 页面只需要关心事件名和处理函数，不需要知道连接由哪个标签页负责。
 */
export const openSharedStream = (url, handlers) => {
  // 老浏览器不支持共享能力时直接使用原始 EventSource。
  if (!supportsSharedStream()) {
    return openDirectStream(url, handlers)
  }

  // 当前标签页已经创建过这个接口的通道时直接复用。
  let channel = channels.get(url)
  if (!channel) {
    channel = createSharedChannel(url)
    channels.set(url, channel)
  }

  // 页面离开时调用 close，解绑自己这一份订阅。
  return channel.subscribe(handlers)
}
