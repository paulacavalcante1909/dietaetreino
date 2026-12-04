# Evolução clara (metas, gasto e peso) + app modular — análise e proposta

> Status: **aprovado** (2026-12-02) · fases 1, 2 e 3 implementadas (2026-12-04).
> Data: 2026-12-02

## 1. O problema hoje

**A pergunta da pessoa:** *"Estou perdendo ou ganhando peso? Estou no caminho certo?"*
O app tem todos os dados para responder, mas a resposta está espalhada e às vezes se contradiz.

### Tela inicial (de cima para baixo)
| Cartão | Número que mostra | Problema |
|---|---|---|
| Anel | **meta − comido** ("kcal restantes"), às vezes **+ treino** | É a referência "meta". |
| Linha embaixo do anel | "gastas no treino ~300" | Parece que soma, mas só soma se "somar treino à meta" estiver ligado. |
| Cartão de gasto | "Seu corpo gasta ~2.150" e "abaixo do que gasta" | É **outra referência** (gasto real). O treino **não** soma aqui, porque já está no nível de atividade. Ao lado do anel são **3 números de kcal** que não batem entre si. |
| Meta de peso | veredito ("no ritmo") | Fica **lá embaixo**, mas é a resposta mais importante. |
| Peso | último peso e a variação | É o **último cartão** da tela. |

### Tela Progresso (Análise)
- **Semana:** dias na meta, média comida, gasto nos treinos, **balanço estimado** (comeu − gastou) e barras por dia.
- **Peso:** peso atual, meta com veredito e gráfico.
- **Treinos** e **Alimentos** em abas separadas.
- **Ninguém liga as pontas.** O balanço diz "comeu 3.500 kcal a menos (≈0,45 kg)" e o peso mostra outra coisa, sem explicar a diferença. Cada aba é uma ilha.

### Erros de sentido
1. **Verde = déficit, sempre.** Para quem quer **ganhar** peso, déficit é o sinal errado e deveria ser alerta.
2. **"Gastas no treino"** aparece como se somasse, e na maior parte dos casos não soma.
3. **Não existe um objetivo** (perder / manter / ganhar) fora da meta de peso. Sem meta de peso, o app não sabe o que é "bom".

## 2. Princípios
1. **Uma pergunta por lugar.**
   - **Início** responde "Como estou **hoje** e para **onde** estou indo?".
   - **Análise** responde "**Por quê**, e o que mudar?".
2. **Um modelo de calorias só**, explicado em uma frase: *"Seu corpo gasta ~2.150. Sua meta é 1.650, ou seja, 500 a menos por dia para perder ~0,5 kg/semana."* A meta é derivada do gasto, e não um número solto.
3. **A balança manda; a conta confirma.**
   - A tendência real do peso (a reta das pesagens, que já existe) é a resposta principal.
   - O balanço calculado (comido − gasto) explica essa tendência ou serve de previsão quando faltam pesagens.
4. **Cor = direção do seu objetivo.**
   - Verde = indo para onde você quer; coral = indo contra.
   - Quem quer perder vê déficit em verde. Quem quer ganhar vê superávit em verde.
5. **Insight vem com ação.** Toda observação sugere algo que dá para fazer com um toque.

## 3. Proposta — tela inicial

### 3.1 Cartão "Seu rumo" (novo, no topo)
Junta a meta de peso, o peso e o balanço em um único cartão:

```
┌───────────────────────────────────────────┐
│ 📉 Perdendo ~0,4 kg por semana            │
│ 64,2 kg → meta 60 kg em 31/01  ✅ no ritmo │
│ ▁▂▂▃▂▃▄▄▅  (pesagens das últimas 3 semanas)│
│ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━░░░░░░  48%    │
│ Esta semana: 2.800 kcal abaixo do gasto ✓ │
└───────────────────────────────────────────┘
```
- **Com pesagens suficientes** (2 ou mais em 7 dias): mostra o ritmo real. Se houver meta, inclui o veredito e o progresso.
- **Sem pesagens:** "Pelo que você comeu, a tendência é **perder ~0,3 kg/semana** *(estimado)*" e o botão **Pesar agora**.
- **Sem meta:** o objetivo (perder / manter / ganhar) decide a cor e o texto. "Mantendo: ±0,1 kg/semana ✓".
- Tocar no cartão abre a Análise.
- **Substitui** os cartões de meta de peso e de peso que hoje ficam embaixo.

### 3.2 Cartão de calorias (o anel) — um número só
```
        ╭─────╮
        │ 650 │  kcal para a meta
        ╰─────╯
 Comido 1.000 · Meta 1.650 · Treino +0 ⓘ
 ───────────────────────────────────────
 Seu corpo gasta ~2.150 hoje → déficit planejado de 500 ✓
```
- O cartão separado "Seu corpo gasta" **sai**: vira a última linha do anel e explica de onde vem a meta.
- O **treino** aparece com o sinal certo: "+300" só quando soma à meta; senão, "(já incluso no seu gasto)".
- Depois da meta, o anel fica coral **só se isso for contra o objetivo**. Para quem quer ganhar, passar da meta pode ser bom.

### 3.3 Ordem proposta (quem usa tudo)
1. Seu rumo
2. Anel + macros
3. Atalhos (treinar, refeição do momento, água)
4. Refeições
5. Grupos, jejum e treino da semana (cartões compactos)

A ordem final depende dos módulos (seção 5).

## 4. Proposta — tela de Análise

### 4.1 Nova aba "Resumo" (primeira aba)
```
Esta semana  ‹ ›                         
┌ Peso ─────────────┐┌ Balanço ──────────┐
│ −0,4 kg 📉        ││ −2.800 kcal ✓     │
│ (tendência)       ││ ≈ −0,36 kg        │
└───────────────────┘└───────────────────┘
┌ Constância ──────────────────────────────┐
│ Refeições 6/7 dias · Treinos 3/4 · Peso 2×│
└──────────────────────────────────────────┘
💡 O que reparamos
 • Sábado e domingo você comeu ~600 kcal a mais. Isso anula 2 dias de déficit. [Ver dias]
 • Proteína abaixo da meta em 4 de 7 dias. Treinando e perdendo peso, ela protege os músculos. [Ideias de lanches]
 • Seu gasto real parece ser ~2.000 kcal, e não 2.150. [Ajustar minha meta]
```
- As abas atuais (Semana/Alimentação, Peso, Treinos, Alimentos) continuam como detalhe.
- Os números do Resumo levam a elas.

### 4.2 Gasto real (adaptativo) — a integração mais valiosa
Com 2 a 3 semanas de refeições e pesagens, o app compara **quanto você comeu** com **quanto o peso mudou**:
`gasto real ≈ média comida + (variação da tendência × 7.700 ÷ dias)`.
- Mostra "Seu gasto real parece ser ~2.000 kcal (a fórmula estimava 2.150)" e o botão **Ajustar minha meta**, com Desfazer. Nunca muda sozinho (mesma regra da meta de peso).
- Explica divergências sem culpar ninguém: "Pelos registros, você deveria ter perdido 0,8 kg; a balança mostra 0,2 kg. Pode ser retenção de líquido ou refeições não registradas."
- Isso já estava previsto em `meta-peso.md` §4 ("gasto adaptativo").

### 4.3 Catálogo de insights (regras simples, com os dados que já existem)
| Insight | Dados usados | Ação |
|---|---|---|
| Fim de semana × dias úteis | refeições por dia da semana | ver os dias |
| Proteína abaixo da meta em dias de treino | refeições + treinos | ideias de lanches |
| Peso subiu depois de um dia com muito sódio ("é água") | sódio + pesagens | explicação |
| Poucos registros: a previsão está fraca | dias registrados, pesagens | lembrete de pesagem |
| Gasto real ≠ fórmula | refeições + tendência do peso | ajustar a meta |
| Treinos abaixo da meta semanal | treinos + meta semanal | treinar agora |
| Jejum ajudou (ou não) a ficar na meta | jejum + kcal | — |
| Água abaixo da meta em dias de treino | água + treinos | lembrete |

- **No máximo 3 insights por semana**, os de maior impacto primeiro. Os já dispensados não voltam.
- **Resumo semanal** pela notificação, que já existe: "Sua semana: −0,4 kg, no ritmo para 60 kg em 31/01. 1 dica para a próxima."

## 5. App modular (primeiro acesso e Ajustes)

### 5.1 Primeiro acesso
Nova etapa logo depois do cadastro: **"Como você quer usar o app?"** (pode marcar várias):

| Módulo | O que liga |
|---|---|
| 🍽️ **Alimentação** | refeições, anel de calorias, macros, água, alimentos/receitas, balanço |
| 💪 **Treinos** | aba Treinos, registrar e treinar, fichas, meta semanal |
| ⚖️ **Peso** | pesagens, meta de peso, cartão "Seu rumo" |
| 🏆 **Grupos** | aba Grupos, stories, notificações dos grupos |
| ⏱️ **Jejum** | jejum intermitente |

E uma pergunta: **objetivo** = perder / manter / ganhar peso (ou "só quero me organizar").

### 5.2 O que muda com os módulos
- **Barra de baixo:** só as abas dos módulos ligados (ex.: sem Treinos e sem Grupos → Início, Análise, Ajustes).
- **Botão "+":** mostra só as ações dos módulos ligados.
- **Início:** só os cartões dos módulos ligados. Exemplos:
  - *Só treinos:* treino da semana, sequência, último treino, grupos, peso.
  - *Só alimentação:* anel, refeições, água. ("Seu rumo" faz parte do módulo Peso.)
- **Análise:** só as abas e insights possíveis. O balanço precisa de Alimentação; o gasto real precisa de Alimentação + Peso.
- **Metas no cadastro:** sem Alimentação, pula as metas de calorias e macros.
- **Lembretes:** os padrões seguem os módulos.
- **Ajustes → "Módulos do app":** liga e desliga a qualquer hora. **Desligar só esconde: nada é apagado.**
- **Contas que já existem:** tudo ligado (como hoje). Fica salvo na conta, para valer em qualquer aparelho.

## 6. Decisões (2026-12-02)
1. **"Seu rumo"** na tela inicial, no lugar dos cartões de meta de peso e de peso. *(Revisto em 2026-12-04: fica depois das refeições, e não no topo. Só aparece com meta de peso definida e, para quem usa Alimentação, com refeição registrada nos últimos 7 dias.)*
2. **Gasto real: só sugere** o ajuste da meta (com Desfazer). Nunca ajusta sozinho.
3. **Objetivo** perder/manter/ganhar: perguntado no primeiro acesso e editável em Ajustes.
4. **Módulos:** a lista da 5.1. O módulo desligado também some da barra de baixo.
5. **Entrega em fases:**
   - **Fase 1:** objetivo + cores certas + anel com um número só + "Seu rumo".
   - **Fase 2:** módulos.
   - **Fase 3:** Resumo + gasto real + insights + resumo semanal.

### Detalhes da fase 2 (como ficou)
- **Dependências:** Grupos liga Treinos (o placar conta treinos) e Jejum liga Alimentação (usa os registros). Desligar um desliga o que depende dele.
- **Barra:** com Grupos, Progresso fica no atalho do início; sem Grupos, Progresso ocupa o lugar na barra; sem Treinos, a barra fica com Hoje, Progresso e Ajustes. O "+" fica sempre no centro e, com uma ação só, vai direto nela.
- **Só Peso:** a tela inicial é o próprio Progresso do peso ("Seu rumo", peso atual, meta, gráfico e histórico), e a barra fica com Hoje e Ajustes.
- **Sem Alimentação** não há metas de calorias. Ligar depois em Ajustes pede as metas na hora.
- **Entrar num grupo por convite** liga Grupos (e Treinos) sozinho.
- **Lembretes:** módulo desligado não envia nada; as preferências ficam guardadas para quando religar.
- **Treinos sem Alimentação** (com ou sem Grupos e Peso) tem tela inicial própria: stories (com Grupos), próximo treino da ficha (A → B → C) ou o que está em andamento, a semana dia a dia com a meta, sequência e minutos contra a semana passada, placares, recordes de carga dos últimos 30 dias e últimos treinos. Sem ficha: fichas prontas e atalhos de corrida, pedal e caminhada.

### Detalhes da fase 3 (como ficou)
- **Aba Resumo** (a primeira de Progresso; a antiga "Semana" virou "Dieta"): peso, comida × gasto, constância, gasto real e dicas. Aparece com Alimentação, ou com Treinos + Peso. "Seu rumo" abre o Resumo.
- **Gasto real:** janela de 3 semanas; pede 10 dias com refeições e 6 pesagens que cubram 2 semanas. Dias com registro incompleto (menos de 60% do gasto em repouso) ficam fora da média.
  - Não mostra número se as pesagens oscilam demais (incerteza acima de ~250 kcal/dia) nem se o resultado foge muito da fórmula (fora de 75%–135%): nesse caso, explica que pode ser líquido ou falta de registro.
  - **Aceitar** faz o gasto real valer em todas as telas e ajusta a meta se ela estiver a 100 kcal ou mais da ideal. Com meta de peso ativa, vale a sugestão da meta de peso. Nunca sugere abaixo do gasto em repouso. Tem Desfazer e "Voltar para a fórmula" (em "Quanto você gasta por dia").
- **Dicas:** até 3 por semana, nesta ordem: sal e retenção, fim de semana, proteína, poucas pesagens, poucos registros, treinos que faltam (de quinta em diante), água nos dias de treino, jejum. Uma dica dispensada não é trocada por outra na mesma semana e só volta depois de 4 semanas.
- **Resumo da semana:** notificação no domingo às 10h sobre a semana que terminou (dá para desligar em Lembretes).
