# 项目进度与接管基线

D2 成员 A 后端自测通过，待 UI-01 联调。教师版标签 teacher-baseline，团队起点标签 team-start。下表为本机接管时的检查结果。

| 组件 | 结果 | 后续 |
|---|---|---|
| 教师版 | 149 个文件导入，排除原 .git 和 macOS 元数据 | 保留教师材料，远端设私有 |
| Node 后端 | npm ci 成功，Jest 4 套中 4 套有失败，52 项中 37 通过、15 失败 | A 逐条判定业务缺陷或测试漂移 |
| Vue | npm run build 成功，有大包提示 | 保留参考 |
| ArkTS | API 26 本机构建成功，未签名 | B 接入新协议并实机验证 |
| 真实新库、AI、SSE、双端 | 未执行 | 见看板 D1–D6 |

### 2026-12-22 · A · feat/agent-AI-01

AI-01、AI-02 基于 825e4b1。真实 DeepSeek 两轮、规则降级、草稿跨进程恢复、账号隔离和幂等并发通过。npm test -- --runInBand 110 通过、0 失败。npm run smoke:d2 与附加 -- --cloud 各 19 次检查通过，正式任务和订单增量均为 0。T01、T07 后端通过，待双方真实联调 UI-01。下一步 BIZ-01。见 [接口和测试证据](../agent/day2.md)。

### 2026-12-21 · A · feat/backend-ENV-01

- ENV-01 待联调。独立 MySQL 33106、开发和测试库、3100 回环监听、真实登录和鉴权列表均已验证。测试库保留 P/H/X 和一条 OPEN 任务，复跑 18 次 HTTP 请求均符合预期，写入回滚验证通过。[操作与样例](../agent/day1.md)
- BASE-01 本地修复。原 15 项失败已逐项定位，按现行账号能力迁移 6 项。backend 中 npm test -- --runInBand 为 68 通过、0 失败。[测试记录与风险](../agent/baseline.md)
- API-01 等 B 核对 public/mine、401、样例与设备映射。T05 部分覆盖，无完整 T 项结论。下一步 AI-01、AI-02。

### BASE-01 后端原有失败（接管时）

- auth 4 项和 user 2 项调用 verifySchoolIdentity、resetPassword、verifyIdentity 等缺失方法。先核对现行需求，再迁移旧测试或恢复能力。
- user 另 3 项注册样例缺性别等，task 3 项包含缺取货点和模拟返回顺序不匹配，order 3 项的事务模拟缺 cnt 或返回结构错误。先固化原结果，再补充有效夹具与失败路径，不跳过测试。
- 上述为历史结果，本次未运行远端 GitHub Actions。依赖安装另提示旧版 Multer 等需评估，部署前单独安排升级与回归。

### 更新格式

任务号、负责人、分支或 PR、状态、验证命令与结果、阻塞、下一步。仅在已有证据时标为完成。
