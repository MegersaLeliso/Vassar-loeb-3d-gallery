import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'

interface Props {
  label: string
  className: string
  onClose: () => void
  onKeyDown?: (event: KeyboardEvent) => void
  children: ReactNode
}

/** A full-screen layer over the room. Escape closes it, and focus goes back to whatever opened it. */
export function ModalDialog({ label, className, onClose, onKeyDown, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const el = dialog.current!
    const opener = document.activeElement as HTMLElement | null
    el.showModal()
    return () => {
      el.close()
      opener?.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      className={className}
      aria-label={label}
      onKeyDown={(event) => {
        // The room behind has its own arrow and Escape keys.
        event.stopPropagation()
        onKeyDown?.(event)
      }}
      // Nor should a touch here count as a swipe on the hall.
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      // Browsers may close a dialog without asking when Escape is pressed again.
      onClose={() => {
        if (!dialog.current?.open) onClose()
      }}
    >
      {children}
    </dialog>
  )
}
