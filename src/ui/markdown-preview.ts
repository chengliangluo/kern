import { marked } from 'marked';

const DANGEROUS_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'BASE', 'FORM']);
const URL_ATTRS = new Set(['href', 'src', 'xlink:href']);

/** 简单清洗：去掉危险标签、事件属性和 javascript: 链接。 */
function sanitize(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_ELEMENT);
  const doomed: Element[] = [];
  while (walker.nextNode()) {
    const el = walker.currentNode as Element;
    if (DANGEROUS_TAGS.has(el.tagName)) {
      doomed.push(el);
      continue;
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if (URL_ATTRS.has(name)) {
        const isSafeDataImage = el.tagName === 'IMG' && name === 'src' && value.startsWith('data:image/');
        if (value.startsWith('javascript:') || (value.startsWith('data:') && !isSafeDataImage)) {
          el.removeAttribute(attr.name);
        }
      }
    }
  }
  doomed.forEach((el) => el.remove());
  return template.innerHTML;
}

export function renderMarkdown(source: string): string {
  try {
    const html = marked.parse(source, { async: false, gfm: true });
    return sanitize(typeof html === 'string' ? html : '');
  } catch {
    const escaped = source.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<pre>${escaped}</pre>`;
  }
}
