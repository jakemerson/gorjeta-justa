# AGENTS — Gorjeta Justa

Guia de manutenção do projeto. As regras da raiz do desafio continuam valendo.

## Produto

Calculadora local de rateio de gorjeta para bares e restaurantes pequenos. Entrada: equipe (função, pontos, horas), total de gorjeta, retenção de encargos e período. Saída: retenção, líquido, valor por pessoa, resumo para WhatsApp, histórico e recibo A4. Referência completa em `PRD.md`.

## Stack e estrutura

- Vite + React 19 + TypeScript estrito, sem backend.
- `src/engine.ts`: motor puro (centavos, retenção, pesos, rateio pelo maior resto, formatação e resumo). Toda regra de negócio mora aqui.
- `src/draft.ts`: modelo do rascunho/histórico, presets de função e persistência em `localStorage`.
- `src/App.tsx`: interface, estado, clipboard, impressão e histórico. Não replique contas no componente.
- `src/styles.css`: tokens de tema claro/escuro, layout responsivo e folha de impressão A4.
- Testes em `src/*.test.ts` com Vitest.

## Regras de implementação

- Dinheiro sempre em centavos inteiros. `parseCents` aceita vírgula decimal, ponto e `R$`; inválido ou negativo vira `0`.
- Retenção: `round(totalCents * retentionPercent / 100)`; líquido = total − retenção. Nunca arredonde antes de calcular o líquido.
- Peso = pontos × horas. Peso zero não participa do rateio.
- Rateio: piso em centavos + distribuição do resto por maior parte fracionária; empate pela ordem da equipe. A soma das partes deve ser exatamente igual ao líquido.
- Guarde limites: 30 pessoas, 40 fechamentos, 60 caracteres por nome.
- `sanitizeState` deve tolerar JSON corrompido, campos faltando e tipos errados sem quebrar a tela.
- Salvar fechamento só com líquido > 0 e algum peso > 0. Reabrir carrega a cópia salva no rascunho.
- Nunca use `any`. Props e retornos do motor tipados.
- Tema claro e escuro por tokens CSS; foco visível; alvos de toque de pelo menos 44 px; contraste AA+; `aria-live` no resultado.
- Impressão A4 independente de estado transitório: imprima os valores já calculados.
- Caminhos relativos (`base: './'`) e nenhum recurso externo obrigatório em runtime.

## Validação obrigatória antes de concluir

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

Depois rode o app e valide no navegador: fluxo completo em viewport móvel e desktop, recarregamento com rascunho e histórico preservados, copiar resumo, salvar/reabrir/excluir, tema claro/escuro, prévia de impressão A4 e console sem erros.

## Decisões em aberto

- Adiantamentos/vales por pessoa e desconto de faltas ficam fora do MVP.
- Sincronização entre aparelhos e múltiplas unidades exigiriam backend.
- O texto sobre retenção é orientativo (Lei 13.419/2017) e não substitui contabilidade.
