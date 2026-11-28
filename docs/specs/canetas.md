# Canetas emagrecedoras (GLP-1) — pesquisa e proposta para o app

> Status: **pesquisa / proposta** — nada implementado ainda.
> Data: 2026-11-26 · Dados regulatórios do Brasil e preços: referência de 2025 (verificar antes de usar).

Medicamentos tratados aqui: **semaglutida** (Wegovy / Ozempic) e **tirzepatida** (Mounjaro / Zepbound).

---

## 1. Impacto em números

| Estudo | Remédio | Perda média de peso | Placebo |
|---|---|---|---|
| STEP 1 (68 semanas) | Semaglutida 2,4 mg | **−14,9%** | −2,4% |
| SURMOUNT-1 (72 semanas) | Tirzepatida 5 / 10 / 15 mg | **−15,0% / −19,5% / −20,9%** | −3,1% |
| SURMOUNT-5, comparação direta (72 semanas) | Tirzepatida × semaglutida | **−20,2% × −13,7%**; cintura −18,4 cm × −13,0 cm | — |

- **Exemplo (90 kg):** ~13 kg em pouco mais de um ano com semaglutida; ~18–19 kg com tirzepatida na dose máxima.
- **Respondedores:** na tirzepatida, ~50–57% (doses de 10–15 mg) perderam ≥ 20% do peso (SURMOUNT-1).
- **Massa magra:** no STEP 1 (sub-estudo DXA, exploratório), a gordura caiu 19,3% e a massa magra 9,7% (~5,8 kg). Parte relevante do peso perdido é músculo.
- **Efeito sanfona:** 1 ano após parar a semaglutida, recuperou-se ~**2/3** do peso perdido (extensão do STEP 1). Tirzepatida mostrou padrão parecido (SURMOUNT-4).
- **Efeitos colaterais:** gastrointestinais (náusea, intestino preso), mais comuns no início e a cada aumento de dose. No SURMOUNT-5, abandono por efeito GI: 5,6% (semaglutida) × 2,7% (tirzepatida).
- **Nutrição e treino (consenso 2025):** proteína > 1,2 g/kg/dia distribuída nas refeições + treino de força ≥ 2×/semana + atividade aeróbica; atenção a água e fibras (a ingestão cai muito).

### Brasil
- Anvisa aprovou o Mounjaro para obesidade em **9/jun/2025** (IMC ≥ 30, ou ≥ 27 com comorbidade).
- Desde **abr/2025**, venda só com **retenção de receita**.
- Preço de referência (2025): ~R$ 1.400 a caixa da dose inicial. Sem cobertura obrigatória dos planos (em análise na ANS em 2025).

---

## 2. Como isso aparece no dia a dia de quem usa

1. **A fome some.** Comer pouco vira fácil; o risco passa a ser comer **de menos** e com pouca proteína.
2. **A balança cai rápido no início e depois desacelera.** Sem contexto, desanima.
3. **A semana tem ritmo:** efeitos colaterais costumam vir nos dias logo após a aplicação e a cada aumento de dose.
4. **A grande dúvida:** como manter o resultado ao reduzir ou parar a caneta.

---

## 3. Proposta para o app

### MVP (primeiro)
- **Modo caneta (opcional):** em "Sobre você", "Usa algum medicamento para emagrecer?" → remédio, dose, dia da aplicação.
  Dado de saúde: **consentimento explícito (LGPD art. 11)**, dá para desligar e apagar a qualquer momento.
- **Lembrete semanal da aplicação** + registro do local (barriga, coxa, braço) com sugestão de alternar.
- **Metas que mudam com o modo:**
  - proteína como meta principal (> 1,2–1,6 g/kg);
  - água em destaque;
  - aviso de "comeu bem abaixo da meta" mais sensível (já existe no modo "Até a meta").
- **Treino de força como meta de destaque** (≥ 2×/semana), ligado ao "Treinar". Mensagem: "proteja seus músculos".
- **Registro rápido de como você está (3 toques):** fome (1–5), náusea, intestino. O app cruza com o dia da aplicação e com as refeições ("sua náusea costuma vir no 2º dia após a aplicação").

### Versão 2
- **Progresso para quem usa caneta:** % do peso perdido (mais motivador que kg), medida da cintura, fotos privadas de antes/depois, linha do tempo das doses junto do gráfico de peso.
- **Plano de manutenção:** ao marcar que vai reduzir/parar, metas passam para "Perto da meta", reforço de força e proteína e acompanhamento do peso de perto (ataque direto ao efeito sanfona).
- **Imagem de compartilhar** com "−X% desde o início" (opcional).

### O que o app **não** faz
- Não recomenda remédio nem dose, nem diz quando aumentar.
- Não mostra curva dos estudos como promessa pessoal (se mostrar: "média de estudos, cada pessoa responde diferente").
- Não usa nome comercial de remédio em propaganda (Anvisa restringe publicidade de medicamento de receita).
- Em todo o modo caneta: aviso "converse com seu médico".

### Métricas
- % de pessoas que ativam o modo caneta.
- Dias por semana batendo a meta de proteína.
- Sessões de força por semana.
- Retenção D30 / D90.
- Peso mantido após reduzir/parar a caneta (diferencial).

---

## 4. Fontes
- STEP 1: [NEJM/PubMed](https://pubmed.ncbi.nlm.nih.gov/33567185/) · [composição corporal (DXA)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8089593) · [ClinicalTrials.gov](https://clinicaltrials.gov/study/NCT03548935)
- Extensão do STEP 1 (peso recuperado): [PMC9542252](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9542252/)
- SURMOUNT-1: [ACC](https://www.acc.org/Latest-in-Cardiology/Clinical-Trials/2022/08/04/15/32/SURMOUNT-1) · [Lilly](https://investor.lilly.com/news-releases/news-release-details/lillys-surmount-1-results-published-new-england-journal-medicine)
- SURMOUNT-4: [Cornell](https://news.cornell.edu/index.php/node/327774)
- SURMOUNT-5: [ACC](https://www.acc.org/latest-in-cardiology/journal-scans/2025/07/10/09/09/SURMOUNT-5) · [Lilly](https://investor.lilly.com/news-releases/news-release-details/zepbound-tirzepatide-showed-superior-weight-loss-over-wegovy)
- Nutrição e treino com GLP-1: [Obesity Pillars 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12661421/) · [GSSI](https://www.gssiweb.org/en/research/article/nutritional-and-physical-activity-optimization-for-glp-1-based-therapies)
- Brasil: [Band (aprovação Anvisa)](https://www.band.com.br/noticias/anvisa-aprova-mounjaro-para-tratamento-de-obesidade-e-sobrepeso-com-comorbidades-202506090930) · [Metrópoles](https://www.metropoles.com/saude/mounjaro-canetas-para-perder-peso) · [IstoÉ Dinheiro (preços)](https://istoedinheiro.com.br/anvisa-aprova-mounjaro-obesidade-veja-precos)
