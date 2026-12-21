# 现状与目标架构

| 组件 | 已有 | 首周要补 |
|---|---|---|
| ArkTS 客户端 | P0 单页访问旧服务 | 鉴权、任务快照、白名单卡片、SSE 与恢复 |
| Express | /api/auth、users、tasks、orders、reviews、chat 等 | /api/v1 草稿、任务动作、消息隔离、交接与事件 |
| MySQL | task、order_table 等教师表定义 | 安全初始化、版本、候选关系、幂等记录、私密授权和事件 |
| 模型 | 旧 P0 有单轮调用经验 | 脱敏、结构化候选、追问、规则回退与评测 |

目标链路：ArkUI 提交意图 → Express 验证身份 → 模型提出候选 → 规则校验和补问 → 卡片预览 → 明确确认 → 事务写入 → SSE 通知 → 客户端重新读授权快照。

接单改造重点为 backend/src/services/order.service.js 的 acceptTask 与 models/order.model.js 的 acceptInTransaction。复用锁和人数限制，将真正建单推迟到 CONFIRM_ORDER。检查 services/task.service.js 中 pickupCode 的发布校验和返回映射，迁移至独立授权交接流程。match.service.js 推荐的是任务，候选人只能来自真实响应。
