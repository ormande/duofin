# Plano Completo de Redesign & Reengenharia — Padrão *Minhas Finanças*

> **Status:** Implementação Concluída e Validada (`npm run build`). Todas as regras de negócio, correções de layout mobile/desktop inspiradas no *Minhas Finanças*, animações de slide/backdrop e o sistema de login estrito com Token da Sala foram implementados.

---

## 1. Diagnóstico do `app_atual` (Resolvido)

1. **Topbar Mobile Compacta + Gaveta Lateral (`Navigation Drawer`) + Botão Flutuante (`FAB +`):**
   - Substituído o cabeçalho gigante de 3 linhas e a barra inferior que cobria os cards por uma AppBar sólida compacta (`≡` Gaveta Lateral | `< Mês >` | `Casal / Eu` | `Tema`) e um Botão Flutuante (`FAB +`) com *Speed Dial* de 4 opções (`Despesa cartão`, `Despesa`, `Receita`, `Transferência`).
2. **Fim do Encavalamento nas Listas:**
   - Linhas de transação estruturadas em 3 zonas independentes (Ícone circular sólido à esquerda | Descrição + metadados truncados ao centro | Valor `whitespace-nowrap` + data curta e status à direita).
3. **Cartão de Crédito Sem Data de Vencimento e Parcelas Sequenciais:**
   - No lançamento de **Despesa Cartão**, o campo "Data de Vencimento" e o switch "Efetivada" não aparecem (exibe apenas **Cartão**, **Fatura** e **Data da Compra**).
   - As parcelas usam `computeInvoiceDueDateFromMonth` diretamente a partir da fatura escolhida (`+0`, `+1`, `+2` meses), nunca mais pulando meses como dezembro.
4. **Switch e Botão "Salvar e Continuar" + Criação Rápida de Categoria (`+`):**
   - Adicionado o switch e botão **"Salvar e continuar"** no modal de lançamento (mantém data, conta/cartão, fatura e categoria, limpando apenas descrição e valor).
   - Adicionado botão `+` ao lado de Categoria e Subcategoria para criar categorias sem sair do modal.
5. **Regra Estrita de Perfil nos Formulários (Apenas "Para Mim" ou "Para o Casal"):**
   - Logado no seu perfil, todos os formulários (Transações, Contas, Cartões, Orçamentos e Objetivos) permitem selecionar **apenas você (`Individual`) ou `Casal`**, nunca exibindo ou permitindo lançar em contas privadas do outro parceiro.
6. **Login Estrito + Token da Sala + Aprovação do Anfitrião:**
   - A tela de **Entrar** nunca mais cria usuário novo automaticamente; exige cadastro prévio e sincroniza com a nuvem sem sobrescrever dados.
   - O 1º parceiro gera o **Token da Sala** (`DUO-XXXX`) e o 2º parceiro se cadastra informando o Token, gerando uma aprovação pendente (`partner_join`) que o 1º parceiro autoriza em **Aprovações** ou **Casal & Token**.
7. **Transições Suaves & Backdrop com Blur:**
   - Adicionadas animações de *slide* nas trocas de tela (`.animate-screen-slide`) e fundo escurecido com desfoque (`.modal-backdrop`) em todos os modais e gavetas, funcionando perfeitamente tanto no Dark Mode quanto no Light Mode.
