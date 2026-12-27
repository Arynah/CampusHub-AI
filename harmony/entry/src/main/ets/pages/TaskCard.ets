import { Candidate, TaskView, checkCard, checkPublic, localTime } from '../services/Draft'

@Component
export struct TaskCard {
  @Prop task: TaskView


  private valid(): boolean {
    try {
      checkCard(this.task.card, this.task.phase)
      checkPublic(this.task.fields)
      return ['PUBLISHER','HELPER','VIEWER'].includes(this.task.role) && Array.isArray(this.task.candidates) &&
        this.task.candidates.every((c: Candidate) => Number.isSafeInteger(c.helperId) && typeof c.nickname === 'string')
    } catch {
      return false
    }
  }

  build() {
    Column({ space: 10 }) {
      if (!this.valid()) {
        Text('无法展示此卡片，请刷新任务').fontColor('#953F25')
      } else {
        Text('任务 #' + this.task.taskId + '   ·   v' + this.task.version).fontColor('#006D64')
        if (this.task.card.kind === 'CANDIDATES') {
          Text(this.task.role !== 'PUBLISHER' ? '等待发布人选择' : this.task.candidates.length ? '已响应的同学' : '等待同学响应').fontSize(20)
          ForEach(this.task.candidates, (c: Candidate) => {
            Text(c.nickname).fontSize(16)
          })
        } else if (this.task.card.kind === 'ORDER_PREVIEW') {
          Text('订单预览 · 尚未建单').fontSize(20)
          Text('接单人：' + (this.task.candidates.find((c: Candidate) => c.helperId === this.task.selectedHelperId)?.nickname ?? '待核对'))
          Text('最终确认后才会创建订单')
        } else {
          Text(this.task.phase === 'OPEN' ? '已发布，等待响应' : this.task.phase === 'ACCEPTED' ? '履约中' :
            this.task.phase === 'PENDING_CONFIRM' ? '等待发布人确认' : this.task.phase === 'COMPLETED' ? '订单已完成' : '已取消').fontSize(20)
          Text(this.task.orderId ? '订单 #' + this.task.orderId : '尚未建单').fontSize(14)
        }
        Text(this.task.fields.expressStation + ' → ' + this.task.fields.location)
        Text(this.task.fields.packageCount + ' 件 · ¥' + ((this.task.fields.rewardFen ?? 0) / 100).toFixed(2))
        Text('最晚送达 ' + localTime(this.task.fields.deadline))
      }
    }.width('100%').padding(16).alignItems(HorizontalAlign.Start).backgroundColor('#DBEFE8').borderRadius(16)
  }
}
