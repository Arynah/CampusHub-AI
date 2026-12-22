import { Session, TaskSummary } from './Contract'

// Explicit preview only. Never called from network error handling.
export class FakeCampusApi {
  static profile(): Session {
    return { nickname: '预览同学', userId: 101, token: '' }
  }
  static tasks(): TaskSummary[] {
    return [
      { taskId: 81, title: '北门驿站代取两件快递', phase: 'OPEN' },
      { taskId: 82, title: '图书馆东门交接一个包裹', phase: 'OPEN' }
    ]
  }
}
