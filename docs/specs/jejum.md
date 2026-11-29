# Jejum intermitente — especificação

> Status: **implementado** (2026-11-28). Decisões: jejum automático por padrão; sem "fases do jejum" (só dicas gerais); lembretes de meta concluída e janela fechando; 5:2 fica para depois.
> Data: 2026-11-28

## 1. Como os outros apps fazem

| App | O que oferece | Observações |
|---|---|---|
| **Zero** (o mais conhecido) | Cronômetro de jejum, sequência (dias seguidos), tendência semanal, artigos e desafios. Pago: estatísticas avançadas, jejuns personalizados, diário de humor e um cronômetro com "fases do jejum". Hoje também registra refeições e proteína. | Grátis bem limitado; reclamações de recursos que viraram pagos. |
| **Yazio** | Planos prontos (16:8, 5:2, 6:1), contagem regressiva, ajustar quando começou/terminou, lembretes de início e fim, "fases do jejum". Junto com o contador de calorias. | Considerado o melhor "jejum + calorias" (Fortune 2026). Parte dos recursos é paga. |
| **Fastic / Zero Fast / outros** | Vários perfis (12h, 16:8, 18:6, um prato por dia, 36h), "fases do corpo" ao vivo, desafios. | Os jejuns longos (24–36 h) exigem cuidado. |

**O padrão de mercado:** a pessoa escolhe um plano, toca em **Iniciar jejum**, acompanha um anel com contagem regressiva, toca em **Encerrar** e vê sequência e histórico.

**O ponto fraco comum:** é preciso lembrar de tocar em iniciar e encerrar. Quem esquece fica com o histórico errado.

## 2. Como aplicar melhor aqui (nosso diferencial)

O Dieta & Treino **já sabe quando a pessoa come**, porque cada registro de refeição tem horário. Então:

1. **Jejum automático:** o jejum começa sozinho no **último registro do dia** e termina no **primeiro registro do dia seguinte**. Sem tocar em nada, o histórico fica certo.
   - Para quem prefere, os botões **Iniciar / Encerrar** manuais continuam lá, e dá para **ajustar o horário** (ex.: "comi às 21h e só registrei agora").
2. **Na tela inicial:** um cartão de jejum (só para quem ativou), com anel e texto:
   - "Em jejum há **14 h 20 min** · meta 16 h · janela abre às **12:00**"
   - Na janela de alimentação: "Janela aberta até **20:00**".
3. **Ao registrar uma refeição durante o jejum**, um aviso leve, que **não bloqueia**: "Você está em jejum há 13 h (meta 16 h). Registrar encerra o jejum." → **Registrar mesmo assim**.
4. **Água durante o jejum:** o cartão lembra que água, café e chá sem açúcar não quebram o jejum.
5. **Lembretes** (já temos a infraestrutura): "Jejum de 16 h concluído 🎉" e "Sua janela fecha em 30 min".
6. **Progresso:** horas de jejum por dia (gráfico da semana), média, quantos dias bateram a meta e sequência.
7. **Calorias:** as metas do dia não mudam. O jejum organiza **quando** comer, não **quanto**.

## 3. Planos oferecidos

- **12:12** (iniciante) · **14:10** · **16:8** (o mais comum) · **18:6** · **20:4**
- Janela de alimentação editável (ex.: 16:8 com janela das 12:00 às 20:00).
- **5:2** (2 dias por semana com ~500–600 kcal): proposto para uma **fase 2**, porque muda a meta de calorias desses dias.
- **Não oferecer** jejuns de 24 h ou mais. Exigem acompanhamento e fogem da proposta do app.

## 4. Segurança (obrigatório)

Antes de ativar, uma tela com os casos em que **não é indicado sem orientação profissional**:
- gestantes e lactantes;
- menores de 18 anos;
- diabetes, principalmente com remédio que baixa a glicose (risco de hipoglicemia);
- histórico de transtorno alimentar;
- uso de remédios para pressão, diuréticos ou anticoagulantes;
- quem usa **caneta GLP-1** (ver `canetas.md`): conversar com o médico.

Mais:
- Confirmação "Entendi" para ativar, e o link para esse aviso fica sempre na configuração do jejum.
- Sem promessas ("acelera o metabolismo", "queima gordura na fase X").
- As "fases do jejum" que outros apps mostram têm base científica fraca para horários exatos. Proposta: **não mostrar fases com horário**, só dicas gerais ("a fome costuma vir em ondas e passar").

## 5. Técnico

- **Tabelas:**
  - `fasting_settings` (user_id, ligado, plano, início da janela, automático sim/não, aviso aceito em).
  - `fasts` (user_id, início, fim, meta em horas, origem automático/manual, ajustado sim/não).
- **Automático:** ao registrar uma refeição, o servidor fecha o jejum aberto e marca o último registro do dia como possível início do próximo. O jejum do dia é calculado do último registro de ontem até o primeiro de hoje, e pode ser corrigido à mão.
  - Usa o **horário em que o registro foi feito**. Registro "atrasado" (comida de ontem registrada hoje) não conta, e a pessoa ajusta se quiser.
- **API:**
  - configuração (ler/salvar);
  - jejum atual (iniciar, encerrar, ajustar horários);
  - histórico da semana e do mês.
- **Lembretes:** dois tipos novos no planejador de lembretes que já existe ("meta concluída" e "janela fecha em 30 min").
- **Telas:**
  - Ajustes → **Jejum** (ativar + aviso de segurança, plano e janela);
  - cartão na tela inicial;
  - aviso ao registrar;
  - aba de Progresso.

## 6. Critérios de aceite

- Com 16:8 e janela das 12h às 20h: última refeição registrada às 20:05 e primeira às 12:10 do dia seguinte → jejum de **16 h 05 min**, meta batida, sem tocar em nada.
- Registrar algo às 9h durante o jejum mostra o aviso. Ao confirmar, o jejum fecha às 9h (13 h, meta não batida).
- Iniciar e encerrar manualmente funcionam, e os horários podem ser ajustados.
- Desligar o jejum some com o cartão, os avisos e os lembretes. O histórico fica guardado.
- Sem aceitar o aviso de segurança, não dá para ativar.

## 7. Perguntas em aberto

1. **Automático** (recomendado) como padrão, ou manual como nos outros apps?
2. Os planos 12:12 a 20:4 bastam? O **5:2** fica para a fase 2?
3. Mostrar as "fases do jejum" (recomendação: **não**, só dicas gerais)?
4. Os dois lembretes de jejum entram junto?

## Fontes

- Zero na App Store: https://apps.apple.com/us/app/id1168348542
- Fortune, best intermittent fasting apps: https://fortune.com/article/best-intermittent-fasting-apps
- Yazio, como funciona o rastreador de jejum: https://help.yazio.com/hc/en-us/articles/29421344925585-How-does-the-fasting-tracker-work
- Yazio Review 2026: https://calorie-trackers.com/reviews/yazio/
- Agência FAPESP, contraindicação do jejum (estudo em camundongos): https://agencia.fapesp.br/estudo-aponta-contraindicacao-para-a-pratica-de-jejum-intermitente/53162
- Mass General Brigham, prós e contras: https://www.massgeneralbrigham.org/pt/health-wellness/pros-and-cons-of-intermittent-fasting
