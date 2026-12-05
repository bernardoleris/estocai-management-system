import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../api/http'
import type { ApiRequester } from './fetchAllPages'

interface ResourceResult<T> {
  key: string
  data?: T
  error: string
}

export function useApiResource<T>(
  request: ApiRequester,
  path: string,
  scopeKey: string | number | undefined,
  fallbackMessage: string,
) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<ResourceResult<T> | null>(null)
  const resourceKey = JSON.stringify([scopeKey ?? null, path, revision])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    request<T>(path, { signal: controller.signal }).then((data) => {
      if (active) setResult({ key: resourceKey, data, error: '' })
    }).catch((reason: unknown) => {
      if (!active) return
      const error = reason instanceof ApiError ? reason.message : fallbackMessage
      setResult({ key: resourceKey, error })
    })

    return () => {
      active = false
      controller.abort()
    }
  }, [fallbackMessage, path, request, resourceKey])

  const refresh = useCallback(() => setRevision((current) => current + 1), [])
  const matchesCurrentRequest = result?.key === resourceKey

  return {
    data: matchesCurrentRequest ? result.data ?? null : null,
    error: matchesCurrentRequest ? result.error : '',
    loading: !matchesCurrentRequest,
    refresh,
  }
}
