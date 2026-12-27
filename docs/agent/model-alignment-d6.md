# CampusHub 小模型对齐单 · D6

适用于独立训练项目。主项目的 D6 履约不依赖本地模型。沿用 D2 提取协议，无需为了 FINISH、CONFIRM_DONE、评价或 SSE 扩展模型输出。

## 输入与标注

以 backend/src/agent/extractor.js 的 safeText、ground 和 provider.js 的 propose 为准。仅输入 text、fields、question。训练和评测使用 NFKC 后白名单保留的本轮文本，已有字段只传五项中的已知值。遮盖片段不可猜测。手填 patch 不走模型。

只生成一个含 set、clear、evidence、conflicts 的 JSON 对象。允许 expressStation、location、packageCount（1–999 整数）、rewardFen（正整数分，至 99999999）、deadline（本轮时间短语原文）。每个修改或撤销都附本轮逐字证据，冲突留给追问，禁止输出身份、动作、状态、卡片和权限。取件码、门牌、真实个人信息、业务聊天不得进入训练或日志。

输入示例
```json
{"text":"改成两件","fields":{"packageCount":3},"question":"请补充公开交接点"}
```
输出示例
```json
{"set":{"packageCount":2},"clear":[],"evidence":{"packageCount":"两件"},"conflicts":[]}
```

## 需要训练项目回传

1. 基座与适配器版本、模板、是否关闭思考、推理入口、超时及一对脱敏请求响应。不要交付密钥或权重到本仓库。
2. 确认“删掉件数”“从三件改成两件”、半角与全角标点、多个地点和冲突值均有覆盖。D6 新增的是本地规则对取件站标签及冒号的支持，safeText 仍会遮盖部分标签。不要令模型根据省略号恢复原文。
3. [固定样本](eval-d6.json) 仅用作回归，禁止混入训练集。数组依次为类型、原始文本、最终草稿抽查字段、应追问的字段、可选模拟输出。撤销场景前态见 backend/scripts/eval-d6.js。期望值是后端合并后的结果，不能直接作为模型标签。第三条已用于修规则，不作为独立泛化成绩。
4. 先在独立项目输出 11 条正常推理的脱敏候选、解析率、延迟和失败类型。其余 4 条由后端注入故障。后续另用未见样本比较规则、云端和本地模型。已接入本地推理，见[实测报告](day6-local.md)。
