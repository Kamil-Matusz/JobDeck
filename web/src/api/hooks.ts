import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { moveOffer } from '@/lib/board'
import { apiFetch } from './client'
import type { components } from './schema'

export type Me = components['schemas']['Me']
export type CompanyRead = components['schemas']['CompanyRead']
export type CompanyCreate = components['schemas']['CompanyCreate']
export type OfferRead = components['schemas']['OfferRead']
export type OfferCreate = components['schemas']['OfferCreate']
export type OfferStatus = components['schemas']['OfferStatus']
export type OfferFilters = { status?: OfferStatus }

function post<T>(path: string, body: unknown) {
  return apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body) })
}

export function useOffers(filters: OfferFilters = {}) {
  const params = new URLSearchParams()
  if (filters.status) params.set('status', filters.status)
  const query = params.size ? `?${params}` : ''
  return useQuery({
    queryKey: ['offers', filters],
    queryFn: () => apiFetch<OfferRead[]>(`/api/offers${query}`),
  })
}

export function useCompanies() {
  return useQuery({
    queryKey: ['companies'],
    queryFn: () => apiFetch<CompanyRead[]>('/api/companies'),
  })
}

export function useCreateOffer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: OfferCreate) => post<OfferRead>('/api/offers', data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['offers'] }),
  })
}

export function useMoveOffer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: OfferStatus }) =>
      apiFetch<OfferRead>(`/api/offers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ['offers'] })
      const previous = queryClient.getQueriesData<OfferRead[]>({ queryKey: ['offers'] })
      queryClient.setQueriesData<OfferRead[]>({ queryKey: ['offers'] }, (offers) =>
        offers ? moveOffer(offers, id, status) : offers,
      )
      return { previous }
    },
    onError: (_error, _vars, context) => {
      for (const [key, data] of context?.previous ?? []) queryClient.setQueryData(key, data)
      toast.error('Nie udało się zmienić statusu')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['offers'] }),
  })
}

export function useCreateCompany() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CompanyCreate) => post<CompanyRead>('/api/companies', data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['companies'] }),
  })
}

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<Me>('/api/auth/me'),
    staleTime: Infinity,
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<void>('/api/auth/logout', { method: 'POST' }),
    onSuccess: () => queryClient.resetQueries(),
  })
}
