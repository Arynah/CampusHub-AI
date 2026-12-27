# D5 消息与断线恢复

基于 dev bf04775，分支 feat/backend-SSE-01。按[共享协议](../../shared/contracts/v1/README.md)联调。在 backend 执行 node scripts/database.js migrate，005 只新建 ai_chat、ai_cursor 和 ai_feed。旧事件不补录，首次连接用重置刷新。回退前停止写入，保留增量表。

## B 端接入

- 登录后以 Bearer 请求 GET /api/v1/events，不把令牌放进 URL。按空行分帧，忽略冒号心跳。按账号保存十进制字符串 id，处理成功再推进。退出时断开连接，取消旧请求并丢弃旧账号回调。
- task.changed 按 taskId 重新读详情和 mine。message.created 按 taskId 读取 /api/v1/tasks/:id/messages，按 messageId 去重。遇到缺口、首次连接或 sync.reset 重新读 mine 和当前会话。已取消会话返回 409，应停止显示旧消息。断线重连带 Last-Event-ID。
- POST 同一路径传 JSON 正文 {"text":"图书馆门口见"}，重试沿用 Idempotency-Key。只允许有效订单双方。私密交接使用独立接口。
- 在 backend 单独的 PowerShell 测试窗口执行以下命令获取模拟帧，脚本无网络和数据库写入。

```powershell
$env:NODE_ENV='test'
node scripts/sse-fixture.js duplicate
node scripts/sse-fixture.js gap
node scripts/sse-fixture.js expired
```

## A 端记录

- npm run smoke:d5 使用 3100、专用测试库和三个测试账号。每次创建两笔同账号组合的测试订单并取消，保留测试记录。34 次 HTTP 断言及独立 SSE 连接通过。T06 覆盖离线补放、重复游标、实时消息、账号切换、跨任务隔离和 H 离线期间任务变化。T07 进程内临时移除密钥，NO_KEY 降级后手填保留站点，未发布或建单。未调用云端或训练模型。
- npm test -- --runInBand tests/sync.test.js 8 项通过，含模拟时钟心跳、令牌过期和保留窗口缺口。npm test -- --runInBand 134 项通过、0 失败。D2、D3、D4 冒烟分别 19、25、48 次通过。D3 主动注入 500 验证回滚。三种测试帧均已生成验证。
- backend/src/agent 中 chat、events、metrics 负责消息、事件与最小化统计，发布、任务动作、订单状态和消息在业务事务中追加事件。串行轮询已提交记录，空闲每连接约 2 次查询/秒，心跳 15 秒。每账号保留 256 条补放索引，底层 ai_event 历史未清理。未做大规模负载测试。
- 待 B 在设备验证断网后自动刷新、切账号无残留。下一项 TEST-01。

## 交付复核

独立 Day 5 快照通过 134 项 Jest、34 次 HTTP 请求和 SSE 实连。用 B 分支 f4a7530 的 Events.ts、Workflow.ts 在 Node 解析 7 个真实事件、5 组消息响应、12 个任务快照，客户端测试 34 项通过。隔离目录首次检查遗漏 docs/client，补入 B 同版本文档后检查通过。未进行鸿蒙双设备实测。
