import type * as React from 'react'
import { CalendarController } from '@fullcalendar/react'
import { EventCalendarNextIcon, EventCalendarPrevIcon } from '@/components/event-calendar-icons'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

export interface EventCalendarToolbarProps {
  className?: string
  controller: CalendarController
  availableViews: string[]
  /** Extra controls, shown just before the view tabs. */
  children?: React.ReactNode
  /** A line under the title. */
  subtitle?: string
  addButton?: {
    isPrimary?: boolean
    text?: string
    hint?: string
    click?: (ev: MouseEvent) => void
  }
}

export function EventCalendarToolbar({
  className,
  controller,
  availableViews,
  children,
  subtitle,
  addButton,
}: EventCalendarToolbarProps) {
  const buttons = controller.getButtonState()

  return (
    <div className={cn('flex items-center justify-between flex-wrap gap-2', className)}>
      <div className="flex items-center shrink-0 gap-3">
        {addButton && (
          <Button
            onClick={addButton.click as any}
            aria-label={addButton.hint}
          >{addButton.text}</Button>
        )}
        <Button
          onClick={() => controller.today()}
          aria-label={buttons.today.hint}
          variant="outline"
          size="sm"
        >{buttons.today.text}</Button>
        <PrevNext
          prev={{ onClick: () => controller.prev(), disabled: buttons.prev.isDisabled, 'aria-label': buttons.prev.hint }}
          next={{ onClick: () => controller.next(), disabled: buttons.next.isDisabled, 'aria-label': buttons.next.hint }}
        />
        <ToolbarTitle title={controller.view?.title} line={subtitle} />
      </div>
      <div className="flex items-center gap-2">
      {children}
      <Tabs value={controller.view?.type ?? availableViews[0]}>
        <TabsList>
          {availableViews.map((availableView) => (
            <TabsTrigger
              key={availableView}
              value={availableView}
              onClick={() => controller.changeView(availableView)}
              aria-label={buttons[availableView]?.hint}
            >{buttons[availableView]?.text?.charAt(0).toUpperCase()}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      </div>
    </div>
  )
}

type PairButton = Pick<React.ComponentProps<'button'>, 'onClick' | 'disabled' | 'aria-label'>

/** The previous / next arrows, joined into one segmented pair. */
export function PrevNext({ prev, next }: { prev: PairButton; next: PairButton }) {
  return (
    <div className="flex items-center">
      <Button {...prev} variant="outline" size="icon-sm" className="rounded-r-none"><EventCalendarPrevIcon /></Button>
      <Button {...next} variant="outline" size="icon-sm" className="rounded-l-none border-l-0"><EventCalendarNextIcon /></Button>
    </div>
  )
}

/** A toolbar's date title with the principal and import line under it; `live` makes the title a heading read out when it changes. */
export function ToolbarTitle({ title, line, live }: { title?: string; line?: string; live?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col">
      {title && (live
        ? <h2 className="text-base font-medium" aria-live="polite">{title}</h2>
        : <div className="text-base font-medium">{title}</div>)}
      {line && <p className="truncate font-mono text-xs text-muted-foreground">{line}</p>}
    </div>
  )
}
