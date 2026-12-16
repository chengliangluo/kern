import type { EditorState } from '@codemirror/state';
import { LANG_META, type LangId } from '../editor/languages';

export interface StatusInfo {
  state: EditorState;
  lang: LangId;
  eol: string;
  encoding: string;
  large: boolean;
}

function setText(id: string, text: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

export function updateStatusbar({ state, lang, eol, encoding, large }: StatusInfo): void {
  const pos = state.selection.main.head;
  const line = state.doc.lineAt(pos);
  setText('stPos', `行 ${line.number}，列 ${pos - line.from + 1}`);

  const ranges = state.selection.ranges;
  const selectedChars = ranges.reduce((sum, range) => sum + (range.to - range.from), 0);
  setText('stSel', ranges.length > 1 ? `${ranges.length} 处选中` : `选中 ${selectedChars}`);

  setText('stCount', `${state.doc.length.toLocaleString('zh-CN')} 字符 · ${state.doc.lines.toLocaleString('zh-CN')} 行`);
  setText('stLang', LANG_META[lang].label);
  setText('stEol', eol);
  setText('stEncoding', encoding);

  const mode = document.getElementById('stMode');
  if (mode) mode.hidden = !large;
}
