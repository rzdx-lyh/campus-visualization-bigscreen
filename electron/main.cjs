// 导入 Electron 的应用、窗口、菜单和外部链接工具。
const { app, BrowserWindow, Menu, shell } = require('electron')
// 导入 Node 路径工具，用来定位已经构建好的 dist 页面。
const path = require('node:path')

// 创建应用主窗口。
const createWindow = () => {
  // 使用安全的渲染进程配置：页面不能直接访问 Node.js。
  const mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1280,
    minHeight: 720,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#03050c',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      // 大屏切到后台时仍然保持计时器、轮播和动画运行。
      backgroundThrottling: false,
    },
  })

  // 加载 Vite 生成的单页应用；Hash 路由可以直接在 file 协议下工作。
  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))

  // 页面准备完成后显示并最大化，避免启动时出现白屏闪烁。
  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize()
    mainWindow.show()
  })

  // 新窗口请求交给系统浏览器，不在 Electron 内继续打开。
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  // 阻止页面跳转到应用目录之外，外部地址仍然用系统浏览器打开。
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault()
      shell.openExternal(url)
    }
  })
}

// 设置 Windows 应用标识，便于系统正确识别任务栏窗口。
app.setAppUserModelId('com.smartcampus.bigscreen')

// Electron 初始化完成后创建主窗口。
app.whenReady().then(() => {
  // 隐藏默认菜单栏，让大屏界面保持完整。
  Menu.setApplicationMenu(null)
  createWindow()

  // macOS 点击 Dock 图标时重新创建窗口。
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

// Windows 和 Linux 关闭全部窗口后退出应用。
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
