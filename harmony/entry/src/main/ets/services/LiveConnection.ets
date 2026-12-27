import { http } from '@kit.NetworkKit'
import { util } from '@kit.ArkTS'
import { Parser, newer, delay } from './Events'
import { LocalStore } from './LocalStore'

export class LiveConnection {
  private req?: http.HttpRequest
  private timer: number = -1
  private epoch: number = 0
  private attempts: number = 0
  private host: string
  private token: string
  private store: LocalStore
  private refresh: () => Promise<void>
  private status: (s:string) => void
  private applied: (id:string) => void
  private logout: () => void
  constructor(host: string, token: string, store: LocalStore, refresh: () => Promise<void>,
    status: (s:string) => void, logout: () => void, applied: (id:string) => void) {
    this.applied = applied
    this.host = host
    this.token = token
    this.store = store
    this.refresh = refresh
    this.status = status
    this.logout = logout
  }

  stop(): void {
    this.epoch++
    clearTimeout(this.timer)
    this.req?.destroy()
    this.req = undefined
  }
  start(): void {
    this.stop()
    const epoch = this.epoch
    const req = http.createHttp()
    this.req = req
    const parser = new Parser()
    const decoder = util.TextDecoder.create('utf-8')
    const headers: Record<string,string> = { 'Authorization':'Bearer ' + this.token, 'Accept':'text/event-stream' }
    let cursor = this.store.cursor()
    if (cursor) headers['Last-Event-ID'] = cursor
    this.status('正在恢复')
    const fail = (auth: boolean): void => {
      if (epoch !== this.epoch) return
      this.stop()
      if (auth) {
        this.logout()
        return
      }
      this.status('正在恢复')
      this.timer = setTimeout(() => this.start(),delay(this.attempts++))
    }
    const sync = async (id: string, reset: boolean = false): Promise<void> => {
      if (epoch !== this.epoch || (!reset && id && !newer(id,cursor))) return
      try {
        await this.refresh()
        if (epoch !== this.epoch) return
        if (id) {
          this.store.save(id)
          this.applied(id)
          cursor = id
          this.store.record().catch(() => {})
        }
      } catch (e) {
        fail((e as Error).message.startsWith('HTTP 401'))
      }
    }
    let queue = sync('')
    req.on('dataReceive',(bytes: ArrayBuffer) => {
      if (epoch !== this.epoch) return
      try {
        const chunk = decoder.decodeToString(new Uint8Array(bytes),{stream:true})
        const frames = parser.feed(chunk)
        for (const frame of frames) {
          const id = frame.id
          const reset = frame.kind === 'sync.reset'
          queue = queue.then(() => sync(id,reset))
        }
        if (frames.length || chunk.startsWith(':')) {
          this.attempts = 0
          this.status('实时同步')
        }
      } catch {
        fail(false)
      }
    })
    req.on('dataEnd',() => { queue.then(() => { if (this.epoch === epoch) this.timer = setTimeout(() => fail(false),250) }) })
    req.requestInStream(this.host.replace(/\/+$/,'')+'/api/v1/events',{
      method:http.RequestMethod.GET,header:headers,usingCache:false,connectTimeout:6000,readTimeout:65000
    }).then((code:number) => {
      if (code !== 200) fail(code === 401)
      else if (this.epoch === epoch) this.status('实时同步')
    }).catch(() => fail(false))
  }
}
