# FiscFlux — arquitetura (após a limpeza técnica de 01/12/2026)

## Estrutura

```
src/
  App.tsx                 Estado da sessão e orquestração (upload → processar → resultados)
  components/             Uma peça de tela por arquivo (UploadSection, StatusSummary, MetricGrid,
                          FiscalGoalDashboard, StatusDashboard, MonthlyDashboard, PhaseDashboard,
                          DownloadPanel, OperationalView, Sidebar, Icon)
  lib/
    config.ts             Regras ajustáveis: meta (70%), prazo (13 dias), grupo mensal, fiscal em destaque
    processData.ts        Leitura das bases, classificação de fases/AR, prazos, métricas por fiscal
    dashboards.ts         Funções puras dos dashboards (métricas, status, mensal)
    filters.ts            Filtros da Visão Operacional e exportação da tabela filtrada
    loadFiles.ts          Leitura e fusão de várias planilhas
    format.ts             Formatadores (bytes, %, mês, ano do processo)
    reportBuilder.ts      Relatórios XLSX/PDF e pacote ZIP
    __tests__/            Testes (Vitest)
```

## Comandos

```bash
pnpm install
pnpm run dev
pnpm run build      # tsc + vite
pnpm run test       # Vitest
```

## Testes

- `processData.test.ts`: classificação de fases e tipos de AR (regras de negócio).
- `referencia.test.ts`: bases 58 e 59 (23.966 registros → 358 processos; estoque 605 → 498 → 451 → 451).
- `dashboards.test.ts`: métricas, recortes com/sem Alexandre, mensal e filtros.
- `componentes.test.tsx`: renderização dos painéis com dados reais.

Os testes de referência usam as planilhas em `bases-referencia/` e são ignorados se elas não existirem.

## Onde mudar cada regra

| Regra | Arquivo |
|---|---|
| Meta de 70%, prazo de 13 dias, fiscais do dashboard mensal | `src/lib/config.ts` |
| Nome do andamento → fase | `classifyStage` em `src/lib/processData.ts` |
| Nome do andamento → tipo de AR | `arLabelForStatus` em `src/lib/processData.ts` |
| Colunas aceitas nas planilhas | `aliasMap` em `src/lib/processData.ts` |
| Filtros da tabela operacional | `src/lib/filters.ts` |

## Observações para a próxima etapa

- Fixe o `xlsx` pelo canal oficial da SheetJS (`https://cdn.sheetjs.com`); a versão 0.18.5 do npm está desatualizada.
- `classifyStage` usa `includes('AI')` em alguns testes, o que casa com qualquer palavra que contenha "AI". Mantido como estava; vale endurecer com `\bAI\b` e validar com as bases.
- Os rótulos "Alexandre — abertura pela IA" e "Alexandre — não IA" foram preservados; "4a–4d" são fases de **Auto de Infração (AI)**, não de IA.

## Versão 2 (melhorias funcionais)

- Filtro **Prazo** (Vencidos / A vencer em até 3 dias; ajuste `DUE_SOON_DAYS` em `config.ts`) e contadores de vencidos e a vencer na tabela.
- Tabela com **ordenação** (clique no cabeçalho) e **paginação** de 50 em 50, no lugar do corte em 200 linhas.
- `src/lib/saveFile.ts`: salva arquivos pela capacidade `downloads` quando hospedado como Artifact; fora dele, faz o download normal.
- `pnpm run build:hosted` gera um HTML único em `dist-hosted/`.

## Versão 3 (PF/PJ)

- `personTypeFromDocument` (processData.ts): CPF com 11 dígitos = PF; CNPJ com 14 dígitos = PJ; outro = Indefinido.
- Regra: todo processo PF recebe o motivo `PF_MOTIVE` ("Falta de Registro Profissional", em `config.ts`), no lugar do motivo encontrado nos andamentos. Vale para a tabela e para os relatórios por fase.
- Filtro **Pessoa** (PF e PJ / PF / PJ), coluna **Tipo** na tabela e na exportação.

## Versão 4 (dashboards)

- `SummaryStrip`: faixa de resumo no topo (ativos, finalizados, vencidos, a vencer); cada item filtra a tabela.
- Clique que filtra: fiscais e fases nos dashboards, motivos no painel de motivos. `App.applyFilter` envia o filtro à `OperationalView` (`pending`) e rola até a tabela (`#visao-operacional`).
- `MotiveDashboard` / `computeMotives`: motivos mais frequentes, com PF e PJ.
- `history.ts` + `HistoryPanel`: resumo de cada carga guardado no `localStorage` do navegador (1 por dia, máx. 24); comparação com a carga anterior ou outra escolhida. Dados só neste navegador.

## Versão 5 (relatório executivo integrado)

- `ExecutivePanel`: botão **Gerar relatório executivo (PPTX)**. Nada é gerado até o operador clicar; o ano do exercício é escolhido na própria tela.
- `executiveReport.ts`: cálculo dos dados e **auditoria** (conferências de soma). Se alguma falhar, o arquivo não é gerado.
- `executiveDeck.ts`: montagem do PPTX (6 slides) com `pptxgenjs`, carregado só sob demanda.
- Leitura de `Cidade` e `MotivoFiscalizacao` em `processData.ts` (opcionais; as demais regras do sistema não mudam). Sem a coluna Cidade, o painel avisa e fica desabilitado.
- Regras do relatório: universo = processos com número `/AAAA` do exercício; motivo pelo campo MotivoFiscalizacao (PJ, RT, PF, Inadimplência, Outros); Top 20 por total de processos (desempate alfabético); etapas = processos que passaram pela etapa (não excludentes).

## Versão 6 (processos sem motivo)

- Prioridade do motivo (`motiveFor`): Pessoa Física (CPF) → coluna de motivo da planilha (`MotivoFiscalizacao`) → motivo do Auto de Infração no histórico → "Não identificado até o momento". "Não informado" e vazio não contam como motivo.
- Relatório executivo: processo sem motivo na planilha é classificado pelo primeiro Auto de Infração (RT, PF, PJ, Inadimplência ou Embaraço), ou pelo CPF; sem sinal, fica em Outros. O rodapé do slide 02 informa quantos foram classificados e quantos ficaram sem sinal.

## Versão 7 (motivo, Inadimplência PJ, histórico)

- Motivo (`motiveFor`): 1) motivo informado na planilha (colunas `Motivo`, `Motivos da Fiscalização`, `MotivoFiscalizacao`, `Motivo do Processo`, `Infração` e variações em `aliasMap.motive`) ou na base auxiliar; 2) sem motivo informado, CPF = "Falta de Registro Profissional"; 3) último recurso, motivo do Auto de Infração; 4) ofício de falta de registro em PJ; 5) "Não identificado até o momento".
- Relatório executivo: Defesas/Recursos = defesa prévia, defesa ao auto de infração e recursos; Decisões/Julgamento = somente deliberações e julgados. Slide de **Inadimplência PJ** só é gerado quando há processos no ano (7 slides; senão, 6).
- Painel de motivos: seletor de ano (padrão: ano mais recente) e o ano no título; o clique filtra motivo e ano.
- Histórico: guarda cada carga (até 30), não só uma por dia; compara a carga atual com a anterior, mesmo no mesmo dia; avisa se o navegador bloqueia o armazenamento.

## Versão 8 (resumo para o celular)

- Rota `#resumo`: abrir o link da página com `#resumo` no final mostra `MobileSummary`, uma tela de uma coluna para celular (cartões grandes, tema claro/escuro, áreas seguras).
- `MobilePublishPanel` (no computador): botão **Publicar resumo para o celular** grava em `resumo/ultimo` (capacidade `db`) só totais da última carga: ativos, finalizados, vencidos, a vencer, PF/PJ, números por fiscal, 5 motivos e variação desde a carga anterior. Não grava número de processo nem nome de fiscalizado.
- Regras do `db`: leitura para quem abre a página (`view`), gravação só para dono/editores (`admin`). Declaração: `{downloads: true, db: {rules: [{path: "resumo", read: "view", write: "admin"}]}}`.

## Versão 9 (celular sem atualizar)

- `subscribeSummary` (summary.ts): a tela `#resumo` assina o documento `resumo/ultimo` uma única vez (`onSnapshot`) e recebe cada publicação sozinha; indica "Atualiza sozinho" ou "Pode estar desatualizado" (sem resposta em 10 s).
- Publicação automática: ao terminar cada processamento no computador, o resumo é publicado sem clique (caixa "Publicar o resumo automaticamente", ligada por padrão e lembrada no navegador). O botão "Publicar agora" continua disponível.

## Versão 10 (abre no resumo no celular)

- `route.ts`: em tela estreita (até 700 px) a página abre direto na tela de resumo; no computador, no sistema completo. `#resumo` força o resumo e `#completo` força o sistema completo.

## Versão 11

- Removido o painel "Evolução desde a carga anterior" (`HistoryPanel` e o histórico no `localStorage`). O resumo do celular deixou de trazer a variação desde a carga anterior. `snapshot.ts` mantém só o cálculo dos totais da carga.
- Novo dashboard **Evolução da meta por fiscal** (`FiscalGoalEvolution`, `computeFiscalGoalEvolution`): por fiscal, % acumulado de processos finalizados mês a mês (até 12 meses, terminando na data-base) contra a meta de 70% do total do fiscal, com meta em número de processos, quantos faltam e projeção pelo ritmo dos últimos 3 meses. O acumulado é ancorado no total de finalizados do fiscal. Usa `monthlyFinalizedAll` (finalizados por fiscal e mês, sem limite inferior de data), calculado em `buildDataset`.
- Relatório executivo: novo slide **Motivos mais frequentes — ano** (Top 10, PF/PJ, demais motivos, total), com a mesma regra de motivo do painel; inclui arquivados. 8 slides com Inadimplência PJ no ano, 7 sem.

## Versão 12

- **Filtro de Município** na Visão Operacional (`ProcessRow.city`, `city.ts`): lista de municípios da Bahia, opção "Sem município informado", coluna na tabela e na exportação. As variações de grafia são unificadas (`cityLabeler`). A apresentação por município não mudou.
- **Apresentação de metas (PPTX)**, separada da de municípios (`GoalsDeckPanel`, `goalsReport.ts`, `goalsDeck.ts`): capa, evolução geral, evolução por fiscal (sem Alexandre), Alexandre à parte e processos Com IA × Sem IA. Filtrada pelo ano (processos com número /AAAA), de janeiro até dezembro ou o mês da data-base. Gerada só sob demanda, com auditoria de somas. O fiscal em destaque vem de `HIGHLIGHT_FISCAL_NAME` em `config.ts`.
- **Com IA × Sem IA:** a planilha não traz o assunto do processo; "Com IA" = processos do fiscal do Projeto IA (Alexandre) e "Sem IA" = demais fiscais. Para o corte exato, é preciso a coluna de assunto.
- `ProcessingResult.processRecords`: um registro por processo (inclui arquivados) com ano, fiscal e data de finalização.
- Compatibilidade com o PowerPoint: gráficos do pptxgenjs têm as séries renumeradas (0, 1, 2…) ao fechar o arquivo, e o validador confere o PPTX.

## Versão 13

- **Filtro de ano global** (`rowsOfYear`): seletor "Ano dos processos" no topo dos resultados; recalcula todas as seções a partir das linhas já carregadas, sem recarregar a planilha. Os PPTX (município e metas) têm seletor de ano próprio.
- **Abas na lateral esquerda** (`Sidebar`, `TABS`): Visão geral, Metas por fiscal, Finalizados por mês, Motivos e fases, Processos e Relatórios. As seções ficam montadas (apenas escondidas), então os filtros da tabela não se perdem ao trocar de aba.
- **Nova fase "Enviado CI ao Financeiro"** (andamento "ENVIADA CI AO FINANCEIRO"): aparece no filtro de fase e nos relatórios; não é fase de finalização.
- **Gráficos como imagem** nos slides de metas (`chartImages.ts`): PNG desenhado a partir de SVG, visível em qualquer visualizador; se o navegador não conseguir converter, usa o gráfico nativo.

## Versão 14 (correção)

- Corrigido o erro ao processar ("Cannot read properties of undefined (reading 'slice')"): as abas do Excel eram nomeadas pela posição da fase; com a fase nova, a última ficou sem nome. Agora o nome é por fase (`Record<Phase, string>`), e o compilador exige o nome de qualquer fase nova. Aba nova: "11 Enviado CI Financeiro"; "Outras" passou a "12 Outras".
- Teste `relatorios-excel.test.ts`: roda o gerador completo de relatórios (XLSX, PDF e ZIP) com bases reais.

## Versão 15

- **Download visível**: `saveFile` agora devolve o resultado e uma faixa (`SaveStatus`) mostra sucesso ou o motivo da falha (antes usava `alert()`, que a página publicada não exibe). O recurso de download é consultado a cada clique. Botões "Baixar consolidado (Excel)" e "Baixar pacote completo (ZIP)" no topo dos resultados.
- **Bases salvas no navegador** (`savedBases.ts`, IndexedDB): as planilhas carregadas ficam guardadas e, ao abrir ou atualizar a página, são lidas e processadas de novo automaticamente (sem publicar o resumo do celular). "Novo processamento" apaga o que foi salvo. As planilhas ficam só no navegador do usuário.
- **Metas (PPTX)**: `GOAL_APPLIES_TO_IA = false` em `config.ts` — a meta de 70% vale para os processos sem IA; o fiscal do Projeto IA aparece sem meta. Para voltar a aplicar a meta a todos, troque para `true`.
- **Prazo de 13 dias** removido dos textos da interface (o cálculo de vencidos continua).
- **Processos finalizados por mês** (`FiscalGoalEvolution`): sem a linha "% acumulado" na tabela; filtros de fiscal e ano (com "todos"); linha "Todos os fiscais" (soma). Ano = ano do mês de finalização.
- **Filtro de AR**: nova opção "Sem AR" (último andamento não é de AR).

## Versão 16

- **Meta de 70%** (`meta.ts`, `META_YEAR`, `META_REFERENCE_DATE` em `config.ts`): 70% dos processos **ativos em 30/09/2026** (estoque de cada fiscal, mesma regra do estoque inicial de outubro). Progresso = processos desse estoque finalizados desde 01/10/2026. Vale só para 2026. O fiscal do Projeto IA fica fora da meta (`GOAL_APPLIES_TO_IA`).
- Painel "Evolução da meta por fiscal": tabela-resumo por fiscal (estoque, meta, finalizados, %, faltam, situação) e "Processos finalizados por mês" com filtros de fiscal e ano (gráfico de barras e tabela, sem "% acumulado"). Para anos anteriores a meta não se aplica.
- Apresentação de metas (PPTX): em 2026 usa o estoque de 30/09 (meses de outubro em diante); nos demais anos mostra só a evolução, sem meta.
- **Relatórios só para o dono e editores autorizados** (`access.ts`, recurso `user`): a aba Relatórios, os botões de download, os PPTX e o resumo do celular não aparecem para quem só visualiza. É controle de tela: compartilhe a página só com quem deve ver.
- Painel "Processos por fase atual": total em cada coluna e em cada linha; nova coluna "Enviado CI ao Financeiro".
- Os painéis "Visão geral" (meta mínima, faltam, comparação com e sem Alexandre), o resumo do celular e os relatórios em Excel ainda calculam a meta de 70% sobre todos os processos (regra antiga).

## Versão 17

- **Dashboard fixo** (`FixedDashboard`) no lugar da faixa "13 dias de prazo": fica no topo e acompanha a rolagem (`position: sticky`), com ativos, finalizados, vencidos, a vencer (3 dias), a meta de 70% do estoque de 30/09/2026 (sem IA) e o filtro de ano. Os números do topo abrem a tabela de processos já filtrada. Em tela estreita (celular) deixa de ser fixo.
- `.main-content` passou de `overflow: hidden` para `overflow-x: clip` (necessário para o painel poder ficar fixo).

## Versão 19
- **Estoque de 30/09 pelo histórico** (`finalBefore` em `processData.ts`): o processo conta no estoque se foi aberto até 30/09 e **não estava em fase final em 30/09** (Notificação de Débito, Recurso ao CFA ou Arquivado — AR herda a fase anterior). Antes, a data de finalização era a da *última* etapa final; quando um processo já notificado em junho era arquivado em dezembro, voltava a parecer "ativo em 30/09" (estoque 913). Agora o estoque é o mesmo em qualquer exportação: 793 (Eber 175, Luis 304, Vanessa 314; Alexandre 460 sem meta). Conferido por recontagem independente em Python nas planilhas 10, nova e t3, e na base 58.
- Estoque mensal: fim do mês = quem não está em fase final no fim do mês; os "finalizados" do mês saem da diferença, então a cadeia sempre fecha.
- "Visão do gestor" na Visão geral (uma tabela por fiscal); Vencidos removido; logo e textos do modelo; "Bases em uso" no topo dos resultados.

## Versão 20
- Regra `AUTO_DEBT_AFTER_DEADLINE`: processo em "Ofício Recurso ao CFA" vira "Notificação de Débito" 13 dias após o ofício, se nada mais ocorreu (premissa: prazo do AR = 13 dias).
- Estoque em 30/09 = 732 (Eber 166, Luis 284, Vanessa 282); meta 513.
- Coluna verde "Tendência" na evolução da meta (ritmo/mês desde 01/10 e data prevista).
- Aba "Finalizados por mês" redesenhada: gráfico por fiscal, tabela compacta e fluxo do estoque (entradas incluem retornos de fase final).

## Versão 21
- Coluna verde "Ofício → Débito até 30/12": nº de processos do estoque hoje em Ofício Recurso ao CFA (prazo até 30/12/2026) + projeção finalizados+pendentes vs. meta (bate / não bate). Ritmo/mês removido.

## Versão 22
- Fluxo do estoque (aba Finalizados por mês) usa só o estoque de 30/09 (fiscais com meta), sem entradas; tipo de finalização vem da fase da transição (finalPhaseAfter).

## Versão 23
- Ofício Recurso ao CFA: se o andamento seguinte é a Notificação de Débito, vale a data real dela; o vencimento (+13 dias) só vale quando não há andamento seguinte. Estoque 30/09 (f14): 774 (169/296/309), meta 542, finalizados 290.

## Versão 24
- Aba "Critérios e conferência": 8 verificações automáticas (src/lib/checks.ts) + banner vermelho em qualquer aba se alguma falhar + regras escritas. Teste: conferencia.test.ts.

## Versão 25
- Visão do gestor: colunas "% realizado" (feitos ÷ meta) e "% faltante" (faltam ÷ meta).

## Versão 27
- Aba Relatórios: painel "Roteiro e vídeo" (VideoPanel): roteiro txt e vídeo (canvas+MediaRecorder, sem áudio, legenda do roteiro) das apresentações de metas e executivo. src/lib/storyboard.ts, videoMaker.ts.

## Versões 28–30
- v28: legenda do vídeo paginada (4 linhas) e contador de tempo em faixa própria; CLAUDE.md com guia do projeto.
- v29: contador/legenda separados no rodapé do vídeo.
- v30: Tramitação do PPTX por município com colunas Intimações, Autos de Infração, Defesas (prévia e ao auto), Parecer do Conselheiro Relator, Recurso ao CFA, Concluídos/Notif. Débito; motivos "Administrador Responsável Técnico" + "Responsável Técnico" unificados; slide final "Obrigado" nos dois PPTX e vídeos; `executiveStoryboard` espelha os slides do PPTX (um quadro por slide).
- v30d: "Apresentar com voz" no painel de vídeo (capability `tts` da plataforma, voz do Claude, só Chrome no computador): desenha cada quadro no canvas, narra e avança sozinho; botões Pausar/Parar. "Gerar vídeo (sem voz)" continua gravando o arquivo. Metas: fiscal em destaque aparece como "Projeto IA". Resumo do celular usa computeMeta (campo `meta`).
- v30j: usuários sem permissão de edição carregam as próprias bases e consultam os painéis; relatórios, downloads, PPTX, vídeo e publicação do resumo seguem só para dono/editores (canAccessReports). Cartão Ativos sem a IA; filtro Auto de Infração (todos os tipos); motivos RT unificados (mergeMotive); nota de conferência de Ofício na meta por fiscal.
- v30m: meta = processos abertos até 30/09/2026; processo hoje em Ofício Recurso ao CFA que teve fase final antes e voltou conta no estoque (processData remove as fases finais anteriores do finalHistory quando oficioDue). Base de teste: estoque 779.
- v30n: campo Situação (Ativos e Finalizados/Ativos/Finalizados) na aba Processos; painel por fase com Termo de Abertura, Defesa Prévia e Outras fases (soma = ativos) e conferência automática 'fases'.

## v30s (07/12/2026) — Multas e regra de reabertura
- Aba **Multas** (`multas.ts`, `MultasTab.tsx`): todo processo com Auto de Infração (andamento "FISC - AI - ...") tem multa; marca paga (andamento MULTA PAGA), cancelada, em dobro, REGULARIZADO; filtro por ano do AI; valor da multa e data de registro não existem na base → aviso para solicitar inclusão no relatório (texto pronto na aba).
- Estoque da meta: processo aberto até 30/09 que já teve fase final e voltou **conta** (andamentos posteriores valem), **exceto** se já teve Notificação de Débito (considerado finalizado). Em Ofício Recurso ao CFA sempre conta (regra anterior).
- v30s: tabela Processos mostra o andamento atual sob a fase 'Outras' (somente nela).

## Atualização v41 (08/12/2026)
- **Metas do setor** (`src/lib/sectorGoals.ts`, `SectorGoalsTab.tsx`): 9 metas, desmembramento por fiscal (1, 2, 3, 4, 7, 8), planilha Excel, apresentação PPTX (`sectorDeck.ts`) e vídeo (`sectorStoryboard` em `storyboard.ts`, opção no `VideoPanel.tsx`). Parâmetros em `SECTOR_GOALS` (`config.ts`); Projeto IA (Alexandre) fora da meta 4 e incluído nas metas 7 e 8 (`includeIAInFines: true`).
- **Multas** (`multas.ts`, `MultasTab.tsx`): todo processo com Auto de Infração tem multa; fase atual, último andamento, registro (REGULARIZADO), em dobro, paga.
- **Inadimplência PJ** (`recebimentos.ts`, `InadTab.tsx`, `inadDeck.ts`): cruza o CNPJ dos fiscalizados com o motivo Inadimplência, PJ, abertos em 2026, com o Relatório de Recebimentos (SISCAF). A última planilha fica no IndexedDB (chave `recebimentos`), com data de carregamento e data da pesquisa. Hiperlink para Processos; slides PPTX.
- **Regra do estoque**: processo reaberto que já teve Notificação de Débito conta como finalizado (Ofício Recurso ao CFA continua contando sempre).
- **Acesso**: todos os usuários usam tudo, cada um com as próprias planilhas no navegador. Só o administrador (dono/editor da página) publica o resumo do celular (`MobilePublishPanel`, regra `resumo` do db).
- **Layout**: tema claro e refinamento visual no fim de `src/styles.css` (blocos v32, v33, v38).
- Testes: `npx vitest run` (128). Alguns testes só rodam se existirem `/tmp/f14.xlsx` (base) e `/tmp/receb.xlsx` (recebimentos).
- Build: `npm run build:hosted` gera `dist-hosted/index.html` (arquivo único).

## Versão 42 (08/12/2026) — melhorias de uso
- **Título por seção**: depois do processamento, o topo mostra o nome da aba atual (ex.: "Metas do setor") no lugar de "Do upload ao relatório.".
- **Menos rolagem**: o cartão "Processamento concluído" aparece só na Visão geral; nas outras abas fica uma barra compacta (bases, registros, link "Resumo do processamento"). Trocar de aba volta ao topo da página.
- **Resultados mais rápidos**: os painéis aparecem assim que o cálculo termina; Excel, PDF e ZIP são montados em seguida, com indicador "gerando arquivos…". O indicador "processando…" aparece antes do cálculo começar.
- **Correção**: no "Desmembramento por fiscal" das Metas do setor (meta 4 em diante), a coluna Fiscal ficava cortada e inacessível em tabelas largas; agora a tabela rola na horizontal a partir da primeira coluna.
- CSS: `[hidden]` sempre esconde o elemento (antes, algumas classes com `display` o anulavam).
- Teste `sectorDeck.test.ts` com tempo limite de 60 s (gera dois PPTX e estourava os 5 s padrão).
- Nenhuma regra de negócio (estoque, meta, Ofício, fases) foi alterada.
- **Motivo PJ unificado** (`mergeMotive`, `PJ_MERGED` em `processData.ts`): "Falta de Registro - PJ" (e variações como "Falta de Registro PJ") passa a contar como "FALTA DE REGISTRO DE PESSOA JURÍDICA" em todo lugar (painel de motivos, filtros, relatórios, metas do setor, multas). Na base de teste: motivo PJ de 2026 740 → 742; Meta 1 (Prospecta PJ) 874 → 876. Teste: `motivo-pj.test.ts`.
- **Compartilhar** (`SharePanel.tsx`, `share.ts`, `SHARE_URL` em `config.ts`): botão no topo de todas as telas. Mostra o link da página como hiperlink (sistema completo `#completo` ou resumo do celular `#resumo`), com "Copiar link"; campo "E-mail do convidado" (um ou vários, validados) que monta o convite com o link, abre o programa de e-mail (`mailto:`) ou copia o texto. Lista de convidados só como lembrete, no `localStorage` deste navegador. A liberação de acesso continua sendo feita pelo dono no botão Compartilhar do claude.ai (a página não consegue liberar acesso). Se o endereço da página mudar, ajuste `SHARE_URL`. Teste: `compartilhar.test.ts`.

## Versão 43 (08/12/2026) — virada do ano e segurança
- **Meta de 2026 fecha em 31/12/2026** (`META_END`, `metaClosed`, `metaCutoff` em `meta.ts`): finalizações a partir de 01/01/2027 não contam para a meta de 2026 (antes contavam, pois o limite era a data-base). Vale para a meta por fiscal, a Visão do gestor, o fluxo do estoque, a conferência e a Meta 4 das Metas do setor. Depois de 31/12 os painéis mostram "Meta de 2026 encerrada" e "resultado final". Teste: `virada-ano.test.ts`.
- **Para 2027**: as regras novas (data do estoque, percentual, metas do setor) entram em `config.ts` (`META_YEAR`, `META_REFERENCE_DATE`, `OFICIO_PROJECTION_DATE`, `SECTOR_GOALS`) quando a coordenação definir. Nomes de arquivo e títulos das Metas do setor já usam `SECTOR_GOALS.year`; o ZIP usa o ano da data-base.
- **Segurança**: `dompurify` (via jspdf) e `image-size` (via pptxgenjs) forçados para versões corrigidas em `pnpm-workspace.yaml` (`overrides`). Pendente: `xlsx` 0.18.5 → 0.20.3, que só é distribuída pelo site da SheetJS: `pnpm add https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`.
- **Limpeza**: removidos `public/manus-routes.json` (ia junto na página publicada) e `app.config.ts` (sem uso); cálculos mensais sem uso em `App.tsx` removidos. Testes passam a usar `bases-referencia/Acompanhamento_10.xlsx` quando `/tmp/f14.xlsx` não existe (`__tests__/base-teste.ts`).
- **Criados com a IA** (v43): cartão no topo ("Criados com a IA", com "N ativos") e linha na Visão do gestor ("Projeto IA: X processos criados com a IA, Y ativos e Z finalizados"). Usa o recorte já existente "Alexandre — abertura pela IA" (`computeStatusDashboardRows`, tom `ai`), então Ativos = Ativos sem a IA + ativos da IA. Segue o filtro de ano. Teste: `criados-ia.test.ts`.
- `vite.config.ts`: o modo dev não pré-empacota `@resvg/resvg-js` (só dos testes). Apague `vite.config.js`/`.d.ts` se aparecerem (gerados pelo `tsc -b`): o Vite os lê antes do `.ts`.
- **Regra "criados pela IA" corrigida** (pedido do Alexandre, 08/12/2026): processo do fiscal do Projeto IA com número **/2025 em diante** (`IA_START_YEAR` em `config.ts`). Antes contava todo processo do Alexandre desde 2021, exceto os em Auto de Infração (1.802 na base 10; agora 833, conferido em Python). "Ativos sem a IA" = ativos − ativos da IA (vale também no resumo do celular). A meta de 70% não muda: o Alexandre continua sem meta (regra da meta).
- **Coluna Assunto / "PROJETO IA"** (08/12/2026): `parseFile` lê a coluna Assunto (`aliasMap.subject`) na base de andamentos ou numa **base complementar** (só número do processo + assunto/motivo, sem andamentos; antes esse arquivo era recusado). Processo com "PROJETO IA" no assunto = criado pela IA (`isProjetoIASubject`; números em `extras['#assunto-projeto-ia']`, `ProcessingResult.iaSubjectNumbers`). Sem nenhuma coluna Assunto carregada, vale a regra do ano (`IA_START_YEAR`). A base complementar fica salva no navegador com as demais. Meta: Alexandre segue sem meta em 2026. Teste: `assunto-ia.test.ts`.
- **Aba Bases** (`BasesTab.tsx`, primeira da lateral): lista as planilhas em uso (andamentos, bases complementares, recebimentos do SISCAF); incluir (arrastar ou clicar; mesmo nome substitui), remover uma planilha ou começar do zero (com confirmação). Cada mudança processa de novo sozinha (`updateBases` em `App.tsx`) sem sair da aba, e é salva no IndexedDB. Mostra quantos processos têm "PROJETO IA" no assunto. A tela inicial de carregamento, a restauração ao abrir a página e o carregamento de recebimentos na aba Inadimplência continuam iguais; a troca de recebimentos na aba Bases atualiza a aba Inadimplência (`reloadKey`).
- **Planilhas de relatório do SISDOC aceitas** (08/12/2026): "Relação de Processos" e "Processo de fiscalização" têm uma linha por processo; entram como base complementar (Assunto, Motivo). Leitura mais tolerante: formatos XLSM/XLSB além de XLSX/XLS/CSV/ODS (`SHEET_EXTENSIONS`); cabeçalho procurado nas 20 primeiras linhas; nome de coluna parecido ("Nº do processo", "Assunto do processo"); número "1/2026" cruzado com "00001/2026" (`canonicalProcess`); abas de filtros/geração ignoradas; mensagem de recusa lista as colunas encontradas. "Último Andamento" e "EtapaProcesso" **não** são lidos como andamentos. O motivo da base de andamentos tem prioridade; o da base complementar só preenche processo sem motivo. Aba Bases: botões de carregar em cada seção. Teste: `assunto-ia.test.ts`.
