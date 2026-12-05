# Corrida, pedal e caminhada com GPS (estilo Strava) — especificação

> Status: **fase 1 implementada** (2026-12-04), aguardando teste no celular. Decisões na seção 8.
> Referência: Strava, no que as pessoas já conhecem (gravar, ver o percurso, comparar ritmo), sem copiar marca nem visual.

## 1. Objetivo

Hoje, Corrida, Pedal e Caminhada usam um cronômetro, e a distância é digitada à mão no fim.

Com o GPS:
- a distância, o ritmo e o percurso são gravados sozinhos, com o celular no bolso e a tela apagada;
- o resultado aparece no histórico, nos grupos e no story, como os outros treinos.

**Só no app** (iPhone e Android). O site continua com o cronômetro e a distância digitada, porque o navegador perde o GPS quando a tela apaga.

## 2. Fluxo (3 toques para começar)

1. **"+" → Treino → Corrida** (ou Pedal, ou Caminhada).
2. A tela abre já procurando o sinal do GPS, com um aviso discreto: "Procurando GPS…" e depois "GPS ok".
3. Toque em **Iniciar**.

Na primeira vez, o celular pede permissão de localização. No Android também pede para mostrar uma notificação ("Gravando corrida"), que é obrigatória para gravar com a tela apagada.

## 3. Durante a atividade

Tela cheia, legível com uma olhada e com o braço em movimento:

| Corrida e caminhada | Pedal |
|---|---|
| **Distância** (grande) | **Distância** (grande) |
| Tempo | Tempo |
| Ritmo atual (min/km) | Velocidade (km/h) |

- **Mapa pequeno** com a linha do percurso, que pode ser aberto em tela cheia.
- **Pausa automática** quando você para (semáforo, por exemplo) e continua sozinha quando volta a andar. Pode ser desligada.
- **Pausar** e **Finalizar** grandes, embaixo.
- Com a tela bloqueada: o iPhone mostra o aviso azul de localização em uso, e o Android mostra a notificação com tempo e distância.
- **Fechou o app?** Com o app aberto em segundo plano (tela apagada, outro app na frente), a gravação continua. Se o app for fechado de vez, a gravação para nesse ponto; ao abrir, a atividade aparece com "Continuar" e segue num trecho novo.

## 4. Ao finalizar

1. **Resumo:**
   - mapa do percurso;
   - distância, tempo, ritmo médio (ou velocidade média) e calorias, que já são calculadas pela distância;
   - ritmo de cada km (corrida e caminhada).
2. **Foto opcional** (o percurso vale como a foto) e os grupos já marcados, como nos outros treinos.
3. **Concluir.**

Se a pessoa esquecer de finalizar (mais de 5 min parada), o fim conta a partir da última vez em que ela se mexeu. O tempo mostrado é o tempo em movimento.

## 5. Onde o percurso aparece

- **Treinos feitos:** o treino abre com o mapa, os números e o ritmo de cada km.
- **Grupos (mural) e story:** mapa do percurso junto da foto, com distância, tempo e ritmo.
- **Imagem para compartilhar:** ganha o desenho do percurso.
- **Progresso → Treinos:** km da semana e do mês.

## 6. Privacidade

O percurso aparece inteiro nos grupos e no story, como no padrão do Strava sem ajustes (decisão 3). Só aparece para quem está num grupo com a pessoa.

## 7. Técnico (resumo)

- **GPS em segundo plano:** plugin `@capgo/background-geolocation` (gratuito, de código aberto, feito para o Capacitor 9).
  - iPhone: modo de fundo "localização".
  - Android: serviço em primeiro plano com notificação.
  - Exige gerar o app de novo, uma vez.
- **Qualidade do sinal:** descarta pontos imprecisos (mais de ~25 m de margem) e saltos impossíveis, e calcula a distância ponto a ponto.
- **Funciona sem internet:** os pontos ficam guardados no celular durante a atividade e são enviados ao concluir, pela mesma fila que já existe para treinos sem internet.
- **Servidor:**
  - nova tabela de percursos ligada ao treino feito: linha do trajeto compactada, distância e ritmo por km;
  - o treino continua sendo um treino feito normal (Corrida com `distance_km`), então placar, stories, sequência e calorias funcionam sem mudança.
- **Mapa:** MapLibre com o OpenFreeMap (dados do OpenStreetMap; gratuito, sem cadastro nem limite; o crédito fica no ⓘ do mapa). Estilo claro (`positron`) ou escuro (`dark`) conforme o tema. Carregado só quando aparece.
- **Bateria:** o GPS é ligado só durante a atividade, com um ponto a cada ~3 s ou ~5 m.

## 8. Decisões (2026-12-04)

1. **O mapa do percurso vale como a foto.** A foto fica opcional na corrida, no pedal e na caminhada com GPS; o treino entra no placar e no story só com o percurso.
2. **Mapa de ruas ou só o desenho, à escolha da pessoa** (botão "Mapa | Desenho", guardado no aparelho). Começa no mapa, como no Strava. Listas, mural e story usam o desenho.
3. **Não esconde** o começo e o fim do percurso.
4. **Sem aviso por voz.**

## 9. Fases

1. **Gravar e ver:** gravação com a tela apagada, resumo, histórico com o percurso, calorias e km.
2. **Compartilhar:** percurso na imagem para compartilhar. *(Mural e story já mostram o desenho do percurso desde a fase 1.)*
3. **Motivar:** recordes pessoais (5 km mais rápido, maior distância) e km da semana no Progresso.
