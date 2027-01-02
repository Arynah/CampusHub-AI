import { util } from '@kit.ArkTS'
import { CampusApi } from '../services/CampusApi'
import { Snapshot, handoffRole } from '../services/Workflow'

@Component
export struct Handoff {
  @Prop task: Snapshot
  account: number = 0
  host: string = ''
  token: string = ''
  back: () => void = () => {}
  expired: () => void = () => {}
  @State input: string = ''
  @State revealed: string = ''
  @State notice: string = ''
  @State busy: boolean = false
  private api?: CampusApi
  private timer: number = -1
  private closed: boolean = false
  private shareKey: string = ''

  aboutToDisappear(): void {
    this.clear()
  }

  private clear(): void {
    this.closed = true
    clearTimeout(this.timer)
    this.api?.cancel()
    this.input = ''
    this.revealed = ''
    this.shareKey = ''
  }

  private async submit(): Promise<void> {
    const role = handoffRole(this.task,this.account)
    if (this.busy || this.closed || !role) return
    this.busy = true
    this.notice = ''
    try {
      this.api = new CampusApi(this.host)
      if (role === 'share') {
        if (!this.shareKey) this.shareKey = util.generateRandomUUID(true)
        await this.api.share(this.token,this.task.taskId,this.input.trim(),this.shareKey)
        if (this.closed) return
        this.input = ''
        this.shareKey = ''
        this.notice = '已分享给当前接单人。再次分享会替换原码。'
      } else {
        const code = await this.api.pickup(this.token,this.task.taskId)
        if (this.closed) return
        this.revealed = code
        this.timer = setTimeout(() => { this.revealed = '' },15000)
      }
    } catch (err) {
      if (this.closed) return
      const msg = (err as Error).message
      if (msg.startsWith('HTTP 401')) {
        this.clear()
        this.expired()
      } else if (msg.startsWith('HTTP 403')) {
        this.input = ''
        this.notice = '当前订单已无法交接，请返回刷新'
      } else {
        this.notice = msg.startsWith('HTTP 404') ? '暂未分享取件码' : '交接未确认，请检查网络后重试'
      }
    } finally {
      if (!this.closed) this.busy = false
    }
  }

  build() {
    Scroll() {
      Column({space:20}) {
        Button('返回协作').onClick(() => { this.clear(); this.back() })
        Text('私密交接').fontSize(28).fontWeight(FontWeight.Bold).fontColor('#152F39')
        Text('任务 #' + this.task.taskId + '  ·  订单 #' + this.task.orderId).fontColor('#006D64')
        Text('仅用于课程演示，请使用虚构取件码。不要在聊天或评价中发送。').fontColor('#506A73')
        if (this.notice) { Text(this.notice).fontColor('#152F39') }
        if (handoffRole(this.task,this.account) === 'share') {
          TextInput({text:this.input,placeholder:'输入虚构取件码'}).type(InputType.Password)
            .maxLength(50).enableAutoFill(false).copyOption(CopyOptions.None).enabled(!this.busy)
            .onChange((value:string) => { this.input = value; this.shareKey = ''; if (value) this.notice = '' })
          Button('分享给接单人').width('100%').backgroundColor('#006D64')
            .enabled(!this.busy && !!this.input.trim()).onClick(() => { this.submit() })
        } else if (handoffRole(this.task,this.account) === 'read') {
          if (this.revealed) {
            Text(this.revealed).fontSize(26).fontColor('#152F39').privacySensitive(true).copyOption(CopyOptions.None)
            Button('立即隐藏').onClick(() => { clearTimeout(this.timer); this.revealed = '' })
          } else {
            Button('查看取件码 · 15 秒后隐藏').width('100%').backgroundColor('#006D64')
              .enabled(!this.busy).onClick(() => { this.submit() })
          }
        }
      }.padding(24).width('100%').constraintSize({maxWidth:560}).alignItems(HorizontalAlign.Start)
    }.align(Alignment.Top).padding({top:48}).width('100%').height('100%').backgroundColor('#EFF5F3')
  }
}
