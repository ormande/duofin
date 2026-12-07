# Engenharia Reversa: Minhas Finanças — Módulo de Cartões de Crédito e Conexões do Sistema

> **Relatório Técnico de Engenharia Reversa**  
> **Origem dos artefatos inspecionados:**  
> - **Aplicativo Instalado (Windows Store / MSIX):** `C:\Program Files\WindowsApps\MinhasFinanas.MinhasFinanas-ControleFinanceiroPess_1.2610.454.0_x64__bpeqwbaddvkty\`  
> - **Banco de Dados Real (SQLite):** `C:\Users\User\AppData\Local\Packages\MinhasFinanas.MinhasFinanas-ControleFinanceiroPess_bpeqwbaddvkty\LocalCache\Roaming\br.cicero.minhasfinancas\Minhas Finanças\databases\minhasfinancas.db`  
> - **Binário AOT Flutter / Dart:** `app.so` e `MinhasFinancas.exe` inspecionados via REA / strings e decompilação de símbolos  

---

## 1. Localização e Estrutura dos Arquivos do App "Minhas Finanças"

O aplicativo **Minhas Finanças** no Windows é empacotado como um aplicativo Flutter nativo (desktop) via MSIX / UWP com sincronização via Firebase / Cloud Firestore e armazenamento local via SQLite.

1. **Diretório de Instalação do Executável e Assets:**
   ```
   C:\Program Files\WindowsApps\MinhasFinanas.MinhasFinanas-ControleFinanceiroPess_1.2610.454.0_x64__bpeqwbaddvkty\
   ├── MinhasFinancas.exe
   ├── flutter_windows.dll
   └── data\
       ├── app.so (Código de máquina AOT compilado em Dart)
       └── flutter_assets\
   ```

2. **Diretório de Dados e Banco de Dados Local SQLite:**
   ```
   C:\Users\User\AppData\Local\Packages\MinhasFinanas.MinhasFinanas-ControleFinanceiroPess_bpeqwbaddvkty\LocalCache\Roaming\br.cicero.minhasfinancas\Minhas Finanças\databases\
   ├── minhasfinancas.db (Banco de dados principal contendo todas as tabelas)
   ├── firestore_actions.db (Fila offline de sincronização)
   └── logs.db
   ```

---

## 2. Modelagem do Banco de Dados (Schema Inspecionado)

### 2.1. Tabela `cartoes_credito` (Cadastro Geral do Cartão)
Armazena a entidade e regras padrão do cartão:
- `id` (TEXT, PK): UUID do cartão.
- `id_profile` (TEXT): ID do perfil/usuário.
- `nome` (TEXT): Nome comercial do cartão (ex: "Nubank Ultravioleta", "Riachuelo Mastercard").
- `cor` (Numeric): Cor primária em formato inteiro ARGB.
- `img_id` / `image_id` / `image_url`: Identificador do ícone ou logotipo da bandeira (Mastercard, Visa, Elo, Amex, Hipercard, etc.).
- `num_cartao` (TEXT): Últimos 4 dígitos para identificação (ex: "3456").
- `limite` (Numeric): Limite total de crédito atribuído.
- `id_conta` (TEXT): Conta bancária padrão vinculada para pagamento/débito automático.
- `conta_vinculada` (TEXT, 'S' ou 'N'): Se ativado, vincula as ações de pagamento diretamente à conta bancária padrão sem precisar perguntar toda vez.
- `dia_venc` (Numeric): Dia do mês em que a fatura vence (1 a 31).
- `dia_fecha` (Numeric): Dia do mês em que a fatura fecha (1 a 31).
- `fechamento_dias_uteis` (TEXT, 'S' ou 'N'): Se 'S', o fechamento só pode ocorrer em dias úteis (deslocando se cair em fins de semana ou feriados).
- `dias_fechamento` (Numeric): Dias dinâmicos de fechamento antes do vencimento (ex: `-7` para fechar 7 dias antes do vencimento).
- `padrao` (TEXT, 'S' ou 'N'): Se é o cartão principal sugerido nos novos lançamentos.
- `sequence` (Numeric): Ordem de exibição visual configurável pelo usuário.
- `data_exclusao` (DateTime): Soft delete para integridade histórica.

### 2.2. Tabela `cartoes_credito_mes` (Ciclos Mensais das Faturas)
O Minhas Finanças **não calcula faturas apenas dinamicamente**; ele possui uma tabela com registro específico por mês/ano para cada fatura:
- `id_cartao` (TEXT)
- `mes` (Numeric) & `ano` (Numeric) — PK Composta (`id_cartao`, `mes`, `ano`)
- `limite` (Numeric): Permite **alteração de limite específica para um mês** (ex: limite emergencial no mês do Natal).
- `dia_venc` & `dia_fecha`: Permite que em um mês específico o vencimento/fechamento mude sem estragar os meses anteriores.
- `fatura_paga` (TEXT, 'S' ou 'N'): Indica se o ciclo foi totalmente quitado.
- `id_conta`: Conta da qual a fatura foi/será debitada.
- `attach_id` / `attach_path`: Anexo do boleto/fatura em PDF daquele mês específico.

### 2.3. Tabela `despesas` e os Campos Específicos de Cartão
Toda compra no cartão é uma linha na tabela `despesas`, diferenciada por:
- `id_cartao_credito`: Preenchido com o UUID do cartão (quando presente, `id_conta` fica nulo ou atua como referência).
- `dados_fatura` (TEXT): O mês e ano da fatura na qual o lançamento caiu (ex: `"10/2026"`).
- `id_despesa_estornada`: Se o lançamento for um **estorno**, este campo guarda o UUID da compra original estornada!
- `adiantamento_fatura` ('S' ou 'N'): Marca lançamentos de adiantamento/amortização feitos antes do fechamento.
- `limite_cartao` ('S' ou 'N'): Define se a compra consome limite do cartão.
- `recorrencia`, `num_parcela`, `num_parcelas`, `parc_inicial`: Controle completo de compras parceladas (1/10, 2/10, etc.) e fixas.
- `data_evento`: Data real da compra feita na maquininha/online.
- `data`: Data contábil/efetiva vinculada ao vencimento da fatura.

---

## 3. Regras de Negócio e Lógica de Cartão de Crédito

### 3.1. Como Funciona a Determinação da Fatura (Fechamento e Vencimento)
No Minhas Finanças (`DataLancamentoCartaoUtil.dart`):
1. **Regra de Fechamento**:
   - Cada compra possui a `data_evento` (data da compra).
   - Se o dia da compra for **menor ou igual** ao `dia_fecha`, a compra entra na fatura do **mês atual**.
   - Se o dia da compra for **após** o `dia_fecha`, a compra cai na fatura do **mês seguinte** ("melhor dia de compra").
   - **Fechamento em Dias Úteis (`fechamento_dias_uteis = 'S'`)**: Se o dia de fechamento coincidir com sábado ou domingo, o app antecipa ou posterga a data de fechamento para o dia útil mais próximo conforme a configuração bancária.
   - **Fechamento Dinâmico (`dias_fechamento`)**: Caso o usuário configure "Fechar 7 dias antes do vencimento", o fechamento é calculado subtraindo `dias_fechamento` do `dia_venc`, respeitando o número de dias do mês (fevereiro com 28/29, meses de 30/31).

### 3.2. Status das Faturas
Cada fatura transita por 3 estados:
1. **Aberta**: O ciclo atual ainda não atingiu o `dia_fecha`. Novas compras continuam entrando nesta fatura.
2. **Fechada**: O ciclo ultrapassou o `dia_fecha`, mas ainda não chegou o `dia_venc` ou não foi registrado pagamento. O valor total está congelado e pronto para quitação.
3. **Paga**: Foi registrado o pagamento (`fatura_paga = 'S'`). Se sobrarem compras adicionadas retroativamente ou valores parciais, o app oferece reabertura (`_reabrirFaturaFechadaSemPagamentoDoCiclo`).

### 3.3. Cálculo do Limite
- **Limite Total**: Valor cadastrado no cartão (ou override em `cartoes_credito_mes`).
- **Limite Utilizado**: Soma de **todas as despesas não pagas** de faturas abertas + parcelas futuras pendentes de todos os meses subsequentes, subtraindo os estornos e adiantamentos.
- **Limite Disponível**: $\text{Limite Total} - \text{Limite Utilizado}$.
- Diferente de despesas de conta corrente, compras parceladas futuras consomem o limite total imediatamente na data da compra. Conforme cada fatura mensal é paga, aquele valor mensal é liberado do limite.

### 3.4. Estorno (`NovoEstornoDialog.dart`)
- Um estorno não é uma receita comum: ele é um crédito dentro da própria fatura do cartão.
- Ao lançar um estorno:
  - Pode ser avulso ou vinculado a uma despesa existente (`id_despesa_estornada`).
  - O valor reduz o montante da fatura selecionada (`dados_fatura`).
  - Restaura o limite de crédito do cartão proporcionalmente.
  - Não incrementa a receita da conta bancária até que a fatura tenha saldo credor e seja devolvida.

### 3.5. Pagamento de Fatura (`PagarFaturaDialog.dart`)
O app oferece 3 modalidades identificadas no binário (`PG_FATURA`, `PG_FATURA_ANTECIPADO`, `PG_FATURA_EXTERNA`):
1. **Pagamento Total**: Debita o valor total da fatura da conta selecionada e marca `cartoes_credito_mes.fatura_paga = 'S'`.
2. **Pagamento Parcial**: O usuário informa um valor menor. O app registra o abatimento; a fatura permanece aberta com saldo devedor remanescente (`"Ainda falta @valor para quitar essa fatura"`). No fechamento seguinte, o saldo remanescente é somado à fatura seguinte (ou refinanciado com juros).
3. **Adiantamento de Fatura / Pagamento Antecipado (`adiantamento_fatura = 'S'` / `PG_FATURA_ANTECIPADO`)**: Permite abater gastos antes mesmo da fatura fechar, recompondo o limite disponível imediatamente.

### 3.6. Parcelamento de Fatura (`ParcelarFaturaDialog.dart`)
- Quando a fatura fecha com valor alto, o app permite parcelar a fatura inteira em $N$ vezes.
- Isso cria uma despesa de liquidação da fatura atual e gera uma série de $N$ despesas futuras com os juros/encargos (`id_desp_encargos`) distribuídos nas faturas subsequentes.

### 3.7. Reajuste de Fatura (`ReajustarFaturaDialog.dart`)
- Caso o valor da fatura bancária real divirja do total calculado pelo app (devido a IOF, juros, variação cambial em compras internacionais ou arredondamentos), o app permite reajustar o total diretamente.
- A diferença (`@estorno` ou encargo) é lançada como ajuste na fatura.

---

## 4. O que Cada Botão e Tela Faz na Seção de Cartão de Crédito

### 4.1. Na Tela de Listagem de Cartões (`CartoesCreditoScreen.dart`)

| Botão / Elemento | O que faz | Conexão com o Sistema |
| :--- | :--- | :--- |
| **Logotipo da Bandeira / Nome** | Identifica visualmente o emissor (Visa, Master, Elo, etc.). | Exibido também no dashboard e no extrato geral de lançamentos. |
| **Botão `+` no Card** | Abre o modal de **Nova Despesa no Cartão** (`NovaDespesaCartaoScreen`) pré-selecionando este cartão. | Adiciona despesa que impacta o limite e entra na fatura calculada. |
| **Botão Extrato (Ícone de documento)** | Abre o extrato filtrado do cartão no mês selecionado. | Permite ver item a item, exportar PDF (`ExtratoCartaoPdfCreator`) ou conciliar. |
| **Menu de Opções (`...`) no Card (`CartaoPopupMenu`)** | Abre o menu contextual com ações: *Pagar fatura*, *Reajustar fatura*, *Parcelar fatura*, *Histórico de faturas*, *Editar cartão*, *Arquivar cartão*, *Excluir cartão*. | Aciona os respectivos diálogos e rotinas de ciclo de vida do cartão. |
| **Botão "Registrar Pagamento" / Check** | Abre o modal de pagamento da fatura (`PagarFaturaDialog`). | Solicita valor e conta bancária para debitar. Ao confirmar, cria transação de pagamento e marca fatura como paga. |
| **Clique na Área Central do Card** | Navega para a tela **Detalhes do Cartão** (`CartaoDetalhesScreen`). | Exibe a visão 360° do cartão com gráficos e extrato. |

### 4.2. No Menu Rápido `+` da Topbar (quando na aba de Cartões)
Conforme constatado no `App.tsx` e no padrão do Minhas Finanças:
- **Cartão de crédito**: Abre o modal `NovoCartaoScreen` para cadastrar um novo cartão ou editar existente.
- **Estorno**: Abre o modal `NovoEstornoDialog` para registrar estorno ou devolução de compra.
- **Despesa cartão**: Abre `NovaDespesaCartaoScreen` com método `credit_card` e campos específicos de cartão (fatura, parcelas).

### 4.3. Na Tela "Detalhes do Cartão" (`CartaoDetalhesScreen.dart`)

1. **Barra de Navegação Superior**:
   - **Botão Voltar (`<-`)**: Retorna à listagem geral de cartões.
   - **Seletor de Mês (`< Outubro >`)**: Troca o ciclo da fatura visualizada.
   - **Botão `+` (Nova Despesa)**: Adiciona gasto direto na fatura deste cartão.
   - **Botão Lápis (Editar)**: Edita nome, limite, conta vinculada, vencimento e fechamento.
   - **Botão Estorno (RotateCcw)**: Lança estorno na fatura deste cartão.

2. **Linha de Atalhos Rápidos**:
   - **Extrato**: Foca a lista de transações detalhadas da fatura com opções de busca e filtro.
   - **Conciliar**: Integração com extrato OFX ou Open Finance (`pluggy_cartao_data_import.dart`) para cruzar compras importadas com as já digitadas.
   - **Faturas**: Abre o `HistoricoFaturasScreen`, exibindo um histórico de todas as faturas passadas e futuras, comparando valores fechados vs pagos.
   - **Evolução**: Abre o `GraficoAnualCartoesScreen`, mostrando a curva de consumo ao longo dos 12 meses do ano.
   - **Analisar**: Ferramenta de inteligência financeira (`CartoesAgent`), apontando aumentos de gastos, anomalias e projeção de fatura.

3. **Card "Ranking Categorias"**:
   - Calcula a soma das compras da fatura agrupadas por categoria, descontando estornos.
   - Mostra barra colorida com percentual de participação de cada categoria (ex: Alimentação 45%, Lazer 25%).
   - Clicar na categoria filtra o extrato por ela.

4. **Card "Despesas por Recorrência"**:
   - Gráfico de rosca/donut dividindo os gastos em:
     - **Única**: Compras à vista do dia a dia.
     - **Parcelada**: Parcelas de compras antigas que caíram nesta fatura ($X/Y$).
     - **Fixa**: Assinaturas mensais (Netflix, Spotify, academia).
   - Informa o total comprometido com gastos fixos e parcelados para alertar sobre o "efeito bola de neve".

5. **Coluna Extrato**:
   - Lista todas as despesas da fatura.
   - Clicar em qualquer item abre o modal de edição da transação.
   - Itens estornados aparecem em verde com sinal positivo (`+ R$ ...`).
   - Itens de compras aparecem em vermelho com sinal negativo (`- R$ ...`).

---

## 5. Conexão do Módulo de Cartões com o Resto do Sistema

O módulo de cartões **não vive isolado**; ele se comunica ativamente com 6 outras áreas do sistema:

```mermaid
graph TD
    CC[Módulo Cartões de Crédito] -->|Pagamento debita saldo| AC[Contas Bancárias]
    CC -->|Lançamentos aparecem no extrato| TX[Extrato / Transações Gerais]
    CC -->|Compras computam no teto de gastos| BG[Orçamentos / Budgets]
    CC -->|Lançamentos alocados por data ou fatura| CL[Calendário]
    CC -->|Card resumo de faturas e limite livre| DB[Dashboard Geral]
    CC -->|Gráficos de categorias e faturas| RP[Relatórios & Gráficos]
```

### 5.1. Conexão com **Contas Bancárias** (`contas`)
- **Regra Fundamental de Saldo**: Comprar no cartão de crédito **NÃO altera o saldo da sua conta corrente imediatamente**. O saldo da conta só é debitado quando a fatura é paga.
- **Conta Vinculada (`id_conta` / `conta_vinculada`)**: Cada cartão pode ter uma conta padrão. Ao registrar o pagamento da fatura, o app cria uma transação de pagamento que debita essa conta, garantindo que o saldo bancário permaneça 100% conciliado.

### 5.2. Conexão com **Transações e Extrato Geral** (`despesas`)
- No extrato geral de todas as contas, os lançamentos de cartão aparecem com uma tag visual (ícone do cartão ou últimos 4 dígitos).
- Ao filtrar o extrato por uma conta bancária específica, despesas de cartão não aparecem (pois não foram debitadas dela ainda). Elas só aparecem no extrato geral ou ao filtrar especificamente pelo cartão.
- A transação de "Pagamento de Fatura" sim aparece no extrato da conta bancária como uma saída/despesa contábil.

### 5.3. Conexão com **Orçamentos** (`orcamentos` e `orcamentos_cartoes`)
- Se você tem um orçamento de "Restaurante" de R$ 500,00 no mês, qualquer compra de restaurante feita no cartão de crédito **computa imediatamente no orçamento**, impedindo que você gaste mais do que o planejado só porque a fatura só vence no mês que vem.
- A tabela `orcamentos_cartoes` permite criar orçamentos exclusivos para um cartão (ex: "Não gastar mais que R$ 2.000 no cartão X").

### 5.4. Conexão com o **Calendário** (`AGRUPAR_CARTAO_CALENDARIO`)
No Minhas Finanças existem dois modos de exibição no calendário:
1. **Modo Data da Compra**: Cada compra aparece no dia exato em que foi realizada.
2. **Modo Agrupado na Fatura (`AGRUPAR_CARTAO_CALENDARIO = 'S'`)**: As compras do cartão não poluem os dias do calendário; em vez disso, um único item consolidado com o valor total da fatura é exibido no dia do vencimento (`dia_venc`).

### 5.5. Conexão com o **Dashboard** (`CardResumoCartoes` / `CartoesWidget`)
No painel principal do sistema:
- O card de resumo de cartões exibe:
  - Total de faturas abertas do mês corrente.
  - Alerta de cartões cuja fatura fecha ou vence nos próximos dias.
  - Indicador de limite comprometido global (soma dos limites de todos os cartões).
- Clicar no card do dashboard redireciona diretamente para a aba de cartões ou para o cartão que está próximo do vencimento.

### 5.6. Conexão com **Relatórios e Análise Anual**
- Os relatórios de evolução mensal (`HistoricoFaturasChart`) permitem comparar os gastos com cartão ao longo do ano contra as receitas líquidas do casal, calculando o percentual de comprometimento da renda com crédito rotativo e parcelamentos.

---

## 6. Próximos Passos de Implementação no Nosso Sistema

Com base nesta engenharia reversa completa:
1. **Modelagem de Dados**: Já suportamos `dynamicClosing`, `dueOnBusinessDays`, `isMain`, e `CardTile` nos moldes exatos.
2. **Tela de Detalhes**: A base visual de `CardDetailsPage` já está espelhada; as próximas etapas consistirão em enriquecer as ações dos atalhos (*Faturas*, *Evolução*, *Conciliar*) e a funcionalidade dos modais secundários (*Parcelar Fatura* e *Reajustar Fatura*).
3. **Persistência**: Manter a tabela de faturas mensais para permitir overrides históricos de limite e fechamento por mês.
