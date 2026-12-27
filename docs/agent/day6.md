# D6 履约、评价和提取评测

## 运行和交付

在 backend 使用已配置的项目实例执行 node scripts/database.js migrate，沿用 D5 的 005，D6 无新增 DDL。npm run smoke:d6 要求 3100 空闲和测试库 P/H/X。每次创建一笔测试订单、两条四星评价和两笔信用记录，会改变测试账号分数。勿在业务库执行。本分支继承 feat/backend-SSE-01，先集成 D5。回退前停止写入并保留订单与评价。

[契约](../../shared/contracts/v1/README.md) 使用当前卡片和新幂等键。H 提交 FINISH，P 刷新后提交 CONFIRM_DONE。旧订单详情仅允许参与者，单条通知已读限接收人，旧 complete 禁止直接完成新流程订单。评价仍使用 POST /api/reviews，复用唯一索引及事务内信用流水。取消权限沿用参与者与状态验证。

## T08 实测

最后一次测试订单 19。33 次 HTTP 请求通过。覆盖跳步、旧入口、X 越权、提前评价、重复确认、取消权限、交接码清除、消息已读越权、双方并发重复评价。最终两条评价、两条信用流水。评价不改变卡片版本。npm test -- --runInBand 专项 69 项、完整 136 项均通过。D2–D5 冒烟依次 19、25、48、34 次请求通过，D3 的 500 为回滚探针。D5 SSE 连接正常。

## 固定评测

npm run eval:d6 或附加 -- --cloud。使用[15 条样本](eval-d6.json)，正常、省略、冲突各 3，越界、不可用、撤销各 2。每轮含 4 条模拟故障，其余 11 条走指定模式。成功要求抽查字段和指定缺项或冲突命中、保持 DRAFT，故障时还要求降级。平均耗时包含模拟样本和合并逻辑。

| 组合 | 正确字段 | 追问命中 | 成功 | 均值 ms |
|---|---|---|---|---|
| 原规则 |14/16|16/16|14/15|0.51|
| 原规则 + DeepSeek |14/16|16/16|14/15|389.13|
| 修正规则 |16/16|16/16|15/15|0.69|
| 修正规则 + DeepSeek |16/16|16/16|15/15|414.31|

两轮云端均各有 11 条实际模型结果。第 3 条“取件站：北门，交接点：图书馆，3件”先前仅识别件数，增加站点别名和冒号匹配后字段齐全。修正后两组误开放发布均为 0。评测只调用提取与合并，无落库路径，误发布 0 不代表真实用户误发布率。样本量小，尚未测试本地权重。见[模型交接](model-alignment-d6.md)。

## 架构与本体

```mermaid
flowchart LR
 UI[鸿蒙卡片] --> API[Express 鉴权]
 API --> Agent[规则与云端候选]
 Agent --> Draft[草稿校验]
 Draft --> DB[(MySQL)]
 API --> Flow[任务与订单事务]
 Flow --> DB
 DB --> SSE[事件补放]
 SSE --> UI
```

以下 20 条关系同时定义领域概念和所有权。

| 主体 | 关系一 | 关系二 |
|---|---|---|
|用户|拥有草稿|接收通知|
|草稿|包含字段|生成卡片|
|卡片|声明动作|绑定版本|
|发布者|发布任务|发起邀请|
|接单人|接收邀请|提交响应|
|任务|汇集响应|关联订单|
|响应|标识候选人|参与预览|
|订单|关联交接记录|限定消息参与者|
|评价|指向订单|产生信用流水|
|事件|归属账号|推进游标|

## 业务约束与追溯

|需求|约束|代码|事件与卡片|验证|
|---|---|---|---|---|
|T01 草稿|模型只给候选，手填绕过模型|extractor.js|CLARIFY|agent.test.js|
|T02 修改|拒绝旧版本|publish.js|PUBLISH_PREVIEW|d3-smoke|
|T03 发布|同键同内容只发布一次|publish.js|task.changed / PROGRESS|d3-smoke|
|T04 响应|响应不建单|workflow.js|task.changed / CANDIDATES|d4-smoke|
|T04 选择|预览返回保留候选|workflow.js|task.changed / ORDER_PREVIEW|d4-smoke|
|T04 建单|仅 P 确认且一单|workflow.js|task.changed / PROGRESS|d4-smoke|
|T05 交接|仅有效订单 H 读取|handoff.js、workflow.js|无私密事件|d4-smoke|
|T06 消息|绑定任务和实际双方|chat.js|message.created / 会话|d5-smoke|
|T07 降级|不可用时保留手填|extractor.js|CLARIFY|d5-smoke|
|T08 履约|H 先完成，P 再确认|order.service.js|task.changed / PROGRESS|d6-smoke|
|T08 评价|完成后双方各一次|credit.service.js|REVIEW_NOTICE / 评价页|d6-smoke|

## AI 建议与证据账本

- 采纳地点标签匹配建议。第 3 条样本由失败转通过，agent.test.js 固定该回归。
- 采纳同一事务更新评价与信用分。d6-smoke 验证重复提交只保留两笔流水。尚未注入信用写入故障。
- 答辩决策选取 workflow.js 的 RESPOND、SELECT 和 CONFIRM_ORDER。只有最后一步能插入订单，d4-smoke 分别核对预览前后和并发确认的订单增量。

## 尚待完成

A 需实际观察 1 人独立完成接单、确认和评价，记录匿名编号、犹豫步骤、失败与修复。B 补设备和两人观察证据。跨组评审待实际参与并记录反馈，尚未计入验收。已完成[本地推理接入及三路回归](day6-local.md)，独立泛化测试待补。

## D6 追加 · 混合推理

[评测及模型项目交接](model-d6-hybrid-handoff.md) · [冲突与撤销分流](eval-hybrid-results.json) · [增加双地点规则](eval-hybrid-roles.json) · [最终结果](eval-hybrid-final.json)

在 backend 执行 npm run eval:three，需本地推理服务和测试云端配置。附加 -- --save 会覆盖最终结果，原始 eval-three-results.json 保留。Agent 72 项、完整 Jest 165 项通过。D2 本地、断服、规则各 19 项，D3–D6 分别 25、48、34、33 项通过。D3 的 500 为预期回滚。后端 extractor.js 以整句证据决定路由，metrics 仅记分流和失败阶段等元数据。默认仍为 rule，评测后关闭临时推理服务。无新增迁移及客户端接口变更。

## 交付复核

完整 Jest 165 项通过。D2 到 D6 依次通过 19、25、48、34、33 次请求。B 分支 f4a7530 的 34 项 Node 测试通过，Workflow.verify 接受了 9 个真实任务快照，含 PENDING_CONFIRM 和 COMPLETED。B 端 Workflow.allowed 当前对已有 orderId 的操作返回 false，缺少 FINISH、CONFIRM_DONE 和评价提交入口。需要 B 接入这三项并实测 T08。真人观察与跨组评审未完成。
