import { http } from '../../services/api';
import type { ArchiveLabelResponse } from '../../types/api';

export const entityEndpoint = 'admin/archive/entities';

interface Entity extends ArchiveLabelResponse {
  parent_id: string | null;
  canonical_id: string | null;
}

export interface EntityAlias {
  alias: string;
  status: 'active' | 'inactive';
  is_ambiguous: boolean;
}

export interface EntityHistoryEntry {
  id: number;
  action: string;
  reason: string | null;
  user_id: string | null;
  created_at: string;
  old_value: Record<string, unknown>;
  new_value: Record<string, unknown>;
}

export interface EntityDetail extends Entity {
  aliases: EntityAlias[];
  history: EntityHistoryEntry[];
  publication_approved: boolean;
}

interface EntityPage {
  items: Entity[];
  has_more: boolean;
}

export async function getEntityPage(searchParams: Record<string, string>, signal?: AbortSignal) {
  return http.get(entityEndpoint, { searchParams, signal }).json<EntityPage>();
}
