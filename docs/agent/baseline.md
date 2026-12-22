# ENV-01 / BASE-01 后端验证记录

2026-12-21，成员 A，Windows，仓库 `C:\HarmonyCourse\workspace\CampusHub-AI`。本地 `feat/backend-ENV-01`，基点 e0e488c 加工作区改动。Git 2.55.0、Python 3.14.6、Node 24.18.0、npm 11.16.0、MySQL 8.4.10。未推送或创建远端 Issue、PR。

## BASE-01 原始失败和处理

在后端执行 `npm.cmd test -- --runInBand`，修改前四套服务测试全部有失败，共 37 通过、15 失败。原有四套使用 `src/config/__mocks__/db.js`，不访问 MySQL。原始用例可在 e0e488c 的独立副本安装锁定依赖后复现，无需连接数据库。

| 原测试 | 数量 | 诊断与改动 |
|---|---:|---|
| auth.verifySchoolIdentity 有效、非九位、全零 | 3 | 归档没有该方法或路由。迁移到 login 的学号校验及账号查询，非法输入拒绝且不查库 |
| auth.resetPassword 短密码 | 1 | 没有重置入口。迁移到当前设置密码的 register，保留长度和错误文案断言 |
| user.register 默认昵称、自定义昵称、重复学号 | 3 | 补齐必填性别，恢复默认同学加末四位，补缺性别失败路径 |
| user.verifyIdentity 成功、失败 | 2 | 现行注册由服务端设置 VERIFIED 和 USER。核对写入参数、伪造管理员角色、拒绝全零学号。未模拟校园认证 |
| task.createTask 代餐、未认证，queryTaskDetail 发布者 | 3 | 补取货点、恢复未认证 403、补第二次订单查询并核验活跃数 |
| order.acceptTask 正常、满员、未认证 | 3 | 按锁行、人数、重复计数、写单、更新、通知补齐模拟，恢复未认证 403，新增有空位但重复接单用例 |

现行本地账号鉴权不能证明校园身份。未恢复校方验证或忘记密码业务，未跳过测试。原 52 个用例中 6 个已按现行能力迁移，新增 2 个服务用例、13 个环境和启动用例及 1 个样例用例。

## 验证与证据

| 命令或操作 | 实际结果 |
|---|---|
| 根目录 `python scripts/check.py` | 结构、链接、草稿样例和 T01–T08 编号通过 |
| backend 中 `npm.cmd ci --ignore-scripts --no-audit --no-fund --prefer-offline` | 安装锁定的 406 个包，inflight、glob 和 Multer 1.x 有弃用提示 |
| `npm.cmd test -- --runInBand tests/services` | 4 套，54 通过、0 失败 |
| `npm.cmd test -- --runInBand` | 6 套，68 通过、0 失败，含只读样例、错库、端口、账号、JWT 配置及导入不监听 |
| [首次建库及重启](../../infra/README.md) | 两库各 12 表。初次脚本使用父 PID 误报超时，实际 MySQL 子进程已就绪。改查 pid 文件、监听进程和服务响应后，重启通过 |
| `npm.cmd run db:init` 再次执行 | 预期拒绝，未覆盖现有库或文件。NODE_ENV=test 配开发库名运行 node src/index.js 在监听前退出 |
| `SELECT DATABASE(), VERSION(), CURRENT_USER()`、SHOW GRANTS、跨库 SELECT 1 LIMIT 0 | 两个应用账号均仅获各自库读写，双向跨库空查询都被拒绝，MySQL 1142。旧 33306 仍由原 PID 11636 监听 |
| 开发模式启动和 GET /api/ping | 127.0.0.1:3100 返回 200 pong，开发库 user/task/order_table 数量 0/0/0 |
| `npm.cmd run smoke`，真实测试库 | 首轮 21 次 HTTP 请求全部符合预期，包括三次注册及一次任务写入。复跑复用已有数据，加入公开资料脱敏断言后最终 18 次请求全部通过，0 失败。另行在事务内插入并查到 1 条，回滚后 0 条 |
| 保留的测试服务 | H 登录、本人资料和公开列表通过。userId=2，列表 1 条，traceId `e25e9ae1-e3cc-492a-8f05-b25c6bfd97d9`。测试库 user/task/order_table 为 3/1/0 |

[接口说明和 B 的复现步骤](day1.md)。测试任务由旧版 HTTP POST /api/tasks 创建，只含虚构数据，保留供 B 核对。无令牌、无效令牌和错误密码返回 401，非法 scope 返回 400。P 的任务归属取自 JWT，X 传入 P 的 ID 仍看不到 P 的本人列表。验证覆盖旧列表和详情过滤取件码、学号、宿舍字段。未提交任何口令或令牌。

## 变更范围与下一步

- `infra/`、`backend/scripts/`、`backend/.env.example`、`backend/src/config/`、`backend/package.json` 提供新实例、001 迁移、环境校验和真实测试。迁移补 task.max_acceptors。保留教师版 order_table.task_id 唯一约束，取消后重接和多人接单仍有约束冲突，BIZ-02 需复核。
- `backend/src/app.js`、`index.js`、路由、中间件、模型与服务分离监听，新增鉴权列表，收窄公开资料、任务和推荐字段，旧公开用户资料仅保留 userId、nickname、avatar、college、creditScore。旧版 EXPRESS 仍要求并存储虚构码，禁止真实隐私数据。BIZ-01 迁移私密交接。依赖升级另做回归。
- `backend/tests/`、`shared/contracts/v1/`、`docs/agent/` 和管理文档记录单测、样例及操作。停止及回退见 [独立实例说明](../../infra/README.md)，保留数据库，不做清库回滚。
- **T05 仅部分覆盖**，公开列表脱敏和身份边界已验证。私聊、交接、最终确认、旧接单绕过、模型和通知完整链路未验收。T01–T04、T06–T08 未执行。无真机、模拟器或云模型结果。API-01 等 B 核对样例与设备列表，随后 AI-01/AI-02 先做规则、模型适配和多轮草稿。尚未训练小模型。
