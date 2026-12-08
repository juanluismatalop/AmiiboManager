# Amiibo Manager

App de **Expo / React Native** para Android que permite explorar un catálogo de
amiibo y **escribir el amiibo elegido en una etiqueta NFC NTAG215**, re-cifrando
los datos para el UID real de la etiqueta.

> Estado: catálogo, interfaz y crypto completos y verificados contra los dumps de
> `data/`. La escritura NFC necesita un móvil Android con NFC y una NTAG215
> física; en este entorno no se ha podido probar con hardware real.

## Qué incluye

- **1.074 amiibo** generados desde `data/` (32 series), 747 de ellos con
  miniatura (733 imágenes únicas; incluye todas las cartas y figuras de Animal
  Crossing).
- Buscador + filtro por serie y ficha de detalle.
- Colección en memoria (se pierde al cerrar la app).
- Lectura de etiquetas: UID, modelo NTAG, capacidad, estado de bloqueo y si ya
  contiene un amiibo.
- Escritura con **re-cifrado por UID** (AES-128 + HMAC-SHA256), validada contra
  **1.048 dumps** con round-trip completo.
- Dos modos de escritura: **reescribible** y **bloqueada**.

## Requisitos

- Node.js 20+ y npm.
- Android con NFC.
- Etiquetas **NTAG215** (mejor originales; algunas imitaciones no aceptan la
  configuración de amiibo).
- Una **build nativa** con `expo-dev-client`. Expo Go no incluye el módulo NFC.

## Instalación y ejecución

```bash
npm install
npx expo run:android
```

Esto compila e instala la app en un dispositivo/emulador conectado por USB.
Requiere Android Studio y el SDK de Android. Para el emulador no sirve probar
NFC: usa un móvil real.

También puedes compilar en la nube con EAS:

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile development
```

Instala el APK resultante y arranca Metro con:

```bash
npx expo start --dev-client
```

Comprobaciones rápidas:

```bash
npx tsc --noEmit
npx expo lint
npx expo-doctor
```

## Cómo se usa

1. **Biblioteca** → busca o filtra, abre un amiibo y pulsa
   **“Escribir en etiqueta NFC”**.
2. La app cambia a **NFC Manager** con ese amiibo seleccionado.
3. Elige el modo de escritura y pulsa **“Acercar etiqueta y escribir”**.
4. Acerca la NTAG215 a la antena NFC del móvil y **no la muevas** hasta que
   termine la barra de progreso.
5. Al terminar verás el UID y si la etiqueta se pudo verificar.

## Modos de escritura (importante)

| Modo | Qué escribe | Se puede reescribir | Consolas |
| --- | --- | --- | --- |
| **Reescribible** | Páginas 3–129 (CC + datos). No toca la configuración ni bloquea. | Sí, cuando quieras | Normalmente **solo consolas modificadas** (parche `NFCheckRem`) o para pruebas |
| **Bloqueada** | Páginas 3–129 + configuración (130–134) + lock-bytes (página 2). | **No, nunca** | Consolas originales |

La realidad de una NTAG215 estándar: **una etiqueta bloqueada no se puede
volver a escribir**. Si tu objetivo es cambiar de amiibo en la misma etiqueta,
usa el modo **reescribible** y una consola modificada. Si quieres que funcione
en una consola original, tendrás que bloquear y aceptar **1 etiqueta = 1
amiibo**.

> Consejo: prueba primero el modo reescribible con una etiqueta. Cuando
> confirmes que tu consola/flujo funciona, usa el modo bloqueado solo si lo
> necesitas.

## Cómo funciona la escritura

- Los dumps de `data/` son de 540 bytes (páginas 0–134 de una NTAG215).
- La identidad del amiibo está cifrada e incluye el UID. Escribir el `.bin` tal
  cual solo sirve para la etiqueta original; por eso la app **descifra el dump,
  cambia el UID interno por el de tu etiqueta, recalcula los HMAC y vuelve a
  cifrar** antes de escribir.
- Solo se escriben las páginas de usuario (3–129) y, en modo bloqueado, la
  configuración y los lock-bytes. El UID físico de la etiqueta no se modifica.
- Los dumps de 572 bytes se normalizan a 540. Los 25 dumps de 2048 bytes
  (Kirby Air Riders) y `Pikmin Amiibo/Pikmin.bin` se marcan como **no
  escribibles** porque no superan la validación.

## Regenerar el catálogo

Las imágenes de Animal Crossing que faltan en `data/` se descargan de
[AmiiboAPI](https://github.com/N3evin/AmiiboAPI) emparejando cada dump por su
**ID de amiibo** (no por nombre, para no confundir cartas repetidas):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/fetch-ac-images.ps1
```

Este paso descifra cada `.bin` de `data/Animal Crossing Amiibo`, lee su ID y
guarda la imagen original en `data/Animal Crossing Amiibo/_images/` junto con el
mapa `data/ac-image-map.json`.

Después, el catálogo se genera desde `data/` (que está en `.gitignore` por
tamaño):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/generate-catalog.ps1
```

Genera:

- `src/data/catalog.ts` — 1.074 entradas con el dump en base64.
- `src/data/thumbs.ts` — mapa de miniaturas.
- `assets/amiibo-thumbs/*.png` — miniaturas de 160 px.

## Validar el crypto

```powershell
powershell -ExecutionPolicy Bypass -File scripts/validate-crypto.ps1
```

Resultado esperado: todos los dumps válidos descifran y se re-cifran con un UID
aleatorio; los 26 no válidos se listan como no escribibles.

## Estructura

```
App.tsx                      pestañas y estado global
src/data/catalog.ts          catálogo generado (dumps en base64)
src/data/keys.ts             key_retail.bin en base64
src/data/thumbs.ts           mapa de miniaturas
src/nfc/amiiboCrypto.ts      unpack / pack / rekeyForTag (port de amiitool)
src/nfc/base64.ts            base64 sin dependencias
src/nfc/nfcAmiibo.ts         lectura y escritura NTAG215
src/components/              tarjeta, arte y ficha de amiibo
src/screens/                 Inicio, Biblioteca, NFC Manager, Colección
scripts/                     generador de catálogo y validador de crypto
```

## Limitaciones conocidas

- La secuencia exacta del **modo bloqueado** sigue el orden de TagMo/amiitool
  (datos → PACK/PWD → lock estático → lock dinámico → configuración), pero **no
  se ha verificado en hardware** en este entorno. Si falla a mitad, la etiqueta
  puede quedar inservible.
- La colección no se persiste entre reinicios.
- Solo Android. iOS no permite este tipo de escritura NFC.
- Algunas etiquetas clonadas devuelven un `GET_VERSION` raro; si no se puede
  confirmar el modelo, la app continúa, pero no garantiza que sea NTAG215.
- Si mueves la etiqueta durante la escritura, el modo reescribible se puede
  reintentar; una escritura bloqueada interrumpida puede dejar la etiqueta
  bloqueada a medias.

## Aviso legal

Usa solo dumps que hayas obtenido de tus propios amiibo. `amiibo` y Nintendo son
marcas registradas de Nintendo. `src/data/keys.ts` contiene `key_retail.bin` y
`src/data/catalog.ts` contiene datos de los dumps: no publiques este proyecto
con esas claves/datos si no tienes derecho a hacerlo.
