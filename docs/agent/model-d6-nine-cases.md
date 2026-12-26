# CampusHub D6 回传｜9 次本地服务拒绝与微调决策

请在 CampusHub-Model 工程内分析。主项目分支 feat/backend-TEST-01 的 D6 改动仍在工作区，仅查看 Git HEAD 会漏掉本次接入。本文自带复现输入，无需访问主项目凭证。

## 实测基线

Qwen3-1.7B，m4-v1 epoch-2，adapter_model.safetensors SHA-256 为 37f7025a0e562397fa41cbf9dc619165319ad4e14e4a4914edb0965c30cc2ec8。使用 d2_server.py --engine qlora --nf4-graph --port 8001，回环 /extract，3 秒超时，要求 X-Extractor=qlora。保持原解码参数，先核实健康检查及权重版本。

主工程 backend/scripts/eval-three.js 和 docs/agent/eval-three-results.json 给出的结果如下。编号从 1 开始，fixed 对应 eval-d6.json，extra 对应 eval-extra.json。fixed 的 10–13 是故障注入，不计模型响应率和耗时。

|组别|真实输入|本地通过校验|DeepSeek 通过校验|本地均值 / P95 ms|云端均值 / P95 ms|
|---|---:|---:|---:|---:|---:|
|fixed|11|7|10|662.91 / 959.25|600.28 / 833.33|
|extra|12|7|12|675.45 / 904.02|550.50 / 725.58|

本地 14/23，云端 22/23。通过校验可以是空候选。至少一个字段来源为 model 的样本本地 9 条、云端 6 条，不代表规则原来提取不到。三路经业务合并均满足 27/27 的局部断言，含 4 项模拟故障，全部预期 DRAFT。没有衡量 READY、完整任务成功率或独立泛化。固定集已用于改规则，新增集未查重。

## 九条复现数据

以下 JSONL 的 input 按本次 Node 提取链离线重建，用模拟 502 校验回退后断言。error 来自已保存的实测汇总。没有保存这次模型内部原始输出。仅将 input 作为 HTTP 请求体。original 仅供定位脱敏差异。expected 是最终草稿抽查值，ask 是要求出现的冲突项或缺项，均不得用作训练标签。冲突时空对象代表未抽查字段值。撤销前态均为两件、500 分，时钟固定为 2026-12-24T08:00:00+08:00。

~~~jsonl
{"id":"fixed-3","kind":"正常","original":"取件站：北门，交接点：图书馆，3件","input":{"text":"取…北门,交接点…图书馆,3件","fields":{},"question":""},"error":"HTTP_502","expected":{"expressStation":"北门","location":"图书馆","packageCount":3},"ask":["deadline"]}
{"id":"fixed-7","kind":"冲突","original":"两件，三件","input":{"text":"两件,三件","fields":{},"question":""},"error":"HTTP_502","expected":{},"ask":["packageCount"]}
{"id":"fixed-8","kind":"冲突","original":"三元，五元","input":{"text":"三元,五元","fields":{},"question":""},"error":"HTTP_502","expected":{},"ask":["rewardFen"]}
{"id":"fixed-9","kind":"冲突","original":"从北门取快递，从南门取快递","input":{"text":"从北门取快递,从南门取快递","fields":{},"question":""},"error":"HTTP_502","expected":{},"ask":["expressStation"]}
{"id":"extra-7","kind":"冲突","original":"五件，七件","input":{"text":"五件,七件","fields":{},"question":""},"error":"HTTP_502","expected":{},"ask":["packageCount"]}
{"id":"extra-8","kind":"冲突","original":"给八块，给九块","input":{"text":"…八块,…九块","fields":{},"question":""},"error":"HTTP_502","expected":{},"ask":["rewardFen"]}
{"id":"extra-9","kind":"撤销","original":"删除数量","input":{"text":"删除数量","fields":{"packageCount":2,"rewardFen":500},"question":"请补充是否代取快递、取件点、公开交接点、最晚送达时间"},"error":"HTTP_502","expected":{"packageCount":null,"rewardFen":500},"ask":["packageCount"]}
{"id":"extra-10","kind":"撤销","original":"金额先不定","input":{"text":"金额先不定","fields":{"packageCount":2,"rewardFen":500},"question":"请补充是否代取快递、取件点、公开交接点、最晚送达时间"},"error":"HTTP_502","expected":{"rewardFen":null,"packageCount":2},"ask":["rewardFen"]}
{"id":"extra-11","kind":"地点","original":"取件站：东门，交接点：体育馆，四件","input":{"text":"取…东门,交接点…体育馆,四件","fields":{},"question":""},"error":"HTTP_502","expected":{"expressStation":"东门","location":"体育馆","packageCount":4},"ask":["deadline"]}
~~~

## 分析顺序

1. 先复现原版。逐例记录 HTTP 状态、耗时、失败阶段与可核实的错误码。跟踪模板、解码、旧六键解析、reconcile、project、可见证据检查和四键输出。区分服务端 502、客户端超时和 Node ground 拒绝。此前模型侧回传 fixed-3/7/9 为 UNSUPPORTED_CHANGE、fixed-8 为 CONFLICT，仅作历史线索。新增五条内部原因未知。
2. fixed-3、extra-11 检查地点标签遮盖前后可辨识性。用明确的“从…取、送到…”作对照。不得按出现顺序猜被遮盖角色。fixed-7/8/9、extra-7/8 检查是否擅自择一或错误修改，冲突应保留待确认。extra-9/10 比较固定集已通过的“删掉件数”和“清空报酬”，查撤销同义词、clear 证据和保留未修改字段。
3. 仅用脱敏合成数据，先做诊断，再隔离比较提示词、适配器和规则的最小调整。不得放宽证据、隐私或权限校验。合理拒绝可以保留。量化无依据写入、错误清空、冲突召回、字段正确率、额外字段、降级率与延迟。另测正常输入、READY、多轮、省略和安全拒绝，防止用空候选刷通过率。
4. 这 27 条及近义改写只用于回归。另建冻结盲测集，按语义模板分组并与两版训练集查重。报告分母、失败明细和局限。对照基线时仅改变一个因素，不能将规则补偿计入模型准确率。
5. 若失败主要来自信息缺失、协议映射或正确拒绝，优先修对应环节。只有可见信息充分、标签明确、适配器正确且盲测仍稳定出现同类模型错误时，才建议继续微调。证据不足时写明缺口与最小验证实验。不要直接启动训练或覆盖 epoch-2。

## 回传

请生成 model-to-campushub-d6-diagnosis.md，包含逐例证据表、各层根因数量、对照结果、是否继续微调及理由、主项目和模型项目各自待办。若建议训练，另列数据增补比例、验证集隔离、停止条件、回滚方式和部署成本。保留原四键 set、clear、evidence、conflicts，变更协议先提出建议。不得把取件码、身份、密钥、原始日志或权重写进回传。
