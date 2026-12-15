# Padronização de limites e apresentação de textos longos

## Contexto e resultado esperado

Campos textuais são limitados hoje por regras independentes no formulário, DTO, serviço e schema. Os principais limites de operação coincidem, mas não há uma política central documentada e a interface frequentemente bloqueia digitação no limite sem informar esse limite. Há um contador para nomes de categoria/marca, mas não para os campos narrativos.

Além da entrada, textos longos podem ocupar espaço excessivo em listas, cards, diálogos e comprovantes. O sistema precisa preservar o acesso ao texto integral sem permitir que palavras longas, conteúdo colado ou quebras incomuns causem overflow, rolagem horizontal ou composição desigual.

O resultado esperado é uma política semântica de mínimos e máximos aplicada de forma coerente no frontend, backend e banco; controles de entrada reutilizáveis e acessíveis; e uma apresentação responsiva que permita ler o conteúdo completo quando necessário.

Escopo: campos de texto editáveis e conteúdo textual originado deles, com foco em razões/justificativas, observações, descrições, notas, mensagens, nomes e rótulos. Senhas, identificadores numéricos, códigos, documentos e textos internos gerados pelo sistema mantêm as regras específicas existentes, salvo decisão explícita posterior. Não se propõe sanitização baseada em comprimento nem um framework genérico de conteúdo.

## Estado atual observado

- `frontend/src/features/inventory/StockMovementsPage.tsx` limita motivo e observação a 255. O motivo é obrigatório para ajuste no formulário e `StockMovementServices.validateMovementRules`; para outros tipos é opcional. `StockMovementRequestDTO` declara `@Size(max = 255)` nos dois campos.
- `frontend/src/features/sales/SalesPage.tsx` limita o motivo do cancelamento a 255. `SaleCancellationRequestDTO` usa `@NotBlank` e `@Size(max = 255)`; `SaleServices.cancel` remove espaços das pontas e rejeita conteúdo vazio ou maior que 255.
- A observação da venda é limitada a 200 no formulário de `NewSaleDialog`, em `SaleRequestDTO`, na entidade `Sale` e na coluna `sale.notes`.
- A descrição opcional do produto é limitada a 255 no formulário, em `ProductRequestDTO`, em `Product` e em `product.description`.
- A mensagem de alerta é obrigatória e limitada a 255 no frontend, em `AlertRequestDTO`, na entidade de notificação e no banco. Limite não deve ser aumentado sem avaliar o espaço de notificação.
- Os limites de nome de produto (100), categoria/marca (80), empresa (150), fornecedor (100) e outros cadastros seguem regras próprias do domínio. Não há um limite mínimo arbitrário para texto narrativo; obrigatoriedade é implementada por `required`, `@NotBlank` ou regra condicional. `required` no navegador não rejeita texto formado só por espaços.
- Os máximos dos campos narrativos acima coincidem entre navegador, Bean Validation e colunas relevantes. A consistência é mantida manualmente em vários arquivos. `@Size` permite `null`; a obrigatoriedade é uma regra separada. O banco guarda a capacidade máxima, mas não expressa todas as regras condicionais de negócio, como exigir razão em `ADJUSTMENT`.
- A interface exibe `N/80` no campo de nome de categoria/marca em `CatalogDataPage.tsx`. Os demais formulários usam `maxLength` sem uma indicação visual consistente do máximo.
- Texto integral é mostrado em detalhes do produto (`ProductsPage.tsx`) e da movimentação (`StockMovementsPage.tsx`); mensagens de alerta aparecem em cards (`AlertsPage.tsx`), e auditoria de cancelamento aparece no histórico (`SalesPage.tsx`). O comprovante PDF quebra notas em linhas com `splitTextToSize` em `saleReceiptPdf.ts`; a altura/continuação do bloco deve ser validada para notas longas.
- O projeto tem Springdoc/OpenAPI. Deve-se confirmar se as restrições Bean Validation atuais são publicadas no schema antes de escolher a sincronização automática das regras com o frontend.

## Comportamento esperado

- Cada campo tem um mínimo e máximo definidos pelo significado do dado, com o mínimo separado da obrigatoriedade. Para campos obrigatórios de texto livre, o mínimo recomendado é conteúdo não branco após `trim`; não exigir frases artificiais de vários caracteres. Campos opcionais podem permanecer vazios.
- Frontend, backend e schema de banco aceitam os mesmos máximos. A API permanece autoridade final; limites do navegador são feedback e prevenção de envio inválido, não controle de segurança.
- O usuário vê o máximo antes ou durante o preenchimento sem contadores redundantes em todos os campos. Contagens associadas ao campo funcionam com teclado, leitores de tela e colagem de texto.
- Texto curto em controles e tabelas pode ocupar mais de uma linha quando isso preserva leitura. Conteúdo narrativo em vistas compactas tem uma prévia limitada e uma ação acessível para consultar o texto completo.
- Texto integral em diálogos, páginas de detalhe e comprovantes quebra linhas longas, respeita a largura disponível e pode continuar verticalmente sem cortar o final nem encobrir ações.
- Layouts funcionam sem rolagem horizontal indesejada em desktop, tablet e celular. Truncamento nunca é a única forma de acesso ao conteúdo.

## Regras e decisões

### Matriz aprovada

| Tipo de campo | Mínimo aprovado | Máximo aprovado | Aplicação |
| --- | --- | ---: | --- |
| Nomes e rótulos já limitados pelo domínio | Não branco quando obrigatório | Manter o limite atual do campo (ex.: categoria/marca 80; produto 100; empresa 150) | Cadastro de entidades; sem alterar limites por uniformidade artificial |
| Motivo/justificativa de ajuste ou cancelamento | Um caractere não branco | 255 | Texto livre obrigatório para ajuste de estoque e cancelamento de venda |
| Motivo livre de movimentação | Nenhum quando opcional; um não branco se o tipo exigir | 255 | Motivo opcional nos demais movimentos; motivo de ajuste continua condicionalmente obrigatório |
| Observação de movimentação | Nenhum | 255 | Observação opcional associada ao histórico da movimentação |
| Observação/nota de venda | Nenhum | 200 | Manter o limite atual do campo |
| Descrição de produto | Nenhum | 255 | Manter o limite atual da descrição comercial |
| Mensagem de alerta | Um caractere não branco | Manter 255 | Conteúdo compacto apresentado em notificação/card |
| Endereços e dados de contato | Conforme o campo e o formato de domínio | Manter o limite atual | Não converter para limite narrativo genérico |

**Decisão aprovada:** não adotar 500 caracteres como padrão. Para descrições, observações e justificativas usadas em telas operacionais, 500 foi considerado maior do que o necessário e poderia incentivar textos longos em campos destinados a contexto rápido. Os limites ficam definidos por finalidade, preservando os valores atuais: 255 para motivos/justificativas e observações de movimentação, 200 para nota de venda, 255 para descrição de produto e 255 para mensagens de alerta. Nomes e contatos permanecem com limites específicos do domínio. A decisão evita ampliar o payload e o contrato/schema sem necessidade observada; 200 caracteres permitem uma nota curta de venda e 255 comportam uma justificativa ou descrição breve com contexto suficiente.

O mínimo de um caractere não branco impede justificativas vazias sem forçar conteúdo artificial. A obrigatoriedade continua separada do máximo e varia conforme o tipo de operação.

### Decisões aprovadas

1. **Aprovada:** adotar os máximos da matriz por finalidade: 255 para motivos/justificativas e observações de movimentação, 200 para nota de venda, 255 para descrição de produto e mensagem de alerta; manter os demais limites específicos do domínio. Não ampliar os campos narrativos para 500.
2. **Aprovada:** manter a semântica compatível com `maxlength` do navegador e `@Size`/`String.length()` do Java. Documentar e testar caracteres suplementares (como emoji) para confirmar que contador, frontend e API contam de forma compatível.
3. **Aprovada:** texto auxiliar discreto informa o máximo; contador numérico aparece em áreas de texto quando focadas ou com conteúdo, sem anúncio de leitor de tela a cada tecla. Campos curtos mostram o contador apenas perto do limite ou no foco.
4. **Aprovada:** lista/card usa prévia com até duas linhas e ação “Ver texto completo”; detalhes mostram o texto todo. Não depender somente de tooltip, cujo acesso por toque e teclado é inconsistente.

Todas as decisões da matriz estão aprovadas. As Tasks 01–05 foram concluídas após implementação, testes automatizados e checagem manual da interface informada pelo usuário.

## Soluções recomendadas e trade-offs

1. **Política central por finalidade.** Após aprovar os máximos, manter uma tabela de limites e constantes nomeadas por finalidade, evitando números repetidos sem contexto. No backend, usar constantes compatíveis com `@Size` e `@Column`; migrations refletem os mesmos valores. No frontend, concentrar os valores usados pelo componente e verificar sua correspondência com o contrato OpenAPI. Se o schema Springdoc publicar `maxLength`, preferir derivar/verificar a configuração frontend a partir dele; não adicionar geração de cliente completa só para transferir alguns números.
2. **Validação em camadas com responsabilidades claras.** `@Size`/`@NotBlank` cobrem os limites gerais da API; `StockMovementServices.validateMovementRules` mantém a exigência condicional de motivo de ajuste; `SaleServices.cancel` mantém a normalização e regra de cancelamento. O banco recebe colunas dimensionadas para os máximos aprovados e preserva suas constraints estruturais. Não duplicar lógica de negócio no frontend nem confiar exclusivamente em `maxLength`.
3. **Controle de formulário reutilizável.** Criar um componente compartilhado de campo de texto/área de texto que recebe `maxLength`, estado, rótulo e ajuda; renderiza `maxLength` nativo, associa contador/ajuda por `aria-describedby`, preserva colagem e não submete valores que excedem o limite. O componente controla apresentação; não cria regras de negócio próprias. Campos específicos podem continuar usando `label` e layout local quando o componente não trouxer benefício.
4. **Prévia com acesso integral.** Criar uma apresentação compartilhada para conteúdo longo: texto sem limite de linhas em superfícies de leitura; prévia com clamp em tabelas e cards, acompanhada de botão acessível para expandir ou abrir detalhes. Usar `min-width: 0`, `overflow-wrap: anywhere` e layout flex/grid para impedir estouro. Quebra de linha é preferível a truncar nomes ou informações que identificam o registro.
5. **PDF e diálogos como conteúdo de leitura.** Paginar/continuar notas em comprovantes sem sobrepor rodapé, manter diálogos roláveis verticalmente e posicionar ações fora de blocos que possam crescer. Trade-off: a ação de abrir o conteúdo completo adiciona um passo; em troca, mantém listas escaneáveis e preserva o dado.

Limites de caracteres ajudam a manter requests e linhas previsíveis, reduzem falhas de persistência e deixam claras as expectativas do formulário. Eles não substituem escape de saída, queries parametrizadas, limite de tamanho do request, autenticação ou rate limiting; tamanho não é sanitização contra XSS/injeção. Os máximos aprovados evitam ampliar armazenamento e contrato da API sem necessidade. Preservar limites específicos para nomes, e-mail, códigos e documentos evita reduzir dados válidos por uma regra genérica.

## Backlog

### Task 01 — Aprovar matriz de limites e apresentação

- **Objetivo:** fechar a política semântica de mínimos/máximos e os comportamentos de contagem/truncamento antes de alterar contratos ou schema.
- **Alterações técnicas:** fechar e documentar os máximos da matriz. As decisões sobre semântica de contagem, apresentação dos contadores e truncamento por contexto já foram aprovadas; esta task continua sem implementar mudanças de aplicação.
- **Banco de dados:** nenhum.
- **Backend:** confirmar regras gerais, validações condicionais e colunas afetadas.
- **Frontend:** confirmar padrão para contadores, prévias, texto completo e uso em celular/leitor de tela.
- **Testes:** revisar cenários de fronteira que serão exigidos pelas tasks seguintes; nenhum teste de aplicação novo nesta etapa.
- **Dependências:** nenhuma.
- **Critérios de aceite:** cada tipo de campo tem mínimo/máximo e nulabilidade aprovados; a regra de caracteres e o padrão de leitura de texto completo estão documentados.
- **Decisões que exigem aprovação:** nenhuma. As quatro decisões foram aprovadas.
- **Status:** Concluída.

### Task 02 — Aplicar os limites no backend e alinhar o schema

- **Objetivo:** tornar a API autoridade para os máximos aprovados e alinhar entidades e banco sem perda de conteúdo existente nem ampliação desnecessária.
- **Alterações técnicas:** criar constantes semânticas de limite para uso em validações e metadados JPA. Atualizar os DTOs de `ProductRequestDTO`, `SaleRequestDTO`, `SaleCancellationRequestDTO`, `StockMovementRequestDTO` e `AlertRequestDTO` conforme a matriz aprovada. Rever mensagens de validação para identificarem o limite e o campo em inglês, preservando a convenção do código.
- **Banco de dados:** comparar os máximos aprovados com as colunas atuais e criar migration Flyway posterior à versão vigente somente se o schema precisar aumentar capacidade. Não reduzir colunas nem truncar dados existentes. Preservar valores, índices, nullability e constraints; não editar migrations já aplicadas. Mensagens de alerta/notificação permanecem em 255 conforme a proposta atual.
- **Backend:** atualizar `Product.description`, `Sale.notes`, `Sale.cancellationReason`, `StockMovement.reason` e `StockMovement.observation` em `@Column(length=...)`; atualizar `StockMovementServices.validateMovementRules` e `createCompensation` e `SaleServices.cancel` para usar limites centralizados e validar conteúdo obrigatório após normalização. Manter mensagens internas em inglês e códigos estáveis para apresentação amigável no frontend.
- **Frontend:** nenhum componente visual nesta task; os limites foram centralizados e aplicados aos campos na Task 03.
- **Testes:** testes Bean Validation/API para nulo, vazio, somente espaços quando obrigatório, exatamente no máximo e um acima; regra condicional de motivo para `ADJUSTMENT`; motivo de cancelamento após trim; integração da migration em banco limpo e upgrade, preservando valores legados e nulls.
- **Dependências:** Task 01 concluída.
- **Critérios de aceite:** API rejeita acima do limite de forma previsível; obrigatoriedade condicional não pode ser contornada por chamada direta; nenhuma perda de dados; esquema e metadados JPA refletem os limites aprovados.
- **Decisões que exigem aprovação:** nenhuma; os máximos foram aprovados na Task 01.
- **Status:** Concluída.
- **Implementado:** criada `br.com.system.validation.TextLimits` para nomes de produto, rótulos de catálogo, descrição, nota de venda, cancelamento, motivos/observações de movimentação e mensagens de alerta. DTOs, metadados JPA e regras defensivas em `SaleServices` e `StockMovementServices` usam essas constantes. A justificativa de estorno (`StockMovementReversalRequestDTO`) e a mensagem persistida em `StockNotification` também foram incluídas. A coluna de estoque recebeu tamanho JPA explícito.
- **Banco de dados:** sem migration. As definições existentes em V1, V10 e V16 já comportam os limites aprovados: `VARCHAR(255)` para os campos de 255 e `VARCHAR(200)` para notas de venda.
- **Verificação:** `mvn -f backend/pom.xml "-Dtest=TextLimitsControllerTest,MigrationUpgradeTest" test` passou (7 testes, incluindo limites no máximo/um acima, emoji no limite UTF-16 e upgrade das migrations). A suíte completa `mvn -f backend/pom.xml test` passou com 172 testes, sem falhas ou erros. Não foi necessária migration; o teste de upgrade confirmou as capacidades finais das colunas.

### Task 03 — Padronizar campos limitados e contadores no frontend

- **Objetivo:** mostrar limites de modo consistente, acessível e discreto nos formulários.
- **Alterações técnicas:** componente `frontend/src/shared/ui/CharacterLimitedField.tsx` e estilo compartilhado implementados para `input` e `textarea`, com label, ajuda, erro, `maxLength`, contador contextual e `aria-describedby`. Os valores estão em `frontend/src/shared/textLimits.ts`. O controle usa `maxLength` nativo e mantém a colagem.
- **Banco de dados:** nenhum.
- **Backend:** manter validações da Task 02; conferir que o contrato OpenAPI Springdoc expõe os máximos para sincronização/verificação.
- **Frontend:** campos migrados em `ProductFormDialog.tsx` (nome e descrição), `NewSaleDialog.tsx` (nota), `SalesPage.tsx` (motivo do cancelamento), `StockMovementsPage.tsx` (motivo, observação e justificativa de estorno), `AlertsPage.tsx` (mensagem) e `CatalogDataPage.tsx` (categoria/marca). O contador inline de categoria/marca foi substituído. Produto e alerta rejeitam texto obrigatório formado só por espaços antes do envio.
- **Dependências:** Tasks 01 e 02.
- **Critérios de aceite:** limites visíveis antes do envio; contagem correta nos casos definidos; campos necessários rejeitam texto vazio/só espaços no frontend e API; contador/ajuda associados ao campo, sem anúncio excessivo a cada tecla; valores acima do limite não são aceitos pelo controle.
- **Testes:** testes unitários do componente para limites, atualização do contador, estado opcional/obrigatório, colagem e descrição acessível; teste de integração dos formulários migrados e erros inline.
- **Status:** Concluída.
- **Verificação:** `npm test` passou (8 testes, cobrindo contagem UTF-16, modos de exibição, atributos `maxLength`, associação acessível e renderização do texto integral); `npm run build` e `npm run lint` passaram. O usuário fez a checagem manual dos campos e não reportou problemas de digitação, colagem ou foco.

### Task 04 — Tratar conteúdo longo em listas, detalhes e comprovantes

- **Objetivo:** preservar legibilidade e geometria em todos os tamanhos sem tornar conteúdo truncado inacessível.
- **Alterações técnicas:** `frontend/src/shared/ui/TextPreview.tsx` e estilos compartilhados implementados para conteúdo opcional, prévia de duas linhas e expansão/colapso acessível. A leitura integral usa quebra de palavras e altura flexível.
- **Banco de dados:** nenhum.
- **Backend:** nenhum, salvo ajuste de DTO necessário para que detalhes continuem retornando texto integral; não adicionar truncamento em resposta de API.
- **Frontend:** `ProductsPage.tsx` mostra descrição integral nos detalhes; `StockMovementsPage.tsx` mostra motivo e observação integrais; `SalesPage.tsx` e `AlertsPage.tsx` usam prévias expansíveis em auditoria e cards. `Dialog.module.css` trata palavras e sequências longas. `saleReceiptPdf.ts` continua notas em páginas seguintes e mantém a área do rodapé livre. Prévia não é o único acesso ao texto.
- **Dependências:** Task 01 concluída; componente de campo da Task 03 pode ser desenvolvido em paralelo, mas não é requisito para apresentação de leitura.
- **Critérios de aceite:** palavras sem espaços, URLs e sequências longas não estouram contêineres; tabelas/cards mantêm alinhamento; texto integral permanece alcançável; diálogos crescem/rolam verticalmente e ações seguem acessíveis; PDF não sobrepõe rodapé nem perde linhas.
- **Testes:** testes de componente para vazio, texto curto, texto acima do clamp e expansão; testes/checagem visual em 1440, 1024, 768, 390 e largura crítica de 320 px; verificar teclado, foco, leitores de tela e conteúdo longo no PDF.
- **Status:** Concluída.
- **Verificação:** `npm test`, `npm run build` e `npm run lint` passaram; o componente de texto integral foi renderizado em teste. O usuário fez a checagem manual da apresentação responsiva, expansão de conteúdo e comprovante PDF, sem reportar problemas.

### Task 05 — Verificar consistência ponta a ponta e contratos

- **Objetivo:** fechar divergências entre schema, Bean Validation, API, contadores e renderização após as mudanças.
- **Alterações técnicas:** revisão de contratos concluída. Os contratos request/response não mudaram; os limites Bean Validation usam constantes compile-time nas anotações `@Size`. A versão Springdoc foi alinhada para 3.3.0, compatível com Spring Boot 4, e o schema gerado publica os máximos aprovados em `/api-docs`. `frontend/src/api/contracts.ts` não precisou de alteração.
- **Banco de dados:** executar validação do caminho de upgrade e de banco limpo; confirmar tamanhos finais, nullability, constraints e retenção de dados.
- **Backend:** cobrir regras e respostas de validação; confirmar limites também em chamadas sem interface e comportamento multiempresa/autorização inalterados.
- **Frontend:** auditoria final de formulários, listas, detalhes, cards e PDF; confirmar que nenhum componente corta texto integral nem apresenta contagens incompatíveis.
- **Dependências:** Tasks 02–04.
- **Critérios de aceite:** fonte de política e valores publicados conferem; requests de fronteira têm respostas determinísticas; build, testes backend, lint e build frontend passam; textos extensos permanecem utilizáveis nos breakpoints definidos.
- **Testes:** suíte de validação backend e testes de migration; testes de componente e fluxo frontend; regressão responsiva/acessibilidade nas superfícies enumeradas. Executar a suíte completa antes de concluir a demanda.
- **Status:** Concluída.
- **Verificação:** `mvn -f backend/pom.xml test` passou (172 testes); `TextLimitsControllerTest` confirmou também os sete campos no schema Springdoc, no limite e acima dele, e `MigrationUpgradeTest` confirmou o upgrade e os comprimentos de coluna. `npm test` passou (8 testes), assim como `npm run build`, `npm run lint` e `git diff --check`. A checagem manual final das telas, expansões e PDF foi informada pelo usuário como aparentemente correta, sem problemas encontrados.

## Matriz resumida de regras

| Regra | Comportamento esperado |
| --- | --- |
| Texto narrativo obrigatório | Conteúdo não branco após normalização; sem mínimo artificial de frase |
| Texto narrativo opcional | `null`/vazio permitido; aplica-se apenas o máximo definido |
| Razão de ajuste | Obrigatória somente para `ADJUSTMENT`; validada no backend mesmo em chamadas diretas |
| Razão de cancelamento | Obrigatória; validada antes de persistir auditoria e compensação |
| Mensagem de alerta | Mantém limite compacto de 255, conforme aprovado |
| Campo acima do máximo | Rejeição no frontend e na API; schema dimensionado para o mesmo máximo |
| Prévia em lista/card | Pode truncar visualmente, sempre com acesso explícito ao conteúdo integral |
| Detalhes e PDF | Conteúdo completo, quebra de linha e continuação vertical/paginação sem clipping |
| Segurança | Limite não substitui validação de API, autorização, escape seguro ou parametrização SQL |

## Riscos e estratégia de entrega

- Os máximos aprovados cabem nas colunas existentes, portanto esta implementação não requer migration. Se uma alteração futura ampliar qualquer máximo, criar uma migration posterior sem reduzir colunas nem truncar dados; não reescrever migrations já aplicadas.
- Os valores numéricos inevitavelmente aparecem como constraints em camadas diferentes. Centralizar por finalidade e verificar o contrato OpenAPI reduz drift, mas a API continua sendo fonte autoritativa e banco/frontend mantêm proteções próprias.
- Um contador sempre visível em todo campo cria ruído. Mostrar ajuda curta e contagem contextual reduz poluição; conteúdo truncado precisa de um caminho de expansão claramente operável.
- `maxlength`/`@Size` contam unidades de string de forma específica da plataforma. Testar os caracteres acordados, inclusive caracteres suplementares, e manter contagem visual e validação de API coerentes.
- Restringir texto não previne XSS nem injeção. Renderizar como texto escapado, manter parâmetros de consulta e limitar tamanho de requisição continuam necessários.
- Entregar na ordem do backlog: política aprovada (Task 01 concluída), validações de backend/schema, controles de entrada, apresentação de leitura e regressão ponta a ponta. Não alterar dados existentes.
