import { Injectable, BadRequestException, ConflictException, Logger, OnModuleInit } from '@nestjs/common';
import { ActivityType, ActivityOutcome, CaseStatus, ImportType, LoanPartyRole, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { cancelPromiseOfActivity, refreshCasePromiseState } from '../promises/promise-logic';
import { Cell, Line, dayKey, isFutureDay, nameKey, normaliseKey, parseAmount, parseDay, readLines } from './parse';
import { appliedOf, changeBalance, round2 } from '../payments/balance';
import * as XLSX from 'xlsx';

// ── Column aliases ─────────────────────────────────────────────────────────────
// Maps any recognisable bank column name → our canonical key.
const COL_ALIASES: Record<string, string> = {
  // Personal ID
  'personal_id': 'personal_id', 'personalid': 'personal_id', 'id_number': 'personal_id',
  'id_nr': 'personal_id', 'nr_personal': 'personal_id', 'numri_personal': 'personal_id',
  'nid': 'personal_id', 'national_id': 'personal_id', 'ssn': 'personal_id',
  // Full name (combined — split during import)
  'full_name': 'full_name', 'fullname': 'full_name',
  'customer_name': 'full_name', 'client_name': 'full_name', 'debtor_name': 'full_name',
  'name_of_the_debtor': 'full_name', 'owners_name': 'full_name',
  'borrower_name': 'full_name', 'emri_mbiemri': 'full_name',
  // First / last name
  'first_name': 'first_name', 'firstname': 'first_name', 'emri': 'first_name',
  'last_name': 'last_name', 'lastname': 'last_name', 'mbiemri': 'last_name', 'surname': 'last_name',
  'family_name': 'last_name',
  // Phones
  'phone1': 'phone1', 'phone_1': 'phone1', 'phone': 'phone1', 'mobile': 'phone1',
  'tel': 'phone1', 'telefon': 'phone1', 'tel1': 'phone1', 'celular': 'phone1',
  'phone_nr': 'phone1', 'phone_number': 'phone1',
  'phone2': 'phone2', 'phone_2': 'phone2', 'tel2': 'phone2', 'alternative_phone': 'phone2',
  // Contact
  'address': 'address', 'adresa': 'address', 'addr': 'address', 'home_address': 'address',
  'city': 'city', 'qyteti': 'city', 'town': 'city', 'municipality': 'city',
  // Loan
  'loan_number': 'loan_number', 'loannumber': 'loan_number', 'loan_no': 'loan_number',
  'loan_id': 'loan_number', 'credit_number': 'loan_number', 'numri_kredise': 'loan_number',
  'contract_number': 'loan_number', 'agreement_number': 'loan_number', 'ref': 'loan_number',
  'ld_limit_number': 'loan_number', 'ld_limit_no': 'loan_number', 'limit_number': 'loan_number',
  // Institution
  'institution_name': 'institution_name', 'bank': 'institution_name', 'banka': 'institution_name',
  'lender': 'institution_name', 'creditor': 'institution_name', 'institution': 'institution_name',
  'bank_name': 'institution_name',
  // Amounts
  'original_loan_amount': 'original_loan_amount', 'original_amount': 'original_loan_amount',
  'loan_amount': 'original_loan_amount', 'principal': 'original_loan_amount',
  'shuma_origjinale': 'original_loan_amount', 'amount_approved': 'original_loan_amount',
  'approval_amount': 'original_loan_amount',
  'principal_amount': 'principal_amount', 'disbursed_amount': 'principal_amount',
  'disbursement_amount': 'principal_amount', 'amount_disbursed': 'principal_amount',
  'disb_amt': 'principal_amount',
  'current_outstanding_balance': 'current_outstanding_balance', 'outstanding_balance': 'current_outstanding_balance',
  'balance': 'current_outstanding_balance', 'remaining_balance': 'current_outstanding_balance',
  'current_balance': 'current_outstanding_balance', 'borxhi_aktual': 'current_outstanding_balance',
  'outstanding': 'current_outstanding_balance', 'due_amount': 'current_outstanding_balance',
  'outs_balance': 'current_outstanding_balance', 'outsbalance': 'current_outstanding_balance',
  // Currency / rate / product
  'currency': 'currency', 'monedha': 'currency', 'ccy': 'currency',
  'interest_rate': 'interest_rate', 'rate': 'interest_rate', 'norma_interesit': 'interest_rate',
  'product_type': 'product_type', 'product': 'product_type', 'loan_type': 'product_type',
  // Dates
  'disbursement_date': 'disbursement_date', 'issue_date': 'disbursement_date',
  'loan_date': 'disbursement_date', 'start_date': 'disbursement_date', 'data_disbursimit': 'disbursement_date',
  'last_payment_date': 'last_payment_date', 'last_payment': 'last_payment_date',
  'data_pageses_se_fundit': 'last_payment_date',
  // Office (DLR internal — only map explicit DLR office codes, never bank branch codes)
  'office_code': 'office_code', 'office': 'office_code',
  // DLR Officers — by UUID (preferred, exact)
  'assigned_officer_id': 'assigned_officer_id',
  'secondary_officer_id': 'secondary_officer_id',
  'dlr_officer_id': 'assigned_officer_id',
  'dlr_secondary_officer_id': 'secondary_officer_id',
  // DLR Officers — by name (fallback, fuzzy match)
  'dlr_first_collection_officer': 'assigned_officer_name',
  'dlr_second_collection_officer': 'secondary_officer_name',
  'collection_officer': 'assigned_officer_name',
  'first_collection_officer': 'assigned_officer_name',
  'second_collection_officer': 'secondary_officer_name',
  'zyrtari': 'assigned_officer_name',
  'zyrtari_kryesor': 'assigned_officer_name',
  'zyrtari_dytesor': 'secondary_officer_name',
  'zyrtari_i_pare': 'assigned_officer_name',
  'zyrtari_i_dyte': 'secondary_officer_name',
  // Guarantor 1
  'guarantor_personal_id': 'guarantor_personal_id',
  '1_guarantor_personal_id': 'guarantor_personal_id',
  'guarantor_id': 'guarantor_personal_id',
  'garanti_1_nid': 'guarantor_personal_id', 'garanti_nid': 'guarantor_personal_id',
  'guarantor_first_name': 'guarantor_first_name', 'guarantor_firstname': 'guarantor_first_name',
  'guarantor_last_name': 'guarantor_last_name', 'guarantor_lastname': 'guarantor_last_name',
  'guarantor_first_last_name': 'guarantor_full_name',
  '1_guarantor_first_last_name': 'guarantor_full_name',
  'garanti_1_emri_mbiemri': 'guarantor_full_name', 'garanti_emri_mbiemri': 'guarantor_full_name',
  'guarantor_phone': 'guarantor_phone', 'guarantor_tel': 'guarantor_phone',
  '1_guarantor_phone': 'guarantor_phone',
  'garanti_1_telefoni': 'guarantor_phone', 'garanti_telefoni': 'guarantor_phone',
  // Guarantor 2
  '2_guarantor_personal_id': 'guarantor2_personal_id',
  'guarantor2_personal_id': 'guarantor2_personal_id',
  'garanti_2_nid': 'guarantor2_personal_id',
  '2_guarantor_first_last_name': 'guarantor2_full_name',
  'guarantor2_first_last_name': 'guarantor2_full_name',
  'garanti_2_emri_mbiemri': 'guarantor2_full_name',
  '2_guarantor_phone': 'guarantor2_phone',
  'guarantor2_phone': 'guarantor2_phone',
  'garanti_2_telefoni': 'guarantor2_phone',
  // Co-borrower
  'co_borrower_personal_id': 'co_borrower_personal_id', 'coborrower_id': 'co_borrower_personal_id',
  'co_borrower_first_name': 'co_borrower_first_name', 'coborrower_firstname': 'co_borrower_first_name',
  'co_borrower_last_name': 'co_borrower_last_name', 'coborrower_lastname': 'co_borrower_last_name',
  'co_borrower_first_last_name': 'co_borrower_full_name',
  'coborrower_first_last_name': 'co_borrower_full_name',
  'co_borrower_phone': 'co_borrower_phone', 'coborrower_phone': 'co_borrower_phone',
  // Bank-specific known columns (from real exports)
  'owners_personal_id': 'personal_id',
  'cur_address': 'address', 'cur_town': 'city',
  'approval_date': 'disbursement_date',
  'principal_due_after_deduction_of_recoveries': 'current_outstanding_balance',
};

const REQUIRED_COLS = [
  'full_name',
  'loan_number', 'institution_name',
  'current_outstanding_balance',
];

interface ImportRow {
  personal_id: string;
  full_name: string;
  phone1?: string;
  phone2?: string;
  address?: string;
  city?: string;
  loan_number: string;
  institution_name: string;
  original_loan_amount?: string;
  principal_amount?: string;
  current_outstanding_balance: string;
  currency?: string;
  interest_rate?: string;
  product_type?: string;
  disbursement_date?: string;
  last_payment_date?: string;
  office_code?: string;
  assigned_officer_id?: string;
  secondary_officer_id?: string;
  assigned_officer_name?: string;
  secondary_officer_name?: string;
  // Guarantor 1 (individual or combined)
  guarantor_personal_id?: string;
  guarantor_full_name?: string;
  guarantor_first_name?: string;
  guarantor_last_name?: string;
  guarantor_phone?: string;
  // Guarantor 2
  guarantor2_personal_id?: string;
  guarantor2_full_name?: string;
  guarantor2_phone?: string;
  // Co-borrower
  co_borrower_personal_id?: string;
  co_borrower_full_name?: string;
  co_borrower_first_name?: string;
  co_borrower_last_name?: string;
  co_borrower_phone?: string;
  [key: string]: string | undefined;
}

function resolveKey(raw: string): string {
  const norm = normaliseKey(raw);
  return COL_ALIASES[norm] ?? norm;
}

// Strip Excel's .0 suffix from numeric IDs: "1234567890.0" → "1234567890"
function cleanId(v: string | undefined): string {
  return String(v ?? '').trim().replace(/\.0+$/, '');
}

interface Party { role: LoanPartyRole; personalId: string; fullName: string; phone?: string }

interface PortfolioRow {
  num: number; loanNumber: string; personalId: string; fullName: string; institutionId: string;
  officeId?: string; assignedOfficerId?: string; secondaryOfficerId?: string;
  address?: string; city?: string; phones: (string | undefined)[]; productType?: string;
  balance: number; originalAmount: number; principalAmount: number; interestRate?: number;
  disbursementDate?: Date; lastPaymentDate?: Date; parties: Party[];
}

// ── Field metadata ─────────────────────────────────────────────────────────────

export const ALL_FIELDS: { key: string; label: string; required: boolean }[] = [
  // Required
  { key: 'personal_id',                 label: 'NID / Numri Personal',             required: false },
  { key: 'full_name',                   label: 'Emri Mbiemri',                      required: true },
  { key: 'loan_number',                 label: 'Numri i Kredisë',                   required: true },
  { key: 'institution_name',            label: 'Institucioni',                      required: true },
  { key: 'current_outstanding_balance', label: 'Balanca e Mbetur',                  required: true },
  // Personal info (optional)
  { key: 'phone1',                      label: 'Telefoni 1',                        required: false },
  { key: 'phone2',                      label: 'Telefoni 2',                        required: false },
  { key: 'address',                     label: 'Adresa',                            required: false },
  { key: 'city',                        label: 'Qyteti',                            required: false },
  // Loan amounts
  { key: 'original_loan_amount',        label: 'Shuma Origjinale',                  required: false },
  { key: 'principal_amount',            label: 'Shuma Principalit',                 required: false },
  // Loan details
  { key: 'product_type',                label: 'Lloji i Kredisë',                   required: false },
  { key: 'interest_rate',               label: 'Norma e Interesit',                 required: false },
  { key: 'currency',                    label: 'Valuta',                            required: false },
  // Dates
  { key: 'disbursement_date',           label: 'Data e Disbursimit',                required: false },
  { key: 'last_payment_date',           label: 'Data e Pagesës së Fundit',          required: false },
  // Assignment
  { key: 'office_code',                 label: 'Kodi i Zyrës',                      required: false },
  { key: 'assigned_officer_name',       label: 'Oficeri i Parë i Mbledhjes (DLR)',  required: false },
  { key: 'secondary_officer_name',      label: 'Oficeri i Dytë i Mbledhjes (DLR)', required: false },
  // Guarantor 1
  { key: 'guarantor_personal_id',       label: 'Garanti 1 – NID',                  required: false },
  { key: 'guarantor_full_name',         label: 'Garanti 1 – Emri Mbiemri',         required: false },
  { key: 'guarantor_phone',             label: 'Garanti 1 – Telefoni',             required: false },
  // Guarantor 2
  { key: 'guarantor2_personal_id',      label: 'Garanti 2 – NID',                  required: false },
  { key: 'guarantor2_full_name',        label: 'Garanti 2 – Emri Mbiemri',         required: false },
  { key: 'guarantor2_phone',            label: 'Garanti 2 – Telefoni',             required: false },
  // Co-borrower
  { key: 'co_borrower_personal_id',     label: 'Ko-huamarrësi – NID',              required: false },
  { key: 'co_borrower_full_name',       label: 'Ko-huamarrësi – Emri Mbiemri',     required: false },
  { key: 'co_borrower_phone',           label: 'Ko-huamarrësi – Telefoni',         required: false },
];

// ── Result of every import ─────────────────────────────────────────────────────

export interface RowNote { row: number; ref: string; error: string }

export interface ImportOutcome {
  preview: boolean;      // true = only checked, nothing was saved
  total: number;         // data rows in the file
  succeeded: number;     // rows saved (or that will be saved)
  failed: number;        // rows with a problem
  skipped: number;       // rows with nothing to do (already in the system)
  errors: RowNote[];     // problems and skipped rows, with the reason
  changes: string[];     // what will change, for the check screen
  amount?: number;       // total euros, for payment imports and deletion
}

export const BULK_TYPES = ['officer', 'secondary_officer', 'office', 'institution', 'city', 'balance', 'phone2', 'guarantor1', 'guarantor2', 'inactive', 'edit_payment', 'delete_payment'] as const;
export type BulkType = typeof BULK_TYPES[number];

type Tx = Prisma.TransactionClient;
const TX_OPTIONS = { timeout: 600_000, maxWait: 20_000 };
const NEW_STATUSES = ['CLOSED', 'SUSPENDED', 'LEGAL', 'ANKES', 'AKTGJYKIM'];
const PHONE = /^[+\d\s()\/.\-]{5,30}$/;

/** A problem with one row; anything else is a real failure of the import */
class RowError extends Error {}

function outcome(preview: boolean, total: number, succeeded: number, errors: RowNote[], skippedNotes: RowNote[] = [], changes: string[] = [], amount?: number): ImportOutcome {
  return {
    preview, total, succeeded,
    failed: errors.length,
    skipped: skippedNotes.length,
    errors: [...errors, ...skippedNotes].sort((a, b) => a.row - b.row).slice(0, 500),
    changes: changes.slice(0, 200),
    ...(amount !== undefined && { amount: Math.round(amount * 100) / 100 }),
  };
}

/** Column headers of the first row → values of each following row */
function toRecords(lines: Line[], key: (header: string) => string) {
  const headers = lines[0].cells.map((c) => key(String(c)));
  const records = lines.slice(1).map((line) => {
    const values: Record<string, Cell> = {};
    headers.forEach((h, i) => { if (h && (values[h] === undefined || values[h] === '')) values[h] = line.cells[i] ?? ''; });
    return { num: line.num, values };
  });
  return { headers, records };
}

function groupBy<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
}

const pick = (values: Record<string, Cell>, ...keys: string[]): Cell => {
  for (const k of keys) if (values[k] !== undefined && values[k] !== '') return values[k];
  return '';
};
const text = (v: Cell | undefined) => String(v ?? '').trim();

function requireColumns(headers: string[], columns: [string, string[]][]) {
  const missing = columns.filter(([, names]) => !names.some((n) => headers.includes(n))).map(([label]) => label);
  if (missing.length) throw new BadRequestException(`Kolona të detyrueshme mungojnë: ${missing.join(', ')}. Përdorni templatein.`);
}

// ── Service ────────────────────────────────────────────────────────────────────

@Injectable()
export class ImportService implements OnModuleInit {
  private readonly logger = new Logger('Import');
  /** One import at a time, so two uploads can't create the same records twice */
  private busy = false;

  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  /** An import still "processing" at startup was cut off by a restart */
  async onModuleInit() {
    await this.prisma.importJob
      .updateMany({ where: { status: 'PROCESSING' }, data: { status: 'FAILED', completedAt: new Date() } })
      .catch((e) => this.logger.error(e.message));
  }

  private lock() {
    if (this.busy) throw new ConflictException('Një import tjetër është duke u procesuar. Prisni të përfundojë dhe provoni përsëri.');
    this.busy = true;
    return () => { this.busy = false; };
  }

  private async exclusive<T>(preview: boolean, run: () => Promise<T>): Promise<T> {
    if (preview) return run();
    const release = this.lock();
    try { return await run(); } finally { release(); }
  }

  private createJob(importType: ImportType, fileName: string, uploadedById: string, totalRows: number) {
    return this.prisma.importJob.create({
      data: { uploadedById, importType, fileName: fileName.slice(0, 255), status: 'PROCESSING', totalRows, startedAt: new Date() },
    });
  }

  private async finishJob(db: Tx, jobId: string, result: { succeeded: number; errors: RowNote[] }) {
    if (result.errors.length) {
      await db.importError.createMany({
        data: result.errors.slice(0, 500).map((e) => ({ importJobId: jobId, rowNumber: e.row, errorMessage: `${e.ref}: ${e.error}` })),
      });
    }
    await db.importJob.update({
      where: { id: jobId },
      data: { status: 'COMPLETED', successfulRows: result.succeeded, failedRows: result.errors.length, completedAt: new Date() },
    });
  }

  /** Save everything or nothing */
  private async saveAll(jobId: string, write: (tx: Tx) => Promise<void>) {
    try {
      await this.prisma.$transaction(write, TX_OPTIONS);
    } catch (e: any) {
      this.logger.error(e.message);
      await this.prisma.importJob.update({ where: { id: jobId }, data: { status: 'FAILED', completedAt: new Date() } }).catch(() => {});
      throw new BadRequestException('Importi dështoi dhe asgjë nuk u ruajt. Provoni përsëri.');
    }
  }

  private async refreshCases(caseIds: Iterable<string>) {
    for (const caseId of new Set(caseIds)) {
      await refreshCasePromiseState(this.prisma, caseId).catch((e) => this.logger.error(`promise refresh ${caseId}: ${e.message}`));
    }
  }

  /** Case references typed in any capitalisation → case */
  private async findCases(refs: string[]) {
    const wanted = [...new Set(refs.filter(Boolean).flatMap((r) => [r, r.toUpperCase()]))];
    const cases = await this.prisma.case.findMany({
      where: { caseReference: { in: wanted } },
      select: {
        id: true, caseReference: true, loanId: true, status: true, assignedOfficerId: true, secondaryOfficerId: true, officeId: true,
        loan: { select: { borrowerId: true, institutionId: true, currentOutstandingBalance: true, borrower: { select: { city: true } } } },
      },
    });
    const byRef = new Map(cases.map((c) => [c.caseReference.toUpperCase(), c]));
    return (ref: string) => byRef.get(ref.toUpperCase());
  }

  private async officerCodes() {
    const officers = await this.prisma.user.findMany({ where: { isActive: true }, select: { id: true, userCode: true, fullName: true, role: true } });
    return { officers, byCode: new Map(officers.map((o) => [String(o.userCode), o])) };
  }

  templateXlsx(): Buffer {
    const headers = [
      'personal_id', 'full_name',
      'phone1', 'phone2', 'address', 'city',
      'loan_number', 'institution_name',
      'collection_officer', 'second_collection_officer',
      'original_loan_amount', 'current_outstanding_balance',
      'product_type', 'disbursement_date', 'last_payment_date',
      'office_code',
      '1_guarantor_personal_id', '1_guarantor_first_last_name', '1_guarantor_phone',
      '2_guarantor_personal_id', '2_guarantor_first_last_name', '2_guarantor_phone',
      'co_borrower_personal_id', 'co_borrower_first_last_name', 'co_borrower_phone',
    ];
    const example = [
      '1234567890', 'Arben Gashi',
      '+38344123456', '', 'Rruga Nene Tereza 12', 19,
      'PCB-2024-001', 9,
      1, '',
      15000, 12500,
      'Consumer', '2024-01-15', '2024-11-01',
      'PRK',
      '9876543210', 'Vjosa Berisha', '+38344654321',
      '', 'Agron Berisha', '+38344654322',
      '', '', '',
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, example]);

    // Column widths
    ws['!cols'] = headers.map(h => ({ wch: Math.max(h.length + 4, 16) }));

    XLSX.utils.book_append_sheet(wb, ws, 'Import');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  }

  templateActivitiesXlsx(): Buffer {
    const headers = ['case_reference', 'activity_type', 'date', 'officer_code', 'outcome', 'notes', 'promise_amount', 'promise_date', 'next_action_date'];
    const types = ['CALL','VISIT','SMS','EMAIL','LETTER','PROMISE_TO_PAY','PAYMENT_RECEIVED','LEGAL_ACTION','NOTE','FIELD_VISIT','CALL_BORROWER','CALL_GUARANTOR','VISIT_BORROWER','VISIT_GUARANTOR','WARNING_LETTER','MEETING_BORROWER','MEETING_GUARANTOR'].join(', ');
    const outcomes = ['CONTACTED','NO_ANSWER','PROMISE_RECEIVED','REFUSED','PARTIAL_PAYMENT','FULL_PAYMENT','DISPUTE','DECEASED','OTHER'].join(', ');
    const examples = [
      ['DLR-2024-ABCDEF', 'CALL', '2024-03-15', 3, 'CONTACTED', 'Klienti u kontaktua, premtoi pagesë brenda javës', '', '', '2024-03-22'],
      ['DLR-2024-GHIJKL', 'PROMISE_TO_PAY', '2024-03-16', 3, 'PROMISE_RECEIVED', 'Premtim pagese', 500, '2024-03-30', ''],
      ['DLR-2024-MNOPQR', 'VISIT', '2024-03-17', '', 'NO_ANSWER', 'Nuk u gjet në shtëpi', '', '', ''],
      ['', '', '', '', '', `Llojet e aktivitetit (activity_type): ${types}`, '', '', ''],
      ['', '', '', '', '', `Rezultatet (outcome): ${outcomes}`, '', '', ''],
      ['', '', '', '', '', 'promise_date: data e premtimit (për PROMISE_TO_PAY)', '', '', ''],
      ['', '', '', '', '', 'next_action_date: data e ndjekjes së radhës', '', '', ''],
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...examples]);
    ws['!cols'] = [{ wch: 22 }, { wch: 20 }, { wch: 14 }, { wch: 14 }, { wch: 20 }, { wch: 50 }, { wch: 16 }, { wch: 16 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Aktivitetet');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  }

  templatePaymentsXlsx(): Buffer {
    const headers = ['case_reference', 'amount', 'date', 'reference', 'officer_code', 'notes'];
    const examples = [
      ['DLR-2024-ABCDEF', 500.00, '2024-03-15', 'PAY-2024-001', 3, 'Pagesa e parë e muajit mars'],
      ['DLR-2024-GHIJKL', 1200.50, '2024-03-16', '', 3, ''],
      ['DLR-2024-MNOPQR', 300.00, '2024-03-17', 'PAY-2024-003', '', 'Pagese e pjesshme'],
      ['', '', '', '', '', 'reference: nëse lihet bosh gjenerohet automatikisht'],
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...examples]);
    ws['!cols'] = [{ wch: 22 }, { wch: 12 }, { wch: 14 }, { wch: 20 }, { wch: 14 }, { wch: 50 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Pagesat');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  }

  async listJobs(limit = 20, type?: string): Promise<any[]> {
    const jobs = await this.prisma.importJob.findMany({
      where: type ? { importType: type as ImportType } : {},
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true, fileName: true, status: true, importType: true,
        totalRows: true, successfulRows: true, failedRows: true,
        createdAt: true, completedAt: true,
        uploadedBy: { select: { fullName: true } },
        errors: { select: { rowNumber: true, errorMessage: true }, orderBy: { rowNumber: 'asc' }, take: 100 },
      },
    });
    return jobs.map((j) => ({ ...j, skippedRows: Math.max(0, j.totalRows - j.successfulRows - j.failedRows) }));
  }

  // ── Activity type alias map ────────────────────────────────────────────────────
  private static readonly ACTIVITY_TYPE_ALIASES: Record<string, string> = {
    call: 'CALL', telefonatë: 'CALL', telefonata: 'CALL', tel: 'CALL',
    visit: 'VISIT', vizitë: 'VISIT', vizita: 'VISIT',
    sms: 'SMS',
    email: 'EMAIL', 'e-mail': 'EMAIL',
    letter: 'LETTER', letër: 'LETTER', letra: 'LETTER',
    promise_to_pay: 'PROMISE_TO_PAY', premtim: 'PROMISE_TO_PAY', premtimpages: 'PROMISE_TO_PAY',
    payment_received: 'PAYMENT_RECEIVED', pagesa: 'PAYMENT_RECEIVED', payment: 'PAYMENT_RECEIVED',
    legal_action: 'LEGAL_ACTION', ligjore: 'LEGAL_ACTION', legal: 'LEGAL_ACTION',
    note: 'NOTE', shënim: 'NOTE', shenium: 'NOTE',
    field_visit: 'FIELD_VISIT', vizitëtereni: 'FIELD_VISIT',
    call_borrower: 'CALL_BORROWER', call_guarantor: 'CALL_GUARANTOR',
    visit_borrower: 'VISIT_BORROWER', visit_guarantor: 'VISIT_GUARANTOR',
    warning_letter: 'WARNING_LETTER', letërvërejtje: 'WARNING_LETTER',
    meeting_borrower: 'MEETING_BORROWER', meeting_guarantor: 'MEETING_GUARANTOR',
  };

  private static readonly ACTIVITY_OUTCOME_ALIASES: Record<string, string> = {
    contacted: 'CONTACTED', kontaktuar: 'CONTACTED',
    no_answer: 'NO_ANSWER', s_ka_përgjigjur: 'NO_ANSWER', nopërgjigjje: 'NO_ANSWER',
    promise_received: 'PROMISE_RECEIVED', premtim: 'PROMISE_RECEIVED',
    refused: 'REFUSED', refuzuar: 'REFUSED',
    partial_payment: 'PARTIAL_PAYMENT', pagesëpjesshme: 'PARTIAL_PAYMENT',
    full_payment: 'FULL_PAYMENT', pagesëplote: 'FULL_PAYMENT',
    dispute: 'DISPUTE', mosmarrëveshje: 'DISPUTE',
    deceased: 'DECEASED', vdekur: 'DECEASED',
    other: 'OTHER', tjetër: 'OTHER',
  };

  private resolveActivityType(raw: string): string | null {
    if (!raw?.trim()) return null;
    const norm = raw.trim().toLowerCase().replace(/[\s\-\/]+/g, '_').replace(/[^a-zëç0-9_]/g, '');
    const alias = ImportService.ACTIVITY_TYPE_ALIASES[norm];
    if (alias) return alias;
    const upper = raw.trim().toUpperCase();
    const valid = ['CALL','VISIT','SMS','EMAIL','LETTER','PROMISE_TO_PAY','PAYMENT_RECEIVED','LEGAL_ACTION','NOTE','FIELD_VISIT','CALL_BORROWER','CALL_GUARANTOR','VISIT_BORROWER','VISIT_GUARANTOR','WARNING_LETTER','MEETING_BORROWER','MEETING_GUARANTOR'];
    return valid.includes(upper) ? upper : null;
  }

  private resolveActivityOutcome(raw: string): string | null {
    if (!raw?.trim()) return null;
    const norm = raw.trim().toLowerCase().replace(/[\s\-\/]+/g, '_').replace(/[^a-zëç0-9_]/g, '');
    const alias = ImportService.ACTIVITY_OUTCOME_ALIASES[norm];
    if (alias) return alias;
    const upper = raw.trim().toUpperCase();
    const valid = ['CONTACTED','NO_ANSWER','PROMISE_RECEIVED','REFUSED','PARTIAL_PAYMENT','FULL_PAYMENT','DISPUTE','DECEASED','OTHER'];
    return valid.includes(upper) ? upper : null;
  }

  // ── Activities ───────────────────────────────────────────────────────────────

  importActivities(buffer: Buffer, importedById: string, fileName: string, preview: boolean): Promise<ImportOutcome> {
    return this.exclusive(preview, async () => {
      const { headers, records } = toRecords(readLines(buffer), normaliseKey);
      const REF = ['case_reference', 'caseref', 'ref'];
      const TYPE = ['activity_type', 'activitytype', 'tipi', 'type'];
      const DATE = ['date', 'data', 'occurred_at'];
      requireColumns(headers, [['case_reference', REF], ['activity_type', TYPE], ['date', DATE]]);
      // The template's help lines only fill the notes column
      const rows = records.filter((r) => pick(r.values, ...REF) !== '' || pick(r.values, ...TYPE) !== '');
      if (rows.length === 0) throw new BadRequestException('Dokumenti nuk ka rreshta me të dhëna');

      const findCase = await this.findCases(rows.map((r) => text(pick(r.values, ...REF))));
      const { byCode } = await this.officerCodes();
      const caseIds = rows.map((r) => findCase(text(pick(r.values, ...REF)))?.id).filter(Boolean) as string[];
      const sameKey = (caseId: string, type: string, date: Date, notes: string) => `${caseId}|${type}|${dayKey(date)}|${notes}`;
      const known = new Set(
        (await this.prisma.activity.findMany({
          where: { caseId: { in: caseIds }, deletedAt: null },
          select: { caseId: true, activityType: true, occurredAt: true, notes: true },
        })).map((a) => sameKey(a.caseId, a.activityType, a.occurredAt, (a.notes ?? '').trim())),
      );

      const errors: RowNote[] = [];
      const activities: (Prisma.ActivityCreateManyInput & { id: string })[] = [];
      const promises: Prisma.PromiseToPayCreateManyInput[] = [];

      for (const { num, values } of rows) {
        const ref = text(pick(values, ...REF));
        try {
          if (!ref) throw new RowError('case_reference mungon');
          const cas = findCase(ref);
          if (!cas) throw new RowError('klienti me këtë referencë nuk u gjet');
          const typeRaw = text(pick(values, ...TYPE));
          const activityType = this.resolveActivityType(typeRaw);
          if (!activityType) throw new RowError(`activity_type "${typeRaw}" nuk njihet`);
          const dateRaw = pick(values, ...DATE);
          const occurredAt = parseDay(dateRaw);
          if (!occurredAt) throw new RowError(`data "${dateRaw}" nuk është datë e vlefshme (p.sh. 25.12.2025)`);
          if (isFutureDay(occurredAt)) throw new RowError('data e aktivitetit është në të ardhmen');

          const outcomeRaw = text(pick(values, 'outcome', 'rezultati'));
          const result = outcomeRaw ? this.resolveActivityOutcome(outcomeRaw) : null;
          if (outcomeRaw && !result) throw new RowError(`outcome "${outcomeRaw}" nuk njihet`);

          const code = text(pick(values, 'officer_code', 'officer', 'zyrtari'));
          if (code && !byCode.has(code)) throw new RowError(`kodi i zyrtarit "${code}" nuk ekziston`);
          const officerId = code ? byCode.get(code)!.id : importedById;

          const optionalDay = (raw: Cell, label: string) => {
            if (raw === '') return undefined;
            const d = parseDay(raw);
            if (!d) throw new RowError(`${label} "${raw}" nuk është datë e vlefshme`);
            return d;
          };
          const promiseDate = optionalDay(pick(values, 'promise_date', 'data_premtimit', 'datapremtimit'), 'promise_date');
          const nextActionDate = optionalDay(pick(values, 'next_action_date', 'data_ndjekjes', 'followup', 'follow_up'), 'next_action_date');
          const amountRaw = pick(values, 'promise_amount', 'shuma', 'vlera');
          const promiseAmount = amountRaw === '' ? undefined : parseAmount(amountRaw);
          if (promiseAmount === null || (promiseAmount !== undefined && promiseAmount < 0)) throw new RowError(`shuma "${amountRaw}" nuk është numër i vlefshëm`);

          const isPromise = activityType === 'PROMISE_TO_PAY' || result === 'PROMISE_RECEIVED';
          const due = promiseDate ?? nextActionDate;
          if (isPromise && !due) throw new RowError('premtimi duhet të ketë datë (promise_date)');
          if (isPromise && !promiseAmount) throw new RowError('premtimi duhet të ketë shumë (promise_amount)');

          const notes = text(pick(values, 'notes', 'shenime', 'shenimet', 'pershkrimi'));
          const key = sameKey(cas.id, activityType, occurredAt, notes);
          if (known.has(key)) throw new RowError('ky aktivitet ekziston tashmë — nuk u importua');
          known.add(key);

          const id = randomUUID();
          activities.push({
            id, caseId: cas.id, officerId, activityType: activityType as any, occurredAt,
            notes: notes || undefined, outcome: (result ?? undefined) as any,
            promiseAmount: promiseAmount || undefined, nextActionDate: nextActionDate ?? promiseDate,
          });
          if (isPromise) promises.push({ caseId: cas.id, activityId: id, createdById: officerId, promisedAmount: promiseAmount!, promiseDate: due! });
        } catch (e) {
          if (!(e instanceof RowError)) throw e;
          errors.push({ row: num, ref: ref || '—', error: e.message });
        }
      }

      const summary = outcome(preview, rows.length, activities.length, errors, [], [
        `${activities.length} aktivitete, prej tyre ${promises.length} premtime`,
      ]);
      if (preview || activities.length === 0) return summary;

      // Oldest conversation first, so the newest promise of each client stays current
      activities.sort((a, b) => (a.occurredAt as Date).getTime() - (b.occurredAt as Date).getTime());
      const job = await this.createJob('ACTIVITIES', fileName, importedById, rows.length);
      await this.saveAll(job.id, async (tx) => {
        await tx.activity.createMany({ data: activities.map((a) => ({ ...a, importJobId: job.id })) });
        if (promises.length) await tx.promiseToPay.createMany({ data: promises });
        await this.finishJob(tx, job.id, { succeeded: activities.length, errors });
      });
      await this.refreshCases(activities.map((a) => a.caseId));
      return summary;
    });
  }

  // ── Payments ─────────────────────────────────────────────────────────────────

  importPayments(buffer: Buffer, importedById: string, fileName: string, preview: boolean): Promise<ImportOutcome> {
    return this.exclusive(preview, async () => {
      const { headers, records } = toRecords(readLines(buffer), normaliseKey);
      const REF = ['case_reference', 'caseref', 'ref'];
      const AMOUNT = ['amount', 'shuma', 'vlera'];
      const DATE = ['date', 'data', 'payment_date'];
      requireColumns(headers, [['case_reference', REF], ['amount', AMOUNT], ['date', DATE]]);
      const rows = records.filter((r) => pick(r.values, ...REF) !== '' || pick(r.values, ...AMOUNT) !== '');
      if (rows.length === 0) throw new BadRequestException('Dokumenti nuk ka rreshta me të dhëna');

      const findCase = await this.findCases(rows.map((r) => text(pick(r.values, ...REF))));
      const { byCode } = await this.officerCodes();
      const caseIds = rows.map((r) => findCase(text(pick(r.values, ...REF)))?.id).filter(Boolean) as string[];
      const existingRefs = new Set((await this.prisma.payment.findMany({ select: { paymentReference: true } })).map((p) => p.paymentReference));
      // Same client, amount and date as a payment that is not deleted = duplicate
      const paymentKey = (caseId: string, amount: number, date: Date) => `${caseId}|${amount.toFixed(2)}|${dayKey(date)}`;
      const known = new Set(
        (await this.prisma.payment.findMany({
          where: { caseId: { in: caseIds }, voidedAt: null },
          select: { caseId: true, amount: true, paymentDate: true },
        })).map((p) => paymentKey(p.caseId, Number(p.amount), p.paymentDate)),
      );

      const errors: RowNote[] = [];
      const payments: (Prisma.PaymentCreateManyInput & { amount: number; paymentDate: Date })[] = [];
      // Debt left per client while the rows are added up, for the check screen
      const debt = new Map<string, { ref: string; before: number; left: number }>();
      let total = 0;

      for (const { num, values } of rows) {
        const ref = text(pick(values, ...REF));
        try {
          if (!ref) throw new RowError('case_reference mungon');
          const cas = findCase(ref);
          if (!cas) throw new RowError('klienti me këtë referencë nuk u gjet');
          const amountRaw = pick(values, ...AMOUNT);
          const amount = parseAmount(amountRaw);
          if (amount === null || amount <= 0) throw new RowError(`shuma "${amountRaw}" nuk është e vlefshme`);
          const dateRaw = pick(values, ...DATE);
          const paymentDate = parseDay(dateRaw);
          if (!paymentDate) throw new RowError(`data "${dateRaw}" nuk është datë e vlefshme (p.sh. 25.12.2025)`);
          if (isFutureDay(paymentDate)) throw new RowError('data e pagesës është në të ardhmen');
          const code = text(pick(values, 'officer_code', 'officer', 'zyrtari'));
          if (code && !byCode.has(code)) throw new RowError(`kodi i zyrtarit "${code}" nuk ekziston`);

          const key = paymentKey(cas.id, amount, paymentDate);
          if (known.has(key)) throw new RowError('pagesa ekziston tashmë (i njëjti klient, shumë dhe datë) — nuk u importua');
          known.add(key);

          let paymentReference = text(pick(values, 'reference', 'payment_reference', 'referenca')).slice(0, 50)
            || `IMP-${cas.caseReference.slice(-6)}-${num}-${Date.now().toString(36)}`.slice(0, 50);
          if (existingRefs.has(paymentReference)) paymentReference = `${paymentReference.slice(0, 40)}-${randomUUID().slice(0, 8)}`;
          existingRefs.add(paymentReference);

          payments.push({
            caseId: cas.id, officerId: code ? byCode.get(code)!.id : importedById, paymentReference, amount, paymentDate,
            notes: text(pick(values, 'notes', 'shenime', 'shenimet')).slice(0, 500) || undefined,
          });
          total += amount;
          const d = debt.get(cas.id) ?? { ref: cas.caseReference, before: Number(cas.loan.currentOutstandingBalance), left: Number(cas.loan.currentOutstandingBalance) };
          d.left = Math.max(0, round2(d.left - amount));
          debt.set(cas.id, d);
        } catch (e) {
          if (!(e instanceof RowError)) throw e;
          errors.push({ row: num, ref: ref || '—', error: e.message });
        }
      }

      const summary = outcome(preview, rows.length, payments.length, errors, [], [...debt.values()].map((d) => `${d.ref}: borxhi €${d.before} → €${d.left}`), total);
      if (preview || payments.length === 0) return summary;

      const job = await this.createJob('PAYMENTS', fileName, importedById, rows.length);
      await this.saveAll(job.id, async (tx) => {
        // Payments lower the debt, oldest first; each one remembers how much it took off
        const applied = new Map<Prisma.PaymentCreateManyInput, number>();
        for (const [caseId, list] of groupBy(payments, (p) => p.caseId)) {
          list.sort((a, b) => a.paymentDate.getTime() - b.paymentDate.getTime());
          const sum = round2(list.reduce((s, p) => s + p.amount, 0));
          let taken = -(await changeBalance(tx, caseId, -sum, importedById, 'PAYMENT', list[list.length - 1].paymentDate));
          for (const p of list) {
            const part = Math.min(taken, p.amount);
            applied.set(p, round2(part));
            taken = round2(taken - part);
          }
        }
        await tx.payment.createMany({ data: payments.map((p) => ({ ...p, importJobId: job.id, balanceApplied: applied.get(p) ?? 0 })) });
        await this.finishJob(tx, job.id, { succeeded: payments.length, errors });
      });
      // Payments dated after a promise was registered resolve it (same rule as a single payment)
      await this.refreshCases(payments.map((p) => p.caseId));
      return summary;
    });
  }

  // ── Clients (portfolio) ──────────────────────────────────────────────────────

  /** Reads and validates every row; writes nothing */
  private async planPortfolio(buffer: Buffer) {
    const { headers, records } = toRecords(readLines(buffer), resolveKey);
    const nameColumns = ['full_name', 'first_name', 'last_name'];
    requireColumns(headers, [
      ['full_name (Emri Mbiemri)', nameColumns],
      ['loan_number (Numri i Kredisë)', ['loan_number']],
      ['institution_name (Institucioni)', ['institution_name']],
      ['current_outstanding_balance (Balanca)', ['current_outstanding_balance']],
    ]);

    const institutions = await this.prisma.institution.findMany({ select: { id: true, name: true, shortName: true, code: true } });
    const instLookup = new Map<string, string>();
    for (const i of institutions) for (const k of [String(i.code), i.name, i.shortName]) instLookup.set(k.toLowerCase().trim(), i.id);
    const offices = new Map((await this.prisma.office.findMany({ select: { id: true, code: true } })).map((o) => [o.code.toLowerCase(), o.id]));
    const { officers, byCode } = await this.officerCodes();
    const cities = new Map((await this.prisma.city.findMany({ select: { code: true, name: true } })).map((c) => [String(c.code), c.name]));
    const existingLoans = new Set((await this.prisma.loan.findMany({ select: { loanNumber: true } })).map((l) => l.loanNumber));
    const people = new Map(
      (await this.prisma.person.findMany({ select: { personalId: true, fullName: true } })).map((p) => [p.personalId, p.fullName]),
    );

    // Exactly one officer must match: code, ID, full name, or a first name nobody else has
    const findOfficer = (raw: string) => {
      if (!raw) return undefined;
      const exact = byCode.get(raw) ?? officers.find((o) => o.id === raw);
      if (exact) return exact.id;
      const key = nameKey(raw);
      const byName = officers.filter((o) => nameKey(o.fullName) === key);
      const byFirst = byName.length ? byName : officers.filter((o) => !/\s/.test(raw) && nameKey(o.fullName.split(/\s+/)[0]) === key);
      if (byFirst.length !== 1) throw new RowError(byFirst.length ? `ka disa zyrtarë me emrin "${raw}" — përdorni kodin` : `zyrtari "${raw}" nuk ekziston`);
      return byFirst[0].id;
    };

    const errors: RowNote[] = [];
    const skippedRows: RowNote[] = [];
    const valid: PortfolioRow[] = [];
    const seenLoans = new Set<string>();

    for (const { num, values } of records) {
      // Bank exports write 0 for missing data
      const field = (k: string) => { const v = text(values[k]); return v === '0' ? '' : v; };
      const loanNumber = cleanId(text(values.loan_number));
      try {
        const fullName = (field('full_name') || `${field('first_name')} ${field('last_name')}`).trim();
        if (!fullName) throw new RowError('emri i plotë mungon');
        if (fullName.length > 200) throw new RowError('emri është shumë i gjatë');
        if (!loanNumber) throw new RowError('numri i kredisë mungon');
        if (loanNumber.length > 30) throw new RowError('numri i kredisë ka më shumë se 30 karaktere');
        if (existingLoans.has(loanNumber)) { skippedRows.push({ row: num, ref: loanNumber, error: 'kredia ekziston tashmë — anashkalohet (nuk ndryshohet)' }); continue; }
        if (seenLoans.has(loanNumber)) throw new RowError('numri i kredisë përsëritet në dokument');

        const instRaw = text(values.institution_name);
        if (!instRaw) throw new RowError('institucioni mungon');
        const institutionId = instLookup.get(instRaw.toLowerCase());
        if (!institutionId) throw new RowError(`institucioni "${instRaw}" nuk ekziston — shtojeni te faqja Institucione ose përdorni kodin`);

        const amount = (k: string, label: string, required = false) => {
          const raw = values[k] ?? '';
          if (raw === '') { if (required) throw new RowError(`${label} mungon`); return 0; }
          const n = parseAmount(raw);
          if (n === null || n < 0) throw new RowError(`${label} "${raw}" nuk është numër i vlefshëm`);
          return n;
        };
        const balance = amount('current_outstanding_balance', 'borxhi aktual', true);
        const originalRaw = amount('original_loan_amount', 'shuma origjinale');
        const principalRaw = amount('principal_amount', 'principali');
        const interestText = text(values.interest_rate).replace('%', '').replace(',', '.').trim();
        const interestRate = interestText === '' ? undefined : Number(interestText);
        if (interestRate !== undefined && !(interestRate >= 0 && interestRate < 1000)) throw new RowError(`norma e interesit "${values.interest_rate}" nuk është e vlefshme`);

        const date = (k: string, label: string) => {
          if (!field(k)) return undefined;
          const d = parseDay(values[k]);
          if (!d) throw new RowError(`${label} "${values[k]}" nuk është datë e vlefshme`);
          return d;
        };
        const disbursementDate = date('disbursement_date', 'data e disbursimit');
        const lastPaymentDate = date('last_payment_date', 'data e pagesës së fundit');

        const officeCode = field('office_code').toLowerCase();
        if (officeCode && !offices.has(officeCode)) throw new RowError(`kodi i zyrës "${field('office_code')}" nuk ekziston`);
        const assignedOfficerId = findOfficer(field('assigned_officer_id') || field('assigned_officer_name'));
        const secondaryOfficerId = findOfficer(field('secondary_officer_id') || field('secondary_officer_name'));

        const phone = (k: string) => {
          const v = field(k);
          if (v && !PHONE.test(v)) throw new RowError(`numri i telefonit "${v}" nuk është i vlefshëm`);
          return v || undefined;
        };

        const personalId = (cleanId(field('personal_id')) || `NOID-${loanNumber}`).slice(0, 30);
        const knownName = people.get(personalId);
        if (knownName && nameKey(knownName) !== nameKey(fullName)) {
          throw new RowError(`numri personal ${personalId} i takon "${knownName}", jo "${fullName}"`);
        }

        const party = (prefix: 'guarantor' | 'guarantor2' | 'co_borrower', role: LoanPartyRole, suffix: string): Party | null => {
          const name = field(`${prefix}_full_name`) || `${field(`${prefix}_first_name`)} ${field(`${prefix}_last_name`)}`.trim();
          if (!name) return null;
          const pid = cleanId(field(`${prefix}_personal_id`)) || `NOID-${role}-${loanNumber}-${suffix}`;
          return { role, personalId: pid.slice(0, 30), fullName: name.slice(0, 200), phone: phone(`${prefix}_phone`) };
        };

        let city = field('city') || undefined;
        if (city && cities.has(city)) city = cities.get(city);

        valid.push({
          num, loanNumber, personalId, fullName, institutionId,
          officeId: officeCode ? offices.get(officeCode) : undefined,
          assignedOfficerId, secondaryOfficerId,
          address: field('address') || undefined, city,
          phones: [phone('phone1'), phone('phone2')],
          productType: field('product_type') || undefined,
          balance, originalAmount: originalRaw || principalRaw, principalAmount: principalRaw || originalRaw,
          interestRate, disbursementDate, lastPaymentDate,
          parties: [party('guarantor', 'GUARANTOR', '1'), party('guarantor2', 'GUARANTOR', '2'), party('co_borrower', 'CO_BORROWER', '1')].filter(Boolean) as Party[],
        });
        seenLoans.add(loanNumber);
        people.set(personalId, knownName ?? fullName);
      } catch (e) {
        if (!(e instanceof RowError)) throw e;
        errors.push({ row: num, ref: loanNumber || '—', error: e.message });
      }
    }
    return { total: records.length, valid, errors, skippedRows };
  }

  async previewPortfolio(buffer: Buffer): Promise<ImportOutcome> {
    const plan = await this.planPortfolio(buffer);
    return outcome(true, plan.total, plan.valid.length, plan.errors, plan.skippedRows,
      plan.valid.slice(0, 200).map((r) => `${r.fullName} · kredia ${r.loanNumber} · €${r.balance}`));
  }

  /** Large files: saving runs in the background, the page follows the job */
  async startImportJob(buffer: Buffer, fileName: string, importedById: string, importedByUsername: string): Promise<string> {
    const release = this.lock();
    try {
      const plan = await this.planPortfolio(buffer);
      const job = await this.createJob('PORTFOLIO', fileName, importedById, plan.total);
      setImmediate(() => {
        this.savePortfolio(plan, job.id, fileName, importedById, importedByUsername)
          .catch(async (e) => {
            this.logger.error(e.message);
            await this.prisma.importJob.update({ where: { id: job.id }, data: { status: 'FAILED', completedAt: new Date() } }).catch(() => {});
          })
          .finally(release);
      });
      return job.id;
    } catch (e) {
      release();
      throw e;
    }
  }

  private async savePortfolio(
    plan: Awaited<ReturnType<ImportService['planPortfolio']>>,
    jobId: string, fileName: string, importedById: string, importedByUsername: string,
  ) {
    const errors = [...plan.errors];
    let succeeded = 0;

    // Each client is saved completely or not at all
    for (const [i, r] of plan.valid.entries()) {
      try {
        await this.prisma.$transaction(async (tx) => {
          // An existing person keeps their name; only missing contact details are filled in
          const borrower = await tx.person.upsert({
            where: { personalId: r.personalId },
            create: { personalId: r.personalId, fullName: r.fullName, address: r.address, city: r.city },
            update: { ...(r.address && { address: r.address }), ...(r.city && { city: r.city }) },
          });
          const addPhone = async (personId: string, phoneNumber: string | undefined, isPrimary: boolean) => {
            if (!phoneNumber) return;
            const exists = await tx.personPhone.findFirst({ where: { personId, phoneNumber } });
            if (!exists) await tx.personPhone.create({ data: { personId, phoneNumber, phoneType: 'MOBILE', isPrimary } });
          };
          await addPhone(borrower.id, r.phones[0], true);
          await addPhone(borrower.id, r.phones[1], false);

          const loan = await tx.loan.create({
            data: {
              loanNumber: r.loanNumber, institutionId: r.institutionId, borrowerId: borrower.id,
              originalLoanAmount: r.originalAmount, disbursedAmount: r.principalAmount,
              currentOutstandingBalance: r.balance, interestRate: r.interestRate, productType: r.productType,
              disbursementDate: r.disbursementDate, lastPaymentDate: r.lastPaymentDate,
            },
          });
          await tx.loanParty.create({ data: { loanId: loan.id, personId: borrower.id, role: 'BORROWER' } });
          for (const p of r.parties) {
            const person = await tx.person.upsert({ where: { personalId: p.personalId }, create: { personalId: p.personalId, fullName: p.fullName }, update: {} });
            await addPhone(person.id, p.phone, true);
            await tx.loanParty.createMany({ data: [{ loanId: loan.id, personId: person.id, role: p.role }], skipDuplicates: true });
          }
          await tx.case.create({
            data: {
              caseReference: `DLR-${new Date().getFullYear()}-${loan.id.slice(0, 6).toUpperCase()}`,
              loanId: loan.id, officeId: r.officeId, assignedOfficerId: r.assignedOfficerId,
              secondaryOfficerId: r.secondaryOfficerId, importJobId: jobId, status: 'ACTIVE',
            },
          });
        });
        succeeded++;
      } catch (e: any) {
        this.logger.error(`row ${r.num}: ${e.message}`);
        errors.push({ row: r.num, ref: r.loanNumber, error: 'gabim gjatë ruajtjes — ky rresht nuk u ruajt' });
      }
      if (i % 100 === 99) {
        await this.prisma.importJob.update({ where: { id: jobId }, data: { successfulRows: succeeded, failedRows: errors.length } }).catch(() => {});
      }
    }

    await this.finishJob(this.prisma, jobId, { succeeded, errors });
    await this.audit.log({
      userId: importedById, username: importedByUsername, action: 'LOAN_IMPORT', entity: 'Loan',
      details: `Import "${fileName}": ${succeeded} sukses, ${errors.length} gabime, ${plan.skippedRows.length} anashkaluar nga ${plan.total} gjithsej`,
    });
  }

  // ── Bulk changes ─────────────────────────────────────────────────────────────

  bulkUpdate(buffer: Buffer, type: BulkType, performedById: string, fileName: string, preview: boolean): Promise<ImportOutcome> {
    return this.exclusive(preview, async () => {
      if (type === 'delete_payment') return this.deletePayments(buffer, performedById, fileName, preview);

      const isPayment = type === 'edit_payment';
      let lines = readLines(buffer);
      const header = text(lines[0].cells[0]);
      if (/case|rast|referen|numri|klient/i.test(header)) lines = lines.slice(1);
      if (lines.length === 0) throw new BadRequestException('Dokumenti nuk ka rreshta me të dhëna');

      const keys = lines.map((l) => text(l.cells[0]));
      const findCase = isPayment ? null : await this.findCases(keys);
      const payments = isPayment
        ? new Map((await this.prisma.payment.findMany({
            where: { paymentReference: { in: keys } },
            select: { id: true, paymentReference: true, caseId: true, amount: true, voidedAt: true, importJobId: true, balanceApplied: true },
          })).map((p) => [p.paymentReference, p]))
        : null;
      const { byCode } = await this.officerCodes();
      const institutions = new Map((await this.prisma.institution.findMany({ select: { id: true, code: true, name: true } })).map((i) => [String(i.code), i]));
      const offices = new Map((await this.prisma.office.findMany({ select: { id: true, code: true } })).map((o) => [o.code.toLowerCase(), o.id]));
      const cities = new Map((await this.prisma.city.findMany({ select: { code: true, name: true } })).map((c) => [String(c.code), c.name]));

      const errors: RowNote[] = [];
      const same: RowNote[] = [];
      const changes: string[] = [];
      const writes: ((tx: Tx) => Promise<unknown>)[] = [];
      const promiseCases: string[] = [];
      const assigned = new Map<string, string[]>();
      const legal: { userId: string; caseId: string; ref: string }[] = [];
      const seen = new Set<string>();

      for (const line of lines) {
        const key = text(line.cells[0]);
        const value = line.cells[1] ?? '';
        const valueText = text(value);
        try {
          if (!key) throw new RowError('referenca mungon (kolona A)');
          if (seen.has(key.toUpperCase())) throw new RowError('përsëritet në dokument');
          seen.add(key.toUpperCase());

          if (isPayment) {
            const p = payments!.get(key);
            if (!p) throw new RowError('pagesa nuk u gjet');
            if (p.voidedAt) throw new RowError('pagesa është fshirë dhe nuk mund të ndryshohet');
            const data: Prisma.PaymentUpdateInput = {};
            let newAmount: number | undefined;
            if (valueText !== '') {
              const amount = parseAmount(value);
              if (amount === 0) throw new RowError('shuma 0 nuk lejohet — për të fshirë përdorni "Fshi Pagesa"');
              if (amount === null || amount < 0) throw new RowError(`shuma "${value}" nuk është numër valid`);
              data.amount = amount;
              if (amount !== Number(p.amount)) newAmount = amount;
            }
            const dateRaw = line.cells[2] ?? '';
            if (dateRaw !== '') {
              const date = parseDay(dateRaw);
              if (!date || isFutureDay(date)) throw new RowError(`data "${dateRaw}" nuk është e vlefshme`);
              data.paymentDate = date;
            }
            const note = text(line.cells[3]);
            if (note) data.notes = note.slice(0, 500);
            if (Object.keys(data).length === 0) throw new RowError('asgjë për të ndryshuar (kolonat B–D janë bosh)');
            changes.push(`${key}: ${[data.amount !== undefined && `shuma €${Number(p.amount)} → €${data.amount}`, data.paymentDate && `data ${dayKey(data.paymentDate as Date)}`, data.notes && 'shënimi'].filter(Boolean).join(', ')}`);
            writes.push(async (tx) => {
              // Old imported payments never touched the debt, so they still don't
              if (newAmount !== undefined && !(p.balanceApplied === null && p.importJobId)) {
                await changeBalance(tx, p.caseId, appliedOf(p), performedById, 'MANUAL');
                data.balanceApplied = -(await changeBalance(tx, p.caseId, -newAmount, performedById, 'MANUAL'));
              }
              await tx.payment.update({ where: { id: p.id }, data });
            });
            promiseCases.push(p.caseId);
            continue;
          }

          const cas = findCase!(key);
          if (!cas) throw new RowError('klienti me këtë referencë nuk u gjet');
          const ref = cas.caseReference;
          if (type !== 'guarantor1' && type !== 'guarantor2' && valueText === '') throw new RowError('vlera mungon (kolona B)');

          const history = (tx: Tx, field: string, oldValue: string | null, newValue: string) =>
            tx.caseStatusHistory.create({ data: { caseId: cas.id, changedById: performedById, field, oldValue, newValue, note: `Ndryshim me Excel: ${fileName}`.slice(0, 500) } });
          const unchanged = () => same.push({ row: line.num, ref, error: 'e ka tashmë këtë vlerë — pa ndryshim' });

          if (type === 'officer' || type === 'secondary_officer') {
            const officer = byCode.get(valueText);
            if (!officer || officer.role === 'VIEWER') throw new RowError(`kodi i zyrtarit "${valueText}" nuk ekziston`);
            const field = type === 'officer' ? 'assignedOfficerId' : 'secondaryOfficerId';
            if (cas[field] === officer.id) { unchanged(); continue; }
            changes.push(`${ref}: zyrtari → ${officer.fullName}`);
            writes.push(async (tx) => {
              await tx.case.update({ where: { id: cas.id }, data: { [field]: officer.id } });
              await history(tx, field, cas[field], officer.id);
            });
            if (type === 'officer' && officer.id !== performedById) assigned.set(officer.id, [...(assigned.get(officer.id) ?? []), cas.id]);
          } else if (type === 'balance') {
            const amount = parseAmount(value);
            if (amount === null || amount < 0) throw new RowError(`borgji "${value}" nuk është numër valid`);
            const old = Number(cas.loan.currentOutstandingBalance);
            if (old === amount) { unchanged(); continue; }
            changes.push(`${ref}: borxhi €${old} → €${amount}`);
            writes.push((tx) => changeBalance(tx, cas.id, amount - old, performedById, 'MANUAL'));
          } else if (type === 'phone2') {
            if (!PHONE.test(valueText)) throw new RowError(`numri i telefonit "${valueText}" nuk është i vlefshëm`);
            const personId = cas.loan.borrowerId;
            changes.push(`${ref}: telefoni alternativ → ${valueText}`);
            writes.push(async (tx) => {
              const existing = await tx.personPhone.findFirst({ where: { personId, isPrimary: false, isActive: true } });
              if (existing) await tx.personPhone.update({ where: { id: existing.id }, data: { phoneNumber: valueText } });
              else await tx.personPhone.create({ data: { personId, phoneNumber: valueText, isPrimary: false, isActive: true } });
            });
          } else if (type === 'institution') {
            const inst = institutions.get(valueText);
            if (!inst) throw new RowError(`kodi i institucionit "${valueText}" nuk ekziston`);
            if (cas.loan.institutionId === inst.id) { unchanged(); continue; }
            changes.push(`${ref}: institucioni → ${inst.name}`);
            writes.push((tx) => tx.loan.update({ where: { id: cas.loanId }, data: { institutionId: inst.id } }));
          } else if (type === 'city') {
            const city = cities.get(valueText);
            if (!city) throw new RowError(`kodi i qytetit "${valueText}" nuk ekziston`);
            if (cas.loan.borrower.city === city) { unchanged(); continue; }
            changes.push(`${ref}: qyteti → ${city}`);
            writes.push((tx) => tx.person.update({ where: { id: cas.loan.borrowerId }, data: { city } }));
          } else if (type === 'office') {
            const officeId = offices.get(valueText.toLowerCase());
            if (!officeId) throw new RowError(`kodi i zyrës "${valueText}" nuk ekziston`);
            if (cas.officeId === officeId) { unchanged(); continue; }
            changes.push(`${ref}: zyra → ${valueText.toUpperCase()}`);
            writes.push(async (tx) => {
              await tx.case.update({ where: { id: cas.id }, data: { officeId } });
              await history(tx, 'officeId', cas.officeId, officeId);
            });
          } else if (type === 'inactive') {
            const status = valueText.toUpperCase();
            if (!NEW_STATUSES.includes(status)) throw new RowError(`statusi "${valueText}" nuk është i vlefshëm (${NEW_STATUSES.join(', ')})`);
            if (cas.status === status) { unchanged(); continue; }
            changes.push(`${ref}: statusi ${cas.status} → ${status}`);
            writes.push(async (tx) => {
              await tx.case.update({ where: { id: cas.id }, data: { status: status as CaseStatus } });
              await history(tx, 'status', cas.status, status);
            });
            if (status === 'LEGAL' && cas.assignedOfficerId && cas.assignedOfficerId !== performedById) legal.push({ userId: cas.assignedOfficerId, caseId: cas.id, ref });
          } else {
            const fullName = valueText.slice(0, 200);
            if (!fullName) throw new RowError('emri i garantorit mungon (kolona B)');
            const phone = text(line.cells[2]);
            if (phone && !PHONE.test(phone)) throw new RowError(`numri i telefonit "${phone}" nuk është i vlefshëm`);
            const index = type === 'guarantor1' ? 0 : 1;
            changes.push(`${ref}: garanti ${index + 1} → ${fullName}`);
            writes.push((tx) => this.setGuarantor(tx, cas.loanId, index, fullName, phone));
          }
        } catch (e) {
          if (!(e instanceof RowError)) throw e;
          errors.push({ row: line.num, ref: key || '—', error: e.message });
        }
      }

      const summary = outcome(preview, lines.length, writes.length, errors, same, changes);
      if (preview || writes.length === 0) return summary;

      const job = await this.createJob('BULK_UPDATE', fileName, performedById, lines.length);
      await this.saveAll(job.id, async (tx) => {
        for (const write of writes) await write(tx);
        await this.finishJob(tx, job.id, { succeeded: writes.length, errors });
      });
      await this.refreshCases(promiseCases);

      const notifications = [
        ...[...assigned].map(([userId, ids]) => ids.length === 1
          ? { userId, title: 'Ti u caktove si oficer i një rasti të ri', link: `/cases/${ids[0]}` }
          : { userId, title: `Ti u caktove si oficer në ${ids.length} raste të reja`, link: '/cases' }),
        ...legal.map((l) => ({ userId: l.userId, title: `Rasti ${l.ref} kaloi në procedurë ligjore`, link: `/cases/${l.caseId}` })),
      ];
      if (notifications.length) await this.prisma.notification.createMany({ data: notifications }).catch(() => {});
      return summary;
    });
  }

  /** Deleted payments return to the debt exactly what they had taken off */
  private async giveBack(tx: Tx, payments: { caseId: string; amount: unknown; balanceApplied: unknown; importJobId: string | null }[], userId: string) {
    for (const [caseId, list] of groupBy(payments, (p) => p.caseId)) {
      const sum = round2(list.reduce((s, p) => s + appliedOf(p), 0));
      if (sum !== 0) await changeBalance(tx, caseId, sum, userId, 'VOID');
    }
  }

  private async setGuarantor(tx: Tx, loanId: string, index: number, fullName: string, phone: string) {
    const parties = await tx.loanParty.findMany({ where: { loanId, role: 'GUARANTOR' }, orderBy: { createdAt: 'asc' }, select: { id: true, personId: true } });
    const current = parties[index];
    // A person who also appears on another loan is replaced, not renamed there too
    const shared = current ? (await tx.loanParty.count({ where: { personId: current.personId, loanId: { not: loanId } } })) > 0 : false;
    let personId = current?.personId;
    if (!current || shared) {
      const person = await tx.person.create({ data: { personalId: `NOID-G-${randomUUID()}`.slice(0, 30), fullName } });
      personId = person.id;
      if (current) await tx.loanParty.update({ where: { id: current.id }, data: { personId } });
      else await tx.loanParty.create({ data: { loanId, personId, role: 'GUARANTOR' } });
    } else {
      await tx.person.update({ where: { id: personId }, data: { fullName } });
    }
    if (!phone) return;
    const existing = await tx.personPhone.findFirst({ where: { personId, isPrimary: true } });
    if (existing) await tx.personPhone.update({ where: { id: existing.id }, data: { phoneNumber: phone } });
    else await tx.personPhone.create({ data: { personId: personId!, phoneNumber: phone, phoneType: 'MOBILE', isPrimary: true } });
  }

  // Column A = payment reference; other columns are ignored, so rows from the
  // payments CSV export can be uploaded as they are.
  private async deletePayments(buffer: Buffer, performedById: string, fileName: string, preview: boolean): Promise<ImportOutcome> {
    let lines = readLines(buffer);
    if (/referen/i.test(text(lines[0].cells[0]))) lines = lines.slice(1);
    const rows = lines.filter((l) => text(l.cells[0]));
    if (rows.length === 0) throw new BadRequestException('Dokumenti nuk ka asnjë referencë pagese në kolonën A');

    const found = await this.prisma.payment.findMany({
      where: { paymentReference: { in: rows.map((l) => text(l.cells[0])) } },
      select: { id: true, caseId: true, paymentReference: true, amount: true, voidedAt: true, importJobId: true, balanceApplied: true },
    });
    const byRef = new Map(found.map((p) => [p.paymentReference, p]));
    const errors: RowNote[] = [];
    const done: RowNote[] = [];
    const targets = new Map<string, typeof found[number]>();
    for (const line of rows) {
      const ref = text(line.cells[0]);
      const p = byRef.get(ref);
      if (!p) errors.push({ row: line.num, ref, error: 'pagesa nuk u gjet' });
      else if (p.voidedAt) done.push({ row: line.num, ref, error: 'pagesa është fshirë tashmë' });
      else targets.set(p.id, p);
    }
    const list = [...targets.values()];
    const summary = outcome(preview, rows.length, list.length, errors, done, [], list.reduce((s, p) => s + Number(p.amount), 0));
    if (preview || list.length === 0) return summary;

    const job = await this.createJob('BULK_UPDATE', fileName, performedById, rows.length);
    await this.saveAll(job.id, async (tx) => {
      await tx.payment.updateMany({
        where: { id: { in: list.map((p) => p.id) }, voidedAt: null },
        data: { voidedAt: new Date(), voidedById: performedById, voidReason: `Fshirë me Excel: ${fileName}`.slice(0, 500) },
      });
      await this.giveBack(tx, list, performedById);
      await this.finishJob(tx, job.id, { succeeded: list.length, errors });
    });
    // Promises these payments had covered are re-opened
    await this.refreshCases(list.map((p) => p.caseId));
    return summary;
  }

  // ── Import rollback ──────────────────────────────────────────────────────────

  private readonly ROLLBACK_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours

  async rollbackCheck(jobId: string) {
    const job = await this.prisma.importJob.findUnique({
      where: { id: jobId },
      select: {
        id: true, fileName: true, importType: true, successfulRows: true,
        status: true, completedAt: true,
        cases: { select: { id: true, caseReference: true } },
      },
    });
    if (!job) throw new Error('Importi nuk u gjet');

    if (job.status === 'ROLLED_BACK') {
      return { canRollback: false, reason: 'Ky import është anuluar tashmë.' };
    }
    if (job.status !== 'COMPLETED' && job.status !== 'FAILED') {
      return { canRollback: false, reason: 'Importi është ende duke u procesuar.' };
    }

    const completedAt = job.completedAt ?? new Date(0);
    // Payment imports can be undone at any age: it only voids that upload's payments
    if (job.importType !== 'PAYMENTS' && Date.now() - completedAt.getTime() > this.ROLLBACK_WINDOW_MS) {
      return {
        canRollback: false,
        reason: 'Anulimi është i mundur vetëm brenda 48 orëve nga përfundimi i importit. Ky import ka kaluar afatin.',
      };
    }

    // ── PORTFOLIO (client) imports ──
    if (job.importType === 'PORTFOLIO') {
      const caseIds = job.cases.map((c) => c.id);
      if (caseIds.length === 0) {
        return { canRollback: false, reason: 'Ky import nuk krijoi asnjë rast. Nuk ka të dhëna për të anuluar.' };
      }

      const protectedIds = await this.casesWithWork(caseIds);

      const deletableCases = job.cases.filter((c) => !protectedIds.has(c.id));
      const skippedCount   = job.cases.length - deletableCases.length;

      if (deletableCases.length === 0) {
        return {
          canRollback: false,
          reason: `Të gjitha ${job.cases.length} rastet e këtij importi kanë pagesa, aktivitete ose të dhëna tjera dhe nuk mund të fshihen.`,
          importType: 'PORTFOLIO',
          totalCases: job.cases.length,
          deletableCount: 0,
          skippedCount,
        };
      }

      return {
        canRollback: true,
        importType: 'PORTFOLIO',
        totalCases: job.cases.length,
        deletableCount: deletableCases.length,
        skippedCount,
        cases: deletableCases.map((c) => c.caseReference),
        reason: null,
      };
    }

    // ── ACTIVITIES imports ──
    if (job.importType === 'ACTIVITIES') {
      const count = await this.prisma.activity.count({
        where: { importJobId: jobId, deletedAt: null },
      });
      if (count === 0) {
        return { canRollback: false, reason: 'Të gjitha aktivitetet e këtij importi janë fshirë tashmë.', importType: 'ACTIVITIES' };
      }
      return { canRollback: true, importType: 'ACTIVITIES', deletableCount: count, reason: null };
    }

    // ── PAYMENTS imports ──
    if (job.importType === 'PAYMENTS') {
      const count = await this.prisma.payment.count({
        where: { importJobId: jobId, voidedAt: null },
      });
      if (count === 0) {
        return { canRollback: false, reason: 'Të gjitha pagesat e këtij importi janë fshirë tashmë.', importType: 'PAYMENTS' };
      }
      return { canRollback: true, importType: 'PAYMENTS', deletableCount: count, reason: null };
    }

    return { canRollback: false, reason: 'Ky lloj importi nuk mbështet anulimin.' };
  }

  async rollback(jobId: string, userId: string) {
    const check = await this.rollbackCheck(jobId);
    if (!check.canRollback) throw new Error(check.reason ?? 'Rollback i bllokuar');

    const now = new Date();

    // ── PORTFOLIO rollback ──
    if (check.importType === 'PORTFOLIO') {
      const job = await this.prisma.importJob.findUnique({
        where: { id: jobId },
        select: {
          cases: {
            select: { id: true, loanId: true, loan: { select: { borrowerId: true } } },
          },
        },
      });
      if (!job) throw new Error('Importi nuk u gjet');

      // Re-checked here to guard against work added meanwhile
      const protectedIds = await this.casesWithWork(job.cases.map((c) => c.id));

      const safeCases = job.cases.filter((c) => !protectedIds.has(c.id));
      if (safeCases.length === 0) throw new Error('Nuk ka raste të sigurta për fshirje pas verifikimit të fundit.');

      const safeCaseIds   = safeCases.map((c) => c.id);
      const safeLoanIds   = safeCases.map((c) => c.loanId);
      const borrowerIds   = [...new Set(safeCases.map((c) => c.loan.borrowerId))];

      await this.prisma.$transaction(async (tx) => {
        await tx.caseStatusHistory.deleteMany({ where: { caseId: { in: safeCaseIds } } });
        await tx.caseAssignment.deleteMany({ where: { caseId: { in: safeCaseIds } } });
        await tx.loanParty.deleteMany({ where: { loanId: { in: safeLoanIds } } });
        await tx.loanBalanceHistory.deleteMany({ where: { loanId: { in: safeLoanIds } } });
        await tx.case.deleteMany({ where: { id: { in: safeCaseIds } } });
        await tx.loan.deleteMany({ where: { id: { in: safeLoanIds } } });
        // Only delete persons not referenced by any remaining loan
        for (const borrowerId of borrowerIds) {
          const otherLoans = (await tx.loan.count({ where: { borrowerId } })) + (await tx.loanParty.count({ where: { personId: borrowerId } }));
          if (otherLoans === 0) {
            await tx.personPhone.deleteMany({ where: { personId: borrowerId } });
            await tx.person.deleteMany({ where: { id: borrowerId } });
          }
        }
        await tx.importJob.update({ where: { id: jobId }, data: { status: 'ROLLED_BACK' } });
      }, { timeout: 60000 });

      return { deleted: safeCases.length, skipped: job.cases.length - safeCases.length, importType: 'PORTFOLIO' };
    }

    // ── ACTIVITIES rollback ──
    if (check.importType === 'ACTIVITIES') {
      const activities = await this.prisma.activity.findMany({
        where: { importJobId: jobId, deletedAt: null },
        select: { id: true, caseId: true },
      });
      const activityIds = activities.map((a) => a.id);
      const affectedCaseIds = [...new Set(activities.map((a) => a.caseId))];

      await this.prisma.$transaction(async (tx) => {
        // Soft-delete the activities first, then cancel their promises (previous promises become current again)
        await tx.activity.updateMany({
          where: { id: { in: activityIds } },
          data: { deletedAt: now, deleteReason: 'Importi u anulua' },
        });
        for (const id of activityIds) await cancelPromiseOfActivity(tx, id);
        await tx.importJob.update({ where: { id: jobId }, data: { status: 'ROLLED_BACK' } });
      }, { timeout: 120000 });

      // Re-derive promises and follow-up dates of the affected cases
      for (const caseId of affectedCaseIds) {
        await refreshCasePromiseState(this.prisma, caseId);
      }

      return { deleted: activityIds.length, importType: 'ACTIVITIES' };
    }

    // ── PAYMENTS rollback ──
    if (check.importType === 'PAYMENTS') {
      const count = await this.prisma.payment.count({ where: { importJobId: jobId, voidedAt: null } });
      const affectedPaymentCases = (await this.prisma.payment.findMany({
        where: { importJobId: jobId, voidedAt: null }, select: { caseId: true }, distinct: ['caseId'],
      })).map((p) => p.caseId);
      await this.prisma.$transaction(async (tx) => {
        const taken = await tx.payment.findMany({
          where: { importJobId: jobId, voidedAt: null },
          select: { caseId: true, amount: true, importJobId: true, balanceApplied: true },
        });
        await this.giveBack(tx, taken, userId);
        await tx.payment.updateMany({
          where: { importJobId: jobId, voidedAt: null },
          data: { voidedAt: now, voidReason: 'Importi u anulua' },
        });
        await tx.importJob.update({ where: { id: jobId }, data: { status: 'ROLLED_BACK' } });
      });
      // Promises these payments had resolved are re-opened
      for (const caseId of affectedPaymentCases) await refreshCasePromiseState(this.prisma, caseId);
      return { deleted: count, importType: 'PAYMENTS' };
    }

    throw new Error('Ky lloj importi nuk mbështet anulimin.');
  }

  /** Clients with anything recorded on them (even deleted entries) must be kept */
  private async casesWithWork(caseIds: string[]) {
    const where = { caseId: { in: caseIds } };
    const select = { caseId: true };
    const found = await Promise.all([
      this.prisma.activity.findMany({ where, select }),
      this.prisma.payment.findMany({ where, select }),
      this.prisma.promiseToPay.findMany({ where, select }),
      this.prisma.agreement.findMany({ where, select }),
      this.prisma.document.findMany({ where, select }),
      this.prisma.legalProceeding.findMany({ where, select }),
    ]);
    return new Set(found.flat().map((x) => x.caseId));
  }
}
