import './styles.css';
import { EditorView, type ViewUpdate } from '@codemirror/view';
import { openSearchPanel, gotoLine, getSearchQuery, selectSelectionMatches } from '@codemirror/search';
import { createEditorState, languageCompartment } from './editor/setup';
import { langFromName } from './editor/languages';
import { dedupeLines } from './editor/commands';
import { renderTabs, type Doc } from './ui/tabs';
import { updateStatusbar } from './ui/statusbar';
import { initShortcuts } from './ui/shortcuts';
import { initPalette, type PaletteCommand } from './ui/palette';
import { renderMarkdown } from './ui/markdown-preview';
import { toast } from './ui/toast';
import { fs, isTauriEnv } from './platform/fs';
import { rustDedupe, rustReplaceAll } from './platform/bulk';
import { undo, redo } from '@codemirror/commands';
import { showContextMenu, type MenuEntry } from './ui/contextmenu';
import { setAppActions } from './actions';

const LARGE_FILE_CHARS = 2_000_000;
const FONT_KEY = 'kern-font-size';
const DEFAULT_FONT_SIZE = 14;

let view: EditorView | null = null;
let docs: Doc[] = [];
let activeId = '';
let seq = 0;
let previewTimer = 0;

const editorHost = document.getElementById('editor');
if (!editorHost) throw new Error('缺少编辑区容器');

/* ================= 文稿 ================= */

function detectEol(text: string): 'LF' | 'CRLF' {
  return text.includes('\r\n') ? 'CRLF' : 'LF';
}

function activeDoc(): Doc {
  const doc = docs.find((d) => d.id === activeId);
  if (!doc) throw new Error('没有活动文稿');
  return doc;
}

interface DocMeta {
  encoding?: string;
  path?: string;
}

function makeDoc(name: string, content: string, meta: DocMeta = {}): Doc {
  const id = `doc-${++seq}`;
  const lang = langFromName(name);
  const large = content.length > LARGE_FILE_CHARS;
  const state = createEditorState(content, large ? 'plain' : lang, onUpdate);
  return {
    id,
    name,
    lang,
    state,
    dirty: false,
    eol: detectEol(content),
    encoding: meta.encoding ?? 'UTF-8',
    path: meta.path,
    large
  };
}

function onUpdate(update: ViewUpdate): void {
  if (!view) return;
  if (update.docChanged) {
    markDirty();
    checkLargeMode();
    schedulePreview();
  }
  if (update.docChanged || update.selectionSet) updateStatusbarForActive();
}

function markDirty(): void {
  const doc = docs.find((d) => d.id === activeId);
  if (doc && !doc.dirty) {
    doc.dirty = true;
    renderTabsUI();
  }
}

function syncFromView(): void {
  if (!view) return;
  const doc = docs.find((d) => d.id === activeId);
  if (doc) doc.state = view.state;
}

function updateStatusbarForActive(): void {
  if (!view) return;
  const doc = activeDoc();
  updateStatusbar({
    state: view.state,
    lang: doc.lang,
    eol: doc.eol,
    encoding: doc.encoding,
    large: doc.large
  });
  const emptyHint = document.getElementById('emptyHint');
  if (emptyHint) emptyHint.hidden = view.state.doc.length > 0;
}

function syncPreviewButton(): void {
  const btn = document.getElementById('previewBtn');
  if (btn) btn.hidden = activeDoc().lang !== 'markdown';
}

function renderTabsUI(): void {
  const tabsEl = document.getElementById('tabs');
  if (tabsEl) renderTabs(tabsEl, docs, activeId, activate, closeDoc);
}

function setTitle(name: string): void {
  const title = document.getElementById('docTitle');
  if (title) title.textContent = name;
}

function refresh(): void {
  renderTabsUI();
  setTitle(activeDoc().name);
  updateStatusbarForActive();
  syncPreviewButton();
}

function activate(id: string): void {
  if (!view || id === activeId) return;
  const next = docs.find((d) => d.id === id);
  if (!next) return;
  syncFromView();
  activeId = id;
  view.setState(next.state);
  view.focus();
  refresh();
  const shell = document.getElementById('editorShell');
  if (shell?.classList.contains('show-preview')) {
    if (next.lang === 'markdown' && !next.large) renderPreview();
    else shell.classList.remove('show-preview');
  }
}

function addDocAndActivate(doc: Doc): void {
  if (!view) return;
  syncFromView();
  docs.push(doc);
  activeId = doc.id;
  view.setState(doc.state);
  view.focus();
  refresh();
}

function closeDoc(id: string): void {
  if (!view) return;
  const index = docs.findIndex((d) => d.id === id);
  if (index < 0) return;
  const doc = docs[index];
  if (doc.dirty && !window.confirm(`「${doc.name}」有未保存的更改，仍要关闭吗？`)) return;
  if (doc.id === activeId) syncFromView();
  docs.splice(index, 1);
  if (!docs.length) {
    const fresh = makeDoc('未命名.txt', '');
    docs.push(fresh);
    activeId = fresh.id;
    view.setState(fresh.state);
  } else if (doc.id === activeId) {
    const next = docs[Math.min(index, docs.length - 1)];
    activeId = next.id;
    view.setState(next.state);
  }
  view.focus();
  refresh();
}

function closeOthers(keepId: string): void {
  if (!view) return;
  const others = docs.filter((d) => d.id !== keepId);
  if (!others.length) return;
  if (others.some((d) => d.dirty) && !window.confirm('其他标签有未保存的更改，仍要关闭吗？')) return;
  docs = docs.filter((d) => d.id === keepId);
  activeId = keepId;
  view.setState(activeDoc().state);
  view.focus();
  refresh();
}

function closeAllDocs(): void {
  if (!view) return;
  if (docs.some((d) => d.dirty) && !window.confirm('有未保存的更改，仍要关闭全部标签吗？')) return;
  const fresh = makeDoc('未命名.txt', '');
  docs = [fresh];
  activeId = fresh.id;
  view.setState(fresh.state);
  view.focus();
  refresh();
}

/* ================= 文件 ================= */

async function saveActive(saveAs = false): Promise<void> {
  if (!view) return;
  const doc = activeDoc();
  doc.state = view.state;
  const result = await fs.save(doc.name, view.state.doc.toString(), saveAs ? undefined : doc.path);
  if (!result.ok) return;
  if (result.path) doc.path = result.path;
  doc.dirty = false;
  refresh();
  toast(saveAs ? `已另存为 ${doc.name}` : `已保存 ${doc.name}`);
}

async function openFile(): Promise<void> {
  const file = await fs.open();
  if (!file) return;
  addDocAndActivate(makeDoc(file.name, file.content, { encoding: file.encoding, path: file.path }));
}

function newDoc(): void {
  addDocAndActivate(makeDoc('未命名.txt', ''));
}

/* ================= 剪贴板 ================= */

async function copySelection(cut = false): Promise<void> {
  if (!view) return;
  const range = view.state.selection.main;
  const text = view.state.sliceDoc(range.from, range.to);
  if (!text) {
    toast('没有选中的内容');
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    toast('剪贴板不可用');
    return;
  }
  if (cut) view.dispatch({ changes: { from: range.from, to: range.to, insert: '' } });
  toast(cut ? '已剪切' : '已复制');
  view.focus();
}

async function pasteClipboard(): Promise<void> {
  if (!view) return;
  try {
    const text = await navigator.clipboard.readText();
    if (!text) return;
    view.dispatch(view.state.replaceSelection(text));
    view.focus();
  } catch {
    toast('无法读取剪贴板');
  }
}

/* ================= 大文件模式 ================= */

function checkLargeMode(): void {
  if (!view) return;
  const doc = activeDoc();
  if (doc.large || view.state.doc.length <= LARGE_FILE_CHARS) return;
  doc.large = true;
  view.dispatch({ effects: languageCompartment.reconfigure([]) });
  toast('已进入大文件模式：语法高亮已关闭以保证流畅');
}

/* ================= Rust 批量操作 ================= */

function runDedupe(): void {
  if (!view) return;
  const editor = view;
  const text = editor.state.doc.toString();
  if (isTauriEnv && text.length > LARGE_FILE_CHARS) {
    void rustDedupe(text)
      .then((result) => {
        if (!result || result.count === 0) {
          toast('没有发现重复行');
          return;
        }
        if (editor.state.doc.toString() !== text) {
          toast('文档已变化，请重试');
          return;
        }
        editor.dispatch({
          changes: { from: 0, to: editor.state.doc.length, insert: result.text },
          userEvent: 'dedupe.rust'
        });
        toast(`已移除 ${result.count} 行重复内容（Rust）`);
      })
      .catch((error: unknown) => toast(`Rust 去重失败：${String(error)}`));
    return;
  }
  dedupeLines(editor);
}

function runReplaceAll(): void {
  if (!view) return;
  const editor = view;
  const query = getSearchQuery(editor.state);
  if (!query.valid || !query.search) {
    toast('先在查找栏里输入查询内容');
    editor.focus();
    openSearchPanel(editor);
    return;
  }
  const text = editor.state.doc.toString();

  if (isTauriEnv && text.length > LARGE_FILE_CHARS) {
    void rustReplaceAll(text, query.search, query.replace, query.caseSensitive)
      .then((result) => {
        if (!result) return;
        if (result.count === 0) {
          toast('没有匹配');
          return;
        }
        if (editor.state.doc.toString() !== text) {
          toast('文档已变化，请重试');
          return;
        }
        editor.dispatch({
          changes: { from: 0, to: editor.state.doc.length, insert: result.text },
          userEvent: 'replace.rust'
        });
        toast(`已替换 ${result.count} 处（Rust）`);
      })
      .catch((error: unknown) => toast(`Rust 替换失败：${String(error)}`));
    return;
  }

  const pattern = query.regexp ? query.search : query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let re: RegExp;
  try {
    re = new RegExp(pattern, query.caseSensitive ? 'g' : 'gi');
  } catch {
    toast('查询内容不是合法的正则表达式');
    return;
  }
  let count = 0;
  const next = text.replace(re, () => {
    count++;
    return query.replace;
  });
  if (!count) {
    toast('没有匹配');
    return;
  }
  editor.dispatch({
    changes: { from: 0, to: editor.state.doc.length, insert: next },
    userEvent: 'replace.local'
  });
  toast(`已替换 ${count} 处`);
}

/* ================= Markdown 预览 ================= */

function renderPreview(): void {
  const body = document.getElementById('previewBody');
  if (!body || !view) return;
  body.innerHTML = renderMarkdown(view.state.doc.toString());
}

function schedulePreview(): void {
  const shell = document.getElementById('editorShell');
  if (!shell?.classList.contains('show-preview')) return;
  clearTimeout(previewTimer);
  previewTimer = window.setTimeout(renderPreview, 140);
}

function togglePreview(): void {
  const doc = activeDoc();
  if (doc.lang !== 'markdown' || doc.large) {
    toast(doc.large ? '大文件模式下预览不可用' : '只有 Markdown 支持预览');
    return;
  }
  const shell = document.getElementById('editorShell');
  if (!shell) return;
  const open = shell.classList.toggle('show-preview');
  if (open) renderPreview();
}

/* ================= 主题与字号 ================= */

function toggleTheme(): void {
  const root = document.documentElement;
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try {
    localStorage.setItem('kern-theme', next);
  } catch {
    // 隐私模式下存储可能失败，忽略
  }
}

function currentFontSize(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--editor-font-size').trim();
  const size = parseInt(raw, 10);
  return Number.isFinite(size) ? size : 13;
}

function applyFontSize(size: number): void {
  const clamped = Math.min(20, Math.max(11, size));
  document.documentElement.style.setProperty('--editor-font-size', `${clamped}px`);
  document.documentElement.style.setProperty('--editor-line-height', `${Math.round(clamped * 1.7)}px`);
  try {
    localStorage.setItem(FONT_KEY, String(clamped));
  } catch {
    // ignore
  }
  toast(`编辑器字号 ${clamped}px`);
}

function initFontSize(): void {
  let size = DEFAULT_FONT_SIZE;
  try {
    const stored = Number(localStorage.getItem(FONT_KEY));
    if (Number.isFinite(stored) && stored >= 11) size = stored;
  } catch {
    // ignore
  }
  const clamped = Math.min(20, Math.max(11, size));
  document.documentElement.style.setProperty('--editor-font-size', `${clamped}px`);
  document.documentElement.style.setProperty('--editor-line-height', `${Math.round(clamped * 1.7)}px`);
}

/* ================= 命令面板 ================= */

function paletteCommands(): PaletteCommand[] {
  return [
    { id: 'new', group: '文件', label: '新建文件', hint: 'Ctrl+N', run: newDoc },
    { id: 'open', group: '文件', label: '打开文件…', hint: 'Ctrl+O', run: () => { void openFile(); } },
    { id: 'save', group: '文件', label: '保存', hint: 'Ctrl+S', run: () => { void saveActive(); } },
    { id: 'save-as', group: '文件', label: '另存为…', hint: 'Ctrl+Shift+S', run: () => { void saveActive(true); } },
    { id: 'close', group: '文件', label: '关闭当前标签', hint: 'Ctrl+W', run: () => closeDoc(activeId) },
    { id: 'find', group: '编辑', label: '查找', hint: 'Ctrl+F', run: () => { if (view) { view.focus(); openSearchPanel(view); } } },
    { id: 'replace', group: '编辑', label: '替换', hint: 'Ctrl+H', run: () => { if (view) { view.focus(); openSearchPanel(view); } } },
    { id: 'goto', group: '编辑', label: '跳转到行…', hint: 'Ctrl+G', run: () => { if (view) { view.focus(); gotoLine(view); } } },
    { id: 'dedupe', group: '编辑', label: '去重行', hint: 'Alt+Shift+D', run: runDedupe },
    { id: 'select-all-occ', group: '编辑', label: '选中全部相同文本', hint: 'Ctrl+Shift+L', run: () => { if (view) selectSelectionMatches(view); } },
    { id: 'replace-all', group: '编辑', label: '全部替换（查找栏查询）', run: runReplaceAll },
    { id: 'theme', group: '视图', label: '切换深色 / 浅色主题', hint: 'Ctrl+K+Ctrl+T', run: toggleTheme },
    { id: 'preview', group: '视图', label: 'Markdown 预览', hint: 'Ctrl+Shift+V', run: togglePreview },
    { id: 'shortcuts', group: '视图', label: '快捷键一览', hint: 'Ctrl+K+Ctrl+S', run: () => shortcuts.open() },
    { id: 'font-up', group: '视图', label: '增大编辑器字号', hint: 'Ctrl+=', run: () => applyFontSize(currentFontSize() + 1) },
    { id: 'font-down', group: '视图', label: '减小编辑器字号', hint: 'Ctrl+-', run: () => applyFontSize(currentFontSize() - 1) },
    { id: 'font-reset', group: '视图', label: '重置编辑器字号', hint: 'Ctrl+0', run: () => applyFontSize(DEFAULT_FONT_SIZE) }
  ];
}

/* ================= 初始化 ================= */

initFontSize();
const shortcuts = initShortcuts();
const palette = initPalette(paletteCommands);

docs = [makeDoc('未命名.txt', '')];
activeId = docs[0]?.id ?? '';
const firstDoc = activeDoc();
const editor = new EditorView({ state: firstDoc.state, parent: editorHost });
view = editor;
refresh();

/* ---- 按钮 ---- */
document.getElementById('openBtn')?.addEventListener('click', () => { void openFile(); });
document.getElementById('saveBtn')?.addEventListener('click', () => { void saveActive(); });
document.getElementById('dedupeBtn')?.addEventListener('click', runDedupe);
document.getElementById('themeToggle')?.addEventListener('click', toggleTheme);
document.getElementById('previewBtn')?.addEventListener('click', togglePreview);
document.getElementById('previewClose')?.addEventListener('click', togglePreview);
document.getElementById('paletteBtn')?.addEventListener('click', () => palette.open());
document.getElementById('stShortcuts')?.addEventListener('click', () => shortcuts.open());

document.getElementById('capMin')?.addEventListener('click', () => toast('浏览器演示：最小化不可用'));
document.getElementById('capMax')?.addEventListener('click', () => document.getElementById('window')?.classList.toggle('is-max'));
document.getElementById('capClose')?.addEventListener('click', () => toast('演示窗口关不掉'));

/* ---- 右键菜单 ---- */
function editorContextMenu(event: MouseEvent): void {
  if (!view) return;
  if ((event.target as HTMLElement).closest('.cm-panels')) return;
  const editor = view;
  const hasSelection = editor.state.selection.ranges.some((r) => r.to > r.from);
  const entries: MenuEntry[] = [
    { label: '撤销', hint: 'Ctrl+Z', run: () => { editor.focus(); undo(editor); } },
    { label: '重做', hint: 'Ctrl+Y', run: () => { editor.focus(); redo(editor); } },
    { separator: true },
    { label: '剪切', hint: 'Ctrl+X', disabled: !hasSelection, run: () => { void copySelection(true); } },
    { label: '复制', hint: 'Ctrl+C', disabled: !hasSelection, run: () => { void copySelection(false); } },
    { label: '粘贴', hint: 'Ctrl+V', run: () => { void pasteClipboard(); } },
    { separator: true },
    {
      label: '全选',
      hint: 'Ctrl+A',
      run: () => {
        editor.focus();
        editor.dispatch({ selection: { anchor: 0, head: editor.state.doc.length } });
      }
    },
    { label: '查找', hint: 'Ctrl+F', run: () => { editor.focus(); openSearchPanel(editor); } },
    { label: '替换', hint: 'Ctrl+H', run: () => { editor.focus(); openSearchPanel(editor); } },
    { label: '跳转到行', hint: 'Ctrl+G', run: () => { editor.focus(); gotoLine(editor); } },
    { separator: true },
    {
      label: '选中全部相同文本',
      hint: 'Ctrl+Shift+L',
      run: () => {
        editor.focus();
        selectSelectionMatches(editor);
      }
    },
    { label: '去重行', hint: 'Alt+Shift+D', run: runDedupe }
  ];
  const doc = activeDoc();
  if (doc.lang === 'markdown' && !doc.large) {
    entries.push({ separator: true }, { label: 'Markdown 预览', hint: 'Ctrl+Shift+V', run: togglePreview });
  }
  showContextMenu(event, entries);
}

document.getElementById('editor')?.addEventListener('contextmenu', editorContextMenu);

document.getElementById('tabs')?.addEventListener('contextmenu', (event) => {
  const tab = (event.target as HTMLElement).closest<HTMLElement>('.tab');
  if (!tab) return;
  const id = tab.dataset.id ?? '';
  if (!docs.some((d) => d.id === id)) return;
  showContextMenu(event, [
    { label: '关闭', hint: 'Ctrl+W', run: () => closeDoc(id) },
    { label: '关闭其他标签', run: () => closeOthers(id) },
    { label: '关闭全部标签', danger: true, run: closeAllDocs },
    { separator: true },
    { label: '保存', hint: 'Ctrl+S', run: () => { activate(id); void saveActive(); } },
    { label: '另存为…', hint: 'Ctrl+Shift+S', run: () => { activate(id); void saveActive(true); } }
  ]);
});

function appContextMenu(event: MouseEvent): void {
  showContextMenu(event, [
    { label: '命令面板', hint: 'Ctrl+Shift+P', run: () => palette.open() },
    { label: '快捷键一览', hint: 'Ctrl+K+Ctrl+S', run: () => shortcuts.open() },
    { separator: true },
    { label: '切换深色 / 浅色主题', hint: 'Ctrl+K+Ctrl+T', run: toggleTheme }
  ]);
}

window.addEventListener('contextmenu', (event) => {
  if ((event.target as HTMLElement).closest('.overlay, .cm-panels')) return;
  event.preventDefault();
  appContextMenu(event);
});

setAppActions({
  save: () => { void saveActive(); },
  saveAs: () => { void saveActive(true); },
  open: () => { void openFile(); },
  newDoc,
  toggleTheme,
  showShortcuts: () => shortcuts.open(),
  openPalette: () => palette.open(),
  closeDoc: () => closeDoc(activeId),
  togglePreview
});

if (isTauriEnv) {
  document.body.classList.add('is-native');
  document.querySelector('.titlebar')?.remove();
}

/* ---- 字号快捷键（VSCode：Ctrl+= / Ctrl+- / Ctrl+0） ---- */
document.addEventListener('keydown', (event) => {
  const mod = event.ctrlKey || event.metaKey;
  if (!mod || event.altKey) return;
  if (event.key === '=' || event.key === '+') {
    event.preventDefault();
    applyFontSize(currentFontSize() + 1);
  } else if (event.key === '-') {
    event.preventDefault();
    applyFontSize(currentFontSize() - 1);
  } else if (event.key === '0') {
    event.preventDefault();
    applyFontSize(DEFAULT_FONT_SIZE);
  }
});

/* ---- 和弦键位（Ctrl+K 前缀，VSCode 风格） ---- */
let chordPending = false;
let chordAt = 0;

document.addEventListener('keydown', (event) => {
  const now = Date.now();
  const key = event.key.toLowerCase();
  const isModifier = key === 'control' || key === 'shift' || key === 'alt' || key === 'meta';
  if (chordPending && now - chordAt < 1600 && !isModifier) {
    chordPending = false;
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
      if (key === 's') { event.preventDefault(); event.stopPropagation(); shortcuts.open(); return; }
      if (key === 't') { event.preventDefault(); event.stopPropagation(); toggleTheme(); return; }
    }
  }
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && key === 'k') {
    event.preventDefault();
    event.stopPropagation();
    chordPending = true;
    chordAt = now;
  }
}, true);

/* ---- 应用级快捷键兜底：焦点不在编辑器里时也响应 ---- */
document.addEventListener('keydown', (event) => {
  if (!view || event.defaultPrevented) return;
  const target = event.target as HTMLElement | null;
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (mod && event.shiftKey && key === 'p') {
    event.preventDefault();
    palette.open();
    return;
  }
  if (target && target.closest('.cm-panels, .overlay')) return;
  if (!mod) return;
  if (event.shiftKey) return;
  if (event.altKey) return;
  if (key === 'f' || key === 'h') {
    event.preventDefault();
    view.focus();
    openSearchPanel(view);
  } else if (key === 's') {
    event.preventDefault();
    void saveActive();
  } else if (key === 'o') {
    event.preventDefault();
    void openFile();
  } else if (key === 'g') {
    event.preventDefault();
    view.focus();
    gotoLine(view);
  } else if (key === 'w') {
    event.preventDefault();
    closeDoc(activeId);
  }
});

window.addEventListener('resize', () => { /* 布局由 flex 处理，CM 自行重算视口 */ });

/* 冒烟测试钩子 */
(window as unknown as { __kern: unknown }).__kern = {
  getView: () => view,
  getDocs: () => docs.map((d) => ({ id: d.id, name: d.name, lang: d.lang, dirty: d.dirty, large: d.large })),
  getActiveId: () => activeId
};
