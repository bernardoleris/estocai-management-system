import { startTransition, ViewTransition, useCallback, useEffect, useRef, type HTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import styles from './Dialog.module.css'

type DialogRole = 'dialog' | 'alertdialog'
type DialogVariant = 'default' | 'details' | 'confirmation'

interface DialogProps {
  labelledBy: string
  describedBy?: string
  children: ReactNode
  onClose: () => void
  role?: DialogRole
  variant?: DialogVariant
  className?: string
  closeOnBackdrop?: boolean
  closeOnEscape?: boolean
}

interface DialogPartProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode
}

function cx(...classNames: Array<string | undefined>) {
  return classNames.filter(Boolean).join(' ')
}

export function Dialog({
  labelledBy,
  describedBy,
  children,
  onClose,
  role = 'dialog',
  variant = 'default',
  className,
  closeOnBackdrop = true,
  closeOnEscape = true,
}: DialogProps) {
  const requestClose = useCallback(() => startTransition(() => onClose()), [onClose])
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const panel = panelRef.current
    if (!panel) return
    const canUseVirtualKeyboard = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    const initialTarget = canUseVirtualKeyboard
      ? panel.querySelector<HTMLElement>('.movement-product-select')
        ?? panel.querySelector<HTMLElement>('input:not([type="hidden"]):not(:disabled)')
        ?? panel.querySelector<HTMLElement>('.themed-select-trigger:not(:disabled)')
        ?? panel.querySelector<HTMLElement>('select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href]')
      : panel
    ;(initialTarget ?? panel).focus()

    return () => {
      if (previouslyFocused?.isConnected) window.requestAnimationFrame(() => previouslyFocused.focus())
    }
  }, [])

  useEffect(() => {
    if (!closeOnEscape) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [closeOnEscape, requestClose])

  function handleBackdropMouseDown(event: MouseEvent<HTMLDivElement>) {
    if (closeOnBackdrop && event.target === event.currentTarget) requestClose()
  }

  function handleCloseClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element)) return
    const closeButton = event.target.closest('button')
    if (!closeButton || !event.currentTarget.contains(closeButton)) return
    if (closeButton instanceof HTMLButtonElement && closeButton.disabled) return
    const accessibleLabel = closeButton.getAttribute('aria-label')?.trim().toLocaleLowerCase('pt-BR') ?? ''
    const visibleLabel = closeButton.textContent?.trim().toLocaleLowerCase('pt-BR') ?? ''
    const closesDialog = closeButton.hasAttribute('data-dialog-close') || accessibleLabel.startsWith('fechar') || ['cancelar', 'fechar', 'voltar', 'continuar conectado'].includes(visibleLabel)
    if (!closesDialog) return
    event.preventDefault()
    event.stopPropagation()
    requestClose()
  }

  function containTabFocus(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== 'Tab') return
    const panel = panelRef.current
    if (!panel) return
    const focusable = Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')).filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0 && element.getAttribute('aria-hidden') !== 'true')
    if (!focusable.length) { event.preventDefault(); panel.focus(); return }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = document.activeElement
    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault()
      event.stopPropagation()
      last.focus()
    } else if (!event.shiftKey && (active === last || active === panel)) {
      event.preventDefault()
      event.stopPropagation()
      first.focus()
    }
  }

  return (
    <ViewTransition default="none" exit="dialog-exit">
      <div className={styles.backdrop} onMouseDown={handleBackdropMouseDown} onClickCapture={handleCloseClickCapture}>
        <section
          ref={panelRef}
          className={cx(styles.panel, styles[variant], className)}
          tabIndex={-1}
          role={role}
          aria-modal="true"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          onMouseDown={(event) => event.stopPropagation()}
          onKeyDown={containTabFocus}
        >
          {children}
        </section>
      </div>
    </ViewTransition>
  )
}

export function DialogHeader({ className, children, ...props }: DialogPartProps) {
  return <header className={cx(styles.header, className)} {...props}>{children}</header>
}

export function DialogFooter({ className, children, ...props }: DialogPartProps) {
  return <footer className={cx(styles.footer, className)} {...props}>{children}</footer>
}

export function DialogConfirmationIcon({ className, children, ...props }: DialogPartProps) {
  return <span className={cx(styles.confirmationIcon, className)} aria-hidden="true" {...props}>{children}</span>
}
