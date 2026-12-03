import { startTransition, ViewTransition, useCallback, useEffect, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react'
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

  return (
    <ViewTransition default="none" exit="dialog-exit">
      <div className={styles.backdrop} onMouseDown={handleBackdropMouseDown} onClickCapture={handleCloseClickCapture}>
        <section
          className={cx(styles.panel, styles[variant], className)}
          role={role}
          aria-modal="true"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          onMouseDown={(event) => event.stopPropagation()}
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
