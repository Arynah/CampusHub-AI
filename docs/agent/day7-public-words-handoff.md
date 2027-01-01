# CampusHub-AI → CampusHub-Model ｜ D7 第二轮兼容性复核

主项目 C:/HarmonyCourse/workspace/CampusHub-AI，feat/backend-REL-01，使用未提交工作区文件。模型仍为 m4-v1 epoch-2。本轮只做兼容和复测，不训练，不改主工程、不上传数据。

## 校验输入

LF 文件 SHA-256

- backend/src/agent/extractor.js B5B4BE5A0EE74F92168FC930B01A2F812F2E69F881F2E3ABED22E4CC88B856BC
- backend/src/agent/policy.js 5CD09BD8768BD56BE6FED49F7C19C40755B0B5F9EAB73CA447E7F6B50BDD3EA7
- [shared/contracts/v1/model-public-words.json](../../shared/contracts/v1/model-public-words.json) 23016AE40B166866540E224A82EAF2B7F4654A40FD72B00411A3B32FBFDB5975

保留旧 day7.py、day7_compat.py、day7_audit.py 和冻结响应，新建独立入口。若复制 JS 到隔离目录，保留 backend/src/agent 与 shared/contracts/v1 的相对目录。真实输入以 extract 调用 propose 的入参为准，不能只调用默认 safeText(text)，后者默认扩展版。后端没有新增 HTTP 字段。

## 两端协议

1. 未配置 LOCAL_PUBLIC_WORDS 时，local 使用 public-v1。旧版 safe_span 已实测通过 13 个基础词及 4 个 legacy 样例。未知版本按基础版处理。当前轮文本与旧草稿字符串同时脱敏。云端仍沿用扩展词表。输入版本号与权重版本相互独立。
2. 模型项目读取词表并在自己的项目保存带版本和摘要的副本。先检验旧版，再在适配器 SAFE 输入校验中加入 add 的五个字面量，保留原基础词、数量、问题、隐私及证据限制。不要扩大输出地点权限或放行任意原文。逐一验证 JSON 中的 examples、reject、旧草稿和当前轮；敏感内容先由主工程拒绝，模型侧也测试直接传入敏感内容会拒绝。
3. 在隔离复测进程中显式设置 LOCAL_PUBLIC_WORDS=public-v2。先验证输入兼容才考虑启用，不修改主工程 .env。回退时取消该变量并重启后端。
4. 复用旧参考、北京时间 2026-12-24 08:00 和原评分。先核对规则，再对比默认 local 和适配器扩展后的 local。只有输入、版本、权重、推理与校验配置一致才回放；历史 422 不得用于验证更新后的适配器。变更输入按原温控要求实发，实发和回放分列，不具备条件则标未测。保留原始记录，禁止用百题及近义变体训练。

## 主项目实测与交付要求

本轮只测规则，未运行模型推理。上轮→本轮整题 23→25/100，字段 371→380/500，追问 42→43/100，错误预览 14→12，漏预览 24→25，疑似误写字段 49→40，预检拒绝仍为 4。对最初冻结规则 21/100 而言新增通过 4、回退 0。请另做与上一轮 23/100 的逐题差异，尤其定位新增漏预览。已看过的题仅作回归。

自造用例已通过：删除原先填写的取件处只清取件点；取货点有两个说法时保留件数并追问；原金额 800 分减三元得到 500；六块半得到 650。已增加刻钟、保留原日期、时间冲突和单价保护。剩余风险包括复杂语句、地点证据丢失和多个金额的作用范围。未做任意地址还原。

返回 model-to-campushub-day7-compat-review.md。列出两版的 422、502、候选接纳、证据拒绝、模型独有增退、错误预览、错误清空、误写及脱敏损失。明确是否建议启用 public-v2。只传汇总、匿名编号和合成复现，不传题面、响应或权重。
