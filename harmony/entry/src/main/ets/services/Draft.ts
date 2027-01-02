export class Fields {
  category?: string | null = 'ERRAND'
  subType: string | null = 'EXPRESS'
  expressStation: string | null = null
  packageCount: number | null = null
  location: string | null = null
  deadline: string | null = null
  rewardFen: number | null = null
  hideDorm: boolean = true
}
export interface Patch {
  subType?: string
  expressStation?: string | null
  packageCount?: number | null
  location?: string | null
  deadline?: string | null
  rewardFen?: number | null
}
export interface Card {
  kind: string
  title: string
  cardId: string
  schemaVersion: number
  actions: string[]
  editable: string[]
}
export interface Draft {
  draftId: number
  version: number
  fields: Fields
  missing: string[]
  conflicts?: string[]
  phase: string
  mode: string
  fallbackReason?: string | null
  card: Card
}
export interface Turn {
  draftId?: number
  version: number
  text?: string
  patch?: Patch
}

export function safeInput(value: string): void {
  if (/取件码|提货码|验证码|\d{3}[- ]?\d{4}[- ]?\d{4}|\d{5,}|\d+-\d+-\d{3,}|宿舍\s*\d+|\d+室/.test(value)) {
    throw new Error('请移除手机号、门牌或取件码，敏感信息仅用于私密交接')
  }
}

export function fen(value: string): number | null {
  if (!value) return null
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(value)) throw new Error('报酬请输入正数金额，最多两位小数')
  const parts = value.split('.')
  if (Number(value) === 0) throw new Error('报酬至少为 0.01 元')
  return Number(parts[0]) * 100 + Number(((parts[1] ?? '') + '00').slice(0, 2))
}

export function localTime(iso: string | null): string {
  if (!iso) return ''
  return new Date(Date.parse(iso) + 28800000).toISOString().slice(0,16).replace('T',' ')
}

export function deadline(value: string): string | null {
  if (!value) return null
  const iso = value.replace(' ','T') + ':00+08:00'
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(value) || !Number.isFinite(Date.parse(iso)) ||
    localTime(iso) !== value || Date.parse(iso) <= Date.now()) throw new Error('最晚送达请填有效的未来时间，格式为 YYYY-MM-DD HH:mm')
  if (Date.parse(iso) > Date.now() + 366 * 86400000) throw new Error('最晚送达须在未来一年内')
  return iso
}

export class Editor {
  station: string = ''
  count: string = ''
  location: string = ''
  time: string = ''
  reward: string = ''
  constructor(f: Fields) {
    this.station = f.expressStation ?? ''
    this.count = f.packageCount === null ? '' : String(f.packageCount)
    this.location = f.location ?? ''
    this.time = localTime(f.deadline)
    this.reward = f.rewardFen === null ? '' : (f.rewardFen / 100).toFixed(2)
  }
  diff(f: Fields, confirm: string = ''): Patch {
    const p: Patch = {}
    safeInput(this.station)
    safeInput(this.location)
    if (this.station.trim() !== (f.expressStation ?? '')) p.expressStation = this.station.trim() || null
    if (this.location.trim() !== (f.location ?? '')) p.location = this.location.trim() || null
    if (this.count && !/^[1-9]\d{0,2}$/.test(this.count)) throw new Error('件数请输入 1–999 的整数')
    const count = this.count ? Number(this.count) : null
    if (count !== f.packageCount) p.packageCount = count
    if (this.time.trim() !== localTime(f.deadline)) p.deadline = deadline(this.time.trim())
    const amount = fen(this.reward.trim())
    if (amount !== f.rewardFen) p.rewardFen = amount
    if (confirm === 'expressStation') p.expressStation = this.station.trim() || null
    if (confirm === 'location') p.location = this.location.trim() || null
    if (confirm === 'packageCount') p.packageCount = count
    if (confirm === 'rewardFen') p.rewardFen = amount
    if (confirm === 'deadline' && p.deadline === undefined) p.deadline = f.deadline
    return p
  }
}

export function validate(d: Draft, previous?: Draft): Draft {
  if (!d || !Number.isSafeInteger(d.draftId) || d.draftId <= 0 || !Number.isSafeInteger(d.version) ||
    d.version < 1 || !d.fields || !Array.isArray(d.missing) || !d.card || d.card.schemaVersion !== 1 ||
    !Array.isArray(d.card.actions) || !Array.isArray(d.card.editable) || typeof d.card.title !== 'string' ||
    !((d.phase === 'DRAFT' && d.card.kind === 'CLARIFY') ||
      (d.phase === 'READY' && d.card.kind === 'PUBLISH_PREVIEW' && d.missing.length === 0))) {
    throw new Error('草稿格式不支持，请保留输入并联系服务端')
  }
  if (d.conflicts !== undefined && (!Array.isArray(d.conflicts) ||
    (d.conflicts.length > 0 && d.phase === 'READY'))) throw new Error('仍有冲突，无法发布')
  const f = d.fields
  const pending = d.phase === 'DRAFT' && d.missing.includes('subType') && f.subType === null &&
    (f.category === undefined || f.category === null || f.category === 'ERRAND')
  if ((!pending && (f.category !== 'ERRAND' || f.subType !== 'EXPRESS')) || typeof f.hideDorm !== 'boolean' ||
    (f.expressStation !== null && typeof f.expressStation !== 'string') ||
    (f.location !== null && typeof f.location !== 'string') ||
    (f.deadline !== null && (typeof f.deadline !== 'string' || !Number.isFinite(Date.parse(f.deadline)))) ||
    (f.packageCount !== null && (!Number.isSafeInteger(f.packageCount) || f.packageCount < 1 || f.packageCount > 999)) ||
    (f.rewardFen !== null && (!Number.isSafeInteger(f.rewardFen) || f.rewardFen < 1 || f.rewardFen > 99999999))) throw new Error('草稿字段无效')
  if (previous && (previous.draftId !== d.draftId || previous.version >= d.version)) throw new Error('已忽略过期或无关草稿')
  checkCard(d.card, d.phase)
  if (d.phase === 'READY') checkPublic(f)
  return d
}

export function simulate(old: Draft | undefined, turn: Turn): Draft {
  const f: Fields = old ? JSON.parse(JSON.stringify(old.fields)) as Fields : new Fields()
  const text = turn.text ?? ''
  safeInput(text)
  const count = text.match(/([一二两三四五六七八九]|\d+)\s*(个|件)/)
  const station = text.match(/(北门|南门|东门|西门)(驿站)?/)
  const amount = text.match(/(\d+(\.\d+)?)\s*元/)
  if (station) f.expressStation = station[0]
  if (count) f.packageCount = count[1] === '两' ? 2 : Number(count[1]) || '零一二三四五六七八九'.indexOf(count[1])
  if (amount) f.rewardFen = fen(amount[1])
  if (text.includes('图书馆门口')) f.location = '图书馆门口'
  const p = turn.patch
  if (p) {
    if (p.packageCount !== undefined) f.packageCount = p.packageCount
    if (p.expressStation !== undefined) f.expressStation = p.expressStation
    if (p.location !== undefined) f.location = p.location
    if (p.rewardFen !== undefined) f.rewardFen = p.rewardFen
    if (p.deadline !== undefined) f.deadline = p.deadline
  }
  const missing: string[] = []
  if (!f.expressStation) missing.push('expressStation')
  if (!f.packageCount) missing.push('packageCount')
  if (!f.location) missing.push('location')
  if (!f.deadline) missing.push('deadline')
  if (f.rewardFen === null) missing.push('rewardFen')
  const ready = missing.length === 0
  const v = turn.version + 1
  const card: Card = { schemaVersion: 1, cardId: 'd17-v'+v, kind: ready ? 'PUBLISH_PREVIEW' : 'CLARIFY',
    title: ready ? '请核对代取需求' : '还需要补充一些信息', actions: ready ? ['PATCH','PUBLISH','DISCARD'] : ['PATCH','DISCARD'],
    editable: ['expressStation','location','deadline','rewardFen','packageCount'] }
  return {draftId: 17, version: v, phase: ready ? 'READY' : 'DRAFT', mode: 'rule', fields: f, missing: missing, card: card}
}
export interface Candidate {
  helperId: number
  nickname: string
}
export interface TaskView {
  taskId: number
  version: number
  title: string
  phase: string
  orderId: number | null
  role: string
  fields: Fields
  candidates: Candidate[]
  selectedHelperId: number | null
  card: Card
}
export interface DraftCommand {
  action: string
  version: number
  cardId: string
}
export function checkCard(c: Card, phase: string): void {
  const rules: Record<string,string> = {
    DRAFT: 'CLARIFY PATCH DISCARD', READY: 'PUBLISH_PREVIEW PATCH DISCARD PUBLISH',
    OPEN: 'PROGRESS APPLY INVITE RESPOND CANCEL', CHOOSING: 'CANDIDATES SELECT CANCEL',
    PREVIEW: 'ORDER_PREVIEW BACK CONFIRM_ORDER', ACCEPTED: 'PROGRESS FINISH',
    PENDING_CONFIRM: 'PROGRESS CONFIRM_DONE', COMPLETED: 'PROGRESS', CANCELLED: 'PROGRESS'
  }
  const rule = rules[phase]
  const fields = ['expressStation','packageCount','deadline','location','rewardFen','hideDorm']
  if (phase === 'DRAFT' || phase === 'READY') fields.push('category', 'subType', 'title')
  if (!c || typeof rule !== 'string' || c.schemaVersion !== 1 || typeof c.cardId !== 'string' ||
    !c.cardId.trim() || typeof c.title !== 'string' || !c.title.trim() || c.kind !== rule.split(' ')[0] ||
    !Array.isArray(c.actions) || c.actions.some((a: string) => !rule.split(' ').slice(1).includes(a)) ||
    !Array.isArray(c.editable) || c.editable.some((k: string) => !fields.includes(k))) {
    throw new Error('卡片不受支持，请改用手填表单')
  }
}

export function checkPublic(f: Fields): void {
  if (!f || typeof f.location !== 'string' || !f.location.trim() ||
    typeof f.expressStation !== 'string' || !f.expressStation.trim() ||
    !f.deadline || !/T.*(Z|[+-]\d\d:\d\d)$/.test(f.deadline) || !Number.isFinite(Date.parse(f.deadline)) ||
    !f.packageCount || !Number.isSafeInteger(f.packageCount) || f.packageCount < 1 || f.packageCount > 999 ||
    f.rewardFen === null || !Number.isSafeInteger(f.rewardFen) || f.rewardFen < 1 || f.rewardFen > 99999999 ||
    f.category !== 'ERRAND' || f.subType !== 'EXPRESS' || typeof f.hideDorm !== 'boolean') {
    throw new Error('公开字段不完整，请重新核对')
  }
  safeInput(f.location)
  safeInput(f.expressStation)
}

export function command(current: Draft, seen: Draft, action: string): DraftCommand {
  if (current.draftId !== seen.draftId || current.version !== seen.version ||
    current.card.cardId !== seen.card.cardId) throw new Error('旧卡片已失效')
  validate(current)
  if (!['PUBLISH','DISCARD'].includes(action) || !current.card.actions.includes(action)) {
    throw new Error('当前卡片不允许此操作')
  }
  if (action === 'PUBLISH' && (!current.fields.deadline || Date.parse(current.fields.deadline) <= Date.now())) {
    throw new Error('送达时间已过，请重新填写')
  }
  return { action: action, version: current.version, cardId: current.card.cardId }
}

export function publication(task: TaskView): TaskView {
  if (!task || !Number.isSafeInteger(task.taskId) || task.taskId < 1 || !Number.isSafeInteger(task.version) ||
    task.version < 1 || task.phase !== 'OPEN' || task.role !== 'PUBLISHER' || task.orderId !== null) {
    throw new Error('发布回执异常，请核对任务列表')
  }
  checkCard(task.card, task.phase)
  checkPublic(task.fields)
  return task
}

export interface CancelledDraft {
  draftId: number
  version: number
  phase: 'CANCELLED'
}

export type DraftSnapshot = Draft | TaskView | CancelledDraft

export interface Recovery {
  draft?: Draft
  task?: TaskView
  message: string
}

export function recover(snapshot: DraftSnapshot, previous: Draft): Recovery {
  if (!snapshot) throw new Error('缺少草稿回执')
  if (snapshot.phase === 'OPEN') {
    const task = publication(snapshot as TaskView)
    if (typeof task.title !== 'string' || !task.title.trim()) throw new Error('缺少任务标题')
    return { task: task, message: '该草稿已发布，任务已同步到广场' }
  }
  if (snapshot.phase === 'CANCELLED') {
    const cancelled = snapshot as CancelledDraft
    if (cancelled.draftId !== previous.draftId || !Number.isSafeInteger(cancelled.version) ||
      cancelled.version <= previous.version) throw new Error('已忽略过期或无关的放弃回执')
    return { message: '该草稿已放弃，可以重新创建需求' }
  }
  return { draft: validate(snapshot as Draft, previous), message: '草稿已更新，请核对最新内容后再操作' }
}

export class Intent {
  private body: string = ''
  private key: string = ''
  private active: boolean = false
  pending(): boolean { return this.key !== '' }
  begin(body: string, fresh: string): string {
    if (this.active || (this.pending() && this.body !== body)) throw new Error('请先核对上次操作')
    this.body = body
    if (!this.key) this.key = fresh
    this.active = true
    return this.key
  }
  end(known: boolean): void {
    this.active = false
    if (known) this.key = ''
  }
}

export function modeLabel(d: Draft): string {
  if (d.fallbackReason) return '已降级 · 规则提取'
  if (d.mode === 'cloud') return '云端模型辅助'
  if (d.mode === 'local') return '本地模型辅助'
  return '规则模式'
}

export function fieldChanges(next:Draft, previous?:Draft, patch?:Patch): string {
  const f = next.fields
  const old = previous?.fields
  const labels:string[] = []
  if (patch?.expressStation !== undefined || f.expressStation !== (old?.expressStation ?? null)) labels.push('取件站')
  if (patch?.location !== undefined || f.location !== (old?.location ?? null)) labels.push('交接点')
  if (patch?.deadline !== undefined || f.deadline !== (old?.deadline ?? null)) labels.push('时间')
  if (patch?.rewardFen !== undefined || f.rewardFen !== (old?.rewardFen ?? null)) labels.push('报酬')
  if (patch?.packageCount !== undefined || f.packageCount !== (old?.packageCount ?? null)) labels.push('件数')
  return labels.length ? (patch ? '本轮手填或确认 · ' : '本轮对话更新 · ') + labels.join('、') : ''
}

export function restoreDraft(snapshot: DraftSnapshot,id:number): Draft | undefined {
  if (snapshot?.phase === 'OPEN') {
    publication(snapshot as TaskView)
    return undefined
  }
  if (snapshot?.phase === 'CANCELLED') {
    if ((snapshot as CancelledDraft).draftId !== id || !Number.isSafeInteger(snapshot.version) || snapshot.version < 1)
      throw new Error('草稿回执异常')
    return undefined
  }
  const draft = validate(snapshot as Draft)
  if (draft.draftId !== id) throw new Error('草稿编号不一致')
  return draft
}
