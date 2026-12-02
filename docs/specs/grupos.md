# Grupos e desafios (parte social) — especificação

> Status: **proposta para aprovação** — nada implementado.
> Data: 2026-11-29
> Inspiração: apps de desafio em grupo como o GymRats. **Não usar o nome nem a identidade visual dele**: a área se chama **Grupos**.

## 1. Como funciona no GymRats (referência)

- A pessoa **cria ou entra num desafio em grupo** e convida quantas pessoas quiser.
- Cada um **publica seus treinos no grupo**. No GymRats o post exige **foto e título**; qualquer atividade conta.
- **Placar (classificação)** com a posição de cada um. Quem cria escolhe como pontuar: **número de treinos, km, minutos, calorias, passos ou pontos personalizados**.
- **Chat do grupo**, **times** (equipes que competem entre si) e importação do Apple Saúde.
- Grátis com anúncios; o Pro tem pontuação personalizada e outros extras.

## 2. Proposta para o Dieta & Treino

### 2.1 Grupo = desafio
- **Nome**, **emoji ou foto**, descrição curta.
- **Período:** data de início e fim (ex.: "Desafio de dezembro", 01/12–31/12) **ou** sem fim (grupo contínuo, placar por mês).
- **Pontuação: número de treinos registrados**, no máximo **1 ponto por dia** por pessoa (decisões de 2026-11-29). Empate: quem chegou primeiro àquela pontuação fica na frente.
- **Foto obrigatória** em todo treino compartilhado. Regra opcional: "**mínimo de minutos** para contar" (ex.: 20 min).

### 2.2 Entrar e convidar
- Cada grupo tem um **código** (ex.: `K7P2QX`) e um **link** (`/g/K7P2QX`) para mandar no WhatsApp.
- Quem abre o link vê o nome, o período, a regra e quantos participam, e toca em **Participar**. Sem conta: cadastro e volta para o grupo.
- **Papéis:** quem cria é **dono** (edita, remove pessoas e posts, encerra). Os demais são **participantes** (podem sair a qualquer momento).

### 2.3 Postar o treino (o pedido principal)
- **Um fluxo só, em todo o app:** onde tem a foto do treino, logo abaixo vem **"Postar nos grupos"**, com os grupos em que o treino pode entrar **já marcados** (dá para desmarcar). Com foto, o botão vira **"Registrar e postar (N)"** / **"Concluir e postar (N)"** / **"Salvar e postar (N)"** e faz tudo de uma vez. Sem foto, o treino é salvo normalmente e não vai para os grupos. Não existe mais uma folha separada depois de salvar.
  - Registro rápido da folha "Treinar" (inclui corrida/pedal/caminhada) e registrar treino da ficha.
  - Fim do treino pelo cronômetro ("Treino concluído!").
  - **Editar** o treino feito: a foto fica no Editar; a tela do treino tem o atalho **"Postar nos grupos"**, que abre o Editar, e mostra "✓ Postado em …".
- **"+" do story ("Seu treino")** abre **"Postar treino"**: **Registrar treino novo** ou **escolher um treino dos últimos 14 dias**. Cada treino mostra se já foi postado, em quantos grupos ainda pode entrar ou se está fora do período. Ao escolher: foto (se faltar) e grupos marcados → **Postar**.
- Um grupo só aparece para o treino se estiver no período do desafio na data do treino e se o treino tiver o tempo mínimo do grupo.
- Vai junto: nome do treino, tempo, calorias, km (se houver), exercícios e a **foto** (obrigatória).
- **Só o treino é compartilhado.** Alimentação, peso e jejum **nunca** aparecem nos grupos.
- Treino excluído ou editado → o post acompanha (sai ou atualiza o placar).

### 2.4 Dentro do grupo (três abas)
1. **Placar**
   - pódio dos 3 primeiros + lista com posição, foto, nome e pontos;
   - "**Você está em 4º** · faltam 2 para o 3º";
   - para grupo sem fim: **Este mês | Geral**.
2. **Treinos (mural)**
   - posts mais recentes primeiro: foto grande, nome, treino, tempo, calorias e km;
   - **reações** (💪 🔥 👏) e **comentários**.
3. **Sobre**
   - regras, período, código/link de convite, participantes;
   - sair do grupo e, para o dono, editar/encerrar.

### 2.5 Onde fica no app
- Proposta: **aba "Grupos" na barra de baixo**, no lugar de "Progresso". O Progresso iria para a tela inicial (atalho) e para Ajustes.
- Alternativa: Grupos dentro da tela **Treinos**, sem mexer na barra.
- Na tela inicial: cartão "**Desafio de dezembro** · você está em 2º" quando houver grupo ativo.

### 2.6 Notificações (usa os lembretes que já existem)
- **Ligadas por padrão:** reação/comentário no meu treino; "alguém passou você no placar".
- **Desligadas por padrão:** cada treino novo no grupo (pode virar spam em grupo grande).
- Fim do desafio: "🏆 Desafio encerrado — você ficou em 2º!".

### 2.7 Privacidade e segurança (LGPD)
- No grupo aparecem **nome e foto de perfil** (dá para trocar o nome exibido) e **apenas** os treinos compartilhados.
- Sair do grupo: meus posts **somem** do mural e do placar.
- Excluir a conta: tudo some.
- **Denunciar** post/comentário (vai para o dono do grupo). O dono pode **remover** posts e pessoas.
- Fotos dos posts só aparecem para membros do grupo (link temporário assinado, como já é hoje).
- Termos de uso: acrescentar regras de convivência (sem nudez, ofensas etc.).

## 3. Fases

- **Fase 1:** grupos, convite por link/código, placar por treinos registrados, regras opcionais, compartilhar ao finalizar (todos marcados), mural com reações e comentários, placar, cartão na tela inicial, notificações, privacidade/moderação básica.
- **Fase 2:** **times** dentro do grupo, **chat**, pontos personalizados, conquistas/medalhas, importar treinos do Saúde do celular (depende do APK).

## 4. Técnico (resumo)

- **Tabelas:**
  - `groups` (nome, emoji/foto, descrição, código, dono, início, fim, exigir foto, mínimo de minutos);
  - `group_members` (papel, nome exibido, entrou em);
  - `group_posts` (grupo, pessoa, treino, criado em);
  - `group_reactions`, `group_comments`, `group_reports`.
- **Placar** = contagem dos treinos compartilhados dentro do período que cumprem as regras (foto/mínimo de minutos), com cache curto.
- **API:** criar/editar/encerrar; entrar por código; sair; mural paginado; reagir; comentar; denunciar; placar; compartilhar um treino em vários grupos de uma vez.
- **Telas:** lista de grupos, criar grupo, grupo (Placar | Treinos | Sobre), convite (/g/CÓDIGO), seção "Postar nos grupos" (junto da foto) e folha "Postar treino" no "+" do story.

## 5. Decisões (2026-11-29)

1. **Lugar:** aba **Grupos** na barra de baixo, no lugar de Progresso (que vira atalho na tela inicial e em Ajustes).
2. **Foto obrigatória** para compartilhar no grupo (sem foto, o treino não entra).
3. **Pontuação:** treinos registrados. **A dona do grupo escolhe a regra** (ao criar e depois, em Sobre): **1 ponto por dia** (padrão) ou **cada treino conta**. Mudar recalcula o placar.
4. **Mural:** reações (💪 🔥 👏) **e comentários** já na fase 1, com denunciar/remover.
5. **Nome da área:** Grupos.
6. **Placar:** lista de cards (posição, foto, nome, pontos); 1º, 2º e 3º com medalha na foto e anel dourado/prata/bronze.
7. **Denúncias:** vão para a dona do grupo (notificação) e aparecem em **Sobre → Denúncias**, com o conteúdo e os botões **Remover** e **Ignorar**.
8. **Notificações:** "fulana treinou" e "fulana passou você no placar" ligadas por padrão (podem ser desligadas em Lembretes).
