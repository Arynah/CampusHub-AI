import { common } from '@kit.AbilityKit'
import { LocalStore } from '../services/LocalStore'
import { CampusApi } from '../services/CampusApi'
import { TaskCard } from './TaskCard'
import { modeLabel, fieldChanges, restoreDraft, recover, checkCard, Intent, TaskView, command, publication, Draft, Editor, Fields, Turn, localTime, safeInput, simulate, validate } from '../services/Draft'
import { util } from '@kit.ArkTS'

const GREEN: string = '#006D64'
const DARK: string = '#152F39'

@Component
export struct Assistant {
  @Prop host: string
  @Prop preview: boolean
  token: string = ''
  logout: () => void = () => {}
  @State draft: Draft | undefined = undefined
  @State edit: Editor = new Editor(new Fields())
  @State text: string = ''
  @State form: boolean = false
  @State dirty: boolean = false
  @State busy: boolean = false
  @State info: string = ''
  @State history: string[] = []
  private api?: CampusApi
  @State published: TaskView | undefined = undefined
  @State processing: boolean = false
  @State retry: string = ''
  @State invalid: boolean = false
  @State past: string[] = []
  @State fault: string = ''
  private intent: Intent = new Intent()
  private fakeId: number = 1000
  onPublished: (id: number, title: string) => void = () => {}
  private serial: number = 0
  private lastBody: string = ''
  private requestKey: string = ''

  account: number = 0
  private store?: LocalStore
  @State resumeId: number = 0
  @State changes: string = ''
  aboutToAppear(): void {
    if (this.preview) return
    try {
      this.store = new LocalStore(this.getUIContext().getHostContext() as common.UIAbilityContext,this.host,this.account)
      this.resumeId = this.store.lastDraft()
    } catch { this.info = '本机暂时无法恢复草稿' }
  }

  private saveId(id:number): void {
    this.resumeId = 0
    try { this.store?.rememberDraft(id) } catch { this.info = '本机未保存草稿编号' }
  }

  private async resume(): Promise<void> {
    if (this.busy || !this.resumeId || this.dirty || this.text.trim()) return
    const serial = ++this.serial
    this.busy = true
    try {
      this.api = new CampusApi(this.host)
      const result = await this.api.readDraft(this.token,this.resumeId)
      if (serial !== this.serial) return
      const d = restoreDraft(result,this.resumeId)
      if (!d) {
        this.saveId(0)
        this.info = '该草稿已结束，请在协作页查看任务'
        return
      }
      this.draft = d
      this.edit = new Editor(d.fields)
      this.invalid = false
      this.form = !!d.conflicts?.length || !!d.fallbackReason
      this.resumeId = 0
      this.info = '已从服务端恢复，请核对后再操作'
    } catch (e) {
      if (serial !== this.serial) return
      this.info = (e as Error).message
      if (/^HTTP (403|404)/.test(this.info)) this.saveId(0)
      if (this.info.startsWith('HTTP 401')) this.logout()
    } finally {
      if (serial === this.serial) this.busy = false
    }
  }

  aboutToDisappear(): void { this.cancel() }

  private cancel(): void {
    this.serial++
    this.invalid = true
    this.api?.cancel()
    this.busy = false
    this.info = '已停止等待，原输入已保留。服务端可能已处理，请先核对。'
  }

  private remember(): void {
    const d = this.draft
    if (d) this.past = this.past.concat(['已过期 · v' + d.version + ' · ' + d.card.title + ' · ' +
      (d.fields.packageCount ?? '待定') + ' 件 · ' + (d.fields.rewardFen === null ? '报酬待定' : '¥' + (d.fields.rewardFen / 100).toFixed(2))]).slice(-3)
  }

  private clear(): void {
    this.saveId(0)
    this.changes = ''
    this.draft = undefined
    this.text = ''
    this.edit = new Editor(new Fields())
    this.history = []
    this.form = false
    this.dirty = false
    this.invalid = false
    this.lastBody = ''
    this.fault = ''
    this.past = []
  }

  private async refreshDraft(api: CampusApi, previous: Draft, serial: number): Promise<void> {
    this.invalid = true
    const snapshot = await api.readDraft(this.token, previous.draftId)
    if (this.serial !== serial) return
    const result = recover(snapshot, previous)
    this.requestKey = ''
    this.lastBody = ''
    this.info = result.message
    if (result.draft) {
      this.remember()
      this.changes = ''
      this.draft = result.draft
      if (!this.dirty) this.edit = new Editor(result.draft.fields)
      this.invalid = false
      return
    }
    this.intent.end(true)
    this.retry = ''
    this.clear()
    if (result.task) {
      this.published = result.task
      this.onPublished(result.task.taskId, result.task.title)
    }
  }

  private async submit(seen: Draft, action: string): Promise<void> {
    const d = this.draft
    if (!d || this.busy || this.processing || this.invalid || this.dirty || this.text.trim()) return
    let body = ''
    try {
      body = JSON.stringify(command(d, seen, action))
    } catch (e) {
      this.info = (e as Error).message
      return
    }
    const id = ++this.serial
    this.processing = true
    this.info = ''
    try {
      const key = this.intent.begin(d.draftId + body, util.generateRandomUUID(true))
      let task: TaskView | undefined = undefined
      if (this.preview) {
        await new Promise<void>((resolve) => setTimeout(resolve, 350))
        if (this.fault === 'timeout' && action === 'PUBLISH') {
          this.fault = ''
          throw new Error('模拟超时')
        }
        if (action === 'PUBLISH') {
          task = {taskId: ++this.fakeId, version: 1, phase: 'OPEN', orderId: null,
            title: d.fields.expressStation + '代取' + d.fields.packageCount + '件快递', role: 'PUBLISHER', fields: d.fields, candidates: [], selectedHelperId: null,
            card: {schemaVersion: 1, cardId: 'mock-open', title: '模拟代取', kind: 'PROGRESS', actions: [], editable: []}}
        }
      } else {
        const api = new CampusApi(this.host)
        this.api = api
        task = await api.draftAction(this.token, d.draftId, body, key)
      }
      if (this.serial !== id) return
      if (action === 'PUBLISH') {
        if (!task) throw new Error('缺少任务回执')
        this.published = publication(task)
        this.onPublished(task.taskId, task.title)
      }
      this.intent.end(true)
      this.retry = ''
      this.clear()
      if (action === 'DISCARD') this.info = '草稿已放弃，未发布任务'
    } catch (e) {
      if (this.serial !== id) return
      const message = (e as Error).message
      const known = message.startsWith('HTTP 4')
      this.intent.end(known)
      this.retry = known ? '' : action
      this.info = known ? message : '结果未知，请先核对广场。如需重试将沿用原请求编号。'
      if (message.startsWith('HTTP 401')) this.logout()
      if (message.startsWith('HTTP 409')) {
        try {
          await this.refreshDraft(this.api!, d, id)
        } catch (err) {
          if (this.serial !== id) return
          if ((err as Error).message.startsWith('HTTP 401')) this.logout()
          this.info = '旧卡已停用，请核对任务广场。' + (err as Error).message
          this.form = true
        }
      }
    } finally {
      if (this.serial === id) this.processing = false
    }
  }

  private fieldName(field: string): string {
    const labels: Record<string,string> = { 'expressStation':'取件站','location':'公开交接点',
      'packageCount':'件数','rewardFen':'报酬','deadline':'最晚送达时间' }
    return labels[field]
  }

  private async send(confirm: string = ''): Promise<void> {
    if (this.busy || this.processing || this.retry) return
    const n = ++this.serial
    const before = this.draft
    const turn: Turn = { version: before?.version ?? 0 }
    if (before) turn.draftId = before.draftId
    this.info = ''
    try {
      if (this.form) {
        if (confirm && before && JSON.stringify(this.edit.diff(before.fields)) !== '{}') {
          throw new Error('请先保存或撤销未提交的修改')
        }
        const p = this.edit.diff(before?.fields ?? new Fields(),confirm)
        if (JSON.stringify(p) === '{}') {
          this.dirty = false
          this.info = '没有变化'
          return
        }
        if (!before || before.fields.subType === null) p.subType = 'EXPRESS'
        if (before && (!before.card.actions.includes('PATCH') ||
          Object.keys(p).some((key: string) => !before.card.editable.includes(key)))) {
          throw new Error('当前卡片不允许这项编辑，请通过对话修正')
        }
        turn.patch = p
      } else {
        if (this.dirty) throw new Error('手填内容尚未保存，请先回表单保存或撤销')
        turn.text = this.text.trim()
        if (!turn.text) throw new Error('请先描述你的取件需求')
        safeInput(turn.text)
      }
      const body = JSON.stringify(turn)
      if (body !== this.lastBody) {
        this.lastBody = body
        this.requestKey = util.generateRandomUUID(true)
      }
      this.busy = true
      let next: Draft
      if (this.preview) {
        next = simulate(before, turn)
      } else {
        const api = new CampusApi(this.host)
        this.api = api
        try {
          next = await api.turn(this.token, body, this.requestKey)
        } catch (err) {
          if (this.serial !== n) return
          if (!before || !(err as Error).message.startsWith('HTTP 409')) throw new Error((err as Error).message)
          await this.refreshDraft(api, before, n)
          return
        }
      }
      if (this.serial !== n) return
      this.invalid = true
      validate(next, before)
      this.remember()
      this.invalid = false
      this.changes = fieldChanges(next,before,turn.patch)
      this.saveId(next.draftId)
      this.draft = next
      this.requestKey = ''
      this.lastBody = ''
      this.edit = new Editor(next.fields)
      this.dirty = false
      this.history = this.history.concat([this.form ? '已保存表单修改' : (turn.text ?? '')]).slice(-4)
      if (!this.form) this.text = ''
      this.form = !!next.fallbackReason || !!next.conflicts?.length
      if (next.fallbackReason) this.info = (next.fallbackReason === 'TIMEOUT' ? '模型超时' :
        next.fallbackReason === 'NO_KEY' ? '服务端未配置模型密钥' : '模型暂不可用') + '，草稿已保留，请手动核对'
    } catch (err) {
      if (this.serial !== n) return
      this.invalid = true
      this.form = true
      this.info = (err as Error).message
      if (!this.info.startsWith('HTTP')) this.info = '已切换手填，保留原草稿。' + this.info
      if (this.info.startsWith('HTTP 401')) this.logout()
    } finally {
      if (n === this.serial) this.busy = false
    }
  }

  @Builder
  input(label: string, value: string, update: (v: string) => void) {
    Text(label).fontSize(13).fontColor('#516971').width('100%')
    TextInput({ text: value, placeholder: label }).fontColor(DARK).backgroundColor('#EFF5F3')
      .borderRadius(10).enabled(!this.busy).onChange((s: string) => { if (s !== value) { update(s); this.dirty = true } })
  }

  build() {
    Column({ space: 12 }) {
      if (this.resumeId && !this.draft) {
        Button('恢复上次草稿 #' + this.resumeId).enabled(!this.busy && !this.dirty && !this.text.trim())
          .onClick(() => { this.resume() })
        Text('仅恢复已提交的字段。创建新草稿将替换此入口。').fontSize(13).fontColor(DARK)
      }
      if (this.preview) {
        Text('模拟数据 · 支持北门、件数、图书馆门口和元，时间请手填').fontColor(GREEN).fontSize(13)
      }
      if (this.preview && !this.published && !this.processing && !this.busy && !this.retry) {
        Flex({ wrap: FlexWrap.Wrap, justifyContent: FlexAlign.SpaceBetween }) {
          Button('非法卡').fontSize(13).backgroundColor(DARK).onClick(() => {
            try {
              checkCard({ schemaVersion: 1, kind: 'CLARIFY', title: '测试', cardId: 'bad', editable: [], actions: ['PUBLISH'] }, 'DRAFT')
            } catch {
              this.invalid = true
              this.form = true
              this.info = '非法动作已拦截，已切换到手填'
            }
          })
          Button('模型停用').fontSize(13).backgroundColor(DARK).onClick(() => {
            this.form = true
            this.info = '模型不可用，请手填，原草稿已保留'
          })
          Button('旧卡').fontSize(13).backgroundColor(DARK).enabled(this.draft?.phase === 'READY' && !this.dirty && !this.form)
            .onClick(() => {
              const old = this.draft
              if (!old) return
              const next = simulate(old, { draftId: old.draftId, version: old.version,
                patch: { rewardFen: (old.fields.rewardFen ?? 0) + 100 } })
              this.remember()
              this.draft = next
              this.edit = new Editor(next.fields)
              try {
                command(next, old, 'PUBLISH')
              } catch {
                this.info = '报酬已增加 1 元，旧卡发布已拦截，请核对新版'
              }
            })
          Button('超时').fontSize(13).backgroundColor(DARK).onClick(() => {
            this.fault = 'timeout'
            this.info = '下次发布模拟超时'
          })
        }
        if (this.info) { Text(this.info).fontColor('#943721') }
      }
      if (this.published) {
        if (this.info) { Text(this.info).fontColor(GREEN) }
        TaskCard({ task: this.published })
        Button('再写一条需求').backgroundColor(GREEN).onClick(() => { this.published = undefined; this.info = '' })
      } else {
      if (this.draft) {
        Column({ space: 8 }) {
        if (this.changes) { Text(this.changes).fontSize(13).fontColor(GREEN) }
        Text(modeLabel(this.draft) + '   /   草稿 ' + this.draft.draftId + ' · v' + this.draft.version)
        .fontSize(13).fontColor(GREEN)
        Text(this.invalid ? '上次快照 · 已停用' : this.draft.card.title).fontSize(19).fontWeight(FontWeight.Bold).fontColor(DARK)
        Text('取件站   ' + (this.draft.fields.expressStation || '待补充') + '    ·    ' + (this.draft.fields.packageCount ?? '待补充') + ' 件').fontColor(DARK)
        Text('交接点   ' + (this.draft.fields.location || '待补充')).fontColor(DARK)
        Text('最晚送达   ' + (localTime(this.draft.fields.deadline) || '待补充')).fontColor(DARK)
        Text('报酬   ' + (this.draft.fields.rewardFen === null ? '待补充' : '¥' + (this.draft.fields.rewardFen / 100).toFixed(2))).fontColor(DARK)
        Text((this.draft.phase === 'READY' ? '待确认，尚未发布' : '待补充') + (this.draft.fields.hideDorm ? '  ·  不公开宿舍号' : '')).fontColor(GREEN)
        }.width('100%').alignItems(HorizontalAlign.Start).padding(16).backgroundColor('#DBEFE8').borderRadius(16)
      }
      if (this.draft && !this.invalid && !this.form && !this.busy) {
        if (this.draft.phase === 'READY') {
          Text('发布后，广场用户可见站点、件数、交接点、时间与报酬。请勿填写取件码。').fontSize(14).fontColor(DARK)
          if (this.draft.card.actions.includes('PUBLISH') && this.retry !== 'DISCARD') {
            Button(this.retry ? '核对后重试发布' : '确认发布需求').width('100%').backgroundColor(GREEN)
              .enabled(!this.processing && !this.dirty && !this.text.trim())
              .onClick(() => { if (this.draft) this.submit(this.draft, 'PUBLISH') })
          }
        }
        if (this.draft.card.actions.includes('DISCARD') && this.retry !== 'PUBLISH') {
          Button(this.retry ? '重试放弃草稿' : '放弃草稿').fontColor('#943721').backgroundColor(Color.Transparent)
            .enabled(!this.processing && !this.dirty && !this.text.trim())
            .onClick(() => { if (this.draft) this.submit(this.draft, 'DISCARD') })
        }
      }
      if (this.past.length) {
        Text(this.past[this.past.length - 1]).fontColor('#65777A').fontSize(12)
      }
      if (this.retry || this.processing) {
        Text(this.processing ? '提交中…' : this.info).fontColor('#943721')
      } else {
      Row() {
        Text(this.form ? '手填需求' : '对话修改').fontSize(18).fontColor(DARK).fontWeight(FontWeight.Bold)
        Blank()
        Button(this.form ? '切换到对话' : '代取快递手填表单').fontColor(GREEN).backgroundColor(Color.Transparent)
          .enabled(!this.busy).onClick(() => { this.form = !this.form; this.info = '' })
      }.width('100%')
      if (this.form) {
        this.input('取件站', this.edit.station, (s: string) => { this.edit.station = s })
        this.input('件数', this.edit.count, (s: string) => { this.edit.count = s })
        this.input('公开交接点', this.edit.location, (s: string) => { this.edit.location = s })
        this.input('最晚送达 · 北京时间 YYYY-MM-DD HH:mm', this.edit.time, (s: string) => { this.edit.time = s })
        this.input('报酬（元）', this.edit.reward, (s: string) => { this.edit.reward = s })
        if (this.draft && this.draft.conflicts?.length) {
          Text('若保留原值，请逐项确认。修改其他值后请先保存。').fontColor(DARK)
          ForEach(this.draft.conflicts,(field:string) => {
            if (['expressStation','location','packageCount','rewardFen','deadline'].includes(field)) {
              Button('确认当前' + this.fieldName(field)).enabled(!this.busy)
                .onClick(() => { this.send(field) })
            }
          })
        }
        Button('撤销本次编辑').fontColor(GREEN).backgroundColor(Color.Transparent).enabled(!this.busy)
          .onClick(() => { this.edit = new Editor(this.draft?.fields ?? new Fields()); this.dirty = false; this.info = '' })
      } else {
        ForEach(this.history, (line: string) => {
          Text(line).fontSize(14).fontColor('#516971').width('100%')
        }, (line: string, index: number) => String(index) + line)
        if (this.preview) {
          Button(this.draft ? '示例 · 改成两个' : '示例 · 北门三个快递').fontColor(GREEN)
            .backgroundColor('#DBEFE8').enabled(!this.busy).onClick(() => {
              this.text = this.draft ? '改成两个' : '我九点下课，帮我从北门取三个快递，别公开宿舍号'
            })
        }
        TextArea({ text: this.text, placeholder: '九点下课，北门三个快递，不公开宿舍号' })
          .height(96).fontColor(DARK).backgroundColor('#EFF5F3').enabled(!this.busy)
          .onChange((s: string) => { this.text = s })
        if (this.dirty) { Text('已保留手填内容，请先回表单保存或撤销').fontColor(GREEN) }
      }
      if (this.preview && !this.form && !this.dirty) {
        Button('模拟 · 补齐发布信息').fontColor(GREEN).backgroundColor('#DBEFE8').enabled(!this.busy)
          .onClick(() => {
            this.edit.station = '北门'
            this.edit.count = '2'
            this.edit.time = localTime(new Date(Date.now()+86400000).toISOString())
            this.edit.reward = '10'
            this.edit.location = '图书馆门口'
            this.text = ''
            this.form = true
            this.send()
          })

      }
      if (this.info) { Text(this.info).fontColor('#A33224').fontSize(14) }
      Button(this.busy ? '停止等待' : (this.form ? '保存修改' : '发送')).width('100%').backgroundColor(GREEN)
        .onClick(() => { if (this.busy) this.cancel(); else this.send() })
      }

      }
    }.width('100%').backgroundColor(Color.White).borderRadius(20).padding(16)
  }
}
