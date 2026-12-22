export interface Account {
  studentId: string
  password: string
}
export interface Registration extends Account {
  nickname: string
  college: string
  campus: string
  enrollmentYear: number
  gender: string
}
export interface Session {
  userId: number
  nickname: string
  token: string
}
export interface TaskSummary {
  taskId: number
  title: string
  phase: string
}
interface RawTask {
  taskId: number
  title: string
  phase?: string
  status?: string
}
interface Payload {
  token?: string
  user?: Session
  records?: RawTask[]
  items?: RawTask[]
}
export interface Envelope {
  code: number
  message: string
  traceId?: string
  data?: Payload
}

export function decode(status: number, text: string): Envelope {
  let body: Envelope
  try {
    body = JSON.parse(text) as Envelope
  } catch {
    throw new Error('HTTP ' + status + ' · 服务未返回 JSON，请核对地址')
  }
  if (!body || typeof body.code !== 'number') throw new Error('响应缺少业务状态码')
  if (status < 200 || status >= 300 || (body.code !== 200 && body.code !== 201)) {
    const code = status >= 400 ? status : body.code
    let msg = '请求失败，请重试'
    if (code === 400) msg = '请核对输入信息'
    if (code === 401) msg = '登录信息无效或已过期'
    if (code === 403) msg = '没有访问权限'
    if (code === 404) msg = '接口未找到，请核对服务版本'
    if (code === 409) msg = '账号已存在或数据冲突'
    const trace = body.traceId ? ' · ' + body.traceId : ''
    throw new Error('HTTP ' + code + ' · ' + msg + trace)
  }
  return body
}

export function sessionOf(body: Envelope): Session {
  const data = body.data
  if (!data || !data.token || typeof data.token !== 'string' || !data.user ||
    !Number.isSafeInteger(data.user.userId) || data.user.userId < 1 || typeof data.user.nickname !== 'string') {
    throw new Error('登录响应缺少有效账号或令牌')
  }
  return { token: data.token, userId: data.user.userId, nickname: data.user.nickname }
}

export function summaries(body: Envelope): TaskSummary[] {
  const rows = body.data?.items ?? body.data?.records
  if (!Array.isArray(rows)) throw new Error('列表格式不匹配，缺少 items 或 records')
  return rows.map((row: RawTask): TaskSummary => {
    if (!row || !Number.isSafeInteger(row.taskId) || row.taskId < 1 || typeof row.title !== 'string') {
      throw new Error('任务摘要缺少有效编号或标题')
    }
    return { taskId: row.taskId, title: row.title, phase: row.phase ?? row.status ?? '' }
  })
}
