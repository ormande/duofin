# Mapa da lógica do Minhas Finanças (versão desktop Windows 1.2610.458)

> Documento de referência para o DuoFin. Reúne o que foi **verificado** no app instalado e separa
> claramente o que é **prova** do que é **pista** ou **desconhecido**.
> Substitui, no que for conflitante, as regras de fatura de `ENGENHARIA_REVERSA_MINHAS_FINANCAS_CARTOES.md`.

## 1. Como ler este documento

| Selo | Significa | Fonte |
|:-:|---|---|
| ✅ | **Comprovado** | Esquema do banco SQLite, triggers ou dados reais do app |
| 🟡 | **Pista** | Só o nome de classe, arquivo ou string no `app.so`; o comportamento é suposição |
| ❓ | **Desconhecido** | Precisa do código Dart decompilado (Blutter) ou de teste no app |

Limite importante: do `app.so` (Flutter AOT) saem **nomes e estrutura**, não o cálculo. As fórmulas saem
do código decompilado: o **app Android** (nativo) foi decompilado e rendeu regras comprovadas (seção 9).

## 2. Arquitetura do app original

O binário lista **1.441 arquivos Dart**. Distribuição por camada:

| Camada | Arquivos | Papel (pelo nome) |
|---|--:|---|
| `ui` | 640 | Telas, diálogos, componentes |
| `firebase` | 156 | Sincronização em nuvem |
| `model` | 139 | Entidades |
| `ia` | 95 | Assistente de IA |
| `business` | 63 | **Regras de negócio** (uma classe por entidade + "guards") |
| `util` | 58 | Cálculos puros (`util/finances` é o coração) |
| `repository` | 52 | Acesso ao SQLite (uma classe por tabela) |
| `open_finance` | 49 | Importação bancária |
| `exportation` | 49 | CSV/PDF |
| `event` | 39 | Barramento de eventos entre telas |
| `manager` | 24 | Serviços (backup, notificações, PIN, cotações) |

Padrão em cadeia: **UI → `*_business` (regras + guards) → `*_repository` (SQL) → SQLite**, com eventos
(`*_changed_event`) avisando as telas para recarregar.

### Lição de arquitetura para o DuoFin
O app original usa eventos para mandar as telas se atualizarem (`refresh_data_event`, `conta_changed_event`,
`cartao_changed_event`, `orcamento_changed_event`…). ✅ (nomes). No DuoFin (React) o equivalente é
**estado único derivado**: toda tela calcula a partir do mesmo `workspace`, sem eventos manuais.
Isso já é mais simples e deve ser mantido.

## 3. Modelo de dados: o que se liga a quê

O banco tem **50 tabelas de dados** (mais 2 internas do SQLite) e declara chaves estrangeiras em apenas uma (`orcamentos_agrupamento`).
Todas as outras ligações são por convenção `id_*` (lógica no código, não no banco). ✅

```
profiles ─┬─ contas ── contas_cat            (categoria de conta, flags de exibição)
          │     └─ contas_saldo              (saldo inicial por mês/ano)
          ├─ cartoes_credito ── cartoes_credito_mes   (exceções por mês)
          ├─ despesas ──┬─ despesas_cat / despesas_subcat
          │             ├─ despesas_cat_valor        (divisão por categoria)
          │             └─ despesas_fixas            (ocorrências mensais)
          ├─ receitas ──┬─ receitas_cat / receitas_subcat
          │             └─ receitas_fixas
          ├─ transferencias ── transferencias_fixas
          ├─ orcamentos ──┬─ orcamentos_mensal       (meta/efetivado/pendente por mês)
          │               ├─ orcamentos_agrupamento  (pai/filho)
          │               └─ orcamentos_categorias / _cartoes / _tags
          ├─ objetivos ── objetivos_dep              (depósitos)
          ├─ emprestimos ── emprestimos_vinculos / _transacoes
          ├─ tags ── tags_transacoes                 (polimórfica: id_transacao + tipo_transacao)
          └─ filtros ── filtros_contas / _cartoes / _categorias / _tags
```

Despesa, receita e transferência são **tabelas separadas** (não uma só com tipo). Cada uma tem seus
próprios campos de recorrência, parcelas, anexo e efetivação. ✅

## 4. Regras comprovadas (✅)

### 4.1 Todas as áreas
- **Exclusão lógica:** `data_exclusao` existe em despesas, receitas, transferências, contas, cartões,
  categorias e subcategorias. Nada é apagado de verdade. ✅
- **Flags por lançamento** que tiram o item de partes do sistema: `somar_total` (entra nos totais),
  `considerar_estatistica` (entra nas estatísticas), `ignore_orc` (ignora orçamento), `contabilizar`.
  Cada uma é independente. ✅
- **Flags por categoria:** `not_dash`, `not_resume`, `not_balance` (fora do painel, do resumo e do saldo).
  Existem também em `contas_cat`. ✅
- **Multimoeda:** colunas `currency` e `cotacao` nos lançamentos, tabela `cotacoes`. ✅
- **Tags polimórficas:** `tags_transacoes(id_transacao, tipo_transacao, id_tag)` serve a despesas,
  receitas e transferências. ✅
- **Diário de ações:** `transaction_action_journal(action_id, owner_id, device_id, context, action, date)`.
  Registra operações por dispositivo. ✅ (estrutura) / 🟡 (uso: idempotência e sincronização).

### 4.2 Contas
- Saldo inicial **por mês**: `contas_saldo(id_conta, mes, ano, si, si_custom, cheque_especial)`. ✅
- Flags de exibição: `exibir_resumo`, `exibir_saldo`, `somar_total`, `padrao`, `fav`. ✅
- Tipos/atributos: `investimento`, `liquidacao`, `cheque_especial`, `currency`, `subtype`. ✅
- **Agrupamento:** `id_conta_pai`, `conta_pai`, `somar_todas_contas_agrupadas` (conta-pai que agrega
  filhas). Corresponde ao "Criar grupo" do DuoFin. ✅

### 4.3 Transações
- **Parcelamento = uma linha por parcela:** `num_parcela` / `num_parcelas`, com a `data` avançando 1 mês por
  linha (verificado: compra em 19x gerou 19 linhas, uma por mês). ✅
- **Recorrência** em `recorrencia`: `'M'` (parcelada/mensal), `'F'` (fixa), `'N'` (única). ✅
- **Status** da despesa: `pd` (pendente) e `pg` (paga). Receita usa `efetivado`. ✅
- **Divisão por categoria:** `despesas_cat_valor` tem **uma linha por despesa mesmo sem divisão** (82 de 82)
  e permite várias (categoria, subcategoria, valor) por despesa. ✅
- **Fixas:** a despesa fixa não é pré-gerada por mês. Havia despesas `'F'` e **0 linhas** em
  `despesas_fixas`. Ou seja, a ocorrência mensal parece ser **calculada na hora** e só vira linha quando é
  alterada/paga. ✅ (observado) / 🟡 (interpretação).
- **Uma ocorrência por mês:** triggers apagam a ocorrência anterior do mesmo mês antes de inserir outra em
  `despesas_fixas`, `receitas_fixas`, `transferencias_fixas`. ✅ (triggers)
- **Cascata:** apagar uma despesa remove suas fixas e valores por categoria; apagar receita remove suas
  fixas; apagar transferência remove suas fixas; apagar objetivo remove seus depósitos. ✅ (triggers)
- **Transferência com encargo:** `id_desp_encargos` liga a transferência a uma despesa de taxa. ✅
- **Efetivação parcial:** `id_orig_parcial` e `dt_orig_parcial` ligam uma parcela efetivada à original. ✅
  (estrutura) / ❓ (regra)

### 4.4 Cartões
- Configuração em `cartoes_credito` (`dia_fecha`, `dia_venc`, `dias_fechamento`, `fechamento_dias_uteis`,
  `limite`, `id_conta`, `conta_vinculada`). ✅
- Exceções por mês em `cartoes_credito_mes(id_cartao, mes, ano, dia_fecha, dia_venc, limite, fatura_paga)`.
  Sem exceção, vale a configuração do cartão. ✅
- **A fatura não é gravada.** `despesas.dados_fatura` e `data_evento` estão **nulos em todas as 82
  despesas**; a fatura é calculada a partir de `data` e das configurações. ✅
- Despesas de cartão usam `id_cartao_credito`; as demais usam o valor `'-1'` (não NULL). ✅
- Existem `adiantamento_fatura` e `id_despesa_estornada` na despesa (estorno aponta para a original). ✅
  (estrutura) / ❓ (regra)

### 4.5 Orçamentos
- Meta por mês em `orcamentos_mensal(meta, efet, pend, data)`: guarda **meta, efetivado e pendente** por
  mês. ✅
- Meta pode ser **percentual da receita**: `perc_receitas`, `base_receita_referencia`,
  `id_orcamento_receita_referencia`. ✅
- Alerta: `perc_alerta`, `notify_over`. ✅
- Agrupamento pai/filho (`orcamentos_agrupamento`) e escopo por categorias, cartões e tags
  (`orcamentos_categorias/_cartoes/_tags`, `tipo_logica_tags`). ✅

### 4.6 Objetivos
- `meta`, `saldo_inicial`, `expec` (expectativa), `realizado`, `data_realizado`, `id_conta` (conta ligada);
  depósitos em `objetivos_dep` com flag `mensal`. ✅

### 4.7 Empréstimos
- `concedido` (emprestei ou peguei), `principal`, `taxa_juros`, `periodicidade_juros`,
  `data_referencia_juros`, `correcao_tr`, `data_previsao_quitacao`, `arquivado`. Vínculos com lançamentos em
  `emprestimos_vinculos` e `emprestimos_transacoes`. ✅

### 4.8 Filtros e relatórios
- Filtro salvo (`filtros`) com período, tipo de data (`tipo_data`), `recorrencia`, `apenas_debito`,
  `group_by`, `view_type`, `mes_lancamento`, `distribuir_parcelas_lancamento`, escopo por contas, cartões,
  categorias e tags. ✅

### 4.9 Data de referência
O app tem a classe `DataReferencia` com diálogo e menu, e a preferência `considereDataCadastro`.
É a opção "considerar vencimento ou lançamento" já adotada no Calendário do DuoFin. ✅ (nomes) / 🟡

## 5. Pistas por área (🟡: só pelo nome, comportamento a confirmar)

Os arquivos de `business` e `util/finances` revelam **quais regras existem**, não como calculam.

| Área | Arquivos/classes | O que sugerem |
|---|---|---|
| Saldo | `initial_balance_math`, `summary_projected_balance`, `monetary_transaction_accounting`, `historical_accounting_consumers`, `extrato_conta_amounts` | Cálculo de saldo inicial, projetado e extrato por conta |
| Resumo | `resumo_business`, `summary_monetary_math`, `categorias_resumo_util`, `saude_financeira_manager` | Totais do painel e "saúde financeira" |
| Transações | `transacao_business`, `transacao_principal_business`, `alteracoes_lote_transacoes_business`, `transacoes_pendentes_filtros`, `aviso_vencidas_policy`, `fixed_expense_creation`, `parcelamento_multicategorias`, `economia_mensal_util` | Edição em lote, avisos de vencidas, criação de fixas, parcelamento com várias categorias, economia mensal |
| Cartões | `cartoes_credito_util`, `data_lancamento_cartao_util`, `cartoes_mover_fatura`, `movimento_fatura_guard`, `estorno_fatura_guard`, `pagamento_parcial_fatura_replay`, `invoice_reconciliation_matcher`; strings `ajustarVencimentoParaProximoDiaUtil`, `aplicarAjustesCicloFatura`, `aplicarRecomendacaoInicialFechamento` | Ciclo de fatura, mover fatura, pagamento parcial, conciliação, ajuste de vencimento para o **próximo dia útil** |
| "Faturas atuais" | strings `CHK_NAVEGACAO_FATURAS_ATUAIS` e `..._PENDENTES` | Opção de navegação (checkbox) que mostra faturas atuais, com variante só de pendentes |
| Orçamentos | `orcamentos_business`, `orcamento_indicadores`, `orcamento_utilities`, `budget_opening_projection` | Indicadores e projeção de abertura do orçamento |
| Empréstimos | `emprestimos_policy`, `emprestimo_juros_policy`, `emprestimos_mutation_guard` | Política de juros e proteção contra edição inválida |
| Guards | `monetary_*_guard` (conta, cartão, compensação, criação, edição, meta, fatura, empréstimo, liquidação, transferência) | **Validações por operação**, antes de gravar |

## 6. O que o DuoFin pode adotar (propostas, nada implementado)

Cada item parte de algo ✅ da seção 4.

1. **Exclusão lógica** (`deletedAt`) em vez de apagar. Permite desfazer e é o que o app faz.
2. **Flags independentes por lançamento**: entrar nos totais, nas estatísticas e no orçamento.
3. **Flags por categoria** para ocultar do painel, do resumo e do saldo.
4. **Saldo inicial por mês** nas contas, em vez de um saldo único.
5. **Exceções de cartão por mês** (limite, fechamento, vencimento), mantendo o padrão do cartão.
6. **Orçamento com meta em % da receita** e histórico mensal (meta, efetivado, pendente).
7. **Fixas calculadas, não pré-gravadas**, com uma ocorrência por mês.
8. **Opção "Faturas atuais"** na lista de cartões como filtro de navegação (interpretação 🟡).
9. **Edição em lote** de transações.

## 7. Perguntas abertas (❓)

- ~~Em qual fatura cai a compra feita no dia do fechamento?~~ Respondida na seção 9.1: a fatura é **escolhida** pelo usuário; a sugerida é a seguinte quando a atual já fechou, e fecha **no próprio dia** (`hoje >= fechamento`).
- ~~Como o `fechamento_dias_uteis` ajusta o fechamento (e o `ajustarVencimentoParaProximoDiaUtil` o vencimento)?~~ Respondida na seção 9.4: a coluna `fechamento_dias_uteis` é lida no campo `vencimentoDiasUteis` (`f.f0()`) e empurra a **data de vencimento** para o próximo dia útil (pulando fins de semana e feriados nacionais fixos/móveis), preservando o vencimento original (`f7175y`) para o cálculo do fechamento.
- ~~Como funciona o `dias_fechamento` (fechamento dinâmico, em dias antes do vencimento)?~~ Respondida na seção 9.4: quando `dias_fechamento > 0` (`f.w() != -1`), a data de fechamento é `vencimento_original.minusDays(dias_fechamento)` (`mc/b3.java`, método `u`).
- ~~Como o estorno afeta limite e fatura? E o pagamento parcial e o adiantamento?~~ Respondida na seção 9.1.2 a 9.1.5: estornos e adiantamentos são despesas com `valor < 0` no cartão (diferenciados por `adiantamento_fatura = 'S'` vs `'N'`), abatendo tanto o saldo da fatura quanto `faturas_abertas` (restituindo limite).
- ~~Como o saldo da conta combina saldo inicial do mês, efetivados, pendentes e cheque especial?~~ Respondida na seção 9.2: detalhado com as queries de `Contas/Listar.sql` e fórmulas exatas de `entity/o.java` (`g()`, `m()`, `i()`, `n()`) e propagação em `u9/v.java`.
- ~~Quando uma ocorrência fixa vira linha em `despesas_fixas` (editar, pagar, ou ambos)?~~ Respondida na seção 9.2.4: em ambos os casos (ao efetivar/reabrir em `u9/z.X0`, ao editar valor/dados em `u9/z.Y0`/`Z0`, ao excluir apenas no mês em `u9/z.n1` e ao alterar anexo em `u9/z.V1`).
- ~~Como o orçamento calcula `efet` e `pend` e o que entra no cálculo (cartões, tags, filtros)?~~ Respondida na seção 9.3: detalhado com `Orcamentos/ListarMensaisDespesas.sql`, `u9/r0.java` e `Despesas/DataReferencia*.sql`.

## 8. Como resolver os ❓

1. **Blutter no APK Android** (emulador, em preparação; depende de ativar a virtualização na BIOS do PC de casa).
   Decompila o Dart com nomes de classes e métodos.
2. **Teste controlado no app**, só para os pontos de borda (compra no dia do fechamento etc.).
3. **Comparação com dados reais** do banco, quando houver mais lançamentos de cartão.

## 9. Descobertas no app Android (versão 7.2.7, código decompilado)

> **Fonte nova e forte:** o app Android `cicero.minhasfinancas` (versionCode 930) **não é Flutter**. É
> nativo (Java/Kotlin, 3 `classes.dex`) e traz **266 consultas SQL em texto puro** em `assets/SQL/`.
> Decompilado com JADX 1.5.6 (15.717 classes, 154 métodos com erro de decompilação). Os nomes de classes
> são ofuscados (`t`, `n1`…), mas campos, SQL e fluxo são legíveis. Pode haver diferenças pontuais em
> relação ao desktop (Flutter); o banco e o esquema são os mesmos.
> Selo ✅ aqui significa: **lido no código ou no SQL do app**, não inferido.
> Atenção: o APK tem `libpairipcore.so` (proteção PairIP do Google Play) e um asset de 417 KB com nome
> aleatório; alguns métodos podem estar protegidos e não aparecer na decompilação.

### 9.1 Cartões: Ciclo, Totais, Limite e Operações de Fatura

#### 9.1.1 Ciclo da fatura, fatura padrão e exceções mensais (`cartoes_credito_mes`)
- ✅ **Lido no código — A fatura é escolhida, não calculada pela data da compra.** Na tela "Nova despesa" o usuário escolhe a
  **fatura** numa lista de vencimentos (de 12 meses antes até 13 meses depois). `despesas.data` de uma
  despesa de cartão guarda o **mês da fatura**, e o vencimento efetivo é esse mês no dia de vencimento.
    - **Prova (`java/cicero/minhasfinancas/activity/despesa/NovaDespesaActivity.java`, linhas 664–680):**
    ```java
                    LocalDate localDateMinusMonths = localDateFromDateFields.minusMonths(12);
                    LocalDate localDateB = jc.b.b(localDateMinusMonths, tVar2.i0(fVar.getId(), localDateMinusMonths.toDate(), fVar.u()));
                    LocalDate localDatePlusMonths = jc.b.b(localDateFromDateFields, fVar.r()).plusMonths(13);
                    LocalDate localDateB2 = localDateB;
                    int i6 = 0;
                    while (localDateB2.isBefore(localDatePlusMonths)) {
                        if (localDateB2.getMonthOfYear() == localDateFromDateFields.getMonthOfYear() && localDateB2.getYear() == localDateFromDateFields.getYear()) {
                            localDate = localDateFromDateFields;
                            size = i6;
                        } else {
                            localDate = null;
                        }
                        if (localDate == null) {
                            localDate = localDateB2;
                        }
                        arrayList2.add(w.m(jc.b.f17738t.format(localDate.toDate())));
                        arrayList.add(localDate);
    ```
- ✅ **Lido no código — Fatura padrão para uma nova compra (`entity/f.l()`):** se a fatura atual **já fechou**, a sugerida é a do **mês seguinte**; senão, a atual.
    - **Prova (`java/cicero/minhasfinancas/entity/f.java`, linhas 612–615):**
    ```java
        public final LocalDate l() {
            LocalDate localDateP = jc.b.p(CivilDateTime.toDate(this.f7175y));
            return Y() ? jc.b.b(localDateP.plusMonths(1), u()) : localDateP;
        }
    ```
- ✅ **Lido no código — Fatura "fechada" (`entity/f.Y()` e `entity/f.X()`):** `hoje == data_de_fechamento || hoje > data_de_fechamento`. Ou seja, **fecha no próprio dia do fechamento** (`>=`), e permanece aberta (`X()`) enquanto `hoje < data_de_fechamento`.
    - **Prova (`java/cicero/minhasfinancas/entity/f.java`, linhas 483–491):**
    ```java
        public final boolean X() {
            return !Y();
        }

        public final boolean Y() {
            LocalDate localDateNow = LocalDate.now();
            LocalDate localDateP = jc.b.p(CivilDateTime.toDate(this.H));
            return localDateNow.isEqual(localDateP) || localDateNow.isAfter(localDateP);
        }
    ```
- ✅ **Lido no código — Dia inexistente no mês (`jc/b.b`):** o dia é limitado ao último dia do mês (ex.: dia 31 em fevereiro vira 28 ou 29; dia menor que 1 vira 1).
    - **Prova (`java/jc/b.java`, linhas 116–125):**
    ```java
        public static LocalDate b(LocalDate localDate, int i6) {
            if (localDate == null) {
                return null;
            }
            if (i6 < 1) {
                i6 = 1;
            }
            int dayOfMonth = localDate.dayOfMonth().withMaximumValue().getDayOfMonth();
            return i6 > dayOfMonth ? localDate.withDayOfMonth(dayOfMonth) : localDate.withDayOfMonth(i6);
        }
    ```
- ✅ **Lido no código — Exceções por mês valem daí em diante (`DiaVencimento.sql`, `ListarSimples.sql`, `Listar.sql`):** vale a linha mais recente de `cartoes_credito_mes` com mês **menor ou igual** ao mês consultado. Uma exceção criada em março continua valendo em abril, maio…, até outra exceção. Isso vale para `limite`, `dia_venc`, `dia_fecha`, `id_conta` e `conta_vinculada`.
    - **Prova (`sql/CartoesCredito/DiaVencimento.sql`, linhas 4–9):**
    ```sql
    left join cartoes_credito_mes on date(cartoes_credito_mes.ano || '-' || substr('0' || cartoes_credito_mes.mes, -2, 2) ||  '-01') =
    (select  max(date(ano || '-' || substr('0' || mes, -2, 2) ||  '-01'))
    from cartoes_credito_mes
    where date(ano || '-' || substr('0' || mes, -2, 2) ||  '-01') <= date(:datainicio, 'start of month')
    and id_cartao = cartoes_credito.id)
    and cartoes_credito_mes.id_cartao  = cartoes_credito.id
    ```
- ✅ **Lido no código — Despesa fixa de cartão:** o dia usa `despesas_fixas.dia_venc` ou o dia da própria despesa, no mês consultado, também limitado ao último dia do mês.
  - **Prova (`sql/Despesas/DataReferenciaVencimentoCartao.sql`, linhas 1–12):**
    ```sql
    (CASE despesas.recorrencia WHEN 'F' THEN
     DATETIME(strftime('%Y-%m', :datainicio) ||  '-' ||
     (CASE WHEN  substr('0'|| ifnull(despesas_fixas_valor.dia_venc, strftime('%d', despesas.data)), -2, 2) > strftime('%d',date(:datainicio,'start of month','+1 month','-1 day'))
      THEN   strftime('%d',date(:datainicio,'start of month','+1 month','-1 day'))
      ELSE   substr('0'|| ifnull(despesas_fixas_valor.dia_venc, strftime('%d', despesas.data)), -2, 2)
      END))
      ELSE ...
    ```
- ✅ **Lido no código — Cartão arquivado (`data_exclusao`) e Conta removida:** o cartão arquivado continua aparecendo nos meses até o mês do arquivamento e some depois; conta removida vira `'-1'` ("a definir") sem regravar o histórico. Ao tentar arquivar um cartão, o app verifica se há faturas abertas e bloqueia com `CreditCardOpenInvoicesException` (`R.string.msg_voce_deve_pagar_faturas_abertas`).
    - **Prova (`sql/CartoesCredito/ListarSimples.sql`, linhas 62–66):**
    ```sql
    WHERE
    ((coalesce(:APENAS_ARQUIVADOS, 'N') = 'S' AND cartoes_credito.data_exclusao IS NOT NULL) OR
    (coalesce(:APENAS_ARQUIVADOS, 'N') = 'N' AND (cartoes_credito.data_exclusao IS NULL OR
    date(strftime('%Y-%m-01', :datainicio)) <=
    date(strftime('%Y-%m-01', cartoes_credito.data_exclusao)))))
    ```
    ```java
        public final void q0(cicero.minhasfinancas.entity.f fVar, Date date) {
            if (date != null && fVar.f7170f > 0.0d) {
                throw new RuntimeException(App.f5482g.getString(R.string.voce_deve_pagar_faturas_abertas));
            }
    ```

---

#### 9.1.2 Cálculo dos Totais e Saldo da Fatura (`Listar.sql`, `ListTotaisCartao.sql`, `TotaisCartoes.sql`, `entity/f.java`, `u9/n.java`)
- ✅ **Lido no código — Valor base (`val`) e distinção entre Despesa, Adiantamento e Estorno:**
  - Para cada despesa da fatura do mês (`:datainicio`), o SQL soma os rateios de `despesas_cat_valor` + `COALESCE(despesas_fixas.juros, despesas.juros, 0)`.
  - Se `val > 0`: entra como **despesa** (`total`, `pendentes` ou `efetivadas`).
  - Se `val < 0` e `coalesce(adiantamento_fatura, 'N') = 'S'`: entra como **adiantamento** (`adiantamentos` / `adiantamentos_pend`, multiplicado por `-1` para ficar positivo nas colunas agregadas).
  - Se `val < 0` e `coalesce(adiantamento_fatura, 'N') = 'N'`: entra como **estorno** (`estornos` / `estornos_pend`, multiplicado por `-1` para ficar positivo nas colunas agregadas).
    - **Prova (`sql/CartoesCredito/Listar.sql`, linhas 101–113):**
    ```sql
    left join (SELECT
                 id_cartao,
                 SUM((CASE WHEN val < 0 THEN 0 ELSE val END)) as total,
                 SUM((CASE WHEN val < 0 AND coalesce(adiantamento_fatura, 'N') = 'S' THEN val * -1 ELSE 0 END)) as adiantamentos,
                 SUM((CASE WHEN val < 0 AND coalesce(adiantamento_fatura, 'N') = 'S' AND status = 'pd' THEN val * -1 ELSE 0 END)) as adiantamentos_pend,
                 SUM((CASE WHEN val < 0 AND coalesce(adiantamento_fatura, 'N') = 'N' THEN val * -1 ELSE 0 END)) as estornos,
                 SUM((CASE WHEN val < 0 AND coalesce(adiantamento_fatura, 'N') = 'N' AND status = 'pd' THEN val * -1 ELSE 0 END)) as estornos_pend,
                 SUM((CASE WHEN status = 'pd' AND val > 0 THEN val ELSE 0 END)) as pendentes,
                 SUM((CASE WHEN status != 'pd' AND val > 0 THEN val ELSE 0 END)) as efetivadas
               FROM (SELECT
                 ifnull(despesas_fixas_valor.id_cartao_credito, despesas.id_cartao_credito) as id_cartao,
                 (round(SUM(catmap.valor),2)  + COALESCE(despesas_fixas.juros, despesas.juros, 0)) as val,
                 ifnull(adiantamento_fatura, 'N') as adiantamento_fatura,
    ```
- ✅ **Lido no código — Fórmulas de `total`, `despesas_mes`, `pendentes`, `despesas_pendentes` e `fatura`:**
  - `total` (`fVar.f7172r`, líquido do mês) = `despesas.total - despesas.estornos - despesas.adiantamentos`
  - `despesas_mes` (`fVar.f7173t`, líquido sem abater adiantamentos) = `despesas.total - despesas.estornos`
  - `pendentes` (`fVar.L`, líquido pendente) = `despesas.pendentes - despesas.adiantamentos_pend - despesas.estornos_pend`
  - `despesas_pendentes` (`fVar.M`, bruto pendente) = `despesas.pendentes`
  - `fatura` (`fVar.O`, saldo exibido da fatura): se o líquido pendente for `> 0`, exibe o líquido pendente; caso contrário, exibe o total líquido do mês (`total - adiantamentos - estornos`).
    - **Prova (`sql/CartoesCredito/Listar.sql`, linhas 48–61):**
    ```sql
     ifnull((despesas.total - despesas.estornos - despesas.adiantamentos), 0) as total,
     ifnull((despesas.total - despesas.estornos), 0) as despesas_mes,
      ifnull(despesas.adiantamentos, 0) as adiantamentos,
      ifnull(despesas.estornos, 0) as estornos,
      -- O saldo liquido desconta estornos e adiantamentos pendentes, como no Flutter.
      -- O valor bruto permanece separado para nao confundir compensacao com pagamento.
      ifnull(despesas.pendentes - despesas.adiantamentos_pend - despesas.estornos_pend, 0) as pendentes,
      ifnull(despesas.pendentes, 0) as despesas_pendentes,
      ifnull(despesas.efetivadas, 0) as efetivadas,
      -- Usa primeiro o saldo pendente liquido da fatura. O total liquido fica como
      -- fallback para adiantamentos em fatura aberta com novas despesas ja efetivadas.
      ifnull((CASE WHEN (despesas.pendentes - despesas.adiantamentos_pend - despesas.estornos_pend) > 0
      THEN despesas.pendentes - despesas.adiantamentos_pend - despesas.estornos_pend
      ELSE despesas.total - despesas.adiantamentos - despesas.estornos END), 0) as fatura,
    ```
    ```java
                fVar2.f7172r = zj.c.f0(fVar.u(nlslh.AzvzSh), 2, qVar);
                fVar2.f7173t = zj.c.f0(fVar.u("despesas_mes"), 2, qVar);
                fVar2.f7170f = zj.c.f0(fVar.u("faturas_abertas"), 2, qVar);
                fVar2.P = zj.c.f0(fVar.u("adiantamentos"), 2, qVar);
                fVar2.Q = zj.c.f0(fVar.u("estornos"), 2, qVar);
                double dF0 = zj.c.f0(fVar.u("pendentes"), 2, qVar);
                double dF1 = zj.c.f0(fVar.u("despesas_pendentes"), 2, qVar);
                fVar2.L = dF0;
                fVar2.M = dF1;
                fVar2.N = zj.c.f0(fVar.u("efetivadas"), 2, qVar);
                if (fVar2.O == 0.0d) {
                    double d5 = fVar2.f7172r;
                    if (d5 > 0.0d) {
                        fVar2.O = d5;
                    }
                }
    ```
- ✅ **Lido no código — Quando a fatura é considerada PAGA (`entity/f.Z()`):**
  - Embora `cartoes_credito_mes.fatura_paga` exista no banco, o método `fVar.Z()` calcula o status de fatura paga dinamicamente a partir dos totais carregados:
  - Se houver qualquer despesa pendente bruta (`M != 0.0d`), retorna `false` (não paga).
  - Se `M == 0.0d`, retorna `true` se `efetivadas > 0` (`N > 0.0d`) OU se `despesas_mes != 0` e `pendentes == 0` (`f7173t != 0.0d && L == 0.0d`, caso em que a fatura foi 100% coberta por adiantamento/estorno).
  - **Prova (`java/cicero/minhasfinancas/entity/f.java`, linhas 493–501):**
    ```java
    public final boolean Z() {
        if (this.M != 0.0d) {
            return false;
        }
        if (this.N <= 0.0d) {
            return this.f7173t != 0.0d && this.L == 0.0d;
        }
        return true;
    }
    ```

---

#### 9.1.3 Consumo de Limite e Limite Disponível (`Listar.sql`, `TotalAbertoFixosAgrupado.sql`, `bll/t.java`, `entity/f.java`)
- ✅ **Lido no código — Como o limite tomado (`faturas_abertas` / `fVar.f7170f`) e o limite disponível (`fVar.N()`) são calculados:**
  1. Na consulta `Listar.sql`, a coluna `faturas_abertas` soma `despesas.valor` de **todas as despesas pendentes (`status = 'pd'`) do cartão em qualquer mês** (passado, presente ou futuro, incluindo todas as parcelas futuras de compras parceladas!), exceto despesas fixas (`recorrencia != 'F'`), desde que `ifnull(despesas.limite_cartao, 'S') = 'S'`.
  2. Como estornos e adiantamentos pendentes possuem `despesas.valor < 0` e `status = 'pd'`, eles **reduzem automaticamente** `SUM(despesas.valor)` de `faturas_abertas`, liberando limite imediatamente!
  3. Despesas marcadas com `limite_cartao = 'N'` ("Não considerar no limite") ficam fora de `faturas_abertas` e são somadas separadamente em `ignorar_limite` (`fVar.K`).
  4. Logo após executar `Listar.sql`, o método `bll/t.u0` executa `TotalAbertoFixosAgrupado.sql` passando a fatura aberta atual de cada cartão (`fVar.l().withDayOfMonth(1)`) e **soma apenas a ocorrência pendente daquele mês das despesas fixas** em `fVar.f7170f`.
  5. O limite disponível é `this.limite - this.f7170f`.
    - **Prova (`sql/CartoesCredito/Listar.sql`, linhas 62–84):**
    ```sql
     ifnull((select SUM(despesas.valor) from  despesas
     		where
     		despesas.status = 'pd'
     		and despesas.recorrencia != 'F'
     		and ifnull(despesas.limite_cartao, 'S') = 'S'
     		and despesas.data is not null
     		and despesas.id_cartao_credito = cartoes_credito.id
            -- A listagem do valor em aberto exige categoria. Ignorar órfãs aqui
            -- mantém o total do cartão reconciliado com as despesas exibidas.
            and exists (select 1 from despesas_cat_valor as categoria_valor_aberto
            where categoria_valor_aberto.id_despesa = despesas.id)
     		AND (despesas.data_exclusao IS NULL OR
        date(strftime('%Y-%m-01',:datainicio)) <=
        date(strftime('%Y-%m-01',despesas.data_exclusao)))), 0) as faturas_abertas,
         ifnull((select SUM(despesas.valor) from  despesas
                where
                despesas.status = 'pd'
                and ifnull(despesas.limite_cartao, 'S') = 'N'
                and despesas.data is not null
                and despesas.id_cartao_credito = cartoes_credito.id
                AND (despesas.data_exclusao IS NULL OR
            date(strftime('%Y-%m-01',:datainicio)) <=
            date(strftime('%Y-%m-01', despesas.data_exclusao)))), 0) as ignorar_limite
    ```
    ```java
                }
                ((List) map.get(localDateWithDayOfMonth)).add(fVar);
            }
            for (Map.Entry entry2 : map.entrySet()) {
                Date date = ((LocalDate) entry2.getKey()).toDate();
                w9.p pVarU2 = nVar.u(nVar.g0("TotalAbertoFixosAgrupado", new String[0]));
                pVarU2.n(":datainicio", date);
                w9.f fVarC2 = pVarU2.c();
                HashMap map2 = new HashMap();
                while (fVarC2.V()) {
                    try {
                        String strR = fVarC2.R("id_cartao");
                        if (!TextUtils.isEmpty(strR) && !"-1".equals(strR)) {
                            map2.put(strR, Double.valueOf(zj.c.f0(fVarC2.u("total"), 2, cicero.minhasfinancas.util.q.ROUND_HALF_EVEN)));
                        }
                    } catch (Throwable th2) {
                        fVarC2.close();
                        throw th2;
                    }
                }
                fVarC2.close();
                for (cicero.minhasfinancas.entity.f fVar2 : (List) entry2.getValue()) {
                    Double d5 = (Double) map2.get(fVar2.getId());
                    Double dValueOf = Double.valueOf(0.0d);
                    if (d5 == null) {
                        d5 = dValueOf;
                    }
                    fVar2.f7170f = zj.c.f0(fVar2.f7170f + d5.doubleValue(), 2, cicero.minhasfinancas.util.q.ROUND_HALF_EVEN);
                }
            }
    ```
    ```java
    // entity/f.java (linhas 428-430)
    public final double N() {
        return this.limite - this.f7170f;
    }
    ```

---

#### 9.1.4 Estorno e Reajuste de Fatura (`bll/t.java`, `mc/b3.java`)
- ✅ **Lido no código — Estorno na fatura (`bll/t.n0` e `bll/t.V0`):**
  - Antes de gravar um estorno, `V0(fVarB, 0.0d, -Math.abs(d5))` verifica se a fatura está em aberto (`!fVar.Z()`) e se o estorno deixaria o saldo da fatura `<= 0` (`b3.A(d10) + (b3.A(d11) - b3.A(d5)) <= 0`). Se sim, dispara `InvoiceRefundPaymentRequiredException`.
  - O estorno é gravado como uma linha normal na tabela `despesas` (`entity.q`) vinculada ao cartão (`H2(fVar.getId())`), com **valor negativo** (`qVar.V0((-1.0d) * d5)`), categoria `"Cartões"` (`b3.W`) e subcategoria `"Estornos"` (`b3.b0`), vencimento na data da fatura (`localDateQ`), e status pago apenas se a fatura já estiver paga (`qVar.G0(nVar != null && nVar.hasId() && fVarB.Z())`).
    - **Prova (`java/cicero/minhasfinancas/bll/t.java`, linhas 83–91):**
    ```java
        public static void V0(cicero.minhasfinancas.entity.f fVar, double d5, double d10) {
            boolean Z = fVar.Z();
            double d11 = fVar.O;
            if (Z || b3.A(d10) >= b3.A(d5)) {
                return;
            }
            if (b3.A(d10) + (b3.A(d11) - b3.A(d5)) <= 0) {
                throw new InvoiceRefundPaymentRequiredException(fVar);
            }
    ```
    ```java
                cicero.minhasfinancas.entity.q qVar = new cicero.minhasfinancas.entity.q();
                qVar.V0((-1.0d) * d5);
                qVar.D0(localDateQ.toDate());
                qVar.x0(localDateQ.toDate());
                qVar.G0(nVar != null && nVar.hasId() && fVarB.Z());
                qVar.z0(localDateTime.toDate());
                qVar.setId((String) map2.get("idEstorno"));
                qVar.G2(fVarB);
                qVar.E0(str);
                qVar.H1(nVar);
                qVar.G1(iVar2);
                qVar.a2(w0Var2);
                qVar.setIdProfile(idProfile);
                t0 t0Var2 = new t0();
    ```
- ✅ **Lido no código — Reajustar Fatura (`mc/b3.E0` e `bll/t.M0`):**
  - Recebe o novo total desejado da fatura (`d5`) e calcula a diferença em relação ao saldo atual da fatura (`d10 = fVar2.O - d5`).
  - Se `d10 < 0` (novo total é **maior** que o atual): cria uma despesa no cartão com descrição `"Despesa de ajuste"` (`R.string.despesa_de_ajuste`), valor positivo `d11 = d10 * -1.0d`, categoria `"Cartões"` e subcategoria `"Ajustes"` (`#FF9800`).
  - Se `d10 > 0` (novo total é **menor** que o atual): cria um estorno no cartão com descrição `"Estorno de ajuste"` (`R.string.estorno_de_ajuste`), valor negativo `d11 = d10 * -1.0d`, categoria `"Cartões"` e subcategoria `"Estornos"`.
    - **Prova (`java/mc/b3.java`, linhas 337–344):**
    ```java
                        double d10 = fVar2.O - d5;
                        Context context2 = context;
                        String string = d10 < 0.0d ? context2.getString(R.string.despesa_de_ajuste) : context2.getString(R.string.estorno_de_ajuste);
                        double d11 = d10 * (-1.0d);
                        LocalDate localDateQ = fVar2.q();
                        cicero.minhasfinancas.bll.r1.i(((u9.n) tVar2.f6786a).V(), fVar2, nVar2, localDateQ, new HashMap(), false, false, true);
                        try {
                            tVar2.M0(fVar2, localDateQ, nVar2, string, d11, null, str2, true);
    ```

---

#### 9.1.5 Pagamento da Fatura (Total, Outro Mês, Excedente, Parcial e Adiantamento) e Reabertura (`bll/t.java`)
- ✅ **Lido no código — 1. Pagamento Total no próprio mês de vencimento (`bll/t.A0` e `bll/t.e0`):**
  - Quando o valor pago `dZ3` é igual ao saldo da fatura (`fVar2.z() == dZ3`) e a data do pagamento (`localDate2`) está no mesmo mês do vencimento da fatura (`!z14`), `e0` percorre todas as despesas pendentes da fatura, marca cada uma como paga (`qVar.G0(true)`), define `data_efetivacao = localDate` (`qVar.x0(localDate.toDate())`) e atualiza no banco vinculando à conta escolhida (`nVar.getId()`). Além disso, grava `fatura_paga = true` em `cartoes_credito_mes` (`nVar5.K0(fVar2)`).
    - **Prova (java/cicero/minhasfinancas/bll/t.java, linhas 94–106):**
    `java
        public static void e0(t0 t0Var, cicero.minhasfinancas.entity.f fVar, cicero.minhasfinancas.entity.n nVar, LocalDate localDate, List list) {
            Iterator it = list.iterator();
            while (it.hasNext()) {
                cicero.minhasfinancas.entity.q qVar = (cicero.minhasfinancas.entity.q) it.next();
                qVar.G0(true);
                qVar.x0(localDate.toDate());
                if (nVar == null) {
                    FirebaseCrashlytics.getInstance().recordException(new Exception("Efetivando despesa cartão, mas sem conta definida."));
                }
                t0Var.U0(qVar, nVar, CivilDateTime.toDate(fVar.f7175y), null);
                fVar.O -= qVar.R();
            }
        }
    ```
- ✅ **Lido no código — 2. Pagamento Total em mês diferente do vencimento (antecipado em mês anterior ou atrasado em mês posterior, `bll/t.A0`):**
  - Como as despesas de cartão têm sua data de competência na conta fixada em `despesas.data` (mês de vencimento da fatura — ver seção 9.2.2), pagar uma fatura num mês diferente (`z13`: mês anterior ao vencimento; ou `z12`: mês posterior ao vencimento) exige transferir o impacto financeiro da conta para o mês real do pagamento (`localDate6`).
  - O código efetiva os itens da fatura (`e0`) e cria **um par de lançamentos de compensação ligados por `id_despesa_estornada` (`R2`)**:
    1. `qVar3` (`idDespesaGeradaMes`): despesa **na conta corrente** (`H1(nVar4)`, sem cartão), na data real do pagamento (`localDate6`), efetivada (`G0(true)`), com valor positivo `+dZ3 + dZ2` (`V0(dZ3 + dZ2)`), debitando o saldo da conta no mês em que o pagamento ocorreu.
    2. `qVar4` (`idDespesaEstornadaFatura`): lançamento **no cartão de crédito** (`G2(fVar2)`), na data de vencimento da fatura (`fVar2.q()`), efetivado (`G0(true)`), com valor negativo `-dZ3` (`V0((-1.0d) * dZ3)`) e `adiantamento_fatura = true` (`F2(true)`), anulando o débito das despesas da fatura no mês de vencimento da conta!
    - **Prova (`java/cicero/minhasfinancas/bll/t.java`, linhas 477–520):**
    ```java
                                                                                cicero.minhasfinancas.entity.q qVar = new cicero.minhasfinancas.entity.q();
                                                                                LocalDate localDate6 = (LocalDate) cicero.minhasfinancas.util.v.I(localDate2, localDateB0);
                                                                                qVar.H1(nVar4);
                                                                                qVar.z0(localDate6.toDate());
                                                                                qVar.setIdProfile(fVar.getIdProfile());
                                                                                qVar.E0(string);
                                                                                qVar.V0(dZ3 + dZ2);
                                                                                qVar.D0(fVar.p());
                                                                                qVar.F2(true);
                                                                                qVar.G1(iVarW);
                                                                                qVar.a2(w0VarZ);
                                                                                qVar.G0(true);
                                                                                qVar.x0(localDate6.toDate());
                                                                                qVar.R2(strJ2);
                                                                                qVar.setId(strJ);
                                                                                str5 = str;
                                                                                qVar.Q0(str5);
                                                                                qVar.t0(str2);
                                                                                qVar.u0(j10);
                                                                                t0Var4.u0(qVar, null, false, false);
                                                                                list = (List) t0Var4.T1(fVar4).f17463b;
                                                                                if (list != null) {
                                                                                    fVar3 = fVar;
                                                                                    e0(t0Var4, fVar3, nVar4, localDate2, list);
                                                                                } else {
                                                                                    fVar3 = fVar;
                                                                                }
                                                                                LocalDate localDateP = jc.b.p(fVar3.p());
                                                                                cicero.minhasfinancas.entity.q qVar2 = new cicero.minhasfinancas.entity.q();
                                                                                qVar2.L2(localDateP.getMonthOfYear(), localDateP.getYear(), fVar3.getId());
                                                                                qVar2.G2(fVar3);
                                                                                qVar2.H1(nVar4);
                                                                                qVar2.z0(localDate6.toDate());
                                                                                qVar2.setIdProfile(fVar3.getIdProfile());
                                                                                qVar2.E0(string);
                                                                                qVar2.V0(dZ3 * (-1.0d));
                                                                                qVar2.D0(fVar3.p());
                                                                                qVar2.G1(iVarW);
                                                                                qVar2.a2(w0VarZ);
                                                                                qVar2.G0(true);
                                                                                qVar2.F2(true);
                                                                                qVar2.x0(localDate6.toDate());
                                                                                qVar2.R2(strJ);
                                                                                qVar2.setId(strJ2);
    ```
- ✅ **Lido no código — 3. Pagamento Excedente (`dZ2 > 0.0d`, `bll/t.A0` e `bll/t.R0`):**
  - Se o usuário pagar um valor maior que o saldo da fatura (`dZ2 = dZ - fVar2.z() > 0`), o excedente `dZ2` gera:
    1. Um crédito no cartão (`idDespesaCreditoFaturaAnterior`) com valor `-dZ2` (`V0(dZ2 * (-1.0d))`), `adiantamento_fatura = true` (`F2(true)`), lançado na própria fatura se ela ainda estiver aberta (`fVar3.X()`) ou na fatura do mês seguinte (`fVar3.q().plusMonths(1)`) se já estiver fechada.
    2. Caso não tenha sido somado no lançamento de mês diferente (`!z14`), o método `R0` cria a despesa correspondente na conta bancária (`idDespesaCreditoConta`, descrição `"Pagamento excedente de fatura"`, valor positivo `+dZ2`, efetivada na data do pagamento) ligada por `R2`.
    - **Prova (`java/cicero/minhasfinancas/bll/t.java`, linhas 567–600):**
    ```java
                                                                            cicero.minhasfinancas.entity.q qVar3 = new cicero.minhasfinancas.entity.q();
                                                                            qVar3.setId(strJ3);
                                                                            App appB = App.b();
                                                                            App appB2 = App.b();
                                                                            if (fVar3.X()) {
                                                                                i6 = R.string.fatura_atual_cartao;
                                                                            } else {
                                                                                i6 = R.string.fatura_anterior_cartao;
                                                                            }
                                                                            qVar3.E0(appB.getString(R.string.credito_fatura_referencia, appB2.getString(i6).toLowerCase()));
                                                                            qVar3.V0(dZ2 * (-1.0d));
                                                                            qVar3.z0(((LocalDate) cicero.minhasfinancas.util.v.I(localDate2, localDateB0)).toDate());
                                                                            if (fVar3.X()) {
                                                                                try {
                                                                                    localDateQ = fVar3.q();
                                                                                } catch (Throwable th12) {
                                                                                    th = th12;
                                                                                    r315 = r3;
                                                                                    t0Var2 = t0Var4;
                                                                                    r12 = j10;
                                                                                    r311 = r12;
                                                                                    t0Var = t0Var2;
                                                                                    r310 = r315;
                                                                                    th4 = th;
                                                                                    wVar = t0Var;
                                                                                    r38 = r310;
                                                                                    r39 = r311;
                                                                                    kVar.c();
                                                                                    throw th4;
                                                                                }
                                                                            } else {
                                                                                localDateQ = fVar3.q().plusMonths(1);
                                                                            }
                                                                            qVar3.D0(localDateQ.toDate());
    ```
- ✅ **Lido no código — 4. Pagamento Parcial (com opção de Mover Restante para Próxima Fatura vs Adiantamento, `bll/t.A0`):**
  - Quando `0 < valorPago < saldoFatura` (`z22 == true`), o comportamento depende do parâmetro `z11` (mover restante para a próxima fatura):
  - **Caso A (`z11 == true` — Pagar parcial e mover restante para a próxima fatura):**
    - Calcula o restante `dZ4 = fVar2.z() - d5`.
    - Efetiva as despesas da fatura atual (`e0`) e cria dois lançamentos no cartão ligados por `id_despesa_estornada` (`R2`):
      1. `qVar20` na **próxima fatura** (`fVar2.q().plusMonths(1)`) com descrição `"Restante da fatura"` (`R.string.restante_fatura`), valor positivo `+dZ4`, status pendente (`G0(false)`).
      2. `qVar21` na **fatura atual** (`fVar2.q()`) com descrição `"Valor restante na próxima fatura"` (`R.string.valor_restante_proxima_fatura`), valor negativo `-dZ4`, status efetivado (`G0(true)`), reduzindo o total efetivado da fatura atual exatamente para o valor pago `d5`!
    - Se o usuário informou `encargos > 0` (`d10 > 0`), cria também `qVar22` (`idDespesaEncargos`) com `valor = 0.0d` e `juros = d10` (`O2(d10)`), categoria `"Encargos"`.
  - **Caso B (`z11 == false` — Adiantamento / pagamento parcial mantendo a fatura aberta):**
    - Não efetiva as despesas originais da fatura. Cria dois lançamentos ligados por `id_despesa_estornada` (`R2`):
      1. `qVar20` **no cartão** (`G2(fVar2)`) na fatura atual (`fVar2.q()`), descrição `"Pagamento antecipado"` (`R.string.pagamento_antecipado`), valor negativo `-dZ3`, `adiantamento_fatura = true` (`F2(true)`), abatendo o saldo pendente da fatura e liberando limite!
      2. `qVar21` **na conta corrente** (`H1(nVar4)`, sem cartão) na data do pagamento (`localDate2`), descrição `"Pagamento antecipado"`, valor positivo `+dZ3`, efetivada (`G0(true)`), `adiantamento_fatura = true` (`F2(true)`), debitando imediatamente o saldo da conta bancária!
    - **Prova (`java/cicero/minhasfinancas/bll/t.java`, linhas 1520–1550):**
    ```java
                                                                qVar20.setIdProfile(fVar2.getIdProfile());
                                                                if (z11) {
                                                                    qVar20.E0(App.b().getString(R.string.restante_fatura));
                                                                    cicero.minhasfinancas.entity.f fVar5 = new cicero.minhasfinancas.entity.f();
                                                                    fVar5.M0(fVar2.f0());
                                                                    fVar5.t0(fVar2.u());
                                                                    b3.I(fVar5, fVar2.q().plusMonths(1).withDayOfMonth(1));
                                                                    qVar20.V0(dZ4);
                                                                    qVar20.D0(fVar5.p());
                                                                    qVar20.a2(b3.a0(App.b(), fVar2.getIdProfile(), iVarW15.getId(), o2Var5));
                                                                    qVar20.G0(false);
                                                                    d11 = dZ4;
                                                                } else {
                                                                    qVar20.E0(App.b().getString(R.string.pagamento_antecipado));
                                                                    d11 = dZ4;
                                                                    qVar20.V0(dZ3 * (-1.0d));
                                                                    qVar20.D0(fVar2.p());
                                                                    qVar20.F2(true);
                                                                    qVar20.a2(w0VarZ8);
                                                                    if (z14) {
                                                                        z15 = true;
                                                                    } else {
                                                                        Object obj3 = Boolean.FALSE;
                                                                        Object obj4 = map3.get("forcarPagamentoAntecipacao");
                                                                        if (obj4 == null) {
                                                                            map3.put("forcarPagamentoAntecipacao", obj3);
                                                                        } else {
                                                                            obj3 = obj4;
                                                                        }
                                                                        if (((Boolean) obj3).booleanValue()) {
                                                                            z15 = true;
    ```
- ✅ **Lido no código — 5. Reabrir Fatura (`bll/t.L0`):**
  - Percorre todas as despesas da fatura (`fVar.q()`).
  - Se uma despesa possui vínculo de compensação/adiantamento (`qVar3.x2()`, ou seja, `id_despesa_estornada` preenchido), o código **exclui** tanto ela quanto o par vinculado (`t0Var.n0`), e se havia parcelamento de fatura atrelado na fatura seguinte (`U1`), exclui as parcelas geradas (`r.d`).
  - Para as despesas normais da fatura, volta o status para pendente (`qVar3.G0(false)`), limpa `data_efetivacao` (`qVar3.x0(null)`) e atualiza `cartoes_credito_mes.fatura_paga = false` (`nVar.K0(fVar)`).
    - **Prova (`java/cicero/minhasfinancas/bll/t.java`, linhas 2005–2030):**
    ```java
                        if (qVar3.x2()) {
                            ArrayList arrayList3 = arrayList2;
                            ra.c cVar = ra.c.none;
                            arrayList = arrayList3;
                            localDateK = localDate;
                            kVar = kVar2;
                            z11 = z12;
                            try {
                                try {
                                    t0Var.n0(qVar3, cVar, map2, true, true, false, false);
                                    if (qVar3.j() != null && qVar3.k().isBefore(localDateK)) {
                                        localDateK = qVar3.k();
                                    }
                                    if (!qVar3.x2() || (qVarF1 = t0Var.f1(qVar3.m2(), LocalDate.now())) == null) {
                                        qVar2 = qVar3;
                                    } else {
                                        qVar2 = qVar3;
                                        t0Var.n0(qVarF1, cVar, map2, true, true, false, false);
                                        if (qVarF1.j() != null && qVarF1.k().isBefore(localDateK)) {
                                            localDateK = qVarF1.k();
                                        }
                                    }
                                    if (!TextUtils.isEmpty(qVar2.h2())) {
                                        Iterator it = t0Var.U1(fVar.getId(), jc.b.p(CivilDateTime.toDate(fVar.f7175y)).plusMonths(1).withDayOfMonth(1)).iterator();
                                        while (it.hasNext()) {
                                            t0Var.n0((cicero.minhasfinancas.entity.q) it.next(), ra.c.none, map2, true, true, false, false);
    ```

---

#### 9.1.6 Parcelamento de Fatura e Mover Fatura (`bll/t.java`, `bll/x1.java`)
- ✅ **Lido no código — Parcelar Fatura (`bll/t.I0` e `bll/t.J0`):**
  - Recebe a fatura (`fVar`), conta de pagamento da entrada (`nVar`), valor da entrada (`d5`), número de parcelas (`i6`), valor de cada parcela (`d10`) e flag `primeiraParcelaFaturaAtual` (`z10`).
  - Passo 1: Quita a fatura atual chamando `A0` (`z10 ? fVar.O : d11`).
  - Passo 2: Cria um lançamento de abatimento `qVar` (`idValorEntrada`) no cartão, na fatura atual (`fVar.q()`), efetivado (`G0(true)`), categoria `"Cartões"`, subcategoria `"Estornos"`, com valor negativo `-(saldoFatura - valorEntrada)` (`(d11 - d5) * (-1.0d)`), descrição `"Diferença da entrada"` (se `d5 > 0`) ou `"Parcelamento de fatura"` (se `d5 == 0`). Assim, o impacto líquido efetivado na fatura atual passa a ser exatamente o valor da entrada `d5`!
  - Passo 3: Cria a despesa parcelada `qVar2` (`idParcelamento`) no cartão com recorrência `'M'`, `num_parcelas = i6` (`P0(Integer.valueOf(i6))`), valor da parcela `d10` (`V0(d10)`), pendente (`G0(false)`), subcategoria `"Parcelamento de fatura"`, iniciando na fatura atual (`plusMonths(0)`) se `z10 == true` ou na próxima (`plusMonths(1)`) se `z10 == false`.
    - **Prova (`java/cicero/minhasfinancas/bll/t.java`, linhas 3259–3295):**
    ```java
                        cicero.minhasfinancas.entity.q qVar = new cicero.minhasfinancas.entity.q();
                        double d12 = d11 - d5;
                        cicero.minhasfinancas.entity.w0 w0Var = w0VarL0;
                        qVar.V0(d12 * (-1.0d));
                        qVar.D0(CivilDateTime.toDate(fVar.f7175y));
                        qVar.x0(localDate.toDate());
                        qVar.G0(true);
                        qVar.z0(new Date());
                        qVar.setId((String) map3.get("idValorEntrada"));
                        qVar.G2(fVar);
                        qVar.E0(App.f5482g.getString(d5 > 0.0d ? R.string.diferenca_da_entrada : R.string.parcelamento_de_fatura));
                        qVar.H1(nVar);
                        qVar.G1(iVarW);
                        qVar.a2(w0VarB0);
                        qVar.setIdProfile(idProfile);
                        if (d5 > 0.0d) {
                            qVar.Q0(App.f5482g.getString(R.string.entrada_de) + " " + tb.l0.h(2, d5));
                        }
                        t0Var.e2(qVar, null, false, false, false, map3, false, false);
                        map3.put("idValorEntrada", qVar.getId());
                        cicero.minhasfinancas.entity.q qVar2 = new cicero.minhasfinancas.entity.q();
                        qVar2.V0(d10);
                        qVar2.D0(fVar.q().plusMonths(!zEquals ? 1 : 0).toDate());
                        qVar2.x0(null);
                        qVar2.G0(false);
                        qVar2.z0(new Date());
                        qVar2.setId((String) map3.get("idParcelamento"));
                        qVar2.G2(fVar);
                        qVar2.E0(App.f5482g.getString(R.string.parcelamento_de_fatura));
                        qVar2.H1(nVar);
                        qVar2.G1(iVarW);
                        qVar2.a2(w0Var);
                        qVar2.setIdProfile(idProfile);
                        qVar2.R0("M");
                        qVar2.O0(Integer.valueOf((int) r14));
                        qVar2.P0(Integer.valueOf(i6));
                        t0Var.e2(qVar2, null, false, false, false, map3, false, false);
    ```
- ✅ **Lido no código — Mover Fatura (`bll/t.K0` e `bll/x1.java`):**
  - Validações (`x1.e`): bloqueia se a fatura atual (`fVar`) ou a próxima (`fVarX0`) estiver paga (`Z()`), tiver qualquer valor efetivado (`N != 0`), tiver adiantamento (`P != 0`), ou se qualquer item da fatura estiver efetivado, for estorno/compensação ou vier do Open Finance.
  - Execução (`bll/t.K0` e `x1.c`): move os lançamentos da fatura atual (`fVar.q()`) para a próxima fatura (`fVar.q().plusMonths(1)`). Se houver despesa fixa (`qVar.h0()`), cria uma despesa avulsa (`recorrencia = 'N'`) no mês destino com o valor da fixa e marca a ocorrência fixa como excluída no mês de origem!
    - **Prova (`java/cicero/minhasfinancas/bll/x1.java`, linhas 107–115):**
    ```java
        public static void e(t tVar, cicero.minhasfinancas.entity.f fVar, cicero.minhasfinancas.entity.f fVar2, ArrayList arrayList) {
            if (fVar2 == null) {
                throw a(R.string.mover_fatura_indisponivel);
            }
            if (arrayList.isEmpty()) {
                throw a(R.string.mover_fatura_vazia);
            }
            if (fVar.Z() || fVar2.Z() || fVar.N != 0.0d || fVar2.N != 0.0d || fVar.P != 0.0d || fVar2.P != 0.0d) {
                throw a(R.string.mover_fatura_pagamentos);
    ```
    ```java
                if ("F".equals(map.get("recorrencia"))) {
                    String string = UUID.randomUUID().toString();
                    map2.put("id", string);
                    map2.put("idOrigem", string);
                    map2.put("recorrencia", "N");
                    map2.put("numeroParcela", 1);
                    map2.put("numeroParcelas", 1);
                    map2.put("excluido", bool);
    ```

---

#### 9.1.7 Modo de Navegação "Faturas Atuais" (`bll/t.u0` e `bll/t.N`)
- ✅ **Lido no código — Como funciona o filtro "Faturas atuais" (`CHK_NAVEGACAO_FATURAS_ATUAIS` e `CHK_NAVEGACAO_FATURAS_ATUAIS_PENDENTES`):**
  - Quando a navegação por "Faturas atuais" está ativa, o método `bll/t.u0` busca qual mês de fatura deve ser exibido individualmente para cada cartão, suportando dois submodos controlados por `z10` (`CHK_NAVEGACAO_FATURAS_ATUAIS_PENDENTES`):
    1. **Modo padrão (`z10 == false` — Apenas por data de fechamento):** começa no mês atual (`LocalDate.now().withDayOfMonth(1)`) e avança mês a mês (`plusMonths(1)`) enquanto a fatura daquele mês já estiver fechada (`while (fVar5.Y())`). Assim, exibe para cada cartão a **primeira fatura que ainda está aberta** (`!Y()`).
    2. **Modo considerando pendentes (`z10 == true`):** chama `t.N(fVar, map2)`, que começa no mês atual e avança mês a mês até encontrar a primeira fatura que **(não esteja paga e tenha saldo > 0: `fVar.a0() && fVar.O > 0.0d`) OU (ainda esteja aberta: `fVar.X()`)**. Assim, se a fatura já fechou mas ainda não foi paga, ela continua sendo exibida em "Faturas atuais" até ser paga!
    - **Prova (`java/cicero/minhasfinancas/bll/t.java`, linhas 2322–2345):**
    ```java
        public final cicero.minhasfinancas.entity.f N(String str, boolean z10) {
            LocalDate localDateWithDayOfMonth = LocalDate.now().withDayOfMonth(1);
            if (!z10) {
                cicero.minhasfinancas.entity.f fVarB = B(str, localDateWithDayOfMonth.toDate());
                while (fVarB.Y()) {
                    localDateWithDayOfMonth = localDateWithDayOfMonth.plusMonths(1);
                    b3.J(fVarB, localDateWithDayOfMonth);
                }
                return B(str, CivilDateTime.toDate(fVarB.f7175y));
            }
            cicero.minhasfinancas.entity.f fVarB2 = B(str, localDateWithDayOfMonth.toDate());
            boolean z11 = false;
            while (!z11) {
                z11 = (fVarB2.a0() && fVarB2.O > 0.0d) || fVarB2.X();
                if (!z11) {
                    localDateWithDayOfMonth = localDateWithDayOfMonth.plusMonths(1);
                    b3.J(fVarB2, localDateWithDayOfMonth);
                    fVarB2 = B(str, localDateWithDayOfMonth.toDate());
                    if (fVarB2 == null) {
                        break;
                    }
                }
            }
            return fVarB2;
    ```
    ```java
                        while (i10 == 0) {
                            i10 = ((!fVar.a0() || fVar.O <= 0.0d) && !fVar.X()) ? 0 : i6;
                            if (i10 == 0) {
                                localDatePlusMonths = localDatePlusMonths.plusMonths(i6);
                                b3.J(fVar, localDatePlusMonths);
                                fVar = (cicero.minhasfinancas.entity.f) O(localDatePlusMonths, map, qVar).get(fVar5.getId());
                                if (fVar != null && fVar.W(CivilDateTime.toDate(fVar.f7175y))) {
                                    fVar = null;
                                }
                                if (fVar == null) {
                                    break;
                                }
                            }
                        }
                    } else {
                        d5 = 0.0d;
                    }
                } else {
                    d5 = 0.0d;
                    LocalDate localDatePlusMonths2 = localDateWithDayOfMonth;
                    while (fVar5.Y()) {
                        localDatePlusMonths2 = localDatePlusMonths2.plusMonths(i6);
                        b3.J(fVar5, localDatePlusMonths2);
    ```

---

### 9.2 Saldo de Contas (e interação com Cartões e Fixas)

#### 9.2.1 Fórmulas de Saldo Atual, Saldo Previsto e Cheque Especial (`Contas/Listar.sql`, `u9/u.java`, `entity/o.java`)
- ✅ **Lido no código — Componentes carregados por conta no mês (`Contas/Listar.sql` e `u9/u.L0`):**
  - Para cada conta e mês `:datainicio`, `Contas/Listar.sql` retorna:
    - `saldo_ini` (`oVar.saldoInicial`): valor de `contas_saldo.si` para aquele `mes` e `ano` (ou `0` se não houver).
    - `dep_efet` (`oVar.f7357e`) e `dep_pend` (`oVar.f7358f`): soma das receitas efetivadas (`'S'`) e pendentes (`'N'`).
    - `gast_pg` (`oVar.f7360r`) e `gast_pend` (`oVar.f7359g`): soma de `round(val + juros, 2)` das despesas com `val > 0` pagas (`status = 'pg'`) e pendentes (`status = 'pd'`).
    - `estornos_efet` e `estornos_pend`: soma de `round(val + juros, 2)` das despesas com `val < 0` pagas e pendentes. No Java (`u9/u.java` linhas 289–290), são multiplicados por `-1.0d` para virarem positivos em `oVar.f7361t` (`estornos_efet`) e `oVar.f7362x` (`estornos_pend`).
    - `transf_cred_efet` (`oVar.f7363y`), `transf_cred_pend` (`oVar.G`), `transf_deb_efet` (`oVar.H`), `transf_deb_pend` (`oVar.I`): transferências de entrada e saída efetivadas e pendentes.
    - `cheque_especial` (`oVar.chequeEspecial`): `coalesce(contas_saldo.cheque_especial, contas.cheque_especial, 0)`.
  - **Prova (`sql/Contas/Listar.sql`, linhas 60–75 e 106–112, e `java/u9/u.java`, linhas 283–295):**
    ```sql
    /* DESPESAS em Contas/Listar.sql */
    left join (SELECT
               id_conta,
               SUM((case when status = 'pd' OR val < 0 then 0 else round(val + juros,2) end)) as pago,
               SUM((case when status = 'pg' OR val < 0 then 0 else round(val + juros, 2) end)) as pendente,
               SUM((case when status = 'pd' AND val < 0 then round(val + juros, 2) else 0 end)) as estornos_pend,
               SUM((case when status = 'pg' AND val < 0 then round(val + juros, 2) else 0 end)) as estornos_efet
    ```
    ```java
    // u9/u.java (linhas 283-295)
    oVar.f7357e = fVar.u("dep_efet");
    oVar.f7358f = fVar.u("dep_pend");
    oVar.f7360r = fVar.u("gast_pg");
    oVar.f7359g = fVar.u("gast_pend");
    oVar.C(fVar.u("saldo_ini"));
    oVar.D(fVar.j("saldo_ini_custom").booleanValue());
    oVar.f7361t = fVar.u("estornos_efet") * (-1.0d);
    oVar.f7362x = fVar.u("estornos_pend") * (-1.0d);
    oVar.f7363y = fVar.u("transf_cred_efet");
    oVar.G = fVar.u("transf_cred_pend");
    oVar.H = fVar.u("transf_deb_efet");
    oVar.I = fVar.u("transf_deb_pend");
    oVar.x(Double.valueOf(fVar.u("cheque_especial")));
    ```
- ✅ **Lido no código — Fórmulas exatas de Saldo Atual (`g()`), Saldo Previsto (`m()`) e Cheque Especial (`i()`, `n()`, `v()`):**
  - **Saldo Atual / Efetivado (`g()`):**
    $$\text{Saldo Atual} = (\text{saldoInicial} + \text{dep\_efet} + \text{transf\_cred\_efet} - \text{transf\_deb\_efet}) - (\text{gast\_pg} - |\text{estornos\_efet}|)$$
  - **Saldo Previsto (`m()`):**
    $$\text{Saldo Previsto} = (\text{saldoInicial} + \text{dep\_efet} + \text{dep\_pend} + \text{transf\_cred\_efet} + \text{transf\_cred\_pend} - \text{transf\_deb\_pend} - \text{transf\_deb\_efet}) - (\text{gast\_pg} + \text{gast\_pend} - |\text{estornos\_efet}| - |\text{estornos\_pend}|)$$
  - **Com Cheque Especial:** `i() = g() + chequeEspecial` (atual + limite) e `n() = m() + chequeEspecial` (previsto + limite). O método `v()` retorna `true` quando `chequeEspecial > 0 && g() < 0` (conta entrou no cheque especial).
  - **Prova (`java/cicero/minhasfinancas/entity/o.java`, linhas 114–164 e 182–184):**
    ```java
    public final double g() {
        return zj.c.f0(p() - (this.f7360r - this.f7361t), 2, cicero.minhasfinancas.util.q.ROUND_HALF_EVEN);
    }

    public final double i() {
        return g() + this.chequeEspecial;
    }

    public final double m() {
        return zj.c.f0(q() - (((this.f7360r + this.f7359g) - this.f7361t) - this.f7362x), 2, cicero.minhasfinancas.util.q.ROUND_HALF_EVEN);
    }

    public final double n() {
        return m() + this.chequeEspecial;
    }

    public final double p() {
        return ((this.saldoInicial + this.f7357e) + this.f7363y) - this.H;
    }

    public final double q() {
        return (((((this.saldoInicial + this.f7357e) + this.f7358f) + this.f7363y) + this.G) - this.I) - this.H;
    }

    public final boolean v() {
        return this.chequeEspecial > 0.0d && g() < 0.0d;
    }
    ```

---

#### 9.2.2 Como as Despesas de Cartão Afetam o Saldo da Conta (`Contas/Listar.sql` e `AccountMonetary/Expenses.sql`)
- ✅ **Lido no código — Regra da data `dt` na conta (Cartão vs Conta Corrente):**
  - Toda despesa no cartão possui `id_conta` apontando para a conta vinculada ao cartão (ou a conta informada no pagamento).
  - Enquanto a fatura está aberta/pendente (`status = 'pd'`), as despesas daquela fatura entram em `gast_pend` da conta vinculada no mês de vencimento da fatura (`despesas.data`), reduzindo o **Saldo Previsto (`m()`)** da conta naquele mês, mas **não** o Saldo Atual (`g()`).
  - Quando a fatura é paga, o status das despesas muda para `'pg'`, passando de `gast_pend` para `gast_pg`.
  - **Detalhe crucial da data `dt`:** Para despesas normais de conta corrente (`id_cartao_credito IN ('', '-1')`), quando pagas, a data `dt` usada para determinar em qual mês elas afetam o saldo da conta é a **`data_efetivacao`**. Já para **despesas de cartão de crédito** (`id_cartao_credito NOT IN ('', '-1')`), a cláusula `CASE` **ignora `data_efetivacao` e usa sempre `despesas.data` (a data de vencimento da fatura)**!
  - É exatamente por isso que, quando uma fatura é paga em outro mês (antecipada ou atrasada) ou recebe um adiantamento parcial, o método `bll/t.A0` cria o par de lançamentos de compensação (`-valor` no cartão na data da fatura e `+valor` direto na conta sem cartão na data real do pagamento — seção 9.1.5).
  - **Prova (`sql/Contas/Listar.sql`, linhas 119–128, e `sql/AccountMonetary/Expenses.sql`, linhas 12–21):**
    ```sql
    (CASE WHEN COALESCE(despesas_fixas_valor.id_cartao_credito, despesas.id_cartao_credito, '-1') IN ('', '-1') AND
    COALESCE(despesas_fixas.data_efetivacao, despesas.data_efetivacao,  '') != '' THEN
    COALESCE(despesas_fixas.data_efetivacao, despesas.data_efetivacao) ELSE
    (CASE despesas.recorrencia WHEN 'F' THEN
    datetime(strftime('%Y-%m', :datainicio) ||  '-' ||
    (CASE WHEN  substr('0'|| ifnull(despesas_fixas_valor.dia_venc, strftime('%d', despesas.data)), -2, 2) > strftime('%d',date(:datainicio,'start of month','+1 month','-1 day'))
     THEN   strftime('%d',date(:datainicio,'start of month','+1 month','-1 day'))
     ELSE   substr('0'|| ifnull(despesas_fixas_valor.dia_venc, strftime('%d', despesas.data)), -2, 2)
     END))
     ELSE despesas.data END) END) as dt
    ```

---

#### 9.2.3 Propagação do Saldo Inicial entre Meses (`u9/u.java` e `u9/v.java`)
- ✅ **Lido no código — Como o saldo passa de um mês para o outro (`u9/v.u0`, `u9/u.L0` e `u9/u.x0`):**
  - Ao recalcular meses passados até o mês atual (`u9/u.x0`, onde `z10 = true`), o saldo inicial (`si`) gravado para o mês seguinte é o **Saldo Atual/Efetivado (`g()`)** do mês anterior, respeitando caso o usuário tenha definido um saldo inicial manual (`if (z11 && oVarX0 != null && oVarX0.u()) return;`, onde `u()` é `si_custom == 'S'`).
  - Ao avançar do mês atual para meses futuros (`u9/u.L0` linhas 312–316, onde `localDate >= hoje.withDayOfMonth(1)` e `z10 = false`), o saldo inicial (`si`) projetado para o mês seguinte é o **Saldo Previsto (`m()`)**!
  - Se a preferência `ACUMULAR_SALDO_CONTAS` estiver desativada (`z13 == true`) em um mês futuro (`zIsAfter == true`), o saldo inicial do mês futuro é considerado `0.0d` (`oVar.C(0.0d)`).
  - **Prova (`java/u9/v.java`, linhas 109–128, e `java/u9/u.java`, linhas 298–317):**
    ```java
    // u9/v.java (linhas 109-128)
    public final synchronized void u0(cicero.minhasfinancas.entity.n nVar, LocalDate localDate, boolean z10, boolean z11) {
        cicero.minhasfinancas.entity.o oVarX0 = x0(localDate.getMonthOfYear(), localDate.getYear(), nVar.getId(), nVar.getIdProfile());
        if (z11 && oVarX0 != null && oVarX0.u()) {
            return;
        }
        if (oVarX0 == null) {
            cicero.minhasfinancas.entity.o oVar = new cicero.minhasfinancas.entity.o();
            oVar.z(nVar.getId());
            oVar.C(z10 ? nVar.f().g() : nVar.f().m());
            oVar.x(Double.valueOf(nVar.f().c()));
            F0(oVar, localDate);
        } else {
            double dJ = oVarX0.j();
            oVarX0.C(z10 ? nVar.f().g() : nVar.f().m());
            if (!z10) {
                oVarX0.x(Double.valueOf(nVar.f().c()));
            }
            q0(oVarX0, dJ, localDate);
        }
    }
    ```

---

#### 9.2.4 Quando uma Despesa Fixa vira linha em `despesas_fixas` (`u9/z.java` e `SalvarDespesaFixa.sql`)
- ✅ **Lido no código — Materialização sob demanda em `despesas_fixas`:**
  - Uma despesa com `recorrencia = 'F'` não possui linhas pré-geradas em `despesas_fixas`. Uma linha só é inserida via `SalvarDespesaFixa.sql` quando ocorre uma das 4 ações abaixo em um mês específico:
    1. **Pagar / Efetivar ou Reabrir a ocorrência do mês (`u9/z.X0`, linhas 3707–3748):** grava a linha do mês com `status = 'pg'` (ou `'pd'`) e `data_efetivacao`. Se a conta de pagamento mudou apenas naquele mês (`strY0 != qVar.Y0()`), também grava uma linha no mês seguinte (`localDateWithDayOfMonth = plusMonths(1)`) restaurando a conta original para não alterar os meses futuros!
    2. **Editar o valor ou dados da fixa no mês (`u9/z.Y0` linhas 3991–4083 e `u9/z.Z0` linhas 4205–4260):** grava a linha do mês com o novo valor. Se o usuário escolheu alterar **"apenas este mês"** (`z11 == true`), o código verifica se o mês seguinte já tem linha em `despesas_fixas`; se não tiver, insere automaticamente uma linha no mês seguinte (`plusMonths(1)`) com o **valor antigo** (`qVar.Q()`), porque as consultas SQL buscam o último valor com `date(despesas_fixas.data, 'start of month') <= date(:datainicio, 'start of month')`!
    3. **Excluir a fixa apenas naquele mês (`u9/z.n1`, linhas 1976–2001):** grava a linha do mês com `:excluido_mes = true` (`'S'`).
    4. **Alterar anexo da fixa (`u9/z.V1`, linhas 1355–1392):** grava a linha do mês com o novo `attach_path` e `attach_size`.
  - **Prova (`java/u9/z.java`, linhas 1978–2000 e 4041–4083):**
    ```java
    // Exclusão apenas no mês (u9/z.n1):
    if (qVar.h0()) {
        w9.p pVarU = u(g0("SalvarDespesaFixa", new String[0]));
        ...
        pVarU.o(":data", jc.b.a(qVar.s()));
        pVarU.m(":id_despesa", qVar.getId());
        pVarU.p(":excluido_mes", true);
        pVarU.a();
    }
    ```
    ```java
                        LocalDate localDateWithDayOfMonth = jc.b.p(date).plusMonths(1).withDayOfMonth(1);
                        w9.p pVarU2 = u("SELECT count(id_despesa) FROM despesas_fixas WHERE id_despesa = :id AND date(data, 'start of month') = date(:data, 'start of month') AND valor != :valor");
                        pVarU2.m(":id", qVar2.getId());
                        pVarU2.o(":data", localDateWithDayOfMonth);
                        pVarU2.j(":valor", Double.valueOf(qVar.Q()));
                        int iIntValue = pVarU2.e(0).intValue();
                        qVar3 = qVar2;
                        boolean z14 = L1(qVar, qVar3, map) && J1(qVar3.getId(), localDateWithDayOfMonth);
                        w9.p pVarU3 = u("SELECT count(id_despesa) FROM despesas_fixas WHERE id_despesa = :id AND date(data, 'start of month') = date(:data, 'start of month') AND COALESCE(excluido_mes, 'N') = 'S'");
                        pVarU3.m(":id", qVar3.getId());
                        pVarU3.o(":data", localDateWithDayOfMonth);
                        int iIntValue2 = pVarU3.e(0).intValue();
                        if (iIntValue == 0 && iIntValue2 == 0 && !z14) {
                            Object objT3 = T();
                            Object obj3 = map.get("idFixaApenasMes");
                            if (obj3 == null) {
                                map.put("idFixaApenasMes", objT3);
                            } else {
                                objT3 = obj3;
                            }
                            w9.p pVarU4 = u(strG0);
                            pVarU4.m(":id", (String) objT3);
                            pVarU4.j(":valor", Double.valueOf(qVar.Q()));
                            pVarU4.j(":cotacao", Double.valueOf(qVar.i()));
                            pVarU4.m(":monetary_context", null);
                            pVarU4.p(":contabilizar", qVar.D1());
                            pVarU4.m(":attach_path", qVar.a());
                            pVarU4.l(":attach_size", Long.valueOf(qVar.g()));
                            pVarU4.j(":juros", Double.valueOf(qVar.j2()));
                            pVarU4.m(":id_conta", qVar.Y0());
                            pVarU4.m(":obs", qVar.H());
                            pVarU4.o(":data", jc.b.b(localDateWithDayOfMonth, 1));
                            pVarU4.k(":dia_venc", Integer.valueOf(jc.b.s(qVar.s())));
                            pVarU4.n(":data_cadastro", qVar.m());
                            pVarU4.m(":id_despesa", qVar.getId());
                            pVarU4.f27571a.a(":data_efetivacao", w9.c.DATE, null);
                            pVarU4.m(Header.RESPONSE_STATUS_UTF8, str2);
                            pVarU4.p(":excluido_mes", qVar.e0());
                            pVarU4.m(":id_cartao_credito", qVar.l2());
                            pVarU4.q(":id_open_finance_transaction");
                            pVarU4.a();
                        }
    ```

---

### 9.3 Orçamentos (`Orcamentos/ListarMensaisDespesas.sql`, `u9/r0.java`, `Despesas/DataReferencia*.sql`)

#### 9.3.1 Cálculo de `efet`, `pend` e Meta Mensal (`ListarMensaisDespesas.sql`)
- ✅ **Lido no código — Soma por ocorrência e rateio (`ocorrencias` e `calc`):**
  - Para evitar duplicar encargos/juros quando uma despesa tem múltiplos rateios (`despesas_cat_valor`), a CTE `ocorrencias` agrupa primeiro por `(orcamentos.id, despesas.id_despesa)`:
    - `efet = coalesce(SUM(despesas.efet * cotacao) + MAX(juros_efet * cotacao), 0)`
    - `pend = coalesce(SUM(despesas.pend * cotacao) + MAX(juros_pend * cotacao), 0)`
    Onde `despesas.efet` é `catmap.valor` quando o status da despesa é `'pg'` (e `0` caso contrário), e `despesas.pend` é `catmap.valor` quando o status é `'pd'`.
  - Como estornos no cartão possuem `catmap.valor < 0`, eles entram na soma **reduzindo** `efet` (se efetivados) ou `pend` (se pendentes) do orçamento daquela categoria!
  - A meta do mês (`orc_meta_val`) usa a linha mais recente de `orcamentos_mensal` com `date(orcamentos_mensal.data, 'start of month') <= date(:datainicio, 'start of month')` (valendo daí em diante, igual às exceções de cartão). Se `perc_receitas > 0`, calcula `(:valor_receitas * perc_receitas) / 100.0`.
  - **Prova (`sql/Orcamentos/ListarMensaisDespesas.sql`, linhas 21–25, 44–50, 61–70 e 199–209):**
    ```sql
    CASE
    WHEN coalesce(orc_meta.perc_receitas, orcamentos.perc_receitas, 0) > 0
    THEN (:valor_receitas * coalesce(orc_meta.perc_receitas, orcamentos.perc_receitas, 0)) / 100.0
    ELSE COALESCE(orc_meta.meta, orcamentos.meta)
    END AS orc_meta_val,
    ...
    coalesce(SUM(despesas.efet * cotacao) + MAX(juros_efet * cotacao),0) as efet,
    coalesce(SUM(despesas.pend * cotacao) + MAX(juros_pend * cotacao),0) as pend
    ...
    GROUP BY orcamentos.id, despesas.id_despesa
    ```

#### 9.3.2 Filtros de Escopo: `ignore_orc`, `nao_somadas`, Categorias, Cartões e Tags (`ListarMensaisDespesas.sql`)
- ✅ **Lido no código — O que entra e o que fica de fora do Orçamento:**
  1. `coalesce(despesas.ignore_orc, 'N') = 'N'`: despesas com "Ignorar no orçamento" marcado nunca entram.
  2. `(coalesce(orcamentos.nao_somadas, 'S') = 'S' OR (coalesce(despesas.somar_total, 'S') = 'S') AND conta_somar_total = 'S')`: se o orçamento desmarcar `nao_somadas` (`'N'`), entram apenas despesas e contas que têm `somar_total = 'S'`.
  3. **Escopo de Cartões (`orcamentos_cartoes`):** se o orçamento **não** tem linhas em `orcamentos_cartoes`, entram **todas** as despesas (tanto de contas bancárias `id_card = '-1'` quanto de qualquer cartão de crédito). Se o orçamento tem linhas em `orcamentos_cartoes`, entram **apenas** despesas cujo `COALESCE(despesas_fixas_valor.id_cartao_credito, despesas.id_cartao_credito)` esteja em `orcamentos_cartoes`.
  4. **Escopo de Categorias (`orcamentos_categorias`):** se vazio, entram todas; se preenchido, filtra por `id_categoria` (e `id_subcategoria` quando `COALESCE(oc.id_subcategoria, '-1') != '-1'`).
  5. **Escopo de Tags (`orcamentos_tags` e `tipo_logica_tags`):** suporta `'OR'` (pelo menos uma tag vinculada a `despesas.id_origem`), `'AND'` (todas as tags do orçamento presentes na despesa) e `'NONE'`/`'XOR'` (nenhuma das tags presente na despesa).
  - **Prova (`sql/Orcamentos/ListarMensaisDespesas.sql`, linhas 115–191):**
    ```sql
    AND coalesce(despesas.ignore_orc, 'N') = 'N'
    ...
    AND (coalesce(orcamentos.nao_somadas, 'S') = 'S' OR (coalesce(despesas.somar_total, 'S') = 'S') AND conta_somar_total = 'S')
    ...
    /* ===== CARTÕES ===== */
    AND (
      NOT EXISTS (
        SELECT 1 FROM orcamentos_cartoes oc
        WHERE oc.id_orcamento = orcamentos.id
      )
      OR EXISTS (
        SELECT 1
        FROM orcamentos_cartoes oc
        WHERE oc.id_orcamento = orcamentos.id AND oc.id_cartao = id_card
      )
    )
    ```

#### 9.3.3 Em qual Mês a Compra no Cartão Consome o Orçamento (`u9/r0.java`, `u9/z.java` e `DataReferencia*.sql`)
- ✅ **Lido no código — Substituição de `{param_data_ref}` conforme a Data de Referência:**
  - Em `u9/r0.u0` (linhas 370–377), o orçamento mensal usa `zVar.u1(aVar5, lVar.f7194b0, false, lVar.f7196c0)` para substituir `{param_data_ref}` (com padrão `aVar5 = LANCAMENTO` quando `null`):
    1. **Modo `LANCAMENTO` padrão (`Despesas/DataReferenciaLancamento.sql`):**
       - Para compras **à vista / únicas (`recorrencia = 'N'`)**: usa `despesas.data_cadastro` (a data da compra!). Ou seja, uma compra à vista no cartão feita em março para a fatura de abril consome o orçamento de **março**!
       - Para compras **parceladas (`recorrencia = 'M'`)**: usa o mês de `despesas.data` (mês de vencimento de cada parcela) combinado com o dia de `despesas.data_cadastro`.
    2. **Modo `LANCAMENTO` + "Considerar apenas no mês de lançamento" (`z10 == true`, `Despesas/DataReferenciaLancamentoApenas.sql`):**
       - Usa `despesas.data_cadastro` para **todas** as ocorrências (inclusive todas as parcelas de uma compra parcelada caem integralmente no orçamento do mês da compra!).
    3. **Modo `LANCAMENTO` + "Distribuir parcelas a partir do lançamento" (`z12 == true`, `Despesas/DataReferenciaLancamentoDistribuir.sql`):**
       - Projeta a 1ª parcela no mês de `data_cadastro` da parcela 1 e distribui as demais em `+(num_parcela - 1) month` a partir da compra, independentemente do mês de vencimento da fatura!
    4. **Modo `VENCIMENTO` (`Despesas/DataReferenciaVencimento.sql`):**
       - Usa `despesas.data` (todas as compras do cartão consomem o orçamento no **mês de vencimento da fatura**).
    5. **Modo `EFETIVACAO` (`Despesas/DataReferenciaEfetivacao.sql`):**
       - Para despesas de cartão (`id_cartao_credito != '-1'`), usa `despesas.data` (mês da fatura); para despesas de conta (`id_cartao_credito = '-1'`), usa `data_efetivacao`.
  - **Prova (`java/u9/z.java`, linhas 2129–2144, e `sql/Despesas/DataReferenciaLancamento.sql`, linhas 1–13):**
    ```java
    public final String u1(cicero.minhasfinancas.entity.filtro.a aVar, boolean z10, boolean z11, boolean z12) {
        int i6 = y.f26466b[aVar.ordinal()];
        if (i6 == 1) {
            return z11 ? g0("DataReferenciaEfetivacaoApenas.sql", new String[0]) : g0("DataReferenciaEfetivacao.sql", new String[0]);
        }
        if (i6 != 2) {
            if (i6 == 3) {
                return g0("DataReferenciaVencimento.sql", new String[0]);
            }
            throw new RuntimeException("Data de referência não suportado");
        }
        if (z12) {
            return g0("DataReferenciaLancamentoDistribuir.sql", new String[0]);
        }
        return z10 ? g0("DataReferenciaLancamentoApenas.sql", new String[0]) : g0("DataReferenciaLancamento.sql", new String[0]);
    }
    ```
    ```sql
    (CASE despesas.recorrencia WHEN 'F' THEN
     datetime(strftime('%Y-%m', :datainicio) ||  '-' ||
     (CASE WHEN  substr('0'|| ifnull(despesas_fixas_valor.dia_venc, strftime('%d', despesas.data)), -2, 2) > strftime('%d',date(:datainicio,'start of month','+1 month','-1 day'))
      THEN   strftime('%d',date(:datainicio,'start of month','+1 month','-1 day'))
      ELSE   substr('0'|| ifnull(despesas_fixas_valor.dia_venc, strftime('%d', despesas.data)), -2, 2)
      END))
      WHEN 'M' THEN
     datetime(strftime('%Y-%m', despesas.data) ||  '-' ||
     (CASE WHEN  substr('0'|| strftime('%d', despesas.data_cadastro), -2, 2) > strftime('%d', date(despesas.data,'start of month','+1 month','-1 day'))
      THEN   strftime('%d',date(despesas.data,'start of month','+1 month','-1 day'))
      ELSE   substr('0'|| strftime('%d', despesas.data_cadastro), -2, 2)
      END))
      ELSE despesas.data_cadastro END)
    ```

---

### 9.4 Fechamento por Dias Úteis e Fechamento Dinâmico (`mc/b3.java`, `entity/f.java`)

- ✅ **Lido no código — 1. O que a coluna `fechamento_dias_uteis` realmente faz (`vencimentoDiasUteis` / `fVar.f0()` em `mc/b3.w`):**
  - Apesar de a coluna no SQLite se chamar `fechamento_dias_uteis`, no código Java ela é lida para o booleano `vencimentoDiasUteis` (`fVar.f0()`, linha 101 de `entity/f.java`).
  - No método `mc/b3.w` (linhas 1990–2051), quando `fVar.f0()` é `true`, o código ajusta a **data de vencimento da fatura (`diaVenciomentoFatura` / `f7174x`)** para o **próximo dia útil**, avançando de 1 em 1 dia (`localDatePlusDays = localDatePlusDays.plusDays(1)`) enquanto a data cair em:
    - Sábado (`dayOfWeek == 6`) ou Domingo (`dayOfWeek == 7`);
    - Ou, quando o app está em locale brasileiro (`App.i()`), em um **feriado nacional brasileiro**:
      - **Fixos:** `01/01` (Confraternização Universal), `21/04` (Tiradentes), `01/05` (Dia do Trabalho), `07/09` (Independência), `12/10` (N. Sra. Aparecida), `02/11` (Finados), `15/11` (Proclamação da República), `20/11` (Consciência Negra), `25/12` (Natal).
      - **Móveis (calculados pelo algoritmo de Meeus/Jones/Butcher para o domingo de Páscoa do ano):** `Páscoa - 48 dias`, `Páscoa - 47 dias` e `Páscoa - 46 dias` (segunda, terça de Carnaval e Quarta-feira de Cinzas), `Páscoa - 2 dias` (Sexta-feira Santa) e `Páscoa + 60 dias` (Corpus Christi).
  - Ao mesmo tempo, `b3.w` salva a **data de vencimento original sem o ajuste de dias úteis** no campo `fVar.f7175y` (`localDateB`) e o dia original em `fVar.f7168d` (`fVar.u()`).
    - **Prova (`java/mc/b3.java`, linhas 1990–2051):**
    ```java
        public static androidx.recyclerview.widget.n w(cicero.minhasfinancas.entity.f fVar, LocalDate localDate, LocalDate localDate2, Integer num) {
            boolean z10;
            LocalDate localDate3;
            if (localDate2 == null) {
                localDate2 = jc.b.b(localDate, num != null ? num.intValue() : fVar.v());
            }
            LocalDate localDate4 = localDate2;
            if (fVar.f0()) {
                LocalDate localDatePlusDays = localDate4;
                loop0: while (true) {
                    if (localDatePlusDays.getDayOfWeek() != 6 && localDatePlusDays.getDayOfWeek() != 7) {
                        App.f5482g.getClass();
                        if (!App.i()) {
                            break;
                        }
                        int year = localDatePlusDays.getYear();
                        ArrayList arrayList = new ArrayList();
                        arrayList.add(new LocalDate(year, 1, 1));
                        arrayList.add(new LocalDate(year, 4, 21));
                        arrayList.add(new LocalDate(year, 5, 1));
                        arrayList.add(new LocalDate(year, 9, 7));
                        arrayList.add(new LocalDate(year, 10, 12));
                        arrayList.add(new LocalDate(year, 11, 2));
                        arrayList.add(new LocalDate(year, 11, 15));
                        arrayList.add(new LocalDate(year, 11, 20));
                        arrayList.add(new LocalDate(year, 12, 25));
                        int year2 = localDatePlusDays.getYear();
                        int i6 = year2 % 19;
                        int i10 = year2 / 100;
                        int i11 = year2 % 100;
                        int i12 = (((((i6 * 19) + i10) - (i10 / 4)) - (((i10 - ((i10 + 8) / 25)) + 1) / 3)) + 15) % 30;
                        int i13 = (((((i11 / 4) * 2) + (((i10 % 4) * 2) + 32)) - i12) - (i11 % 4)) % 7;
                        int i14 = ((i12 + i13) - ((((i13 * 22) + ((i12 * 11) + i6)) / 451) * 7)) + 114;
                        LocalDate localDate5 = new LocalDate(year2, i14 / 31, (i14 % 31) + 1);
                        ArrayList arrayList2 = new ArrayList();
                        arrayList2.add(localDate5.minusDays(48));
                        arrayList2.add(localDate5.minusDays(47));
                        arrayList2.add(localDate5.minusDays(46));
                        arrayList2.add(localDate5.minusDays(2));
                        arrayList2.add(localDate5.plusDays(60));
                        Iterator it = arrayList.iterator();
                        do {
                            if (!it.hasNext()) {
                                Iterator it2 = arrayList2.iterator();
                                do {
                                    if (!it2.hasNext()) {
                                        break loop0;
                                    }
                                } while (!((LocalDate) it2.next()).isEqual(localDatePlusDays));
                            }
                        } while (!((LocalDate) it.next()).isEqual(localDatePlusDays));
                    }
                    localDatePlusDays = localDatePlusDays.plusDays(1);
                }
                z10 = !localDatePlusDays.isEqual(localDate4);
                localDate3 = localDatePlusDays;
            } else {
                z10 = false;
                localDate3 = localDate4;
            }
            return new androidx.recyclerview.widget.n(localDate3, localDate4, localDate3.getDayOfMonth(), localDate4.getDayOfMonth(), z10);
        }
    ```
- ✅ **Lido no código — 2. Cálculo da Data de Fechamento: Fixo vs Dinâmico (`dias_fechamento` / `fVar.w()` em `mc/b3.u`):**
  - O método `mc/b3.u(fVar, localDate, localDateB, diaVencOriginal)` calcula a data de fechamento (`f7176z`) da fatura daquele mês:
    - **Modo Fixo (`fVar.w() == -1`, ou seja, `dias_fechamento == -1`):**
      - Compara o `dia_fecha` configurado (`fVar.s()`) com o `dia_venc` original (`num` / `fVar.u()`):
      - Se `dia_fecha > dia_venc`: a data de fechamento cai no **mês anterior** ao vencimento (`jc.b.b(localDate.minusMonths(1), fVar.r())`).
      - Se `dia_fecha <= dia_venc`: a data de fechamento cai no **mesmo mês** do vencimento (`jc.b.b(localDate, fVar.r())`).
    - **Modo Dinâmico (`fVar.w() != -1`, ex.: fechar `N` dias corridos antes do vencimento):**
      - Subtrai `fVar.w()` (`dias_fechamento`) da **data de vencimento original não ajustada** (`localDate2` / `f7175y`): `localDate2.minusDays(fVar.w())`.
  - **Prova (`java/mc/b3.java`, linhas 1965–1973):**
    ```java
    public static LocalDate u(cicero.minhasfinancas.entity.f fVar, LocalDate localDate, LocalDate localDate2, Integer num) {
        if (fVar.w() == -1) {
            return fVar.s() > (num != null ? num.intValue() : fVar.u()) ? jc.b.b(localDate.minusMonths(1), fVar.r()) : jc.b.b(localDate, fVar.r());
        }
        if (localDate2 == null) {
            localDate2 = LocalDate.fromDateFields(CivilDateTime.toDate(fVar.f7175y));
        }
        return localDate2.minusDays(fVar.w());
    }
    ```

---

### 9.5 Como reproduzir esta análise
1. Emulador Android com Google Play (Android Studio) → instalar o Minhas Finanças.
2. `adb shell pm path cicero.minhasfinancas` e `adb pull` do `base.apk`.
3. JADX (`jadx --no-res`) para o Java; extrair `assets/SQL/*.sql` do próprio APK (é um ZIP).
4. Material extraído disponível localmente (somente leitura) em `C:\Tools\mf_android\` (`sql/` e `java/`).

## 10. Apêndice: esquema completo (50 tabelas de dados)

Só nomes e tipos de colunas; nenhum dado pessoal. `*` = chave primária.

<details><summary><code>cartoes_credito</code> (25 colunas)</summary>

`*id`, `id_profile`, `nome`, `cor`, `img_id`, `num_cartao`, `limite`, `id_conta`, `dia_venc`, `dia_fecha`, `data_exclusao`, `conta_vinculada`, `padrao`, `tipo`, `fechamento_dias_uteis`, `text_alt`, `sequence`, `dias_fechamento`, `attach_size`, `nome_carteira`, `id_item`, `id_open_finance_account`, `holder_type`, `image_id`, `image_url`

</details>

<details><summary><code>cartoes_credito_mes</code> (12 colunas)</summary>

`*id_cartao`, `*mes`, `*ano`, `limite`, `id_conta`, `dia_venc`, `dia_fecha`, `fatura_paga`, `conta_vinculada`, `attach_id`, `attach_path`, `attach_size`

</details>

<details><summary><code>contas</code> (29 colunas)</summary>

`*id`, `descricao`, `exibir_resumo`, `data_cadastro`, `data_exclusao`, `somar_total`, `padrao`, `id_categoria`, `cheque_especial`, `fav`, `exibir_saldo`, `image_id`, `padrao_importacao`, `dados_adicionais`, `sequence`, `id_profile`, `currency`, `liquidacao`, `investimento`, `subtype`, `number`, `id_item`, `id_open_finance_account`, `image_url`, `id_conta_pai`, `conta_pai`, `somar_todas_contas_agrupadas`, `pendente_primeira_reconciliacao_saldo_tempo_real`, `routing_number`

</details>

<details><summary><code>contas_cat</code> (10 colunas)</summary>

`*id`, `id_profile`, `descricao`, `cor`, `padrao`, `rate`, `not_dash`, `not_resume`, `not_balance`, `icon_id`

</details>

<details><summary><code>contas_saldo</code> (7 colunas)</summary>

`*id_conta`, `*mes`, `*ano`, `si`, `cheque_especial`, `obs`, `si_custom`

</details>

<details><summary><code>cotacoes</code> (7 colunas)</summary>

`base`, `symbol`, `rate`, `date`, `last`, `expiration`, `auto`

</details>

<details><summary><code>despesas</code> (70 colunas)</summary>

`*id`, `id_profile`, `descricao`, `data_evento`, `id_event`, `id_calendario`, `num_parcela`, `num_parcelas`, `id_categoria`, `id_origem`, `id_conta`, `data_cadastro`, `obs`, `status`, `valor`, `recorrencia`, `data`, `latitude`, `longitude`, `sms`, `juros`, `id_subcategoria`, `id_cartao_credito`, `id_despesa_estornada`, `data_update`, `data_exclusao`, `considerar_estatistica`, `contabilizar`, `ef_auto`, `parc_inicial`, `somar_total`, `dados_fatura`, `attach_id`, `attach_path`, `automatica`, `intervalo`, `id_orig_parcial`, `dt_orig_parcial`, `economia_mensal`, `ef_inicio_dia`, `data_efetivacao`, `local`, `place_id`, `cupom_url`, `adiantamento_fatura`, `limite_cartao`, `attach_size`, `ignore_orc`, `id_open_finance_transaction`, `descricao_open_finance`, `category_open_finance`, `possivel_transferencia_of`, `possivel_fixa_mensal`, `data_registro_of`, `id_provider`, `contabilidade`, `id_membro`, `regra_efetivacao_parcial_open_finance`, `valor_parcial_open_finance`, `reconhecer_valor_diferente`, `reconhecer_data_diferente`, `lembrete_vencimento`, `cotacao`, `currency`, `origem_ajuste`, `ultima_modificacao`, `buscar_similares`, `sugerir_descricao`, `kids_link`, `monetary_context`

</details>

<details><summary><code>despesas_cat</code> (11 colunas)</summary>

`*id`, `id_profile`, `nome`, `cor`, `rate`, `orcamento`, `not_dash`, `icon_id`, `not_resume`, `not_balance`, `data_exclusao`

</details>

<details><summary><code>despesas_cat_valor</code> (8 colunas)</summary>

`*id`, `id_despesa`, `id_categoria`, `id_subcategoria`, `valor`, `obs`, `excluido`, `data`

</details>

<details><summary><code>despesas_fixas</code> (24 colunas)</summary>

`*id`, `id_despesa`, `data`, `valor`, `status`, `obs`, `id_conta`, `id_cartao_credito`, `contabilizar`, `excluido_mes`, `juros`, `dia_venc`, `attach_id`, `attach_path`, `data_efetivacao`, `attach_size`, `ignore_orc`, `data_cadastro`, `id_membro`, `cotacao`, `currency`, `id_open_finance_transaction`, `obs_futura`, `monetary_context`

</details>

<details><summary><code>despesas_subcat</code> (9 colunas)</summary>

`*id`, `id_profile`, `id_categoria`, `nome`, `cor`, `icon_id`, `rate`, `orcamento`, `data_exclusao`

</details>

<details><summary><code>emprestimos</code> (17 colunas)</summary>

`*id`, `id_profile`, `descricao`, `pessoa`, `concedido`, `moeda`, `id_conta`, `data`, `principal`, `saldo_historico`, `arquivado`, `observacao`, `data_previsao_quitacao`, `taxa_juros`, `periodicidade_juros`, `data_referencia_juros`, `correcao_tr`

</details>

<details><summary><code>emprestimos_transacoes_sync</code> (7 colunas)</summary>

`*id_profile`, `*tipo_transacao`, `*id_transacao`, `revision`, `change_id`, `deleted`, `released`

</details>

<details><summary><code>emprestimos_vinculos</code> (8 colunas)</summary>

`*id`, `id_profile`, `id_emprestimo`, `id_transacao`, `tipo_transacao`, `papel`, `valor`, `data`

</details>

<details><summary><code>filtros</code> (22 colunas)</summary>

`*id`, `descricao`, `data_inicio`, `data_fim`, `recorrencia`, `tipo_data`, `tipo`, `obs`, `hashtag`, `temp`, `order_index`, `status`, `id_profile`, `apenas_debito`, `resumo`, `descricao_transacao`, `view_type`, `group_by`, `transacoes`, `mes_lancamento`, `distribuir_parcelas_lancamento`, `tipo_logica_tags`

</details>

<details><summary><code>filtros_cartoes</code> (2 colunas)</summary>

`id_filtro`, `id_cartao`

</details>

<details><summary><code>filtros_categorias</code> (4 colunas)</summary>

`id_filtro`, `id_categoria`, `id_subcategoria`, `tipo`

</details>

<details><summary><code>filtros_contas</code> (3 colunas)</summary>

`id_filtro`, `id_conta`, `tipo_conta`

</details>

<details><summary><code>filtros_tags</code> (2 colunas)</summary>

`id_filtro`, `id_tag`

</details>

<details><summary><code>login</code> (2 colunas)</summary>

`*id`, `pwd`

</details>

<details><summary><code>membros</code> (9 colunas)</summary>

`id`, `nome`, `data_nascimento`, `parentesco`, `url_foto`, `foto_doc_id`, `arquivado`, `id_perfil`, `id_dispositivo`

</details>

<details><summary><code>mf_kids_expense_dirty</code> (2 colunas)</summary>

`*expense_id`, `revision`

</details>

<details><summary><code>mf_kids_expense_metadata</code> (2 colunas)</summary>

`*key`, `value`

</details>

<details><summary><code>mf_kids_expense_projection</code> (11 colunas)</summary>

`*projection_key`, `link`, `actual_expense_id`, `source_expense_id`, `desired`, `applied`, `command`, `issued_revision`, `observed_revision`, `status`, `error_code`

</details>

<details><summary><code>modelos_csv</code> (9 colunas)</summary>

`*id`, `valor_negativo_despesas`, `descricao`, `observacoes`, `id_conta`, `id_cartao`, `separador`, `possui_cabecalho`, `formato_data`

</details>

<details><summary><code>modelos_csv_campos</code> (4 colunas)</summary>

`*id`, `coluna`, `id_modelo`, `campo`

</details>

<details><summary><code>notas</code> (14 colunas)</summary>

`*id`, `id_profile`, `titulo`, `conteudo`, `cor`, `arquivada`, `criado_em`, `atualizado_em`, `excluido_firestore`, `attach_id`, `attach_path`, `attach_size`, `attach_added_at`, `exibir_resumo`

</details>

<details><summary><code>notificacoes</code> (10 colunas)</summary>

`id`, `id_profile`, `texto`, `horario`, `package`, `tipo`, `valor`, `local`, `ignorar_similares`, `ignorar_package`

</details>

<details><summary><code>objetivos</code> (13 colunas)</summary>

`*id`, `id_profile`, `descricao`, `meta`, `data_cadastro`, `expec`, `data_realizado`, `saldo_inicial`, `motivacao`, `realizado`, `icon_id`, `color`, `id_conta`

</details>

<details><summary><code>objetivos_dep</code> (6 colunas)</summary>

`*id`, `id_objetivo`, `valor`, `data`, `mensal`, `obs`

</details>

<details><summary><code>open_finance_items</code> (33 colunas)</summary>

`id`, `id_perfil`, `status`, `owner`, `execution_status`, `initial_status_sync`, `status_detail`, `created_at`, `vinculo_manual_at`, `updated_at`, `disconnected_at`, `last_attempt_sync_at`, `last_successful_sync_at`, `last_successful_sync_action_id`, `last_successful_sync_source`, `last_error_message`, `last_error_at`, `institution_url`, `image_url`, `sandbox`, `open_finance`, `primary_color`, `country_connector`, `type_connector`, `status_connector`, `name_connector`, `id_connector`, `last_update_request_at`, `update_count_date`, `update_count_today`, `min_update_frequency_hours`, `image_id`, `reconnect_transactions_from_at`

</details>

<details><summary><code>open_finance_transaction_states</code> (6 colunas)</summary>

`*id`, `id_profile`, `id_item`, `account_id`, `transaction_id`, `payload`

</details>

<details><summary><code>orcamentos</code> (23 colunas)</summary>

`*id`, `id_profile`, `meta`, `tipo`, `descricao`, `cor`, `icon_id`, `perc_alerta`, `perc_receitas`, `id_orcamento_receita_referencia`, `data_inicial`, `data_final`, `notify_over`, `exibir_resumo`, `nao_somadas`, `saldo_previsto`, `tipo_logica_tags`, `data_criacao`, `data_exclusao`, `somar`, `operacao_filtro`, `data_referencia`, `base_receita_referencia`

</details>

<details><summary><code>orcamentos_agrupamento</code> (2 colunas)</summary>

`id_pai`, `id_filho`

</details>

<details><summary><code>orcamentos_cartoes</code> (2 colunas)</summary>

`id_orcamento`, `id_cartao`

</details>

<details><summary><code>orcamentos_categorias</code> (3 colunas)</summary>

`id_orcamento`, `id_categoria`, `id_subcategoria`

</details>

<details><summary><code>orcamentos_mensal</code> (8 colunas)</summary>

`id_orcamento`, `meta`, `efet`, `pend`, `data`, `id_orcamento_receita_referencia`, `perc_receitas`, `base_receita_referencia`

</details>

<details><summary><code>orcamentos_tags</code> (2 colunas)</summary>

`id_orcamento`, `id_tag`

</details>

<details><summary><code>preferencias</code> (34 colunas)</summary>

`naoListarPagos`, `obsAutomatica`, `idCategoriaInicial`, `flagDate`, `horarioAlarme`, `ativarAlarmeCalendario`, `marcarEventosExternos`, `idCalendario`, `ativarIntegracaoCalendario`, `orderField`, `pendenteSempre`, `flag`, `enableNotification`, `vibrarTeclas`, `idCategoriaFiltro`, `considereTodos`, `considereDataCadastro`, `marcarVencidos`, `dataFim`, `dataInicio`, `apenasMesAtual`, `iniciarComFinanca`, `dataCadastroManual`, `tipoGasto`, `nomeUsuario`, `avisarGastos`, `*id`, `indexAntecedenciaAvisos`, `lastCountId`, `answer`, `question`, `user`, `update_id`, `prefs`

</details>

<details><summary><code>profiles</code> (8 colunas)</summary>

`*id`, `name`, `current`, `color`, `icon`, `archived`, `currency`, `pin`

</details>

<details><summary><code>receitas</code> (51 colunas)</summary>

`*id`, `id_origem`, `id_profile`, `id_conta`, `data`, `valor`, `descricao`, `somar_total`, `considerar_estatistica`, `data_exclusao`, `data_cadastro`, `id_categoria`, `id_subcategoria`, `data_update`, `obs`, `efetivado`, `ef_auto`, `intervalo`, `num_parcela`, `num_parcelas`, `recorrencia`, `attach_id`, `attach_path`, `id_orig_parcial`, `dt_orig_parcial`, `economia_mensal`, `ef_inicio_dia`, `local`, `data_efetivacao`, `attach_size`, `ignore_orc`, `id_open_finance_transaction`, `descricao_open_finance`, `category_open_finance`, `possivel_transferencia_of`, `data_registro_of`, `possivel_fixa_mensal`, `id_provider`, `id_membro`, `regra_efetivacao_parcial_open_finance`, `valor_parcial_open_finance`, `reconhecer_valor_diferente`, `reconhecer_data_diferente`, `lembrete_vencimento`, `origem_ajuste`, `cotacao`, `currency`, `ultima_modificacao`, `buscar_similares`, `sugerir_descricao`, `monetary_context`

</details>

<details><summary><code>receitas_cat</code> (10 colunas)</summary>

`*id`, `id_profile`, `descricao`, `cor`, `rate`, `orcamento`, `not_dash`, `icon_id`, `not_resume`, `data_exclusao`

</details>

<details><summary><code>receitas_fixas</code> (20 colunas)</summary>

`*id`, `id_receita`, `data`, `excluido_mes`, `valor`, `obs`, `efetivado`, `id_conta`, `dia_venc`, `attach_id`, `attach_path`, `data_efetivacao`, `attach_size`, `ignore_orc`, `cotacao`, `currency`, `id_membro`, `id_open_finance_transaction`, `obs_futura`, `monetary_context`

</details>

<details><summary><code>receitas_subcat</code> (9 colunas)</summary>

`*id`, `id_profile`, `id_categoria`, `nome`, `cor`, `icon_id`, `rate`, `orcamento`, `data_exclusao`

</details>

<details><summary><code>sugestoes_ignore</code> (3 colunas)</summary>

`desc`, `type`, `id_profile`

</details>

<details><summary><code>tags</code> (4 colunas)</summary>

`id`, `id_profile`, `nome`, `cor`

</details>

<details><summary><code>tags_transacoes</code> (3 colunas)</summary>

`id_transacao`, `tipo_transacao`, `id_tag`

</details>

<details><summary><code>transaction_action_journal</code> (7 colunas)</summary>

`*action_id`, `owner_id`, `device_id`, `context`, `action`, `date`, `metadados`

</details>

<details><summary><code>transferencias</code> (33 colunas)</summary>

`*id`, `id_profile`, `id_origem`, `id_conta_origem`, `id_conta_destino`, `data`, `valor`, `contabilizada`, `descricao`, `obs`, `data_update`, `recorrencia`, `id_desp_encargos`, `ef_auto`, `intervalo`, `num_parcela`, `num_parcelas`, `data_exclusao`, `attach_id`, `attach_path`, `ef_inicio_dia`, `cotacao`, `attach_size`, `id_open_finance_transaction_origem`, `id_open_finance_transaction_destino`, `descricao_open_finance`, `id_provider`, `data_cadastro`, `data_efetivacao`, `data_registro_of`, `ultima_modificacao`, `sugerir_descricao`, `monetary_context`

</details>

<details><summary><code>transferencias_fixas</code> (18 colunas)</summary>

`*id`, `id_transferencia`, `id_conta_origem`, `id_conta_destino`, `data`, `excluido_mes`, `valor`, `dia_venc`, `contabilizada`, `id_desp_encargos`, `obs`, `attach_id`, `attach_path`, `cotacao`, `attach_size`, `data_efetivacao`, `obs_futura`, `monetary_context`

</details>
