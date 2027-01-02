import { Message, Thread, messages } from './Events'
import { Review, Snapshot, PendingPage, pendingResult } from './Workflow'
import { Draft, DraftSnapshot, TaskView } from './Draft'
import { http } from '@kit.NetworkKit'
import { Envelope, Account, Registration, Session, TaskSummary, decode, sessionOf, summaries } from './Contract'

export const DEFAULT_HOST: string = 'http://127.0.0.1:13100'

interface HandoffData {
  shared?: boolean
  pickupCode?: string
}
interface HandoffInput {
  pickupCode: string
}

export class CampusApi {
  async share(token:string,id:number,code:string,key:string): Promise<void> {
    const input: HandoffInput = {pickupCode:code}
    const res = await this.request('/api/v1/tasks/'+id+'/handoff',token,JSON.stringify(input),key)
    if ((res.data as Object as HandoffData).shared !== true) throw new Error('分享未确认')
  }
  async pickup(token:string,id:number): Promise<string> {
    const res = await this.request('/api/v1/tasks/'+id+'/handoff',token)
    const code = (res.data as Object as HandoffData).pickupCode
    if (typeof code !== 'string' || !code.trim() || code.length > 50) throw new Error('交接信息无效')
    return code
  }
  async reviewStatus(token:string,orderId:number): Promise<string> {
    for (let page = 1; ; page++) {
      const res = await this.request('/api/orders/pending-review?page='+page+'&size=50',token)
      const state = pendingResult(res.data as Object as PendingPage,orderId,page)
      if (state !== 'more') return state
    }
  }
  trace: string = ''
  private active?: http.HttpRequest
  cancel(): void { this.active?.destroy(); this.active = undefined }
  async review(token: string, body: Review): Promise<void> {
    await this.request('/api/reviews',token,JSON.stringify(body))
  }
  async workflow(token: string, id: number, body: string = '', key: string = ''): Promise<Snapshot> {
    const result = await this.request('/api/v1/tasks/' + id + (body ? '/actions' : ''), token, body, key)
    return result.data as Object as Snapshot
  }
  async turn(token: string, body: string, key: string): Promise<Draft> {
    const response = await this.request('/api/v1/drafts/turn', token, body, key)
    return response.data as Object as Draft
  }
  async draftAction(token: string, id: number, body: string, key: string): Promise<TaskView | undefined> {
    const response = await this.request('/api/v1/drafts/' + id + '/actions', token, body, key)
    return response.data ? response.data as Object as TaskView : undefined
  }
  async readDraft(token: string, id: number): Promise<DraftSnapshot> {
    const response = await this.request('/api/v1/drafts/' + id, token)
    return response.data as Object as DraftSnapshot
  }
  private host: string
  constructor(host: string) {
    this.host = host.trim().replace(/\/+$/, '')
    if (!/^https?:\/\/[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/.test(this.host) || this.host.endsWith(':13000')) {
      throw new Error('请填写教师版服务地址和端口，不含 /api')
    }
  }

  private async request(path: string, token: string = '', body: string = '', key: string = ''): Promise<Envelope> {
    const req = http.createHttp()
    this.active = req
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (key) headers['Idempotency-Key'] = key
      if (token) headers['Authorization'] = 'Bearer ' + token
      const options: http.HttpRequestOptions = {
        method: body ? http.RequestMethod.POST : http.RequestMethod.GET,
        header: headers,
        connectTimeout: 5000, readTimeout: path.endsWith('/turn') ? 22000 : 12000, usingCache: false, expectDataType: http.HttpDataType.STRING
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
      const envelope = decode(response.responseCode, text)
      this.trace = envelope.traceId?.slice(-8) ?? ''
      return envelope
    } finally {
      if (this.active === req) req.destroy()
      this.active = undefined
    }
  }

  async ping(): Promise<void> { await this.request('/api/ping') }
  async register(form: Registration): Promise<void> {
    await this.request('/api/users/register', '', JSON.stringify(form))
  }
  async login(form: Account): Promise<Session> {
    return sessionOf(await this.request('/api/auth/login', '', JSON.stringify(form)))
  }
  async mine(token: string): Promise<TaskSummary[]> {
    return summaries(await this.request('/api/v1/tasks?scope=mine',token))
  }
  async thread(token: string,id: number): Promise<Message[]> {
    const result = await this.request('/api/v1/tasks/'+id+'/messages',token)
    return messages(id,(result.data as Object as Thread).items)
  }
  async sendMessage(token: string,id: number,text: string,key: string): Promise<Message> {
    const result = await this.request('/api/v1/tasks/'+id+'/messages',token,JSON.stringify({text:text}),key)
    return messages(id,[result.data as Object as Message])[0]
  }
  async tasks(token: string, v1: boolean): Promise<TaskSummary[]> {
    return summaries(await this.request(v1 ? '/api/v1/tasks?scope=public' : '/api/tasks', token))
  }
}
