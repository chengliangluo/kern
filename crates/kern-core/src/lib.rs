//! Kern 文本核心：rope 文本模型与批量文本操作。
//!
//! 纯函数式、无 UI 依赖，可编译为 wasm 后跑在 WebView 里。

use std::ops::Range;
use ropey::Rope;

#[derive(Debug, Clone)]
pub struct TextBuffer {
    rope: Rope,
}

impl TextBuffer {
    pub fn new(text: &str) -> Self {
        Self { rope: Rope::from_str(text) }
    }

    pub fn as_string(&self) -> String {
        self.rope.to_string()
    }

    pub fn len_chars(&self) -> usize {
        self.rope.len_chars()
    }

    pub fn line_count(&self) -> usize {
        self.rope.len_lines()
    }

    pub fn insert(&mut self, char_idx: usize, text: &str) {
        let idx = char_idx.min(self.rope.len_chars());
        self.rope.insert(idx, text);
    }

    pub fn remove(&mut self, range: Range<usize>) -> String {
        let start = range.start.min(self.rope.len_chars());
        let end = range.end.min(self.rope.len_chars()).max(start);
        let removed = self.rope.slice(start..end).to_string();
        self.rope.remove(start..end);
        removed
    }

    /// 全部替换。大小写不敏感模式目前按 Unicode 小写做朴素匹配。
    pub fn replace_all(&mut self, query: &str, replacement: &str, case_sensitive: bool) -> usize {
        if query.is_empty() {
            return 0;
        }
        let text = self.rope.to_string();
        let (haystack, needle) = if case_sensitive {
            (text.clone(), query.to_string())
        } else {
            (text.to_lowercase(), query.to_lowercase())
        };

        let mut out = String::with_capacity(text.len());
        let mut cursor = 0;
        let mut count = 0;
        while let Some(found) = haystack[cursor..].find(&needle) {
            let start = cursor + found;
            out.push_str(&text[cursor..start]);
            out.push_str(replacement);
            cursor = start + needle.len();
            count += 1;
        }
        if count == 0 {
            return 0;
        }
        out.push_str(&text[cursor..]);
        self.rope = Rope::from_str(&out);
        count
    }

    /// 行去重：空行永远保留。
    pub fn dedupe_lines(&mut self) -> usize {
        let text = self.rope.to_string();
        let mut seen = std::collections::HashSet::new();
        let mut kept = Vec::new();
        let mut removed = 0;
        for line in text.split('\n') {
            if !line.trim().is_empty() && !seen.insert(line.to_string()) {
                removed += 1;
                continue;
            }
            kept.push(line);
        }
        if removed > 0 {
            self.rope = Rope::from_str(&kept.join("\n"));
        }
        removed
    }

    /// 字符偏移 -> (行, 列)，均从 0 开始。
    pub fn line_col(&self, char_idx: usize) -> (usize, usize) {
        let idx = char_idx.min(self.rope.len_chars());
        let line = self.rope.char_to_line(idx);
        let line_start = self.rope.line_to_char(line);
        (line, idx - line_start)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn insert_and_remove_roundtrip() {
        let mut buf = TextBuffer::new("hello world");
        buf.insert(5, ",");
        assert_eq!(buf.as_string(), "hello, world");
        let removed = buf.remove(5..6);
        assert_eq!(removed, ",");
        assert_eq!(buf.as_string(), "hello world");
    }

    #[test]
    fn replace_all_counts_matches() {
        let mut buf = TextBuffer::new("foo Foo foo");
        let n = buf.replace_all("foo", "bar", true);
        assert_eq!(n, 2);
        assert_eq!(buf.as_string(), "bar Foo bar");
    }

    #[test]
    fn replace_all_case_insensitive() {
        let mut buf = TextBuffer::new("foo Foo foo");
        let n = buf.replace_all("foo", "bar", false);
        assert_eq!(n, 3);
        assert_eq!(buf.as_string(), "bar bar bar");
    }

    #[test]
    fn dedupe_keeps_empty_lines() {
        let mut buf = TextBuffer::new("a\nb\na\n\n\nc\nb\n");
        let removed = buf.dedupe_lines();
        assert_eq!(removed, 2);
        assert_eq!(buf.as_string(), "a\nb\n\n\nc\n");
    }

    #[test]
    fn line_col_maps_offsets() {
        let buf = TextBuffer::new("ab\ncd\nef");
        assert_eq!(buf.line_col(0), (0, 0));
        assert_eq!(buf.line_col(4), (1, 1));
        assert_eq!(buf.line_col(8), (2, 2));
    }

    #[test]
    fn cjk_text_roundtrip() {
        let mut buf = TextBuffer::new("你好，Kern");
        buf.insert(3, "世界");
        assert_eq!(buf.as_string(), "你好，世界Kern");
        assert_eq!(buf.len_chars(), 9);
    }
}
