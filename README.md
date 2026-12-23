# CampusHub AI

先看 [开发工具与环境验收](docs/ENVIRONMENT.md)。两人使用 Git，A 配置 Node.js 和 MySQL，B 配置 DevEco Studio、API 26 SDK 与测试设备。

两人合作的鸿蒙校园互助项目。本周只打通快递代取。用户描述需求，系统追问、展示可修改卡片，用户确认发布。接单人响应后，发布者再确认才建单。最后双方沟通、完成、评价。

## 两人开工前的三个问题

- **都用鸿蒙 IDE 吗？** A 用 VS Code 等编辑器开发 Node.js、MySQL 和 AI 服务。B 用 DevEco Studio 打开 harmony/，构建 ArkTS 客户端，在模拟器或真机验证。两人都从仓库根目录管理 Git。
- **需要先搭框架吗？** 已有[总体架构](docs/ARCHITECTURE.md)、教师后端、鸿蒙骨架和共享样例。先做 ENV-01、ENV-02，再共同确认 API-01。首周只做快递代取，AI、事件和订单流程仍需实现。
- **还需要 Git 吗？** 需要。Git 保存版本，GitHub 私有仓库用于共享代码、领任务、交叉评审和自动检查。每人从 dev 开任务分支，PR 合回 dev，验收后再合入 main。

## 第一次打开

1. 阅读 [团队分工](docs/management/TEAM.md) 和 [接管记录](docs/management/PROGRESS.md)。教师版来自 sec-ii-2026 3，标签 teacher-baseline。保留的历史材料（原版流水线相关 PDF 见 docs/source/teacher-history/）位于 docs 下的 p0、P1、P2、p3、p4 和 [旧首页](docs/source/TEACHER-README.md)，不是本周已完成的证据。
2. A 读 [后端与 AI](docs/management/A.md)，B 读 [鸿蒙客户端](docs/management/B.md)。共同核对 [接口契约](shared/contracts/v1/README.md) 和 [验收用例](docs/management/ACCEPTANCE.md)。v1 为设计稿。
3. 按 [Git 操作手册](docs/management/GIT.md) 核对 GitHub 私有远端，从 dev 分出本次任务分支。以 [看板](docs/management/BOARD.md) 的负责人和依赖为准。给 AI 的入口是 [AGENTS.md](AGENTS.md)。
4. 用 Python 3.10+ 在仓库根执行 `python scripts/check.py`。如需单文件分发任务，执行 `python scripts/export-tasks.py`，结果在 artifacts/。不要直接修改生成物。

## 工程地图

| 路径 | 用途与状态 |
|---|---|
| backend/ | 教师版 Express 4、CommonJS、mysql2；保留原有业务，agent 和 events 待实现 |
| frontend/ | 教师版 Vue 浏览器端，查业务逻辑用。原 Vite 代理仍指 3000，不要误接旧 P0 |
| [harmony/](harmony/README.md) | 已迁入本组 P0 ArkTS 工程，当前仍为旧服务预览页 |
| [shared/](shared/contracts/v1/README.md) | 契约、卡片、事件及脱敏样例 |
| [model/](model/README.md) | 小模型实验区，训练不阻塞首周联调 |
| [infra/](infra/README.md) | 独立库配置与数据隔离说明 |
| [docs/](docs/PROJECT.md) | 新项目范围、[架构](docs/ARCHITECTURE.md)、需求、管理和 M1–M4 证据 |

## 最小验证

在 backend 中先执行 `npm ci --ignore-scripts` 和 `npm test -- --runInBand`，按接管记录区分既有失败。frontend 中执行 `npm ci --ignore-scripts` 和 `npm run build`。两个目录分别安装，不在根目录运行 npm install。

运行 API 前阅读 infra/README.md。禁止直接执行原 init-v2.sql，它会在 campushub 库删表。首次按独立库说明生成本机配置。进入 backend 运行 npm start 或用 npm run start:test [联调](docs/agent/day1.md)。GET /api/ping 只能证明服务响应，不能证明真实登录、数据库或 v1 联调成功。
