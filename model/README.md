# A 的小模型实验

MODEL-01 在 shared/contracts/v1 字段冻结后准备脱敏数据。按原始场景分训练、验证和独立测试，再生成改写。模型只输出候选补丁，不能产生授权、用户身份或订单。

MODEL-02 选 Qwen3-1.7B 和 QLoRA 作为候选，configs 保留参数，training 放训练代码，inference 提供本地适配器。MODEL-03 在 evaluation 用同一测试集对比规则、云端、未调与微调模型，记录字段 F1、误发布、延迟和资源。

训练与推理暂未实现。datasets 和 outputs 本地存储，原始数据、模型权重、取件码和令牌不得提交。

## 早期训练需求

[小模型训练需求原件](../docs/agent/model-requirements-v1.docx) 保留了早期场景、字段抽取、隐私与评测思路。文中的上学期项目背景已过时。当前采用教师版 sec-ii-2026 3，以 [A 工作说明书](../docs/management/A.md) 和 [v1 契约](../shared/contracts/v1/README.md) 为准。先打通快递代取，再开展 MODEL-01 至 MODEL-03。
