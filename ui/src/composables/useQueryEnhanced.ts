import type { AccessRight } from '@camera.ui/sdk';
import type { Query, UseQueryOptions, UseQueryReturnType } from '@tanstack/vue-query';

type UseQueryEnhancedReturn<TData, TError> = UseQueryReturnType<TData, TError> & {
  isBusy: Ref<boolean>;
};

// one of the rights is enough, without any of them the query stays idle
export function useQueryEnhanced<TData = unknown, TError = Error>(
  options: UseQueryOptions<TData, TError>,
  ...rights: AccessRight[]
): UseQueryEnhancedReturn<TData, TError> {
  const query = useQuery(rights.length ? withRights(options, rights) : options);

  const loading = computed(() => {
    if (query.data.value !== undefined) return query.isFetching.value || query.isPaused.value;
    return query.fetchStatus.value !== 'idle' || query.isError.value;
  });

  return {
    ...query,
    isLoading: loading,
    isBusy: loading,
  } as unknown as UseQueryEnhancedReturn<TData, TError>;
}

function withRights<TData, TError>(options: UseQueryOptions<TData, TError>, rights: AccessRight[]): UseQueryOptions<TData, TError> {
  const { enabled = true } = toValue(options) as { enabled?: MaybeRef<boolean> | ((query: Query) => boolean) };
  return {
    ...options,
    enabled: (query: Query) => canOneOf(rights) && (typeof enabled === 'function' ? enabled(query) : unref(enabled)),
  } as UseQueryOptions<TData, TError>;
}
