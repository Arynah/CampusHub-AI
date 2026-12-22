# CampusHub AI 协作规则

先看 [开发工具与环境验收](docs/ENVIRONMENT.md)。两人使用 Git，A 配置 Node.js 和 MySQL，B 配置 DevEco Studio、API 26 SDK 与测试设备。

## 开始前

从本目录确定 Git 根。读取 README.md、docs/management/PROGRESS.md、BOARD.md 和当前角色的 A.md 或 B.md。执行 git status -sb、git branch --show-current、git log -3 --oneline。若工作区有别人的改动，保留它们，只暂存这次负责的路径。不按教师历史文档重新初始化项目。

先识别用户指定的角色、任务编号和验收条件。未指定角色时按改动目录确定责任，跨端任务先确定协议、再分别实现。每次只做一个可验证增量，实际完成代码与测试，不把计划当结果。

## 所有权

- A 维护 backend、model、infra、docs/agent。B 维护 harmony、docs/client。frontend 只对照，修改须说明理由。
- shared 的协议变更由 A 整理，B 检查样例和设备影响。先改 shared/contracts/v1/README.md 与样例，再动实现。新增不兼容变更另建版本。角色文档通过链接引用共享协议，导出文件不能作为唯一修改来源。
- 按 docs/management/GIT.md 使用 GitHub Issue 和 Pull Request。以 dev 为集成基线。功能分支按 feat/backend-任务、feat/agent-任务、feat/model-任务、feat/harmony-任务、feat/renderer-任务命名。先核对实际分支，避免切走未提交工作。未经明确授权不推送、不合并、不发布、不修改远端或他人分支。

## 业务红线

服务端从认证上下文取得身份。模型只给候选，卡片只允许白名单。发布和最终建单必须分别确认。事务内校验角色、版本、状态、幂等键，响应、预览、撤销预览均不建单。取件码不进模型、公共响应、通知或日志。不得把旧接单 API 用作新流程的响应按钮。

不在旧库执行初始化 SQL。检查数据库名称与实际连接。测试操作限专用测试库；不得清理现有业务数据。忽略本地 .env、签名、训练集和权重。只用脱敏样例，禁止输出密钥或上传真实隐私数据。保留教师来源和历史材料，不虚构用户访谈或实测结果。

## 完成条件

执行 python scripts/check.py；后端变更运行相关 Jest 测试及完整单测，鸿蒙改动至少构建并注明是否实机验证，前端改动运行 npm run build。对照 docs/management/ACCEPTANCE.md 列出命中的 T 编号。失败先复现，区分历史失败和新回归；不可删测试或跳过失败来伪造通过。

在任务记录或 PR 中写清变更路径、验证命令、通过和失败数、风险、复现方法、接口变化和下一个阻塞项。只更新自己负责的任务行。被外部凭证或设备阻塞时继续可独立验证的部分。
