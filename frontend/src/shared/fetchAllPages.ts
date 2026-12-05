import type { Page } from '../api/contracts'

export type ApiRequester = <T>(path: string, options?: RequestInit) => Promise<T>

export async function fetchAllPages<T>(
  request: ApiRequester,
  getPagePath: (page: number, pageSize: number) => string,
  pageSize = 100,
): Promise<T[]> {
  const firstPage = await request<Page<T>>(getPagePath(0, pageSize))
  if (firstPage.totalPages <= 1) return firstPage.content

  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.totalPages - 1 }, (_, index) =>
      request<Page<T>>(getPagePath(index + 1, pageSize)),
    ),
  )

  return [firstPage, ...remainingPages].flatMap((page) => page.content)
}
