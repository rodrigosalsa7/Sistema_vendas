import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const isSupabaseConfigured = Boolean(supabase);

export interface CompanySnapshotPayload {
  products: unknown[];
  clients: unknown[];
  sales: unknown[];
  movements: unknown[];
  receivables: unknown[];
  budgets: unknown[];
  catalogs?: unknown[];
}

export class SnapshotConflictError extends Error {
  constructor() {
    super('Outro usuário salvou alterações nesta empresa ao mesmo tempo.');
    this.name = 'SnapshotConflictError';
  }
}

// Last snapshot version this device has seen, per remote company id.
const knownVersions = new Map<string, number>();

export async function fetchCompanySnapshot(companyId: string): Promise<CompanySnapshotPayload | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('company_snapshots')
    .select('payload, version')
    .eq('company_id', companyId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    knownVersions.set(companyId, 0);
    return null;
  }
  knownVersions.set(companyId, Number(data.version));
  return data.payload as CompanySnapshotPayload;
}

/** Returns the remote version if it differs from what this device last saw (null when unchanged). */
export async function fetchRemoteVersion(companyId: string): Promise<number | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('company_snapshots')
    .select('version')
    .eq('company_id', companyId)
    .maybeSingle();
  if (error) throw error;
  const remote = data ? Number(data.version) : 0;
  return remote === (knownVersions.get(companyId) ?? -1) ? null : remote;
}

export async function saveCompanySnapshot(companyId: string, payload: CompanySnapshotPayload) {
  if (!supabase) return;
  const { data, error } = await supabase.rpc('save_company_snapshot', {
    target_company_id: companyId,
    new_payload: payload,
    expected_version: knownVersions.get(companyId) ?? 0,
  });
  if (error) {
    if (error.message.includes('SNAPSHOT_CONFLICT')) throw new SnapshotConflictError();
    throw error;
  }
  knownVersions.set(companyId, Number(data));
}
