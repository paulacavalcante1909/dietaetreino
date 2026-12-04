# Dieta & Treino

## Objetivo do app

Tornar o registro de alimentação e treino muito mais simples e intuitivo, para as pessoas acompanharem o próprio progresso de forma eficiente e motivadora. Linguagem simples e direta, sem jargões técnicos.

## Princípios (valem para toda tela e toda mudança)

- **Simples e intuitivo:** toda ação é feita em no máximo 3 cliques.
- **Fluido e rápido:** nada do que a pessoa faz no app pode parecer travado ou demorado.
- **Pouco texto de explicação:** evitar labels, dicas e subtítulos em excesso (comum em apps feitos por IA). Um app intuitivo não precisa de muita explicação.
- **Grupos engajadores:** o módulo de grupos deve motivar a pessoa a compartilhar seus treinos.
- **Quebras são analisadas e testadas:** por exemplo, o teclado por cima do campo de digitar.

## Antes de mostrar uma tela pronta

- Contar os cliques da ação principal.
- Tirar todo texto que não faria falta. Preferir uma resposta clara a vários números.
- Tela com campo de digitar: testar com o teclado do iPhone, que encolhe **e desloca** a área visível (`visualViewport.offsetTop > 0`). Posicionar com `useVisibleArea` (`frontend/src/lib/viewport.ts`).
