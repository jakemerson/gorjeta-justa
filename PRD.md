# Gorjeta Justa

## Problema e público

Bares e restaurantes pequenos cobram os 10% de taxa de serviço, mas fecham a semana dividindo a gorjeta em planilha, caderno ou no WhatsApp. O gerente ou sócio precisa considerar a função de cada pessoa, as horas trabalhadas no período e a retenção legal para encargos — e ainda explicar para a equipe por que cada um recebeu determinado valor.

O público principal é o dono ou gerente de um único estabelecimento com equipe de 3 a 30 pessoas. Hoje ele resolve com planilha frágil, perde tempo em conta de centavos e gera desconfiança na equipe.

## Fluxo principal

1. Abra a página. O rascunho do fechamento atual já está pronto para edição.
2. Monte a equipe com os atalhos de função (Garçom, Bar, Cozinha, Caixa, Apoio) ou **Adicionar pessoa**. Ajuste nome, função, pontos e horas trabalhadas no período.
3. Informe o nome do estabelecimento, o período (ex.: “Semana 08 a 14/12”), o total de gorjeta recebida e a retenção para encargos.
4. Confira o resultado ao lado: total retido, líquido a dividir, peso e valor de cada pessoa.
5. Copie o resumo para o WhatsApp, salve o fechamento no histórico ou imprima o recibo em PDF.
6. No histórico, copie novamente, reabra um fechamento para editar/imprimir ou exclua com confirmação.

## Requisitos

- Valores em centavos inteiros. Entradas aceitam `1.234,56`, `1234,56`, `1234.56` e `R$`; vazio ou inválido vira zero.
- Retenção em porcentagem de 0 a 100, padrão 20%. Atalhos 0%, 20% e 33%. Acima de 33% exibe aviso, sem bloquear.
- Valor retido = arredondamento comercial de `total × retenção ÷ 100`. Líquido a dividir = total − retido.
- Peso de cada pessoa = pontos × horas trabalhadas. Pontos ou horas zerados resultam em peso zero.
- Rateio do líquido proporcional ao peso, com método do maior resto em centavos: a soma das partes é sempre igual ao líquido, sem centavo perdido ou inventado. Empate de resto segue a ordem da equipe.
- Limites: até 30 pessoas na equipe, 40 fechamentos no histórico, nomes com até 60 caracteres.
- Fechamento só pode ser salvo com líquido maior que zero e pelo menos uma pessoa com peso maior que zero.
- Rascunho, histórico e tema persistidos em `localStorage`, com leitura tolerante a JSON corrompido ou bloqueado.
- Histórico guarda uma cópia completa do fechamento (equipe, pontos, horas, valores e data). Reabrir carrega a cópia no rascunho.
- Resumo para WhatsApp com estabelecimento, período, total, retenção, líquido e uma linha por pessoa.
- Impressão A4 com texto selecionável: cabeçalho, tabela por pessoa, totais, observação da Lei 13.419/2017 e linhas de assinatura.
- Interface mobile-first em português, tema claro e escuro, foco visível, alvos de toque de pelo menos 44 px, contraste WCAG AA+ e anúncio acessível do resultado.
- Build estático com `base: './'`, sem cadastro, backend ou API externa.

## Fora do MVP

Login, sincronização entre aparelhos, várias unidades, folha de pagamento/eSocial, transferência Pix, controle de ponto, integração com PDV, registro de vendas diárias, orientação jurídica individualizada e edição retroativa de fechamento salvo (reabrir cria o rascunho; salvar de novo gera outro registro).

## Critérios de aceite

- Testes automatizados do motor cobrindo leitura de valores, retenção, rateio igual e ponderado, soma exata dos centavos, pesos zerados, limites e formatação.
- Distribuição com 3 pessoas e R$ 100,00 sem retenção fecha em R$ 33,34, R$ 33,33 e R$ 33,33.
- Peso, porcentagem e valor por pessoa conferem com o cálculo manual em um caso com funções e horas diferentes.
- Recarregar a página preserva equipe, horas, configurações e histórico.
- Copiar resumo coloca o texto no clipboard e exibe confirmação visual.
- Salvar adiciona o fechamento ao histórico; reabrir restaura os dados; excluir remove após confirmação.
- Impressão em A4 cabe em uma página para equipes de até 15 pessoas e não corta totais.
- Interface revisada em viewport móvel e desktop, tema claro e escuro, com console sem erros.
- `typecheck`, `lint`, `test` e `build` passam sem erros.
