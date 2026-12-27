# CampusHub AI 后端

已有 D1 实例先运行 `npm run db:migrate`，见 [D2 Agent 与草稿联调](../docs/agent/day2.md)。

首次准备见 [MySQL 和本地配置](../infra/README.md)。已有本地库时直接运行 `npm start`（开发库）或 `npm run start:test`（测试库）。仅监听 127.0.0.1:3100，两者互斥。

- `npm test -- --runInBand` 跑离线单测。
- `npm run smoke` 独占 3100，在专用测试库跑真实接口并保留联调数据。
- [B 的联调步骤](../docs/agent/day1.md) · [基线与实测记录](../docs/agent/baseline.md)

本地 QLoRA 使用 MODEL_MODE=local，启动与三路评测见[联调说明](../docs/agent/day6-local.md)。

<a id="deepseek"></a>
## DeepSeek 接入与验证

在运行 Node 服务的电脑上配置即可。鸿蒙客户端继续用登录后的 Bearer 令牌调用 POST /api/v1/drafts/turn。模型密钥只交给后端。使用云端模式无需下载 QLoRA 权重或启动 8001。

### 1. 准备本机环境

先完成[项目数据库配置](../infra/README.md)，确认专用 MySQL 在 33106 运行。以下命令从项目根目录的 PowerShell 执行。已有实例升级表结构用 db:migrate，勿重复初始化。只检查密钥是否存在，不打印值。

```powershell
Set-Location backend
npm.cmd run db:migrate
node -e "console.log(process.env.DEEPSEEK_API_KEY?.trim() ? 'key present' : 'no process key')"
```

已有进程密钥可直接进入下一步。若没有，可从自己的 DeepSeek 控制台取得密钥，在 PowerShell 7 当前会话隐藏输入，避免在命令历史中写入明文。

```powershell
$env:DEEPSEEK_API_KEY = Read-Host 'DeepSeek API Key' -MaskInput
```

还可以在本地开发用 backend/.env 或测试用 backend/.env.test 填写 DEEPSEEK_API_KEY。上面的检查只检测进程变量，不读取文件。已有进程变量优先。保留文件中的数据库和 JWT 配置。不要把密钥写入 .env.example、鸿蒙代码、截图、日志或 Git。若曾外泄，应在供应商控制台撤销旧密钥并换新。

### 2. 切换并启动

在同一终端运行。项目默认模型名为 deepseek-flash，可通过 DEEPSEEK_MODEL 指定账号可用的模型。三个模式分别是 cloud、local、rule。切换后重启服务。

```powershell
$env:MODEL_MODE = 'cloud'
npm.cmd start
```

测试库联调时把最后一行换成 npm.cmd run start:test。两种启动方式都只监听 127.0.0.1:3100。同机鸿蒙模拟器按[联调说明](../docs/agent/day1.md)配置端口映射。另一台电脑不能直接访问该回环地址。

### 3. 验证是否真正调用云端

先停止已占用 3100 的本项目服务。在同一终端运行以下命令。脚本会自行启动测试服务，使用 .env.test 和 .env.smoke 的虚构账号，保留测试草稿，真实 API 调用会计费。

```powershell
npm.cmd run smoke:d2 -- --cloud
```

成功时前两轮应分别为 cloud DRAFT 和 cloud READY，最终显示 19 次请求通过。脚本还会故意模拟一次 NO_KEY。普通联调中可按响应判断实际执行路径。

| 返回值 | 含义及处理 |
|---|---|
| mode=cloud | 云端候选已通过后端校验 |
| mode=rule，fallbackReason 为空 | 纯规则模式、手填 patch 或高置信规则分流，均可正常出现 |
| NO_KEY | 核对启动终端和对应环境文件，重启后端 |
| HTTP_401、HTTP_402、HTTP_429 | 分别排查凭证、余额和频率限制 |
| TIMEOUT、INVALID_OR_UNAVAILABLE | 检查网络、15 秒云端超时、模型名与候选校验，使用 traceId 排查，保留草稿 |

当前终端恢复纯规则用 `$env:MODEL_MODE = 'rule'` 后重新启动。若本次临时输入了密钥，结束后关闭该终端。无需修改前端。
