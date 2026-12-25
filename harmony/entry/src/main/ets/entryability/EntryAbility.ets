import { UIAbility } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { window } from '@kit.ArkUI';

export default class EntryAbility extends UIAbility {
  onForeground(): void { AppStorage.setOrCreate('campusActive',true) }
  onBackground(): void { AppStorage.setOrCreate('campusActive',false) }

  onWindowStageCreate(stage: window.WindowStage): void {
    stage.loadContent('pages/Index', (err) => {
      if (err.code) hilog.error(0x0000, 'CampusHub', 'Page load failed: %{public}d', err.code);
    });
  }
}
