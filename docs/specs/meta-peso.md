# Meta de peso com data ("em janeiro estar com 60 kg") — especificação

> Status: **implementado** (2026-12-02).
> Data: 2026-12-02

## 1. O que a pessoa faz

Em **Progresso → Peso** (e no primeiro acesso, opcional): **"Quero chegar a 60 kg até 31/01"**.

O app responde na hora, antes de salvar:
- **Quanto falta:** 64,2 → 60 kg = **−4,2 kg em 8 semanas**.
- **Ritmo necessário:** ~0,5 kg por semana.
- **O que isso pede por dia:** ~**−550 kcal/dia** em relação ao que você gasta. A conta usa 1 kg ≈ 7.700 kcal: 0,5 kg × 7.700 ÷ 7 ≈ 550.
- **Viabilidade:**
  - **ok**: até ~0,75% do peso por semana;
  - **puxado**: 0,75–1%;
  - **não recomendado**: acima de 1%/semana, com sugestão de uma data mais realista ("60 kg em 03/03").
- Não aceita meta abaixo do peso saudável (IMC 18,5 para a altura). Gestantes e menores de 18 não usam essa função. Quem usa caneta (ver `canetas.md`) vê o aviso de conversar com o médico.

## 2. "Devo continuar assim?" (o acompanhamento)

O app junta três fontes que **já existem**:
1. **Tendência do peso:** média que suaviza o sobe-e-desce do dia a dia (água, sal, intestino).
2. **Balanço de energia:** o que você comeu (registros) − o que gastou (gasto estimado pelos seus dados + treinos).
3. **Constância:** quantos dias da semana tiveram registro de refeição e de treino.

E mostra um **veredito simples**, toda semana:

| Situação | Mensagem (exemplo) |
|---|---|
| No ritmo | ✅ **Continue assim.** Mantendo esse ritmo, você chega a **60,3 kg em 31/01**. |
| Devagar | ⚠️ **Um pouco devagar.** Previsão: 61,5 kg em 31/01. Para chegar a 60 kg: **~150 kcal a menos por dia** ou **+2 treinos por semana**. |
| Rápido demais | 🟠 **Mais rápido que o necessário.** Perder muito rápido costuma levar massa muscular. Pode comer **~200 kcal a mais** e ainda chegar. |
| Poucos dados | ℹ️ Registre o peso **2x por semana** e as refeições de **5 dias** para a previsão ficar confiável. |
| Meta batida | 🎉 Você chegou a 60 kg! Quer **manter** (meta de manutenção) ou definir uma nova? |

- **Previsão:** o peso de hoje pela tendência, menos o ritmo real das últimas 2–3 semanas (pela tendência do peso, conferida com o balanço de energia), projetado até a data.
- **Sugestão de ação:** o app traduz o que falta em **calorias por dia** ou **treinos por semana** (usando o gasto médio dos seus treinos).
- **Botão "Ajustar minha meta de calorias"** para a meta sugerida, com Desfazer. Nunca muda sozinho.

## 3. Onde aparece

- **Progresso → Peso:**
  - gráfico do peso com a **linha da meta** (de hoje até 60 kg em 31/01) e a **linha de tendência**;
  - cartão do veredito;
  - barra "**−2,1 de −4,2 kg** (50%) · faltam 4 semanas".
- **Tela inicial:** cartão pequeno ("Meta 60 kg · 31/01 · ✅ no ritmo"), uma vez por semana ou sempre (a decidir).
- **Lembrete semanal** (infraestrutura que já existe): depois da pesagem da semana, "Sua semana: ✅ no ritmo para 60 kg em 31/01".

## 4. Técnico (resumo)

- **Tabela `weight_goals`:** peso alvo, data alvo, peso inicial, criada em, alcançada em.
- **Tendência:** média móvel exponencial dos pesos (como os apps "Happy Scale"/MacroFactor).
- **Gasto real (adaptativo):** comparar comido × variação da tendência nas últimas semanas. Isso melhora a previsão com o tempo e é a base de uma futura "meta que se ajusta sozinha".
- **API:** criar/editar/apagar meta; acompanhamento (veredito, previsão, sugestões).

## 5. Decisões (2026-12-02)

1. Vale para **perder e para ganhar** peso. No ganho, o ritmo saudável é menor (ok até ~0,5% do peso/semana).
2. O cartão na tela inicial fica **embaixo, antes da alimentação** (Refeições do dia).
3. O botão **"Ajustar minha meta de calorias"** entra, sempre com Desfazer.
