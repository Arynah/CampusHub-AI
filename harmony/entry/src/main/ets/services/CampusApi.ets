import { http } from '@kit.NetworkKit'
import { Envelope, Account, Registration, Session, TaskSummary, decode, sessionOf, summaries } from './Contract'

export const DEFAULT_HOST: string = 'http://127.0.0.1:13100'

export class CampusApi {
  private host: string
  constructor(host: string) {
    this.host = host.trim().replace(/\/+$/, '')
    if (!/^https?:\/\/[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/.test(this.host) || this.host.endsWith(':13000')) {
      throw new Error('请填写教师版服务地址和端口，不含 /api')
    }
  }

  private async request(path: string, token: string = '', body: string = ''): Promise<Envelope> {
    const req = http.createHttp()
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (token) headers['Authorization'] = 'Bearer ' + token
      const options: http.HttpRequestOptions = {
        method: body ? http.RequestMethod.POST : http.RequestMethod.GET,
        header: headers,
        connectTimeout: 5000, readTimeout: 12000, usingCache: false, expectDataType: http.HttpDataType.STRING
      }
      if (body) options.extraData = body
      let response: http.HttpResponse
      try {
        response = await req.request(this.host + path, options)
      } catch {
        throw new Error('服务不可达，请检查地址、后端及 HDC 端口映射')
      }
      const text = response.result as string
      if (response.responseCode === 401) throw new Error('HTTP 401 · 请重新登录或核对账号密码')
      return decode(response.responseCode, text)
    } finally {
      req.destroy()
    }
  }

  async ping(): Promise<void> { await this.request('/api/ping') }
  async register(form: Registration): Promise<void> {
    await this.request('/api/users/register', '', JSON.stringify(form))
  }
  async login(form: Account): Promise<Session> {
    return sessionOf(await this.request('/api/auth/login', '', JSON.stringify(form)))
  }
  async tasks(token: string, v1: boolean): Promise<TaskSummary[]> {
    return summaries(await this.request(v1 ? '/api/v1/tasks?scope=public' : '/api/tasks', token))
  }
}
