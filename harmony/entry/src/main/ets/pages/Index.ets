import { webview } from '@kit.ArkWeb'
import { WorkflowPanel } from './WorkflowPanel'
import { Assistant } from './Assistant'
import { CampusApi, DEFAULT_HOST } from '../services/CampusApi'
import { taskLabel, Account, Registration, Session, TaskSummary } from '../services/Contract'
import { FakeCampusApi } from '../services/FakeCampusApi'

const INK: string = '#152F39'
const MUTED: string = '#506A73'
const TEAL: string = '#006D64'

@Entry
@Component
struct Index {
  @State wide: boolean = false
  @State help: boolean = false
  private controller: webview.WebviewController = new webview.WebviewController()
  onBackPress(): boolean {
    if (this.help) { this.help = false; return true }
    if (this.tab !== 0) { this.tab = 0; return true }
    return false
  }

  @State host: string = DEFAULT_HOST
  @State v1: boolean = true
  @State studentId: string = ''
  @State password: string = ''
  @State nickname: string = ''
  @State college: string = ''
  @State campus: string = ''
  @State year: string = ''
  @State gender: string = ''
  @State registerMode: boolean = false
  @State configure: boolean = false
  @State preview: boolean = false
  @State busy: boolean = false
  @State info: string = ''
  @State problem: string = ''
  @State userId: number = 0
  @State nameLabel: string = ''
  @State target: string = ''
  @State tab: number = 0
  @State invites: number = 0
  @State tasks: TaskSummary[] = []
  private sessionHost: string = DEFAULT_HOST
  private sessionToken: string = ''
  private epoch: number = 0

  private reset(): void {
    this.help = false
    AppStorage.setOrCreate('requestedTask','')
    this.epoch++
    this.userId = 0
    this.nameLabel = ''
    this.sessionHost = DEFAULT_HOST
    this.sessionToken = ''
    this.studentId = ''
    this.password = ''
    this.nickname = ''
    this.year = ''
    this.gender = ''
    this.college = ''
    this.campus = ''
    this.target = ''
    this.invites = 0
    this.tasks = []
    this.tab = 0
    this.preview = false
    this.registerMode = false
    this.configure = false
    this.busy = false
    this.problem = ''
    this.info = ''
  }

  private enter(user: Session): void {
    this.password = ''
    this.nameLabel = user.nickname
    this.userId = user.userId
    this.sessionToken = user.token
    this.info = ''
    this.problem = ''
    this.configure = false
  }

  private async run(action: string): Promise<void> {
    if (this.busy) return
    const ticket = this.epoch
    this.busy = true
    this.problem = ''
    this.info = ''
    try {
      const endpoint = this.userId > 0 ? this.sessionHost : this.host
      const api = new CampusApi(endpoint)
      if (action === 'ping') {
        await api.ping()
        if (ticket === this.epoch) this.info = '服务已响应 · HTTP 200'
        return
      }
      if (action === 'auth') {
        if (!/^\d{9}$/.test(this.studentId) || this.password.length < 6) {
          throw new Error('请填写 9 位学号和至少 6 位密码')
        }
        if (this.registerMode) {
          if (!this.nickname.trim() || !this.college.trim() || !this.campus.trim() ||
            !/^\d{4}$/.test(this.year) || !this.gender) {
            throw new Error('请补全个人信息，入学年份为四位数字')
          }
          const form: Registration = {
            studentId: this.studentId, password: this.password, nickname: this.nickname.trim(),
            college: this.college.trim(), campus: this.campus.trim(),
            enrollmentYear: Number(this.year), gender: this.gender
          }
          await api.register(form)
          if (ticket !== this.epoch) return
          this.registerMode = false
          this.password = ''
          this.info = '注册成功，请重新输入密码登录'
          return
        }
        const credentials: Account = { studentId: this.studentId, password: this.password }
        const user = await api.login(credentials)
        if (ticket !== this.epoch) return
        this.sessionHost = endpoint
        this.enter(user)
      }
      const items = await api.tasks(this.sessionToken, this.v1)
      if (ticket === this.epoch) this.tasks = items
    } catch (err) {
      if (ticket !== this.epoch) return
      const message = (err as Error).message ?? ''
      if (message.startsWith('HTTP 401') && this.userId > 0) this.reset()
      this.problem = message.startsWith('HTTP ') || /[\u4e00-\u9fff]/.test(message) ?
        message : '服务不可达，请检查地址、后端及 HDC 端口映射'
    } finally {
      if (ticket === this.epoch) this.busy = false
    }
  }

  @Builder
  field(label: string, value: string, change: (value: string) => void, type: InputType) {
    TextInput({ placeholder: label, text: value }).type(type)
      .backgroundColor('#F1F5F6').fontColor(INK).placeholderColor(MUTED)
      .height(48).borderRadius(12).onChange(change).enabled(!this.busy)
  }

  @Builder
  notice() {
    if (this.problem || this.info) {
      Text(this.problem || this.info).fontSize(14).fontColor(this.problem ? '#A33224' : TEAL).width('100%')
    }
  }

  @Builder
  account() {
    Column({ space: 14 }) {
      Text(this.registerMode ? '创建测试账号' : '登录校园互助').fontSize(24).fontWeight(FontWeight.Bold).fontColor(INK)
        .width('100%')
      Text('联调环境，请仅使用虚构测试资料').fontSize(14).fontColor(MUTED).width('100%')
      this.field('学号 · 9 位数字', this.studentId, (v: string) => { this.studentId = v }, InputType.Number)
      this.field('密码 · 至少 6 位', this.password, (v: string) => { this.password = v }, InputType.Password)
      if (this.registerMode) {
        this.field('昵称', this.nickname, (v: string) => { this.nickname = v }, InputType.Normal)
        this.field('学院', this.college, (v: string) => { this.college = v }, InputType.Normal)
        this.field('校区', this.campus, (v: string) => { this.campus = v }, InputType.Normal)
        this.field('入学年份 · 四位数字', this.year, (v: string) => { this.year = v }, InputType.Number)
        Row({ space: 10 }) {
          Text('性别').fontColor(MUTED)
          ForEach(['男', '女'], (item: string) => {
            Button(item).backgroundColor(this.gender === item ? TEAL : '#E6EEEF')
              .fontColor(this.gender === item ? Color.White : INK).enabled(!this.busy)
              .onClick(() => { this.gender = item })
          })
        }.width('100%')
      }
      this.notice()
      Button(this.busy ? '请求中…' : (this.registerMode ? '注册' : '登录'))
        .backgroundColor(TEAL).width('100%').height(48).enabled(!this.busy)
        .onClick(() => { this.run('auth') })
      Button(this.registerMode ? '返回登录' : '注册新账号').backgroundColor(Color.Transparent)
        .fontColor(TEAL).enabled(!this.busy).onClick(() => {
          this.registerMode = !this.registerMode
          this.password = ''
          this.problem = ''
          this.info = ''
        })
    }.padding(22).backgroundColor(Color.White).borderRadius(22).width('100%')
    Row() {
      Button(this.configure ? '收起设置' : '服务设置').backgroundColor(Color.Transparent)
        .fontColor(MUTED).onClick(() => { this.configure = !this.configure })
      Blank()
      Button('预览模拟数据').backgroundColor(Color.Transparent).fontColor(TEAL)
        .enabled(!this.busy).onClick(() => {
          this.reset()
          this.preview = true
          this.enter(FakeCampusApi.profile())
          this.tasks = FakeCampusApi.tasks()
        })
    }.width('100%')
    if (this.configure) {
      Column({ space: 12 }) {
        Text('教师版服务地址 · 不含 /api').fontColor(MUTED).fontSize(14).width('100%')
        this.field('http://主机:端口', this.host, (v: string) => {
          this.host = v
          this.info = ''
          this.problem = ''
          this.password = ''
        }, InputType.Normal)
        Row() {
          Text('启用 v1 广场').fontColor(INK)
          Blank()
          Toggle({ type: ToggleType.Switch, isOn: this.v1 }).enabled(!this.busy)
            .selectedColor(TEAL).onChange((on: boolean) => { this.v1 = on })
        }.width('100%')
        Button('检查连接 /api/ping').width('100%').backgroundColor(INK)
          .enabled(!this.busy).onClick(() => { this.run('ping') })
      }.backgroundColor(Color.White).padding(18).borderRadius(18)
    }
  }

  @Builder
  workspace() {
    Flex({wrap:FlexWrap.Wrap,justifyContent:FlexAlign.SpaceBetween}) {
      Button('助手').backgroundColor(this.tab === 2 ? TEAL : Color.Transparent)
        .fontColor(this.tab === 2 ? Color.White : MUTED).onClick(() => { this.tab = 2 })
      Button('广场').backgroundColor(this.tab === 0 ? TEAL : Color.Transparent)
        .fontColor(this.tab === 0 ? Color.White : MUTED).onClick(() => { this.tab = 0; if (!this.preview && !this.busy) this.run('refresh') })
      Button(this.invites ? '协作·'+this.invites : '协作').padding({left:10,right:10}).backgroundColor(this.tab === 3 ? TEAL : Color.Transparent)
        .fontColor(this.tab === 3 ? Color.White : MUTED).onClick(() => { this.tab = 3 })
      Button('个人').backgroundColor(this.tab === 1 ? TEAL : Color.Transparent)
        .fontColor(this.tab === 1 ? Color.White : MUTED).onClick(() => { this.tab = 1 })
      Button('退出').backgroundColor(Color.Transparent).fontColor(MUTED)
        .onClick(() => { this.reset() })
    }.width('100%')
    Assistant({ account:this.userId, preview: this.preview, token: this.sessionToken, host: this.sessionHost,
      onPublished: (id: number, title: string) => {
        const row: TaskSummary = { taskId: id, title: title, phase: 'OPEN' }
        this.tasks = [row].concat(this.tasks.filter((item: TaskSummary) => item.taskId !== id))
      }, logout: () => { this.reset() } })
      .visibility(this.tab === 2 ? Visibility.Visible : Visibility.None)
    WorkflowPanel({invites:$invites,tab:$tab,wide:this.wide,account:this.userId,
      removePublic:(id:number) => { this.tasks = this.tasks.filter((item:TaskSummary) => item.taskId !== id) },
      expired:() => { this.reset(); this.problem = '登录已过期，请重新登录' },target:$target,preview:this.preview,host:this.sessionHost,token:this.sessionToken,
      logout:() => { this.reset() }}).visibility(this.tab === 3 ? Visibility.Visible : Visibility.None)
    if (this.tab === 1) {
      Column({ space: 12 }) {
        Text(this.nameLabel).fontSize(24).fontWeight(FontWeight.Bold).fontColor(INK)
        Button('离线帮助').onClick(() => { this.help = !this.help })
        if (this.help) {
          Web({src:$rawfile('help.html'),controller:this.controller}).javaScriptAccess(false)
            .onlineImageAccess(false).width('100%').height(320)
        }
        Text('用户 ID  ' + this.userId).fontColor(TEAL)
        Text(this.preview ? '模拟账号' : this.sessionHost).fontColor(MUTED).fontSize(14)
      }.width('100%').padding(26).backgroundColor(Color.White).borderRadius(18)
    } else if (this.tab === 0) {
      Row() {
        Text(this.preview ? '模拟数据' : (this.v1 ? 'v1 广场' : '教师版广场'))
          .fontColor(MUTED).fontSize(14)
        Blank()
        if (!this.preview) {
          Button(this.busy ? '同步中…' : '刷新').enabled(!this.busy)
            .fontColor(TEAL).backgroundColor(Color.Transparent).onClick(() => { this.run('refresh') })
        }
      }.width('100%')
      this.notice()
      if (!this.busy && !this.problem && this.tasks.length === 0) {
        Text('还没有公开需求').padding(36).fontColor(MUTED)
      }
      ForEach(this.tasks, (task: TaskSummary) => {
        Column({ space: 10 }) {
          Text(task.title).fontSize(18).fontWeight(FontWeight.Medium).fontColor(INK)
          Text('任务 #' + task.taskId + '   ·   ' + taskLabel(task.phase)).fontColor(MUTED).fontSize(13)
          if (this.preview ? task.taskId === 81 : this.v1) {
            Button('查看详情').fontColor(TEAL).backgroundColor(Color.Transparent)
              .onClick(() => {
                if (this.preview) this.tab = 3
                else AppStorage.setOrCreate('requestedTask',String(task.taskId))
              })
          }
        }.alignItems(HorizontalAlign.Start).width('100%').padding(20)
          .borderRadius(18).backgroundColor(Color.White)
      }, (task: TaskSummary) => JSON.stringify(task))
    }
  }

  build() {
    Scroll() {
      Column({ space: 14 }) {
        Text('CampusHub').fontSize(34).fontWeight(FontWeight.Bold).fontColor(INK).width('100%')
        Text(this.preview ? '校园互助   /   模拟数据' : '校园互助   /   快递代取')
          .fontSize(15).fontColor(TEAL).width('100%').margin({ bottom: 12 })
        if (this.userId === 0) {
          this.account()
        } else {
          this.workspace()
        }
      }.width('100%').constraintSize({ maxWidth: this.wide && this.tab === 3 ? 1080 : 560 }).padding({ left: 22, right: 22, top: 52, bottom: 44 })
    }.onAreaChange((_old:Area,area:Area) => { this.wide = Number(area.width) >= 720 }).align(Alignment.Top).width('100%').height('100%').backgroundColor('#EFF5F3')
  }
}
