export interface Hint {
  id: string
  kind: string
  taskId: number
}
interface Payload {
  taskId: number
  version: number
  messageId: number
}
export function newer(a: string, b: string): boolean {
  return a.length !== b.length ? a.length > b.length : a > b
}
export function delay(attempt: number): number {
  return Math.min(30000,1000 * Math.pow(2,Math.min(5,attempt)) + Math.floor(Math.random()*300))
}
export class Parser {
  private buffer: string = ''
  feed(chunk: string): Hint[] {
    this.buffer = (this.buffer + chunk).replace(/\r\n/g,'\n')
    if (this.buffer.length > 262144) throw new Error('事件过长')
    const frames = this.buffer.split('\n\n')
    this.buffer = frames.pop() ?? ''
    const hints: Hint[] = []
    for (const frame of frames) {
      let id = ''
      let kind = ''
      const data: string[] = []
      for (const line of frame.split('\n')) {
        const pos = line.indexOf(':')
        if (pos < 1) continue
        const value = line.slice(pos+1).replace(/^ /,'')
        const key = line.slice(0,pos)
        if (key === 'id') id = value
        if (key === 'event') kind = value
        if (key === 'data') data.push(value)
      }
      if (!['task.changed','message.created','sync.reset'].includes(kind) || !/^(0|[1-9]\d*)$/.test(id)) continue
      if (kind === 'sync.reset') {
        hints.push({id:id,kind:kind,taskId:0})
        continue
      }
      const p = JSON.parse(data.join('\n')) as Payload
      const n = kind === 'task.changed' ? p.version : p.messageId
      if (!Number.isSafeInteger(p.taskId) || p.taskId < 1 || !Number.isSafeInteger(n) || n < 1)
        throw new Error('事件格式错误')
      hints.push({id:id,kind:kind,taskId:p.taskId})
    }
    return hints
  }
}

export interface Message {
  id: number
  senderId: number
  text: string
  createdAt: string
  taskId?: number
}
export interface Thread {
  items: Message[]
}
export function messages(task: number, rows: Message[]): Message[] {
  const seen = new Set<number>()
  if (!Array.isArray(rows)) throw new Error('会话格式错误')
  return rows.filter((m: Message) => {
    if (!m || !Number.isSafeInteger(m.id) || m.id < 1 || !Number.isSafeInteger(m.senderId) ||
      m.senderId < 1 || typeof m.text !== 'string' || (m.taskId !== undefined && m.taskId !== task))
      throw new Error('消息与会话不匹配')
    if (seen.has(m.id)) return false
    seen.add(m.id)
    return true
  }).sort((a: Message,b: Message) => a.id-b.id)
}
