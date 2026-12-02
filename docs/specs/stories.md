# Grupos em formato de "stories" — especificação

> Status: **implementado** (2026-12-02).
> Data: 2026-12-02
> Referência: stories do Instagram (o modelo mental que todo mundo já conhece). Sem copiar marca nem visual.

## 1. A dúvida: stories por grupo ou tudo misturado?

| | **A. Por grupo** (como hoje) | **B. Misturado** (recomendado) |
|---|---|---|
| Topo da aba Grupos | Um círculo **por grupo** | Um círculo **por pessoa** (de todos os meus grupos) |
| Ao tocar | Passa os treinos daquele grupo | Passa os treinos daquela pessoa, depois o da próxima |
| Embaixo | Lista de grupos | **Placares** dos grupos em cartões |
| Prós | Simples; separa contextos (academia × trabalho) | É como o Instagram (stories são de **pessoas**); quem está em 2 grupos não aparece repetido; vê todo mundo num lugar só |
| Contras | Quem está em 2 grupos aparece 2 vezes; muitos toques | Precisa mostrar "em quais grupos" o treino entrou |

**Recomendação: B.** As pessoas pensam em "quem treinou hoje", não em "qual grupo". O placar continua por grupo, logo abaixo.

## 2. Como fica (opção B)

### Aba Grupos
1. **Fileira de stories** (rolagem lateral):
   - primeiro **"Seu treino"**: com "+" se ainda não compartilhou hoje (abre o registro/compartilhar), ou com o seu story;
   - depois **as pessoas** dos meus grupos, um círculo por pessoa com **todos os treinos que ela postou nas últimas 24 h**. **Anel colorido** = ainda não vi; **anel cinza** = já vi. Quem postou e eu não vi vem primeiro.
2. **Placares**, um cartão por grupo:
   - emoji, nome, barra de dias, **top 3 com foto** e **minha posição**;
   - tocar abre o grupo (Placar | Treinos | Sobre, como hoje).
3. Botões **Criar grupo** e **Entrar** no topo, como hoje.

### Tela do story (cheia, vertical)
- **Barrinhas no topo**, uma por treino da pessoa, passando sozinhas a cada ~6 s; depois do último, vai para a próxima pessoa. Abre no primeiro que eu ainda não vi.
- **Foto do treino** em tela cheia. Por cima: nome e foto da pessoa, "há 2 h", **nome do treino**, **tempo · kcal · km** e "em 🔥 Desafio de dezembro, 💪 Academia".
- **Toques:** direita = próximo · esquerda = anterior · **segurar** = pausar · **deslizar para baixo** = fechar · deslizar para o lado = próxima pessoa.
- **Embaixo:** reações **💪 🔥 👏** (um toque, com animação) e **"Responder…"**. A resposta vira um **comentário** no treino, sem mensagem privada.
- **Meu próprio story:** mostra **quem viu** e as reações, e tem um "⋯" para remover do grupo.

### O que continua
- O **mural (aba Treinos)** de cada grupo guarda o histórico completo. Os stories são só a vitrine das últimas 24 h.
- As **mesmas regras**: foto obrigatória, só treinos compartilhados, só quem está em grupo comigo vê.

## 3. Técnico (resumo)

- **Story = treino compartilhado** (`group_posts`), agrupado por pessoa e por treino. Um treino em 2 grupos é 1 story, com a lista dos grupos.
- **Nova tabela `story_views`** (quem viu qual treino) para o anel cinza e o "quem viu".
- **API:** o treino mais recente de cada pessoa dos grupos em comum; marcar visto; quem viu (só no próprio).
- **Fotos:** em tela cheia, carregar a próxima antes (pré-carregamento) para não travar.

## 4. Decisões (2026-12-02)

1. **Opção B** (stories por pessoa, misturando os grupos; placares embaixo).
2. **Cada treino postado é um story** e fica **24 horas** no ar, contadas de quando foi postado. Os stories da mesma pessoa **se acumulam** no círculo dela (um não toma o lugar do outro) e tocam em sequência, do mais antigo para o mais novo, com uma barrinha por treino. Depois de 24 h, cada um some dos stories e continua só no mural do grupo (Grupo → Treinos). *(Revisto em 2026-12-02; antes ficava só o mais recente, até o próximo check-in.)*
3. **Mostra quem viu** o meu story.
4. "Responder" vira **comentário** no treino (no grupo em comum mais recente).
