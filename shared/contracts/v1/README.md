# 双方接口约定 v1


本文件为双方唯一协议来源。D1 仅接入带鉴权的 `GET /api/v1/tasks?scope=public` 和 `scope=mine`，D2 增加下表前两个草稿接口，D3 支持草稿确认与放弃，其余能力待实现。列表包含新旧 OPEN 任务，mine 限本人发布。新任务取流程版本，旧任务映射为版本 1。列表摘要不能直接用于提交动作。旧版 `GET /api/tasks` 允许匿名，返回 data.records。见 [D1 联调说明](../../../docs/agent/day1.md)。

[离线样例](examples/) 包含登录、列表、八个阶段及 403、409，供双方核对，等待 API-01 确认。样例中的账号 ID 仅作示意。

### 账号、端口和状态

- 测试账号用 P（发布者）、H（接单者）、X（无关账号），与开发人员 A、B 无关。使用虚构身份。服务端默认建议 `127.0.0.1:3100`，模拟器内 `http://127.0.0.1:13100` 通过 HDC 映射。下表路径已经包含 /api，禁止重复拼接。
- 归档已有 `POST /api/users/register` 和 `POST /api/auth/login`。注册传 studentId（9 位非全零数字字符串）、password（至少 6 位）、nickname、college、campus、enrollmentYear（四位年份）、gender。服务实际校验 gender，不能只按注释当作选填。登录传 studentId、password，读取 data.token 和 data.user。后续请求与 SSE 都用 `Authorization: Bearer <token>`，不要把令牌拼在 URL 中。
- 任务主线为 DRAFT → READY → OPEN → CHOOSING → PREVIEW → ACCEPTED → PENDING_CONFIRM → COMPLETED。DRAFT 可缺字段，READY 可确认发布，OPEN 已发布，CHOOSING 已有肯接单的人，PREVIEW 只预览，ACCEPTED 才有正式订单。CANCELLED 是取消终态。这里的 phase 是客户端工作流视图，分开保留原有 task.status、order.status，不把新枚举直接塞入旧数据库字段。
- MVP 每个任务仅一个接单人，maxAcceptors 固定为 1。快递类型用 ERRAND / EXPRESS。金额 rewardFen 传人民币整数分，后端转数据库 reward 元；时间 deadline 传带时区的 ISO 8601，按 Asia/Shanghai 显示。示例时间用测试当天之后的有效日期。
- 新接口成功使用 HTTP 200 或 201，响应包含 code（与 HTTP 相同）、message、traceId、data。资源 ID 与 version 使用正整数。首次对话用 version=0，成功建立草稿后从 1 开始。草稿和任务分别计版本，发布后返回 taskId 和新任务版本。每次流程变更递增一次，消息和评价不使卡片版本失效。
- v1 的 POST 均带唯一的 `Idempotency-Key` 请求头。同一次用户意图遇超时，重试原请求并沿用原键。用户改内容或再次明确发起操作才换键。服务端按账号、动作、键及请求内容核对，重复请求返回首次结果。相同键不同内容返回 409。旧版接口没有这项保证，不能自动重发写请求。

### 首周接口清单

| 方法与路径 | 调用者与请求体 | 成功结果 |
|---|---|---|
| POST /api/v1/drafts/turn | P 首轮传 text、version=0；后续加 draftId 和当前 version，传 text 或 patch 二选一。清除字段传 null | 返回草稿快照，含澄清或预览卡 |
| GET /api/v1/drafts/:id | P，恢复或处理冲突 | 当前草稿快照 |
| POST /api/v1/drafts/:id/actions | P，传 action=PUBLISH 或 DISCARD、version、cardId | 发布返回任务快照；放弃只撤销草稿 |
| GET /api/v1/tasks?scope=public 或 mine | 登录用户，分别查公开任务或本人参与的任务 | data.items 为脱敏任务摘要数组，包含 taskId、title、phase、version |
| GET /api/v1/tasks/:id | 有权查看者 | 返回角色对应的任务快照，不含取件码 |
| POST /api/v1/tasks/:id/actions | 传 action、version、cardId 及下表动作参数 | 返回更新后的任务快照 |
| GET /api/v1/tasks/:id/messages | 已建单的 P 或 H | data.items，按 id 升序返回 id、senderId、text、createdAt |
| POST /api/v1/tasks/:id/messages | 已建单的 P 或 H，传 text | data 为已保存的单条消息 |
| POST /api/v1/tasks/:id/handoff | 已建单的 P，独立私密输入框传 pickupCode，仅用于虚构测试 | data.shared=true，仅向已选 H 授权 |
| GET /api/v1/tasks/:id/handoff | 仅当前有效订单的已选 H 主动查看 | data.pickupCode，仅本次显示，禁缓存 |
| GET /api/v1/events | 登录用户，断线时通过 Last-Event-ID 带上本账号已处理的最后事件编号 | SSE 发送刷新提示，业务状态以重新读取的授权快照为准 |

### 任务动作与权限

| action | 允许角色与参数 | 应发生的变化 |
|---|---|---|
| INVITE | P，helperId | 邀请已知账号 H。演示时用 H 在个人页取得的测试用户 ID，允许拒绝 |
| APPLY | 非发布者，从公开广场申请 | 登记本人愿意接单，进入 CHOOSING，未建单 |
| RESPOND | 被邀请人，invitationId、accepted 布尔值 | 同意后进入候选，拒绝后若无候选仍为 OPEN |
| SELECT | P，helperId，必须已同意或主动申请 | PREVIEW，显示被选人、时间、公开交接点与报酬 |
| BACK | P | PREVIEW 回 CHOOSING，保留已有响应 |
| CONFIRM_ORDER | P，helperId 与当前预览一致 | 事务建单，返回唯一 orderId 和 ACCEPTED |
| CANCEL | P，已发布且未建单 | 取消任务，旧卡失效。已建单取消另按旧业务规则处理，不复用此按钮 |
| FINISH | 已选 H | 标记完成，进入 PENDING_CONFIRM |
| CONFIRM_DONE | P | 双方确认后进入 COMPLETED，允许评价 |

评价用已有 `POST /api/reviews`，传 orderId、star（1–5）、punctualScore、communicationScore、completionScore 和 content。首周使用双方完成确认，图片凭证作为扩展，不能以已发消息冒充已完成。完成或取消后关闭取件码读取权限。任务消息记录仅当事人可见。

### 共享联调样例

首轮请求为 `{"text":"我九点下课，帮我从北门取三个快递，别公开宿舍号","version":0}`。下面是**约定的测试样例**，并非实测响应。

```json
{
  "code": 200,
  "message": "ok",
  "traceId": "demo-001",
  "data": {
    "draftId": 17, "version": 1, "phase": "DRAFT", "mode": "rule",
    "fields": {
      "category": "ERRAND", "subType": "EXPRESS", "expressStation": "北门",
      "packageCount": 3, "location": null, "deadline": null,
      "rewardFen": null, "hideDorm": true
    },
    "missing": ["location", "deadline", "rewardFen"],
    "card": {
      "schemaVersion": 1, "cardId": "d17-v1", "kind": "CLARIFY",
      "title": "你希望在哪里交接，最晚几点收到？",
      "editable": ["location", "deadline", "rewardFen", "packageCount"],
      "actions": ["PATCH", "DISCARD"]
    }
  }
}
```

后续请求示例为 `{"draftId":17,"version":1,"patch":{"packageCount":2,"rewardFen":1000}}`。只改为两件、十元，北门和隐私要求保留。PATCH 在客户端转为 turn 请求。用户清空必填项时返回 DRAFT。没有明确截止时间就继续追问。

任务快照沿用 version、phase、fields、card，另含 taskId、title、orderId（未建单为 null）、role（PUBLISHER、HELPER、VIEWER）、candidates（元素含 helperId、nickname）、invitationId 和 selectedHelperId（不适用为 null）。只向对应角色返回必要信息，未获授权的列表为空。卡片 kind 只允许 CLARIFY、PUBLISH_PREVIEW、CANDIDATES、ORDER_PREVIEW、PROGRESS。卡片标明可编辑字段和可用动作，实际值统一取自 fields。handoff、聊天和评价走专用接口，不由模型发起。

错误示例为 `{"code":409,"message":"任务已更新","reason":"STALE_VERSION","traceId":"demo-002","data":null}`。400 提示修正，401 清除登录态，403 禁止访问，404 提示资源不存在，409 重新获取当前快照并要求重新确认，429 等待后再试，503 保留草稿。发生超时先查结果，不重复创建。

SSE 每条消息以空行结束，事件 id 为按账号单调递增的十进制字符串。示例：

```text
id: 42
event: task.changed
data: {"taskId":81,"version":4}

```

另支持 message.created（taskId、messageId）与 sync.reset（重新加载本人任务及当前会话）。客户端忽略重复 id，缺口或游标过期时重新拉取，成功应用后才推进游标。事件不携带私密字段。AI 回复流与业务事件分开，首周先用 turn 返回完整合法卡片，业务同步必须单独验证。

### D2 草稿联调

携带 Bearer 和 POST 专用 Idempotency-Key（1–128 位字母数字及 . _ : -）。首轮 version=0 可用 text 或 patch，后续传已返回的 draftId、version。相同键及内容重放首次结果，新修改换键。跨账号 403，旧版本或键冲突 409。见 [撤回金额](examples/turn.json)。

patch 允许 category=ERRAND、subType=EXPRESS、expressStation、packageCount、location、deadline、rewardFen、hideDorm、title，null 撤回。手动填写首轮可用 subType 明确代取。deadline 带时区，未来一年内，件数 1–999，金额 1–99999999 分。fields.title 为可编辑标题。missing 和 conflicts 指示待补充或确认项。mode 为 rule、cloud 或 local（本机 QLoRA），手填仍用 rule。见[本地模式样例](examples/local.json)。本地异常只回退规则，fallbackReason 非空表示已降级。D2 仅保存草稿，卡片 PUBLISH 和 DISCARD 留待后续动作接口。禁止提交取件码、联系方式和具体门牌。

### D3 确认发布
[请求](examples/publish.json) POST /api/v1/drafts/:id/actions，沿用认证和幂等头。PUBLISH 返回 [OPEN](examples/OPEN.json)，发布卡提供 INVITE 和 CANCEL。DISCARD 返回 draftId、version、phase=CANCELLED。已发布草稿回读返回 OPEN 任务，已放弃回读返回取消结果。旧卡或已结束返回 409，缺项或时间失效返回 400，非本人返回 403。同一动作重试沿用原键。

### D4 协作
新流程任务支持详情、邀请、申请、响应、预览、返回、确认、建单前取消和私密交接。[动作请求](examples/actions.json) 中的编号和版本仅示意，每次使用最新卡片。仅 P 可见候选。OPEN 可申请，CHOOSING 只选择已响应者，PREVIEW 时只允许返回或确认。交接仅限测试，POST 带独立幂等键，GET 仅当前订单接单人可读。消息与履约待后续接入。

### D5 消息和事件
消息按任务隔离，仅 ACCEPTED、IN_PROGRESS、PENDING_CONFIRM 的实际订单双方可用。正文去首尾空白后 1–500 字符，拒绝敏感信息。POST 使用幂等键，消息不改变任务版本。时间为 UTC。
事件 ID 是十进制字符串，按账号保存，切换账号关闭旧流并移除旧游标。首次连接、跨账号、超过最近 256 条补放窗口或游标无效时，收到 sync.reset 后重新读取 mine 和当前会话，再保存该 id。每 15 秒发送注释心跳。事件只作刷新提示。见[示例](examples/events.txt)。

### D6 履约与评价
沿用任务动作接口。ACCEPTED 只向实际 H 提供 FINISH，PENDING_CONFIRM 只向 P 提供 CONFIRM_DONE。使用当前卡片、版本与幂等键，见[完成请求](examples/finish.json)。新流程订单禁止旧 complete 入口。COMPLETED 后 POST /api/reviews，成功 HTTP 201，旧接口响应 code 为 200。重复评价 409。

## 本地模型公共词表

[公共地标与脱敏样例](model-public-words.json) 仅约束后端到模型的输入。当前轮和旧草稿地点使用同一版本。未配置时本地使用 public-v1，双方通过兼容测试后显式启用 public-v2。只允许清单中的字面词，保留原有非地点词与数量规则。未知内容脱敏，敏感请求先拒绝。版本不写入推理请求，不改变客户端协议、输出证据或授权。
