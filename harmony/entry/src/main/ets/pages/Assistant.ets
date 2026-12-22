import { CampusApi } from '../services/CampusApi'
import { Draft, Editor, Fields, Turn, localTime, safeInput, simulate, validate } from '../services/Draft'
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
  private serial: number = 0
  private lastBody: string = ''
  private requestKey: string = ''

  aboutToDisappear(): void { this.cancel() }

  private cancel(): void {
    this.serial++
    this.api?.cancel()
    this.busy = false
    this.info = '已停止等待，原输入已保留。服务端可能已处理，请先核对。'
  }

  private async send(): Promise<void> {
    if (this.busy) return
    const n = ++this.serial
    const before = this.draft
    const turn: Turn = { version: before?.version ?? 0 }
    if (before) turn.draftId = before.draftId
    this.info = ''
    try {
      if (this.form) {
        const p = this.edit.diff(before?.fields ?? new Fields())
        if (JSON.stringify(p) === '{}') {
          this.dirty = false
          this.info = '没有变化'
          return
        }
        if (before && (!before.card.actions.includes('PATCH') ||
          Object.keys(p).some((key: string) => !before.card.editable.includes(key)))) {
          throw new Error('当前卡片不允许这项编辑，请通过对话修正')
        }
        if (before || this.preview) turn.patch = p
        else turn.text = '帮我代取快递，不公开宿舍号。' + (p.expressStation ? '取件站：' + p.expressStation : '') +
          (p.packageCount ? '，' + p.packageCount + '件' : '') + (p.location ? '，交接点：' + p.location : '') +
          (p.deadline ? '，最晚送达：' + p.deadline : '') + (p.rewardFen !== undefined && p.rewardFen !== null ? '，报酬' + p.rewardFen / 100 + '元' : '')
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
      let conflict = false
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
          next = await api.readDraft(this.token, before.draftId)
          conflict = true
        }
      }
      if (this.serial !== n) return
      validate(next, before)
      this.draft = next
      this.requestKey = ''
      this.lastBody = ''
      if (conflict) {
        this.info = '草稿已更新，已读取最新版本。请核对后重新修改。'
        return
      }
      this.edit = new Editor(next.fields)
      this.dirty = false
      this.history = this.history.concat([this.form ? '已保存表单修改' : (turn.text ?? '')]).slice(-4)
      if (!this.form) this.text = ''
      this.form = false
    } catch (err) {
      if (this.serial !== n) return
      this.info = (err as Error).message
      if (this.info.startsWith('HTTP 401')) this.logout()
    } finally {
      if (n === this.serial) this.busy = false
    }
  }

  @Builder
  input(label: string, value: string, update: (v: string) => void) {
    Text(label).fontSize(13).fontColor('#516971').width('100%')
    TextInput({ text: value, placeholder: label }).fontColor(DARK).backgroundColor('#EFF5F3')
      .borderRadius(10).enabled(!this.busy).onChange((s: string) => { update(s); this.dirty = true })
  }

  build() {
    Column({ space: 12 }) {
      if (this.preview) {
        Text('模拟数据 · 支持北门、件数、图书馆门口和元，时间请手填').fontColor(GREEN).fontSize(13)
      }
      if (this.draft) {
        Column({ space: 8 }) {
        Text((this.draft.mode === 'rule' ? '规则模式' : '助手') + '   /   草稿 ' + this.draft.draftId + ' · v' + this.draft.version)
        .fontSize(13).fontColor(GREEN)
        Text(this.draft.card.title).fontSize(19).fontWeight(FontWeight.Bold).fontColor(DARK)
        Text('取件站   ' + (this.draft.fields.expressStation || '待补充') + '    ·    ' + (this.draft.fields.packageCount ?? '待补充') + ' 件').fontColor(DARK)
        Text('交接点   ' + (this.draft.fields.location || '待补充')).fontColor(DARK)
        Text('最晚送达   ' + (localTime(this.draft.fields.deadline) || '待补充')).fontColor(DARK)
        Text('报酬   ' + (this.draft.fields.rewardFen === null ? '待补充' : '¥' + (this.draft.fields.rewardFen / 100).toFixed(2))).fontColor(DARK)
        Text((this.draft.phase === 'READY' ? '待确认，尚未发布' : '待补充') + (this.draft.fields.hideDorm ? '  ·  不公开宿舍号' : '')).fontColor(GREEN)
        }.width('100%').alignItems(HorizontalAlign.Start).padding(16).backgroundColor('#DBEFE8').borderRadius(16)
      }
      Row() {
        Text(this.form ? '手填需求' : '对话修改').fontSize(18).fontColor(DARK).fontWeight(FontWeight.Bold)
        Blank()
        Button(this.form ? '切换到对话' : '手填表单').fontColor(GREEN).backgroundColor(Color.Transparent)
          .enabled(!this.busy).onClick(() => { this.form = !this.form; this.info = '' })
      }.width('100%')
      if (this.form) {
        this.input('取件站', this.edit.station, (s: string) => { this.edit.station = s })
        this.input('件数', this.edit.count, (s: string) => { this.edit.count = s })
        this.input('公开交接点', this.edit.location, (s: string) => { this.edit.location = s })
        this.input('最晚送达 · 北京时间 YYYY-MM-DD HH:mm', this.edit.time, (s: string) => { this.edit.time = s })
        this.input('报酬（元）', this.edit.reward, (s: string) => { this.edit.reward = s })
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
      if (this.info) { Text(this.info).fontColor('#A33224').fontSize(14) }
      Button(this.busy ? '停止等待' : (this.form ? '保存修改' : '发送')).width('100%').backgroundColor(GREEN)
        .onClick(() => { if (this.busy) this.cancel(); else this.send() })
    }.width('100%').backgroundColor(Color.White).borderRadius(20).padding(16)
  }
}
