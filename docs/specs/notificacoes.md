# Notificações — especificação

> Status: **proposta para aprovação** — nada implementado.
> Data: 2026-11-26

## 1. Objetivo

Lembrar a usuária no momento certo de **registrar refeições, beber água e treinar**, e acompanhar o **cronômetro do treino fora do app**, sem virar spam: cada lembrete só aparece se ainda fizer sentido (ex.: não lembrar do almoço se ele já foi registrado).

## 2. Limitações da plataforma (decidem as fases)

| Recurso | PWA (hoje) | App nativo (Capacitor) |
|---|---|---|
| Lembretes com horário (refeição, água, treino) | ✅ via **Web Push enviado pelo servidor**. Android: navegador e app instalado. iPhone: **só com o app instalado na tela de início** (iOS 16.4+) | ✅ notificações locais e push |
| Aviso de fim de descanso / fim de cronômetro com o app em segundo plano | ⚠️ só via servidor (pode atrasar alguns segundos) | ✅ notificação local agendada (precisa) |
| **Notificação fixa com cronômetro** | ❌ não existe na web | ✅ Android: notificação contínua (foreground service) com cronômetro · iPhone: **Atividade ao Vivo** (tela bloqueada e Dynamic Island, código nativo em Swift) |

**Fases:** Fase 1 (no PWA, agora) = lembretes. Fase 2 (junto com o app nativo) = cronômetro fixo e avisos de descanso exatos.

## 3. Catálogo de notificações

### Pedidas
| # | Notificação | Quando | Só envia se… | Texto (exemplo) | Fase |
|---|---|---|---|---|---|
| N1 | **Refeição** | 10 min antes do horário de cada refeição ativa (horários já existem em Refeições do dia) | a refeição ainda não tem registro no dia | "Almoço em 10 min 🍽️ Toque para registrar." → abre Registrar refeição já no Almoço | 1 |
| N2 | **Água** | nos horários escolhidos (padrão: 10h, 13h, 16h, 19h) | o consumo está **atrás do esperado** para o horário (ex.: às 16h esperado ~60% da meta; envia se < 45%) e a meta do dia não foi batida | "Faltam 1,2 L para sua meta de água 💧" + ações **+250 ml** e **+500 ml** (registra sem abrir o app) | 1 |
| N3 | **Treino** | 10 min antes do horário de treino configurado (por dia da semana) | ainda não treinou hoje | "Treino em 10 min 💪 Treino B te espera." → abre Treinar | 1 |
| N4 | **Cronômetro fixo** | enquanto um treino está em andamento | — | "Treino A · 32:14 · Agachamento 2/4" (descanso: "Descanso 0:45") com ações **Concluir série** / **Pular descanso** | 2 |

### Sugeridas (não pedidas — escolher quais entram)
| # | Notificação | Por quê | Fase |
|---|---|---|---|
| S1 | **Fim do descanso / fim do cronômetro** (prancha, cardio) com o app em segundo plano | hoje só toca som com o app aberto | 2 (na 1 via servidor, com atraso) |
| S2 | **Refeição esquecida**: 1 h depois do horário, se nada foi registrado | complementa N1 para quem ignora o aviso antes | 1 |
| S3 | **Pesagem semanal** (dia e hora escolhidos, padrão segunda 8h) | o gráfico de peso depende disso | 1 |
| S4 | **Meta da semana em risco** (ex.: sábado de manhã, faltam 2 treinos) | motivação sem ser diária | 1 |
| S5 | **Sequência em risco** (20h, treinou ontem e não hoje) | "Treine hoje para manter 5 dias seguidos 🔥" | 1 |
| S6 | **Treino esquecido aberto** (em andamento há mais de 3 h) | evita treino de 6 h no histórico | 1 |
| S7 | **Aplicação da caneta** (se o modo caneta existir) | ver docs/specs/canetas.md | futura |
| S8 | **Resumo da noite** (21h, opcional, desligado por padrão): kcal e proteína do dia | fechamento do dia | 1 |

## 4. Configuração (Ajustes → Notificações)

- **Chave geral** "Receber lembretes" + pedido de permissão do sistema.
- Uma linha por tipo, com liga/desliga e o horário quando houver:
  - Refeições (usa os horários de Refeições do dia; opção "quanto antes": 5, 10, 15 min).
  - Água (horários editáveis; padrão 10h, 13h, 16h, 19h).
  - Treino: **horário por dia da semana** (ex.: seg/qua/sex 18h30) + "quanto antes".
  - Sugeridas que forem aprovadas.
- **Não perturbe** (padrão 22h–7h): nada é enviado nesse período.
- **Limite diário** (padrão 6): evita excesso; prioridade treino > refeição > água.
- Fuso horário: o do aparelho, salvo na conta.

### Quando pedir a permissão
- Não pedir no primeiro acesso. Pedir **no contexto**: depois do primeiro registro de refeição ("Quer um lembrete 10 min antes das refeições?") ou ao configurar o horário de treino.
- iPhone sem o app instalado: em vez do pedido, mostrar como instalar ("Compartilhar → Adicionar à Tela de Início"), porque só funciona instalado.
- Se a pessoa negar: a linha em Ajustes explica como reativar nas configurações do sistema.

## 5. Técnico (Fase 1 — PWA)

- **Envio:** Web Push com chaves VAPID (biblioteca `minishlink/web-push` no Laravel — dependência nova).
- **Agendador:** `php artisan schedule:run` a cada minuto via **cron do cPanel**; um comando verifica, por usuária, o que vence naquele minuto (no fuso dela) e envia.
- **Dados novos:**
  - `push_subscriptions` (user_id, endpoint, chaves, aparelho, criado/último uso) — um aparelho por linha; remover quando o serviço responder 404/410.
  - `notification_settings` (user_id, tipo, ligado, horários/dias, antecedência) + não perturbe, limite diário e fuso no usuário.
  - `workout_schedule` (user_id, dia da semana, horário).
  - `notifications_sent` (user_id, tipo, chave do dia, enviado em) — evita duplicar e conta o limite diário.
- **Service worker:** recebe o push, mostra a notificação, trata o toque (abre a tela certa) e as **ações** (+250 ml chama a API de água).
- **API:** salvar/remover inscrição do aparelho; ler/salvar configurações; enviar notificação de teste ("Testar notificação" em Ajustes).

## 6. Técnico (Fase 2 — app nativo)

- Capacitor: `@capacitor/local-notifications` (descanso, cronômetro de exercício por tempo) e `@capacitor/push-notifications` (FCM/APNs) no lugar do Web Push.
- **Android:** notificação contínua com cronômetro do sistema (`setUsesChronometer`) via foreground service — atualiza sem gastar bateria; ações Concluir série / Pular descanso.
- **iPhone:** Atividade ao Vivo (ActivityKit, Swift) com o cronômetro na tela bloqueada e na Dynamic Island.

## 7. Critérios de aceite (Fase 1)

- Com almoço às 12h e nada registrado, chega às 11h50 o aviso; com o almoço já registrado, não chega.
- Água: às 16h com 40% da meta, chega; com 70%, não chega. As ações +250/+500 ml registram sem abrir o app.
- Treino às 18h30 na quarta: aviso às 18h20; se já treinou, não chega.
- Nada chega no "não perturbe" nem passa do limite diário.
- Desligar um tipo em Ajustes para na hora; sair da conta remove a inscrição do aparelho.
- "Testar notificação" funciona no Android (navegador e instalado) e no iPhone instalado.

## 8. Perguntas em aberto

1. Quais sugeridas (S1–S8) entram na Fase 1?
2. Fase 1 agora no PWA, ou esperar o app nativo e fazer tudo de uma vez?
3. Horário de treino: um por dia da semana (proposto) ou um único horário fixo?
4. Água: horários fixos (proposto) ou "a cada X horas" entre um início e um fim?
5. Cron no cPanel: confirmar acesso para criar a tarefa a cada minuto.
