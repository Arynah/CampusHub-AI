import { Message } from '../services/Events'

@Component
export struct Chat {
  @Prop rows: Message[]
  @Prop pending: boolean
  @Link text: string
  account: number = 0
  send: () => void = () => {}

  build() {
    Column({space:10}) {
      Text('订单会话').fontWeight(FontWeight.Bold)
      Text('请勿发送取件码或联系方式').fontSize(13).fontColor('#506A73')
      ForEach(this.rows,(m:Message) => {
        Text((m.senderId === this.account ? '我' : '对方') + ' · ' + m.text)
          .padding(10).borderRadius(10).backgroundColor(m.senderId === this.account ? '#DBEFE8' : '#EFF5F3')
      },(m:Message) => JSON.stringify(m))
      TextInput({text:this.text,placeholder:'输入任务消息'}).enabled(!this.pending)
        .onChange((s:string) => { this.text = s })
      Button(this.pending ? '发送中…' : '发送').enabled(!this.pending && !!this.text.trim())
        .backgroundColor('#006D64').onClick(() => this.send())
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
