export interface SampleDoc {
  name: string;
  content: string;
}

export const SAMPLES: SampleDoc[] = [
  {
    name: '开始.md',
    content: `# 开始使用 Kern

> 轻量、极快、好看的文本编辑器。按 **Ctrl+Shift+V** 打开 Markdown 预览。

## 常用操作

- **Ctrl+D** 选中下一个相同文本
- **Ctrl+Shift+L** 选中全部相同文本
- **Alt+点击** 添加多光标
- **Ctrl+Shift+P** 命令面板
- **Alt+Shift+D** 去重行（Kern 自有）
- 在编辑区、标签页上**右键**试试菜单

## 支持的格式

| 格式 | 扩展名 |
| --- | --- |
| Markdown | .md |
| CSV | .csv |
| SQL | .sql |
| JSON | .json |
| JavaScript / TypeScript | .js / .ts |
| YAML | .yml |
| HTML / CSS | .html / .css |
| KQL | .kql |
| NRQL | .nrql |

## 代码

\`\`\`ts
const kern = { fast: true, focused: true };
\`\`\`

---

重复行示例
重复行示例
重复行示例
`
  },
  {
    name: '数据.csv',
    content: `城市,区域,人口(万),面积(km²),备注
上海,华东,2487,6341,直辖市
北京,华北,2189,16411,直辖市
深圳,华南,1779,1997,"计划单列市"
杭州,华东,1237,16850,省会
成都,西南,2126,14335,省会
上海,华东,2487,6341,直辖市`
  },
  {
    name: '查询.sql',
    content: `-- 各城市订单汇总
SELECT
    c.name AS 城市,
    COUNT(o.id) AS 订单数,
    SUM(o.amount) AS 总金额
FROM orders AS o
JOIN cities AS c ON c.id = o.city_id
WHERE o.created_at >= '2026-01-01'
GROUP BY c.name
ORDER BY 总金额 DESC
LIMIT 20;`
  },
  {
    name: 'app.ts',
    content: `interface Edit {
  from: number;
  to: number;
  insert: string;
}

/** 把一组编辑合并成一个补丁。 */
export function mergeEdits(edits: Edit[]): Edit[] {
  const sorted = [...edits].sort((a, b) => a.from - b.from);
  const merged: Edit[] = [];
  for (const edit of sorted) {
    const last = merged[merged.length - 1];
    if (last && edit.from <= last.to) {
      last.to = Math.max(last.to, edit.to);
      last.insert += edit.insert;
    } else {
      merged.push({ ...edit });
    }
  }
  return merged;
}

const sample: Edit[] = [
  { from: 4, to: 6, insert: 'Kern' },
  { from: 0, to: 1, insert: '#' }
];

console.log(mergeEdits(sample));`
  },
  {
    name: '页面.html',
    content: `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>Kern 示例页</title>
  <link rel="stylesheet" href="样式.css" />
</head>
<body>
  <main class="card">
    <h1>Kern<span class="caret"></span></h1>
    <p>轻量、极快、好看的文本编辑器。</p>
    <button id="hello">点我</button>
  </main>
  <script>
    document.getElementById('hello').addEventListener('click', () => {
      console.log('hello from kern');
    });
  </script>
</body>
</html>`
  },
  {
    name: '样式.css',
    content: `:root {
  --paper: #fcfbf8;
  --ink: #211d17;
  --accent: #e06a00;
}

body {
  margin: 0;
  font-family: "Segoe UI", sans-serif;
  background: var(--paper);
  color: var(--ink);
}

.card {
  max-width: 640px;
  margin: 48px auto;
  padding: 32px;
  border: 1px solid rgba(33, 29, 23, .12);
  border-radius: 16px;
}

.caret {
  display: inline-block;
  width: 3px;
  height: 1em;
  margin-left: 3px;
  background: var(--accent);
}`
  },
  {
    name: 'config.yml',
    content: `# Kern 示例配置
app:
  name: Kern
  theme: dark
  fontSize: 13

editor:
  tabSize: 4
  lineEnding: LF
  largeFileThreshold: 2000000

languages:
  - markdown
  - csv
  - sql
  - json
  - typescript
  - yaml
  - html
  - css
  - kql
  - nrql`
  },
  {
    name: 'queries.kql',
    content: `// KQL 示例：最近一小时的错误日志
let window = 1h;
AppRequests
| where TimeGenerated > ago(window)
| where Success == false
| summarize Errors = count(), AvgDuration = avg(DurationMs) by bin(TimeGenerated, 5m), OperationName
| order by Errors desc
| take 20`
  },
  {
    name: 'events.nrql',
    content: `-- NRQL 示例：按接口统计错误率
SELECT percentage(count(*), WHERE error IS true) AS '错误率',
       average(duration) AS '平均耗时',
       count(*) AS '请求数'
FROM Transaction
WHERE appName = 'kern-api'
FACET name
SINCE 1 hour ago
TIMESERIES AUTO
LIMIT 50`
  }
];
