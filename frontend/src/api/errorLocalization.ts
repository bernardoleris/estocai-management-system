const localizedMessages: Record<string, string> = {
  INVALID_CREDENTIALS: 'Usuário/e-mail ou senha inválidos.',
  SALE_ALREADY_CANCELED: 'Esta venda já foi cancelada.',
  SALE_NOT_COMPLETED: 'Somente vendas concluídas podem ser canceladas.',
  SALE_NOT_DISCARDABLE: 'Somente rascunhos pendentes podem ser descartados.',
  DRAFT_HAS_STOCK_MOVEMENT: 'Este rascunho possui movimentação de estoque e não pode ser descartado.',
  SALE_STOCK_MOVEMENT_MISSING: 'Não foi possível cancelar a venda porque sua movimentação de estoque não foi encontrada.',
  MOVEMENT_ALREADY_REVERSED: 'Esta movimentação já possui um estorno. Atualize o histórico para conferir.',
  MOVEMENT_NOT_REVERSIBLE: 'Movimentações geradas por venda devem ser desfeitas pelo cancelamento da venda.',
  INTERNAL_ERROR: 'Ocorreu um erro inesperado. Tente novamente; se o problema continuar, contate o suporte.',
  VALIDATION_FAILED: 'Confira os dados informados e tente novamente.',
}

export function localizeApiError(code: string | undefined, status: number): string {
  if (code && localizedMessages[code]) return localizedMessages[code]
  if (status === 0) return 'Não foi possível conectar ao servidor. Tente novamente.'
  if (status === 401) return 'Sua sessão expirou ou os dados de acesso são inválidos. Entre novamente.'
  if (status === 403) return 'Você não tem permissão para realizar esta ação.'
  if (status === 404) return 'O registro solicitado não foi encontrado ou não está mais disponível.'
  if (status === 409) return 'O registro foi alterado ou esta ação não é mais permitida. Atualize e tente novamente.'
  if (status === 422) return 'Não foi possível concluir a operação. Confira os dados e tente novamente.'
  if (status >= 500) return localizedMessages.INTERNAL_ERROR
  return 'Não foi possível processar sua solicitação. Confira os dados e tente novamente.'
}
