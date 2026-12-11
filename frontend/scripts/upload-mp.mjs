#!/usr/bin/env node
/**
 * 使用 miniprogram-ci 上传微信小程序体验版/开发版代码。
 *
 * 前置条件：
 * 1. npm run build:mp-weixin 已生成 dist/build/mp-weixin
 * 2. 微信公众平台「开发管理 → 开发设置 → 小程序代码上传」生成密钥，保存为 frontend/private.wx.key
 * 3. .env.production.local 中配置 VITE_WX_APPID（或通过环境变量 WX_APPID 传入）
 *
 * 用法：
 *   node scripts/upload-mp.mjs --version 1.0.0 --desc "首个体验版"
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ci from 'miniprogram-ci'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const projectPath = resolve(root, 'dist/build/mp-weixin')

function parseEnvFile(path) {
  if (!existsSync(path)) return {}
  const result = {}
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const matched = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/)
    if (!matched || line.trim().startsWith('#')) continue
    result[matched[1]] = matched[2].replace(/^['"]|['"]$/g, '')
  }
  return result
}

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i]
    if (key === '--help' || key === '-h') args.help = true
    else if (key === '--version' || key === '-v') args.version = argv[++i]
    else if (key === '--desc' || key === '-d') args.desc = argv[++i]
    else if (key === '--robot' || key === '-r') args.robot = Number(argv[++i])
  }
  return args
}

function fail(message) {
  console.error(`[upload:mp-weixin] ${message}`)
  process.exit(1)
}

const args = parseArgs(process.argv.slice(2))
if (args.help) {
  console.log('用法: node scripts/upload-mp.mjs --version <版本号> --desc <备注> [--robot 1]')
  process.exit(0)
}

const localEnv = parseEnvFile(resolve(root, '.env.local'))
const prodEnv = parseEnvFile(resolve(root, '.env.production.local'))
const env = { ...prodEnv, ...localEnv }

const appid = process.env.WX_APPID || process.env.VITE_WX_APPID || env.VITE_WX_APPID
if (!appid) {
  fail('缺少 AppID：请在 .env.production.local 配置 VITE_WX_APPID，或设置环境变量 WX_APPID')
}
if (!/^wx[0-9a-f]{16}$/i.test(appid)) {
  fail(`AppID 格式不正确：${appid}`)
}

const privateKeyPath = resolve(
  root,
  process.env.WX_MP_PRIVATE_KEY || env.WX_MP_PRIVATE_KEY || 'private.wx.key'
)
if (!existsSync(privateKeyPath)) {
  fail(
    `未找到上传密钥：${privateKeyPath}\n` +
      '请在微信公众平台「开发管理 → 开发设置 → 小程序代码上传」生成密钥后保存到该路径，\n' +
      '或通过环境变量 WX_MP_PRIVATE_KEY 指定密钥文件路径。'
  )
}
if (!existsSync(resolve(projectPath, 'app.json'))) {
  fail(`未找到小程序构建产物：${projectPath}\n请先执行 npm run build:mp-weixin`)
}

const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
const version = args.version || pkg.version
const desc = args.desc || `构建上传 ${new Date().toISOString()}`
const robot = args.robot && args.robot > 0 ? args.robot : 1

console.log(`[upload:mp-weixin] AppID: ${appid}`)
console.log(`[upload:mp-weixin] 产物: ${projectPath}`)
console.log(`[upload:mp-weixin] 版本: ${version}  机器人: ${robot}`)

const project = new ci.Project({
  appid,
  type: 'miniProgram',
  projectPath,
  privateKeyPath,
  ignores: ['node_modules/**/*']
})

try {
  const result = await ci.upload({
    project,
    version,
    desc,
    robot,
    setting: {
      es6: true,
      es7: true,
      minify: true,
      minifyWXSS: true,
      minifyWXML: true,
      autoPrefixWXSS: true,
      codeProtect: false
    },
    onProgressUpdate: (task) => {
      if (task && typeof task.message === 'string') console.log(`[upload:mp-weixin] ${task.message}`)
    }
  })
  console.log('[upload:mp-weixin] 上传成功，请到微信公众平台「版本管理」设为体验版或提交审核')
  console.log(`[upload:mp-weixin] 包大小: ${JSON.stringify(result.subPackageInfo ?? [])}`)
} catch (error) {
  fail(`上传失败：${error instanceof Error ? error.message : String(error)}`)
}
