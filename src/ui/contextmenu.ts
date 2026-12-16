export interface MenuEntry {
  label?: string;
  hint?: string;
  run?: () => void;
  separator?: boolean;
  disabled?: boolean;
  danger?: boolean;
}

let menuEl: HTMLDivElement | null = null;
let entries: MenuEntry[] = [];
let activeIndex = -1;

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function runnableIndexes(): number[] {
  return entries
    .map((entry, i) => (!entry.separator && !entry.disabled ? i : -1))
    .filter((i) => i >= 0);
}

function paint(): void {
  if (!menuEl) return;
  menuEl.querySelectorAll<HTMLElement>('.menu-item').forEach((el) => {
    el.classList.toggle('is-active', Number(el.dataset.i) === activeIndex);
  });
}

function move(delta: number): void {
  const list = runnableIndexes();
  if (!list.length) return;
  const current = list.indexOf(activeIndex);
  const next = current < 0 ? (delta > 0 ? 0 : list.length - 1) : (current + delta + list.length) % list.length;
  activeIndex = list[next];
  paint();
}

function execute(i: number): void {
  const entry = entries[i];
  if (!entry || entry.separator || entry.disabled || !entry.run) return;
  closeContextMenu();
  entry.run();
}

function onDocMouseDown(event: MouseEvent): void {
  if (menuEl && !menuEl.contains(event.target as Node)) closeContextMenu();
}

function onDocKeyDown(event: KeyboardEvent): void {
  if (!menuEl) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeContextMenu();
  } else if (event.key === 'ArrowDown') {
    event.preventDefault();
    move(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    move(-1);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    execute(activeIndex);
  }
}

export function closeContextMenu(): void {
  if (!menuEl) return;
  menuEl.remove();
  menuEl = null;
  entries = [];
  activeIndex = -1;
  document.removeEventListener('mousedown', onDocMouseDown, true);
  document.removeEventListener('keydown', onDocKeyDown, true);
}

export function showContextMenu(event: MouseEvent, items: MenuEntry[]): void {
  event.preventDefault();
  event.stopPropagation();
  closeContextMenu();
  entries = items;
  activeIndex = -1;

  const host = document.getElementById('window') ?? document.body;
  const el = document.createElement('div');
  el.className = 'context-menu';
  el.setAttribute('role', 'menu');
  el.innerHTML = items
    .map((entry, i) => {
      if (entry.separator) return '<div class="menu-sep" role="separator"></div>';
      const hint = entry.hint
        ? `<span class="menu-hint">${entry.hint.split('+').map((k) => `<kbd>${escapeHtml(k)}</kbd>`).join('')}</span>`
        : '';
      const classes = `menu-item${entry.disabled ? ' disabled' : ''}${entry.danger ? ' danger' : ''}`;
      return `<div class="${classes}" data-i="${i}" role="menuitem">${escapeHtml(entry.label ?? '')}${hint}</div>`;
    })
    .join('');
  host.appendChild(el);
  menuEl = el;

  const rect = host.getBoundingClientRect();
  const maxX = rect.width - el.offsetWidth - 10;
  const maxY = rect.height - el.offsetHeight - 10;
  el.style.left = `${Math.max(10, Math.min(event.clientX - rect.left, maxX))}px`;
  el.style.top = `${Math.max(10, Math.min(event.clientY - rect.top, maxY))}px`;

  el.addEventListener('mousedown', (mouseEvent) => {
    const item = (mouseEvent.target as HTMLElement).closest<HTMLElement>('.menu-item');
    if (!item || item.classList.contains('disabled')) return;
    mouseEvent.preventDefault();
    execute(Number(item.dataset.i));
  });
  el.addEventListener('mousemove', (mouseEvent) => {
    const item = (mouseEvent.target as HTMLElement).closest<HTMLElement>('.menu-item');
    if (item && !item.classList.contains('disabled')) {
      activeIndex = Number(item.dataset.i);
      paint();
    }
  });

  document.addEventListener('mousedown', onDocMouseDown, true);
  document.addEventListener('keydown', onDocKeyDown, true);
}
