# D3 确认发布与隐私隔离

基于 9a7ee55，分支 feat/backend-BIZ-01。已核对 dev b7064b8 与 D2 文件树一致。复核补充字母房号过滤和回归测试。B 端 1e4005a 的 Node 测试 13 项通过，尚未看到 UI-02。

## B 联调

按 [契约](../../shared/contracts/v1/README.md) 用真实登录和 READY 卡，用户确认后 POST /api/v1/drafts/:id/actions。提交当前 version、cardId、action=PUBLISH，重试沿用 Idempotency-Key。旧卡 409 时回读草稿并重新确认。放弃用 DISCARD。发布返回新任务 v1，D4 前不显示邀请和取消按钮，勿调用旧接单接口。见 [五组脱敏记录](day3-results.json)，key 为代号，编号和时间仅供对照。

## 后端复现与证据

在 backend 下执行 node scripts/database.js migrate，仅为项目两个独立库增建 002、003 表。npm run smoke:d3 需要项目测试账号和本地 .env.smoke、空闲 3100。可附加 -- --evidence 更新记录。仅测试库写入，保留测试数据。每轮成功发布一条。

- T02 旧版本及不匹配卡号均 409，其他账号 403，缺项 400。放弃可重放。
- T03 最后一次 25 次 HTTP 请求断言通过。测试库任务 4 → 5，订单 0 → 0。两个键并发只有一次成功，重试同一任务 12，事件一条。事件写入后故意抛错产生预期 500，核对任务数不变、请求键未保存、仍为 READY。旧接单及取消均 409。
- npm test -- --runInBand tests/publish.test.js 8 项通过。完整 Jest 初测 108 通过、2 失败，移除旧取消和删除重复查询后最终 118 通过、0 失败。npm run smoke:d2 19 项通过。根目录 python scripts/check.py 通过。
- 改动覆盖 backend 的 agent、模型、路由、服务、输出过滤和测试脚本，infra/003-workflow.sql 及共享契约。旧 Web EXPRESS 仍要求输入取件码，服务层丢弃该值，建议旧端停用该输入。自由文本脱敏基于规则，未穷举所有表达。私密交接仅预留密文表，无读写接口。
- 尚未验证 UI-02 设备操作。回退时暂停写请求并保留新增表，已有新任务时不能直接恢复无流程保护的旧接单代码。下一项 BIZ-02。
