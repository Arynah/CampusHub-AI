import { targetId } from '../services/Workflow'
import { UIAbility, Want } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { window } from '@kit.ArkUI';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want): void { this.open(want) }
  onNewWant(want: Want): void { this.open(want) }
  private open(want: Want): void {
    const raw = want.parameters?.['taskId']
    const id = typeof raw === 'string' || typeof raw === 'number' ? targetId(String(raw)) : 0
    if (id) AppStorage.setOrCreate('requestedTask',String(id))
  }
  onForeground(): void { AppStorage.setOrCreate('campusActive',true) }
  onBackground(): void { AppStorage.setOrCreate('campusActive',false) }

  onWindowStageCreate(stage: window.WindowStage): void {
    stage.loadContent('pages/Index', (err) => {
      if (err.code) hilog.error(0x0000, 'CampusHub', 'Page load failed: %{public}d', err.code);
    });
  }
}
