import { common } from '@kit.AbilityKit'
import { LiveConnection } from '../services/LiveConnection'
import { LocalStore } from '../services/LocalStore'
import { TaskSummary } from '../services/Contract'
import { Message, messages } from '../services/Events'
import { safeInput } from '../services/Draft'
import { Chat } from './Chat'
import { util } from '@kit.ArkTS'
import { CampusApi } from '../services/CampusApi'
import { Intent, Candidate } from '../services/Draft'
import { Snapshot, DemoFlow, allowed, actionFor, verify } from '../services/Workflow'
import { TaskCard } from './TaskCard'

@Component
export struct WorkflowPanel {
  @Link target: string
  preview: boolean = false
  host: string = ''
  token: string = ''
  logout: () => void = () => {}
  @State task: Snapshot | undefined = undefined
  @State helper: string = ''
  @State owner: boolean = true
  @State busy: boolean = false
  @State note: string = ''
  @State retry: string = ''
  private demo: DemoFlow = new DemoFlow()
  private intent: Intent = new Intent()
  private api?: CampusApi
  private closed: boolean = false

  account: number = 0
  expired: () => void = () => {}
  @StorageProp('campusActive') @Watch('lifecycle') active: boolean = true
  @State status: string = ''
  @State mine: TaskSummary[] = []
  @State rows: Message[] = []
  @State text: string = ''
  @State sending: boolean = false
  private live?: LiveConnection
  private store?: LocalStore
  private readSerial: number = 0
  private reader?: CampusApi
  private sender?: CampusApi
  private generation: number = 0
  private messageKey: string = ''
  private last: string = ''

  private lifecycle(): void {
    if (this.closed || this.preview) return
    this.generation++
    if (this.active) this.live?.start()
    else {
      this.live?.stop()
      this.reader?.cancel()
      this.sender?.cancel()
      this.sending = false
    }
  }

  private readable(t: Snapshot): boolean {
    return !!t.orderId && (t.role === 'PUBLISHER' ||
      (t.role === 'HELPER' && t.selectedHelperId === this.account))
  }

  private async refresh(): Promise<void> {
    const g = this.generation
    const serial = ++this.readSerial
    const api = new CampusApi(this.host)
    this.reader = api
    const mine = await api.mine(this.token)
    if (g !== this.generation || serial !== this.readSerial) throw new Error('同步已中断')
    this.mine = mine
    const id = this.task?.taskId
    if (!id) return
    if (this.busy || this.sending) throw new Error('操作中')
    let detailLoaded = false
    try {
      const t = verify(await api.workflow(this.token,id),id)
      if (g !== this.generation || serial !== this.readSerial) throw new Error('同步已中断')
      this.task = t
      detailLoaded = true
      const rows: Message[] = this.readable(t) ? await api.thread(this.token,id) : []
      if (g !== this.generation || serial !== this.readSerial) throw new Error('同步已中断')
      this.rows = rows
    } catch (e) {
      if (g !== this.generation || serial !== this.readSerial) throw new Error('同步已中断')
      const msg = (e as Error).message
      if (detailLoaded && msg.startsWith('HTTP 404')) {
        this.rows = []
        this.note = '会话服务暂未开放'
        throw new Error(msg)
      }
      if (!/^HTTP (403|404)/.test(msg)) throw new Error(msg)
      this.choose('')
      this.note = '任务已不可访问'
    }
  }

  private choose(value: string): void {
    this.generation++
    this.target = value
    this.task = undefined
    this.rows = []
    this.text = ''
    this.last = ''
    this.note = ''
  }

  private async send(): Promise<void> {
    const t = this.task
    const text = this.text.trim()
    if (!t || this.sending || this.busy || !text || !this.readable(t)) return
    const g = ++this.generation
    this.sending = true
    this.note = ''
    try {
      safeInput(text)
      if (text !== this.last) {
        this.messageKey = util.generateRandomUUID(true)
        this.last = text
      }
      this.sender = new CampusApi(this.host)
      const row = await this.sender.sendMessage(this.token,t.taskId,text,this.messageKey)
      if (g !== this.generation) return
      this.rows = messages(t.taskId,this.rows.concat([row]))
      this.text = ''
      this.last = ''
    } catch (e) {
      if (g !== this.generation) return
      this.note = (e as Error).message
      if (this.note.startsWith('HTTP 401')) this.expired()
      if (this.note.startsWith('HTTP 403')) this.choose('')
    } finally {
      if (g === this.generation) this.sending = false
    }
  }

  aboutToAppear(): void {
    if (!this.preview) {
      this.store = new LocalStore(this.getUIContext().getHostContext() as common.UIAbilityContext,this.host,this.account)
      this.live = new LiveConnection(this.host,this.token,this.store,() => this.refresh(),
        (s:string) => { this.status = s },() => this.expired())
      this.lifecycle()
    }
    if (this.preview) {
      this.helper = '2'
      this.target = '81'
      this.task = this.demo.view(true)
    }
  }
  aboutToDisappear(): void {
    this.closed = true
    this.generation++
    this.live?.stop()
    this.store?.clear()
    this.reader?.cancel()
    this.sender?.cancel()
    this.rows = []
    this.text = ''
    this.api?.cancel()
  }

  private async run(op: string = '', helper: number = 0, accepted?: boolean): Promise<void> {
    if (this.busy || this.closed) return
    const id = Number(this.target)
    if (!Number.isSafeInteger(id) || id <= 0) {
      this.note = '请输入任务编号'
      return
    }
    this.generation++
    this.reader?.cancel()
    this.busy = true
    this.note = ''
    let body = this.retry
    try {
      let next: Snapshot
      if (op && !body) {
        if (!this.task || this.task.taskId !== id) throw new Error('请重新读取任务')
        const a = actionFor(this.task,op,helper,accepted)
        if (this.preview) {
          this.task = this.demo.run(this.owner,a)
          return
        }
        body = JSON.stringify(a)
      }
      const api = new CampusApi(this.host)
      this.api = api
      const key = body ? this.intent.begin(id + body,util.generateRandomUUID(true)) : ''
      try {
        next = await api.workflow(this.token,id,body,key)
      } catch (err) {
        if (this.closed) return
        if (!(err as Error).message.startsWith('HTTP 409')) throw new Error((err as Error).message)
        this.intent.end(true)
        body = ''
        this.retry = ''
        this.task = undefined
        next = await api.workflow(this.token,id)
        this.note = '旧卡已失效，请核对最新状态'
      }
      if (this.closed) return
      this.task = verify(next,id)
      this.intent.end(true)
      this.retry = ''
    } catch (err) {
      if (this.closed) return
      const msg = (err as Error).message
      const uncertain = !!body && !msg.startsWith('HTTP 4')
      this.intent.end(!uncertain)
      this.retry = uncertain ? body : ''
      this.note = uncertain ? '结果未知，重试将使用原请求编号' : msg
      if (msg.startsWith('HTTP 4')) this.task = undefined
      if (msg.startsWith('HTTP 401')) this.logout()
    } finally {
      if (!this.closed) {
        this.busy = false
        if (!this.preview && this.task && this.readable(this.task)) {
          this.refresh().catch((err: Error) => {
            if (this.closed) return
            if (err.message.startsWith('HTTP 401')) this.expired()
            else if (!this.note && err.message !== '同步已中断') this.note = '会话同步失败，请稍后重试'
          })
        }
      }
    }
  }

  build() {
    Column({space:10}) {
      if (this.preview) {
        Button(this.owner ? '切换到接单人 #2' : '切换到发布人').onClick(() => {
          this.owner = !this.owner
          this.task = this.demo.view(this.owner)
          this.note = ''
        })
      } else {
        Text(this.status).fontColor('#006D64')
        ForEach(this.mine,(item:TaskSummary) => {
          Button('#'+item.taskId+' '+item.title).enabled(!this.busy && !this.retry && !this.sending)
            .onClick(() => { this.choose(String(item.taskId)); this.run() })
        },(item:TaskSummary) => JSON.stringify(item))
        Row() {
          TextInput({text:this.target,placeholder:'任务编号'}).type(InputType.Number).layoutWeight(1)
            .onChange((s:string) => { this.choose(s) })
          Button('读取 / 刷新').onClick(() => { this.run() })
        }.enabled(!this.busy && !this.retry && !this.sending)
      }
      if (this.note) { Text(this.note).fontColor('#963B21') }
      if (this.busy) { Text('同步中…') }
      if (this.retry) {
        Button('重试上次操作').enabled(!this.busy).onClick(() => { this.run() })
      } else if (this.task && this.task.taskId === Number(this.target)) {
        Text(this.task.role === 'PUBLISHER' ? '发布人视角' : '接单方视角').fontColor('#006D64')
        TaskCard({task:this.task})
        if (!this.preview && this.readable(this.task)) {
          Chat({rows:this.rows,pending:this.sending || this.busy,text:$text,account:this.account,send:() => { this.send() }})
        }
        Column({space:8}) {
          if (allowed(this.task,'INVITE')) {
            TextInput({text:this.helper,placeholder:'接单人用户 ID'}).type(InputType.Number)
              .onChange((s:string) => { this.helper = s })
            Button('邀请同学').onClick(() => { this.run('INVITE',Number(this.helper)) })
          }
          if (allowed(this.task,'APPLY')) {
            Button('申请接单').onClick(() => { this.run('APPLY') })
          }
          if (allowed(this.task,'RESPOND')) {
            Button('同意邀请').onClick(() => { this.run('RESPOND',0,true) })
            Button('拒绝邀请').onClick(() => { this.run('RESPOND',0,false) })
          }
          if (allowed(this.task,'SELECT')) {
            ForEach(this.task.candidates,(c:Candidate) => {
              Button('预览 · ' + c.nickname + ' #' + c.helperId).onClick(() => { this.run('SELECT',c.helperId) })
            },(c:Candidate) => JSON.stringify(c))
          }
          if (allowed(this.task,'BACK')) {
            Button('返回重选').onClick(() => { this.run('BACK') })
          }
          if (allowed(this.task,'CONFIRM_ORDER')) {
            Button('确认建单').backgroundColor('#006D64').onClick(() => {
              this.run('CONFIRM_ORDER',this.task?.selectedHelperId ?? 0)
            })
          }
        }.enabled(!this.busy)
      }
    }.padding(14).width('100%').backgroundColor(Color.White).borderRadius(16)
  }
}
