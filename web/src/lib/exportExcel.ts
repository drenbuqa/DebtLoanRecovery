import * as XLSX from "xlsx";

/** Rows per request when a page collects everything for Excel. Few, big requests: the server allows 120 a minute. */
export const EXPORT_PAGE_SIZE = 2000;

/** Text for the Excel button while the rows are being collected. */
export const exportProgress = (done: number, total: number) =>
  `${done.toLocaleString("de-DE")} / ${total.toLocaleString("de-DE")}`;

/** Saves a file that is already in memory. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // Not at once: Safari and phones may still be reading it
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadExcel(rows: Record<string, any>[], filename: string) {
  // Let the screen show that something is happening before the file is built
  await new Promise((resolve) => setTimeout(resolve, 30));

  const ws = rows.length ? XLSX.utils.json_to_sheet(rows, { dense: true } as XLSX.JSON2SheetOpts) : XLSX.utils.aoa_to_sheet([["Nuk ka të dhëna"]]);

  if (rows.length) {
    // Auto-size columns based on content
    ws["!cols"] = Object.keys(rows[0]).map((key) => {
      const maxDataLen = rows.reduce((max, row) => Math.max(max, row[key] == null ? 0 : String(row[key]).length), 0);
      return { wch: Math.min(Math.max(key.length, maxDataLen) + 2, 40) };
    });
    // Freeze the header row
    ws["!freeze"] = { xSplit: 0, ySplit: 1, topLeftCell: "A2", activePane: "bottomLeft" };
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  const zip = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
  const file = typeof CompressionStream === "undefined" ? zip : await packZip(zip);
  saveBlob(new Blob([file as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${filename}.xlsx`);
}

/**
 * SheetJS stores the parts of an .xlsx unpacked, so large files were huge and froze the device
 * that opened them. This packs them (about 10× smaller), with the browser's own compressor.
 * Same as api/src/common/xlsx-pack.ts.
 */
async function packZip(zip: Uint8Array): Promise<Uint8Array> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const u16 = (at: number) => view.getUint16(at, true);
  const u32 = (at: number) => view.getUint32(at, true);

  let end = zip.length - 22;
  while (end > 0 && u32(end) !== 0x06054b50) end--;
  const count = u16(end + 10);
  let entry = u32(end + 16); // start of the list of parts

  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < count; i++) {
    const method = u16(entry + 10), crc = u32(entry + 16), size = u32(entry + 20), fullSize = u32(entry + 24);
    const nameLength = u16(entry + 28), local = u32(entry + 42);
    const name = zip.subarray(entry + 46, entry + 46 + nameLength);
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    entry += 46 + nameLength + u16(entry + 30) + u16(entry + 32);

    const stored = zip.subarray(start, start + size);
    const data = method === 0
      ? new Uint8Array(await new Response(new Blob([stored as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer())
      : stored;
    const packed = method === 0 ? 8 : method;

    const header = new Uint8Array(30);
    const h = new DataView(header.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(8, packed, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true);
    h.setUint32(22, fullSize, true);
    h.setUint16(26, name.length, true);

    const record = new Uint8Array(46);
    const r = new DataView(record.buffer);
    r.setUint32(0, 0x02014b50, true);
    r.setUint16(4, 20, true);
    r.setUint16(6, 20, true);
    r.setUint16(10, packed, true);
    r.setUint32(16, crc, true);
    r.setUint32(20, data.length, true);
    r.setUint32(24, fullSize, true);
    r.setUint16(28, name.length, true);
    r.setUint32(42, offset, true);

    parts.push(header, name, data);
    directory.push(record, name);
    offset += header.length + name.length + data.length;
  }

  const listLength = directory.reduce((sum, d) => sum + d.length, 0);
  const tail = new Uint8Array(22);
  const t = new DataView(tail.buffer);
  t.setUint32(0, 0x06054b50, true);
  t.setUint16(8, count, true);
  t.setUint16(10, count, true);
  t.setUint32(12, listLength, true);
  t.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...parts, ...directory, tail] as BlobPart[]).arrayBuffer());
}
