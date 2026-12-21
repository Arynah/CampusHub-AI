# B 的设备入口

先看 [开发工具与环境验收](../docs/ENVIRONMENT.md)。两人使用 Git，A 配置 Node.js 和 MySQL，B 配置 DevEco Studio、API 26 SDK 与测试设备。

这是本组 P0 原生工程的源码副本。DevEco Studio 打开本目录，SDK 26.0.0，包名 com.campushub.ai。代码仍访问旧 13000 的 /api/campus/status 与 /api/campus/ask，不能据此宣称接通教师版。测试机已有同包名应用时先确认数据影响。

先在本目录执行 ohpm install，再执行 hvigorw assembleHap --no-daemon。模拟器可用未签名包，真机要个人签名。迁移任务是抽取网络层、新增登录、使用新端口和新的授权接口，不能只换端口。参见 [B 说明](../docs/management/B.md)。
