# App de teste no iPhone e no Android

O app nativo usa o **Capacitor**: as telas são as mesmas do site no ar
(dietaetreino.agenciapaulacavalcante.com.br). Tudo o que for publicado no site aparece no app sozinho.

**Só é preciso gerar o app de novo** quando mudar algo do celular, como ícone, permissões ou GPS. O aviso vem junto da mudança.

O que fica fora desta versão de teste:
- Lojas: o app não está na App Store nem no Google Play.
- Lembretes no iPhone: continuam só no app instalado pelo site. No Android chegam pelo app (veja a seção 4).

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

## 4. Lembretes no Android (Firebase, uma vez só)

### No Firebase
1. Entre em **console.firebase.google.com** com uma conta Google e clique em **Criar um projeto**. Nome: `Dieta e Treino`. O Google Analytics pode ficar desligado.
2. Na tela do projeto, clique no ícone do **Android**.
   - **Nome do pacote:** `br.com.agenciapaulacavalcante.dietaetreino` (igual, letra por letra).
   - Apelido: `Dieta & Treino`. O SHA-1 pode ficar em branco.
3. Clique em **Registrar app** e baixe o **google-services.json**. Pule os outros passos (já estão no projeto).
4. Coloque o arquivo em `frontend/android/app/google-services.json`.
5. Na engrenagem ⚙️ → **Configurações do projeto** → aba **Contas de serviço** → **Gerar nova chave privada**. Baixa outro arquivo JSON: essa é a chave do servidor. **Não mande por WhatsApp nem coloque no GitHub.**

### No servidor
1. Envie a chave do passo 5 para o servidor, fora da pasta pública, por exemplo `backend/storage/app/firebase.json`.
2. No `.env` do servidor: `FCM_CREDENTIALS=/caminho/completo/backend/storage/app/firebase.json`.
3. Rode `php artisan migrate` e `php artisan config:cache`.

### No celular
Gere o APK de novo (seção 3) e instale por cima. Em **Ajustes → Lembretes**, toque em **Ligar lembretes** e depois em testar.

---

## O que mudou no código

- `frontend/capacitor.config.ts`: nome, identificador e endereço do site.
- `frontend/ios` e `frontend/android`: projetos nativos com as permissões de câmera e fotos, ícone e tela de abertura.
- `frontend/scripts/app-icons.mjs`: gera o ícone e a tela de abertura a partir do desenho do tema Neutro.
- `frontend/src/lib/native.ts`: o que muda dentro do app:
  - sem o convite para instalar
  - sem o cache do site instalado
  - cor da barra de status de acordo com o tema
  - aviso em Lembretes (iPhone)
- `frontend/src/lib/push.ts`: no Android, lembretes pelo Firebase (`@capacitor/push-notifications`). Tocar na notificação abre a tela dela.
- `backend/app/Services/FcmSender.php`: envio pelo Firebase. Aparelhos Android ficam em `push_subscriptions` com `kind = fcm`.

## Próximo passo: GPS (estilo Strava)

Com o app funcionando no celular, entram a corrida, o pedal e a caminhada com:
- gravação com a tela apagada
- distância, ritmo e mapa do percurso

Para isso vai ser preciso gerar o app de novo, porque entram o plugin de localização e as permissões.
