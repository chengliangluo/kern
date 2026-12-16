import { StreamLanguage, type Language } from '@codemirror/language';

const KQL_KEYWORDS = new Set(
  (
    'let where project project-away project-rename project-reorder extend summarize order sort by take limit top ' +
    'join on in between ago bin count avg sum min max dcount dcountif make-series render evaluate parse mv-expand ' +
    'iff case todatetime tostring toint tolong toreal timespan datetime string int long real bool dynamic union ' +
    'distinct has contains startswith endswith matches regex and or not as asc desc null isnull isnotnull'
  ).split(/\s+/)
);

const NRQL_KEYWORDS = new Set(
  (
    'SELECT FROM WHERE FACET LIMIT OFFSET SINCE UNTIL TIMESERIES COMPARE WITH AS AND OR NOT IN LIKE IS NULL ' +
    'SLIDE BY MAX MIN AVERAGE SUM COUNT PERCENTILE MEDIAN STDDEV UNIQUE DISTINCT RAW EXTRAPOLATE PREDICT CLAMP ' +
    'AUTO WEEK MONTH YEAR HOUR MINUTE DAY ASC DESC ASOF'
  ).split(/\s+/)
);

/** KQL / NRQL 共用的轻量查询语言高亮。 */
function defineQueryLanguage(name: string, keywords: Set<string>): Language {
  return StreamLanguage.define({
    name,
    token(stream) {
      if (stream.match('//') || stream.match('--')) {
        stream.skipToEnd();
        return 'comment';
      }
      if (stream.match(/^"(?:[^"\\]|\\.)*"?/) || stream.match(/^'(?:[^'\\]|\\.)*'?/)) return 'string';
      if (stream.match(/^\d+(?:\.\d+)?(?:ms|s|m|h|d|w)?\b/)) return 'number';
      if (stream.match(/^[A-Za-z_][\w-]*/)) {
        const word = stream.current().toLowerCase();
        return keywords.has(word) ? 'keyword' : 'variableName';
      }
      if (stream.match(/^(==|!=|<=|>=|=~|!~|<>)/)) return 'operator';
      if (stream.match(/^[|+\-*/=<>!]/)) return 'operator';
      if (stream.match(/^[()[\]{},.;:]/)) return 'punctuation';
      stream.next();
      return null;
    }
  });
}

export const kqlLanguage = defineQueryLanguage('kql', KQL_KEYWORDS);
export const nrqlLanguage = defineQueryLanguage('nrql', NRQL_KEYWORDS);
