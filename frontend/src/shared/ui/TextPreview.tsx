import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import styles from './TextPreview.module.css'

interface TextPreviewProps {
  text: string | null | undefined
  lines?: number
  className?: string
  as?: 'div' | 'p'
  variant?: 'preview' | 'full'
  emptyText?: string
}

export function TextPreview({ text, lines = 2, className, as: Content = 'div', variant = 'preview', emptyText = '—' }: TextPreviewProps) {
  const contentRef = useRef<HTMLElement | null>(null)
  const id = `text-preview-${useId().replaceAll(':', '')}`
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)
  const content = text?.trim() ?? ''

  useEffect(() => {
    const element = contentRef.current
    if (!element || variant === 'full') return

    if (expanded) return
    const measure = () => setOverflows(element.scrollHeight > element.clientHeight + 1)

    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [content, expanded, lines, variant])

  const contentStyle = { '--preview-lines': lines } as CSSProperties
  const contentClass = [styles.content, variant === 'full' ? styles.full : undefined, expanded ? styles.expanded : undefined].filter(Boolean).join(' ')
  const contentProps = { id, className: contentClass, style: contentStyle }
  const contentNode = Content === 'p'
    ? <p {...contentProps} ref={(element) => { contentRef.current = element }}>{content || emptyText}</p>
    : <div {...contentProps} ref={(element) => { contentRef.current = element }}>{content || emptyText}</div>

  return (
    <div className={[styles.preview, className].filter(Boolean).join(' ')}>
      {contentNode}
      {variant === 'preview' && overflows && <button className={styles.toggle} type="button" aria-controls={id} aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
        {expanded ? 'Mostrar menos' : 'Ver texto completo'}
      </button>}
    </div>
  )
}
