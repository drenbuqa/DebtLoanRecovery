// Reading and validating what is inside an uploaded Excel/CSV file.
// Nothing here guesses: a value that cannot be read exactly is rejected.
import * as XLSX from 'xlsx';
import { BadRequestException } from '@nestjs/common';

export type Cell = string | number;
/** One non-empty row with its real row number in the file */
export interface Line { num: number; cells: Cell[] }

export function readLines(buffer: Buffer): Line[] {
  const isExcel = buffer.subarray(0, 2).toString() === 'PK' || buffer.subarray(0, 4).toString('hex') === 'd0cf11e0';
  let grid: any[][];
  let first = 0;
  try {
    let wb: XLSX.WorkBook;
    if (isExcel) {
      wb = XLSX.read(buffer, { type: 'buffer', cellDates: false });
    } else {
      // CSV: read as text so names keep ë/ç, and keep every value as typed
      let text: string;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
      catch { text = new TextDecoder('windows-1252').decode(buffer); }
      wb = XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string', raw: true });
    }
    const sheet = wb.Sheets[wb.SheetNames[0]];
    if (sheet['!ref']) first = XLSX.utils.decode_range(sheet['!ref']).s.r;
    grid = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '', blankrows: true });
  } catch {
    throw new BadRequestException('Dokumenti nuk mund të lexohet. Ngarkoni një skedar Excel ose CSV.');
  }
  const lines = grid
    .map((cells, i) => ({
      num: first + i + 1,
      cells: cells.map((c: any): Cell => (typeof c === 'number' ? c : String(c ?? '').trim())),
    }))
    .filter((l) => l.cells.some((c) => c !== ''));
  if (lines.length === 0) throw new BadRequestException('Dokumenti nuk ka rreshta me të dhëna');
  if (lines.length > 50001) throw new BadRequestException('Maksimumi i lejuar është 50,000 rreshta');
  return lines;
}

export function normaliseKey(k: string): string {
  return k.replace(/^\uFEFF/, '').trim().toLowerCase()
    .replace(/[\s\-\/]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

/** 1234.5 · "1.234,50" · "1,234.50" · "4,500" · "€ 500" → number; anything else → null */
export function parseAmount(v: Cell | undefined): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) < 1e12 ? Math.round(v * 100) / 100 : null;
  let s = String(v ?? '').replace(/\s|€|EUR/gi, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^-?\d+([.,]\d{1,2})?$/.test(s)) s = s.replace(',', '.');
  else return null;
  const n = Number(s);
  return Math.abs(n) < 1e12 ? n : null;
}

/** Excel date cell, YYYY-MM-DD or DD.MM.YYYY (day first) → UTC midnight; impossible dates → null */
export function parseDay(v: Cell | undefined): Date | null {
  const s = String(v ?? '').trim();
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    // Excel stores dates as a day number; a time of day is the fraction and is dropped
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86_400_000);
    return d.getUTCFullYear() >= 1950 && d.getUTCFullYear() <= 2100 ? d : null;
  }
  let y: number, m: number, day: number;
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/);
  if (match) [y, m, day] = [+match[1], +match[2], +match[3]];
  else {
    match = s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4}|\d{2})(?: .*)?$/);
    if (!match) return null;
    [day, m, y] = [+match[1], +match[2], +match[3]];
    if (y < 100) y += 2000;
  }
  const d = new Date(Date.UTC(y, m - 1, day));
  const exists = d.getUTCFullYear() === y && d.getUTCMonth() === m - 1 && d.getUTCDate() === day;
  return exists && y >= 1950 && y <= 2100 ? d : null;
}

export const isFutureDay = (d: Date) => d.getTime() > Date.now() + 86_400_000;

export const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Same person despite ë/ç, capitals or name order */
export const nameKey = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\s+/).filter(Boolean).sort().join(' ');
