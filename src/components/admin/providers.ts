import { HttpError } from 'react-admin';
import type {
  AuthProvider,
  DataProvider,
  GetListParams,
  GetManyParams,
  GetManyReferenceParams,
  GetOneParams,
  CreateParams,
  UpdateParams,
  UpdateManyParams,
  RaRecord,
} from 'react-admin';

export type AdminRole = 'admin' | 'content' | 'orders' | 'finance';

export interface AdminSession {
  id: string;
  name: string;
  role: AdminRole;
}

interface SessionResponse {
  data: AdminSession;
}

function responseMessage(body: unknown, fallback: string): string {
  if (typeof body !== 'object' || body === null) return fallback;
  const error = body as Record<string, unknown>;
  if (typeof error.message === 'string') return error.message;
  if (typeof error.error === 'string') return error.error;
  if (typeof error.error === 'object' && error.error !== null) {
    const detail = error.error as Record<string, unknown>;
    if (typeof detail.message === 'string') return detail.message;
  }
  return fallback;
}

/** Requests use the server session cookie; credentials never enter browser storage. */
export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = path.startsWith('/api/admin/')
    ? path
    : `/api/admin/${path.replace(/^\/+/, '')}`;
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const responseText = await response.text();
  let body: unknown;
  if (responseText) {
    try {
      body = JSON.parse(responseText) as unknown;
    } catch {
      if (response.ok) {
        throw new HttpError('پاسخ سرور معتبر نیست. لطفاً دوباره تلاش کنید.', 502);
      }
    }
  }
  if (!response.ok) {
    const fallback = response.status === 401
      ? 'برای ادامه وارد پنل مدیریت شوید.'
      : response.status === 403
        ? 'اجازه انجام این کار را ندارید.'
        : 'درخواست انجام نشد. لطفاً دوباره تلاش کنید.';
    throw new HttpError(responseMessage(body, fallback), response.status, body);
  }
  return body as T;
}

async function session(): Promise<AdminSession> {
  const result = await apiRequest<SessionResponse>('session');
  if (!result.data || !['admin', 'content', 'orders', 'finance'].includes(result.data.role)) {
    throw new HttpError('نشست مدیریت معتبر نیست. دوباره وارد شوید.', 401);
  }
  return result.data;
}

const grants: Record<Exclude<AdminRole, 'admin'>, Record<string, readonly string[]>> = {
  content: {
    varieties: ['list', 'show', 'create', 'edit'],
    lots: ['list', 'show'],
    skus: ['list', 'show'],
    reviews: ['list', 'show', 'edit'],
  },
  orders: {
    orders: ['list', 'show', 'fulfill'],
    returns: ['list', 'show', 'approve', 'reject'],
    customers: ['list', 'show'],
  },
  finance: {
    payments: ['list', 'show', 'verify'],
    orders: ['list', 'show'],
  },
};

export const adminAuthProvider: AuthProvider = {
  login: async (params: { email?: string; password?: string; token?: string }) => {
    const body = params.token
      ? { token: params.token }
      : { email: params.email, password: params.password };
    await apiRequest('login', { method: 'POST', body: JSON.stringify(body) });
  },
  logout: async () => {
    await apiRequest('logout', { method: 'POST' });
  },
  checkAuth: async () => {
    await session();
  },
  checkError: async (error: { status?: number }) => {
    // A forbidden action does not invalidate an otherwise valid session.
    if (error.status === 401) throw error;
  },
  getIdentity: async () => {
    const actor = await session();
    return { id: actor.id, fullName: actor.name };
  },
  getPermissions: async () => (await session()).role,
  canAccess: async ({ resource, action }) => {
    const { role } = await session();
    if (action === 'delete' || action === 'deleteMany') return false;
    if (role === 'admin') return true;
    if (resource === 'dashboard') return action === 'list' || action === 'show';
    return grants[role][resource]?.includes(action) ?? false;
  },
};

function resourcePath(resource: string, id?: string | number): string {
  if (!/^[a-z][a-z0-9_-]*$/i.test(resource)) {
    throw new HttpError('نام بخش معتبر نیست.', 400);
  }
  return id === undefined
    ? resource
    : `${resource}/${encodeURIComponent(String(id))}`;
}

function listQuery(params: GetListParams, extraFilter?: Record<string, unknown>): string {
  const page = Number.isFinite(params.pagination?.page)
    ? Math.max(1, Math.trunc(params.pagination!.page))
    : 1;
  const perPage = Number.isFinite(params.pagination?.perPage)
    ? Math.min(100, Math.max(1, Math.trunc(params.pagination!.perPage)))
    : 25;
  return new URLSearchParams({
    page: String(page),
    perPage: String(perPage),
    sort: params.sort?.field ?? 'id',
    order: params.sort?.order ?? 'ASC',
    filter: JSON.stringify({ ...params.filter, ...extraFilter }),
  }).toString();
}

function requestSignal(signal: AbortSignal | undefined): RequestInit {
  return signal ? { signal } : {};
}

function rejectDelete(): Promise<never> {
  return Promise.reject(new HttpError('حذف مستقیم اطلاعات در این پنل مجاز نیست.', 403));
}

export type AdminDataProvider = DataProvider & {
  getDashboard: (signal?: AbortSignal) => Promise<{ data: Record<string, number> }>;
};

export const adminDataProvider: AdminDataProvider = {
  getDashboard: (signal) => apiRequest('dashboard', requestSignal(signal)),
  getList: async <RecordType extends RaRecord = RaRecord>(resource: string, params: GetListParams) =>
    apiRequest<{ data: RecordType[]; total: number }>(
      `${resourcePath(resource)}?${listQuery(params)}`,
      requestSignal(params.signal),
    ),
  getOne: async <RecordType extends RaRecord = RaRecord>(resource: string, params: GetOneParams) =>
    apiRequest<{ data: RecordType }>(
      resourcePath(resource, params.id),
      requestSignal(params.signal),
    ),
  getMany: async <RecordType extends RaRecord = RaRecord>(resource: string, params: GetManyParams) => {
    if (params.ids.length > 100) {
      throw new HttpError('در هر درخواست حداکثر ۱۰۰ مورد قابل دریافت است.', 400);
    }
    const records = await Promise.all(params.ids.map(id =>
      apiRequest<{ data: RecordType }>(resourcePath(resource, id), requestSignal(params.signal)),
    ));
    return { data: records.map(record => record.data) };
  },
  getManyReference: async <RecordType extends RaRecord = RaRecord>(resource: string, params: GetManyReferenceParams) =>
    apiRequest<{ data: RecordType[]; total: number }>(
      `${resourcePath(resource)}?${listQuery(params, { [params.target]: params.id })}`,
      requestSignal(params.signal),
    ),
  create: async <RecordType extends Omit<RaRecord, 'id'> = Omit<RaRecord, 'id'>, ResultRecordType extends RaRecord = RecordType & { id: string | number }>(
    resource: string,
    params: CreateParams<RecordType>,
  ) => apiRequest<{ data: ResultRecordType }>(resourcePath(resource), {
    method: 'POST',
    body: JSON.stringify(params.data),
  }),
  update: async <RecordType extends RaRecord = RaRecord>(resource: string, params: UpdateParams<RecordType>) =>
    apiRequest<{ data: RecordType }>(resourcePath(resource, params.id), {
      method: 'PATCH',
      body: JSON.stringify(params.data),
    }),
  updateMany: async (resource: string, params: UpdateManyParams) => {
    if (params.ids.length > 100) {
      throw new HttpError('در هر درخواست حداکثر ۱۰۰ مورد قابل تغییر است.', 400);
    }
    // No bulk endpoint is assumed. Each edit follows the server's normal validation.
    const results = await Promise.all(params.ids.map(id =>
      apiRequest<{ data: RaRecord }>(resourcePath(resource, id), {
        method: 'PATCH',
        body: JSON.stringify(params.data),
      }),
    ));
    return { data: results.map(result => result.data.id) };
  },
  delete: rejectDelete,
  deleteMany: rejectDelete,
  supportAbortSignal: true,
};
