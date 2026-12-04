# App de teste no iPhone e no Android

O app nativo usa o **Capacitor**: as telas são as mesmas do site no ar
(dietaetreino.agenciapaulacavalcante.com.br). Tudo o que for publicado no site aparece no app sozinho.

**Só é preciso gerar o app de novo** quando mudar algo do celular, como ícone, permissões ou GPS. O aviso vem junto da mudança.

O que fica fora desta versão de teste:
- Lojas: o app não está na App Store nem no Google Play.
- Lembretes: continuam só no app instalado pelo site.

---

## 1. Preparar o Mac (uma vez só)

Instale estes quatro programas:

1. **Xcode**: na App Store do Mac. É grande e demora. Abra uma vez e aceite o que ele pedir.
2. **Android Studio**: em developer.android.com/studio. Abra uma vez e siga a instalação padrão.
3. **Node.js 24 ou mais novo**: em nodejs.org.
4. **GitHub Desktop**: em desktop.github.com. Entre com a sua conta do GitHub e clone o repositório **dietaetreino**.

Depois, abra o **Terminal** e rode:

```bash
cd ~/Documents/GitHub/dietaetreino/frontend
npm install
```

> Se o GitHub Desktop salvou a pasta em outro lugar, troque o caminho no `cd`.

---

## 2. iPhone

### Primeira vez (com cabo)

1. No Terminal, rode: `npm run app:ios`. O Xcode abre o projeto.
2. No Xcode, entre em **Xcode → Settings → Accounts**, toque no **+** e entre com o seu **Apple ID**.
3. Na coluna da esquerda, clique em **App**. Depois, na aba **Signing & Capabilities**, em **Team**, escolha o seu nome (Personal Team).
   - Se aparecer erro no **Bundle Identifier**, acrescente algo no fim, por exemplo `br.com.agenciapaulacavalcante.dietaetreino.paula`.
4. Ligue o iPhone no Mac pelo cabo, desbloqueie o iPhone e toque em **Confiar**.
5. No iPhone, ative o Modo Desenvolvedor em **Ajustes → Privacidade e Segurança → Modo Desenvolvedor**. Ele só aparece depois de ligar no Xcode. O iPhone reinicia.
6. No alto do Xcode, escolha o seu iPhone e clique em **▶**.
7. Na primeira vez, o iPhone pode bloquear o app. Libere em **Ajustes → Geral → VPN e Gerenciamento de Dispositivos**: toque no seu Apple ID e em **Confiar**.

### Sem cabo, nas próximas vezes

No Xcode, entre em **Window → Devices and Simulators**, escolha o iPhone e marque **Connect via network**. Com o Mac e o iPhone na mesma rede Wi-Fi, o **▶** instala sem cabo.

### A cada 7 dias

Com a conta Apple grátis, o app para de abrir depois de 7 dias. Abra o Xcode e clique em **▶** de novo. Seus dados continuam, porque ficam no servidor.

---

## 3. Android (sem cabo)

1. No Terminal, rode: `npm run app:android`. O Android Studio abre o projeto. Espere a barra de baixo terminar de carregar na primeira vez.
2. Gere o arquivo do app em **Build → Generate App Bundles or APKs → Generate APKs**.
3. Quando terminar, clique em **locate** no aviso. O arquivo é o `app-debug.apk`.
4. Mande o arquivo para o celular Android pelo WhatsApp, por e-mail ou pelo Drive e toque nele.
5. O Android vai pedir para permitir a instalação vinda desse app. Permita e instale.

Para atualizar, gere de novo e instale por cima: os dados continuam.

---

## O que mudou no código

- `frontend/capacitor.config.ts`: nome, identificador e endereço do site.
- `frontend/ios` e `frontend/android`: projetos nativos com as permissões de câmera e fotos, ícone e tela de abertura.
- `frontend/scripts/app-icons.mjs`: gera o ícone e a tela de abertura a partir do desenho do tema Neutro.
- `frontend/src/lib/native.ts`: o que muda dentro do app:
  - sem o convite para instalar
  - sem o cache do site instalado
  - cor da barra de status de acordo com o tema
  - aviso em Lembretes

## Próximo passo: GPS (estilo Strava)

Com o app funcionando no celular, entram a corrida, o pedal e a caminhada com:
- gravação com a tela apagada
- distância, ritmo e mapa do percurso

Para isso vai ser preciso gerar o app de novo, porque entram o plugin de localização e as permissões.
