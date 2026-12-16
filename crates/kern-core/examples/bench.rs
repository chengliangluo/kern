//! 简单的文本操作基准：cargo run --release --example bench -p kern-core

use std::time::Instant;
use kern_core::TextBuffer;

fn main() {
    let mut text = String::new();
    for i in 0..200_000 {
        text.push_str(&format!(
            "line {i}: the quick brown fox jumps over the lazy dog {}\n",
            i % 977
        ));
    }
    println!("文档: {} 行, {} MB", text.lines().count(), text.len() / 1_048_576);

    let t = Instant::now();
    let mut buffer = TextBuffer::new(&text);
    println!("构建 rope: {:?}", t.elapsed());

    let t = Instant::now();
    let replaced = buffer.replace_all("fox", "cat", true);
    println!("replace_all: {replaced} 处, {:?}", t.elapsed());

    let t = Instant::now();
    let removed = buffer.dedupe_lines();
    println!("dedupe_lines: {removed} 行, {:?}", t.elapsed());

    let t = Instant::now();
    let (line, col) = buffer.line_col(buffer.len_chars() / 2);
    println!("line_col: ({line}, {col}), {:?}", t.elapsed());
}
