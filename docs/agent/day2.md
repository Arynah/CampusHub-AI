# D2 · AI-01 和 AI-02

2026-12-22，A 在 feat/agent-AI-01 的工作区实现，基于 origin/dev 825e4b1。Node 24.18.0，MySQL 8.4.10。接口以 [v1 契约](../../shared/contracts/v1/README.md) 为准。

## 复现和联调

首次建库依照 [独立实例说明](../../infra/README.md)。已有项目实例使用 33106，首次启动后不要再运行 db:init。进入 backend，以空闲的 3100 执行以下命令。smoke 会在专用测试库准备 P/H/X 和 D1 任务，smoke:d2 复用它们，每次创建独立草稿。测试脚本会自动关闭自己的 HTTP 监听器。

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd run db:migrate
npm.cmd test -- --runInBand
npm.cmd run smoke
npm.cmd run smoke:d2
npm.cmd run smoke:d2 -- --cloud
```

最后一条需要本地 .env.test 中的 DEEPSEEK_API_KEY，并会产生两次真实推理请求。MODEL_MODE 默认 rule。单独联调时在 backend 使用 `npm.cmd run start:test`。需云端时只在当前终端先设置 `$env:MODEL_MODE='cloud'`，可用 DEEPSEEK_MODEL 覆盖默认 deepseek-flash。不要将凭证发给客户端。服务不可达、无密钥、超时或输出校验失败时，检查 mode=rule 和 fallbackReason。手动 patch 也返回 rule，fallbackReason 为空。

B 从 [D1 登录](day1.md) 获取 Bearer，向 `POST /api/v1/drafts/turn` 依次发送以下请求，每轮换 Idempotency-Key。将 7 替换为实际 draftId，使用服务端最新 version。网络重试须保留原键和相同内容。

```json
{"version":0,"text":"我九点下课，帮我从北门取三个快递，别公开宿舍号"}
```
```json
{"draftId":7,"version":1,"text":"改成两件，图书馆门口，明天晚上十点前，十块钱"}
```
```json
{"draftId":7,"version":2,"patch":{"rewardFen":null}}
```

刷新用 `GET /api/v1/drafts/7`。渲染 fields、missing、conflicts 和 card，409 获取最新快照重新确认。时间为 ISO 字符串，按北京时间显示。D2 只支持草稿编辑，PUBLISH、DISCARD 动作接口未开放。不要调用旧版发布或接单接口。

## 实测记录

| 验证 | 结果 |
|---|---|
| npm test -- --runInBand tests/agent.test.js | 42 通过，0 失败。含模拟超时、非法 JSON、越权、敏感输入、冲突及手填 |
| npm test -- --runInBand | 7 套，110 通过，0 失败 |
| db:migrate | 两个项目库 002 首次执行、再次检查均成功 |
| D1 smoke | 18 通过，0 失败 |
| D2 规则、云端 | 各 19 次 HTTP 检查通过，0 失败。测试库原有 1 条任务、0 笔订单，前后不变 |

真实云端草稿 7 的核验结果如下。首轮 3 件，北门，隐藏宿舍，deadline 为空。第二轮 2 件，图书馆门口，2026-12-23 22:00 +08:00，1000 分。第三轮清掉金额只缺 rewardFen。

| 版本 | 实际结果 | traceId |
|---|---|---|
| 1 | cloud DRAFT | d9082896-d3d6-4f5f-806b-64811a68af5d |
| 2 | cloud READY | 7b1344aa-f859-4582-ae73-7a8c4a3972d8 |
| 3 | 手动撤回 DRAFT，GET 一致 | ce42e291-8d62-4047-ab3e-fb0798886233 |
| 4–6 | 仅在测试进程清空 Key 触发 NO_KEY，保留草稿。同键并发只升一次版本，异键并发一个 200、一个 409 | 新进程恢复 v6 READY，de3fde0a-afe0-4d78-b4b3-9aa4e77f520f |

X 读写 P 草稿均 403，缺少身份 401，缺少请求键 400，旧版本和异内容重用键均 409。T01 后端通过，T07 后端降级及手填通过，T05 只覆盖草稿权限和输入过滤。未验证 D2 鸿蒙界面、真机及其他 T 项。云端是少量虚构样例，不能据此推断准确率。早期测试客户端误给 GET 带请求体、相对时间被当作非法 ISO、宿舍号带系词漏拦截，均已修正复测。保留历次测试草稿，未清库。

## 维护和回退

backend/src/agent 下 provider 只传白名单片段、脱敏草稿字段和上轮问题，extractor 校验候选与证据，policy 合并字段并生成卡片，draft 在事务内锁定、复核归属和版本，保存来源与重放数据。backend/src/routes 挂载鉴权路由。infra/002-drafts.sql 新增 ai_draft、ai_turn。规则只覆盖常见中文表达，复杂日期、校内别名、歧义和隐私识别仍需扩充样本，只用虚构信息。金额上限、件数上限、未来一年时间范围属于当前保护策略，待双方确认。并发同键可能重复请求云端，数据库只落一次。

云端异常可切回 rule 后重启。代码回退到 D1 时保留两张增量表，禁止重跑初始建库。下一步由 B 对接 UI-01 并共同核对 API-01，A 在 BIZ-01 做显式确认发布及私密交接隔离。

本次复测包含件数改写与删除。规则模式 19 项通过，云端沿用此前记录。B 分支 1e4005a 与本次共享样例运行 Node 测试 13 项通过。首次手填建议直接提交 version 0 和 patch，避免将结构化字段拼成文本后重新提取。真实设备联调待验证。
