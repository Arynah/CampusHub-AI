# CampusHub AI 两人 Git 操作手册

先看 [开发工具与环境验收](../ENVIRONMENT.md)。两人使用 Git，A 配置 Node.js 和 MySQL，B 配置 DevEco Studio、API 26 SDK 与测试设备。

本机仓库为 C:\HarmonyCourse\workspace\CampusHub-AI。已执行 git init、导入、提交、建分支和标签。**不要再运行 git init、复制旧 .git 或把压缩包提交给服务器。** 仓库尚未关联远端。示例使用 PowerShell，每一步成功再继续。

## 1. A 负责首次发布

1. 在学校 GitLab 创建一个有权限的**空白私有项目**，例如 campushub-ai。确认课程材料允许共享的范围。不要勾选初始化 README、许可证或 .gitignore，不要覆盖上学期已有仓库。添加 B 为 Developer。A 保留合并和设置分支规则所需权限。
2. 项目中保留了教师交付文档。首次推送前检查原始资料、授权范围和个人信息，确认团队可接收。私有项目不对外开放。若资料需要剔除，先暂停发布并制作脱敏的发布基线；只在新提交删除仍会保留历史。
3. 从新项目“代码”复制 HTTPS 克隆地址。凭证使用 Git 凭证管理器或单位认可的 SSH 方式，不把令牌放在 URL、代码或聊天中。

```powershell
Set-Location C:\HarmonyCourse\workspace\CampusHub-AI
git status -sb
git branch -avv
git log --oneline --decorate --all -5
git remote -v
git diff --stat teacher-baseline main
$url = Read-Host '粘贴新建空白私有仓库的 HTTPS 地址'
git ls-remote $url
```

最后一条必须成功且不列出远端分支或标签。若已存在提交、请求被拒或本地已有 origin，停下核对地址和权限，不强推。确认空仓库后由 A 在本机运行一次：

```powershell
git remote add origin $url
git push -u origin main
git push -u origin dev
git push origin teacher-baseline team-start env-ready
git ls-remote --heads --tags origin
```

先推 main，可将它设为默认分支。GitLab 中保护 main 与 dev，关闭强推，禁止直接推送，允许有权限的项目成员通过 MR 合并到 dev，main 仅由维护者合并。若学校版本没有强制审批，约定另一人复核并留言。以上动作不会由本地初始化自动完成。

## 2. B 首次获取

在自己的电脑上找空目录，先检查 git --version。两人都核对 git config user.name 和 git config user.email。若身份不对，用仓库级 git config user.name 和 git config user.email 配置自己的信息，不共享账号。

```powershell
$url = Read-Host '粘贴 A 给出的仓库 HTTPS 地址'
git clone $url CampusHub-AI
Set-Location CampusHub-AI
git switch --track origin/dev
git status -sb
git rev-parse --short HEAD
python scripts/check.py
```

若本地已有 dev，使用 git switch dev。A 与 B 核对相同 HEAD 和 env-ready 标签。仅第一次初始化需要克隆，后续在自己的副本工作。没有网络时用 git clone -b main "本地交接包完整路径.bundle" CampusHub-AI，再按上面步骤切换 dev；要推送前先用 git remote -v 确认 origin 指向文件，再用 git remote set-url origin 加入实际 GitLab 地址。

## 3. 每人从 dev 单独开一个短分支

先确认工作区干净。未完成改动先在原分支整理成自己的提交，不能用 reset --hard 或 clean 清掉。下例 A、B 各自只执行自己的一行 switch -c。

```powershell
git switch dev
git pull --ff-only origin dev
# A 执行
git switch -c feat/backend-env-01
# B 在自己的克隆中执行
# git switch -c feat/harmony-env-02
```

后续按任务开 feat/agent-ai-02、feat/model-01、feat/renderer-ui-02。不要在同一个目录中让两个 AI 同时切换分支。A 与 B 各维护一份克隆即可。

## 4. 完成一件事就验证、提交、建 MR

```powershell
python scripts/check.py
git status --short
git diff --check
git diff
# A 示例，只暂存本次有意修改的路径
git add -p -- backend
# 新建文件用 git add -- 相对路径；B 可用 git add -p -- harmony
git diff --cached --stat
git diff --cached
git commit -m "feat(backend): ENV-01 接通独立开发库和登录校验"
git push -u origin HEAD
```

提交示例仅在对应任务真的完成后使用。避免 git add .。在 GitLab 将当前功能分支合并目标明确选为 dev。标题附任务号，正文列出接口变化、验证命令、设备证据和遗留风险。关联 Issue，邀请另一人审查。先合共享契约，再合依赖它的实现，合并后再从 dev 开新分支。

## 5. 同步别人修改、处理冲突

在已提交的功能分支中执行：

```powershell
git fetch origin
git merge origin/dev
git status
```

发生冲突时先看 git diff，逐段保留正确业务行为，和对方核对协议，再 git add -- 具体文件，git merge --continue，重新跑测试并 git push。若不确定且仍在合并中，用 git merge --abort 回到合并前，保留双方分支。不要用全局覆盖某一侧。

## 6. 集成、发布与回退

每天对照 docs/management/BOARD.md 和 ACCEPTANCE.md。现有教师版 GitLab CI 只覆盖 backend 和 frontend；没有鸿蒙设备测试，也不会自动检查模型。已有后端测试失败记录见 PROGRESS.md。修复前不要把主线标为全绿。

里程碑先提 dev → main 的 MR，另一人复核证据。合并后 A 执行：

```powershell
git switch main
git pull --ff-only origin main
git tag -a v0.1.0 -m "M1 验收完成"
git push origin v0.1.0
git switch dev
git pull --ff-only origin dev
```

仅在实际通过时创建对应版本标签。建议 M2、M3、M4 分别用 v0.2.0、v0.3.0、v1.0.0。发布时保留 dev 分支。遇到已合并的错误，优先使用 GitLab Revert 创建回退 MR；普通单提交可在新分支上 git revert 对应提交，再提交 MR。回退代码不会恢复数据库，迁移需另有备份和回退说明。

## 7. 验收时说明你们改了什么

```powershell
git diff --stat teacher-baseline HEAD
git diff --stat env-ready HEAD
git shortlog -sn env-ready..HEAD
git log --oneline --graph --decorate -15
```

第一条含本组工程框架，第二条只看框架以后的开发。个人贡献配合 MR、代码和测试解释，不能只看提交数量。
