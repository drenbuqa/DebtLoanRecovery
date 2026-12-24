import { deflateRaw } from 'zlib';
import { promisify } from 'util';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const XLSX = require('xlsx');

const deflate = promisify(deflateRaw);

/**
 * The workbook as an .xlsx file, properly compressed.
 * SheetJS stores the sheets unpacked (a large report was ~90 MB and froze the computer that
 * opened it), and its own `compression` option packs poorly. Here each part of the file is
 * deflated with Node's zlib, off the main thread: about 10× smaller.
 */
export async function xlsxBuffer(workbook: unknown): Promise<Buffer> {
  const zip: Buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  return packZip(zip);
}

/** Re-writes a zip whose parts are stored (uncompressed) so that they are deflated. */
export async function packZip(zip: Buffer): Promise<Buffer> {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = zip.readUInt16LE(end + 10);
  let entry = zip.readUInt32LE(end + 16); // start of the list of parts

  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (let i = 0; i < count; i++) {
    const method = zip.readUInt16LE(entry + 10);
    const crc = zip.readUInt32LE(entry + 16);
    const size = zip.readUInt32LE(entry + 20);
    const fullSize = zip.readUInt32LE(entry + 24);
    const nameLength = zip.readUInt16LE(entry + 28);
    const name = zip.subarray(entry + 46, entry + 46 + nameLength);
    const local = zip.readUInt32LE(entry + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    entry += 46 + nameLength + zip.readUInt16LE(entry + 30) + zip.readUInt16LE(entry + 32);

    const stored = zip.subarray(start, start + size);
    const data = method === 0 ? await deflate(stored) : stored;
    const packed = method === 0 ? 8 : method;

    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(packed, 8);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(fullSize, 22);
    header.writeUInt16LE(name.length, 26);

    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(20, 4);
    record.writeUInt16LE(20, 6);
    record.writeUInt16LE(packed, 10);
    record.writeUInt32LE(crc, 16);
    record.writeUInt32LE(data.length, 20);
    record.writeUInt32LE(fullSize, 24);
    record.writeUInt16LE(name.length, 28);
    record.writeUInt32LE(offset, 42);

    parts.push(header, name, data);
    directory.push(record, name);
    offset += header.length + name.length + data.length;
  }

  const list = Buffer.concat(directory);
  const tail = Buffer.alloc(22);
  tail.writeUInt32LE(0x06054b50, 0);
  tail.writeUInt16LE(count, 8);
  tail.writeUInt16LE(count, 10);
  tail.writeUInt32LE(list.length, 12);
  tail.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, list, tail]);
}
