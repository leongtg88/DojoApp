# Iconos de la app (Android / iPhone) y refresco de sesión

Guía técnica del estado actual y de lo que falta para que Tosei Gusoku Dojo se instale
como app en Android e iPhone y para que la sesión no se cierre antes de tiempo.

Rutas relativas a `nextfrontend/`. Fecha: diciembre 2026.

## 0. Resumen

| Área | Estado | Dónde vive |
| --- | --- | --- |
| Manifest PWA (nombre, íconos, colores, standalone) | Implementado | `app/manifest.ts` |
| Íconos 192 / 512 / maskable / apple-touch | Implementado (generados) | `public/icons/*`, `app/icon.png` |
| Service worker (cache, push, badge) | Implementado | `public/sw.js` + `components/PwaRegister.tsx` |
| Instalación Android (banner nativo `beforeinstallprompt`) | Implementado | `components/InstallPrompt.tsx`, `lib/pwa.ts` |
| Instalación iPhone (Añadir a pantalla de inicio) | Parcial: hay instrucciones manuales, no aviso automático | `components/InstallPrompt.tsx` |
| Splash screens iOS | No implementado (opcional) | — |
| Sesión JWT 30 días deslizante | Implementado | `auth.ts`, `proxy.ts` |
| Renovación de sesión con la app abierta sin navegar | No implementado (mejora recomendada) | — |
| Puntos de descarga/instalación que se renderizan en la web | Implementado | `Navbar`, `InstallAppBand`, `Footer`, `InstallPrompt` |
| Acceso SUPERADMIN (cómo entra y a qué alcanza) | Implementado; solo se asigna por seed/DB | `prisma/seed.ts`, `lib/dashboard/scope.ts`, `RolePanels.ts` |

---

## 1. Ícono de la app en Android (PWA)

### 1.1 Qué usa Android para poner el ícono

Cuando Chrome instala una PWA en Android (WebAPK), todo sale del manifest enlazado desde
`app/layout.tsx` (`metadata.manifest = '/manifest.webmanifest'`):

- `name` / `short_name`: nombre bajo el ícono y en el cajón de apps.
- `icons`: mínimo 192×192 y 512×512 con `purpose: 'any'`.
- Un ícono `maskable` (512×512) para que Android lo recorte con la forma del launcher
  (círculo, cuadrado redondeado, etc.). El contenido debe caber en el círculo central del
  80 % del lienzo.
- `theme_color` (barra de estado) y `background_color` (pantalla de arranque / splash).
- `display: 'standalone'` y `start_url` / `scope` para abrir sin la barra del navegador.
- HTTPS y, en el sitio, un service worker con handler de `fetch` (Chrome lo exige para
  mostrar el prompt de instalación).

### 1.2 Estado actual

- **Manifest** (`app/manifest.ts` → `/manifest.webmanifest`):
  - `name: 'Tosei Gusoku Dojo'`, `short_name: 'Tosei Gusoku'`, `lang: 'es-DO'`.
  - `start_url: '/'`, `scope: '/'`, `display: 'standalone'`, `orientation: 'portrait'`.
  - `background_color: '#000000'`, `theme_color: '#000000'`.
  - Íconos: `/icons/icon-192.png` (`any`), `/icons/icon-512.png` (`any`),
    `/icons/icon-512-maskable.png` (`maskable`).
- **Archivos de íconos** (todos PNG opacos, fondo negro):

  | Archivo | Tamaño | Uso |
  | --- | --- | --- |
  | `public/icons/icon-192.png` | 192×192 | Manifest, notificaciones del SW |
  | `public/icons/icon-512.png` | 512×512 | Manifest |
  | `public/icons/icon-512-maskable.png` | 512×512 | Manifest `maskable` (logo al 62 %, dentro de la zona segura) |
  | `public/icons/apple-touch-icon.png` | 180×180 | iPhone (ver sección 2) |
  | `app/icon.png` | 192×192 | Favicon / pestaña del navegador |

- **Generación**: `pnpm icons` ejecuta `scripts/generate-icons.mjs`. Compone
  `public/assets/LogoCuadradoBlanco.svg` sobre negro para 192, 512, 180 y el maskable, y
  usa `public/assets/LogoSolo.svg` para `app/icon.png`.
- **Registro del service worker**: `components/PwaRegister.tsx` (montado en `app/layout.tsx`).
  Solo se registra en producción, sobre HTTPS y en la carga de la página. También pide
  `navigator.storage.persist()` para que iOS no evacúe cookies/caché de la PWA instalada.
- **Invitación a instalar**: `components/InstallPrompt.tsx` escucha `beforeinstallprompt`
  (Android/Chrome/Edge), muestra el banner una vez por sesión en `/` y `/inscripcion`, y
  ofrece el botón «Instalar app». El botón manual del navbar (`components/Navbar.tsx`), la
  banda de `components/InstallAppBand.tsx` (home) y el footer disparan
  `requestAppInstall()` de `lib/pwa.ts`.

### 1.3 Cómo cambiar el ícono

1. Reemplazar el SVG fuente (`public/assets/LogoCuadradoBlanco.svg` para la app,
   `public/assets/LogoSolo.svg` para el favicon).
2. Ejecutar `pnpm icons`.
3. Verificar que sigan siendo opacos (sin transparencia) y con el tamaño correcto:

   ```bash
   node -e "const s=require('sharp');(async()=>{for(const f of ['public/icons/icon-192.png','public/icons/icon-512.png','public/icons/icon-512-maskable.png','public/icons/apple-touch-icon.png'])console.log(f,(await s(f).metadata()).width,(await s(f).stats()).isOpaque)})()"
   ```

4. Para el maskable: el logo debe ocupar como máximo ~62–70 % del ancho y quedar centrado.
   El script ya lo hace con `emblemSize = 0.62 × 512`.
5. Subir la versión del caché del SW (`CACHE = 'tosei-gusoku-vN'` en `public/sw.js`) si se
   cambia algún archivo precargado (`/icons/icon-192.png` está en `PRECACHE_URLS`).
6. En Android, el WebAPK instalado cachea íconos: para ver el cambio hay que desinstalar y
   volver a instalar, o esperar a que Chrome actualice el WebAPK con el nuevo manifest.

### 1.4 Mejoras recomendadas para el manifest (pendientes)

No bloquean la instalación, pero conviene añadirlas en `app/manifest.ts`:

- `id: '/'` — identifica la app de forma estable (si no, se usa `start_url`). Necesario si
  algún día cambia `start_url`.
- `dir: 'ltr'`.
- `shortcuts` (pulsación larga sobre el ícono): por ejemplo `/dashboard` («Mi panel») y
  `/inscripcion` («Inscripción»).
- `screenshots` (formato `narrow` y `wide`) — mejora el diálogo de instalación en Chrome.
- Revisar `orientation: 'portrait'`: en tablets fuerza vertical; si se quiere permitir
  horizontal, usar `'any'` o quitar la propiedad.

### 1.5 Verificación en Android

1. `pnpm build && pnpm start` (o un preview HTTPS) y abrir en Chrome Android.
2. Chrome de escritorio con el dispositivo conectado: `chrome://inspect` → DevTools →
   **Application → Manifest**: sin errores, íconos cargando, `display: standalone`.
3. **Application → Service Workers**: `sw.js` activado y controlando la página.
4. Menú de Chrome → «Instalar app» (o el banner de la web). Debe aparecer el ícono
   «Tosei Gusoku» en la pantalla de inicio y en el cajón de apps.
5. Al abrirla: sin barra de direcciones, splash negro con el ícono, barra de estado negra.
6. Revisar que el ícono maskable no se vea cortado con la forma del launcher.

---

## 2. iPhone: añadir a pantalla de inicio y abrir como app

### 2.1 Qué permite iOS (y qué no)

- **No existe instalación programática en iOS.** Safari no dispara
  `beforeinstallprompt`; la única vía es que el usuario toque **Compartir → Añadir a
  pantalla de inicio**. No hay API web para forzarlo.
- Tampoco se puede hacer que una web sea el «navegador predeterminado» de iOS: el
  navegador predeterminado es una app instalada que se elige en Ajustes. Lo que sí se
  consigue es que el ícono de la web en la pantalla de inicio **abra como app web**
  (ventana propia, sin la interfaz de Safari). A eso se refiere esta guía con «como
  predeterminado».
- **iOS 26 / iPadOS 26**: por defecto *toda* web añadida a la pantalla de inicio abre como
  app web; el usuario puede desactivar «Abrir como app web» en el diálogo para guardarla
  como marcador normal. El manifest sigue aportando nombre, ícono, color de tema, etc.
- **iOS 16.4 – 18**: abre como app web si el manifest tiene `display: standalone`
  (o `fullscreen`) o si está el meta `apple-mobile-web-app-capable`. Este proyecto cumple
  ambas cosas.
- **Navegadores de terceros** (Chrome, Edge, Firefox en iOS 16.4+) también ofrecen
  «Añadir a pantalla de inicio» desde su hoja de compartir, aunque Safari es la ruta
  documentada por Apple.
- En iOS el ícono de la pantalla de inicio lo toma de `apple-touch-icon` (180×180, sin
  transparencia). Si no existe, genera una captura de la página.
- Las notificaciones push web en iOS solo funcionan en la app instalada (iOS 16.4+) y
  tras un gesto del usuario; el proyecto ya tiene `web-push` + `/api/push/*`.

### 2.2 Piezas actuales en el proyecto

En `app/layout.tsx`:

- `icons.apple = [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }]`
  → Next emite `<link rel="apple-touch-icon" ...>`.
- `appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Tosei Gusoku' }`
  → Next emite `apple-mobile-web-app-capable=yes`,
  `apple-mobile-web-app-status-bar-style=black-translucent` y
  `apple-mobile-web-app-title=Tosei Gusoku`.
- `manifest: '/manifest.webmanifest'` → Safari lo lee para nombre, colores e íconos.
- `viewport: { themeColor: '#000000', viewportFit: 'cover', ... }`.
- El service worker se registra igual que en Android (`PwaRegister`).

Instrucciones al usuario:

- `components/InstallPrompt.tsx` detecta iOS (`isIos()`: iPhone/iPad/iPod o MacIntel con
  táctil) y, cuando se pulse un botón de instalar (`requestAppInstall()`), muestra el texto:
  «En iPhone: toca el botón Compartir y elige Añadir a pantalla de inicio».
- `components/InstallAppBand.tsx` (home) ya incluye la pista:
  «En iPhone: Compartir → Añadir a pantalla de inicio».
- En iOS el banner **no** aparece solo: `beforeinstallprompt` no existe allí, y el aviso
  automático solo se dispara con ese evento.

### 2.3 Flujo para el usuario (texto para soporte/guía)

iOS 26:
1. Abrir `https://toseigusoku.com` en Safari.
2. Tocar el botón **Compartir** (o los tres puntos junto a la barra de direcciones → Compartir).
3. **Añadir a pantalla de inicio**.
4. Dejar **Abrir como app web** activado y pulsar **Añadir**.

iOS 16.4 – 18:
1. Abrir la web en Safari.
2. **Compartir → Añadir a pantalla de inicio → Añadir**.

Si no aparece «Añadir a pantalla de inicio»: deslizar hasta el final de la hoja de
compartir → **Editar acciones** y reactivarlo.

### 2.4 Huecos y mejoras (pendientes)

1. **Aviso automático en iOS**: hoy las instrucciones solo salen si el usuario pulsa un
   botón de instalar. Se puede mostrar el banner una vez por sesión en `/` e
   `/inscripcion` cuando `isIos() && !isAppInstalled()`, reutilizando el mismo bloque de
   texto que ya existe en `InstallPrompt` (sin tocar el camino de Android).
2. **Splash screens iOS** (opcional): iOS muestra una pantalla negra con el ícono por
   defecto. Para splash por dispositivo se añade `startupImage` a `appleWebApp` en
   `app/layout.tsx`:

   ```ts
   appleWebApp: {
     capable: true,
     statusBarStyle: 'black-translucent',
     title: 'Tosei Gusoku',
     startupImage: [
       {
         url: '/splash/iphone-393x852@3x.png',
         media: '(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3)',
       },
       // ... una entrada por tamaño de dispositivo vigente
     ],
   },
   ```

   Requiere generar un PNG por resolución (fondo negro + logo centrado). Mantener la
   lista al día con cada iPhone nuevo; es cosmético.
3. **Zona segura superior**: con `statusBarStyle: 'black-translucent'` y
   `viewportFit: 'cover'`, el contenido puede quedar bajo la barra de estado/notch en
   standalone. Hay `env(safe-area-inset-bottom)` en la navegación inferior, pero no
   `env(safe-area-inset-top)` en los layouts. Revisar en iPhone real; si se solapa, añadir
   `padding-top: env(safe-area-inset-top)` al contenedor superior o cambiar a
   `statusBarStyle: 'black'`.
4. **`start_url` y sesión**: `start_url: '/'` abre la home; si se quiere que la app
   instalada abra directo el panel cuando haya sesión, dejar `/` (que redirige según
   sesión) o crear una ruta dedicada. No cambiar `start_url` sin añadir `id` al manifest.

### 2.5 Verificación en iPhone

1. Abrir la web en Safari (HTTPS, producción; en dev `PwaRegister` no registra el SW).
2. Compartir → Añadir a pantalla de inicio: el diálogo debe mostrar el logo (no una
   captura), el nombre «Tosei Gusoku Dojo» y el interruptor «Abrir como app web» (iOS 26).
3. Al abrir el ícono: sin barra de Safari, título «Tosei Gusoku» en el task switcher.
4. Revisar que el contenido no quede debajo del notch/barra de estado.
5. Opcional: `/icons/apple-touch-icon.png` debe responder 200 y ser 180×180 opaco.
6. Push: solo tras instalar y aceptar el permiso desde un gesto del usuario.

### 2.6 Cómo se renderiza la descarga/instalación en la web

No hay APK ni IPA para descargar: «Descargar la app» es instalar la PWA desde el
navegador. La interfaz que ofrece la instalación son estos puntos, todos condicionados a
`!isAppInstalled()`:

| Dónde se renderiza | Archivo | Cuándo se ve | Qué hace al pulsar |
| --- | --- | --- | --- |
| Icono de teléfono en la barra superior (escritorio ≥ 1200 px) | `components/Navbar.tsx` | Público, si no está instalada | `requestAppInstall()` |
| Opción «Instalar la App» en el drawer móvil | `components/Navbar.tsx` | Público, menú hamburguesa, si no está instalada | `requestAppInstall()` y cierra el menú |
| Banda «Instala la app en tu teléfono» | `components/InstallAppBand.tsx`, montada en `components/HomeView.tsx` | Home, si no está instalada | `requestAppInstall()` (incluye la pista de iPhone: «Compartir → Añadir a pantalla de inicio») |
| Enlace «Descargar la App» | `components/Footer.tsx` | Footer público (salvo `/asistente`), si no está instalada | `requestAppInstall()` |
| Banner inferior «Instala la app de Tosei Gusoku Dojo» | `components/InstallPrompt.tsx` | Solo en `/` e `/inscripcion`; ver reglas abajo | En Android: `deferred.prompt()`. En iOS: muestra las instrucciones de Compartir |

Reglas de renderizado:

- **Dónde aparece el chrome público**: `components/AppChrome.tsx` monta Navbar, Footer e
  `InstallPrompt` solo cuando la ruta no empieza por `/dashboard` ni es de auth
  (`/login`, `/registro*`). Dentro del dashboard no hay botón de instalación.
- **Detección de instalada** (`lib/pwa.ts`): `isStandalone()` (media query
  `display-mode: standalone` o `navigator.standalone`) o la marca
  `localStorage['tosei:pwa-installed'] = '1'` que se escribe al aceptar en Android, al
  dispararse `appinstalled` o al pulsar el botón en iOS. `useIsInstalledPwa()` escucha
  cambios de `display-mode` y `appinstalled`, así que los botones desaparecen en caliente.
- **Banner automático** (`InstallPrompt`): se muestra una vez por sesión
  (`sessionStorage['tosei:install-prompt-seen-session']`) cuando el navegador dispara
  `beforeinstallprompt` (Chrome/Edge en Android y escritorio). La «X» lo descarta de forma
  permanente (`localStorage['tosei:install-prompt-dismissed'] = '1'`).
- **Pulsación manual**: cualquier botón llama a `requestAppInstall()`, que emite el evento
  `tosei:request-install`; `InstallPrompt` lo escucha y muestra el banner si hay un
  `beforeinstallprompt` diferido **o** si es iOS. En un Android donde el navegador aún no
  ha disparado `beforeinstallprompt`, la pulsación no abre nada (no hay prompt nativo que
  mostrar); el banner aparece cuando el navegador lo emita.
- **iOS**: nunca hay `beforeinstallprompt`; el botón manual abre el banner con el texto
  «En iPhone: toca el botón Compartir y elige Añadir a pantalla de inicio».
- **Android**: al aceptar el diálogo nativo, `userChoice.outcome === 'accepted'` marca la
  app como instalada. Si se cancela, el banner se oculta pero no se marca como descartado.

Flujo completo para el usuario:

1. Entra a `https://toseigusoku.com` (o `/inscripcion`) desde el móvil.
2. Pulsa cualquiera de los puntos de la tabla (o espera el banner en Android).
3. Android: acepta «Instalar app». iPhone: Compartir → Añadir a pantalla de inicio.
4. Abre el ícono «Tosei Gusoku» en la pantalla de inicio: arranca en modo standalone.

---

## 3. Refresco del token / duración de la sesión

### 3.1 Cómo funciona hoy

- Estrategia **JWT** de NextAuth v5 (`next-auth@5.0.0-beta.32`, `@auth/core@0.41.3`) en
  `auth.ts`: `session: { strategy: 'jwt', maxAge: 60 * 60 * 24 * 30 }` → **30 días**.
- La cookie de sesión (`authjs.session-token` en local; `__Secure-authjs.session-token`
  en HTTPS) es un JWE cifrado y firmado con `AUTH_SECRET` (A256CBC-HS512). No es un JWT
  legible por el cliente. **No hay refresh token**: el provider es `credentials`
  (correo/contraseña) y `webauthn` (huella/Face ID). «Refrescar el token» aquí significa
  **reemitir la cookie de sesión** con una expiración nueva.
- En `auth.ts` las cookies `sessionToken`, `csrfToken` y `callbackUrl` se declaran con
  `httpOnly`, `sameSite: 'lax'`, `secure` en producción y `maxAge` de 30 días (persistentes,
  a propósito: en la PWA de iOS las cookies de sesión sin `maxAge` se pierden al cerrar).
- Callback `jwt`:
  - Al iniciar sesión guarda `id`, `roles`, `sessionVersion`, `sessionVerifiedAt`.
  - En peticiones posteriores, como máximo **una vez por hora**
    (`SESSION_VERIFY_INTERVAL_MS = 3 600 000`) consulta la DB y compara
    `sessionVersion`. Si el usuario ya no existe o la versión cambió, devuelve `null` y
    la sesión se invalida (se borra la cookie). Si la DB falla de forma transitoria, se
    conserva la sesión.
- Callback `session`: expone `user.id` y `user.roles`.

### 3.2 Dónde se renueva realmente (importante)

Auth.js renueva la sesión **cada vez que se ejecuta la acción `session`** (por ejemplo
`GET /api/auth/session`): vuelve a firmar el JWT con `exp = ahora + maxAge` y envía
`Set-Cookie` con la nueva expiración. Es una ventana **deslizante**: cada renovación
reinicia los 30 días.

En este proyecto la renovación ocurre en `proxy.ts` (el middleware de Next 16):

- El matcher cubre `/dashboard/:path*`, `/admin/:path*`, `/estudiante/:path*`,
  `/instructor/:path*`, `/ajustes`.
- `auth()` de NextAuth envuelve la petición, ejecuta la acción `session` y
  (`handleAuth` en `next-auth/lib/index.js`) **reenvía al navegador las cookies
  `Set-Cookie` de esa respuesta**. Es decir: cada navegación a una ruta protegida
  reinicia los 30 días.

Matices que conviene tener presentes:

- El `await auth()` del layout del dashboard (`app/(dashboard)/layout.tsx`) también
  valida la sesión, pero el camino de React Server Components **no** reenvía `Set-Cookie`;
  la renovación efectiva la aporta el middleware, no el layout.
- Las rutas de API (`/api/dashboard/*`) llaman a `auth()` sin pasar por el middleware:
  no renuevan la cookie (tampoco hace falta si hay navegación de páginas).
- Las páginas públicas (`/`, `/blog`, `/inscripcion`, `/login`, …) no están en el matcher:
  visitarlas no renueva la sesión.
- No hay `SessionProvider` / `useSession`: el cliente no consulta `/api/auth/session`
  periódicamente. Si la PWA queda abierta días en una misma pantalla sin navegar (o en
  segundo plano), nadie renueva la cookie.

### 3.3 Cuándo se invalida la sesión

- **Inactividad total de 30 días** sin navegar por una ruta protegida (o 30 días desde el
  login si nunca se entra al dashboard).
- **Cambio/restablecimiento de contraseña**: `app/api/auth/reset-password/route.ts`
  incrementa `sessionVersion`; en la siguiente verificación (≤ 1 hora) todas las sesiones
  del usuario se invalidan.
- Usuario eliminado de la DB (misma verificación horaria).
- Rotación de `AUTH_SECRET`: invalida todas las sesiones de golpe.
- Borrado de cookies/datos del sitio por el usuario, o navegador que descarta
  almacenamiento (mitigado en iOS con cookies persistentes y `storage.persist()`).

### 3.4 Por qué puede parecer que «se cierra tan rápido»

1. El usuario solo navega por la web pública o la app instalada se queda abierta sin
   navegar: no hay renovación y a los 30 días del último login/navegación protegida expira.
2. Un restablecimiento de contraseña cierra todas las sesiones (comportamiento deseado).
3. En iOS, si la PWA no está instalada en la pantalla de inicio, Safari puede evacuar
   almacenamiento; por eso `PwaRegister` pide `storage.persist()` y las cookies son
   persistentes. En desarrollo (`NODE_ENV !== 'production'`) no se registra el SW.
4. En local sobre HTTP la cookie no es `secure`; en producción sí. No mezclar orígenes
   (`www.` vs sin `www.`, http vs https): cada origen tiene su propia cookie.

### 3.5 Mejoras propuestas (pendientes)

#### A. Renovación explícita mientras la app está abierta (recomendada)

Un componente cliente montado solo dentro del dashboard (`DashboardShell`) que haga
`fetch('/api/auth/session')` como máximo una vez al día y al volver a primer plano. Esa
llamada pasa por Auth.js, reemite el JWT/cookie y reinicia los 30 días. No envía datos
sensibles: la respuesta es `{ user, expires }` o `null`, y solo funciona con la cookie
`httpOnly` de la sesión.

```tsx
// components/dashboard/shell/SessionKeepAlive.tsx
'use client'

import { useEffect } from 'react'

const PING_EVERY_MS = 24 * 60 * 60 * 1000 // 1 día
const LAST_PING_KEY = 'tosei:session-ping-at'

function maybePing() {
  try {
    const last = Number(localStorage.getItem(LAST_PING_KEY) ?? 0)
    if (Date.now() - last < PING_EVERY_MS) return
  } catch {
    // sin storage: se hace el ping igualmente
  }
  void fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' })
    .then(() => {
      try {
        localStorage.setItem(LAST_PING_KEY, String(Date.now()))
      } catch {
        // sin storage
      }
    })
    .catch(() => {})
}

export function SessionKeepAlive() {
  useEffect(() => {
    maybePing()
    const onVisible = () => {
      if (document.visibilityState === 'visible') maybePing()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onVisible)
    }
  }, [])

  return null
}
```

Montarlo en `components/dashboard/shell/DashboardShell.tsx` (junto a `UpdatePrompt`).
Con esto, una PWA abierta en segundo plano que se retoma al día 29 renueva al instante;
una que se retoma después de 30 días ya no puede (la cookie expiró y hay que iniciar
sesión).

#### B. Alargar la ventana deslizante (opcional, decisión de producto)

Subir `maxAge` a 90 días (o 180) en `auth.ts`. Hay que cambiarlo **en los cuatro sitios**
para que no queden desincronizados: `session.maxAge` y los `maxAge` de `cookies.sessionToken`,
`cookies.csrfToken` y `cookies.callbackUrl` (Auth.js toma el `maxAge` de sesión para la
expiración del JWT y del `Set-Cookie`; las opciones de cookie son el respaldo/atributos).
Mejor centralizarlo:

```ts
// lib/auth/session-policy.ts
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 90 // 90 días
export const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_SECONDS * 1000
export const SESSION_VERIFY_INTERVAL_MS = 60 * 60 * 1000
```

y usar `SESSION_MAX_AGE_SECONDS` en `auth.ts`. La cookie sigue siendo `httpOnly` +
`secure` + `sameSite=lax`; el `sessionVersion` sigue invalidando todas las sesiones en
≤ 1 hora tras un cambio de contraseña.

#### C. Límite absoluto de sesión (opcional, seguridad)

Si se alarga la ventana deslizante, conviene un tope duro para que una cookie robada no
sea válida indefinidamente:

```ts
// en el callback jwt
if (user) {
  // ...
  token.sessionStartedAt = Date.now()
} else if (token.id) {
  const startedAt = (token.sessionStartedAt as number | undefined) ?? Date.now()
  if (Date.now() - startedAt > 180 * 24 * 60 * 60 * 1000) return null // 180 días máximo
  // ...resto de la lógica actual
}
```

#### D. Lo que no hace falta

- No hay que implementar un endpoint `/api/auth/refresh` propio: `GET /api/auth/session`
  ya reemite la cookie. Un endpoint propio que llame a `auth()` desde un route handler a
  través de `auth()` sin argumentos **no** reenvía `Set-Cookie`; si se quiere uno, debe
  reenviar las cabeceras `Set-Cookie` de la respuesta de Auth.js, que es justo lo que ya
  ocurre con el handler oficial.
- No aplica `session.updateAge`: solo se usa con estrategia `database`.

### 3.6 Verificación del refresco

1. **Caducidad de la cookie**: iniciar sesión, abrir DevTools → Application → Cookies →
   `authjs.session-token` (o `__Secure-authjs.session-token`). Anotar `Expires`.
   Navegar a `/dashboard`: la fecha debe correrse a «ahora + 30 días».
2. **Con `curl`** (con la cookie copiada del navegador):

   ```bash
   curl -i -H "Cookie: authjs.session-token=<valor>" https://toseigusoku.com/dashboard | grep -i "set-cookie"
   ```

   Debe aparecer un `Set-Cookie` de sesión con `Max-Age`/`Expires` nuevos. En
   `/` (pública) no debería aparecer.
3. **Invalidez por contraseña**: restablecer la contraseña de un usuario de prueba y
   comprobar que su sesión anterior es rechazada en la siguiente verificación horaria
   (o forzando la espera). El test de integración de recuperación está en
   `tests/integration/auth-recovery.test.ts`.
4. **Keepalive** (si se implementa): con sesión iniciada, borrar
   `localStorage['tosei:session-ping-at']`, recargar el dashboard y ver en la pestaña
   Network la petición `GET /api/auth/session` con respuesta 200 y `Set-Cookie`.
5. `pnpm lint && pnpm typecheck && pnpm test` antes de cerrar el cambio.

---

## 4. Acceso del SUPERADMIN (cómo entra y hasta dónde alcanza)

### 4.1 Qué es y cómo se asigna

- `SUPERADMIN` es un valor del enum `Role` de Prisma (`prisma/schema.prisma`), guardado en
  `User.roles` (`Role[]`). El resto de roles son `STUDENT`, `GUARDIAN`, `INSTRUCTOR` y
  `SCHOOL_ADMIN`.
- **No existe UI ni API que otorgue `SUPERADMIN`.** Las invitaciones crean `STUDENT` y
  añaden `GUARDIAN`; el alta de instructores añade/quita `INSTRUCTOR`. La única fuente
  en el repo es el seed: `prisma/seed.ts` crea la cuenta owner
  `sensei@toseigusoku.com` con `roles: [SUPERADMIN, SCHOOL_ADMIN, INSTRUCTOR, STUDENT]`,
  `schoolId` y `branchId`, y contraseña tomada de `SEED_OWNER_PASSWORD` (nunca hardcodeada).
  Para dar o quitar `SUPERADMIN` a otra cuenta hay que hacerlo en la base de datos.

### 4.2 Cómo inicia sesión

- Entra por `/login` como cualquier usuario: contraseña (`authorizeCredentials`) o
  WebAuthn (huella/Face ID). Aplica el límite de intentos (60 por IP / 15 min y 5 fallos
  por correo / 15 min), exige `emailVerified` y pasa el mismo gate
  `userHasDashboardAccess`: al tener un rol distinto de `STUDENT`, siempre pasa (no
  necesita expediente de inscripción).
- Los `roles` se copian al JWT en el callback `jwt` **en el momento del login**. No se
  releen de la DB en cada petición (el chequeo horario solo compara `sessionVersion`).
- Al entrar, el formulario redirige a `/dashboard` (`app/dashboard/page.tsx`), que usa
  `getRolePanelOptions(roles)` (`components/dashboard/shell/RolePanels.ts`):
  - Con solo `SUPERADMIN` hay una opción (Administración) y redirige directo a
    `/dashboard/admin`.
  - La cuenta owner del seed tiene 4 roles, así que ve el selector `RolePicker` con
    «Portal del estudiante», «Panel de instructor» y «Administración del dojo».
  - `STUDENT`/`GUARDIAN` dan el portal del estudiante; `INSTRUCTOR`, el panel de
    instructor. `SUPERADMIN` por sí solo **no** da acceso a esos dos paneles: hacen falta
    esos roles.
- En el panel admin, `RoleNavigation.tsx` le muestra las mismas cinco secciones que a
  `SCHOOL_ADMIN` (`Hoy`, `Alumnos`, `Operación`, `Configuración`, `Comunicación`) más
  «Seguridad» (`/dashboard/ajustes`). `DashboardShell` resuelve el rol activo como
  `SUPERADMIN` cuando la ruta es de administración y el usuario lo tiene.

### 4.3 Alcance de sus permisos

- **Guarda de páginas**: cada página de administración comprueba
  `hasAnyRole(session.user, ['SCHOOL_ADMIN', 'SUPERADMIN'])` (y las de estudiante o
  instructor, sus roles respectivos). `proxy.ts` solo exige sesión válida, no rol; si no
  hay rol, la página redirige a `/no-autorizado`.
- **Guarda de API**: las rutas `/api/dashboard/admin/*` obtienen el alcance con
  `getAdminScope(userId)` (`lib/dashboard/scope.ts`):
  - Devuelve `null` si el usuario no es `SCHOOL_ADMIN` ni `SUPERADMIN` → 403.
  - Un `SCHOOL_ADMIN` puro necesita `schoolId`; el `SUPERADMIN` está exento.
  - `scopeSchoolFilter(scope)` devuelve `{}` para `SUPERADMIN` (todas las escuelas) y
    `{ schoolId }` para el admin de escuela. Lo mismo hacen los `scope.isSuperAdmin ? {} : …`
    repartidos por las rutas admin (alumnos, clases, asistencia, planes, grados, reviews,
    exámenes, festivos, sucursales, etc.): el superadmin ve y edita datos de todas las
    escuelas.
- **Comportamientos propios del SUPERADMIN**:
  - En «Grados y katas» la UI solo le muestra el reordenado (`canReorder` en
    `app/(dashboard)/admin/grados-y-katas/page.tsx`).
  - Los grados que crea o edita quedan con `schoolId: null` (plantillas globales); un
    `SCHOOL_ADMIN` los crea con el `schoolId` de su escuela.
  - El calendario admin se carga sin filtro de escuela (`getAdminCalendar(null)`).
  - En la política de ausencias puede elegir cualquier escuela.
  - Las notificaciones de nuevas reviews se envían a todos los `SUPERADMIN` y a los
    `SCHOOL_ADMIN` de la escuela implicada (`lib/notifications/create.ts`).
- **Matiz**: el reordenado y la aplicación de currículo por API
  (`belt-ranks/reorder`, `belt-ranks/apply-curriculum`) aceptan a un `SCHOOL_ADMIN` sobre
  sus propios grados; la restricción a solo `SUPERADMIN` existe hoy solo en la UI (ver
  `docs/revision-dashboards.md`, pregunta abierta 2). Si la regla de negocio es que solo el
  superadmin reordene, falta el gate `scope.isSuperAdmin` en esas rutas.

### 4.4 Cómo acotar el acceso del SUPERADMIN

- **Reservarlo a la cuenta owner.** Para la operación diaria crear cuentas
  `SCHOOL_ADMIN` con su `schoolId`: quedan limitadas a su escuela por `getAdminScope`.
  El `SUPERADMIN` solo debería usarse para plantillas globales y gestión entre escuelas.
- **Quitar el rol no cierra la sesión activa.** Como los roles viven en el JWT hasta el
  siguiente login, si se elimina `SUPERADMIN` de `User.roles` la sesión abierta sigue
  actuando como superadmin hasta que la cookie expire (hasta 30 días, y se renueva con
  cada navegación). Para revocarlo de inmediato: quitar el rol **y** incrementar
  `sessionVersion` (o restablecer la contraseña, que es lo que ya hace
  `app/api/auth/reset-password/route.ts`) para que la verificación horaria invalide la
  sesión; o borrar la cookie en el dispositivo.
- **Proteger la cuenta owner**: contraseña fuerte y única guardada fuera del repo,
  activar WebAuthn (huella/Face ID) en `/dashboard/ajustes`, no compartir la cuenta y no
  reutilizar `SEED_OWNER_PASSWORD` en otros entornos.
- El superadmin instala y usa la app igual que cualquier usuario: la PWA no cambia el
  modelo de permisos; la sesión y su refresco funcionan igual que en la sección 3.

---

## 5. Orden sugerido de implementación

1. `id: '/'` en `app/manifest.ts` (bajo riesgo, inmediato).
2. Aviso automático de instalación en iOS una vez por sesión (reutiliza el texto actual).
3. `SessionKeepAlive` + constantes de sesión centralizadas (`session-policy.ts`).
4. Revisar en iPhone real la zona segura superior en standalone; ajustar `safe-area-inset-top`
   o `statusBarStyle`.
5. Opcional: splash screens iOS, `shortcuts`/`screenshots` del manifest, subir `maxAge` a
   90 días con límite absoluto, tope absoluto de sesión.
