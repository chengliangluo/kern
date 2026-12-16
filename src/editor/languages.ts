import type { Extension } from '@codemirror/state';
import { markdown } from '@codemirror/lang-markdown';
import { sql } from '@codemirror/lang-sql';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { csvLanguage } from './csv';
import { kqlLanguage, nrqlLanguage } from './querylang';

export type LangId =
  | 'markdown'
  | 'csv'
  | 'sql'
  | 'json'
  | 'javascript'
  | 'typescript'
  | 'yaml'
  | 'html'
  | 'css'
  | 'kql'
  | 'nrql'
  | 'plain';

export const LANG_META: Record<LangId, { label: string }> = {
  markdown: { label: 'Markdown' },
  csv: { label: 'CSV' },
  sql: { label: 'SQL' },
  json: { label: 'JSON' },
  javascript: { label: 'JavaScript' },
  typescript: { label: 'TypeScript' },
  yaml: { label: 'YAML' },
  html: { label: 'HTML' },
  css: { label: 'CSS' },
  kql: { label: 'KQL' },
  nrql: { label: 'NRQL' },
  plain: { label: '纯文本' }
};

export function langFromName(name: string): LangId {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  switch (ext) {
    case 'md':
    case 'markdown':
      return 'markdown';
    case 'csv':
      return 'csv';
    case 'sql':
      return 'sql';
    case 'json':
      return 'json';
    case 'js':
    case 'jsx':
    case 'mjs':
    case 'cjs':
      return 'javascript';
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'yml':
    case 'yaml':
      return 'yaml';
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
      return 'css';
    case 'kql':
      return 'kql';
    case 'nrql':
      return 'nrql';
    default:
      return 'plain';
  }
}

export function languageExtension(lang: LangId): Extension {
  switch (lang) {
    case 'markdown':
      return markdown();
    case 'csv':
      return csvLanguage;
    case 'sql':
      return sql();
    case 'json':
      return json();
    case 'javascript':
      return javascript();
    case 'typescript':
      return javascript({ typescript: true });
    case 'yaml':
      return yaml();
    case 'html':
      return html();
    case 'css':
      return css();
    case 'kql':
      return kqlLanguage;
    case 'nrql':
      return nrqlLanguage;
    default:
      return [];
  }
}
