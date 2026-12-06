import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DocumentRead } from '@/api/hooks'
import { server } from '@/test/msw'
import { renderWithQuery } from '@/test/render'
import { CvPicker } from './CvPicker'

function doc(id: number, name: string): DocumentRead {
  return {
    id,
    name,
    web_view_link: `https://drive.google.com/file/d/${id}/view`,
    created_at: '2026-11-01T10:00:00Z',
    offers_count: 0,
  }
}

function pdf(name: string, size: number) {
  return new File([new Uint8Array(size)], name, { type: 'application/pdf' })
}

function mockDocuments(documents: DocumentRead[]) {
  server.use(http.get('/api/documents', () => HttpResponse.json(documents)))
}

function capturePutCv() {
  const sent: unknown[] = []
  server.use(
    http.put('/api/offers/1/cv', async ({ request }) => {
      sent.push(await request.json())
      return HttpResponse.json({ id: 1 })
    }),
  )
  return sent
}

// MSW's fetch interceptor drops file bytes from multipart bodies built with Node's FormData
// (undici 8 inside @mswjs/interceptors), so uploads are caught at fetch and the real FormData is checked.
function stubUpload(respond: (file: File) => Response) {
  const uploaded: File[] = []
  const names: unknown[] = []
  const headers: Headers[] = []
  const realFetch = globalThis.fetch
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    if (input === '/api/documents' && init?.method === 'POST') {
      const file = (init.body as FormData).get('file') as File
      uploaded.push(file)
      names.push((init.body as FormData).get('name'))
      headers.push(new Headers(init.headers))
      return Promise.resolve(respond(file))
    }
    return realFetch(input, init)
  })
  return Object.assign(uploaded, { names, headers })
}

async function pickAndSend(file: File) {
  await userEvent.upload(screen.getByLabelText('Wgraj nowe CV'), file)
  await userEvent.click(screen.getByRole('button', { name: 'Wyślij' }))
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('CvPicker', () => {
  it('attaches an existing CV to the offer', async () => {
    mockDocuments([doc(3, 'CV frontend.pdf'), doc(4, 'CV backend.pdf')])
    const sent = capturePutCv()
    renderWithQuery(<CvPicker offerId={1} currentId={null} />)

    await userEvent.selectOptions(
      screen.getByLabelText('CV'),
      await screen.findByRole('option', { name: 'CV backend.pdf' }),
    )

    await expect.poll(() => sent).toEqual([{ document_id: 4 }])
  })

  it('uploads a new CV and attaches it right away', async () => {
    mockDocuments([])
    const uploaded = stubUpload((file) => Response.json(doc(9, file.name), { status: 201 }))
    const sent = capturePutCv()
    renderWithQuery(<CvPicker offerId={1} currentId={null} />)

    await userEvent.upload(screen.getByLabelText('Wgraj nowe CV'), pdf('CV Łódź.pdf', 1024))
    expect(screen.getByLabelText('Nazwa na Dysku')).toHaveValue('CV Łódź')
    await userEvent.click(screen.getByRole('button', { name: 'Wyślij' }))

    await expect.poll(() => sent).toEqual([{ document_id: 9 }])
    expect(uploaded.map((f) => [f.name, f.size])).toEqual([['CV Łódź.pdf', 1024]])
    expect(uploaded.names).toEqual(['CV Łódź'])
    await waitFor(() => expect(screen.queryByLabelText('Nazwa na Dysku')).not.toBeInTheDocument())
    // the browser must set the multipart boundary itself
    expect(uploaded.headers[0].has('content-type')).toBe(false)
  })

  it('sends the typed Drive name on Enter', async () => {
    mockDocuments([])
    const uploaded = stubUpload(() => Response.json(doc(9, 'x'), { status: 201 }))
    capturePutCv()
    renderWithQuery(<CvPicker offerId={1} currentId={null} />)

    await userEvent.upload(screen.getByLabelText('Wgraj nowe CV'), pdf('cv.pdf', 1024))
    const field = screen.getByLabelText('Nazwa na Dysku')
    await userEvent.clear(field)
    await userEvent.type(field, '  CV – Firma X / Backend  {Enter}')

    await expect.poll(() => uploaded.names).toEqual(['CV – Firma X / Backend'])
  })

  it('cancel sends nothing', async () => {
    mockDocuments([])
    const uploaded = stubUpload(() => Response.json(doc(9, 'x'), { status: 201 }))
    renderWithQuery(<CvPicker offerId={1} currentId={null} />)

    await userEvent.upload(screen.getByLabelText('Wgraj nowe CV'), pdf('cv.pdf', 1024))
    await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }))

    expect(screen.queryByLabelText('Nazwa na Dysku')).not.toBeInTheDocument()
    expect(uploaded).toHaveLength(0)
  })

  it('asks to reconnect Google when Drive access is gone', async () => {
    mockDocuments([])
    stubUpload(() => Response.json({ detail: 'google_reauth_required' }, { status: 401 }))
    renderWithQuery(<CvPicker offerId={1} currentId={null} />)

    await pickAndSend(pdf('cv.pdf', 1024))

    const reconnect = await screen.findByRole('link', { name: 'Połącz ponownie z Google' })
    expect(reconnect).toHaveAttribute('href', '/api/auth/login')
  })

  it('blocks files over 4 MB before sending anything', async () => {
    mockDocuments([])
    const uploaded = stubUpload(() => Response.json(doc(9, 'x'), { status: 201 }))
    renderWithQuery(<CvPicker offerId={1} currentId={null} />)

    await userEvent.upload(screen.getByLabelText('Wgraj nowe CV'), pdf('duze.pdf', 4 * 1024 * 1024 + 1))

    expect(await screen.findByText('Maks. 4 MB')).toBeInTheDocument()
    expect(screen.queryByLabelText('Nazwa na Dysku')).not.toBeInTheDocument()
    expect(uploaded).toHaveLength(0)
  })

  it('says only PDF files are accepted when the server rejects the type', async () => {
    mockDocuments([])
    stubUpload(() => Response.json({ detail: 'pdf_required' }, { status: 415 }))
    renderWithQuery(<CvPicker offerId={1} currentId={null} />)

    await pickAndSend(pdf('cv.pdf', 1024))

    expect(await screen.findByText('Tylko pliki PDF')).toBeInTheDocument()
    expect(screen.getByLabelText('Nazwa na Dysku')).toHaveValue('cv')
  })

  it('clears an upload error once an existing CV is attached', async () => {
    mockDocuments([doc(3, 'CV frontend.pdf')])
    stubUpload(() => Response.json({ detail: 'google_reauth_required' }, { status: 401 }))
    const sent = capturePutCv()
    renderWithQuery(<CvPicker offerId={1} currentId={null} />)
    await pickAndSend(pdf('cv.pdf', 1024))
    await screen.findByRole('link', { name: 'Połącz ponownie z Google' })

    await userEvent.selectOptions(
      screen.getByLabelText('CV'),
      await screen.findByRole('option', { name: 'CV frontend.pdf' }),
    )

    await expect.poll(() => sent).toEqual([{ document_id: 3 }])
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Połącz ponownie z Google' })).not.toBeInTheDocument(),
    )
  })
})
