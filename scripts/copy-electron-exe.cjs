// 导入文件系统工具，用来复制 electron-builder 生成的便携版程序。
const fs = require('node:fs')
// 导入路径工具，保证脚本不依赖启动时的当前目录。
const path = require('node:path')

// 计算项目根目录。
const projectRoot = path.resolve(__dirname, '..')
// electron-builder 的输出目录。
const releaseDirectory = path.join(projectRoot, 'release')
// 最终放在项目根目录的可执行文件路径。
const finalExePath = path.join(projectRoot, 'SmartCampusBigScreen.exe')

// 输出目录不存在时直接报错，避免把未成功打包误判为完成。
if (!fs.existsSync(releaseDirectory)) {
  throw new Error('找不到 release 目录，请先执行 electron-builder。')
}

// 优先寻找配置好的产物名称，并兼容带版本号的默认命名。
const exeName = fs.readdirSync(releaseDirectory).find((name) => name.toLowerCase().endsWith('.exe'))

if (!exeName) {
  throw new Error('release 目录中没有找到 .exe 文件。')
}

// 复制便携版程序到项目根目录，并覆盖上一次生成的版本。
fs.copyFileSync(path.join(releaseDirectory, exeName), finalExePath)

// 输出最终文件位置和大小，方便构建日志确认结果。
const fileSizeMb = (fs.statSync(finalExePath).size / 1024 / 1024).toFixed(1)
console.log(`已生成：${finalExePath}（${fileSizeMb} MB）`)
