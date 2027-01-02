import { Handoff } from './Handoff'
import { common } from '@kit.AbilityKit'
import { LiveConnection } from '../services/LiveConnection'
import { LocalStore } from '../services/LocalStore'
import { taskLabel, matches, TaskSummary } from '../services/Contract'
import { Message, messages } from '../services/Events'
import { safeInput } from '../services/Draft'
import { Chat } from './Chat'
import { util } from '@kit.ArkTS'
import { CampusApi } from '../services/CampusApi'
import { Intent, Candidate } from '../services/Draft'
import { Snapshot, handoffRole, canReview, reviewFor, DemoFlow, allowed, actionFor, verify } from '../services/Workflow'
import { TaskCard } from './TaskCard'

@Component
export struct WorkflowPanel {
  @StorageProp('requestedTask') @Watch('openRequested') requested: string = ''
  @Prop wide: boolean = false
  @Link tab: number
  @Link invites: number
  removePublic: (id:number) => void = () => {}
  @State filter: string = '全部'
  @State expanded: boolean = true
  @State cancelling: string = ''
  @State history: string[] = []
  @State showHistory: boolean = false
  @State partial: boolean = false
  @State sorting: boolean = false
  private classifier?: CampusApi

  private updateList(rows:TaskSummary[]): void {
    this.mine = rows.slice()
    this.invites = rows.filter((row:TaskSummary) => row.invited === true).length
  }

  private async classify(rows:TaskSummary[]): Promise<void> {
    this.classifier?.cancel()
    const api = new CampusApi(this.host)
    this.classifier = api
    this.partial = false
    this.sorting = true
    try {
      for (const row of rows) {
        if (row.role) continue
        if (api !== this.classifier || this.closed) return
        try {
          const t = verify(await api.workflow(this.token,row.taskId),row.taskId)
          if (api !== this.classifier || this.closed) return
          row.version = t.version
          row.phase = t.phase
          row.role = t.role
          row.invited = allowed(t,'RESPOND')
        } catch (e) {
          if (api !== this.classifier || this.closed) return
          const msg = (e as Error).message
          if (msg.startsWith('HTTP 401')) { this.expired(); return }
          this.partial = true
          if (!/^HTTP (403|404)/.test(msg)) break
          row.role = 'UNKNOWN'
        }
      }
    } finally {
      if (api === this.classifier && !this.closed) {
        this.partial = this.partial || rows.some((row:TaskSummary) => row.role === 'UNKNOWN')
        this.sorting = false
        this.updateList(rows)
      }
    }
  }

  private filtered(): TaskSummary[] {
    return this.mine.filter((row:TaskSummary) => matches(row,this.filter))
  }
  @State privatePage: boolean = false
  @State pendingKey: string = ''
  @State lookupFailed: boolean = false
  private lookup?: CampusApi
  private lookupId: number = 0

  @Builder
  handoffPage() {
    if (this.task && this.privatePage && handoffRole(this.task,this.account)) {
      Handoff({task:this.task,account:this.account,host:this.host,token:this.token,
        back:() => { this.privatePage = false },expired:() => { this.privatePage = false; this.expired() }})
    }
  }

  private display(t: Snapshot): void {
    if (!handoffRole(t,this.account) || this.task?.taskId !== t.taskId) this.privatePage = false
    if (this.task?.card.cardId !== t.card.cardId) this.cancelling = ''
    this.task = t
    if (t.phase !== 'OPEN') this.removePublic(t.taskId)
    if (!this.preview && canReview(t,this.account) && !this.reviewed.includes(this.reviewKey(t))) {
      this.checkReview(t)
    }
  }

  private async checkReview(t: Snapshot): Promise<void> {
    const id = ++this.lookupId
    const key = this.reviewKey(t)
    this.lookup?.cancel()
    this.lookup = new CampusApi(this.host)
    this.pendingKey = ''
    this.lookupFailed = false
    try {
      const state = await this.lookup.reviewStatus(this.token,t.orderId!)
      if (this.closed || id !== this.lookupId || this.task?.orderId !== t.orderId) return
      if (state === 'reviewed') this.reviewed = this.reviewed.concat([key])
      else this.pendingKey = key
    } catch (e) {
      if (this.closed || id !== this.lookupId) return
      if ((e as Error).message.startsWith('HTTP 401')) this.expired()
      else this.lookupFailed = true
    }
  }

  @State scores: number[] = [0,0,0,0]
  @State comment: string = ''
  @State reviewed: string[] = []
  @State syncTime: string = ''
  @State eventId: string = ''
  private openRequested(): void {
    if (!this.requested || this.preview || this.closed) return
    const id = this.requested
    this.tab = 3
    AppStorage.setOrCreate('requestedTask','')
    if (this.busy || this.retry || this.sending) {
      this.note = '请先处理当前操作，再打开任务'
      return
    }
    this.choose(id)
    this.run()
  }

  private actor(): number {
    return this.preview ? (this.owner ? 1 : 2) : this.account
  }

  private reviewKey(t: Snapshot): string {
    return this.actor() + '/' + t.orderId
  }

  private async submitReview(): Promise<void> {
    const t = this.task
    if (!t || this.busy || this.closed || this.reviewed.includes(this.reviewKey(t))) return
    if (!this.preview && this.pendingKey !== this.reviewKey(t)) return
    this.busy = true
    this.note = ''
    const key = this.reviewKey(t)
    try {
      const review = reviewFor(t,this.actor(),this.scores,this.comment)
      if (!this.preview) {
        this.api = new CampusApi(this.host)
        await this.api.review(this.token,review)
      }
      if (this.closed) return
      this.reviewed = this.reviewed.concat([key])
      this.comment = ''
    } catch (e) {
      if (this.closed) return
      const msg = (e as Error).message
      if (msg.startsWith('HTTP 401')) this.expired()
      else if (msg.startsWith('HTTP 409')) {
        this.reviewed = this.reviewed.concat([key])
        this.note = '此订单已评价，无需重复提交'
      } else this.note = msg
    } finally {
      if (!this.closed) this.busy = false
    }
  }

  @Builder
  evaluation() {
    if (this.task && canReview(this.task,this.actor())) {
      if (this.reviewed.includes(this.reviewKey(this.task))) {
        Text(this.preview ? '模拟评价已记录' : '已评价').fontColor('#006D64')
      } else if (!this.preview && this.pendingKey !== this.reviewKey(this.task)) {
        if (this.lookupFailed) {
          Button('评价状态查询失败，重新查询').onClick(() => { if (this.task) this.checkReview(this.task) })
        } else {
          Text('正在核对评价状态…')
        }
      } else {
        Text('评价本次协作').fontSize(20).fontWeight(FontWeight.Bold)
        ForEach(['总体','准时','沟通','完成度'],(label:string,i:number) => {
          Row() {
            Text(label).layoutWeight(1).fontColor('#152F39')
            Rating({rating:this.scores[i],indicator:false}).stars(5).stepSize(1).width('65%').height(36)
              .accessibilityText(label + '评分').onChange((n:number) => {
                const next = this.scores.slice()
                next[i] = n
                this.scores = next
              })
          }.width('100%')
        })
        TextArea({text:this.comment,placeholder:'选填，请勿包含隐私信息'}).maxLength(500)
          .onChange((s:string) => { this.comment = s })
        Button('提交评价').onClick(() => { this.submitReview() })
      }
    }
  }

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
      this.privatePage = false
      this.live?.stop()
      this.classifier?.cancel()
      this.classifier = undefined
      this.sorting = false
      this.reader?.cancel()
      this.sender?.cancel()
      this.sending = false
    }
  }

  private readable(t: Snapshot): boolean {
    return ['ACCEPTED','PENDING_CONFIRM'].includes(t.phase) && !!t.orderId && (t.role === 'PUBLISHER' ||
      (t.role === 'HELPER' && t.selectedHelperId === this.account))
  }

  private async refresh(): Promise<void> {
    const g = this.generation
    const serial = ++this.readSerial
    const api = new CampusApi(this.host)
    this.reader = api
    const mine = await api.mine(this.token)
    if (g !== this.generation || serial !== this.readSerial) throw new Error('同步已中断')
    const cache = new Map<number,TaskSummary>()
    this.mine.forEach((item:TaskSummary) => cache.set(item.taskId,item))
    for (const row of mine) {
      const last = cache.get(row.taskId)
      if (last && row.version && last.version === row.version && last.phase === row.phase) {
        row.role = last.role
        row.invited = last.invited
      }
    }
    this.updateList(mine)
    this.classify(mine).catch(() => { if (!this.closed) this.partial = true })
    this.syncTime = new Date().toLocaleTimeString()
    const record = this.syncTime + ' · ' + mine.length + ' 项' + (api.trace ? ' · 请求尾号 ' + api.trace : '')
    this.history = [record].concat(this.history).slice(0,5)
    const id = this.task?.taskId
    if (!id) return
    if (this.busy || this.sending) throw new Error('操作中')
    let detailLoaded = false
    try {
      const t = verify(await api.workflow(this.token,id),id)
      if (g !== this.generation || serial !== this.readSerial) throw new Error('同步已中断')
      this.display(t)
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
    this.scores = [0,0,0,0]
    this.comment = ''
    this.privatePage = false
    this.lookupId++
    this.lookup?.cancel()
    this.pendingKey = ''
    this.cancelling = ''
    this.expanded = !value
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
        (s:string) => { this.status = s },() => this.expired(),(id:string) => { this.eventId = id })
      this.lifecycle()
      this.openRequested()
    }
    if (this.preview) {
      this.helper = '2'
      this.target = '81'
      this.task = this.demo.view(true)
    }
  }
  aboutToDisappear(): void {
    this.closed = true
    this.privatePage = false
    this.lookup?.cancel()
    this.generation++
    this.live?.stop()
    this.classifier?.cancel()
    this.classifier = undefined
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
    this.cancelling = ''
    this.expanded = false
    this.busy = true
    this.note = ''
    let body = this.retry
    try {
      let next: Snapshot
      if (op && !body) {
        if (!this.task || this.task.taskId !== id) throw new Error('请重新读取任务')
        const a = actionFor(this.task,op,helper,accepted)
        if (this.preview) {
          this.display(this.demo.run(this.owner,a))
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
      this.display(verify(next,id))
      if (!this.readable(next)) {
        this.text = ''
        this.rows = []
      }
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
      if (msg.startsWith('HTTP 404') && !body) this.note = '任务已不可用或不支持协作，请刷新广场'
      if (msg.startsWith('HTTP 401')) this.logout()
    } finally {
      if (!this.closed) {
        this.busy = false
        if (!this.preview && this.task && !this.retry && (body || this.readable(this.task))) {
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
    Flex({direction:this.wide ? FlexDirection.Row : FlexDirection.Column,alignItems:ItemAlign.Start}) {
      Column({space:10}) {
      if (this.preview) {
        Button(this.owner ? '切换到接单人 #2' : '切换到发布人').onClick(() => {
          this.scores = [0,0,0,0]
          this.comment = ''
          this.cancelling = ''
          this.owner = !this.owner
          this.task = this.demo.view(this.owner)
          this.note = ''
        })
      } else {
        Text(this.status + '  ' + this.syncTime + (this.eventId ? ' · 事件 ' + this.eventId : '')).fontColor('#006D64')
        Button(this.showHistory ? '收起同步记录' : '最近同步记录').onClick(() => { this.showHistory = !this.showHistory })
        if (this.showHistory) {
          ForEach(this.history,(line:string) => { Text(line).fontSize(13) },(line:string,i:number) => i + line)
        }
        if (this.invites) {
          Button('有 ' + this.invites + ' 条邀请待响应').backgroundColor('#006D64')
            .onClick(() => { this.filter = '邀请'; this.expanded = true })
        }
        if (this.task) {
          Button(this.expanded ? '收起任务列表' : '展开我的任务').onClick(() => { this.expanded = !this.expanded })
        }
        if (this.expanded || !this.task) {
          Flex({wrap:FlexWrap.Wrap}) {
            ForEach(['全部','邀请','我发布','我参与','待处理','进行中','已结束'],(label:string) => {
              Button(label).fontSize(14).margin(3).backgroundColor(this.filter === label ? '#006D64' : '#526976')
                .onClick(() => { this.filter = label })
            })
          }
          if (this.sorting) { Text('正在核对角色和邀请…') }
          else if (this.partial) { Text('部分任务暂时无法分类，可在全部中查看') }
          else if (!this.filtered().length) { Text('此分类暂无任务') }
          ForEach(this.filtered(),(item:TaskSummary) => {
            Button('#'+item.taskId+' · '+(item.invited ? '待响应' : taskLabel(item.phase))+' · '+item.title).enabled(!this.busy && !this.retry && !this.sending)
              .onClick(() => { this.choose(String(item.taskId)); this.run() })
          },(item:TaskSummary) => JSON.stringify(item))
        }
        Row() {
          TextInput({text:this.target,placeholder:'任务编号'}).type(InputType.Number).layoutWeight(1)
            .onChange((s:string) => { if (s !== this.target) this.choose(s) })
          Button('读取 / 刷新').onClick(() => { this.run() })
        }.enabled(!this.busy && !this.retry && !this.sending)
      }
      }.width(this.wide ? '39%' : '100%').padding(6)
      Column({space:10}) {
      if (this.note) { Text(this.note).fontColor('#963B21') }
      if (this.busy) { Text('同步中…') }
      if (this.retry) {
        Button('重试上次操作').enabled(!this.busy).onClick(() => { this.run() })
      } else if (this.task && this.task.taskId === Number(this.target)) {
        Text(this.task.role === 'PUBLISHER' ? '发布人视角' : '接单方视角').fontColor('#006D64')
        TaskCard({task:this.task})
        if (!this.preview && handoffRole(this.task,this.account)) {
          Button('私密交接').enabled(!this.busy && !this.sending).onClick(() => { this.privatePage = true })
            .bindContentCover($$this.privatePage,this.handoffPage())
        }
        if (!this.preview && this.readable(this.task)) {
          Chat({rows:this.rows,pending:this.sending || this.busy,text:$text,account:this.account,send:() => { this.send() }})
        }
        Column({space:8}) {
          if (allowed(this.task,'FINISH') && this.task.selectedHelperId === this.actor()) {
            Button('提交完成').onClick(() => { this.run('FINISH') })
          }
          if (allowed(this.task,'CONFIRM_DONE')) {
            Button('确认已收到并完成订单').onClick(() => { this.run('CONFIRM_DONE') })
          }
          this.evaluation()
          if (allowed(this.task,'CANCEL')) {
            if (this.cancelling === this.task.card.cardId) {
              Text('取消任务 #' + this.task.taskId + ' 后无法继续招募，确定取消？').fontColor('#963B21')
              Button('保留任务').onClick(() => { this.cancelling = '' })
              Button('确认取消任务').backgroundColor('#963B21').onClick(() => {
                if (this.cancelling === this.task?.card.cardId) this.run('CANCEL')
              })
            } else {
              Button('取消任务').backgroundColor('#963B21').onClick(() => { this.cancelling = this.task?.card.cardId ?? '' })
            }
          }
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
      }.width(this.wide ? '61%' : '100%').padding(6)
    }.padding(10).width('100%').backgroundColor(Color.White).borderRadius(16)
  }
}
