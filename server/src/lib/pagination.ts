import type { Response } from 'express';
import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT } from '../config/constants';

export interface ParsedListQuery {
  search?: string;
  page: number;
  limit: number;
  skip: number;
  paginated: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function parseListQuery(query: Record<string, unknown>): ParsedListQuery {
  const rawSearch = typeof query.search === 'string' ? query.search.trim() : '';
  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);
  const paginated =
    query.paginated === 'true' ||
    query.page !== undefined ||
    query.limit !== undefined;

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), MAX_PAGE_LIMIT)
      : DEFAULT_PAGE_LIMIT;

  return {
    search: rawSearch || undefined,
    page,
    limit,
    skip: (page - 1) * limit,
    paginated,
  };
}

export function toPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  limit: number
): PaginatedResult<T> {
  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export function sendListResponse<T>(
  res: Response,
  query: ParsedListQuery,
  items: T[],
  total: number
) {
  res.setHeader('X-Total-Count', String(total));
  if (query.paginated) {
    return res.json(toPaginatedResult(items, total, query.page, query.limit));
  }
  return res.json(items);
}
