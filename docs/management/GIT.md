# CampusHub AI 双人 GitHub 协作手册

两人各用自己的 GitHub 账号和 Git 身份。一个私有仓库，main 放稳定版本，dev 做联调。每个任务从 dev 新建短分支，另一人评审 Pull Request（PR）。不要把教师源码和访谈材料公开。

## 首次接入 · 仓库负责人

1. 登录 GitHub，核对 https://github.com/Arynah/CampusHub-AI 的所有者、拼写和 Private 标志。若确实尚未创建，在 https://github.com/new 创建同名私有空仓库，不初始化 README、许可证或忽略文件。已有仓库直接复用。
2. 在本地项目根目录运行以下 PowerShell 命令。已有 origin 时无需再次添加。若出现 Repository not found，核对账号权限、仓库是否存在和 Git 凭据管理器中的登录账号，不能据此判定远端为空。

```powershell
git status -sb
git remote -v
git ls-remote origin
$LASTEXITCODE
```

3. 仅当查询成功（退出码 0）、没有任何引用且已确认私有时，由负责人执行下面的首次推送。先检查历史和当前文件均适合组内共享。两个分支均保留本地历史。

```powershell
git push -u origin main
git push -u origin dev
git push origin teacher-baseline team-start env-ready
```

4. 若远端已有内容，先 `git fetch origin` 和 `git log --oneline --graph --decorate --all -20`。同源且可快进才推送对应分支。有分叉时先与队友核对差异，通过单独分支提 PR。若历史无关，先核对仓库，禁止强推覆盖。
5. Settings → Collaborators 邀请队友，接受邀请后确认可访问。检查 Issues、Actions 已启用，默认分支为 main。首次以 dev 为来源、main 为目标提迁移 PR，解决 BASE-01 后由队友审核合并。默认分支包含模板后再检查 New issue 的任务和缺陷入口。此前可按模板正文手工建 Issue。
6. 条件允许时为 main、dev 设置规则，要求 PR、另一人批准、禁止强推。先修复已知失败并确认三项检查稳定，再设置必需检查。无需配置模型密钥或签名。

## 队友首次下载

```powershell
git clone -b dev https://github.com/Arynah/CampusHub-AI.git
cd CampusHub-AI
git config user.name
git config user.email
python scripts/check.py
```

已有本地仓库直接复用。核对身份后按 docs/ENVIRONMENT.md 装本角色工具。不要在工程目录里嵌套克隆。

## 每个任务

按 docs/management/BOARD.md 建 Issue、指派本人、写依赖和验收。可用 GitHub Projects 展示看板。先检查工作区干净，再同步。以下以 A 为例，B 将分支换成 feat/harmony-ENV-02，按实际改动选择文件。

```powershell
git status -sb
git switch dev
git pull --ff-only origin dev
git switch -c feat/backend-ENV-01
# 完成开发和验证后按块选择改动，新文件用 git add 加具体路径
git add -p
git diff --cached --check
git diff --cached
git commit -m "ENV-01 验证独立开发库与登录"
git push -u origin HEAD
```

在 Pull requests → New pull request 选择 base 为 dev，compare 为自己的分支。正文用 Refs #12 关联实际 Issue 编号，附命令、结果、风险和回退步骤。A 审 B，B 审 A。检查失败时在 Actions 打开失败步骤，在原分支修复并推送。合并后按验收结果手动关闭 Issue，更新看板。发布前从 dev 向 main 提 PR，双方复现后再合并。

## 验证与交接

根目录运行 `python scripts/check.py` 和 `python scripts/export-tasks.py`。backend 下跑 `npm test -- --runInBand`，frontend 下跑 `npm run build`，首次安装均按锁文件执行 `npm ci --ignore-scripts --no-audit --no-fund`。Actions 保留说明书和 Web 构建产物 7 天。B 另交 DevEco Studio 构建及设备记录。线上检查不覆盖真机、真实数据库或模型质量。
