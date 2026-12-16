use kern_core::TextBuffer;
use serde::Serialize;

#[derive(Serialize)]
struct BulkResult {
    text: String,
    count: usize,
}

#[derive(Serialize)]
struct FileContent {
    text: String,
    encoding: String,
    eol: String,
    had_errors: bool,
}

#[tauri::command]
fn bulk_replace_all(text: String, query: String, replacement: String, case_sensitive: bool) -> BulkResult {
    let mut buffer = TextBuffer::new(&text);
    let count = buffer.replace_all(&query, &replacement, case_sensitive);
    BulkResult { text: buffer.as_string(), count }
}

#[tauri::command]
fn bulk_dedupe(text: String) -> BulkResult {
    let mut buffer = TextBuffer::new(&text);
    let count = buffer.dedupe_lines();
    BulkResult { text: buffer.as_string(), count }
}

/// 读取任意编码的文本文件：探测编码 → 解码 → 报告换行符。
#[tauri::command]
fn read_text_file(path: String) -> Result<FileContent, String> {
    let bytes = std::fs::read(&path).map_err(|error| error.to_string())?;
    let mut detector = chardetng::EncodingDetector::new();
    detector.feed(&bytes, true);
    let encoding = detector.guess(None, true);
    let (decoded, _, had_errors) = encoding.decode(&bytes);
    let text = decoded.into_owned();
    let eol = if text.contains("\r\n") { "CRLF" } else { "LF" };
    Ok(FileContent {
        text,
        encoding: encoding.name().to_string(),
        eol: eol.to_string(),
        had_errors,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![bulk_replace_all, bulk_dedupe, read_text_file])
        .run(tauri::generate_context!())
        .expect("Kern 启动失败");
}
