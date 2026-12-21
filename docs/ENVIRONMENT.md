# 开发环境与首次验收

先选择自己的角色。下列版本来自本组 Windows 11 开发机，便于复现。除工程已指定的 SDK 和语言要求外，工具补丁号是参考值。A 只做后端时不必安装鸿蒙 IDE。B 只使用 A 提供的服务时不必安装 MySQL。

## 谁需要安装什么

| 用途 | 使用人 | 工具与本机参考版本 | 怎样判断已就绪 |
|---|---|---|---|
| 版本协作 | A、B | [Git](https://git-scm.com/downloads) 2.55，GitHub 账号及私有仓库访问权限、文本编辑器 | 能克隆私有项目并看到 dev；git config user.name 和 user.email 是自己的身份 |
| 仓库检查与导出任务书 | A、B | [Python](https://www.python.org/downloads/) 3.10+，本机 3.14.6，仅标准库 | 根目录执行 python scripts/check.py 和 python scripts/export-tasks.py |
| 后端或 Vue 参考端 | A，需本机运行服务的 B | [Node.js](https://nodejs.org/zh-cn/download) 24.18.0 与 npm 11.16.0 | node -v 和 npm -v 正常；在各自目录按锁文件安装 |
| 数据库联调 | A 或独立部署者 | [MySQL Community Server](https://dev.mysql.com/downloads/mysql/) 8.4，本机 8.4.10，需客户端或管理工具 | 能用独立账号查询 SELECT DATABASE(), VERSION() 并确认新库名 |
| 鸿蒙开发 | B，需本机复现鸿蒙的 A | [华为 DevEco Studio](https://developer.huawei.com/consumer/cn/deveco-studio/) 26.0.0.821，HarmonyOS SDK API 26、ArkTS、ArkUI、OHPM、Hvigor 和 HDC | 打开 harmony/ 同步成功，assembleHap 构建通过 |
| 设备测试 | B 牵头，A 配合 | Device Manager 手机和平板镜像，虚拟化支持；真机需兼容系统、开发者账号、本人调试签名与授权 | hdc list targets 识别设备，应用能启动并访问指定后端 |
| 云端模型 | A | 课程网关或获授权的模型服务凭证 | 后端真实请求有返回，关掉密钥后规则流程可用。当前属于 AI-01 验收目标 |

编辑器可以用 VS Code 或其他工具。Git 图形客户端、Docker Desktop、Redis、Apifox、独立 JDK 和本地 GPU 训练环境均不作为当前 Node.js 加鸿蒙工程的统一安装前提。IDE 的 Node 与业务 Node 分开管理，使用 IDE 配套构建环境。GitHub Actions 与本机均用 Node 24，若结果不同应同时标明两边版本。

## 所有人先验收仓库

在项目根目录执行。命令按 Windows PowerShell 编写，其他平台替换路径和启动器。Windows 的 python 命令不可用时可改用 py -3。

```powershell
git --version
git status -sb
git log -1 --oneline
python --version
python scripts/check.py
python scripts/export-tasks.py
```

预期看到 OK 和两个文件名。检查脚本验证项目结构、部分链接、协议样例和验收编号，不代表业务全流程通过。artifacts/ 是本地生成目录，禁止手动把它加入 Git。

## A 的配置顺序

1. 安装 Node.js，按需安装 MySQL 服务端或使用已授权的独立开发实例。数据库具体端口以实际实例为准。示例文件的 3306 是占位值，旧 P0 的 33306 不能直接当作新库。查看 infra/README.md，确认独立库、凭证、表结构和测试库保护。不要直接执行原 init-v2.sql。
2. 从根目录执行下列命令。Jest 服务测试使用模拟数据；历史结果见 docs/management/PROGRESS.md。先检查 .env 是否存在，已有值不得覆盖。

```powershell
node -v
npm.cmd -v
Push-Location backend
npm.cmd ci --ignore-scripts
npm.cmd test -- --runInBand
if (!(Test-Path .env)) { Copy-Item .env.example .env }
git check-ignore .env
Pop-Location
```

3. 在本机填入开发库连接和独立 JWT_SECRET，服务端授权密钥不得出现在文档或前端。完成独立迁移和监听地址检查后，在 backend 运行 npm.cmd start，另开终端执行 `Invoke-RestMethod http://127.0.0.1:3100/api/ping`。再用真实登录与任务列表判断数据库是否可用。
4. 若需要 Vue，进入 frontend 运行 npm.cmd ci --ignore-scripts 和 npm.cmd run build。开发时 npm.cmd run dev。原 vite.config.js 中 /api 与 /uploads 指向 3000，应在实际联调前核对并对准 3100，避免误发旧服务。

## B 的配置顺序

1. 安装 DevEco Studio，选择打开根目录下的 harmony/，不要只打开 entry/。按 harmony/build-profile.json5 设置 targetSdkVersion、compatibleSdkVersion 为 26.0.0。检查 SDK 目录、依赖同步、模拟器镜像和虚拟化。使用手机镜像先调通，再测平板。现有调试机曾用 Pura 90 Pro，系统镜像 7.0.0.107、API 26。
2. IDE 内可直接构建。命令行用下面的会话配置，不必修改全局 PATH。其他电脑把第一行改成自己的 IDE 安装路径。本机工具版本记录为 OHPM 26.0.0.630、Hvigor 6.26.4、HDC 3.2.0f，IDE 自带 Node 24.14.1。

```powershell
$ide = 'C:\HarmonyCourse\tools\DevEco Studio'
$env:DEVECO_SDK_HOME = "$ide\sdk"
$env:PATH = "$ide\tools\node;$ide\tools\ohpm\bin;$ide\tools\hvigor\bin;$ide\sdk\default\openharmony\toolchains;$env:PATH"
ohpm.bat --version
hvigorw.bat --version
hdc -v
Push-Location harmony
ohpm.bat install
hvigorw.bat assembleHap --no-daemon
Pop-Location
hdc list targets
```

3. 在 Device Manager 启动并解锁模拟器。如果列表为空，先等系统启动并确认设备连接。B 完成网络层迁移、A 的服务可达后，用 hdc list targets 显示的实际设备号代替下例。先看映射，已有相同映射无需重复执行。

```powershell
$target = '127.0.0.1:5555'
hdc -t $target fport ls
hdc -t $target rport tcp:13100 tcp:3100
```

4. 在 IDE 选择模拟器运行。目标是客户端 127.0.0.1:13100 → 运行 HDC 的电脑 127.0.0.1:3100。两个人使用不同电脑时，要先确保 B 的 3100 真能访问同一后端，映射不会自动指向 A 的电脑。原页面仍为旧 13000 的预览接口，改造前仅验证构建。真机配置个人签名，不提交签名文件或带私钥的构建配置。

## 后续实验

- 仓颉语言对照实验按课程安排使用[仓颉 SDK](https://cangjie-lang.cn/download) 和配套工具，检查 cjc、cjpm、cjfmt。当前 JS 后端和 ArkTS 工程没有仓颉构建依赖。
- A 做 MODEL-02 时另建 WSL2 Ubuntu 24.04、Python 3.12、兼容 GPU 的 PyTorch、Transformers、PEFT 等隔离环境。先做小样本加载验证，再决定是否微调。不要把这些依赖加入鸿蒙应用或日常 Node 服务。
