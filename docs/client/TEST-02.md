# 第六天 TEST-02 客户端验收

基于 origin/dev 5fb9c2b。该版本已包含后端 TEST-01，缺少 B 端前五天改动，功能分支重放了原五个提交。未合并分支。

## 复现

在 DevEco Studio 打开 harmony，使用 API 26、ohpm install 和 hvigorw assembleHap --no-daemon。构建的是未签名 HAP。手机模拟器使用 HDC 传输并核对 SHA-256 后用 bm install 安装。仓库根目录用 Node 24 运行 node --test harmony/tests/*.test.mjs harmony/tests/agent-contract.mjs，37 项通过。backend 下运行 npm test -- --runInBand tests/workflow.test.js tests/services/order.service.test.js，26 项通过。scripts/check.py 通过。

页面路径为登录 → 预览模拟数据 → 协作 → 切接单人申请 → 发布人选择并建单 → 接单人提交完成 → 发布人确认 → 双方分别评价。个人 → 离线帮助可查看重连与手填流程。

| 状态 | 操作与限制 | 证据 |
|---|---|---|
| ACCEPTED | 实际接单人 FINISH，发布人不能代交 | workflow.test.mjs |
| PENDING_CONFIRM | 仅发布人 CONFIRM_DONE，隐藏评价入口 | [等待确认](evidence/TEST-02/pending.jpeg) |
| COMPLETED | 停止读取聊天，不展示交接码，双方各自评分 | [评分入口](evidence/TEST-02/completed.jpeg)、[四项评分](evidence/TEST-02/scores.jpeg) |
| 已评价 | 当前会话按用户和订单锁定，重新登录后的重复提交由服务端 409 拦截 | [发布人](evidence/TEST-02/publisher.jpeg)、[接单人](evidence/TEST-02/helper.jpeg) |

正式模式使用当前版本、卡片编号和幂等键。POST /api/reviews 提交总体、准时、沟通、完成度和选填文本。接收 HTTP 201 和业务码 200。不会自动重复提交。客户端未实现独立交接码读写页面，结束后禁止读取的服务端证据见 [A 的 T08 记录](../agent/day6.md)，本轮未复跑数据库冒烟。

## 设备与缺陷

- Mate 90 Pro 模拟器单栏，模拟订单 901 从 v5 到 v6。完成前无评分入口，双方分别提交成功，切换后四项均为零。另见[离线帮助页面](evidence/TEST-02/help.jpeg)。未录制连续视频。
- MatePad Pro 13 缺 tablet_x86 镜像，无法启动。宽度达到 720 vp 切换为列表与详情双栏，复用原组件状态。待测窗口缩放时选中任务、未提交文本和评分是否保留。
- 真机、双账号 HTTP 联调、真实重复评价、冷启动 Want、后台切换、深浅色、长标题、大字、键盘遮挡、焦点与读屏均待测。Want 只读取正整数 taskId，需登录后经任务详情授权。同步面板只显示状态、时间及事件编号。
- 回归风险：完成后消息权限关闭，继续读取消息可导致任务被误清。WorkflowPanel.readable 限定会话阶段。正式环境复测时确认完成后仍能看到订单和评价。
- 采纳禁用旧卡的建议。旧版本可能指向已更换的接单人，不能在冲突后自动确认。WorkflowPanel.run 在 409 后回读，workflow.test.mjs 覆盖返回重选和重复确认。

[用户测试与跨组评审工作表](TEST-02-research.md) 尚无真人结果。
