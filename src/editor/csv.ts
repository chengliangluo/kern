import { StreamLanguage } from '@codemirror/language';

interface CsvState {
  line: number;
}

/** 极简 CSV 高亮：逗号、引号单元格、数字、表头行。 */
export const csvLanguage = StreamLanguage.define<CsvState>({
  name: 'csv',
  startState: () => ({ line: 0 }),
  token(stream, state) {
    if (stream.sol()) state.line++;
    if (stream.eat(',')) return 'operator';
    if (stream.eat('"')) {
      while (!stream.eol()) {
        const ch = stream.next();
        if (ch === '"') {
          if (stream.peek() === '"') stream.next();
          else break;
        }
      }
      return 'string';
    }
    if (state.line === 1) {
      stream.next();
      return 'keyword';
    }
    if (stream.match(/^-?\d+(\.\d+)?/)) return 'number';
    stream.next();
    return null;
  }
});
