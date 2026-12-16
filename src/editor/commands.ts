import type { Command } from '@codemirror/view';
import { toast } from '../ui/toast';

/**
 * 去重行：
 * - 有选区时只处理选中的完整行
 * - 无选区时处理整篇文档
 * - 空行永远保留
 */
export const dedupeLines: Command = (view) => {
  const { state } = view;
  const sel = state.selection.main;
  let from = sel.from;
  let to = sel.to;
  if (sel.empty) {
    from = 0;
    to = state.doc.length;
  } else {
    from = state.doc.lineAt(from).from;
    to = state.doc.lineAt(to).to;
  }

  const lines = state.sliceDoc(from, to).split('\n');
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const line of lines) {
    if (line.trim() !== '' && seen.has(line)) continue;
    seen.add(line);
    kept.push(line);
  }

  const removed = lines.length - kept.length;
  if (removed === 0) {
    toast('没有发现重复行');
    return false;
  }

  view.dispatch({
    changes: { from, to, insert: kept.join('\n') },
    userEvent: 'dedupe',
    scrollIntoView: true
  });
  toast(`已移除 ${removed} 行重复内容`);
  return true;
};
