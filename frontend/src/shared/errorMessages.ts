import { ApiError } from '../api/http'

const localizedErrors: Record<string, string> = {
  CLIENT_HAS_SALES: 'Este cliente possui vendas vinculadas e não pode ser excluído. Desative o cadastro para preservar o histórico.',
  CLIENT_DATA_INTEGRITY_CONFLICT: 'Não foi possível excluir este cliente por uma inconsistência nos vínculos. Atualize a lista e tente novamente.',
  SUPPLIER_HAS_MOVEMENT_HISTORY: 'Este fornecedor possui movimentações de estoque vinculadas e não pode ser excluído. Desative o cadastro para preservar o histórico.',
  SUPPLIER_DATA_INTEGRITY_CONFLICT: 'Não foi possível excluir este fornecedor por uma inconsistência nos vínculos. Atualize a lista e tente novamente.',
  PRODUCT_HAS_SALES: 'Este produto possui vendas vinculadas e não pode ser excluído. Desative o produto para preservar o histórico.',
  PRODUCT_HAS_STOCK_MOVEMENTS: 'Este produto possui movimentações de estoque vinculadas e não pode ser excluído. Desative o produto para preservar o histórico.',
  PRODUCT_HAS_ALERTS: 'Este produto possui alertas vinculados e não pode ser excluído. Desative o produto para preservar os registros.',
  PRODUCT_DATA_INTEGRITY_CONFLICT: 'Não foi possível excluir este produto por uma inconsistência nos vínculos. Atualize a lista e tente novamente.',
  CATEGORY_HAS_PRODUCTS: 'Esta categoria possui produtos vinculados. Reclassifique esses produtos antes de excluí-la.',
  CATEGORY_DATA_INTEGRITY_CONFLICT: 'Não foi possível excluir esta categoria por uma inconsistência nos vínculos. Atualize a lista e tente novamente.',
  BRAND_HAS_PRODUCTS: 'Esta marca possui produtos vinculados. Altere a marca desses produtos antes de excluí-la.',
  BRAND_DATA_INTEGRITY_CONFLICT: 'Não foi possível excluir esta marca por uma inconsistência nos vínculos. Atualize a lista e tente novamente.',
  DATA_INTEGRITY_CONFLICT: 'Não foi possível concluir a exclusão porque existem vínculos que precisam ser preservados. Atualize a lista e tente novamente.',
  RESOURCE_CONFLICT: 'Não foi possível excluir este registro porque existem vínculos que precisam ser preservados. Atualize a lista e tente novamente.',
  INTERNAL_ERROR: 'Ocorreu um erro inesperado ao excluir. Tente novamente; se o problema continuar, contate o suporte.',
}

export function localizeDeleteError(reason: unknown, fallback: string): string {
  if (reason instanceof ApiError) {
    if (reason.code && localizedErrors[reason.code]) return localizedErrors[reason.code]
    if (reason.status === 409) return localizedErrors.RESOURCE_CONFLICT
    if (reason.status >= 500) return localizedErrors.INTERNAL_ERROR
  }
  return fallback
}
