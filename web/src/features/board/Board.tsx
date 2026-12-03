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
import { useState } from 'react'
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
import { FINISHED_STATUSES } from '@/lib/status'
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
        <div className="relative">
          <details
            open={finishedOpen || dragged !== null}
            onToggle={(e) => dragged === null && setFinishedOpen(e.currentTarget.open)}
            className="group rounded-2xl border border-hairline"
          >
            <summary className="cursor-pointer py-3 pr-44 pl-4 text-sm font-medium text-ink">
              {t('board.finished', { count: finishedCount })}
            </summary>
            <div className={cn(columnsRow, snap, 'scroll-px-4 px-4 pb-4')}>
              {FINISHED_STATUSES.map((status) => (
                <Column key={status} status={status} offers={groups[status]} onOpen={onOpenOffer} />
              ))}
            </div>
          </details>
          {/* Outside <summary>, so clicking it does not toggle the section. */}
          <Button
            variant="outline"
            size="sm"
            className="absolute top-2 right-3"
            disabled={finishedCount === 0 || archiveFinished.isPending}
            onClick={() =>
              archiveFinished.mutate(undefined, {
                onSuccess: ({ archived }) =>
                  toast.success(t('board.archivedCount', { count: archived })),
                onError: () => toast.error(t('board.archiveAllFailed')),
              })
            }
          >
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
      className={cn(
        'flex w-64 shrink-0 snap-start flex-col lg:w-auto lg:min-w-0 gap-3 rounded-2xl bg-muted/40 p-3 transition-colors',
        isOver && 'bg-muted',
      )}
    >
      <h2 className="flex items-baseline justify-between px-1 text-sm font-medium text-ink">
        {label}
        <span className="text-xs text-muted-foreground">{offers.length}</span>
      </h2>
      {offers.map((offer) => (
        <Card key={offer.id} offer={offer} onOpen={onOpen} />
      ))}
    </section>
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
  return (
    <article
      className={cn(
        'cursor-grab rounded-xl border border-hairline bg-card p-3 text-sm break-words active:cursor-grabbing',
        className,
      )}
    >
      <p className="font-medium text-ink">{offer.title}</p>
      <p className="mt-1 text-muted-foreground">{offer.company_name}</p>
    </article>
  )
}
