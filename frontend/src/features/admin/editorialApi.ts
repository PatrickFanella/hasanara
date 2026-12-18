import { http } from '../../services/api';
import type { components } from '../../types/generated/api';

export const entityEndpoint = 'admin/archive/entities';

type EntityPage = components['schemas']['EntityPage'];
export type EntityAlias = components['schemas']['EntityAlias'];

export interface EntityHistoryEntry {
  id: number;
  action: string;
  reason: string | null;
  user_id: string | null;
  created_at: string;
  old_value: Record<string, unknown>;
  new_value: Record<string, unknown>;
}

export type EntityDetail = Omit<components['schemas']['EntityDetail'], 'history'> & {
  history: EntityHistoryEntry[];
};

export async function getEntityPage(searchParams: Record<string, string>, signal?: AbortSignal) {
  return http.get(entityEndpoint, { searchParams, signal }).json<EntityPage>();
}
