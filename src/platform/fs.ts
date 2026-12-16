export interface OpenedFile {
  name: string;
  content: string;
  encoding?: string;
  path?: string;
}

export interface SaveResult {
  ok: boolean;
  path?: string;
}

export interface FsAdapter {
  open: () => Promise<OpenedFile | null>;
  save: (name: string, content: string, path?: string) => Promise<SaveResult>;
}

export const isTauriEnv = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

interface RustFileContent {
  text: string;
  encoding: string;
  eol: string;
  had_errors: boolean;
}

const TEXT_FILTERS = [
  { name: '文本文件', extensions: ['md', 'csv', 'sql', 'json', 'js', 'ts', 'yml', 'yaml', 'kql', 'nrql', 'txt'] },
  { name: '所有文件', extensions: ['*'] }
];

function createBrowserAdapter(): FsAdapter {
  return {
    open: () =>
      new Promise((resolve) => {
        const picker = document.createElement('input');
        picker.type = 'file';
        picker.accept = '.md,.csv,.sql,.json,.js,.ts,.tsx,.yml,.yaml,.kql,.nrql,.txt,text/*';
        picker.addEventListener('change', () => {
          const file = picker.files?.[0];
          if (!file) {
            resolve(null);
            return;
          }
          void file.text().then((content) => resolve({ name: file.name, content, encoding: 'UTF-8' }));
        });
        picker.click();
      }),
    save: async (name, content) => {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = name;
      anchor.click();
      URL.revokeObjectURL(url);
      return { ok: true };
    }
  };
}

function createTauriAdapter(): FsAdapter {
  return {
    open: async () => {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const path = await open({ multiple: false, filters: TEXT_FILTERS });
      if (typeof path !== 'string') return null;
      const { invoke } = await import('@tauri-apps/api/core');
      const file = await invoke<RustFileContent>('read_text_file', { path });
      const name = path.split(/[\\/]/).pop() ?? '未命名.txt';
      return { name, content: file.text, encoding: file.encoding, path };
    },
    save: async (name, content, path) => {
      let target = path;
      if (!target) {
        const { save } = await import('@tauri-apps/plugin-dialog');
        const picked = await save({ defaultPath: name });
        if (!picked) return { ok: false };
        target = picked;
      }
      const { writeTextFile } = await import('@tauri-apps/plugin-fs');
      await writeTextFile(target, content);
      return { ok: true, path: target };
    }
  };
}

/** 平台差异只在这里处理：浏览器用 file input / 下载，Tauri 用 dialog / fs 插件。 */
export const fs: FsAdapter = isTauriEnv ? createTauriAdapter() : createBrowserAdapter();
