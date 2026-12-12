# Android

O jogo é uma aplicação web (Vite + Babylon.js) pensada para rodar no navegador do celular, como PWA,
ou empacotada como APK com [Capacitor](https://capacitorjs.com/).

## Jogar no navegador do celular
1. `npm run build` e hospede a pasta `dist/` (qualquer servidor estático; `base: './'` permite subpastas).
2. Abra no Chrome do Android em paisagem. "Adicionar à tela inicial" instala como PWA
   (`public/manifest.webmanifest`, orientação `landscape`).

## Gerar APK com Capacitor (não executado neste ambiente: requer Android SDK/Android Studio)
```bash
npm i @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android        # usa capacitor.config.json (appId com.kardavel.laminas, webDir dist)
npx cap sync android
npx cap open android       # compilar/assinar no Android Studio
```
Recomendado no `AndroidManifest.xml` gerado: `android:screenOrientation="sensorLandscape"` e
`android:hardwareAccelerated="true"` na Activity.

## Controles touch
- Metade esquerda da tela: joystick dinâmico (aparece onde o dedo toca).
- Direita: Atacar, Pular, Defender, 4 habilidades, definitiva; poção e interagir acima.
- Gamepad Bluetooth funciona (mapeamento padrão).

## Comportamento no Android
- Ao ir para segundo plano o jogo salva e abre a pausa.
- Se o sistema descartar o contexto WebGL, o jogo salva, pausa e retoma quando a Babylon restaura o contexto.
- Resolução adaptativa: cai até 55% quando o FPS fica abaixo de ~45 e volta sozinha (indicador em Configurações → FPS).
- Qualidade (Baixa/Média/Alta) em Configurações. Baixa: sem antialiasing, resolução 1×, ~40% das partículas da Média. Média: até 1,5× de densidade de pixels. Alta: até 2×, sombras, luzes pontuais e brilho (glow).

## Não testado
Não houve teste em aparelho Android real nem geração de APK neste ambiente. Os testes de toque
foram feitos no Chromium com emulação de toque (844×390). Ver `docs/STATUS.md`.
