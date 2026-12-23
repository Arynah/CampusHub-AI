# 给 B 的 D1 联调说明

[A 的测试记录](baseline.md) · [v1 契约](../../shared/contracts/v1/README.md) · [JSON 样例](../../shared/contracts/v1/examples/)

电脑上使用 `http://127.0.0.1:3100`。路径已含 /api。确认 A 的测试服务或本机 [独立测试服务](../../infra/README.md) 正在运行。开发库为空，测试库才有下列演示记录。

## 先验证同一台电脑上的服务

按顺序执行 PowerShell 片段。首次用新虚构账号，重复注册会得到 409，已有账号用自己的原口令登录。脚本只打印测试用户编号与列表，不打印口令或完整登录结果。调试客户端时可在客户端自行注册，使用同样字段和一个独立的本地口令。勿使用真实学号、联系方式或门牌号。

```powershell
$base = 'http://127.0.0.1:3100/api'
Invoke-RestMethod "$base/ping"
$id = [string](Get-Random -Minimum 980000000 -Maximum 990000000)
$pwdLocal = [guid]::NewGuid().ToString('N')
$form = @{ studentId=$id; password=$pwdLocal; nickname='联调B'; college='测试学院'; campus='示例校区'; enrollmentYear=2026; gender='女' }
$registered = Invoke-RestMethod "$base/users/register" -Method Post -ContentType 'application/json; charset=utf-8' -Body ($form | ConvertTo-Json)
$body = @{ studentId=$id; password=$pwdLocal } | ConvertTo-Json
$login = Invoke-RestMethod "$base/auth/login" -Method Post -ContentType 'application/json' -Body $body
$headers = @{ Authorization="Bearer $($login.data.token)" }
(Invoke-RestMethod "$base/users/profile" -Headers $headers).data.userId
Invoke-RestMethod "$base/v1/tasks?scope=public" -Headers $headers | ConvertTo-Json -Depth 6
Invoke-RestMethod "$base/v1/tasks?scope=mine" -Headers $headers | ConvertTo-Json -Depth 6
```

| 接口 | 解析与预期 |
|---|---|
| POST /api/users/register | studentId 为非全零 9 位数字字符串，password 至少 6 位，gender 必填。HTTP 201，旧版 body.code=200。data.userId 为后续使用的数字 ID |
| POST /api/auth/login | HTTP 200，取 data.token 和 data.user。见 [登录样例](../../shared/contracts/v1/examples/login.json)。账号为本地注册身份，未接学校认证 |
| GET /api/users/profile | 带 Bearer 令牌，data.userId 与登录相同。无令牌 401 |
| GET /api/v1/tasks?scope=public | 必须登录，读 data.items，空数组是有效结果。见 [列表样例](../../shared/contracts/v1/examples/tasks.json)。未登录或无效令牌 401，非法 scope 400，记录 traceId |
| GET /api/v1/tasks?scope=mine | 仅返回当前账号发布的 OPEN 任务。新账号预期为空。无需传 userId |
| GET /api/tasks | 教师版对照，匿名可读，返回 data.records、total、page、size。不可当作鉴权成功的证据 |

本机测试库 P/H/X 对应 userId 1/2/3，P 发布的虚构示例 taskId=1。其他实例以注册或登录结果为准。应用身份均为 USER，P/H/X 只表示演示分工。只在请求头携带令牌，401 清空登录态。不要重试旧版写操作或把旧 accept 用作响应按钮。

## 模拟器核对

在运行 HDC 的电脑先测通上面的地址。若 B 在另一台电脑，应在 B 本机启动相同的隔离服务或使用已授权的本地转发。A 的回环地址无法直接跨机器访问。按 [环境说明](../ENVIRONMENT.md) 查看设备和已有映射，缺少映射时执行 `hdc -t <设备号> rport tcp:13100 tcp:3100`。设备端使用 `http://127.0.0.1:13100`，不再用旧 13000。

API-01 请核对登录、公开列表、本人列表、401，反馈角色、设备、HTTP 状态与 traceId。卡片 8 阶段和 403、409 是离线样例。D1 只读列表固定 OPEN、version=1，未提供发布、响应、建单或 SSE。样例时间、ID 与实测记录互相独立。
