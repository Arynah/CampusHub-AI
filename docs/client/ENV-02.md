# ENV-02｜鸿蒙客户端首次构建与账号联调

基于 origin/dev 的 d681f22，在本地分支 feat/harmony-env-02 工作。状态为手机模拟器基础操作与模拟 HTTP 已验证，API-01 教师后端联调待验证。未修改后端及共享契约。

## 打开和运行

1. DevEco Studio 选择 File → Open，打开 D:\web\CampusHub-AI\harmony。不要重复创建工程。等待 OHPM 同步。工程目标 API 26，已用本机 HarmonyOS 26.0.1 SDK 编译。
2. 在 Device Manager 选择 API 26 手机模拟器，阅读并自行决定是否接受华为模拟器许可。确认镜像可用并启动解锁。选择 entry 和目标设备运行。若已有 com.campushub.ai，先确认是否可覆盖。真机另需本人调试签名。
3. 没有服务时，登录页点“预览模拟数据”即可验证导航与退出，不会发送登录请求。模拟模式不能证明后端可用。
4. 真实联调前请 A 提供已连接隔离库的服务、测试账号 P/H/X 和一条可辨认的公开任务。只使用虚构资料。登录页“服务设置”填写可信基地址，不含 /api。默认使用教师版列表，只有 A 已实现 v1 时才启用 v1 广场。地址在当前进程内有效。
5. 若后端和模拟器在同一电脑，先查目标和映射，确认端口未占用后按下例建立转发。不同电脑时请使用经授权可达的后端地址，映射只到本机。不要公开数据库端口。

```powershell
$hdc = 'D:\Huawei\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
& $hdc list targets
$target = Read-Host '输入上面列出的设备编号'
& $hdc -t $target fport ls
& $hdc -t $target rport tcp:13100 tcp:3100
```

6. 点“检查连接 /api/ping”，用 P 登录，核对广场首批任务、刷新和个人页用户 ID。退出再用 H 验证，不得残留前一账号数据。需新建账号时填虚构 9 位学号、至少 6 位密码、昵称、学院、校区、4 位入学年份、性别。登录令牌仅保留在内存。

## 复现本地构建

以下在仓库根运行。使用本机工具目录，Node 24 执行契约测试。Python 可替换为本机有效的 3.10+ 解释器。

```powershell
node --test harmony/tests/contract.test.mjs
python scripts/check.py
$ide = 'D:\Huawei\DevEco Studio'
$env:DEVECO_SDK_HOME = "$ide\sdk"
$env:JAVA_HOME = "$ide\jbr"
$env:Path = "$ide\tools\node;$ide\tools\ohpm\bin;$ide\tools\hvigor\bin;$ide\jbr\bin;$env:Path"
Set-Location harmony
ohpm.bat install
hvigorw.bat assembleHap --no-daemon
```

## 变更、验证与限制

- pages/Index.ets 替换旧预览，提供注册、登录、退出、服务检查、广场首批列表和个人页。services/CampusApi.ets 负责鉴权、超时与 HTTP 释放，Contract.ts 做字段校验和投影，FakeCampusApi.ets 仅显式预览使用。
- 现有 POST /api/users/register、POST /api/auth/login、GET /api/tasks 的 data.records 与计划接口 GET /api/v1/tasks?scope=public 的 data.items 分开适配。未改共享接口。未接入 D2 及后续对话、订单和 SSE。
- OHPM 同步成功，原始工程及修改后 assembleHap 构建成功。未配置签名，输出 entry/build/default/outputs/default/entry-default-unsigned.hap。离线数据测试 7 通过、0 失败。仓库脚本只检查链接、样例与验收编号。
- Mate 90 Pro 手机模拟器已安装并运行 HAP，详见下表。教师后端真实联调、真机和平板待测。T01–T08 均未执行。
- A 需核对教师版 backend/src/services/task.service.js 的 formatTask 返回 pickupCode。客户端只选取任务 ID、标题、状态，仍须 A 从公开响应移除敏感字段再做 T05。日志和设备截图不得包含密码、令牌、取件码。
- 复测需记录前后端提交、设备、账号角色、接口状态、traceId 或脱敏截图。验证失败可先保存本分支改动，在单独工作副本对照 d681f22 的原始 harmony，不覆盖本地修改。

## ENV-02 手机模拟器实测

设备为 Mate 90 Pro，HarmonyOS 7.0.0（API 26.0.1），1280 × 2832，HDC 127.0.0.1:5555。使用当前分支工作区构建的未签名 HAP。安装前未发现同包应用，安装与 EntryAbility 启动均返回成功。

| 验证步骤 | 观察结果 | 证据 |
|---|---|---|
| 启动、点击空登录 | 登录页可见，空提交提示 9 位学号和至少 6 位密码 | [登录页](evidence/ENV-02/login.jpeg) |
| 打开注册页，返回登录 | 可进入、返回；未向服务注册账号 | [注册页](evidence/ENV-02/register.jpeg) |
| 预览模拟数据 | 显示模拟标识及任务 81、82 | [广场](evidence/ENV-02/tasks.jpeg) |
| 个人与退出预览 | 显示模拟用户 ID 101；退出回登录页 | [个人页](evidence/ENV-02/profile.jpeg) |
| 无服务时点检查连接 | 显示服务不可达和端口映射提示，未进入模拟成功页 | HDC 页面树检查 |
| 临时 HTTP 测试 | POST /api/auth/login 200；GET /api/tasks 200，模拟服务检查 Bearer 头后返回 records，页面显示任务 971。退出登录 | [模拟接口列表](evidence/ENV-02/http-fixture.jpeg) |

测试服务仅监听本机 31191，HDC 将设备 13100 临时转至该端口。测试后关闭临时服务并核实映射为空。页面“教师版广场”代表选择了教师版响应结构，本次数据来自模拟接口。自动输入密码时需先收起软键盘再点击登录。真实服务 3100 未连接，仍需 A 的隔离测试库、P/H/X 账号及公开任务验证，未证明真实登录、数据库或双端同步。
