'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAdminRouteGuard } from '@/components/admin/useAdminRouteGuard';
import useSWR from 'swr';
import { readDirectoryOptions, type DirectoryOrder } from '@/lib/admin/directory';
import { resolveExcludeAdminParam } from '@/lib/admin/exclusions';
import { resolveRegistrationPeriod, resolveRegistrationStatus, type AdminRegistrationPeriod, type RegistrationStatusFilter } from '@/lib/admin/registration-reporting';
import {
  buildDirectorySummary,
  buildUserVolumeItems,
  fetchJson,
  normalizePositiveNumber,
  type AdminUser,
  type UsersResponse,
} from '../_lib/admin-users-data';

export type AdminUsersController = ReturnType<typeof useAdminUsersController>;

export function useAdminUsersController() {
  const guardRoute = useAdminRouteGuard();
  const pathname = usePathname() ?? '/admin/users';
  const searchParams = useSearchParams();
  const [isRouting, startTransition] = useTransition();
  const urlQuery = searchParams?.get('search') ?? '';
  const currentPage = normalizePositiveNumber(searchParams?.get('page'), 1);
  const [query, setQuery] = useState(urlQuery);

  useEffect(() => {
    setQuery(urlQuery);
  }, [urlQuery]);

  const replaceParams = useCallback(
    (nextSearch: string, nextPage: number, edit?: (params: URLSearchParams) => void) => {
      const currentQueryString = window.location.search.slice(1);
      const params = new URLSearchParams(currentQueryString);
      const trimmedSearch = nextSearch.trim();

      if (trimmedSearch) {
        params.set('search', trimmedSearch);
      } else {
        params.delete('search');
      }

      if (nextPage > 1) {
        params.set('page', String(nextPage));
      } else {
        params.delete('page');
      }
      edit?.(params);

      const nextQueryString = params.toString();
      const nextHref = nextQueryString ? `${pathname}?${nextQueryString}` : pathname;
      const currentHref = currentQueryString ? `${pathname}?${currentQueryString}` : pathname;

      if (nextHref === currentHref) return;

      startTransition(() => {
        window.history.replaceState(null, '', nextHref);
      });
    },
    [pathname, startTransition]
  );

  useEffect(() => {
    const trimmedQuery = query.trim();
    if (trimmedQuery === urlQuery) return undefined;
    const stillHere = guardRoute();
    const timer = window.setTimeout(() => {
      if (stillHere()) replaceParams(trimmedQuery, 1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query, replaceParams, urlQuery, guardRoute]);

  const requestParams = new URLSearchParams(searchParams?.toString() ?? '');
  requestParams.set('page', String(currentPage));
  const {perPage,sort,ascending}=readDirectoryOptions(requestParams);
  requestParams.set('perPage', String(perPage));
  requestParams.set('view','directory');
  const usersUrl = `/api/admin/users?${requestParams}`;
  const { data, error, isLoading, mutate } = useSWR<UsersResponse>(usersUrl, fetchJson, {errorRetryCount:1, focusThrottleInterval:30_000});

  const unauthorized = error?.message?.includes('Unauthorized') || error?.message?.includes('Forbidden');
  const serviceRoleMissing = data?.ok === false && data.error === 'SERVICE_ROLE_NOT_CONFIGURED';
  const fetchError = data?.ok === false && !serviceRoleMissing ? data.error ?? data.message ?? 'Failed to load users.' : null;
  const registration = data?.ok ? data.registration : undefined;
  const statsUnavailable = Boolean(error || data?.ok === false);
  const rows: AdminUser[] = data?.ok ? data.users ?? [] : [];
  const pagination = data?.ok ? data.pagination : undefined;
  const directorySummary = buildDirectorySummary(pagination);
  const volumeItems = buildUserVolumeItems(registration);
  const excludedInternal = resolveExcludeAdminParam(searchParams?.get('excludeAdmin') ?? undefined);
  const status = resolveRegistrationStatus(searchParams?.get('status') ?? null);
  const period = searchParams?.has('from') || searchParams?.has('to')
    ? 'custom'
    : resolveRegistrationPeriod(searchParams?.get('range') ?? null);

  const handleRefresh = () => {
    void mutate();
  };

  const setRegistrationPeriod = (period: AdminRegistrationPeriod) => {
    if (period === 'custom') return;
    replaceParams(query, 1, (params) => {
      params.delete('from');
      params.delete('to');
      if (period === 'all') params.delete('range');
      else params.set('range', period);
    });
  };
  const setStatus = (next: RegistrationStatusFilter) => replaceParams(query, 1, (params) => {
    if (next === 'all') params.delete('status');
    else params.set('status', next);
  });
  const setExcludeInternal = (exclude: boolean) => replaceParams(query, 1, (params) => params.set('excludeAdmin', exclude ? '1' : '0'));

  const clearSearch = () => {
    setQuery('');
    replaceParams('', 1);
  };

  const changeOrder = (column:DirectoryOrder)=>replaceParams(query,1,params=>{
    params.set('sort',column);
    params.set('order',(column===sort?!ascending:column==='email')?'asc':'desc');
  });
  const changeSize = (perPage:number)=>replaceParams(query,1,params=>params.set('perPage',String(perPage)));
  const goToPage = (page:number)=>replaceParams(urlQuery,page);
  const previousPage = () => replaceParams(urlQuery, Math.max(1, currentPage - 1));
  const nextPage = () => {
    if (pagination?.nextPage) {
      replaceParams(urlQuery, pagination.nextPage);
    }
  };

  return {
    clearSearch,
    changeSize,changeOrder,goToPage,perPage,sort,ascending,usersUrl,
    currentPage,
    directorySummary,
    error,
    fetchError,
    handleRefresh,
    isLoading,
    isRouting,
    nextPage,
    pagination,
    previousPage,
    query,
    rows,
    serviceRoleMissing,
    setQuery,
    registration,
    statsUnavailable,
    excludedInternal,
    status,
    period,
    setExcludeInternal,
    setRegistrationPeriod,
    setStatus,
    unauthorized,
    urlQuery,
    volumeItems,
  };
}
