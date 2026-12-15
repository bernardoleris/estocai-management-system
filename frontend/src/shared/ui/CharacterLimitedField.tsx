import { useId, useState, type ChangeEvent, type InputHTMLAttributes } from 'react'
import { characterCount, shouldShowCharacterCount, type CharacterCountMode } from '../characterField'
import styles from './CharacterLimitedField.module.css'

type CommonProps = {
  id?: string
  label: string
  value: string
  onChange: (value: string) => void
  maxLength: number
  helperText?: string
  error?: string
  className?: string
  required?: boolean
  disabled?: boolean
  placeholder?: string
  name?: string
  countMode?: CharacterCountMode
}

type InputProps = CommonProps & {
  as: 'input'
  type?: InputHTMLAttributes<HTMLInputElement>['type']
  autoComplete?: string
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode']
  rows?: never
}

type TextareaProps = CommonProps & {
  as?: 'textarea'
  rows?: number
  type?: never
  autoComplete?: never
  inputMode?: never
}

export type CharacterLimitedFieldProps = InputProps | TextareaProps

export function CharacterLimitedField(props: CharacterLimitedFieldProps) {
  const generatedId = useId().replaceAll(':', '')
  const id = props.id ?? `limited-field-${generatedId}`
  const helperId = `${id}-help`
  const countId = `${id}-count`
  const errorId = `${id}-error`
  const [focused, setFocused] = useState(false)
  const countMode = props.countMode ?? (props.as === 'input' ? 'near-limit-or-focus' : 'focus-or-value')
  const currentCount = characterCount(props.value)
  const showCount = shouldShowCharacterCount(props.value, props.maxLength, focused, countMode)
  const describedBy = [props.helperText !== '' ? helperId : undefined, countId, props.error ? errorId : undefined].filter(Boolean).join(' ')
  const helperText = props.helperText
    ? `${props.helperText} · Até ${props.maxLength} caracteres.`
    : `Até ${props.maxLength} caracteres.`

  function handleChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    props.onChange(event.currentTarget.value)
  }

  const controlProps = {
    id,
    name: props.name,
    maxLength: props.maxLength,
    required: props.required,
    disabled: props.disabled,
    placeholder: props.placeholder,
    value: props.value,
    onChange: handleChange,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    'aria-describedby': describedBy,
    'aria-invalid': props.error ? true : undefined,
    className: styles.control,
  }

  return (
    <div className={[styles.field, props.className].filter(Boolean).join(' ')}>
      <label className={styles.label} htmlFor={id}>{props.label}</label>
      {props.as === 'input'
        ? <input {...controlProps} type={props.type ?? 'text'} autoComplete={props.autoComplete} inputMode={props.inputMode} />
        : <textarea {...controlProps} rows={props.rows ?? 3} />}
      <div className={styles.meta}>
        {props.helperText !== '' && <small id={helperId} className={styles.helper}>{helperText}</small>}
        <small id={countId} className={styles.counter} data-visible={showCount || undefined} aria-hidden={!showCount}>
          {currentCount}/{props.maxLength} caracteres
        </small>
      </div>
      {props.error && <small id={errorId} className={styles.error}>{props.error}</small>}
    </div>
  )
}
