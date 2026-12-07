import {
  type Announcements,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  type UniqueIdentifier,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { TFunction } from 'i18next'
import { Archive, Banknote, ChevronRight, MapPin } from 'lucide-react'
import { type CSSProperties, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  type OfferRead,
  type OfferStatus,
  useArchiveFinished,
  useMoveOffer,
  useOffers,
} from '@/api/hooks'
import { Button } from '@/components/ui/button'
import { FINISHED_STATUSES, STATUS_COLOR } from '@/lib/status'
import { cn } from '@/lib/utils'
import { groupByStatus } from '@/lib/board'

const ACTIVE: OfferStatus[] = ['saved', 'applied', 'hr_interview', 'tech_interview', 'offer']
// PointerSensor would claim touches too and lose them to the browser pan (pointercancel).
const touchActivation = { delay: 200, tolerance: 5 }
// Enter is left free to open the offer details.
const keyboardCodes = { start: ['Space'], cancel: ['Escape'], end: ['Space'] }
// Columns inside the finished section only get a size once it opens mid-drag.
const measuring = { droppable: { strategy: MeasuringStrategy.Always } }
// Wide screens fit all five columns in a grid; narrow ones scroll sideways on a thin bar.
// Snapping is off mid-drag, otherwise it fights dnd-kit's auto-scroll.
const columnsRow =
  'flex gap-4 overflow-x-auto [scrollbar-color:var(--color-hairline)_transparent] [scrollbar-width:thin] lg:grid lg:grid-cols-5 lg:overflow-visible'

function announcements(t: TFunction, titleOf: (id: UniqueIdentifier) => string): Announcements {
  const column = (id: UniqueIdentifier) => t(`status.${id as OfferStatus}`)
  return {
    onDragStart: ({ active }) => t('board.srDragStart', { title: titleOf(active.id) }),
    onDragOver: ({ active, over }) =>
      over
        ? t('board.srDragOver', { title: titleOf(active.id), column: column(over.id) })
        : t('board.srDragOutside', { title: titleOf(active.id) }),
    onDragEnd: ({ active, over }) =>
      over
        ? t('board.srDropIn', { title: titleOf(active.id), column: column(over.id) })
        : t('board.srDrop', { title: titleOf(active.id) }),
    onDragCancel: ({ active }) => t('board.srCancel', { title: titleOf(active.id) }),
  }
}

export function Board({ onOpenOffer }: { onOpenOffer?: (id: number) => void }) {
  const { t } = useTranslation()
  const offers = useOffers()
  const moveOffer = useMoveOffer()
  const archiveFinished = useArchiveFinished()
  const [dragged, setDragged] = useState<OfferRead | null>(null)
  const [finishedOpen, setFinishedOpen] = useState(false)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: touchActivation }),
    useSensor(KeyboardSensor, { keyboardCodes }),
  )

  if (!offers.data) {
    return offers.isError ? (
      <p role="alert" className="text-sm text-destructive">
        {t('board.loadFailed')}
      </p>
    ) : (
      <p role="status" className="text-sm text-muted-foreground">
        {t('common.loading')}
      </p>
    )
  }

  const data = offers.data
  const groups = groupByStatus(data)
  const finishedCount = FINISHED_STATUSES.reduce((n, s) => n + groups[s].length, 0)
  const snap = dragged === null && 'snap-x snap-mandatory'
  const titleOf = (id: UniqueIdentifier) => data.find((o) => o.id === id)?.title ?? ''

  function onDragStart({ active }: DragStartEvent) {
    setDragged(data.find((o) => o.id === active.id) ?? null)
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setDragged(null)
    if (!over) return
    const offer = data.find((o) => o.id === Number(active.id))
    const to = over.id as OfferStatus
    if (!offer || offer.status === to) return
    moveOffer.mutate({ id: offer.id, status: to })
  }

  return (
    <DndContext
      sensors={sensors}
      measuring={measuring}
      accessibility={{
        announcements: announcements(t, titleOf),
        screenReaderInstructions: { draggable: t('board.srInstructions') },
      }}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragged(null)}
    >
      <div className="grid gap-6">
        {offers.isError && (
          <p role="alert" className="text-sm text-destructive">
            {t('board.refreshFailed')}
          </p>
        )}
        <div className={cn(columnsRow, snap, 'pb-2 lg:pb-0')}>
          {ACTIVE.map((status) => (
            <Column key={status} status={status} offers={groups[status]} onOpen={onOpenOffer} />
          ))}
        </div>
        <div className="relative min-w-0">
          <details
            open={finishedOpen || dragged !== null}
            onToggle={(e) => dragged === null && setFinishedOpen(e.currentTarget.open)}
            className="group rounded-2xl border border-hairline bg-card/40"
          >
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-2xl py-3.5 pr-48 pl-4 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              <ChevronRight
                className="size-4 text-muted-foreground transition-transform group-open:rotate-90"
                aria-hidden
              />
              <span className="font-medium text-ink">{t('board.finished')}</span>
              <CountBadge count={finishedCount} />
              <span className="hidden text-muted-foreground sm:inline">
                {t('board.finishedHint')}
              </span>
            </summary>
            <div className={cn(columnsRow, snap, 'scroll-px-4 px-4 pb-4')}>
              {FINISHED_STATUSES.map((status) => (
                <Column key={status} status={status} offers={groups[status]} onOpen={onOpenOffer} />
              ))}
            </div>
          </details>
          {/* Outside <summary>, so clicking it does not toggle the section. */}
          <Button
            variant="ghost"
            size="sm"
            className="absolute top-2.5 right-3 text-stone"
            disabled={finishedCount === 0 || archiveFinished.isPending}
            onClick={() =>
              archiveFinished.mutate(undefined, {
                onSuccess: ({ archived }) =>
                  toast.success(t('board.archivedCount', { count: archived })),
                onError: () => toast.error(t('board.archiveAllFailed')),
              })
            }
          >
            <Archive aria-hidden />
            {t('board.archiveAll')}
          </Button>
        </div>
      </div>
      <DragOverlay>{dragged && <CardBody offer={dragged} className="shadow-lg" />}</DragOverlay>
    </DndContext>
  )
}

type OnOpen = ((id: number) => void) | undefined

function Column({
  status,
  offers,
  onOpen,
}: {
  status: OfferStatus
  offers: OfferRead[]
  onOpen: OnOpen
}) {
  const { t } = useTranslation()
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const label = t(`status.${status}`)

  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      style={{ '--stage': STATUS_COLOR[status] } as CSSProperties}
      className={cn(
        'flex min-h-40 w-64 shrink-0 snap-start flex-col gap-2.5 rounded-2xl bg-muted/60 p-2.5 ring-2 ring-transparent transition lg:w-auto lg:min-w-0',
        isOver && 'bg-muted ring-(--stage)/40',
      )}
    >
      <h2 className="flex items-center gap-2 px-1.5 pt-1 pb-0.5 text-sm font-medium text-ink">
        <span className="size-2 shrink-0 rounded-full bg-(--stage)" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <CountBadge count={offers.length} />
      </h2>
      {offers.map((offer) => (
        <Card key={offer.id} offer={offer} onOpen={onOpen} />
      ))}
      {offers.length === 0 && (
        <p className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-input px-3 py-6 text-center text-xs text-muted-foreground">
          {t('board.dropHere')}
        </p>
      )}
    </section>
  )
}

function CountBadge({ count }: { count: number }) {
  return (
    <span className="min-w-6 rounded-full bg-card px-2 py-0.5 text-center text-xs font-medium text-stone tabular-nums">
      {count}
    </span>
  )
}

function Card({ offer, onOpen }: { offer: OfferRead; onOpen: OnOpen }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: offer.id })

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={() => onOpen?.(offer.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !isDragging) onOpen?.(offer.id)
        else listeners?.onKeyDown?.(e)
      }}
      className="touch-manipulation rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <CardBody offer={offer} className={cn(isDragging && 'opacity-40')} />
    </div>
  )
}

function CardBody({ offer, className }: { offer: OfferRead; className?: string }) {
  const { t } = useTranslation()

  return (
    <article
      style={{ '--stage': STATUS_COLOR[offer.status] } as CSSProperties}
      className={cn(
        'cursor-grab rounded-xl border border-l-4 border-hairline border-l-(--stage) bg-card p-3 text-sm break-words shadow-soft transition-shadow hover:shadow-float active:cursor-grabbing',
        className,
      )}
    >
      <p className="font-medium text-ink">{offer.title}</p>
      <p className="mt-0.5 text-muted-foreground">{offer.company_name}</p>
      {(offer.work_mode || offer.salary_text) && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {offer.work_mode && (
            <span className="flex items-center gap-1">
              <MapPin className="size-3" aria-hidden />
              {t(`workMode.${offer.work_mode}`)}
            </span>
          )}
          {offer.salary_text && (
            <span className="flex items-center gap-1">
              <Banknote className="size-3" aria-hidden />
              {offer.salary_text}
            </span>
          )}
        </div>
      )}
    </article>
  )
}
