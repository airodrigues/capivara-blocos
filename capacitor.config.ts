import type { CapacitorConfig } from '@capacitor/cli';

/**
 * O app Android (npm run app / npm run app:apk): o jogo embutido de dist-app (npm run build:app), com o placar e a
 * medicao no servidor publicado. Ver docs/superpowers/specs/2026-11-24-app-android-design.md.
 * O appId nunca muda depois do primeiro envio a Play.
 */
const config: CapacitorConfig = {
  appId: 'br.com.maonarodaweb.capivarablocos',
  appName: 'Capivara',
  webDir: 'dist-app',
};

export default config;
