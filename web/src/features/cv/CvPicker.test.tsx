import { screen } from '@testing-library/react'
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
  const realFetch = globalThis.fetch
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    if (input === '/api/documents' && init?.method === 'POST') {
      const file = (init.body as FormData).get('file') as File
      uploaded.push(file)
      return Promise.resolve(respond(file))
    }
    return realFetch(input, init)
  })
  return uploaded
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

    await expect.poll(() => sent).toEqual([{ document_id: 9 }])
    expect(uploaded.map((f) => [f.name, f.size])).toEqual([['CV Łódź.pdf', 1024]])
  })

  it('asks to reconnect Google when Drive access is gone', async () => {
    mockDocuments([])
    stubUpload(() => Response.json({ detail: 'google_reauth_required' }, { status: 401 }))
    renderWithQuery(<CvPicker offerId={1} currentId={null} />)

    await userEvent.upload(screen.getByLabelText('Wgraj nowe CV'), pdf('cv.pdf', 1024))

    const reconnect = await screen.findByRole('link', { name: 'Połącz ponownie z Google' })
    expect(reconnect).toHaveAttribute('href', '/api/auth/login')
  })

  it('blocks files over 4 MB before sending anything', async () => {
    mockDocuments([])
    const uploaded = stubUpload(() => Response.json(doc(9, 'x'), { status: 201 }))
    renderWithQuery(<CvPicker offerId={1} currentId={null} />)

    await userEvent.upload(screen.getByLabelText('Wgraj nowe CV'), pdf('duze.pdf', 4 * 1024 * 1024 + 1))

    expect(await screen.findByText('Maks. 4 MB')).toBeInTheDocument()
    expect(uploaded).toEqual([])
  })
})
