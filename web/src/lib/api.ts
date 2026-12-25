const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? '/api';

// All requests include credentials so the httpOnly cookie is sent automatically.
// There is no token in JavaScript memory or localStorage — it lives only in the cookie.

let _refreshing: Promise<void> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (_refreshing) { await _refreshing; return true; }
  _refreshing = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('refresh failed');
    } catch {
      // Refresh failed — session is gone
    } finally {
      _refreshing = null;
    }
  })();
  await _refreshing;
  return true;
}

function translateApiError(raw: string | string[], status: number): string {
  const text = Array.isArray(raw) ? raw.join(' ') : (raw ?? '');
  const r = text.toLowerCase();
  if (r.includes('internal server error') || status === 500) return 'Ndodhi një gabim i brendshëm. Ju lutem provoni përsëri.';
  if (r.includes('not found') || status === 404) return 'Rekordi nuk u gjet.';
  if (r.includes('forbidden') || status === 403) return 'Nuk keni leje për këtë veprim.';
  if (r.includes('conflict') || status === 409) return 'Ky rekord ekziston tashmë.';
  if (r.includes('bad request') || status === 400) return text || 'Kërkesa nuk është e vlefshme.';
  if (r.includes('unauthorized') || status === 401) return 'Sesioni juaj ka skaduar. Ju lutem hyni përsëri.';
  if (r.includes('too many requests') || status === 429) return 'Shumë kërkesa. Ju lutem prisni pak dhe provoni përsëri.';
  if (r.includes('service unavailable') || status === 503) return 'Shërbimi nuk është i disponueshëm. Provoni përsëri pas pak.';
  return text || 'Ndodhi një gabim i papritur. Ju lutem provoni përsëri.';
}

async function req<T>(path: string, opts: RequestInit = {}, _retry = true): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    credentials: 'include', // sends the httpOnly cookie automatically
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers ?? {}),
    },
  });

  // For login, pass the server's exact message through for both wrong credentials (401) and lockout (403)
  if ((res.status === 401 || res.status === 403) && path === '/auth/login') {
    const err = await res.json().catch(() => ({ message: 'Kredencialet janë të pasakta' }));
    throw new Error(err.message ?? 'Kredencialet janë të pasakta');
  }

  if (res.status === 401) {
    if (_retry && path !== '/auth/refresh') {
      await tryRefresh();
      return req<T>(path, opts, false);
    }
    if (typeof window !== 'undefined') {
      const hadSession = !!localStorage.getItem('dlr_user');
      window.location.href = hadSession ? '/login?reason=session' : '/login';
    }
    throw new Error('Unauthorized');
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    const raw: string | string[] = err.message ?? '';
    const msg = translateApiError(raw, res.status);
    throw new Error(msg);
  }

  return res.json();
}

// Fetches every page of a paginated endpoint and returns all items combined.
// Used by reports so exports are never silently truncated at an arbitrary limit.
export async function fetchAllPages<T>(
  fetcher: (params: { page: number; limit: number }) => Promise<{ data: T[]; meta: { pages: number; total?: number } }>,
  extra: Record<string, any> = {},
  pageSize = 500,
  onProgress?: (done: number, total: number) => void,
): Promise<T[]> {
  const first = await fetcher({ ...extra, page: 1, limit: pageSize });
  const all: T[] = [...first.data];
  const total = first.meta.pages;
  for (let p = 2; p <= total; p++) {
    const res = await fetcher({ ...extra, page: p, limit: pageSize });
    all.push(...res.data);
    onProgress?.(all.length, first.meta.total ?? all.length);
  }
  return all;
}

// Auth
export const auth = {
  login: (username: string, password: string) =>
    req<{ user?: any; mfaRequired?: boolean; pendingToken?: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  mfaVerify: (pendingToken: string, totpToken: string) =>
    req<{ user: any }>('/auth/mfa-verify', {
      method: 'POST',
      body: JSON.stringify({ pendingToken, totpToken }),
    }),
  mfaSetup: () => req<{ otpauthUrl: string; qrCode: string }>('/auth/mfa/setup', { method: 'POST' }),
  mfaEnable: (token: string) => req('/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ token }) }),
  mfaDisable: (token: string) => req('/auth/mfa/disable', { method: 'POST', body: JSON.stringify({ token }) }),
  mfaStatus: () => req<{ totpEnabled: boolean }>('/auth/mfa/status'),
  logout: async () => { await req('/auth/logout', { method: 'POST' }); localStorage.removeItem('dlr_user'); },
  me: () => req<any>('/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    req('/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
};

// Audit log
export const auditApi = {
  list: (params: { userId?: string; username?: string; action?: string; from?: string; to?: string; take?: number; skip?: number } = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, String(v)])
    ).toString();
    return req<{ data: any[]; meta: { total: number; take: number; skip: number } }>(`/audit${qs ? `?${qs}` : ''}`);
  },
};

// Cases
export const cases = {
  list: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, String(v)])
    ).toString();
    return req<{ data: any[]; meta: any }>(`/cases${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => req<any>(`/cases/${id}`),
  create: (data: any) => req('/cases', { method: 'POST', body: JSON.stringify(data) }),
  searchPerson: (personalId: string) => req<any>(`/cases/search-person?personalId=${encodeURIComponent(personalId)}`),
  update: (id: string, data: any) => req(`/cases/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  archive: (id: string, reason: string) => req(`/cases/${id}/archive`, { method: 'POST', body: JSON.stringify({ reason }) }),
  updateStatus: (id: string, data: any) => req(`/cases/${id}/status`, { method: 'PATCH', body: JSON.stringify(data) }),
  history: (id: string) => req<any[]>(`/cases/${id}/history`),
  dashboardStats: (officeId?: string, officerId?: string, from?: string, to?: string) => {
    const qs = new URLSearchParams();
    if (officeId) qs.set('officeId', officeId);
    if (officerId) qs.set('officerId', officerId);
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const q = qs.toString();
    return req<any>(`/cases/dashboard-stats${q ? `?${q}` : ''}`);
  },
};

// Activities
export const activities = {
  listAll: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();
    return req<{ data: any[]; meta: any }>(`/activities${qs ? `?${qs}` : ''}`);
  },
  list: (caseId: string) => req<any[]>(`/cases/${caseId}/activities`),
  log: (caseId: string, data: any) =>
    req(`/cases/${caseId}/activities`, { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => req(`/activities/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string, reason: string) => req(`/activities/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }),
};

// Payments
export const payments = {
  list: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, String(v)])
    ).toString();
    return req<{ data: any[]; meta: any; stats: any }>(`/payments${qs ? `?${qs}` : ''}`);
  },
  listAll: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();
    return req<{ data: any[]; meta: any; stats: any }>(`/payments${qs ? `?${qs}` : ''}`);
  },
  register: (data: any) =>
    req('/payments', { method: 'POST', body: JSON.stringify(data) }),
  void: (id: string, reason: string) =>
    req(`/payments/${id}/void`, { method: 'PATCH', body: JSON.stringify({ reason }) }),
  update: (id: string, data: any) =>
    req(`/payments/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
};

// Agreements
export const agreements = {
  list: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();
    return req<{ data: any[]; meta: any; stats: any }>(`/agreements${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => req<any>(`/agreements/${id}`),
  create: (data: any) => req('/agreements', { method: 'POST', body: JSON.stringify(data) }),
  updateStatus: (id: string, status: string) =>
    req(`/agreements/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  payInstallment: (installmentId: string, paidAmount?: number) =>
    req(`/agreements/installments/${installmentId}/pay`, { method: 'PATCH', body: JSON.stringify({ paidAmount }) }),
};

// Legal
export const legal = {
  list: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();
    return req<{ data: any[]; meta: any; stats: any }>(`/legal${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => req<any>(`/legal/${id}`),
  getByCaseId: (caseId: string) => req<{ legalCaseNumber: string; legalCaseNumberP: string | null; court: string | null; initiationDate: string } | null>(`/legal/by-case/${caseId}`),
  create: (data: any) => req('/legal', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => req(`/legal/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
};

// Users
export const users = {
  list: (params?: { officeId?: string; isActive?: boolean }) => {
    const qs = params
      ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString()
      : '';
    return req<any[]>(`/users${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => req<any>(`/users/${id}`),
  stats: () => req<any>('/users/stats'),
  create: (data: any) => req('/users', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => req(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deactivate: (id: string) => req(`/users/${id}/deactivate`, { method: 'PATCH' }),
};

// Institutions
export const institutions = {
  list: () => req<any[]>('/institutions'),
  stats: (params?: { from?: string; to?: string }) => {
    const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString() : '';
    return req<any[]>(`/institutions/stats${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => req<any>(`/institutions/${id}`),
  create: (data: any) => req('/institutions', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => req(`/institutions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => req(`/institutions/${id}`, { method: 'DELETE' }),
};

// Offices
export const offices = {
  list: () => req<any[]>('/offices'),
  create: (data: any) => req('/offices', { method: 'POST', body: JSON.stringify(data) }),
};

// Documents — file upload uses FormData, still needs credentials: 'include'
export const documents = {
  listByCase: (caseId: string) => req<any[]>(`/documents/case/${caseId}`),
  upload: (caseId: string, file: File, documentType: string, notes?: string): Promise<any> => {
    const form = new FormData();
    form.append('file', file);
    form.append('documentType', documentType);
    if (notes) form.append('notes', notes);
    return fetch(`${API_BASE}/documents/case/${caseId}/upload`, {
      method: 'POST',
      credentials: 'include',
      body: form,
      // No Content-Type header — browser sets it with the boundary for multipart
    }).then(async (r) => {
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.message ?? `Upload failed (${r.status})`); }
      return r.json();
    });
  },
  delete: (documentId: string) => req(`/documents/${documentId}`, { method: 'DELETE' }),
};

// Performance
export const performance = {
  officers: (params?: { from?: string; to?: string; officeId?: string; officerId?: string }) => {
    const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as any).toString() : '';
    return req<any[]>(`/performance/officers${qs ? `?${qs}` : ''}`);
  },
  offices: (params?: { from?: string; to?: string }) => {
    const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as any).toString() : '';
    return req<any[]>(`/performance/offices${qs ? `?${qs}` : ''}`);
  },
  institutions: (params?: { from?: string; to?: string; institutionId?: string; officeId?: string; officerId?: string }) => {
    const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as any).toString() : '';
    return req<any[]>(`/performance/institutions${qs ? `?${qs}` : ''}`);
  },
  activityBreakdown: (params?: { from?: string; to?: string; officeId?: string; officerId?: string }) => {
    const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as any).toString() : '';
    return req<{ id: string; fullName: string; office: any; calls: number; visits: number; meetings: number; sms: number; letters: number; legal: number; total: number }[]>(`/performance/activity-breakdown${qs ? `?${qs}` : ''}`);
  },
  promiseFulfillment: (params?: { from?: string; to?: string; officeId?: string; officerId?: string }) => {
    const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as any).toString() : '';
    return req<{ id: string; fullName: string; office: any; made: number; kept: number; missed: number; due: number; rate: number | null }[]>(`/performance/promise-fulfillment${qs ? `?${qs}` : ''}`);
  },
  /** Collections (€) + number of payments per week or month of a period. scope "all" = whole DLR. */
  monthlySeries: (params?: { scope?: 'mine' | 'all'; officeId?: string; months?: number; from?: string; to?: string }) => {
    const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString() : '';
    return req<{ scope: string; unit?: 'week' | 'month'; months: { key: string; label: string; year: number; fullLabel: string; collected: number; payments: number; isCurrent: boolean }[]; totals: { collected: number; payments: number } }>(`/performance/monthly-series${qs ? `?${qs}` : ''}`);
  },
  /** Every officer of DLR with this month's collections and activities. */
  teamMonth: (params?: { from: string; to: string }) => req<{ month: string; officers: { id: string; fullName: string; office: string | null; officeId: string | null; collected: number; payments: number; activities: number; calls: number; visits: number; other: number }[] }>(`/performance/team-month${params ? `?from=${params.from}&to=${params.to}` : ''}`),
  /** Clients whose follow-up / promise / late / failed date has passed. */
  overdueMonitor: (params?: { officeId?: string; officerId?: string }) => {
    const qs = params?.officerId ? `?officerId=${params.officerId}` : params?.officeId ? `?officeId=${params.officeId}` : '';
    return req<{ scope: string; asOf: string; followUp: number; promises: number; late: number; failed: number; today: { followUp: number; promises: number }; upcomingPromises: number; officers?: { id: string | null; name: string; followUp: number; late: number; failed: number }[] }>(`/performance/overdue-monitor${qs}`);
  },
  /** Clients grouped by payment history + how many paid this month. */
  paymentHistory: (params?: { officeId?: string; officerId?: string }) => {
    const qs = params?.officerId ? `?officerId=${params.officerId}` : params?.officeId ? `?officeId=${params.officeId}` : '';
    return req<{ scope: string; month: string; segments: { key: string; label: string; hint: string; total: number; paidThisMonth: number }[] }>(`/performance/payment-history${qs}`);
  },
};

function query(params: Record<string, string | number | undefined>) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();
  return qs ? `?${qs}` : '';
}

export const monitoring = {
  officers: (officeId?: string) => {
    const qs = officeId ? `?officeId=${officeId}` : '';
    return req<any[]>(`/monitoring/officers${qs}`);
  },
  officerDetail: (id: string) => req<any>(`/monitoring/officers/${id}`),
  officerCases: (id: string, params: Record<string, string | number | undefined> = {}) =>
    req<{ data: any[]; meta: any }>(`/monitoring/officers/${id}/cases${query(params)}`),
  officerActivities: (id: string, params: Record<string, string | number | undefined> = {}) =>
    req<{ data: any[]; meta: any }>(`/monitoring/officers/${id}/activities${query(params)}`),
};

// Import
export interface ImportOutcome {
  preview: boolean;
  total: number;
  succeeded: number;
  failed: number;
  skipped: number;
  errors: { row: number; ref: string; error: string }[];
  changes: string[];
  amount?: number;
}

async function importFetch(path: string, form: FormData) {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method: 'POST', credentials: 'include', body: form });
  } catch {
    throw new Error('Lidhja u ndërpre. Importi mund të ketë vazhduar — shikoni Historikun. Ngarkimi përsëri i të njëjtit dokument është i sigurt.');
  }
  const text = await res.text();
  if (!res.ok) {
    let msg = '';
    try { msg = JSON.parse(text)?.message ?? ''; } catch {}
    if (res.status === 413) msg = 'Dokumenti është shumë i madh (maks. 20 MB).';
    if (res.status === 502 || res.status === 504) msg = 'Serveri nuk u përgjigj me kohë. Importi mund të ketë vazhduar — shikoni Historikun para se të provoni përsëri.';
    throw new Error(msg || `Ndodhi një gabim (${res.status}).`);
  }
  return JSON.parse(text);
}

const importForm = (file: File, preview: boolean, extra: Record<string, string> = {}) => {
  const form = new FormData();
  form.append('file', file);
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  if (preview) form.append('preview', 'true');
  return form;
};

export const importApi = {
  templateUrl: () => `${API_BASE}/import/template`,
  referenceData: () => req<{ officers: any[]; institutions: any[]; cities: any[]; offices: any[] }>('/import/reference-data'),
  jobs: (type?: string) => req<any[]>('/import/jobs' + (type ? `?type=${type}` : '')),
  /** Without preview the client import runs in the background and returns a job ID */
  upload: (file: File, preview: boolean): Promise<any> => importFetch('/import/loans', importForm(file, preview)),
  bulkUpdate: (file: File, type: string, preview: boolean): Promise<ImportOutcome> => importFetch('/import/bulk-update', importForm(file, preview, { type })),
  templateActivitiesUrl: () => `${API_BASE}/import/template-activities`,
  templatePaymentsUrl: () => `${API_BASE}/import/template-payments`,
  importActivities: (file: File, preview: boolean): Promise<ImportOutcome> => importFetch('/import/activities', importForm(file, preview)),
  importPayments: (file: File, preview: boolean): Promise<ImportOutcome> => importFetch('/import/payments-bulk', importForm(file, preview)),
  rollbackCheck: (jobId: string) => req<{ canRollback: boolean; reason: string | null; caseCount?: number; cases?: string[]; blockers?: string[] }>(`/import/jobs/${jobId}/rollback-check`),
  rollback: async (jobId: string) => {
    const token = typeof window !== 'undefined' ? document.cookie.match(/token=([^;]+)/)?.[1] : undefined;
    const res = await fetch(`${API_BASE}/import/jobs/${jobId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.message || 'Gabim gjatë anulimit');
    }
    return res.json();
  },
};

// Reports — PDF download via fetch with credentials
export const reports = {
  downloadCaseStatusXlsx: async (params?: { officerId?: string; officeId?: string; dateFrom?: string; dateTo?: string }) => {
    const qs = new URLSearchParams();
    if (params?.officerId) qs.set('officerId', params.officerId);
    if (params?.officeId) qs.set('officeId', params.officeId);
    if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params?.dateTo) qs.set('dateTo', params.dateTo);
    const res = await fetch(`${API_BASE}/reports/case-status/xlsx?${qs}`, { credentials: 'include' });
    if (!res.ok) throw new Error('Gjenerimi i raportit dështoi');
    return res.blob();
  },
  downloadActivityLogXlsx: async (params?: { officerId?: string; officeId?: string; dateFrom?: string; dateTo?: string }) => {
    const qs = new URLSearchParams();
    if (params?.officerId) qs.set('officerId', params.officerId);
    if (params?.officeId) qs.set('officeId', params.officeId);
    if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params?.dateTo) qs.set('dateTo', params.dateTo);
    const res = await fetch(`${API_BASE}/reports/activity-log/xlsx?${qs}`, { credentials: 'include' });
    if (!res.ok) throw new Error('Gjenerimi i raportit dështoi');
    return res.blob();
  },
  downloadLegalCasesXlsx: async (params?: { officerId?: string; officeId?: string; dateFrom?: string; dateTo?: string }) => {
    const qs = new URLSearchParams();
    if (params?.officerId) qs.set('officerId', params.officerId);
    if (params?.officeId) qs.set('officeId', params.officeId);
    if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params?.dateTo) qs.set('dateTo', params.dateTo);
    const res = await fetch(`${API_BASE}/reports/legal-cases/xlsx?${qs}`, { credentials: 'include' });
    if (!res.ok) throw new Error('Gjenerimi i raportit dështoi');
    return res.blob();
  },
  downloadOverdueInstallmentsXlsx: async (params?: { officerId?: string; officeId?: string; dateFrom?: string; dateTo?: string }) => {
    const qs = new URLSearchParams();
    if (params?.officerId) qs.set('officerId', params.officerId);
    if (params?.officeId) qs.set('officeId', params.officeId);
    if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params?.dateTo) qs.set('dateTo', params.dateTo);
    const res = await fetch(`${API_BASE}/reports/overdue-installments/xlsx?${qs}`, { credentials: 'include' });
    if (!res.ok) throw new Error('Gjenerimi i raportit dështoi');
    return res.blob();
  },
  downloadAgreementStatusXlsx: async (params?: { officerId?: string; officeId?: string; status?: string; dateFrom?: string; dateTo?: string }) => {
    const qs = new URLSearchParams();
    if (params?.officerId) qs.set('officerId', params.officerId);
    if (params?.officeId) qs.set('officeId', params.officeId);
    if (params?.status) qs.set('status', params.status);
    if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params?.dateTo) qs.set('dateTo', params.dateTo);
    const res = await fetch(`${API_BASE}/reports/agreement-status/xlsx?${qs}`, { credentials: 'include' });
    if (!res.ok) throw new Error('Gjenerimi i raportit dështoi');
    return res.blob();
  },
  downloadCollectionsXlsx: async (params?: { officerId?: string; officeId?: string; dateFrom?: string; dateTo?: string }) => {
    const qs = new URLSearchParams();
    if (params?.officerId) qs.set('officerId', params.officerId);
    if (params?.officeId) qs.set('officeId', params.officeId);
    if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params?.dateTo) qs.set('dateTo', params.dateTo);
    const res = await fetch(`${API_BASE}/reports/collections/xlsx?${qs}`, { credentials: 'include' });
    if (!res.ok) throw new Error('Gjenerimi i raportit dështoi');
    return res.blob();
  },
  downloadOverdueClientsXlsx: async (params?: { officerId?: string; officeId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.officerId) qs.set('officerId', params.officerId);
    if (params?.officeId) qs.set('officeId', params.officeId);
    const res = await fetch(`${API_BASE}/reports/overdue-clients/xlsx?${qs}`, { credentials: 'include' });
    if (!res.ok) throw new Error('Gjenerimi i raportit dështoi');
    return res.blob();
  },
  downloadPromisesXlsx: async (params?: { officerId?: string; officeId?: string; dateFrom?: string; dateTo?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.officerId) qs.set('officerId', params.officerId);
    if (params?.officeId) qs.set('officeId', params.officeId);
    if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params?.dateTo) qs.set('dateTo', params.dateTo);
    if (params?.status) qs.set('status', params.status);
    const res = await fetch(`${API_BASE}/reports/promises/xlsx?${qs}`, { credentials: 'include' });
    if (!res.ok) throw new Error('Gjenerimi i raportit dështoi');
    return res.blob();
  },
};

// ── Leave Management ──────────────────────────────────────────────────────────

export const leave = {
  myBalance: () => req<any>('/leave/my-balance'),
  myRequests: () => req<any[]>('/leave/my-requests'),
  createRequest: (body: { leaveType: string; startDate: string; endDate: string; reason?: string; halfDay?: boolean; dayPart?: 'MORNING' | 'AFTERNOON' }) =>
    req<any>('/leave/request', { method: 'POST', body: JSON.stringify(body) }),
  cancelRequest: (id: string) => req<any>(`/leave/request/${id}/cancel`, { method: 'PATCH' }),

  // Admin
  adminPending: () => req<any[]>('/leave/admin/pending'),
  adminAllRequests: () => req<any[]>('/leave/admin/all-requests'),
  adminStaff: () => req<any[]>('/leave/admin/staff'),
  adminCancelRequest: (id: string) =>
    req<any>(`/leave/admin/request/${id}/cancel`, { method: 'PATCH' }),
  reviewRequest: (id: string, approved: boolean, note?: string) =>
    req<any>(`/leave/admin/request/${id}/review`, { method: 'PATCH', body: JSON.stringify({ approved, note }) }),
  setBalance: (userId: string, initialDays: number, initialDate: string) =>
    req<any>('/leave/admin/balance', { method: 'POST', body: JSON.stringify({ userId, initialDays, initialDate }) }),
  createAdjustment: (userId: string, days: number, note: string) =>
    req<any>('/leave/admin/adjustment', { method: 'POST', body: JSON.stringify({ userId, days, note }) }),
};

// ── HR Documents ──────────────────────────────────────────────────────────────

export const hrDocuments = {
  list: () => req<any[]>('/hr-documents'),
  openFile: (id: string): void => {
    window.open(`${API_BASE}/hr-documents/${id}/file`, '_blank', 'noreferrer');
  },
  upload: async (file: File, title: string, description?: string) => {
    const form = new FormData();
    form.append('file', file);
    form.append('title', title);
    if (description) form.append('description', description);
    const res = await fetch(`${API_BASE}/hr-documents`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(err.message ?? 'Ndodhi një gabim');
    }
    return res.json();
  },
  delete: (id: string) => req<any>(`/hr-documents/${id}`, { method: 'DELETE' }),
};

// ── Confidentiality ───────────────────────────────────────────────────────────

export const confidentiality = {
  status: () => req<{ accepted: boolean; currentVersion: string }>('/confidentiality/status'),
  accept: () => req<any>('/confidentiality/accept', { method: 'POST' }),
};

// ── Notifications ─────────────────────────────────────────────────────────────

export const notifications = {
  list: () => req<any[]>('/notifications'),
  unreadCount: () => req<{ count: number }>('/notifications/unread-count'),
  markRead: (id: string) => req<any>(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => req<any>('/notifications/read-all', { method: 'PATCH' }),
};
