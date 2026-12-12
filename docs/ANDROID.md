# Android

O jogo é uma aplicação web (Vite + Babylon.js) pensada para rodar no navegador do celular, como PWA,
ou empacotada como APK com [Capacitor](https://capacitorjs.com/).

## Jogar no navegador do celular
1. `npm run build` e hospede a pasta `dist/` (qualquer servidor estático; `base: './'` permite subpastas).
2. Abra no Chrome do Android em paisagem. "Adicionar à tela inicial" instala como PWA
   (`public/manifest.webmanifest`, orientação `landscape`).

## APK automático pelo GitHub (recomendado)
O workflow `.github/workflows/android.yml` compila o APK a cada push:
- **Qualquer branch**: aba *Actions* → execução "APK Android" → seção *Artifacts* → `laminas-de-kardavel-apk` (zip com o .apk).
- **main** ou execução manual (*Actions → APK Android → Run workflow*): o APK também vai para a release
  **apk-mais-recente** (aba *Releases*), com link direto para baixar no celular.

Para instalar: abra o .apk no celular e permita "instalar apps desconhecidos" para o navegador/gerenciador de arquivos.
O APK é de depuração (assinado com chave de debug); para publicar na Play Store será preciso uma chave de release.

## Gerar APK localmente (opcional)
Requer Android Studio (traz SDK e JDK 21) e Node 24+ (exigência do Capacitor 9).
```bash
npm ci
npm run android:sync   # build web + cap sync android
npm run android:open   # abre no Android Studio → Run ▶ ou Build → Build APK(s)
```
O projeto nativo está em `android/` (orientação `sensorLandscape` já configurada no AndroidManifest).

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
Não houve teste em aparelho Android real. Os testes de toque
foram feitos no Chromium com emulação de toque (844×390). Ver `docs/STATUS.md`.
