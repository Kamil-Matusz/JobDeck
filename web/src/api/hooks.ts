import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import i18n from '@/i18n'
import { moveOffer } from '@/lib/board'
import { apiFetch } from './client'
import type { components } from './schema'

export type Me = components['schemas']['Me']
export type CompanyRead = components['schemas']['CompanyRead']
export type CompanyCreate = components['schemas']['CompanyCreate']
export type CompanyUpdate = components['schemas']['CompanyUpdate']
export type OfferRead = components['schemas']['OfferRead']
export type OfferCreate = components['schemas']['OfferCreate']
export type OfferStatus = components['schemas']['OfferStatus']
export type OfferDetail = components['schemas']['OfferDetail']
export type OfferUpdate = components['schemas']['OfferUpdate']
export type DocumentRead = components['schemas']['DocumentRead']
export type ArchiveResult = components['schemas']['ArchiveResult']
export type OfferFilters = { status?: OfferStatus; includeArchived?: boolean }

function send<T>(method: string, path: string, body: unknown) {
  return apiFetch<T>(path, { method, body: JSON.stringify(body) })
}

function post<T>(path: string, body: unknown) {
  return send<T>('POST', path, body)
}

export function useOffer(id: number) {
  return useQuery({
    queryKey: ['offer', id],
    queryFn: () => apiFetch<OfferDetail>(`/api/offers/${id}`),
  })
}

export function useUpdateOffer(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: Partial<OfferUpdate>) => send<OfferRead>('PATCH', `/api/offers/${id}`, data),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['offer', id] }),
        queryClient.invalidateQueries({ queryKey: ['offers'] }),
      ]),
  })
}

function useOfferAction(id: number, action: 'archive' | 'archive-and-trash-cv' | 'unarchive') {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<OfferRead>(`/api/offers/${id}/${action}`, { method: 'POST' }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['offer', id] }),
        queryClient.invalidateQueries({ queryKey: ['offers'] }),
        queryClient.invalidateQueries({ queryKey: ['documents'] }),
      ]),
  })
}

export function useArchiveOffer(id: number) {
  return useOfferAction(id, 'archive')
}

export function useArchiveOfferAndTrashCv(id: number) {
  return useOfferAction(id, 'archive-and-trash-cv')
}

export function useUnarchiveOffer(id: number) {
  return useOfferAction(id, 'unarchive')
}

export function useDeleteOffer(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<void>(`/api/offers/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['offer', id] })
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ['offers'] }),
        queryClient.invalidateQueries({ queryKey: ['companies'] }),
        queryClient.invalidateQueries({ queryKey: ['documents'] }),
      ])
    },
  })
}

export function useDocuments() {
  return useQuery({
    queryKey: ['documents'],
    queryFn: () => apiFetch<DocumentRead[]>('/api/documents'),
  })
}

export function useUploadDocument() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ file, name }: { file: File; name: string }) => {
      const body = new FormData()
      body.append('file', file)
      body.append('name', name)
      return apiFetch<DocumentRead>('/api/documents', { method: 'POST', body })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['documents'] }),
  })
}

export function useDeleteDocument() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/api/documents/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['documents'] }),
  })
}

export function useSetOfferCv(offerId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (documentId: number | null) =>
      send<OfferDetail>('PUT', `/api/offers/${offerId}/cv`, { document_id: documentId }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['offer', offerId] }),
        queryClient.invalidateQueries({ queryKey: ['offers'] }),
        queryClient.invalidateQueries({ queryKey: ['documents'] }),
      ]),
  })
}

export function useOffers(filters: OfferFilters = {}) {
  const params = new URLSearchParams()
  if (filters.status) params.set('status', filters.status)
  if (filters.includeArchived) params.set('include_archived', 'true')
  const query = params.size ? `?${params}` : ''
  return useQuery({
    queryKey: ['offers', filters],
    queryFn: () => apiFetch<OfferRead[]>(`/api/offers${query}`),
  })
}

export function useArchiveFinished() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<ArchiveResult>('/api/offers/archive-finished', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['offers'] }),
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
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['offers'] }),
        queryClient.invalidateQueries({ queryKey: ['companies'] }),
      ]),
  })
}

export function useMoveOffer() {
  const queryClient = useQueryClient()
  const queryKey = ['offers']

  function setStatus(id: number, status: OfferStatus) {
    queryClient.setQueriesData<OfferRead[]>({ queryKey }, (offers) =>
      offers ? moveOffer(offers, id, status) : offers,
    )
  }

  return useMutation({
    mutationKey: ['moveOffer'],
    mutationFn: ({ id, status }: { id: number; status: OfferStatus }) =>
      apiFetch<OfferRead>(`/api/offers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey })
      const from = queryClient
        .getQueriesData<OfferRead[]>({ queryKey })
        .flatMap(([, offers]) => offers ?? [])
        .find((o) => o.id === id)?.status
      setStatus(id, status)
      return { from }
    },
    onError: (_error, { id }, context) => {
      if (context?.from) setStatus(id, context.from)
      toast.error(i18n.t('board.moveFailed'))
    },
    onSettled: () => {
      // Refetching while another move is still in flight would undo its optimistic update.
      if (queryClient.isMutating({ mutationKey: ['moveOffer'] }) > 1) return
      return queryClient.invalidateQueries({ queryKey })
    },
  })
}

export function useCreateCompany() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CompanyCreate) => post<CompanyRead>('/api/companies', data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['companies'] }),
  })
}

export function useUpdateCompany() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: CompanyUpdate }) =>
      send<CompanyRead>('PATCH', `/api/companies/${id}`, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['companies'] }),
  })
}

export function useDeleteCompany() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiFetch<void>(`/api/companies/${id}`, { method: 'DELETE' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['companies'] }),
  })
}

export function useMarkCompanyChecked() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) =>
      apiFetch<CompanyRead>(`/api/companies/${id}/checked`, { method: 'POST' }),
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
