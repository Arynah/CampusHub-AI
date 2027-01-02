# CampusHub AI 第七天交付与演示

## 版本和边界

基线 dev dddef6a，包含 [A 的 REL-01](../agent/day7.md)。后端目录树 f4d908a3a5a0c6b59ebab1a7ddba340018bc18c3，v1 契约目录树 0e7eacd562dbd8d129859b20d6fd2f8e9fa884d3。前六天客户端重放到 81117f5，第七天代码 593b551。仅使用 rule 模式，不改内置 API、模型配置或后端。演示均为虚构账户。

**证据分两组。** [29 秒操作视频](evidence/REL-02/phone.mp4)由 Mate 90 Pro 模拟器连续截屏加速编码，展示同一设备内模拟角色切换、申请、建单和评分，拍摄于最后一处表单修正前。下方任务 12 的截图来自最终包与真实本地 HTTP、SSE 和独立 MySQL 测试库，发布人用鸿蒙模拟器，接单人用 HTTP 驱动。未做两台真机互测。

## 从干净目录复现

1. 取本分支完整代码。使用 Windows、Node 24、DevEco Studio API 26，后端目录执行 npm ci --ignore-scripts --no-audit --no-fund。保留 shared/contracts/v1/model-public-words.json。此次从 git archive 导出，Windows tar 对部分中文历史文件报错，已逐文件比对 backend、infra、shared、harmony 受控源文件与实测副本哈希一致。正式复现建议直接 git clone。
2. 参照 [独立 MySQL 说明](../../infra/README.md)。本轮用 MySQL 8.0 新建仅监听 127.0.0.1:33106 的项目实例，未连接旧库。首次在仓库根运行下列命令。已有实例跳过初始化，用项目脚本启动并迁移。冒烟测试写入虚构任务、订单和信用记录，仅限专用测试库，3100 需空闲。

```powershell
./infra/mysql.ps1 -Initialize -MySQLHome 'C:\Program Files\MySQL\MySQL Server 8.0'
Push-Location backend
node scripts/database.js init
node scripts/smoke.js
npm test -- --runInBand
node scripts/d2-smoke.js
node scripts/d3-smoke.js
node scripts/d4-smoke.js
node --import ./scripts/d7-client.mjs scripts/d5-smoke.js
node --import ./scripts/d7-client.mjs scripts/d6-smoke.js
Pop-Location
node --test harmony/tests/*.test.mjs harmony/tests/agent-contract.mjs
$env:CAMPUS_REL_TEST='1'
node harmony/tests/release.mjs
```

3. 通过 DevEco 打开 harmony，配置 SDK 与自带 Node，使用 ohpm install 和 hvigorw assembleHap --no-daemon。实测由 Hvigor 完成构建。产物 harmony/entry/build/default/outputs/default/entry-default-unsigned.hap，SHA-256 为 a03eb6eb3d426516cf67ba6b6eb4c52de8e80aa3fde0836dcab78107db09653c。模拟器可安装未签名包，真机应使用本人调试签名。不要提交环境文件、私钥或安装凭证。
4. 在 backend 执行 npm run start:test。按 [HDC 说明](../management/B.md) 映射 tcp:13100 至 tcp:3100。应用选 v1 服务，使用本地 .env.smoke 对应的虚构账号。退出模拟数据模式后再联测。完成后停止测试服务，在 backend 运行 node scripts/database.js stop。

## 操作与追溯矩阵

页面路径为登录 → [广场](evidence/REL-02/plaza.jpeg) → 助手 → [协作](evidence/REL-02/sync.jpeg) → 订单会话 → 评价。以下组件位于 harmony/entry/src/main/ets 下。测试与数据只对应这次运行，重跑编号会变化。

| 需求与验收 | 页面、代码和动作 | 实测结果 |
|---|---|---|
| R01–R04 / T01 | pages/Assistant.ets、services/Draft.ts，文本与表单共享版本 | [草稿 13](evidence/REL-02/freeform.jpeg) 识别两件、九元、明天 17 点。改口后保留地点，件数变三。traceId c3d49215-63b8-4cd1-a8e0-9da40c80d5f8 |
| R04 / T02 | DRAFT 冲突仅 PATCH，READY 才允许 PUBLISH | [逐项确认](evidence/REL-02/conflict.jpeg) 后[恢复预览](evidence/REL-02/restored.jpeg)，仍须主动发布。旧卡在 HTTP 测试返回 409。冲突 traceId d640c84e-13fa-4e01-baab-bda8ae58704f |
| R05 / T03 | Assistant、Intent 和 release.mjs | [主动发布任务 12](evidence/REL-02/published.jpeg)。脚本复用请求键得到同一任务，重复请求未增加订单 |
| R06–R10 / T04 | pages/WorkflowPanel.ets、services/Workflow.ts | [收到申请](evidence/REL-02/applied.jpeg) → [候选预览](evidence/REL-02/preview.jpeg) → 确认后订单 7。邀请、返回重选、拒绝和取消另由 D4 脚本与客户端测试覆盖 |
| R05 / T05 | workflow.test.mjs、A 的 d4/d5/d6-smoke | 跨账号读写、旧入口及完结后交接码权限由接口用例验证。后续已补独立交接页，见下方补测 |
| R11–R12 / T06 | services/LiveConnection.ets、Events.ts、pages/Chat.ets | [后台恢复](evidence/REL-02/resume.jpeg) 后无手动刷新，重复发两次同键，均返回消息 5，只显示一次。D5 探针验证重放、重置、账号隔离；双真机物理断网未测 |
| R01–R05 / T07 | Assistant、agent-contract.mjs | D2 断服回退、冲突卡保护通过。未接入内置模型，真实模型临场表现未验收 |
| R13–R14 / T08 | WorkflowPanel、CampusApi.review | FINISH → CONFIRM_DONE → [双方评价](evidence/REL-02/final.jpeg)，库查任务 12 对应订单 7 一笔、评价两条。[重新登录后的已完成订单](evidence/REL-02/detail.jpeg)在原版仍可见评分表，提交时[返回已评价提示](evidence/REL-02/duplicate.jpeg)，未重复写入 |

## 联测结果与问题

- 后端 Jest 222/222，客户端及跨端 38/38。D1–D6 脚本全部退出 0。D3 故意制造异常检验回滚。D5 34 个请求和 D6 33 个请求通过，A 的客户端探针共读取 21 张卡、5 组会话和 7 个事件。
- 新增 harmony/tests/release.mjs 使用前端校验、动作及评价函数访问真实服务。账号 1 发布、2 申请，再交换角色。两轮的任务和订单分别为 10/5、11/6。执行前后任务 7→9、订单 4→6、评价 2→6。第二轮发布 traceId 39bbcb93-6f28-441b-940f-9cd78488d68d。脚本使用固定输入和结构化补全，不计为开放话术盲测。
- 手机端另用自由输入“想请人去北门驿站取两件快递，送到图书馆门口，报酬九元，明天下午五点前送到”。改口“交接点先等等，改成三件”。首次回填误触编辑标记，已修复并重装。最终无需撤销编辑即可确认原交接点，traceId 7307d327-0dbf-4827-a055-b6e32d2585b8。未开展真人随机话术盲测。
- 采纳 AI 提议的显式字段确认。旧值保留时简单差分发不出 PATCH，自动清除冲突又会替用户做决定。现在只确认点选字段，另有改动需先处理。回归见 agent-contract.mjs 最后一项。
- 教师基础、迁移与新增分开记录。教师版保留账号、任务、订单及评价基础；A 负责服务、契约、规则与事务。B 用 ArkTS 迁移登录、广场与任务流程，新增卡片、双角色、同步、评价和证据。原提交 1e4005a、03dab05、c656fd4、5ffead6、f4a7530、7d3130c；本分支以 git log --oneline dddef6a..HEAD 为准。
- [设备矩阵](TEST-02.md)和[用户测试与评审工作表](TEST-02-research.md)沿用第六天记录。平板镜像、真机、真人观察、跨组评审及真实模型盲测仍待完成，不能据此宣称全部验收通过。

## 交接与重新登录补测

以下结果更新了原版 T05、T08。后端与接口保持原样。最终未签名 HAP 的 SHA-256 为 7d3faf2afe2292648729f8008c41b5525ff1daf8d5b9f9ef21f7419d38aa4205。

- 在真实登录模式打开协作 → 已建单且履约中的任务 → 私密交接。[发布人](evidence/handoff/share.jpeg)单独输入虚构码并分享，[已选接单人](evidence/handoff/read.jpeg)主动查看，15 秒后隐藏，可提前隐藏。返回、切后台或订单阶段改变时关闭页面。页面不把取件码写入聊天、日志或本地存储。只在受控测试环境使用，勿填真实码。
- 订单完成后，客户端按登录账号分页查询 GET /api/orders/pending-review。[待评价](evidence/handoff/pending.jpeg)才展示表单，[已评价](evidence/handoff/reviewed.jpeg)不再显示提交按钮。查询失败显示重试入口。提交时仍处理 HTTP 409。
- Mate 90 Pro 使用备用端口 13101 转发至 3100。修复登录后地址回退问题。任务 13、订单 8 的分享由模拟器发起，HTTP 核对虚构码一致。切换账号重装后验证接单人查看、自动隐藏、提交完成后入口关闭，发布方通过 HTTP 确认，接单端可提交评价。任务 17、订单 12 在新会话下直接显示已评价。截图未包含明码。
- 客户端与跨端测试 40/40。release.mjs 增加未分享、越权、同键重放、替换、状态变更后拒绝和重新登录查询。调试时先修复测试脚本 GET 请求体与冗余登录导致的限流问题，最终在隔离库两轮交换角色新增 2 个任务、2 笔订单、4 条评价。未执行双真机测试。
