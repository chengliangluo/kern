import assert from 'node:assert/strict';
import process from 'node:process';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const EDGE_CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
];
const executablePath = EDGE_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  console.error('找不到 Edge，无法运行冒烟测试');
  process.exit(1);
}

const url = process.env.KERN_URL || 'http://localhost:4173/';
const browser = await puppeteer.launch({ executablePath, headless: true });
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(String(error)));

const mod = async (key) => {
  await page.keyboard.down('Control');
  await page.keyboard.press(key);
  await page.keyboard.up('Control');
};

try {
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.cm-editor');

  // 1. 初始渲染：9 个示例标签
  const tabs = await page.$$eval('.tab', (els) => els.map((el) => el.textContent?.trim() ?? ''));
  assert.equal(tabs.length, 9, `应有 9 个标签，实际 ${tabs.length}`);
  assert.match(tabs[0], /开始\.md/);

  // 2. 语言矩阵：切换每个示例标签，状态栏显示对应语言
  const expected = {
    yaml: 'YAML',
    kql: 'KQL',
    nrql: 'NRQL',
    sql: 'SQL',
    typescript: 'TypeScript',
    html: 'HTML',
    css: 'CSS',
    csv: 'CSV'
  };
  for (const [lang, label] of Object.entries(expected)) {
    const id = await page.evaluate((l) => {
      const doc = window.__kern.getDocs().find((d) => d.lang === l);
      return doc ? doc.id : null;
    }, lang);
    assert.ok(id, `应存在 ${lang} 示例`);
    await page.click(`.tab[data-id="${id}"]`);
    const shown = await page.$eval('#stLang', (el) => el.textContent);
    assert.equal(shown, label, `${lang} 状态栏语言应为 ${label}`);
  }

  // 3. 输入生效
  await page.click('.cm-content');
  await page.keyboard.type('X');
  const textAfterType = await page.evaluate(() => window.__kern.getView().state.doc.toString());
  assert.ok(textAfterType.includes('X'), '键盘输入应写入文档');

  // 3.5 字号快捷键 Ctrl+= / Ctrl+0
  const fontBefore = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--editor-font-size').trim()
  );
  await page.keyboard.down('Control');
  await page.keyboard.press('Equal');
  await page.keyboard.up('Control');
  const fontAfter = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--editor-font-size').trim()
  );
  assert.notEqual(fontBefore, fontAfter, 'Ctrl+= 应增大字号');
  await page.keyboard.down('Control');
  await page.keyboard.press('Digit0');
  await page.keyboard.up('Control');
  const fontReset = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--editor-font-size').trim()
  );
  assert.equal(fontReset, '13px', 'Ctrl+0 应重置字号');

  // 4. 回到 Markdown，Ctrl+D 选中下一个相同文本
  await page.evaluate(() => {
    const md = window.__kern.getDocs().find((d) => d.lang === 'markdown');
    document.querySelector(`.tab[data-id="${md.id}"]`)?.click();
  });
  await page.evaluate(() => {
    const view = window.__kern.getView();
    const text = view.state.doc.toString();
    const pos = text.indexOf('重复行示例');
    view.dispatch({ selection: { anchor: pos, head: pos + 5 } });
    view.focus();
  });
  await mod('d');
  const rangeCount = await page.evaluate(() => window.__kern.getView().state.selection.ranges.length);
  assert.ok(rangeCount >= 2, `Ctrl+D 应产生多选区，实际 ${rangeCount}`);

  // 4.5 Ctrl+F2 选中光标所在词的全部出现处
  await page.evaluate(() => {
    const view = window.__kern.getView();
    const text = view.state.doc.toString();
    const pos = text.indexOf('重复行示例') + 2;
    view.dispatch({ selection: { anchor: pos } });
    view.focus();
  });
  await page.keyboard.down('Control');
  await page.keyboard.press('F2');
  await page.keyboard.up('Control');
  const f2Ranges = await page.evaluate(() => window.__kern.getView().state.selection.ranges.length);
  assert.ok(f2Ranges >= 2, `Ctrl+F2 应选中全部相同词，实际 ${f2Ranges}`);

  // 5. 去重行
  await page.evaluate(() => {
    const view = window.__kern.getView();
    view.dispatch({ selection: { anchor: 0 } });
    view.focus();
  });
  const linesBefore = await page.evaluate(() => window.__kern.getView().state.doc.lines);
  await page.click('#dedupeBtn');
  const linesAfter = await page.evaluate(() => window.__kern.getView().state.doc.lines);
  assert.ok(linesAfter < linesBefore, `去重应减少行数：${linesBefore} -> ${linesAfter}`);

  // 6. Ctrl+F 查找面板
  await mod('f');
  await page.waitForSelector('.cm-search', { visible: true });
  await page.keyboard.press('Escape');

  // 6.5 右键菜单：编辑区 + 标签页
  await page.evaluate(() => {
    document.querySelector('.cm-content')?.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })
    );
  });
  await page.waitForSelector('.context-menu', { visible: true });
  const editorMenu = await page.$$eval('.context-menu .menu-item', (els) => els.map((el) => el.textContent ?? ''));
  assert.ok(editorMenu.some((label) => label.includes('查找')), '编辑区右键菜单应包含「查找」');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => !!document.querySelector('.context-menu')), false, 'Esc 应关闭右键菜单');

  await page.evaluate(() => {
    document.querySelector('.tab')?.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 100 })
    );
  });
  await page.waitForSelector('.context-menu', { visible: true });
  const tabMenu = await page.$$eval('.context-menu .menu-item', (els) => els.map((el) => el.textContent ?? ''));
  assert.ok(tabMenu.some((label) => label.includes('关闭其他标签')), '标签右键菜单应包含「关闭其他标签」');
  await page.keyboard.press('Escape');

  // 7. 命令面板 → Markdown 预览
  await page.keyboard.down('Control');
  await page.keyboard.down('Shift');
  await page.keyboard.press('p');
  await page.keyboard.up('Shift');
  await page.keyboard.up('Control');
  await page.waitForSelector('#paletteOverlay:not([hidden])');
  await page.type('#paletteInput', '预览');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#editorShell.show-preview');
  const previewHtml = await page.$eval('#previewBody', (el) => el.innerHTML);
  assert.match(previewHtml, /<h1/, '预览应渲染出标题');

  // 8. 和弦键位 Ctrl+K Ctrl+S
  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  await page.keyboard.down('Control');
  await page.keyboard.press('s');
  await page.keyboard.up('Control');
  await page.waitForSelector('#shortcutsOverlay:not([hidden])');
  await page.keyboard.press('Escape');

  // 9. 主题切换
  const themeBefore = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.click('#themeToggle');
  const themeAfter = await page.evaluate(() => document.documentElement.dataset.theme);
  assert.notEqual(themeBefore, themeAfter, '主题应切换');

  // 10. 没有页面级 JS 错误
  assert.deepEqual(pageErrors, [], `页面报错：${pageErrors.join(' | ')}`);

  console.log('冒烟测试通过 ✓');
} finally {
  await browser.close();
}
