import type { EditorState } from '@codemirror/state';
import type { LangId } from '../editor/languages';

export interface Doc {
  id: string;
  name: string;
  lang: LangId;
  state: EditorState;
  dirty: boolean;
  eol: 'LF' | 'CRLF';
  encoding: string;
  path?: string;
  large: boolean;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function renderTabs(
  container: HTMLElement,
  docs: Doc[],
  activeId: string,
  onSelect: (id: string) => void,
  onClose: (id: string) => void
): void {
  container.innerHTML = docs
    .map(
      (doc) => `
      <div class="tab${doc.id === activeId ? ' is-active' : ''}" data-id="${doc.id}" role="tab" tabindex="0" aria-selected="${doc.id === activeId}">
        <span class="dot dot-${doc.lang}"></span>
        <span class="tab-name">${escapeHtml(doc.name)}</span>
        ${doc.dirty ? '<span class="dirty" aria-label="未保存"></span>' : ''}
        <button class="tab-close" data-close="${doc.id}" aria-label="关闭 ${escapeHtml(doc.name)}" title="关闭 (Ctrl+W)">×</button>
      </div>`
    )
    .join('');

  container.querySelectorAll<HTMLElement>('.tab').forEach((el) => {
    el.addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('.tab-close')) return;
      onSelect(el.dataset.id ?? '');
    });
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect(el.dataset.id ?? '');
      }
    });
  });

  container.querySelectorAll<HTMLElement>('.tab-close').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      onClose(btn.dataset.close ?? '');
    });
  });
}
