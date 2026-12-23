# CampusHub AI 持续集成

现行配置在 [.github/workflows/ci.yml](../../.github/workflows/ci.yml)。教师原版仅供追溯，见 [历史资料](../source/teacher-history/README.md)。

推送 main 或 dev、向两者提交或更新 PR 时运行全套检查，包括仅修改文档的提交，避免共享协议变更漏测。也支持手动运行。三个任务各自运行在 Ubuntu 上，仅授予仓库内容读取权限。

| Actions 任务 | 执行内容 | 通过标准 |
|---|---|---|
| contract | Python 3.12 执行 scripts/check.py 和 scripts/export-tasks.py | 框架、链接、契约样例、T01–T08 编号检查成功并上传 assignments |
| backend | Node 24 按锁文件安装，执行 npm test -- --runInBand | Jest 全部通过，失败保留红灯 |
| frontend | Node 24 按锁文件安装，执行 npm run build | 构建成功并上传 frontend/dist 到 frontend-dist |

两个产物均保留 7 天。在 Actions 选择对应提交查看具体步骤和产物。后端当前没有 lint 脚本。原有 BASE-01 见[进度](../management/PROGRESS.md)，由 A 复现并修复。Web 包只供参考。鸿蒙构建、真机、数据库与模型联调由团队另行验收。未配置自动部署或签名。

本地复现命令和合并流程见[协作手册](../management/GIT.md)。
