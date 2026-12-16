export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  hint?: string;
  run: () => void;
}

export interface PaletteController {
  open: () => void;
  close: () => void;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 子序列打分：连续命中权重更高。 */
function score(label: string, query: string): number {
  const l = label.toLowerCase();
  const q = query.toLowerCase();
  if (!q) return 1;
  let li = 0;
  let qi = 0;
  let total = 0;
  let streak = 0;
  while (li < l.length && qi < q.length) {
    if (l[li] === q[qi]) {
      qi++;
      streak++;
      total += streak;
    } else {
      streak = 0;
    }
    li++;
  }
  return qi === q.length ? total : 0;
}

export function initPalette(getCommands: () => PaletteCommand[]): PaletteController {
  const overlay = document.getElementById('paletteOverlay');
  const input = document.getElementById('paletteInput') as HTMLInputElement | null;
  const list = document.getElementById('paletteList');
  if (!overlay || !input || !list) throw new Error('缺少命令面板 DOM');
  const ui = { overlay, input, list };

  let items: PaletteCommand[] = [];
  let index = 0;

  function render(query: string): void {
    items = getCommands()
      .map((cmd) => ({ cmd, weight: Math.max(score(cmd.label, query), score(cmd.group, query) - 2) }))
      .filter((entry) => entry.weight > 0)
      .sort((a, b) => b.weight - a.weight)
      .map((entry) => entry.cmd);
    if (index >= items.length) index = Math.max(0, items.length - 1);
    let html = '';
    let lastGroup = '';
    items.forEach((cmd, i) => {
      if (cmd.group !== lastGroup) {
        html += `<div class="palette-group">${escapeHtml(cmd.group)}</div>`;
        lastGroup = cmd.group;
      }
      const hint = cmd.hint
        ? `<span class="palette-hint">${cmd.hint.split('+').map((k) => `<kbd>${escapeHtml(k)}</kbd>`).join('')}</span>`
        : '';
      html += `<div class="palette-item${i === index ? ' active' : ''}" data-i="${i}" role="option" aria-selected="${i === index}">
        <span class="palette-label">${escapeHtml(cmd.label)}</span>${hint}
      </div>`;
    });
    ui.list.innerHTML = html || '<div class="palette-empty">没有匹配的命令</div>';
    ui.list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  }

  function open(): void {
    ui.overlay.hidden = false;
    ui.input.value = '';
    index = 0;
    render('');
    ui.input.focus();
  }

  function close(): void {
    ui.overlay.hidden = true;
  }

  function run(): void {
    const cmd = items[index];
    if (!cmd) return;
    close();
    cmd.run();
  }

  ui.input.addEventListener('input', () => {
    index = 0;
    render(ui.input.value);
  });

  ui.input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      index = Math.min(index + 1, Math.max(0, items.length - 1));
      render(ui.input.value);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      index = Math.max(0, index - 1);
      render(ui.input.value);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });

  ui.list.addEventListener('click', (event) => {
    const item = (event.target as HTMLElement).closest('.palette-item') as HTMLElement | null;
    if (!item) return;
    index = Number(item.dataset.i);
    run();
  });

  ui.overlay.addEventListener('mousedown', (event) => {
    if (event.target === ui.overlay) close();
  });

  return { open, close };
}
