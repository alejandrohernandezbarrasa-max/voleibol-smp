# Resultados EC Madrid (iPhone + Android)

App hecha con Expo (React Native). Muestra **calendario, resultados y clasificación** de todas las ligas de los Juegos Deportivos de Escuelas Católicas de Madrid: baloncesto, fútbol sala y voleibol. Los datos se leen en directo de juegosdeportivos.ecmadrid.org.

## Qué hace

- **Competiciones**: eliges deporte, luego competición, categoría y grupo.
  - **Jornadas**: calendario y resultados jornada a jornada, con fecha, hora y campo. Al pulsar el campo se abre el mapa. En voleibol también salen los parciales.
  - **Clasificación**: posición, PJ, G, (E), P, diferencia y puntos.
- **Equipo**: todos sus partidos de la temporada (próximos y resultados con G/E/P en color) y su clasificación resaltada.
- **Mis equipos**: pulsa ★ en un equipo y aparecerá en la pantalla de inicio con su próximo partido y su último resultado. Los favoritos se guardan en el móvil.
- La temporada activa se detecta sola. Para actualizar, desliza hacia abajo en cualquier lista.

## 1. Probarla en tu móvil (10 minutos, gratis)

Necesitas Node.js 20 o superior en tu ordenador.

```bash
cd ecmadrid-app
npm install
npx expo install --fix      # alinea las versiones con el Expo SDK actual
npx expo start
```

Instala **Expo Go** en tu iPhone o Android y escanea el código QR que aparece. La app se abre al momento.

## 2. Publicarla en App Store y Google Play

1. Edita `app.json`: cambia `com.CAMBIAR.resultadosecmadrid` por un identificador tuyo (por ejemplo `com.tucolegio.resultadosecm`), tanto en `ios.bundleIdentifier` como en `android.package`.
2. Crea una cuenta gratis en https://expo.dev, ejecuta `npm i -g eas-cli` y después `eas login`.
3. Compila en la nube (no hace falta Mac):
   - Android: `npm run build:android` genera el `.aab` para Google Play.
   - iOS: `npm run build:ios`. EAS te pedirá entrar con tu Apple ID y creará los certificados.
4. Súbela con `npm run submit:android` / `npm run submit:ios`, o sube los archivos a mano desde Play Console / App Store Connect.

Cuentas que necesitas:
- **Apple Developer Program**: 99 USD al año.
- **Google Play Console**: 25 USD, pago único.

En las fichas de las tiendas te pedirán una política de privacidad (la app no recoge datos personales), capturas de pantalla y una descripción.

Para pasarla a otras personas sin publicarla: `eas build -p android --profile preview` genera un APK que se instala directamente en Android.

## Importante antes de publicar

- **Permiso de Escuelas Católicas Madrid**: la app usa los datos y escudos de su web, y el nombre "EC Madrid" es suyo. Apple y Google pueden rechazar apps que usan una marca ajena sin autorización. Lo mejor es pedir permiso por escrito a EC Madrid (91 328 80 07), o que la publiquen ellos o tu colegio.
- **API no oficial**: la app usa los mismos servicios internos que su web (`/api/...`, `/Calendarios/ObtenerDatosJornadaGrupo`, `/Clasificaciones/ObtenerClasificacionJornadaGrupo`). Si cambian la web, habrá que ajustar `src/api.js`.

## Estructura

```
App.js            navegación (pestañas Mis equipos / Competiciones, botón atrás)
src/api.js        acceso a los datos de EC Madrid + formateo de fechas y resultados
src/screens.js    pantallas: deportes, selector, grupo (jornadas/clasificación), equipo, favoritos
src/ui.js         colores y componentes (tarjeta de partido, filas, pestañas…)
src/storage.js    favoritos guardados en el móvil
```
