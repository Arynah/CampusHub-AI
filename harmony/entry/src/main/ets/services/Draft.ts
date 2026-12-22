export class Fields {
  category: string = 'ERRAND'
  subType: string = 'EXPRESS'
  expressStation: string | null = null
  packageCount: number | null = null
  location: string | null = null
  deadline: string | null = null
  rewardFen: number | null = null
  hideDorm: boolean = true
}
export interface Patch {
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
  phase: string
  mode: string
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
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(value)) throw new Error('报酬请输入非负金额，最多两位小数')
  const parts = value.split('.')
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
    localTime(iso) !== value || Date.parse(iso) <= Date.now()) throw new Error('最晚送达请填有效的未来时间，如 2030-05-01 21:30')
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
  diff(f: Fields): Patch {
    const p: Patch = {}
    safeInput(this.station)
    safeInput(this.location)
    if (this.station.trim() !== (f.expressStation ?? '')) p.expressStation = this.station.trim() || null
    if (this.location.trim() !== (f.location ?? '')) p.location = this.location.trim() || null
    if (this.count && !/^[1-9]\d{0,3}$/.test(this.count)) throw new Error('件数请输入 1–9999 的整数')
    const count = this.count ? Number(this.count) : null
    if (count !== f.packageCount) p.packageCount = count
    if (this.time.trim() !== localTime(f.deadline)) p.deadline = deadline(this.time.trim())
    const amount = fen(this.reward.trim())
    if (amount !== f.rewardFen) p.rewardFen = amount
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
  const f = d.fields
  if (f.category !== 'ERRAND' || f.subType !== 'EXPRESS' || typeof f.hideDorm !== 'boolean' ||
    (f.expressStation !== null && typeof f.expressStation !== 'string') ||
    (f.location !== null && typeof f.location !== 'string') ||
    (f.deadline !== null && (typeof f.deadline !== 'string' || !Number.isFinite(Date.parse(f.deadline)))) ||
    (f.packageCount !== null && (!Number.isSafeInteger(f.packageCount) || f.packageCount < 1)) ||
    (f.rewardFen !== null && (!Number.isSafeInteger(f.rewardFen) || f.rewardFen < 0))) throw new Error('草稿字段无效')
  if (previous && (previous.draftId !== d.draftId || previous.version >= d.version)) throw new Error('已忽略过期或无关草稿')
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
    title: ready ? '请核对代取需求' : '还需要补充一些信息', actions: ['PATCH'],
    editable: ['expressStation','location','deadline','rewardFen','packageCount'] }
  return {draftId: 17, version: v, phase: ready ? 'READY' : 'DRAFT', mode: 'rule', fields: f, missing: missing, card: card}
}
