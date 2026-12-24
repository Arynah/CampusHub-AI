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

  aboutToAppear(): void {
    if (this.preview) {
      this.helper = '2'
      this.target = '81'
      this.task = this.demo.view(true)
    }
  }
  aboutToDisappear(): void {
    this.closed = true
    this.api?.cancel()
  }

  private async run(op: string = '', helper: number = 0, accepted?: boolean): Promise<void> {
    if (this.busy || this.closed) return
    const id = Number(this.target)
    if (!Number.isSafeInteger(id) || id <= 0) {
      this.note = '请输入任务编号'
      return
    }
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
      if (!this.closed) this.busy = false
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
        Row() {
          TextInput({text:this.target,placeholder:'任务编号'}).type(InputType.Number).layoutWeight(1)
            .onChange((s:string) => { this.target = s; this.task = undefined })
          Button('读取 / 刷新').onClick(() => { this.run() })
        }.enabled(!this.busy && !this.retry)
      }
      if (this.note) { Text(this.note).fontColor('#963B21') }
      if (this.busy) { Text('同步中…') }
      if (this.retry) {
        Button('重试上次操作').enabled(!this.busy).onClick(() => { this.run() })
      } else if (this.task && this.task.taskId === Number(this.target)) {
        Text(this.task.role === 'PUBLISHER' ? '发布人视角' : '接单方视角').fontColor('#006D64')
        TaskCard({task:this.task})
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
