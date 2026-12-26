# CampusHub AI 后端

已有 D1 实例先运行 `npm run db:migrate`，见 [D2 Agent 与草稿联调](../docs/agent/day2.md)。

首次准备见 [MySQL 和本地配置](../infra/README.md)。已有本地库时直接运行 `npm start`（开发库）或 `npm run start:test`（测试库）。仅监听 127.0.0.1:3100，两者互斥。

- `npm test -- --runInBand` 跑离线单测。
- `npm run smoke` 独占 3100，在专用测试库跑真实接口并保留联调数据。
- [B 的联调步骤](../docs/agent/day1.md) · [基线与实测记录](../docs/agent/baseline.md)

本地 QLoRA 使用 MODEL_MODE=local，启动与三路评测见[联调说明](../docs/agent/day6-local.md)。
