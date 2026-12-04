# Leituras pela IA (prato, tabela nutricional e treino)

> Status: **implementado** (2026-12-04). Modelo: Claude Haiku 5.5 (`claude-haiku-5-5`), o mais barato.

## O que faz
- **Fotografar o prato** (em "Registrar refeição" e no "+"): câmera ou galeria → a IA reconhece os alimentos e estima as quantidades → a pessoa **confere** (ajusta gramas, tira itens, ou escreve "é frango, com 1 colher de azeite" e lê de novo) → vai para o prato → Registrar. Nada é registrado sozinho.
- **Ler tabela pela foto** (em "Cadastrar alimento"): preenche calorias, macros, sódio, fibras e porção para a pessoa conferir.

- **Importar treino** ("Recebi um treino", em Treinos, em Fichas prontas e no início de quem ainda não tem ficha): até 4 fotos ou PDFs e/ou texto colado → vira Treino A, B, C… com séries, repetições e observações → a pessoa confere (troca o exercício, ajusta séries, tira) → adiciona à ficha ou substitui.
  - Cada exercício é ligado à biblioteca do app (com imagem e histórico de carga). O que não existe nela aparece como "novo" e é criado ao salvar, no grupo muscular certo.
  - Itens em dúvida ficam em vermelho, com o texto original da ficha. Se a ficha disser quantos dias por semana, oferece virar a meta.
  - Dias repetidos ("sexta: repete segunda") não duplicam o treino.

## Como conta as calorias
- A lista da TACO vai junto com a foto e o modelo escolhe o alimento nela: **os nutrientes vêm da tabela**, a IA só diz o que é e quanto.
- O que não existe na tabela usa valores **estimados** e vira um alimento da pessoa com a marca "Estimado por foto" (reaproveitado na próxima vez).
- "Não tenho certeza: confira" aparece quando o modelo está em dúvida ou quando a tabela e a estimativa dele discordam muito.

## Custo e limites
- Medido em 2026-12-04: ~US$ 0,001 por prato, ~US$ 0,0005 por tabela e ~US$ 0,002 por treino (1.000 pratos ≈ US$ 1).
- Limites por dia: **15 leituras por pessoa** e **500 no total** (`ANTHROPIC_DAILY_LIMIT`, `ANTHROPIC_DAILY_TOTAL`). "Ler de novo" conta como leitura.
- Gasto: `php artisan ai:usage` (tabela `ai_usages`: só tokens, sem foto nem conteúdo).
- Trocar de modelo: `ANTHROPIC_MODEL`. Sem `ANTHROPIC_API_KEY`, os botões somem do app.

## Privacidade
A foto e a observação vão para a Anthropic (EUA) só para a leitura, sem nome nem e-mail, e não ficam guardadas no app. Está nos Termos (item 4) e na própria tela.
