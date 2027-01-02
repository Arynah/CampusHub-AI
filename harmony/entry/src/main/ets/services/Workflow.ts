import type { TaskView, Candidate } from './Draft'
import { Fields, safeInput, checkCard, checkPublic } from './Draft'

export interface Snapshot extends TaskView {
  invitationId: number | null
}

export interface Action {
  action: string
  version: number
  cardId: string
  helperId?: number
  invitationId?: number
  accepted?: boolean
}

function positive(n: number | null): boolean {
  return n !== null && Number.isSafeInteger(n) && n > 0
}

export function verify(t: Snapshot, id: number): Snapshot {
  if (!t || !positive(id) || t.taskId !== id || !positive(t.version) ||
    !['PUBLISHER','HELPER','VIEWER'].includes(t.role) || !Array.isArray(t.candidates) ||
    t.candidates.some((c: Candidate) => !positive(c.helperId) || typeof c.nickname !== 'string') ||
    (t.role !== 'PUBLISHER' && t.candidates.length > 0)) throw new Error('任务或角色信息异常')
  checkCard(t.card,t.phase)
  checkPublic(t.fields)
  if (['ACCEPTED','PENDING_CONFIRM','COMPLETED'].includes(t.phase) ? !positive(t.orderId) : t.orderId !== null)
    throw new Error('订单状态异常')
  return t
}

export function allowed(t: Snapshot, op: string): boolean {
  if (!t.card.actions.includes(op)) return false
  if (t.orderId !== null) {
    return positive(t.orderId) && ((op === 'FINISH' && t.role === 'HELPER' && positive(t.selectedHelperId) && t.phase === 'ACCEPTED') ||
      (op === 'CONFIRM_DONE' && t.role === 'PUBLISHER' && t.phase === 'PENDING_CONFIRM'))
  }
  if (t.role === 'PUBLISHER') {
    if (op === 'CANCEL') return ['OPEN','CHOOSING'].includes(t.phase)
    return (op === 'INVITE' && t.phase === 'OPEN') || (op === 'SELECT' && t.phase === 'CHOOSING') ||
      (t.phase === 'PREVIEW' && (op === 'BACK' || op === 'CONFIRM_ORDER'))
  }
  return t.phase === 'OPEN' && (op === 'RESPOND' ? positive(t.invitationId) :
    op === 'APPLY' && t.invitationId === null)
}

export function actionFor(t: Snapshot, op: string, helper: number = 0, accepted?: boolean): Action {
  verify(t,t.taskId)
  if (!allowed(t,op)) throw new Error('当前角色或卡片不能执行此操作')
  const a: Action = { action: op, version: t.version, cardId: t.card.cardId }
  if (op === 'RESPOND') {
    if (typeof accepted !== 'boolean') throw new Error('请明确是否同意')
    a.invitationId = t.invitationId!
    a.accepted = accepted
  } else if (['INVITE','SELECT','CONFIRM_ORDER'].includes(op)) {
    if (!positive(helper) || (op !== 'INVITE' && !t.candidates.some((c: Candidate) => c.helperId === helper)) ||
      (op === 'CONFIRM_ORDER' && helper !== t.selectedHelperId)) throw new Error('请核对接单人编号')
    a.helperId = helper
  }
  return a
}

export class DemoFlow {
  private phase: string = 'OPEN'
  private version: number = 1
  private invited: boolean = false
  private candidate: boolean = false
  private selected: number | null = null
  private order: number | null = null
  view(owner: boolean): Snapshot {
    const f = new Fields()
    f.expressStation = '北门驿站'
    f.location = '图书馆门口'
    f.deadline = new Date(Date.now() + 86400000).toISOString().slice(0,10) + 'T20:00:00+08:00'
    f.packageCount = 2
    f.rewardFen = 1000
    const phase = this.phase
    const actions: string[] = phase === 'OPEN' ? (owner ? (this.invited ? [] : ['INVITE']) :
      [this.invited ? 'RESPOND' : 'APPLY']) : phase === 'ACCEPTED' && !owner ? ['FINISH'] :
      phase === 'PENDING_CONFIRM' && owner ? ['CONFIRM_DONE'] : !owner ? [] :
      phase === 'CHOOSING' ? ['SELECT'] : phase === 'PREVIEW' ? ['BACK','CONFIRM_ORDER'] : []
    if (owner && ['OPEN','CHOOSING'].includes(phase)) actions.push('CANCEL')
    const candidates: Candidate[] = []
    if (owner && this.candidate) candidates.push({helperId: 2,nickname:'演示同学'})
    return {taskId:81,title:'北门驿站代取两件快递',fields:f,role:owner?'PUBLISHER':'HELPER',
      invitationId:!owner && this.invited ? 7 : null,phase:phase,version:this.version,
      orderId:this.order,selectedHelperId:this.selected,candidates:candidates,
      card:{schemaVersion:1,cardId:'t81-v'+this.version,title:'北门代取',editable:[],actions:actions,
        kind:phase === 'CHOOSING' ? 'CANDIDATES' : phase === 'PREVIEW' ? 'ORDER_PREVIEW' : 'PROGRESS'}}
  }
  run(owner: boolean, a: Action): Snapshot {
    const t = this.view(owner)
    if (JSON.stringify(actionFor(t,a.action,a.helperId,a.accepted)) !== JSON.stringify(a))
      throw new Error('旧卡已失效')
    if (a.action === 'CANCEL') {
      this.phase = 'CANCELLED'
      this.invited = false
      this.candidate = false
    } else if (a.action === 'INVITE') {
      if (a.helperId !== 2) throw new Error('模拟接单人编号为 2')
      this.invited = true
    } else if (a.action === 'RESPOND' || a.action === 'APPLY') {
      this.invited = false
      this.candidate = a.action === 'APPLY' || a.accepted === true
      if (this.candidate) this.phase = 'CHOOSING'
    } else if (a.action === 'SELECT') {
      this.selected = a.helperId!
      this.phase = 'PREVIEW'
    } else if (a.action === 'BACK') {
      this.selected = null
      this.phase = 'CHOOSING'
    } else if (a.action === 'CONFIRM_ORDER') {
      this.order = 901
      this.phase = 'ACCEPTED'
    } else if (a.action === 'FINISH') {
      this.phase = 'PENDING_CONFIRM'
    } else if (a.action === 'CONFIRM_DONE') {
      this.phase = 'COMPLETED'
    }
    this.version++
    return this.view(owner)
  }
}

export function targetId(value: string): number {
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : 0
}

export function canReview(t: Snapshot, user: number): boolean {
  return t.phase === 'COMPLETED' && positive(t.orderId) && positive(user) &&
    (t.role === 'PUBLISHER' || (t.role === 'HELPER' && t.selectedHelperId === user))
}

export interface Review {
  orderId: number
  star: number
  punctualScore: number
  communicationScore: number
  completionScore: number
  content: string
}

export function reviewFor(t: Snapshot, user: number, scores: number[], content: string): Review {
  verify(t,t.taskId)
  if (!canReview(t,user)) throw new Error('只有已完成订单的双方可以评价')
  if (scores.length !== 4 || scores.some((n:number) => !Number.isInteger(n) || n < 1 || n > 5))
    throw new Error('请为四项分别选择 1 至 5 星')
  if (content.length > 500) throw new Error('评价最多 500 字')
  safeInput(content)
  return {orderId:t.orderId!,star:scores[0],punctualScore:scores[1],communicationScore:scores[2],
    completionScore:scores[3],content:content.trim()}
}

export function handoffRole(t: Snapshot, user: number): string {
  if (t.phase !== 'ACCEPTED' || !positive(t.orderId) || !positive(t.selectedHelperId) || !positive(user)) return ''
  if (t.role === 'PUBLISHER' && t.selectedHelperId !== user) return 'share'
  return t.role === 'HELPER' && t.selectedHelperId === user ? 'read' : ''
}

interface PendingOrder {
  orderId: number
}

export interface PendingPage {
  page: number
  size: number
  total: number
  records: PendingOrder[]
}

export function pendingResult(data: PendingPage, orderId: number, page: number): string {
  if (!data || data.page !== page || !positive(data.size) || !Number.isSafeInteger(data.total) ||
    data.total < 0 || !Array.isArray(data.records) ||
    data.records.length !== Math.min(data.size, data.total - (page-1)*data.size) ||
    data.records.some((r:PendingOrder) => !r || !positive(r.orderId))) throw new Error('待评价列表异常')
  if (data.records.some((r:PendingOrder) => r.orderId === orderId)) return 'pending'
  return page*data.size >= data.total ? 'reviewed' : 'more'
}
