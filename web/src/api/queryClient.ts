import { MutationCache, QueryCache, QueryClient, type QueryClientConfig } from '@tanstack/react-query'
import { ApiError } from './client'

function isSessionExpired(error: Error) {
  return error instanceof ApiError && error.status === 401 && error.detail === 'not_authenticated'
}

export function createQueryClient(config: QueryClientConfig = {}) {
  const client: QueryClient = new QueryClient({
    ...config,
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.queryKey[0] !== 'me' && isSessionExpired(error)) recheckSession()
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        if (isSessionExpired(error)) recheckSession()
      },
    }),
  })

  function recheckSession() {
    void client.invalidateQueries({ queryKey: ['me'] })
  }

  return client
}
