# Histórico Orçamentário - CAU/PR

Aplicação estática no Firebase Hosting. O navegador usa Firebase Authentication e Firestore para acesso e armazenamento dos retratos importados. `public/app.js` mantém os cálculos e a importação existente; `public/pdf-import.js` lê a coluna Na Data dos PDFs SISCONT.

## Projeto atual e publicação pela nuvem

O código principal e seu histórico ficam em https://github.com/brunosimer/Historico-orcamentario-caupr.
O site e os dados ficam no projeto Firebase `historico-orcamentario-cau-pr`, administrado por `bruno.simer@gmail.com`.
Endereço do site: https://historico-orcamentario-cau-pr.web.app/.

A publicação é executada pelo GitHub Actions. Uma alteração em `public`, `firebase.json`, `.firebaserc`, `package.json` ou no workflow, salva na branch `main`, executa os testes e publica o site. Também é possível abrir Actions, escolher **Publicar site no Firebase** e usar **Run workflow**. Não é necessário manter este código em um computador específico.

A credencial de publicação fica no segredo `FIREBASE_HOSTING_SERVICE_ACCOUNT` do GitHub Actions. Ela permite publicar somente Hosting; os dados e usuários continuam no Firestore e no Firebase Authentication. O workflow não publica alterações de regras ou contas de usuários.

## Fechamento de 2026

- O painel lê os retratos já importados. **Orçado global** nunca acompanha os filtros; **Orçado da seleção** e o orçado dos centros mostram participação no global. No detalhe, a dotação da conta é comparada com a do centro. Empenhado, liquidado, pago e saldos usam a dotação do próprio recorte. Base nula ou não positiva aparece como indisponível.
- A faixa de execução permite selecionar pago, liquidado ou empenhado sobre o orçado. Os limites são inclusivos. A data de referência permanece a do retrato do SISCONT.
- No detalhe do centro, o perfil master pode preencher o responsável; visualizadores apenas consultam. Os responsáveis padrão são GEFIS (Fiscalização da Sede, regionais e CSC), GEADM (Administrativo), GEFIN (Financeiro), GEJUR (Jurídico) e GAB (Gabinete/Presidência, Comunicação e ATHIS). O padrão é substituível por centro. O painel também filtra por responsável. O campo é gravado separadamente na configuração já existente, sem mudar regras do Firestore ou sobrescrever as categorias. A edição de categorias permanece em Minha conta.
- Diretrizes: referência de 2026, ajuste pós-plenária, seção 3.1.1. O usuário informa bases e valores elegíveis já conferidos. Sugestões de centros por nome não entram no cálculo. O painel não certifica cumprimento nem estima a RAL.
- Simulações: teste transposições entre duas contas, inclusive do mesmo centro, até o saldo desbloqueado da origem. Não anula empenho nem grava lançamentos. Nessa hipótese, o total global e o empenhado não mudam. O cenário de reforço com recurso adicional mostra o impacto hipotético no orçado global, sem indicar fonte ou validar autorização.
- Retratos (upload) e demais ajustes autorizados permanecem disponíveis durante o fechamento. Esta revisão não torna 2026 somente leitura. Programas & Projetos, Estudos, Backup e Laboratório Implanta não integram esta interface. Nenhuma coleção, conta de usuário ou retrato é excluído. O código e as evidências do laboratório permanecem preservados.
- Publicação: ao preparar esta revisão, a página publicada não correspondia exatamente ao HTML da branch principal. Antes de publicar, confirme a release vigente e preserve a versão anterior no Firebase Hosting. Não publique regras, não substitua retratos e não reúse esta base para 2027. Prepare o exercício seguinte em ambiente e armazenamento separados.

## Laboratório Implanta (registro da versão anterior)

A versão de novembro de 2026 mantém os filtros abertos no topo e consulta a API sem exigir retratos. A apresentação reutiliza os cartões de **Situação atual**, exibindo somente informações efetivamente fornecidas pela API. Os totais globais por conta têm seus indicadores próprios; os cartões de centro mostram valor publicado e participação no total. Abrir um centro apresenta suas contas e evolução mensal. A conciliação com retratos é uma ação separada.

Os estágios globais por conta são informados pelo Demonstrativo. Na resposta corrente, essas contas analíticas não têm centro; a fonte de centros publica valores mensais e um total por centro e conta. O quadro de centros usa esses valores com seus nomes próprios, sem exibir campos e barras de estágios ausentes. Uma barra representa participação no valor publicado, e as barras mensais representam a distribuição mensal desse mesmo valor, limitadas à referência consultada. Não há rateio de totais globais, inferência de empenhado/liquidado/pago, conversão de ausência em zero ou uso de retrato para completar o quadro da API.

Em **Estudos e comparações**, duas datas compartilham uma única seleção de uma ou várias contas, ou de um ou vários centros. Ausências e duplicatas não viram zero, e totais com cobertura incompleta ficam indisponíveis. As datas são solicitadas pelo usuário; a interface identifica as referências mensais efetivas e não promete corte diário dessas fontes.

O botão **Auditoria** consulta novamente as fontes até a referência do filtro, inicializado em hoje no fuso de São Paulo a cada abertura. O relatório de junho permanece no histórico, separado da execução atual. A auditoria apresenta cobertura, duplicidades e coerência aritmética; não transforma igualdade numérica em homologação do estágio contábil.

A entrada fica abaixo de Minha conta. `public/lab-bootstrap.js` identifica a conta autorizada e solicita `implantaLab/module` com `getDocFromServer`. O servidor restringe a leitura pelo UID e e-mail presentes no token Firebase. As regras negam listagem e escrita de clientes nessa coleção. O módulo, a documentação e as respostas preservadas não são arquivos de Hosting.

`lab-src/implanta-core.mjs` valida períodos e URLs, consulta doze fontes públicas com timeout/limite de bytes, preserva JSON/bytes/hash e usa centavos BigInt. `lab-src/laboratory.mjs` oferece exploração, gráficos de populações selecionadas e comparação somente leitura com retratos. Consultas novas ficam na sessão; não há sincronização automática ou escrita nos retratos pelo laboratório.

`lab-src/api-position.mjs` normaliza as posições mensais, verifica vínculos explícitos entre centro e conta e mantém fontes parciais ou indisponíveis explícitas. `dashboard.mjs` reutiliza as classes visuais do painel existente e mantém a navegação de cartões para o detalhe das contas. `studies.mjs` aplica uma seleção única às duas posições, com listas e resultados paginados. `workspace.mjs` separa consulta, estudos, auditoria nova, conciliação e documentos históricos. `reconciliation-core.mjs` cruza códigos contábeis e mapeamentos explícitos somente na conferência com retratos. Duplicatas e valores incompletos ficam indisponíveis. Filtros de centro ou categoria não rateiam a API global. As diferenças de conciliação seguem API menos retrato; as comparações entre datas seguem B menos A. Os CSVs usam valores em reais e neutralizam fórmulas em textos. O painel oficial fora do laboratório continua usando os uploads.

O formatador das telas existentes também inclui o prefixo `R$`, agrupamento por ponto e duas casas decimais; percentuais, códigos e datas conservam suas representações próprias.

## Verificação

Execute `npm test` com Node moderno. Os testes sintéticos não precisam de rede. O teste adicional de uma resposta oficial requer `IMPLANTA_AUDIT_FIXTURE` apontando para o JSON preservado da auditoria; sem essa variável ele informa skip. As evidências e a documentação privada não são mantidas neste repositório público.

O teste de cruzamento real requer `IMPLANTA_RECONCILIATION_FIXTURE_DIR` com o diretório privado contendo `firebase-audit.json`, as respostas em `implanta-review-evidence/` e o código de mapeamento em `site/public/app.js`. Esse dump é local à auditoria e não deve ser incluído no repositório ou Hosting. Sem a variável, o teste informa skip; os casos sintéticos de nulos, duplicatas, sinais e precisão continuam executados.

Execute `npm run build:lab` para gerar `build/laboratory.mjs` e seu SHA-256. O módulo gerado deve ser publicado administrativamente no documento `implantaLab/module` com campos string `content`, `sha256` e `version`. O build não faz upload. Não copie o módulo ou as evidências para `public`.

O laboratório também lê os documentos privados `documentation` e `reconciliation` (campo `content`), `contract` (`content` do Swagger), `index` (`content` contendo uma lista JSON de `{id,asset,label}`) e os documentos de evidência apontados pelo índice (`url`, `endpoint`, `raw`, `sha256`, `collectedAt`, `status`, `kind`). Os hashes de evidência precisam corresponder aos bytes UTF-8 originais. O administrador publica esses documentos usando IAM; um cliente do aplicativo não pode alterá-los.

## Publicação e reversão

Para esta revisão, publique somente Hosting pelo workflow existente quando a janela de fechamento estiver aprovada. Confira a release de Hosting antes da alteração e preserve seu identificador. Uma publicação de Hosting não altera regras, documentos privados ou dados.

`firebase.json` serve `public` e configura revalidação dos arquivos de inicialização do laboratório. `index.html` inclui uma referência versionada a `app.js` para atualização da sessão existente. Nenhuma regra pode ser substituída por uma cópia antiga sem verificar as coleções em uso: o painel utiliza `snapshotsDetalhe`, `config/categorias`, `config/apelidosContas` e `users`.

Uma release anterior pode ser restaurada no Firebase Hosting. Reversão de código não restaura retratos apagados ou substituídos. A retirada do botão Backup não equivale a excluir cópias ou dados. A preservação administrativa deve seguir o procedimento de recuperação do projeto.

O laboratório também aceita uma posição privada opcional em `implantaLab/comparisonSnapshot` (campo `content` com JSON de `date`, `centros` e `origem`). Ela aparece marcada como teste privado somente no painel do laboratório e não é gravada em retratos oficiais. Datas impossíveis, centros/contas malformados e leituras posteriores ao logout são rejeitados. `implantaLab/comparisonReport` contém a conciliação preservada em Markdown, exibida em uma aba própria. Essas evidências são publicadas administrativamente e permanecem fora do repositório público.

## Solicitação de transposição

Em Transposições, uma área independente de Simulações, o perfil master seleciona um retrato e prepara o documento. O formulário permite várias origens ou destinos e exige que os totais coincidam. Para as origens conhecidas, usa somente o saldo desbloqueado no retrato selecionado e soma linhas da mesma conta e centro antes de validar. Se uma origem digitada não tiver saldo verificável, o usuário precisa confirmar e o documento sai explicitamente como minuta com ressalva. Não há escrita em retratos ou no SISCONT.

Preencha a data e confira a justificativa e os dados do responsável antes de usar **Imprimir / salvar PDF**. O nome e o cargo são guardados apenas no navegador, separados pelo identificador da conta autenticada. Uma lista inicial pode ser importada em JSON com pares `{ "name": "...", "role": "..." }`. Não coloque listas institucionais no repositório ou no Hosting.

O arquivo de documentos salvos é local ao navegador e separado por conta. Ele compara por códigos a dotação (saldo desbloqueado mais empenhado) de cada conta e centro no último retrato estritamente anterior à data do documento e em um retrato posterior selecionável do mesmo ano. Sem dois retratos ou sem alguma conta, a conferência fica pendente/incompleta. A coincidência de valores indica compatibilidade; o relatório de movimentações do SISCONT é necessário para identificar o lançamento oficial.
