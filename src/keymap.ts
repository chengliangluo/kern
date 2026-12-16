import type { KeyBinding, Command } from '@codemirror/view';
import { EditorSelection } from '@codemirror/state';
import {
  openSearchPanel,
  findNext,
  findPrevious,
  gotoLine,
  selectNextOccurrence,
  selectSelectionMatches
} from '@codemirror/search';
import { dedupeLines } from './editor/commands';
import { getAppActions } from './actions';

/** VSCode Ctrl+F2：选中光标所在词的全部出现处。 */
const selectAllOccurrencesOfWord: Command = (view) => {
  const word = view.state.wordAt(view.state.selection.main.head);
  if (!word) return false;
  view.dispatch({ selection: EditorSelection.single(word.from, word.to) });
  return selectSelectionMatches(view);
};

/**
 * VSCode（Windows）默认键位的子集。
 * 已实现的命令与 VSCode 完全一致；Kern 自有命令单独标注。
 */
export const kernKeymap: KeyBinding[] = [
  // 查找 / 替换
  { key: 'Mod-f', run: openSearchPanel, preventDefault: true },
  { key: 'Mod-h', run: openSearchPanel, preventDefault: true },
  { key: 'F3', run: findNext },
  { key: 'Shift-F3', run: findPrevious },

  // 多选
  { key: 'Mod-d', run: selectNextOccurrence, preventDefault: true },
  { key: 'Mod-Shift-l', run: selectSelectionMatches, preventDefault: true },
  { key: 'Mod-F2', run: selectAllOccurrencesOfWord, preventDefault: true },

  // 导航
  { key: 'Mod-g', run: gotoLine, preventDefault: true },

  // 文件 / 标签
  { key: 'Mod-s', run: () => { getAppActions()?.save(); return true; }, preventDefault: true },
  { key: 'Mod-Shift-s', run: () => { getAppActions()?.saveAs(); return true; }, preventDefault: true },
  { key: 'Mod-o', run: () => { getAppActions()?.open(); return true; }, preventDefault: true },
  { key: 'Mod-n', run: () => { getAppActions()?.newDoc(); return true; }, preventDefault: true },
  { key: 'Mod-w', run: () => { getAppActions()?.closeDoc(); return true; }, preventDefault: true },

  // 视图
  { key: 'Mod-Shift-p', run: () => { getAppActions()?.openPalette(); return true; }, preventDefault: true },
  { key: 'Mod-Shift-v', run: () => { getAppActions()?.togglePreview(); return true; }, preventDefault: true },

  // Kern 自有（VSCode 无对应默认键位）
  { key: 'Alt-Shift-d', run: dedupeLines, preventDefault: true }
];
