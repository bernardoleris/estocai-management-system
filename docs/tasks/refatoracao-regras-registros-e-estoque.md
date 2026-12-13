# Refatoração das regras de registros e estoque

## Contexto e resultado esperado

Alinhar exclusão, desativação, cancelamento e estorno com os vínculos e o histórico operacional do Estocaí. Preservar vendas concluídas e movimentos aplicados, impedir alterações que apaguem rastreabilidade, permitir remoção de cadastros sem uso e manter as operações tenant-scoped e transacionais.

Escopo: fornecedores, clientes, produtos e cadastros de referência; regras de alerta; autorização de operações destrutivas; cancelamento de venda e estorno de movimento de estoque. Não inclui reembolso financeiro, emissão/cancelamento fiscal ou exclusão em lote.

## Estado atual observado

- `ProductServices.delete` já bloqueia exclusão quando há itens de venda, itens de movimento ou alertas. Categorias e marcas já possuem operações de exclusão; confirmar e cobrir os vínculos com produtos durante sua task.
- `SupplierServices` oferece ativação/desativação, mas não exclusão. `Product.supplier` e `StockMovement.supplier` são relacionamentos opcionais.
- `Client` armazena seus próprios dados comerciais e status; `user_id` foi removido pela migration V12. Vendas continuam referenciando `Client`, inclusive quando inativo.
- Alertas são desativados por `AlertServices.delete`; notificações existentes têm registros próprios. A tela mostra “Ativas” e “Todas”, mas não disponibiliza reativação.
- `SaleServices.cancel` restaura estoque, remove o movimento de venda e marca a venda cancelada; `SaleServices.delete` pode apagar vendas. `SaleItemServices` também permite editar/remover itens, inclusive de vendas concluídas.
- `StockMovementServices.delete` reverte e apaga um movimento aplicado. A reversão de ajuste usa `quantityBefore`, podendo desfazer efeitos posteriores. Um caminho alternativo de restauração em `SaleServices` atualiza estoque diretamente quando não encontra o movimento relacionado.
- `SecurityConfig` autoriza rotas inteiras por papel. Operadores alcançam algumas rotas de exclusão/cancelamento dentro de `/products/**`, `/sales/**`, `/clients/**` e `/stock-movements/**`.

## Regras-alvo recomendadas

| Registro/operação | Regra recomendada |
| --- | --- |
| Fornecedor | Exclusão definitiva sem histórico de movimentos; antes da confirmação, informar que os produtos associados ficarão sem fornecedor. Desvincular `Product.supplier` e excluir na mesma transação. Com histórico, bloquear exclusão e permitir desativação. |
| Cliente | Separar cadastro comercial de `UserEntity`. Exclusão definitiva se não houver vendas, tratando referências dependentes explicitamente na mesma operação; com vendas, desativar e preservar referências/histórico. |
| Produto | Exclusão definitiva somente sem vendas, movimentos ou alertas vinculados; com histórico, desativar. Não apagar dados relacionados em cascata. |
| Categoria e marca | Podem ser editadas, desativadas ou excluídas somente quando nenhum produto estiver vinculado. Se houver vínculos, primeiro reclassificar os produtos; preservar os produtos e seu histórico. Registros desativados podem ser reativados enquanto continuarem sem vínculos. |
| Regra de alerta | Desativar/reativar reversivelmente ou excluir a regra em definitivo; conservar notificações e status de leitura já registrados mesmo após a exclusão. Exclusão definitiva é OWNER/ADMIN. |
| Venda pendente | Pode ser editada; o operador pode cancelar os próprios rascunhos. Não movimentou estoque. |
| Venda concluída | Cancelar com motivo, ator e instante; conservar venda e movimento original e lançar movimento compensatório. Proibir edição/exclusão física depois da conclusão. |
| Movimento aplicado | Estornar com motivo, ator e instante; conservar movimento original e criar compensação vinculada. Proibir exclusão física. |

## Backlog

### Task 01 — Aprovar matriz de regras e permissões

- **Objetivo:** fechar as decisões de produto antes de alterar contratos, schema ou comportamento existente.
- **Alterações técnicas:** registrar a decisão aprovada nesta seção e atualizar as tasks dependentes. Nenhuma mudança de código nesta task.
- **Banco de dados:** nenhum.
- **Backend:** confirmar as regras por entidade, papel e estado do registro.
- **Frontend:** definir as ações e mensagens correspondentes; sem implementação nesta task.
- **Dependências:** nenhuma.
- **Critérios de aceite:** todas as decisões estão registradas na matriz e nas tasks dependentes.
- **Status:** Concluída.

**Decisões aprovadas:**

1. **Cliente separado de `UserEntity`: aprovado.** O cadastro comercial e seu status serão próprios de `Client`; conta de acesso permanece em `UserEntity`/`Administrator`.
2. **Fornecedor com produtos associados: aprovado.** Permitir exclusão se não houver histórico em `StockMovement`; antes da confirmação, explicar que os produtos vinculados ficarão sem fornecedor. Limpar `Product.supplier` e excluir o fornecedor atomicamente. Histórico de movimentação continua bloqueando a exclusão.
3. **Alertas: aprovado e atualizado.** Preservar regras desativadas em “Todas”, permitir reativação e conservar notificações/leitura. OWNER/ADMIN também pode excluir regras definitivamente; notificações geradas e leituras permanecem desvinculadas da regra. Ao reativar, reavaliar a condição e emitir a notificação correspondente se ela estiver disparada, sem duplicar operações concorrentes.
4. **Permissões: aprovado.** OWNER/ADMIN podem excluir cadastros elegíveis, cancelar vendas concluídas e estornar movimentos. OPERATOR não pode cancelar venda concluída nem estornar movimento; pode cancelar seus próprios rascunhos e desativar seus próprios alertas. A titularidade deve ser verificada no servidor.
5. **Cancelamento de venda: aprovado.** Exigir motivo não vazio, registrar ator autenticado e timestamp do servidor, preservar venda e movimento originais; venda cancelada fica imutável e não pode ser cancelada novamente.
6. **Venda concluída: aprovado.** Proibir alteração/remoção da venda e de seus itens. Corrigir erro por cancelamento compensatório da venda e, quando necessário, criação de nova venda.
7. **Cliente: aprovado.** Permitir exclusão definitiva quando não houver vendas; com vendas, permitir desativação preservando histórico. Se houver endereço exclusivo, removê-lo junto com o cliente na mesma transação.
8. **Categorias e marcas: aprovado.** Categorias e marcas podem ser editadas. Permitir desativação ou exclusão definitiva somente quando não houver produtos vinculados; bloquear ambas enquanto houver vínculos. Produtos existentes podem ser editados para trocar categoria ou marca, sem apagar o produto nem seu histórico. Uma classificação desativada poderá ser reativada se continuar sem vínculos.

### Task 02 — Separar cadastro de cliente da identidade de conta

- **Objetivo:** representar clientes como cadastros comerciais independentes de contas de acesso e separar seus status.
- **Alterações técnicas:** alterar `model/Client.java`, `services/ClientServices.java`, `data/dto/request/ClientRequestDTO.java`, `data/dto/response/ClientResponseDTO.java`, `controllers/api/ClientApi.java` se necessário; atualizar `SaleServices.findClient`, repositórios, mapeamento e referências frontend. Manter `UserEntity`/`Administrator` como fluxo de conta.
- **Banco de dados:** Flyway migration para copiar `first_name`, `last_name`, `email`, `phone` e status comercial de `tb_user` para `client`; criar unicidade `(company_id, email)` e, após o backfill, remover `client.user_id` e suas constraints. Preservar registros de `tb_user`, que podem continuar vinculados a contas/membros. `client.active` recebe o valor anterior sem perda.
- **Backend:** `ClientServices.create/update/toggleActive` devem gravar diretamente em `Client`; `ClientRepository` e DTOs devem retornar campos planos. Validar e-mail por empresa e documento da forma atual, com constraint de banco para e-mail. Rejeitar associação de cliente inativo ao criar/atualizar venda; manter endpoints de consulta histórica disponíveis para clientes inativos. `/users` deve representar contas com membership, sem incluir clientes comerciais.
- **Frontend:** atualizar `frontend/src/features/clients/ClientsPage.tsx`, `frontend/src/features/sales/components/NewSaleDialog.tsx` e `frontend/src/api/contracts.ts` para o contrato plano e status comercial. Não tratar status de cliente como status de login. Ao retomar rascunho ligado a cliente inativo, mostrar aviso e exigir selecionar cliente ativo ou consumidor não identificado antes de salvar.
- **Dependências:** Task 01 concluída.
- **Critérios de aceite:** dados comerciais existentes são copiados sem perda e `client.user_id` deixa de existir; ativar/desativar cliente não altera conta de administrador; e-mail duplicado dentro da empresa é rejeitado e o mesmo e-mail pode existir em empresas diferentes; cliente inativo não pode ser selecionado nem enviado em criação/alteração de venda; rascunho associado a inativo pode ser corrigido explicitamente; vendas históricas continuam exibindo os dados atuais do cliente inativo; isolamento por empresa permanece.
- **Status:** Concluída.

### Task 03 — Autorizar operações destrutivas por ação

- **Objetivo:** trocar permissões amplas por autorização explícita no servidor para exclusões, cancelamentos, estornos e ciclo de vida de alertas.
- **Alterações técnicas:** revisar `security/SecurityConfig.java`; adicionar verificações reutilizáveis por método/serviço para operações de escrita restritas, mantendo a validação de `CurrentCompany` e `TenantPrincipal`. Revisar as permissões de `ProductController`, `SaleController`, `SaleItemController`, `StockMovementController`, `ClientController`, `SupplierController` e `AlertController`.
- **Banco de dados:** nenhum.
- **Backend:** separar endpoints por matcher HTTP quando aplicável e validar papel também no backend de serviço para não depender de esconder botões. OWNER/ADMIN podem executar exclusões elegíveis, cancelar vendas concluídas e estornar movimentos; OPERATOR pode alterar/cancelar somente os próprios rascunhos pendentes e desativar somente os próprios alertas. Verificar papel, titularidade e associação à empresa no servidor antes da ação; manter atribuição de alerta sob as regras já existentes.
- **Frontend:** ocultar/desabilitar ações conforme `session.role` em `ProductsPage.tsx`, `SalesPage.tsx`, `StockMovementsPage.tsx`, `ClientsPage.tsx`, `SuppliersPage.tsx` e `AlertsPage.tsx`; API continua autoridade final.
- **Dependências:** Task 01; pré-requisito das Tasks 04–08.
- **Critérios de aceite:** matriz de papéis aprovada é aplicada em cada endpoint e serviço; chamadas diretas de papel sem permissão retornam 403; acesso entre empresas retorna não encontrado/negado sem revelar dados; ações de leitura e operação rotineira mantêm acesso previsto; a interface oculta ações incompatíveis com o papel.
- **Status:** Concluída.


### Task 04 — Aplicar exclusão segura em cadastros e vínculos

- **Objetivo:** permitir remoção definitiva apenas quando segura e evitar apagar ou deixar referências históricas inconsistentes.
- **Alterações técnicas:** adicionar exclusão em `SupplierController`, `SupplierApi`, `SupplierServices` e `SupplierRepository`; exclusão em `ClientController`, `ClientApi` e `ClientServices`; revisar `ProductServices.delete`, `CategoryServices.delete`, `BrandServices.delete` e seus repositórios/controllers/APIs. Adicionar ciclo de ativação de categoria/marca e separar consultas de opções ativas para produtos das listagens de gestão.
- **Banco de dados:** migration V13 adiciona `category.active` e `brand.active` com `DEFAULT TRUE`, preservando todos os registros existentes como ativos. Manter FKs restritivas; não usar cascade delete em vendas/movimentos. `StockMovement.supplier` preserva histórico, portanto qualquer referência histórica bloqueia fornecedor.
- **Backend:** fornecedor pode ser apagado se não existir `StockMovement` referenciando-o; limpar `Product.supplier` em lote, na mesma transação, e então apagar o fornecedor. Cliente só pode ser apagado sem vendas; remover também seu endereço exclusivo na mesma transação. Produto só pode ser apagado sem vendas, movimentos ou alertas. Categoria/marca podem ser editadas; desativar, reativar ou excluir somente sem produtos vinculados. Criação/edição de produto aceita somente categoria e marca ativas. Usar locks nos registros de fornecedor, cliente, categoria e marca durante verificação/mutação, com consultas scoped por `CurrentCompany`; referências inconsistentes de outra empresa bloqueiam a operação.
- Consultas de categoria/marca em filtros de leitura usam buscas tenant-scoped sem lock; criação/edição de produto mantém locks pessimistas para serializar vínculo e desativação.
- **Frontend:** atualizar `frontend/src/features/suppliers/SuppliersPage.tsx`, `frontend/src/features/clients/ClientsPage.tsx`, `frontend/src/features/products/ProductsPage.tsx` e `frontend/src/features/catalog-data/CatalogDataPage.tsx`. A confirmação de exclusão do fornecedor informa claramente que produtos vinculados continuarão sem fornecedor. Confirmações de cliente, produto, categoria e marca explicam os vínculos que impedem a exclusão ou desativação. Mostrar status ativo/inativo das classificações e permitir reativação apenas sem vínculos.
- **Dependências:** Tasks 01 e 03; Task 02 para exclusão de cliente.
- **Critérios de aceite:** exclusões são permitidas apenas quando elegíveis; vínculo fornecedor-produto é limpo atomicamente; qualquer falha mantém fornecedor e vínculos intactos; histórico de movimento bloqueia exclusão do fornecedor; cliente com qualquer venda não pode ser removido e seu endereço exclusivo é removido junto ao cadastro elegível; produto com vendas, movimentos ou alertas não pode ser removido; categoria/marca vinculada a produto não pode ser desativada, reativada ou excluída; produto não pode receber categoria/marca inativa; registros legados de classificação migram como ativos; vínculos cruzados de empresa são rejeitados sem alterar dados de outra empresa; UI explica as consequências e bloqueios.
- **Status:** Concluída.

### Task 05 — Completar ciclo de vida dos alertas

- **Objetivo:** distinguir desativação reversível de exclusão definitiva da regra, sem apagar notificações que já foram geradas.
- **Alterações técnicas:** manter `PATCH /alerts/{id}/activate`; mover a desativação reversível para `PATCH /alerts/{id}/deactivate`; usar `DELETE /alerts/{id}` para remover a regra permanentemente. Excluir apenas dentro da empresa ativa e permitir exclusão somente a OWNER/ADMIN; OPERATOR continua podendo desativar apenas regras próprias.
- **Banco de dados:** migration V14 torna `stock_notification.alert_id` nullable e usa `ON DELETE SET NULL`. Assim, notificações e status de leitura permanecem como histórico independente. O DTO de notificação aceita `alertId: null`; nenhum metadado adicional de desativação é necessário.
- **Backend:** reativação reavalia a condição atual do estoque e permanece segura contra chamadas concorrentes duplicadas. Exclusão definitiva serializa com alterações de estoque pelo lock de produto seguido do lock da regra; a FK desvincula notificações existentes sem apagá-las.
- **Frontend:** atualizar `frontend/src/features/alerts/AlertsPage.tsx`; preservar “Ativas” e “Todas”; exibir ações distintas **Desativar**, **Reativar** e **Excluir** conforme status/permissões. A confirmação de exclusão informa que a regra não poderá ser recuperada e que notificações/read status serão preservados sem vínculo com ela.
- **Dependências:** Tasks 01 e 03 (permissões).
- **Critérios de aceite:** desativar conserva regra e histórico; reativar retorna a regra ao fluxo de notificações sem duplicar uma operação concorrente; excluir remove a regra de “Todas”, mantém notificações e leituras com `alertId` nulo, e não permite reativação; operadores não podem excluir; tentativas cross-company são negadas.
- **Status:** Concluída.

### Task 06 — Criar base transacional e auditável de estorno de estoque

- **Objetivo:** representar compensações sem apagar o movimento aplicado e corrigir estornos que sobrescrevem estoque posterior.
- **Alterações técnicas:** rever `model/StockMovement.java`, `model/StockMovementItem.java`, `services/StockMovementServices.java`, `services/InventoryService.java`, repositórios e DTOs. Extrair/reutilizar operação única de compensação vinculada ao movimento original.
- **Banco de dados:** migration Flyway para FK nullable `reverses_movement_id` apontando para `stock_movements`, com unicidade para impedir mais de um estorno por movimento original; persistir referência/auditoria do ator, instante de servidor e motivo obrigatório na compensação (reutilizar `admin`, `date`, `reason` onde semanticamente seguro). Não criar framework genérico de auditoria.
- **Backend:** criar compensação na mesma transação que atualiza estoque; preservar movimento original; bloquear dupla compensação com lock/constraint única; validar estoque não negativo; bloquear produtos em ordem estável para reduzir deadlocks. Estorno de ajuste deve aplicar o delta inverso ao saldo atual, não restaurar `quantityBefore`. Remover caminho de ajuste direto do estoque em `SaleServices.restoreStockIfCompleted`; falhar com segurança quando movimento fonte esperado estiver ausente. Publicar notificações somente após commit pelo fluxo existente.
- **Frontend:** preparar tipos e apresentação da referência ao original, motivo, responsável e data em `StockMovementsPage.tsx` e `frontend/src/api/contracts.ts`; a ação visível de estorno entra na Task 07.
- **Dependências:** Tasks 01 e 03.
- **Critérios de aceite:** movimento original permanece; compensação contém ator/data/motivo e vínculo único; ajuste seguido de outras operações é revertido sem apagar operações posteriores; falha em qualquer item reverte toda a transação; solicitações concorrentes não estornam duas vezes; saldo negativo é rejeitado; evento de notificação ocorre após commit.
- **Status:** Concluída em 2026-12-13.

**Implementação concluída:** migration V15 adiciona referência única `reverses_movement_id` e integridade para movimentos `REVERSAL`. A compensação é criada junto com a alteração de saldo, identifica o movimento original, registra motivo, administrador e timestamp do servidor, e rejeita repetição com HTTP 409. Itens são compensados em ordem crescente de produto; ajustes aplicam o delta inverso ao saldo atual, preservando operações posteriores. A edição de dados do produto agora bloqueia o registro e não altera quantidade; quantidade inicial continua disponível na criação. O fallback de restauração direta em `SaleServices` foi removido e uma venda concluída sem movimento de origem falha com conflito antes de alterar estoque. A interface de movimentações reconhece e apresenta o tipo e a referência de estorno. A migração ainda precisa ser aplicada no banco local/de implantação; a validação de testes fica para a Task 09.

### Task 07 — Cancelar vendas concluídas preservando histórico

- **Objetivo:** tornar cancelamento uma operação compensatória, impedir remoção da venda concluída e exigir justificativa auditável.
- **Alterações técnicas:** rever `Sale`, `SaleServices.cancel/update/delete`, `SaleItemServices.update/delete`, `SaleController`, `SaleApi`, DTOs de request/response e `SaleRepository`. Criar campos explícitos de cancelamento ou DTO de operação dedicado.
- **Banco de dados:** migration Flyway para `canceled_at`, `canceled_by` (FK de `Administrator`) e `cancellation_reason`. Novos cancelamentos preenchem os três campos; os campos permanecem nullable para preservar linhas canceladas antigas sem inventar auditoria retroativa. Manter venda e movimento original; relacionar movimento compensatório à origem pela Task 06.
- **Backend:** endpoint de cancelamento de venda concluída recebe motivo validado; obtém ator do `TenantPrincipal` no servidor; marca timestamp no backend; reverte estoque pela Task 06 dentro da mesma transação; lock e validação de estado evitam repetição. Bloquear `delete` e edição de venda/itens concluídos. **A regra original de cancelar rascunho foi substituída:** rascunhos são descartados por exclusão física, e somente venda concluída pode ser cancelada. Não incluir reembolso ou cancelamento fiscal.
- **Frontend:** atualizar `frontend/src/features/sales/SalesPage.tsx`, estilos e contratos; pedir motivo, mostrar quem/quando/motivo do cancelamento, oferecer recarga em conflito e exibir ações conforme estado/papel. Não há ação de edição/exclusão de venda concluída na interface atual.
- **Dependências:** Tasks 01, 03 e 06.
- **Testes:** validar motivo ausente/em branco e limite; cancelamento concluído com ator/data do servidor e motivo persistido; compensação única e movimento SALE original preservado; repetição retorna conflito sem novo efeito; cancelamento de PENDING rejeitado sem alterar estoque; descarte de rascunho permitido conforme titularidade; isolamento por empresa e bloqueio de edição/exclusão de venda efetivada.
- **Critérios de aceite:** cancelamento de venda concluída exige motivo; autor/data não podem ser fornecidos pelo cliente; venda e movimento SALE originais permanecem; estoque e compensação persistem atomicamente; repetição não aplica efeito outra vez; venda cancelada não pode ser editada/concluída novamente; venda pendente é tratada como rascunho e descartada sem permanecer no histórico.
- **Status:** Concluída em 2026-12-13.

#### Decisões aprovadas, mudanças de escopo e trade-offs

- **Rascunho versus venda efetivada:** `PENDING` representa rascunho. Tem ID técnico interno, mas não recebe `saleNumber`, não movimenta estoque e não aparece no histórico comercial. O operador pode descartar o próprio rascunho; a API remove sale e itens com `DELETE`, após validar empresa, titularidade, status e ausência de movimento. O status `CANCELED` fica reservado a venda concluída que foi desfeita. Isso substitui a regra do plano original que previa cancelamento de rascunho. A remoção evita manter no histórico comercial uma operação que nunca ocorreu.
- **Numeração comercial:** aprovada sequência independente por empresa. `SaleServices.assignSaleNumberWhenCompleted` incrementa `Company.lastSaleNumber` sob `PESSIMISTIC_WRITE`, dentro da transação da conclusão; rascunhos não consomem número e falha/rollback não confirma contador nem venda. `V18__separate_sale_numbers_from_drafts.sql` cria a coluna/contador, preserva números somente para vendas efetivadas e remove registros legados `CANCELED` sem movimento (dois registros e seus itens foram excluídos após autorização). `V19__resequence_existing_sales_per_company.sql` atribui sequência por empresa aos registros efetivados legados. O ID permanece interno; recibos, histórico e referências mostram `saleNumber`. A reordenação de números legados foi escolhida porque antes não havia numeração comercial separada do ID.
- **Auditoria e compensação:** V16 adiciona `canceled_at`, `canceled_by` com FK restritiva e `cancellation_reason`. Os campos permanecem nullable para não inventar ator/data/motivo retroativos em vendas antigas. Novos cancelamentos exigem motivo de 1–255 caracteres, usam ator autenticado e hora do servidor. A compensação da Task 06 é persistida na mesma transação da mudança de estado e do saldo; venda e movimento `SALE` originais permanecem, e o movimento `REVERSAL` aponta ao original. Repetição retorna HTTP 409. V17 alarga `movement_type` para permitir o tipo `REVERSAL` sem depender do antigo ENUM.
- **Permissões e mensagens:** somente OWNER/ADMIN cancelam vendas concluídas; a autorização é verificada também em `SaleServices`, mesmo com o matcher da rota aceitando os papéis operacionais por compartilhamento de endpoints. Operadores podem descartar apenas os próprios rascunhos. Mensagens internas, exceções e validações do backend permanecem em inglês; respostas incluem códigos estáveis e `frontend/src/api/errorLocalization.ts` apresenta texto amigável em português. Isso mantém a convenção de idioma no código sem expor mensagens internas em inglês na interface.
- **Escopo excluído:** cancelamento não faz reembolso nem cancelamento fiscal. A sequência por empresa exige serializar conclusões na linha da empresa; o lock é deliberado e limitado ao mesmo tenant. A auditoria histórica nullable preserva integridade sem simular fatos passados. Os dois registros legados sem movimento foram eliminados porque eram cancelamentos de rascunho, não operações efetivadas.

#### Implementação final e validação

- **Banco:** V16–V19 aplicadas/validáveis em MySQL 8; V16 preserva auditoria histórica nullable; V18 remove somente cancelamentos sem movimento e respectivos itens; V19 resequencia vendas efetivadas por empresa e atualiza o contador. Migrations são aditivas ou fazem limpeza previamente autorizada e não reescrevem histórico de estoque.
- **Backend:** `SaleServices.cancel` trava a venda com consulta tenant-scoped, autoriza OWNER/ADMIN, só aceita `COMPLETED`, normaliza/valida motivo, chama `StockMovementServices.compensateSaleMovement` e registra status/ator/instante/motivo. `SaleServices.delete` permite somente rascunhos sem movimento, com autorização por titularidade. `SaleItemServices` permite alterar itens apenas em rascunhos. Leituras padrão/histórico excluem PENDING; consulta explícita por status continua disponível. `SaleResponseDTO` expõe `saleNumber` e dados de cancelamento; movimentos expõem referência comercial quando aplicável.
- **Frontend:** `SalesPage.tsx` separa “Histórico” e “Rascunhos”; histórico exibe vendas efetivadas/canceladas, numeração comercial e auditoria. Rascunhos aparecem sem número e oferecem retomar/descartar, com confirmação e tratamento de conflito. Cancelamento solicita motivo e só aparece para venda concluída elegível. Comprovantes, overview e referências de estoque usam número comercial, não ID técnico. Mensagens de API são localizadas por código/status; respostas brutas em inglês não são mostradas diretamente.
- **Testes e builds:** suíte backend completa executada em build limpo: 143 testes, 0 falhas, 0 erros, 0 ignorados; inclui migration Flyway com MySQL 8/Testcontainers e Redis. Testes de integração adicionados/verificados para motivo em branco, cancelamento de rascunho rejeitado, compensação única, preservação do movimento original, referência do estorno e ausência de número em rascunho; sequência numérica verificada na criação e cancelamento. `npm run build` e `npm run lint` passaram; `git diff --check` passou.
- **Ponto de atenção:** os testes de concorrência simultânea da venda fazem parte do backlog [`concorrencia-e-consistencia-transacional.md`](concorrencia-e-consistencia-transacional.md). Esta task usa lock pessimista e cobre repetição sequencial/idempotência e integridade única do estorno; a matriz concorrente dedicada permanece na demanda de concorrência. Dados de auditoria de vendas já canceladas antes de V16 permanecem nulos por decisão explícita.

### Task 08 — Substituir exclusão de movimentos aplicados por estorno

- **Objetivo:** remover a perda de histórico causada pela exclusão de movimentos já aplicados.
- **Alterações técnicas:** rever `StockMovementController`, `StockMovementApi`, `StockMovementServices.delete` e contratos. Adicionar operação de estorno explícita; manter exclusão física indisponível para movimento aplicado. Movimentos gerados por venda devem ser estornados pelo cancelamento da venda, não por endpoint genérico.
- **Banco de dados:** usa referência/motivo/ator/data criados na Task 06; sem nova tabela.
- **Backend:** decidir elegibilidade por tipo de movimento; validar origem, empresa e estado; executar compensação transacional da Task 06. Retornar conflito claro para repetição ou tentativa de estorno isolado de movimento de venda.
- **Frontend:** atualizar `frontend/src/features/inventory/StockMovementsPage.tsx` e contratos para trocar Excluir por Estornar; confirmação deve exigir motivo e mostrar o efeito; identificar visualmente original/compensação sem esconder histórico.
- **Dependências:** Tasks 01, 03 e 06.
- **Critérios de aceite:** movimento original permanece no histórico; estorno gera compensação única; motivo, responsável e data são exibidos; movimento SALE só é desfeito via cancelamento de venda; saldo e histórico são coerentes em falha e repetição.
- **Status:** Pendente.

### Task 09 — Fechar consistência da API e dos fluxos de interface

- **Objetivo:** uniformizar mensagens, estados, documentação e contratos de todas as ações após o rollout das regras.
- **Alterações técnicas:** revisar OpenAPI nas interfaces `controllers/api/*Api.java` afetadas e documentação do domínio em `docs/architecture/DOMAIN_MODEL.md`; remover métodos/contratos obsoletos apenas depois dos consumidores migrarem.
- **Banco de dados:** confirmar migrations Flyway novas em banco limpo e caminho de upgrade de V11; índices somente com justificativa de consulta/volume.
- **Backend:** garantir erros funcionais consistentes (403, 404, 409/422 conforme padrão existente), idempotência e isolamento de tenant; validar transações, vínculos e constraints.
- **Frontend:** conferir telas de clientes, fornecedores, produtos, alertas, vendas e movimentos para estados carregando, erro, vazio, permissão, confirmação, sucesso e conflito; manter layouts responsivos e acessíveis.
- **Dependências:** Tasks 02–08.
- **Critérios de aceite:** migração em banco existente e limpo; contratos OpenAPI refletem comportamento real; testes de integração cobrem matriz de vínculos/roles, concorrência, rollback, dupla ação e empresa; fluxos desktop/mobile não oferecem ações inválidas; lint/build e suíte backend aprovados.
- **Status:** Pendente.

## Riscos e estratégia de entrega

- A migração de cliente toca dados e contratos usados por vendas; fazer backfill antes de remover `user_id`, com validação de contagem e rollback planejado.
- O estorno pode envolver vários produtos. Atualização de saldo, registro compensatório e estado de venda devem compartilhar transação; falha parcial não pode deixar saldo sem histórico ou histórico sem saldo.
- A restrição única de estorno é a última barreira contra concorrência, não substitui lock e validação de estado.
- Operações devem validar empresa ativa em cada consulta; não aceitar `adminId`, timestamp ou empresa enviados pelo frontend como autoridade.
- Entregar e revisar cada task isoladamente. As decisões de domínio da Task 01 estão concluídas; as tasks de implementação podem seguir suas dependências registradas.
