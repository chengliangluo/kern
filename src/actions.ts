export interface AppActions {
  save: () => void;
  saveAs: () => void;
  open: () => void;
  newDoc: () => void;
  toggleTheme: () => void;
  showShortcuts: () => void;
  openPalette: () => void;
  closeDoc: () => void;
  togglePreview: () => void;
}

let current: AppActions | null = null;

/** 快捷键层通过注册表调用应用动作，避免 editor 模块反向依赖 UI。 */
export function setAppActions(actions: AppActions): void {
  current = actions;
}

export function getAppActions(): AppActions | null {
  return current;
}
