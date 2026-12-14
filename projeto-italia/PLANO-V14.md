# Plano v14 — novas regras do monitor (pedido de 14/12/2026)

Proposta para virar a **especificação v14**. Nada disto está no ar: o código está pronto e testado no repositório,
e cada gravação em produção espera a aprovação do Rodrigo (CLAUDE.md, regra 3).

Regra geral aceita: **nenhuma fonte com custo**. Fonte que só funciona pagando fica fora e é registrada como inativa
em `voos.fontes`, onde o banco recusa ativar fonte com `custo_zero = false`.

## 1. O que cada item vira

| Item | Como fica | Substitui na v13 |
|---|---|---|
| 1. Veredito numérico | Estatística por rota sobre o **mínimo diário nas âncoras**, sem o dia de hoje: mediana, P25, menor já visto, dias válidos (`v_estatisticas_rota`). 🔴 = total > R$ 10.000 **ou** > mediana. 🟢 = confirmado (item 2) + teto + ≤ P25 + 14 dias + regra de separado (item 3). 🟡 no resto, com os motivos em ordem fixa | Seção 6 inteira (mínimo anterior, média 7d × 0,90 / × 1,10, `nivel_google`), decisões 13, 15 e 34 |
| 2. Confirmação | Vitrine (calendário, Aviasales) e detalhe (Google Voos) **nunca** dão 🟢. Só uma linha em `voos.confirmacoes` (2 passageiros, taxas, 23 kg por pessoa, aeroportos exatos) conta. Aeroporto genérico ou fora de GRU/VCP/CGH fica fora da comparação. Preço com mais de 6h vira só histórico | Decisão 13 e o "confirmada" por busca detalhada |
| 3. Bilhete separado | Sempre com aviso de risco. 🟢 só com economia ≥ 15% contra o melhor bilhete único; se houver autotransferência no retorno, também conexão ≥ 4h | Decisão 24 (R$ 300) |
| 4. Custo do roteiro | Linha separada por roteiro (trens; deslocamento até NAP/BRI/BDS), em euro × PTAX, editável **na tela** do painel. O veredito e o teto continuam só sobre a passagem | — |
| 5. Fontes e saúde | Registro `voos.fontes`, interface comum (`v14/fontes.js`), cota por provedor (aviso 80%, parada no teto), taxa de sucesso 7d, 3 coletas seguidas com falha → aviso no WhatsApp e preço "desatualizado" | — |
| 6. Câmbio | PTAX de venda (BCB) do dia em cada oferta; série do gráfico em R$, US$ e €. Histórico migrado fica nulo, marcado `retroativo_nulo` | — |
| 7. WhatsApp | Um resumo às 07:00. Alerta imediato só para 🟢 ou queda ≥ 10% em 24h na melhor rota. **Saem os resumos das 12:00 e das 19:00** e o "forte candidato" | Seção 7.2, 7.3, decisões 16 e 18 |
| 8. Fases | Observação até 31/03/2027: máximo 🟡, salvo confirmado ≤ R$ 7.500, que é 🟢. Compra a partir de 01/04/2027 | — |
| 9. Painel | Token com validade (já existe), aviso de vencimento a 7 dias, faixa "não encaminhe este link", registro de cada acesso em `voos.painel_acessos` (sem token e sem IP), só leitura | Seção 7.5 (complementa) |
| 10. Range e mapa | Filtro de range preso aos limites duros, mapa de calor 21 × 3 com clique, 12 âncoras (01, 11 e 21/10 × 10 noites × 4 rotas), varredura semanal, promoção de âncora | Seções 5.2, 5.3 e 5.7 |

### Leituras que fiz (mudam com uma palavra do Rodrigo)

- **Âncoras e histórico.** O histórico que vale para o veredito é o das âncoras. As três datas (01, 11 e 21/10) com 10 noites já estão na coleta desde 03/12, então as âncoras começam com 6 a 11 dias de histórico, não do zero.
- **"Bilhete separado no retorno internacional".** As ofertas de 2 bilhetes de hoje são ida numa reserva e volta em outra; a volta em si é um bilhete só. Tratei como bilhete separado (aviso e regra dos 15%) e deixei o campo `retorno_separado` para o caso de autotransferência no retorno (ex.: NAP→FCO + FCO→GRU), que exige também 4h de conexão.
- **Exceção da observação (≤ R$ 7.500).** Exige confirmação e a regra de separado, mas não os 14 dias nem o P25: no começo não há histórico, e é para isso que a exceção existe.
- **"Moeda original".** As fontes já devolvem em reais (a busca pede BRL). A série em US$ e € é o preço em reais dividido pela PTAX do dia: preço em euro parado com preço em reais subindo é câmbio, não tarifa.
- **Painel só leitura × "editável" e "ajustável".** Editar custos e estreitar o filtro funcionam só no navegador. Mudar o range da **coleta** grava em `voos.config_range`; como o painel não escreve, isso depende da decisão D1.

## 2. Fontes, limite gratuito e trava

| Fonte | Uso | Limite gratuito | Ao estourar | Trava que impede cobrança |
|---|---|---|---|---|
| SerpApi (Google Voos detalhado e calendário) | 7 buscas/dia = 217/mês (87%) | 250 buscas/mês no plano Free | A SerpApi recusa a busca. Plano Free não tem excedente cobrado | W1 para em 225 (90%), lendo a Account API; `v_cota_fontes_mes` como plano B. **Conferir na conta que o plano é o Free e que não há cartão cadastrado** (não leio credenciais nem a conta) |
| Aviasales / Travelpayouts Data API | 6 chamadas/hora ≈ 4.400/mês | Gratuita com token; sem cota mensal publicada; 600 req/min | Resposta 429, sem cobrança | Teto interno de 6.000/mês: aviso em 80%, parada em 100% |
| Banco Central, PTAX (Olinda) | 2 chamadas/dia ≈ 60/mês | Pública, sem chave e sem cadastro | Não existe cobrança | Teto interno de 200/mês |
| Amadeus Self-Service (teste) | **fora** | — | — | Portal encerrado em 17/07/2026, ambiente de teste incluído. Inativa em `voos.fontes` |
| Duffel | **fora** | — | — | Cobra por busca. `custo_zero = false`; o banco recusa ativar |

Para plugar uma fonte nova: documentar aqui as 3 colunas da direita, inserir a linha em `voos.fontes`, escrever o adaptador no contrato de `workflows/src/v14/fontes.js` e registrá-lo. O monitor não muda.

## 3. Plano de coleta com âncoras (cabe em 7 buscas/dia)

Todas as buscas terminam até as 06:00, para o resumo das 07:00 ter preço com menos de 6h.

| Hora | Dia comum | Domingo (varredura do mapa de calor) |
|---|---|---|
| 00:00 | calendário ida e volta GRU⇄FCO, 10 noites (11 datas de uma vez) | calendário ida e volta, 10 noites |
| 01:00 | calendário de só ida em rodízio (ida, FCO, NAP, BRI, BDS) | calendário ida e volta, 9 noites |
| 02:00–05:00 | detalhe das 4 rotas na âncora do dia (01, 11 ou 21/10, em rodízio); volta pelo Sul em `type=3`, bilhete único | 02:00 11 noites; 03:00 perna de ida; 04:00–05:00 voltas FCO e NAP |
| 06:00 | detalhe extra: âncora promovida ou a mais barata da madrugada | volta BRI (a de BDS fica no rodízio diário) |

Consumo: 7 × 31 = 217 no mês (87% de 250). **Cabe**, sem aumentar a cota. Cada rota ganha um preço detalhado por dia útil de coleta.

O `type=3` (volta pelo Sul em bilhete único) **resolve a pendência aberta** da seção 5.4: ele entra como o detalhe das âncoras do Sul. Risco a conferir no primeiro dia: a forma da resposta do `type=3` na SerpApi (preço do itinerário inteiro na primeira perna) ainda não foi observada com dado real.

Estreitar o range: as três âncoras passam a ser início, meio e fim do range escolhido, e as noites, as do range.

## 4. Decisões que dependem do Rodrigo

- **D1. Confirmação por simulação de compra (item 2).** Automatizar a compra até a tela de pagamento em site de companhia ou agência não é seguro nem gratuito: os sites bloqueiam robôs, os termos de uso proíbem, e um erro de automação pode emitir ou reservar de verdade. Proposta: o monitor chega no máximo a 🟡 "pronto para confirmar" e avisa no resumo; o Rodrigo simula a compra e registra o preço num formulário curto (W6), com token de escrita separado do painel; o registro vira 🟢 se passar nas regras. Alternativa: registrar pelo próprio chat do projeto (uma escrita por ZZ a cada confirmação).
- **D2. Resumos das 12:00 e 19:00.** O pedido manda remover. Fica registrado que o W2 passa a rodar só às 07:00.
- **D3. Fase de observação e alertas.** Até 31/03/2027 não sai alerta de compra; o alerta de queda ≥ 10% continua (não é alerta de compra). Confirmar.

## 5. Etapas para produção (cada uma com a janela de aprovação)

1. **Banco**: `migracao_v14.sql` por um ZZ temporário (só acrescenta; impressão md5 do histórico antes e depois com `migracao_v14_conferir.sql`). Os workflows atuais continuam funcionando, porque as views antigas ficam.
2. **W1 (coleta)**: plano de âncoras, `type=3`, câmbio do dia, carimbo e aeroportos nas ofertas, cota por provedor, falhas seguidas, veredito v14 e os dois alertas. Snapshot antes; conferência por SQL depois (o W1 passa de 200K caracteres).
3. **W2 (resumo)**: só 07:00, texto novo.
4. **W3 (painel)**: estatística por rota, mapa de calor com filtro, custos dos roteiros, saúde das fontes, registro de acesso, aba `mapa`.
5. **W6 (confirmação)**, se D1 for aprovada.
6. Especificação v14 e PROGRESSO.

## 6. O que o histórico real mostra hoje (consulta de 14/12/2026, só leitura)

Nas âncoras, sem o dia de hoje: GRU⇄FCO mediana R$ 10.812, P25 R$ 10.376, menor R$ 10.273, 11 dias; NAP mediana R$ 12.395 (6 dias); BRI R$ 14.956 (6 dias); BDS R$ 16.248 (7 dias). **Nenhum preço coletado até hoje ficou abaixo do teto de R$ 10.000.**
