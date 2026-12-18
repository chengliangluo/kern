import assert from 'node:assert/strict';
import process from 'node:process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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

/* 语言矩阵用的临时文件（应用不再自带示例文档） */
const FIXTURES = {
  'note.md': '# 标题\n\n一些 **粗体** 和 `代码`。\n',
  'data.csv': '城市,人口\n上海,2487\n',
  'query.sql': 'SELECT * FROM orders WHERE amount > 100;\n',
  'data.json': '{\n  "name": "kern"\n}\n',
  'app.ts': 'const answer: number = 42;\nconsole.log(answer);\n',
  'config.yml': 'app:\n  name: Kern\n',
  'q.kql': 'AppRequests | where Success == false | take 5\n',
  'e.nrql': 'SELECT count(*) FROM Transaction SINCE 1 hour ago\n',
  'page.html': '<!DOCTYPE html>\n<p>hello</p>\n',
  'style.css': 'body {\n  margin: 0;\n}\n'
};
const LANG_LABELS = {
  'note.md': 'Markdown',
  'data.csv': 'CSV',
  'query.sql': 'SQL',
  'data.json': 'JSON',
  'app.ts': 'TypeScript',
  'config.yml': 'YAML',
  'q.kql': 'KQL',
  'e.nrql': 'NRQL',
  'page.html': 'HTML',
  'style.css': 'CSS'
};

const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kern-fixtures-'));
for (const [name, content] of Object.entries(FIXTURES)) {
  fs.writeFileSync(path.join(fixtureDir, name), content, 'utf8');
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

const openFixture = async (name) => {
  const before = await page.$$eval('.tab', (els) => els.length);
  const [chooser] = await Promise.all([page.waitForFileChooser(), page.click('#openBtn')]);
  await chooser.accept([path.join(fixtureDir, name)]);
  await page.waitForFunction((n) => document.querySelectorAll('.tab').length === n, {}, before + 1);
};

try {
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.cm-editor');

  // 1. 空文档启动：默认示例已移除
  const initialTabs = await page.$$eval('.tab', (els) => els.map((el) => el.textContent?.trim() ?? ''));
  assert.equal(initialTabs.length, 1, `应只有 1 个初始标签，实际 ${initialTabs.length}`);
  assert.match(initialTabs[0], /未命名\.txt/);
  assert.equal(await page.$eval('#stLang', (el) => el.textContent), '纯文本');
  assert.equal(await page.evaluate(() => document.getElementById('emptyHint').hidden), false, '空文档应显示引导提示');

  // 2. 输入 + Ctrl+D + Ctrl+F2
  await page.click('.cm-content');
  await page.keyboard.type('alpha beta alpha gamma alpha');
  assert.equal(await page.evaluate(() => document.getElementById('emptyHint').hidden), true, '输入后引导提示应隐藏');
  await page.evaluate(() => {
    const view = window.__kern.getView();
    const text = view.state.doc.toString();
    const pos = text.indexOf('alpha');
    view.dispatch({ selection: { anchor: pos, head: pos + 5 } });
    view.focus();
  });
  await mod('d');
  const rangeCount = await page.evaluate(() => window.__kern.getView().state.selection.ranges.length);
  assert.ok(rangeCount >= 2, `Ctrl+D 应产生多选区，实际 ${rangeCount}`);

  await page.evaluate(() => {
    const view = window.__kern.getView();
    const pos = view.state.doc.toString().indexOf('alpha');
    view.dispatch({ selection: { anchor: pos } });
    view.focus();
  });
  await page.keyboard.down('Control');
  await page.keyboard.press('F2');
  await page.keyboard.up('Control');
  const f2Ranges = await page.evaluate(() => window.__kern.getView().state.selection.ranges.length);
  assert.ok(f2Ranges >= 3, `Ctrl+F2 应选中全部相同词，实际 ${f2Ranges}`);

  // 3. 去重行
  await page.evaluate(() => {
    const view = window.__kern.getView();
    view.dispatch({ changes: { from: view.state.doc.length, insert: '\n重复\n重复\n' }, selection: { anchor: 0 } });
    view.focus();
  });
  const linesBefore = await page.evaluate(() => window.__kern.getView().state.doc.lines);
  await page.click('#dedupeBtn');
  const linesAfter = await page.evaluate(() => window.__kern.getView().state.doc.lines);
  assert.ok(linesAfter < linesBefore, `去重应减少行数：${linesBefore} -> ${linesAfter}`);

  // 4. Ctrl+F 查找面板
  await mod('f');
  await page.waitForSelector('.cm-search', { visible: true });
  await page.keyboard.press('Escape');

  // 5. 右键菜单：编辑区 + 标签页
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

  // 6. 语言矩阵：逐个打开文件，状态栏语言正确
  for (const name of Object.keys(FIXTURES)) {
    await openFixture(name);
    const shown = await page.$eval('#stLang', (el) => el.textContent);
    assert.equal(shown, LANG_LABELS[name], `${name} 应识别为 ${LANG_LABELS[name]}`);
  }

  // 7. 命令面板 → Markdown 预览
  await page.evaluate(() => {
    const tab = [...document.querySelectorAll('.tab')].find((el) => el.textContent?.includes('note.md'));
    tab?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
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

  // 9. 字号快捷键 Ctrl+= / Ctrl+0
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
  assert.equal(fontReset, '14px', 'Ctrl+0 应重置字号');

  // 10. 主题切换
  const themeBefore = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.click('#themeToggle');
  const themeAfter = await page.evaluate(() => document.documentElement.dataset.theme);
  assert.notEqual(themeBefore, themeAfter, '主题应切换');

  // 11. 没有页面级 JS 错误
  assert.deepEqual(pageErrors, [], `页面报错：${pageErrors.join(' | ')}`);

  console.log('冒烟测试通过 ✓');
} finally {
  await browser.close();
  fs.rmSync(fixtureDir, { recursive: true, force: true });
}
