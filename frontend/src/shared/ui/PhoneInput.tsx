import { useLayoutEffect, useRef, useState, type InputHTMLAttributes } from 'react'
import { formatBrazilianPhone, phoneDigits } from '../phone'

interface PhoneInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: string
  onChange: (value: string) => void
}

export function PhoneInput({ value, onChange, placeholder = '(31) 99999-9999', ...props }: PhoneInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const pendingCaret = useRef<number | null>(null)
  const [focused, setFocused] = useState(false)
  const formattedValue = formatBrazilianPhone(value)

  useLayoutEffect(() => {
    const input = inputRef.current
    if (focused && input && pendingCaret.current !== null) {
      const digitsBeforeCaret = pendingCaret.current
      let position = 0
      let seen = 0
      while (position < formattedValue.length && seen < digitsBeforeCaret) {
        if (/\d/.test(formattedValue[position])) seen += 1
        position += 1
      }
      input.setSelectionRange(position, position)
      pendingCaret.current = null
    }
  }, [focused, formattedValue])

  return <input
    {...props}
    ref={inputRef}
    type="tel"
    inputMode="numeric"
    autoComplete={props.autoComplete ?? 'tel-national'}
    placeholder={placeholder}
    maxLength={15}
    pattern="(\\(\\d{2}\\) \\d{4}-\\d{4}|\\(\\d{2}\\) \\d{5}-\\d{4})?"
    value={formattedValue}
    onFocus={() => setFocused(true)}
    onBlur={() => setFocused(false)}
    onChange={(event) => {
      const input = event.currentTarget
      const digitsBeforeCaret = phoneDigits(input.value.slice(0, input.selectionStart ?? input.value.length)).length
      pendingCaret.current = digitsBeforeCaret
      onChange(phoneDigits(input.value))
    }}
  />
}
