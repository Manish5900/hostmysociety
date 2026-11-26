"use client"

import { useMutation as useTanstackMutation, useQueryClient } from "@tanstack/react-query"
import type { QueryKey } from "@/hooks/query/useFetch"

/** A query key prefix to invalidate, or a predicate over query keys. */
export type InvalidateKey = QueryKey | ((key: QueryKey) => boolean)

type UseMutationOptions = {
  /** Queries to refetch after the mutation succeeds. */
  invalidateKeys?: InvalidateKey[]
}

/**
 * Runs a write request on `trigger(arg)`. `trigger` returns the result and throws on error,
 * so callers can `await` it inside try/catch.
 */
export function useMutation<TArg = void, TResult = unknown>(
  key: string,
  mutator: (key: string, options: { arg: TArg }) => Promise<TResult>,
  { invalidateKeys = [] }: UseMutationOptions = {}
) {
  const queryClient = useQueryClient()
  const mutation = useTanstackMutation({
    mutationKey: [key],
    mutationFn: (arg: TArg) => mutator(key, { arg }),
    onSuccess: () =>
      Promise.all(
        invalidateKeys.map((invalidate) =>
          typeof invalidate === "function"
            ? queryClient.invalidateQueries({ predicate: (query) => invalidate(query.queryKey) })
            : queryClient.invalidateQueries({ queryKey: invalidate })
        )
      ),
  })

  return {
    trigger: mutation.mutateAsync,
    isMutating: mutation.isPending,
    error: mutation.error,
    data: mutation.data,
    reset: mutation.reset,
  }
}
