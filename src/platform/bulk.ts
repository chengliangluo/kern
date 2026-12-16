import { isTauriEnv } from './fs';

export interface BulkResult {
  text: string;
  count: number;
}

/** 大文档上的全量替换 / 去重交给 Rust 核心，浏览器里返回 null 由前端兜底。 */
export async function rustReplaceAll(
  text: string,
  query: string,
  replacement: string,
  caseSensitive: boolean
): Promise<BulkResult | null> {
  if (!isTauriEnv) return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<BulkResult>('bulk_replace_all', { text, query, replacement, caseSensitive });
}

export async function rustDedupe(text: string): Promise<BulkResult | null> {
  if (!isTauriEnv) return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<BulkResult>('bulk_dedupe', { text });
}
