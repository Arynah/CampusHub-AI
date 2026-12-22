# ENV-01 独立 MySQL 和本地配置

仅适用于 Windows 本地开发。使用 MySQL 8.4 程序，新数据目录为 `infra/data/mysql`，只监听 `127.0.0.1:33106`。禁止运行 `backend/src/db/init*.sql`，它们会改动旧库。无需连接旧服务或读取其配置。

## 首次创建

从仓库根目录打开 PowerShell，先检查 3100 和 33106 端口、`infra/data` 及 `backend/.env*`。若已初始化直接跳至日常运行。第一次请保留示例文件，不要先复制成 .env。

```powershell
Push-Location backend
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd test -- --runInBand
Pop-Location
.\infra\mysql.ps1 -Initialize -MySQLHome 'C:\HarmonyCourse\tools\mysql-8.4.10-winx64'
Set-Location backend
npm.cmd run db:init
npm.cmd run smoke
npm.cmd run start:test
```

每步成功再执行下一步。`mysql.ps1` 忽略系统 MySQL 配置，使用随机本机管理凭证。`db:init` 核对实际数据目录和端口，两个目标库、账号和环境文件必须均不存在。分别创建空库，核对 `SELECT DATABASE()` 与 `SHOW TABLES` 后逐条执行 [001](001-schema.sql)。新脚本保留教师版 12 表和索引，补齐模型写入的 task.max_acceptors，不导入管理员或业务数据。

| 模式 | 文件 | 新库 | 运行账号 |
|---|---|---|---|
| development | backend/.env | campushub_ai_v3 | campushub_ai_app |
| test | backend/.env.test | campushub_ai_v3_test | campushub_ai_test |

两个本地账号仅对各自库有 SELECT、INSERT、UPDATE、DELETE。每次取连接检查实际库、端口和账号。进程环境优先，先排除终端遗留的 NODE_ENV、DB_*、PORT 和 JWT_SECRET。默认 MODEL_MODE=rule，cloud 使用服务端 DeepSeek 凭证，失败降级为 rule。管理凭证、日志、数据和一次性启动文件留在 infra/data，应用凭证及虚构账号口令留在 backend/.env*。切勿分享这些文件或把它们强制加入 Git。

## D2 增量迁移

新实例 db:init 会继续执行 [002](002-drafts.sql) 创建两张草稿相关表，共 14 表。已有 D1 实例启动后在 backend 运行 npm.cmd run db:migrate，仅向核验过的专用测试库、开发库增量建表，保留所有数据。见 [D2 验证步骤](../docs/agent/day2.md)。

## 日常运行和回退

- 重启电脑后在根目录运行 `.\infra\mysql.ps1`。已在监听就跳过。若 MySQL 安装位置不同，传同一个 -MySQLHome。
- 在 backend 运行 `npm.cmd start` 连接开发库，或 `npm.cmd run start:test` 连接测试库。两者均只绑定 127.0.0.1:3100。`npm.cmd run smoke` 自行启停测试监听器，执行前先停止占用该端口的项目服务。重复运行复用 P/H/X 与同名 OPEN 任务。若已缺少 .env.smoke，切勿重置已有账号。
- 前台进程按 Ctrl+C。后台进程先核对 3100 的 OwningProcess、启动时间和命令行，确认是自己启动的本项目 Node 进程后再单独停止。再在 backend 执行 `npm.cmd run db:stop`，它只关闭核对过数据目录的新实例。保留本地文件和库。切回历史代码前隔离本地配置，禁止启动会回退连接旧库的历史入口。
- DDL 会独立提交。若中途失败，停止重复初始化，核对实际建表结果和已有文件，备份后按版本增量补齐。已有数据禁止删表重建。
