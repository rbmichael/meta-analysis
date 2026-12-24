// ================= FILE I/O PRIMITIVES =================

// Trigger a file download from a pre-existing Blob object.
// Creates a temporary object URL, clicks a hidden anchor, then revokes the URL.
export function downloadBlobObject(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a   = document.createElement("a");
  a.href    = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Download arbitrary data as a file.
// Wraps the data in a Blob and delegates to downloadBlobObject.
export function downloadBlob(data, filename, mimeType) {
  downloadBlobObject(new Blob([data], { type: mimeType }), filename);
}

// The text of a file and the encoding it was read with. A byte order mark says it (Excel's "Unicode Text" is UTF-16).
// Without one it is UTF-8, unless the bytes are not: then it is Windows-1252, as Excel writes "CSV" on Windows.
export function decodeText(bytes) {
  const [a, b] = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  const marked = a === 0xff && b === 0xfe ? "utf-16le" : a === 0xfe && b === 0xff ? "utf-16be" : null;
  if (marked) return { text: new TextDecoder(marked).decode(bytes), encoding: marked };
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "utf-8" };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" };
  }
}

// Read a File object. Returns a Promise that resolves with decodeText() of its content, or rejects
// if the FileReader fires an error event.
export function readTextFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = e => resolve(decodeText(e.target.result));
    reader.onerror = ()  => reject(new Error("Could not read the selected file."));
    reader.readAsArrayBuffer(file);
  });
}

// ================= CSV SERIALIZATION =================

// Escape a single field per RFC 4180: wrap in double-quotes if the value
// contains a separator, double-quote, or newline; escape internal quotes by doubling.
// Also prefix formula-injection triggers (=, +, -, @, tab, CR) with a single
// quote so Excel/LibreOffice treat the cell as literal text, not a formula.
// Numbers such as -0.2 are safe and stay as they are. parseCSV() removes the quote again.
const CSV_FORMULA_RE = /^[=+\-@\t\r]/;
export function csvField(value) {
  const s = String(value ?? "");
  const isNumber = s.trim() !== "" && isFinite(Number(s));
  const safe = CSV_FORMULA_RE.test(s) && !isNumber ? "'" + s : s;
  if (/[,;|\t"\n\r]/.test(safe)) {   // ; | and tab too: the import guesses the separator from what is outside quotes
    return '"' + safe.replace(/"/g, '""') + '"';
  }
  return safe;
}

// Join an array of values into a single comma-separated CSV row string.
export function csvRow(fields) {
  return fields.map(csvField).join(",");
}

// Serialise a dataset to a complete CSV string.
// Prepends a UTF-8 BOM so Excel opens the file with correct encoding.
// Rows are separated by CRLF per RFC 4180.
export function serializeCSV(headers, rows) {
  const lines = [csvRow(headers), ...rows.map(csvRow)];
  return "\uFEFF" + lines.join("\r\n");
}
