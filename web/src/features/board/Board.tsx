import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { useState } from 'react'
import { type OfferRead, type OfferStatus, useMoveOffer, useOffers } from '@/api/hooks'
import { cn } from '@/lib/utils'
import { groupByStatus } from '@/lib/board'
import { STATUS_LABELS } from '@/lib/status'

const ACTIVE: OfferStatus[] = ['saved', 'applied', 'hr_interview', 'tech_interview', 'offer']
const FINISHED: OfferStatus[] = ['rejected', 'withdrawn']
const activationConstraint = { delay: 200, tolerance: 5 }

export function Board({ onOpenOffer }: { onOpenOffer?: (id: number) => void }) {
  const offers = useOffers()
  const moveOffer = useMoveOffer()
  const [dragged, setDragged] = useState<OfferRead | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint }),
    useSensor(TouchSensor, { activationConstraint }),
  )

  if (offers.isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Ładowanie…
      </p>
    )
  }
  if (offers.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Nie udało się wczytać ofert
      </p>
    )
  }

  const groups = groupByStatus(offers.data)
  const finishedCount = FINISHED.reduce((n, s) => n + groups[s].length, 0)

  function onDragStart({ active }: DragStartEvent) {
    setDragged(offers.data?.find((o) => o.id === active.id) ?? null)
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setDragged(null)
    if (!over) return
    const offer = offers.data?.find((o) => o.id === Number(active.id))
    const to = over.id as OfferStatus
    if (!offer || offer.status === to) return
    moveOffer.mutate({ id: offer.id, status: to })
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragged(null)}
    >
      <div className="grid gap-6">
        <div className="flex gap-4 overflow-x-auto pb-2">
          {ACTIVE.map((status) => (
            <Column key={status} status={status} offers={groups[status]} onOpen={onOpenOffer} />
          ))}
        </div>
        <details className="group rounded-2xl border border-hairline">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-ink">
            Zakończone ({finishedCount})
          </summary>
          <div className="flex gap-4 overflow-x-auto px-4 pb-4">
            {FINISHED.map((status) => (
              <Column key={status} status={status} offers={groups[status]} onOpen={onOpenOffer} />
            ))}
          </div>
        </details>
      </div>
      <DragOverlay>{dragged && <CardBody offer={dragged} className="shadow-lg" />}</DragOverlay>
    </DndContext>
  )
}

type OnOpen = ((id: number) => void) | undefined

function Column({ status, offers, onOpen }: { status: OfferStatus; offers: OfferRead[]; onOpen: OnOpen }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const label = STATUS_LABELS[status]

  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      className={cn(
        'flex w-64 shrink-0 flex-col gap-3 rounded-2xl bg-muted/40 p-3 transition-colors',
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
      onKeyDown={(e) => e.key === 'Enter' && onOpen?.(offer.id)}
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
        'cursor-grab rounded-xl border border-hairline bg-card p-3 text-sm active:cursor-grabbing',
        className,
      )}
    >
      <p className="font-medium text-ink">{offer.title}</p>
      <p className="mt-1 text-muted-foreground">{offer.company_name}</p>
    </article>
  )
}
