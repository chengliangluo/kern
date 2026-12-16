import { EditorView } from '@codemirror/view';
import { HighlightStyle } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

/** CM6 主题：所有颜色引用 CSS 变量，深浅色切换只切 <html data-theme>。 */
export const kernTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'transparent',
    color: 'var(--code-text)',
    fontSize: 'var(--editor-font-size, 13px)'
  },
  '.cm-scroller': {
    fontFamily: 'var(--mono)',
    lineHeight: 'var(--editor-line-height, 22px)',
    overflow: 'auto'
  },
  '.cm-content': {
    padding: '12px 0',
    caretColor: 'var(--accent-strong)'
  },
  '.cm-line': { padding: '0 18px' },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    border: 'none',
    color: 'var(--text-3)',
    fontSize: 'calc(var(--editor-font-size, 13px) - 1px)',
    lineHeight: 'var(--editor-line-height, 22px)',
    paddingLeft: '8px'
  },
  '.cm-lineNumbers .cm-gutterElement': {
    padding: '0 12px 0 8px',
    minWidth: '38px'
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'transparent',
    color: 'var(--text-2)'
  },
  '.cm-activeLine': { backgroundColor: 'var(--line-hl)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: 'var(--sel) !important'
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'var(--accent-strong)',
    borderLeftWidth: '2px'
  },
  '.cm-panels': { backgroundColor: 'var(--overlay)', color: 'var(--text)' },
  '.cm-searchMatch': {
    backgroundColor: 'var(--hit-bg)',
    outline: '1px solid var(--border-strong)'
  },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'var(--hit-current)' },
  '.cm-selectionMatch': { backgroundColor: 'var(--occur-bg)' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
    backgroundColor: 'var(--accent-dim)',
    outline: '1px solid var(--accent)'
  },
  '.cm-foldPlaceholder': {
    backgroundColor: 'var(--surface-2)',
    border: '1px solid var(--border)',
    color: 'var(--text-2)'
  },
  '.cm-tooltip': {
    backgroundColor: 'var(--overlay-strong)',
    border: '1px solid var(--border-strong)',
    color: 'var(--text)'
  },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    backgroundColor: 'var(--accent-dim)',
    color: 'var(--text)'
  }
});

export const kernHighlight = HighlightStyle.define([
  { tag: t.comment, color: 'var(--syn-cm)', fontStyle: 'italic' },
  { tag: t.keyword, color: 'var(--syn-kw)' },
  { tag: [t.name, t.deleted, t.character, t.propertyName, t.macroName], color: 'var(--code-text)' },
  { tag: [t.function(t.variableName), t.labelName], color: 'var(--syn-fn)' },
  { tag: [t.color, t.constant(t.name), t.standard(t.name)], color: 'var(--syn-num)' },
  { tag: [t.definition(t.name), t.separator], color: 'var(--code-text)' },
  {
    tag: [t.typeName, t.className, t.number, t.changed, t.annotation, t.modifier, t.self, t.namespace],
    color: 'var(--syn-type)'
  },
  {
    tag: [t.operator, t.operatorKeyword, t.url, t.escape, t.regexp, t.link, t.special(t.string)],
    color: 'var(--syn-type)'
  },
  { tag: t.meta, color: 'var(--syn-cm)' },
  { tag: t.strong, fontWeight: 'bold' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.link, color: 'var(--syn-link)', textDecoration: 'underline' },
  { tag: t.heading, fontWeight: 'bold', color: 'var(--syn-h)' },
  { tag: [t.atom, t.bool, t.special(t.variableName)], color: 'var(--syn-num)' },
  { tag: [t.processingInstruction, t.string, t.inserted], color: 'var(--syn-str)' },
  { tag: t.invalid, color: '#FF5C5C' }
]);
