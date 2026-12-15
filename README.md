# Gorjeta Justa

Calculadora local-first para dividir a gorjeta de bares e restaurantes pequenos sem planilha e sem discussão de centavos. Considera função, pontos, horas trabalhadas e a retenção legal para encargos.

**Status:** 🚀 Publicado na [vitrine do desafio](https://jakemerson.github.io/desafio-12x12/gorjeta-justa/) como ferramenta extra, fora da contagem das 12 semanas.

**Stack:** Vite, React 19, TypeScript estrito, CSS com tokens de tema e Lucide React. Build estático em `dist/`, 100% client-side.

## O que resolve

- Equipe com atalhos por função (Garçom, Bar, Cozinha, Caixa, Apoio), pontos editáveis e horas do período.
- Retenção para encargos com atalhos 0%, 20% e 33% (Lei 13.419/2017), valor retido e líquido a dividir.
- Rateio proporcional a pontos × horas pelo método do maior resto: a soma fecha no último centavo.
- Resumo pronto para copiar e enviar no WhatsApp, com confirmação visual.
- Histórico de fechamentos com copiar, reabrir e excluir; rascunho salvo automaticamente.
- Recibo A4 pela impressão do navegador, com tabela, totais, observação legal e assinaturas.
- Tema claro/escuro, mobile-first e navegação por teclado.

## Rodar

```bash
npm install
npm run dev -- --port 5195
```

## Verificar

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run preview
```

O build usa `base: './'`, então funciona em GitHub Pages, subdiretórios e preview local.

## Documentos

- [PRD.md](./PRD.md) — problema, fluxo, requisitos, fora do MVP e critérios de aceite.
- [AGENTS.md](./AGENTS.md) — stack, regras do motor e validação.
