import { http } from '@kit.NetworkKit';

interface Reply {
  message: string;
  trace: string;
  mode: string;
  count: number;
}

@Entry
@Component
struct Index {
  @State text: string = '帮我找一个今晚顺路取快递的人';
  @State result: string = '正在检查本机连接…';
  @State status: string = '连接中';
  @State busy: boolean = false;

  aboutToAppear(): void {
    this.query(false);
  }

  async query(send: boolean): Promise<void> {
    if (this.busy || (send && !this.text.trim())) return;
    this.busy = true;
    const client = http.createHttp();
    try {
      const options: http.HttpRequestOptions = {
        method: send ? http.RequestMethod.POST : http.RequestMethod.GET,
        header: { 'Content-Type': 'application/json' },
        connectTimeout: 5000, readTimeout: 25000, usingCache: false
      };
      if (send) options.extraData = JSON.stringify({ text: this.text.trim() });
      const response = await client.request('http://127.0.0.1:13000/api/campus/' + (send ? 'ask' : 'status'), options);
      if (response.responseCode !== 200) throw new Error('HTTP ' + response.responseCode);
      const reply: Reply = JSON.parse(response.result as string) as Reply;
      this.status = '已连接   /   MySQL   /   ' + reply.count + ' 条跑腿需求';
      this.result = reply.message + '\n\n' + reply.mode + '   ·   ' + reply.trace;
    } catch (err) {
      this.status = '连接失败';
      this.result = '请检查后端及 HDC 端口映射，再点击重试。' + JSON.stringify(err);
    } finally {
      client.destroy();
      this.busy = false;
    }
  }

  build() {
    Scroll() {
      Column({space: 18}) {
        Text('CampusHub').fontSize(32).fontWeight(FontWeight.Bold).fontColor('#143F42')
        Text(this.status).fontColor('#126C64').fontSize(14)
        Text('今天需要什么帮助？').fontSize(21).fontWeight(FontWeight.Medium).margin({top:24}).fontColor('#163436')
        TextArea({text:this.text}).backgroundColor('#FFFFFF').fontColor('#173432').height(118).padding(16)
          .maxLength(240).onChange((v:string) => { this.text = v })
        Text('内容将发送至云端模型，请勿填写取件码或联系方式。').fontSize(13).fontColor('#506963')
        Button(this.busy ? '请稍候…' : '发送').width('100%').height(48).backgroundColor('#006C60')
          .id('sendCampus').enabled(!this.busy).onClick(() => { this.query(true) })
        Text(this.result).fontSize(16).lineHeight(25).width('100%').padding(18).fontColor('#153D3A').backgroundColor('#E0F2EA').borderRadius(16)
        Button('重新检查连接').fontColor('#126C64').backgroundColor(Color.Transparent)
          .enabled(!this.busy).onClick(() => { this.query(false) })
      }.width('100%').padding(24).alignItems(HorizontalAlign.Start)
    }.align(Alignment.Top).width('100%').height('100%').backgroundColor('#F3F7F6')
  }
}
