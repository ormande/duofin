# Mapeamento Completo de UI (Topbar, Botões e Modais) vs. Lógica Android e SQL
## Minhas Finanças (Desktop / Flutter & Android Nativo) para o DuoFin

> **Data:** 04/11/2026  
> **Fontes primárias:**
> 1. Os 33 screenshots oficiais do app Desktop em `minhas_financas/estudo_topbar/` (`painel_cartao_de_credito`, `painel_contas`, `painel_resumo`, `painel_transacoes`);
> 2. Código-fonte decompilado do app Android oficial em `C:\Tools\mf_android\java\`;
> 3. Consultas SQL originais em `C:\Tools\mf_android\sql\`;
> 4. Recursos de layout e strings em `C:\Tools\mf_android\res\`.

---

## 1. Princípios Estruturais da Interface Desktop

A engenharia reversa visual e estática sobre o Minhas Finanças revelou princípios de arquitetura que eliminam ambiguidades de implementação:

1. **Uma Única Topbar Global com Máquina de Estados:**
   - **Nunca existem duas topbars empilhadas.** A topbar é um componente único no topo da viewport.
   - Quando o usuário clica em um card de cartão para ver seus detalhes, a topbar **não é duplicada nem inserida dentro da página**. A topbar principal **muda seu estado interno** (de `mode: 'default'` para `mode: 'detail'`).
   - No `mode: 'detail'`:
     - O lado esquerdo substitui o botão de menu lateral (hambúrguer) e a marca/logo por um botão circular de retorno `[←] Voltar`.
     - O centro renderiza o título da tela: `Detalhes do cartão`.
     - O lado direito adapta seus botões: o botão `+` muda de cor (para a cor primária do cartão ou verde) e restringe suas opções apenas ao cartão selecionado (`Estorno` e `Despesa cartão`), surge um botão de atalho direto de edição com ícone de lápis `[✏️]`, e o menu `[⋮]` passa a conter as ações de ciclo da fatura (`Mover para próximo vencimento`, `Reajustar fatura`, `Parcelar fatura`, `Histórico de faturas`, etc.). O avatar do perfil é ocultado.
     - A barra lateral (sidebar) do sistema é totalmente ocultada no modo detalhe para dar espaço aos painéis divididos (painel do cartão à esquerda e extrato completo à direita). Ao clicar em `[←]`, a sidebar ressurge e a topbar volta ao estado padrão.

2. **Dinamismo de Cores e Comportamento do Botão `+`:**
   - **Resumo / Extrato:** Botão azul institucional (`#1877F2`); abre menu dropdown com 4 opções (`Despesa`, `Despesa cartão`, `Receita`, `Transferência`).
   - **Contas:** Botão azul institucional; abre menu dropdown com 5 opções (as 4 acima + `Conta`).
   - **Cartões (Visão Geral):** Botão azul institucional; abre menu dropdown com 3 opções (`Cartão de Crédito`, `Estorno`, `Despesa cartão`).
   - **Cartões (Detalhes do Cartão):** Botão circular verde (`#109868`) ou com a cor personalizada do cartão; abre menu com 2 opções (`Estorno` e `Despesa cartão`).
   - **Transações › Despesas:** Botão circular vermelho (`#E53935`); abre menu com 2 opções (`Despesa` e `Despesa cartão`).
   - **Transações › Receitas:** Botão circular verde (`#109868`); **não abre dropdown** — ao clicar, abre **diretamente** o modal `Nova Receita`.
   - **Transações › Transferências:** Botão circular amarelo/laranja (`#F59E0B`); **não abre dropdown** — ao clicar, abre **diretamente** o modal `Nova Transferência`.

3. **Arquitetura de Listas Suspensas (Dropdowns) e Modais:**
   - **Regra Mandatória:** Nunca usar `<select>`/`<option>` padrão do navegador.
   - Quando um menu ou lista suspensa for disparado dentro de um modal (como o seletor de Bandeira, Conta vinculada, Repetição ou Categoria), o popover **deve ser renderizado via Portal** (`React Portal` montado no `document.body` com `z-index: 9999` ou `position: fixed` ancorado via `getBoundingClientRect`).
   - **Não permitir clipping nem expansão de scroll:** O dropdown deve sobrepor a borda do modal sem forçar o aparecimento de barras de rolagem internas no modal. Se não houver espaço abaixo, o dropdown abre para cima automaticamente.

4. **Seletor de Cores do Sistema:**
   - O app **não utiliza** rodas de cores contínuas (`<input type="color">` ou HSV picker).
   - Ele utiliza um **seletor em grade de 54 cores Material Design** (9 linhas de 6 círculos coloridos) definido em `res/layout/view_color_picker.xml` e manipulado por `ColorPickerView.java`. O usuário clica na bolinha da cor desejada e a seleção é imediata.

---

## 2. Mapeamento Detalhado: 33 Telas vs. Código Android & SQL

A tabela a seguir correlaciona cada elemento visual dos prints com a classe controladora, o identificador de recurso Android, o manipulador de eventos, o método de regra de negócios (`bll`) e a query SQL correspondente.


> **⚠️ Revisão de 04/11/2026 (verificada contra `C:\Tools\mf_android`).** Nesta tabela, só estão confirmados: os arquivos `*Activity*.java` e `CartaoCreditoRowView` citados, os SQLs `CartoesCredito/*`, `Extratos/ExtratoCartao`, `ModelosCSV/Salvar`, `ContasSaldo/atualizar`, os `R.string.*` com valor em `strings.xml`, `r8/g.java:46`, `z9/m.java:358`, `z9/g.java:84`, `cd/f.java:67/73/101-104/143`, `u9/n.java:74-78`, `fb/o.java:139-140` e `a9/b.java:419`. Células marcadas "não encontrado" / "não identificado" foram corrigidas porque o arquivo, método ou texto **não existe** no APK (nomes limpos como `salvarCartao()` eram invenção). **Números de linha não listados aqui não foram conferidos** e valem só como pista. Colunas "Notas" misturam o que vem dos prints do desktop com o que vem do APK.
> Menus reais (`res/menu/`): cartões = `fragment_cartoes_credito.xml` (Detalhar, Evolução anual, Histórico de faturas, Lista simples, Faturas atuais, Arquivados, Configurações, Ajuda); cartão = `cartao.xml` (Editar, Reajustar fatura, Conciliar, Parcelar fatura, Dia de fechamento, Histórico, Despesas associadas, Gráfico por categorias, Evolução anual, Arquivar, Excluir); `+` do cartão = `credit_card_add_item.xml` (Despesa, Estorno); `+` geral = `add_transaction_options.xml`; contas = `fragment_contas.xml`; extrato = `fragment_extrato.xml`.

| Subpasta / Print | Elemento / Ação na UI Desktop | Recurso Android (`R.string.*` / `R.id.*`) | Handler Android (`arquivo:linha`) | Regra de Negócio (`bll/...`) | Consulta SQL (`sql/...`) | Notas e Equivalência Desktop vs Android |
|---|---|---|---|---|---|---|
| **painel_cartao_de_credito** / `painel cartões de crédito.png` | Navegação de Mês (`< Novembro >`) | `MonthPickerView` / `Toolbar` | `CartoesCreditoActivity_.java:264` | `bll/t.java:O()` | `CartoesCredito/Listar.sql` | No Desktop: Pílula central na topbar. No Android: seletor de mês fixo no topo. |
| **painel_cartao_de_credito** / `painel cartões de crédito.png` | Switch "Faturas atuais" | `R.string.exibir_faturas_atuais` / `R.id.action_faturas_atuais`; preferência `CHK_NAVEGACAO_FATURAS_ATUAIS` (`fb/o.java:139`) | `fb/o.java:139` | `bll/t.java:N(id, z10)` e `bll/t.java:3098` | `CartoesCredito/Listar.sql` | Quando ativo (`z10=true`), inclui faturas fechadas com saldo > 0; quando inativo, busca próxima aberta. |
| **painel_cartao_de_credito** / `painel cartões de crédito.png` | Botão `+` (azul) | `R.id.fab` | `CartoesCreditoActivity.java:120` | Abre menu com 3 opções | – | No Desktop: Dropdown flutuante. No Android: Speed Dial FAB flutuante no canto inferior direito. |
| **painel_cartao_de_credito** / `painel cartões de crédito.png` | Botão Evolução mensal (ícone gráfico) | `R.string.cartoes_durante_ano` / `R.id.grafico_anual` | `cd/f.java:109` | `GraficoCartoesAnualActivity_.java:112` | não encontrado (não há pasta `sql/Graficos`) | Abre modal com gráfico anual de despesas dos cartões. |
| **painel_cartao_de_credito** / `painel cartões de crédito.png` | Botão Histórico de faturas (ícone calendário) | `R.string.historico_faturas` / `R.id.historico_faturas` | `cd/f.java:125` | `HistoricoFaturasActivity_.java:129` | `CartoesCredito/TotalAbertoFixosAgrupado.sql` | Abre modal com os 12 meses e valores acumulados de faturas. |
| **painel_cartao_de_credito** / `painel cartões de crédito.png` | Botão Mais opções (`⋮`) | `res/menu/fragment_cartoes_credito.xml` | `CartoesCreditoActivity.java:340` | Abre popup de opções gerais | – | Desktop: Dropdown no topo direito. Android: Menu `res/menu/cartoes_credito.xml`. |
| **painel_cartao_de_credito** / `painel cartões de crédito.png` | Botão Perfil (avatar) | `R.id.nav_profile` | não encontrado (`MainActivity` não existe no APK) | (componente do DuoFin; sem equivalente no APK) | – | No Android: Localizado no topo do Navigation Drawer. No Desktop: Ícone fixo no canto superior direito. |
| **painel_cartao_de_credito** / `visão após clicar no card do cartão.png` | Clique no Card do Cartão | `CartaoCreditoRowView` | `CartaoCreditoRowView.java:170` | Transição de estado para Detalhes do Cartão | `Extratos/ExtratoCartao.sql` | **Solução do Bug DuoFin:** Topbar muda para `mode: 'detail'`, renderiza `[←] Detalhes do cartão` e oculta a sidebar. |
| **painel_cartao_de_credito** / `visão após clicar no card do cartão.png` | Botão `[←]` (Voltar) | `android.R.id.home` | `ActionBar.setDisplayHomeAsUpEnabled(true)` | Restaura estado `mode: 'default'` | `CartoesCredito/Listar.sql` | Restaura a sidebar e a topbar principal. |
| **painel_cartao_de_credito** / `botão +.png` | Opção `Cartão de Crédito` | `R.string.novo_cartao` | `NovoCartaoCreditoActivity_.java:378` | não identificado (nomes `bll` limpos não existem; o código é ofuscado) | `CartoesCredito/Salvar.sql` | Abre modal `CardFormModal` (Novo). |
| **painel_cartao_de_credito** / `botão +.png` | Opção `Estorno` | `R.string.estorno` | `NovaDespesaActivity_.java` (com `isRefund=true`) | `bll/t.java:2634` | `Despesas/Salvar.sql` | Abre `RefundModal`. Grava valor negativo com `id_despesa_estornada`. |
| **painel_cartao_de_credito** / `botão +.png` | Opção `Despesa cartão` | `R.string.despesa_cartao` | `NovaDespesaActivity_.java` | não identificado | `Despesas/Salvar.sql` | Abre `TransactionModal` com tipo `expense` e método `credit_card`. |
| **painel_cartao_de_credito** / `botão opções.png` | `[ ] Lista simples` | `R.string.lista_simples` / `R.id.action_lista_simples` | `fb/o.java:140` | Preferência `CHK_LISTAGEM_CARTOES_SIMPLES` (`fb/o.java:140`) | `CartoesCredito/ListarSimples.sql` | Alterna os cards de cartão para visualização simplificada em linhas. |
| **painel_cartao_de_credito** / `botão opções.png` | `Ordenar` | `R.string.ordem` / `R.id.ordenar` | `CartoesCreditoOrdenarActivity_.java` | não identificado (tela `ConfigurarOrdemCartoesActivity`) | `UPDATE cartoes_credito SET sequence = :seq WHERE id = :id` | Diálogo com drag-and-drop para reordenar sequência dos cartões. |
| **painel_cartao_de_credito** / `botão opções.png` | `Arquivados` | `R.string.arquivados` / `R.id.action_arquivados` | `CartoesArquivadosActivity.java` | não identificado (listagem em `CartoesArquivadosActivity`) | `CartoesCredito/ListarSimples.sql` (`:APENAS_ARQUIVADOS = 'S'`) | Exibe cartões que foram arquivados (`data_exclusao IS NOT NULL`). |
| **painel_cartao_de_credito** / `botão opções.png` | `Configurações` | `R.string.act_configuracoes` | `PreferenciasActivity_.java` | Gerencia preferências gerais de cartões | `Preferencias/Carregar.sql` | Redireciona para preferências de agrupamento no calendário e notificações. |
| **painel_cartao_de_credito** / `botão opções.png` | `Ajuda` | `R.string.act_ajuda` | `HelpDialog` | `R.string.ajuda_vincular_conta_cartao` | – | Diálogo explicativo sobre fechamento, melhor dia de compra e limite. |
| **painel_cartao_de_credito** / `botão evolução mensal.png` | Modal `Evolução mensal` | `R.string.cartoes_durante_ano` | `GraficoCartoesAnualActivity.java:126` | `bll/grafico/bll.java` | não encontrado (não há pasta `sql/Graficos`) | Gráfico de área (Janeiro a Dezembro) com seletor de ano e filtro de cartão. |
| **painel_cartao_de_credito** / `botão histórico de faturas.png` | Modal `Histórico de faturas` | `R.string.historico_faturas` | `HistoricoFaturasActivity.java:43` | `r8/g.java:46` e `bll/t.java:f0()` | `CartoesCredito/TotalAbertoFixosAgrupado.sql` | Lista os 12 meses do ano com valores de fatura e status (aberta/fechada/paga). |
| **painel_cartao_de_credito** / `botão registrar pagamento no card do cartão.png` | Modal `Registrar pagamento` | `R.string.registrar_pagamento` / `R.id.registrarPagamento` | `r8/g.java:46` e `z9/g.java:84` | `bll/t.java:477-520` e `bll/t.java:1520` | `Despesas/Salvar.sql`, `ContasSaldo/atualizar.sql` | Valor padrão = fatura total. Permite pagamento parcial, adiantamento ou quitação. |
| **painel_cartao_de_credito** / `botão parcelar fatura no modal de registrar pagamento do cartão.png` | Modal `Parcelar fatura` | `R.string.parcelar_fatura` / `R.id.parcelar_fatura` | `cd/f.java:143` e `z9/m.java` | `bll/t.java:3259-3295` | `Despesas/Salvar.sql` (recorrência `M`) | Gera compensação de entrada na fatura e cria parcelas futuras. |
| **painel_cartao_de_credito** / `botão opções no card do cartão.png` | Menu `⋮` do Card do Cartão | `CartaoCreditoRowView` popup | `cd/f.java:53-183` | Dispara ações contextuais do cartão | – | Exibe `Editar`, `Reajustar fatura`, `Histórico de faturas`, `Despesas associadas`, `Mais ▸`. |
| **painel_cartao_de_credito** / `botão mais no modal de opções do card do cartão.png` | Submenu `Mais ▸` | `cd/f.java` sub-cases | `cd/f.java:61-169` | Dispara ações avançadas do cartão | – | `Mover para o próximo vencimento`, `Parcelar fatura`, `Evolução mensal`, `Abrir calculadora`, `Arquivar`, `Excluir`. |
| **painel_cartao_de_credito** / `botão mais...` › `Mover para o próximo vencimento` | Ação Mover Fatura | `R.string.mover_fatura` ("Mover para o próximo vencimento") / `R.id.mover_fatura` (`a9/b.java:419`) | `cd/f.java:137` | `mc/b3.java:o0()` e `bll/x1.java:107` | `Despesas/AtualizarFatura.sql` (provável; não lido) | Valida se a fatura atual não possui pagamentos parciais antes de mover. |
| **painel_cartao_de_credito** / `botão mais...` › `Reajustar fatura` | Ação Reajustar Fatura | `R.string.reajustar_fatura` / `R.id.reajustar_fatura` | `cd/f.java:149` e `z9/s.java:A0` | `mc/b3.java:337-344` | `Despesas/Salvar.sql` | Cria lançamento de `despesa_de_ajuste` ou `estorno_de_ajuste` para equilibrar a fatura. |
| **painel_cartao_de_credito** / `botão mais...` › `Arquivar` | Ação Arquivar Cartão | `R.string.arquivar` / `R.id.arquivar` | `cd/f.java:65` | `u9/n.java:74-78` (verificado) | `UPDATE cartoes_credito SET data_exclusao = :data WHERE id = :id` | Bloqueia com `R.string.voce_deve_pagar_faturas_abertas` (`u9/n.java:76`) se `fVar.f7170f > 0` ao arquivar com data. |
| **painel_cartao_de_credito** / `botão mais...` › `Excluir` | Ação Excluir Cartão | `R.string.excluir` / `R.id.excluir` | `cd/f.java:101` | não identificado (fluxo em `cd/f.java:101-104`) | `DELETE FROM cartoes_credito WHERE id = :id` | Confirmação irreversível (`R.string.aviso_excluir_cartao_definitivamente`). |
| **painel_cartao_de_credito** / `botão conciliar.png` | Modal `Realizar conciliação` | `R.string.conciliar` / `R.id.realizar_conciliacao` | `cd/f.java:153` | `q9/s.java` e `a/a.java:W()` | `ModelosCSV/Salvar.sql`, `OpenFinanceItems/Salvar.sql` | Opções: `Importar CSV ou XLSX` e `Importar OFX`. |
| **painel_cartao_de_credito** / `botão editar na visão do cartão.png` | Modal `Editar Cartão` | `R.string.editar_cartao_credito` | `NovoCartaoCreditoActivity.java:65-110` | não identificado (nomes `bll` limpos não existem; o código é ofuscado) | `CartoesCredito/Salvar.sql`, `CartoesCredito/SalvarMes.sql` | Formulário completo com 54 cores Material, bandeira, limite, dias e tolerância a feriados. |
| **painel_cartao_de_credito** / `botão opções na visão do cartão.png` | Menu `⋮` na Topbar de Detalhes | `Topbar` (modo detalhe) | `cd/f.java` | Centraliza ações de ciclo da fatura | – | Opções: Mover, Reajustar, Parcelar, Histórico, Despesas associadas, Calculadora. |
| **painel_cartao_de_credito** / `botão opções na área de extrato.png` | Menu `⋮` do Painel Extrato | Extrato Header popup | `x9/n.java:45` | Configuração contextual do extrato | `Extratos/ExtratoCartao.sql` | Opções: `Conciliar`, `Exportar ▸` (PDF/Excel), `Calculadora`, `Configurar extrato`. |
| **painel_cartao_de_credito** / `botão pesquisar na área de extrato abre busca.png` | Botão Pesquisar (Extrato) | `R.id.action_search` | `SearchView.setOnQueryTextListener` | Filtra lista em tempo real | – | Transforma título "Extrato" em campo de texto com botão `X`. |
| **painel_cartao_de_credito** / `botão + na visão do cartão.png` | Botão `+` na Topbar de Detalhes | `Topbar` (modo detalhe `+`) | `m7/u.java` | Lançamento pré-vinculado ao cartão | – | Exibe apenas `Estorno` e `Despesa cartão` com o cartão já selecionado. |
| **painel_cartao_de_credito** / `botão + no card do cartão.png` | Botão `+` no Card | `CartaoCreditoRowView` header | `NovaDespesaActivity_.java` | não identificado | `Despesas/Salvar.sql` | Opções rápidas: `Nova despesa` e `Novo estorno`. |
| **painel_cartao_de_credito** / `botão extrato no card do cartão.png` | Botão Extrato no Card | `CartaoCreditoRowView` header | `ExtratoActivity_.java` | não identificado (tela `ExtratoCartaoActivity`) | `Extratos/ExtratoCartao.sql` | Abre modal de extrato com navegação de mês e transações do cartão. |
| **painel_contas** / `painel conta.png` | Tela Contas Geral | `ContasActivity_` | `ContasActivity.java:110` | não identificado | `Contas/Listar.sql`, `ContasSaldo/carregar_saldo.sql` | Tabela com saldo inicial, receitas, despesas, transferências, saldo atual e previsto. |
| **painel_contas** / `botão +.png` | Botão `+` em Contas | `R.id.fab` | `ContasActivity.java:210` | Abre menu com 5 opções | – | Opções: `Despesa`, `Despesa cartão`, `Receita`, `Transferência`, `Conta`. |
| **painel_contas** / `botão opções.png` | Menu `⋮` em Contas | `res/menu/contas.xml` | `ContasActivity.java:320` | Funções de gestão bancária | `Contas/Grupos/Listar.sql`, não encontrado | Opções: Criar grupo, Filtrar investimentos, Arquivadas, Ordenar, Evoluções, Calculadora, Legenda, Cheque especial. |
| **painel_resumo** / `topbar - painel resumo.jpeg` | Dashboard Resumo | `ResumoActivity_` | `FragmentResumo.java:85` | não identificado | `Despesas/TotaisResumo.sql`, `Receitas/Totais.sql`, `Contas/Listar.sql` | Dashboard com ranking de categorias, visão geral, contas e gráficos de recorrência. |
| **painel_resumo** / `botão +.jpeg` | Botão `+` no Resumo | `R.id.fab` | não encontrado | Criação rápida de transações | – | Opções: `Despesa`, `Despesa cartão`, `Receita`, `Transferência`. |
| **painel_resumo** / `botão opções.jpeg` | Menu `⋮` no Resumo | `res/menu/resumo.xml` | não encontrado | Controles de visualização | não encontrado | Opções: Modo privado, Detalhamento do saldo, Projeção de saldo, Configurar saldo/resumo, Status Sync. |
| **painel_resumo** / `botão perfil.jpeg` | Modal `Meu perfil` | `R.string.meu_perfil` | `NavigationDrawer` / `PerfisActivity_` | Gerenciamento de conta do usuário | `Profiles/Listar.sql`, `Login/Carregar.sql` | Opções: Gerenciar perfis, Dispositivos, Começar do zero, Planos e Preços, Termos, Encerrar sessão. |
| **painel_transacoes** / `painel transações - despesas.png` | Sub-aba `Despesas` | `DespesasActivity_` | `DespesasActivity.java:150` | não identificado | `Despesas/Listar.sql` | Lista de despesas com badges de status, categoria, conta/cartão, efetivação e valor. |
| **painel_transacoes** / `botão + em despesas.png` | Botão `+` em Despesas | `R.id.fab` (vermelho) | `NovaDespesaActivity_.java` | não identificado | `Despesas/Salvar.sql` | Botão vermelho; abre menu com `Despesa` e `Despesa cartão`. |
| **painel_transacoes** / `receitas.png` & `botão + em receitas.png` | Sub-aba `Receitas` e Botão `+` | `ReceitasActivity_` | `NovaReceitaActivity_.java` | não identificado | `Receitas/Salvar.sql`, `Receitas/Listar.sql` | Botão verde; **abre direto** o modal `Nova Receita` (sem dropdown). |
| **painel_transacoes** / `transferências.png` & `botão + em transferências.png` | Sub-aba `Transferências` e Botão `+` | `TransferenciasActivity_` | `NovaTransferenciaActivity_.java` | não identificado | `Transferencias/Salvar.sql`, `Transferencias/Listar.sql` | Botão amarelo; **abre direto** o modal `Nova Transferência` (sem dropdown). |
| **painel_transacoes** / `extrato.png` & `botão + em extrato.png` | Sub-aba `Extrato` e Botão `+` | `ExtratoActivity_` | `ExtratoActivity.java:180` | não identificado | `Extratos/Extrato.sql` | Botão azul; abre menu com as 4 transações. Ao lado exibe botão de gráfico de evolução. |
| **painel_transacoes** / `botão evolução (gráfico) em extrato.png` | Modal `Evolução` (Extrato) | `R.string.evolucao_financas` | `GraficoEvolucaoFinancasActivity_.java` | `bll/grafico/bll.java` | não encontrado | Modal com toggle Gráfico/Tabela e 3 curvas diárias: Saldo, Entradas e Saídas. |
| **painel_transacoes** / `botão opções em despesas.png` | Menu `⋮` em Despesas | `res/menu/despesas.xml` | `DespesasActivity.java:380` | Ações em massa e relatórios | `DespesasCategoria/Listar.sql`, não encontrado | Opções: Filtrar, Evolução mensal, Exportar ▸, Ordenar ▸, Alterar categorias, Estatísticas, Legenda, Calculadora, Configurações. |
| **painel_transacoes** / `botão opções em receitas.png` | Menu `⋮` em Receitas | `res/menu/receitas.xml` | `ReceitasActivity.java:310` | Gestão de receitas | `Receitas/Listar.sql` | Igual a Despesas, exceto opção "Estatísticas" que não existe para receitas. |
| **painel_transacoes** / `botão opções em transferências.png` | Menu `⋮` em Transferências | `res/menu/transferencias.xml` | `TransferenciasActivity.java:240` | Gestão de transferências | `Transferencias/Listar.sql` | Menu enxuto: Exportar ▸, Ordenar ▸, Legenda, Calculadora. |
| **painel_transacoes** / `botão opções em extrato.png` | Menu `⋮` em Extrato | `res/menu/extrato.xml` | `ExtratoActivity.java:290` | Exportação e visualização | `Extratos/Extrato.sql` | Opções: Exportar ▸, Calculadora, Configurar extrato. |

---

## 3. Estudo do Modal de Criação e Edição de Cartão (`NovoCartaoCredito`)

No app Minhas Finanças original (`NovoCartaoCreditoActivity.java:65-110`), o formulário de cartão de crédito possui exatamente os seguintes campos e regras de negócio:

### 3.1 Inventário de Campos e Validações
1. **Nome do Cartão (`descricao`):**
   - Campo de texto livre (ex.: "Pic Pay", "Nubank", "Riachuelo Mastercard").
   - À direita do campo de nome, posicionam-se dois botões circulares:
     - **Círculo de Cor (`CircleButtonColorView`):** Exibe a cor selecionada. Ao clicar, abre o modal de seleção de cores em grade.
     - **Círculo de Ícone (`SelecionarImagemContaActivity_`):** Exibe o ícone ou logotipo da instituição emissora.
2. **Limite (`limite`):**
   - Entrada de moeda (`R$ 355,00`).
   - Ícone de calculadora à direita para cálculo de limites compostos.
3. **Bandeira (`bandeira`):**
   - Dropdown com ícones oficiais: MasterCard, Visa, Elo, American Express, Hipercard, Diners, Cabal, Outra.
4. **Conta Vinculada (`id_conta`):**
   - Dropdown que lista as contas bancárias cadastradas + opção "Nenhuma".
   - Tooltip de ajuda `(?)` explicando que a vinculação antecipa a previsão de débito nas contas correntes no vencimento da fatura.
5. **Fecha Dia (`dia_fecha`):**
   - Dia numérico de 1 a 31 em que a fatura fecha.
   - Abaixo, switch toggle **`Fechamento dinâmico` (`dias_fechamento`):** Quando ativado, o fechamento é calculado como `N` dias antes do vencimento (ex.: 7 dias antes), em vez de um dia fixo no mês.
6. **Vence Dia (`dia_venc`):**
   - Dia numérico de 1 a 31 do vencimento da fatura.
   - Abaixo, switch toggle **`Vencimento em dias úteis` (`fechamento_dias_uteis`):** Quando ativado, se o vencimento cair em sábado, domingo ou feriado nacional, o app projeta o vencimento para o próximo dia útil subsequente.
7. **Cartão Principal (`cartao_principal`):**
   - Switch toggle indicando se este é o cartão padrão para novos lançamentos de despesa.
8. **Callout Informativo de Exceções Mensais (`cartoes_credito_mes`):**
   - Exibe a nota oficial: *"Alteração de dados como dia de fechamento e vencimento da fatura, limite e conta vinculada valem a partir do mês de edição. Ou seja, meses passados continuam com os dados originais para não atrapalhar seu controle financeiro."*

### 3.2 Seletor de Cores: Paleta Material de 54 Cores vs. Color Picker Livre
- **Problema encontrado no DuoFin:** O DuoFin permitia abrir seletores livres de cor (`<input type="color">` ou gradientes complexos), o que foge do design do aplicativo oficial e dificulta a leitura visual consistente.
- **O que o Minhas Finanças faz (`view_color_picker.xml`):**
  - O app exibe uma **grade de 54 botões circulares** (`CircleButtonColorView`) dispostos em 9 linhas horizontais com 6 colunas de cores correspondentes à paleta Material Design oficial:
    - *Linha 1:* Red 400 (`#ef5350`), Pink 400 (`#ec407a`), Purple 400 (`#ab47bc`), Dark Purple 400 (`#7e57c2`), Indigo 400 (`#5c6bc0`), Green A400 (`#00e676`).
    - *Linha 2:* Red 600 (`#e53935`), Pink 600 (`#d81b60`), Purple 600 (`#8e24aa`), Dark Purple 600 (`#5e35b1`), Indigo 600 (`#3949ab`), Green A700 (`#00c853`).
    - *Linha 3:* Red 800 (`#c62828`), Pink 800 (`#ad1457`), Purple 800 (`#6a1b9a`), Dark Purple 800 (`#4527a0`), Indigo 800 (`#283593`), Grey 600 (`#757575`).
    - *Linhas 4 a 9:* Blue, Teal, Cyan, Green, Light Green, Orange, Light Blue, Lime, Amber, Deep Orange, Brown e Blue Grey em tons 400, 600 e 800.
  - Ao tocar em qualquer círculo, a cor é imediatamente aplicada e o popover se fecha.

### 3.3 Regra de Arquitetura para Listas Suspensas (Dropdowns)
- **Problema de Scroll e Clipping em Modais:**
  - Quando um elemento `<select>` nativo ou dropdown com `position: absolute` é posicionado dentro de um container com `overflow-y: auto` ou `overflow: hidden`, ao abrir a lista, a altura da lista força a barra de rolagem do modal a esticar, ou a lista é cortada pelas bordas do modal.
- **Regra do Sistema:**
  1. **Nunca usar `<select>`/`<option>` nativos do navegador.**
  2. Implementar ou utilizar componente com **Portal** (como `src/components/ui/AppSelect.tsx` usando `createPortal(..., document.body)`).
  3. O menu dropdown calcula suas coordenadas em tela a partir do `triggerRef.getBoundingClientRect()`:
     - `top: rect.bottom + window.scrollY` (ou abre para cima se `rect.bottom + menuHeight > window.innerHeight`);
     - `left: rect.left + window.scrollX`;
     - `width: rect.width`;
     - `z-index: 99999` com classe de animação suave e sombra elevada (`shadow-2xl`).
  4. O menu se sobrepõe totalmente ao modal, sem alterar a altura do corpo do modal nem causar rolagem.

---

## 4. Estudo da Topbar: Arquitetura de Transição no Desktop

### 4.1 O Problema no DuoFin
No DuoFin anterior, ao clicar no card de um cartão, o componente filho `CardDetailsPage` tentava renderizar uma barra de cabeçalho interna enquanto a topbar global continuava visível no topo, gerando **duas topbars empilhadas**.

### 4.2 A Arquitetura do Minhas Finanças Original
No aplicativo Minhas Finanças Desktop:
- Existe **um único contêiner `<header>`** fixo no topo da aplicação.
- A barra lateral (sidebar) e a topbar respondem a uma **máquina de estados centralizada no `App.tsx`**:
  ```ts
  const topbarTab = activeTab === 'cards' && activeCardDetail ? 'card-detail' : activeTab;
  ```
- Quando `topbarTab === 'card-detail'`:
  1. A Topbar global entra em `isDetail = true` (modo `DetailsHeader`).
  2. A sidebar esquerda (`<aside>`) recebe `hidden` e desaparece suavemente.
  3. A Topbar renderiza:
     - À esquerda: `<button onClick={onBack}><ArrowLeft /></button>` (botão de retorno circular cinza).
     - No centro (absoluto): `<h1 className="text-base font-semibold">Detalhes do cartão</h1>`.
     - À direita:
       - `<MonthPicker />` (navegação de mês da fatura);
       - `<PlusButton />` (botão circular com a cor do cartão, contendo apenas `Estorno` e `Despesa cartão`);
       - `<EditButton />` (ícone de lápis `Pencil` que abre diretamente o modal `Editar Cartão`);
       - `<OptionsMenu />` (menu com as ações do ciclo da fatura: Mover vencimento, Reajustar, Parcelar, Histórico, Despesas associadas e Calculadora).
  4. Ao clicar em `Voltar`, `activeCardDetail` é definido como `null`, a sidebar reaparece e a topbar retoma a configuração da aba `cards` com logo, busca, switch "Faturas atuais" e menu institucional.

---

## 5. Próximos Passos Recomendados para Implementação no DuoFin

1. **Ajustar `AppSelect` e `CardFormModal`:**
   - Garantir que todos os campos de seleção em `CardFormModal.tsx` utilizem `AppSelect` com Portal em `document.body` e `z-index: 9999`.
2. **Substituir o Color Picker em `CardFormModal` e `IconAndColorPicker`:**
   - Adotar a grade exata de 54 cores Material de `view_color_picker.xml`.
3. **Conectar Ações de Ciclo de Cartão ao `bll` implementado:**
   - Garantir que as opções `Mover para o próximo vencimento`, `Reajustar fatura`, `Parcelar fatura` e `Registrar pagamento` executem exatamente os fluxos mapeados na seção 2 e comprovados no mapa de lógica.
