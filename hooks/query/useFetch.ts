"use client"

import { keepPreviousData, useQuery } from "@tanstack/react-query"

export type QueryKey = readonly unknown[]

type UseFetchOptions = {
  /** Keep showing the previous data while a new key loads (e.g. paging). */
  keepPrevious?: boolean
}

/**
 * Fetches data for `key`; pass `null` to skip fetching.
 * The fetcher receives the key, so its parts can be used as arguments: `([, id]) => getThing(id)`.
 */
export function useFetch<TKey extends QueryKey, TData>(
  key: TKey | null,
  fetcher: (key: TKey) => Promise<TData>,
  { keepPrevious = false }: UseFetchOptions = {}
) {
  const query = useQuery({
    queryKey: key ?? ["__disabled__"],
    queryFn: () => fetcher(key as TKey),
    enabled: key !== null,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
  })

  return {
    data: query.data,
    error: query.error,
    /** First load (no data yet). */
    isLoading: query.isLoading,
    /** Any request in flight, including background refetches. */
    isValidating: query.isFetching,
    /** Refetches this query. */
    mutate: query.refetch,
  }
}
