# Topbar do Minhas Finanças: o que foi observado e como o DuoFin implementa

> **Fonte:** prints do app desktop em `minhas_financas/estudo_topbar/` (Resumo, Contas, Transações e Cartões de crédito).
> A análise estática do binário (`app.so`, Flutter AOT) confirmou os componentes de cabeçalho
> (`desktop_header`, `details_header`, `header_button`, `header_options_button`, `header_search_field`),
> mas **não** o que cada seção mostra: isso vem dos prints.
> Seções sem prints (Orçamentos, Objetivos, Categorias, Relatórios, Gráficos) ainda não foram mapeadas.

## Princípios observados

1. **Uma única topbar**, que muda conforme a seção. Nunca há uma segunda barra empilhada.
2. O **avatar** abre sempre o mesmo modal "Meu perfil".
3. A cor do botão **`+`** acompanha o contexto (azul padrão, vermelho em Despesas, verde em Receitas, amarelo em Transferências, **cor do cartão** no detalhe do cartão).
4. Em Receitas e Transferências o `+` **abre direto** o modal; nas demais seções abre um menu.
5. No **detalhe do cartão** a sidebar some por completo; só volta ao clicar em `←`.

## Mapa por seção

| Seção | Busca | Mês | Extras | `+` | `⋮` |
|---|:-:|:-:|---|---|---|
| Resumo | não | sim | – | Despesa, Despesa cartão, Receita, Transferência | Modo privado*, Detalhamento do saldo*, Projeção de saldo*, Configurar saldo*, Configurar resumo*, Calculadora, Ajuda*, Status Sync |
| Contas | sim | sim | – | as 4 acima + Conta | Criar grupo, Filtrar investimentos, Arquivadas, Ordenar ▸, Evolução mensal (investimentos / categoria), Calculadora, Legenda, Considerar cheque especial, Configurações |
| Transações › Despesas | sim | sim | – | Despesa, Despesa cartão (vermelho) | Filtrar, Evolução mensal, Exportar ▸, Ordenar ▸, Alterar categorias*, Estatísticas*, Legenda, Calculadora, Configurações |
| Transações › Receitas | sim | sim | – | direto: Nova Receita (verde) | igual a Despesas, sem Estatísticas |
| Transações › Transferências | sim | sim | – | direto: Nova Transferência (amarelo) | Exportar ▸, Ordenar ▸, Legenda, Calculadora |
| Transações › Extrato | sim | sim | Evolução* | 4 opções (azul) | Exportar ▸, Calculadora, Configurar extrato* |
| Cartões (lista) | não | sim | "Faturas atuais"*, Evolução*, Histórico de faturas* | Cartão de Crédito, Estorno, Despesa cartão | Lista simples*, Ordenar*, Arquivados*, Ajuda* |
| Detalhe do cartão | não | sim | ✏️ Editar | Estorno, Despesa cartão (cor do cartão) | Mover p/ próximo vencimento*, Reajustar fatura, Parcelar fatura, Histórico de faturas, Despesas associadas*, Calculadora |

`*` = ainda sem função no DuoFin: aparece **desabilitado** ("Em breve").

## Implementação no DuoFin

- `src/lib/topbarConfig.ts`: toda a tabela acima como dados (`getTopbarConfig`). Para mudar uma seção, edite só este arquivo.
- `src/components/Topbar.tsx`: componente único (modo padrão e modo detalhe), com menu genérico (checkbox, submenu ▸, item desabilitado).
- `src/components/ProfileModal.tsx`: modal "Meu perfil" único.
- `src/App.tsx`: `runTopbarAction` executa as ações dos menus; a sub-aba de Transações e a ordenação vivem no App para a topbar acompanhar.
- Todos os lançamentos continuam usando **um único modal** (`TransactionModal`): o `+` apenas escolhe a operação inicial.

## Regras de interface (mantidas)

- Nunca usar `<select>`/`<option>` nativos: usar `AppSelect` (portal, `z-index` alto, abre para cima perto da borda).
- Seletor de cor: `ColorPickerDialog`, não `<input type="color">`.
