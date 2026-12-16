import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  dropCursor,
  rectangularSelection,
  crosshairCursor,
  highlightSpecialChars,
  type ViewUpdate
} from '@codemirror/view';
import { history, defaultKeymap, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, foldGutter, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { search, searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { kernKeymap } from '../keymap';
import { kernTheme, kernHighlight } from './theme';
import { languageExtension, type LangId } from './languages';

/** 大文件模式 / 语言切换时热替换语法扩展。 */
export const languageCompartment = new Compartment();

export function createEditorState(
  doc: string,
  lang: LangId,
  onUpdate: (update: ViewUpdate) => void
): EditorState {
  return EditorState.create({
    doc,
    extensions: [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      foldGutter(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      search({ top: true }),
      EditorView.clickAddsSelectionRange.of((event) => event.altKey),
      keymap.of([
        ...kernKeymap,
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
        indentWithTab
      ]),
      languageCompartment.of(languageExtension(lang)),
      kernTheme,
      syntaxHighlighting(kernHighlight),
      EditorView.updateListener.of(onUpdate)
    ]
  });
}
