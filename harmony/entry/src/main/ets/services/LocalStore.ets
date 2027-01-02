import { preferences, relationalStore } from '@kit.ArkData'
import { common } from '@kit.AbilityKit'

export class LocalStore {
  private prefs: preferences.Preferences
  private key: string
  private context: common.UIAbilityContext
  constructor(context: common.UIAbilityContext, host: string, account: number) {
    this.context = context
    this.key = host + '/' + account
    this.prefs = preferences.getPreferencesSync(context,{name:'campus_sync'})
  }
  lastDraft(): number {
    const id = this.prefs.getSync('draft/'+this.key,0) as number
    return Number.isSafeInteger(id) && id > 0 ? id : 0
  }
  rememberDraft(id:number): void {
    if (id > 0) this.prefs.putSync('draft/'+this.key,id)
    else this.prefs.deleteSync('draft/'+this.key)
    this.prefs.flush().catch(() => {})
  }
  cursor(): string {
    try {
      return this.prefs.getSync(this.key,'') as string
    } catch {
      return ''
    }
  }
  clear(): void {
    try {
      this.prefs.deleteSync(this.key)
      this.prefs.flush().catch(() => {})
    } catch {}
  }
  save(id: string): void {
    this.prefs.putSync(this.key,id)
    this.prefs.flush().catch(() => {})
  }
  async record(): Promise<void> {
    const db = await relationalStore.getRdbStore(this.context,{name:'sync.db',securityLevel:relationalStore.SecurityLevel.S3})
    try {
      await db.executeSql('CREATE TABLE IF NOT EXISTS sync_log (slot INTEGER PRIMARY KEY, refreshed INTEGER)')
      await db.executeSql('INSERT OR REPLACE INTO sync_log VALUES (1,?)',[Date.now()])
    } finally {
      db.close()
    }
  }
}
