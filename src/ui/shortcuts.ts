export interface ShortcutsController {
  open: () => void;
  close: () => void;
}

export function initShortcuts(): ShortcutsController {
  const overlay = document.getElementById('shortcutsOverlay');

  const open = (): void => {
    if (overlay) overlay.hidden = false;
  };
  const close = (): void => {
    if (overlay) overlay.hidden = true;
  };

  document.getElementById('shortcutsClose')?.addEventListener('click', close);
  overlay?.addEventListener('mousedown', (event) => {
    if (event.target === overlay) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && overlay && !overlay.hidden) {
      close();
      event.preventDefault();
    }
  });

  return { open, close };
}
