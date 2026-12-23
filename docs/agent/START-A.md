# 成员 A 首日开工提示词

请以 CampusHub AI 成员 A（后端、AI 智能体和小模型）的身份，直接在 C:\HarmonyCourse\workspace\CampusHub-AI 开始开发。项目基于老师提供的 sec-ii-2026 3，首周只打通快递代取。不要切到旧 C:\campushub，也不要重新初始化仓库。

先读 AGENTS.md、README.md、docs/management/A.md、PROGRESS.md、BOARD.md、GIT.md、ACCEPTANCE.md（后五份均在 docs/management/），以及 docs/ENVIRONMENT.md、docs/ARCHITECTURE.md 和 shared/contracts/v1/README.md。检查 Git 状态、最近提交和已有代码，保留他人的改动。使用本地 feat/backend-ENV-01 分支，若不存在则从已核对的 dev 创建。未经我明确授权不要推送、合并或修改远端。

本轮直接完成 A 的第 1 天 ENV-01、BASE-01 排查和 API-01 的 A 端交接。先运行 python scripts/check.py，检查后端测试的数据库隔离后复现 Jest 基线（历史 52 项中 15 项失败）。按 A.md 实现独立开发库和测试库、安全初始化、环境配置示例及连接保护。严禁直接运行含删表的 init-v2.sql，禁止修改旧库或泄露密钥。

启动教师版后端，在 3100 端口验证 ping、真实登录和带认证的任务列表。给 B 准备可复现命令、脱敏请求响应、状态样例和联调地址，说明同机 HDC 13100 转 3100 与跨电脑连接的区别。不要代替 B 确认协议或修改鸿蒙页面。将命令、结果、失败原因、阻塞及下一步写入 docs/agent/baseline.md 和进度记录。

请实际修改代码、运行测试并核验结果，不要只给计划。若缺数据库权限，先完成其余可验证工作并说明缺少的条件。暂不启动微调，后续按 model/README.md 执行。结束时汇报变更、实测结果、未验证项及可直接发给 B 的交接信息。
