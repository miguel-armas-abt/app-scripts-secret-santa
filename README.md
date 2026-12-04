# Entre nosotros · Nuestro amigo secreto

MVP web mobile-first para grupos de amigos y familia. Google Apps Script + TypeScript + esbuild + clasp. Sin cuentas para invitados, sin roles, sin servidor externo.

## Configuración inicial (Windows / PowerShell)

1. Instala Node.js LTS, habilita [Apps Script API](https://script.google.com/home/usersettings) e inicia sesión con la cuenta propietaria del proyecto.
2. Desde la raíz del ZIP ejecuta:

```powershell
npm install
npx clasp login --no-localhost
npm run build
```

3. Crea un proyecto **independiente**, no asociado a la hoja de gastos. Puedes hacerlo en https://script.google.com/home (Nuevo proyecto) y copiar su ID en Configuración del proyecto. Crea `.clasp.json` en la raíz:

```json
{"scriptId":"TU_NUEVO_SCRIPT_ID","rootDir":"dist"}
```

Alternativamente usa `npx clasp create --title "Entre nosotros" --type standalone --rootDir dist` (ver `npx clasp create --help` si cambia la versión). Comprueba que `.clasp.json` apunta a `dist` y a tu proyecto NUEVO.

4. Ejecuta `npm run push`. Abre el nuevo proyecto en Apps Script, selecciona `setup_` en el selector de funciones y ejecútala como propietario. Autoriza Sheets y Drive. Se crean una hoja de datos privada, una carpeta privada de fotos y las propiedades `ADMIN_KEY`, `STORE_ID`, `PHOTO_FOLDER`. Copia la ADMIN_KEY desde el registro de ejecución o las propiedades del script. No compartas esa clave. No publiques las otras propiedades. La configuración es idempotente.
5. En el editor: **Implementar > Nueva implementación > Aplicación web**. Ejecutar como **Yo**; acceso **Cualquier persona** (incluidas personas sin cuenta). Copia la URL `/exec`. Si no aparece el acceso anónimo, verifica restricciones de Workspace o usa una cuenta personal que lo permita. Prueba la URL en una ventana incógnita sin iniciar sesión.
6. Abre `https://script.google.com/macros/s/DEPLOYMENT_ID/exec?admin=1&key=ADMIN_KEY`. Crea una sala y copia el enlace público desde el panel. No compartas la URL administrativa.

Para actualizar: `npm run push`, luego Implementar > Gestionar implementaciones > Editar > Nueva versión. Así conservas la URL. No uses `/dev` para invitados.

## Arquitectura

```
src/
  appsscript.json
  main.gs                         # Fachada GAS (doGet, rpc)
  main/
    index.ts                      # Enrutamiento RPC y proyecciones públicas
    commons/                     # Modelo y repositorio transaccional
    entrypoint/
      rooms/RoomService.ts
      events/EventService.ts
      events/DrawHelper.ts
      participants/ParticipantService.ts
  web/
    Index.html                   # Shell
    Styles.html                  # Sistema visual responsive
    AppCommon.html               # RPC, utilidades, feedback
    AppGuest.html                # Experiencia invitado
    AppAdmin.html                # Administración
```

Inspirado en el proyecto app-script-daily-expense: TypeScript estricto, módulos por dominio, repositorio separado, shim GAS, punto de entrada y bundle IIFE `App`, HTML por responsabilidades. No se copiaron credenciales, ID de script ni datos del proyecto original. En este MVP se usan funciones exportadas y un repositorio de snapshot JSON dividido en celdas (no una tabla normalizada); permite persistir el estado completo del sorteo en una escritura y es adecuado para grupos pequeños. No editar manualmente la hoja. Las fotos están en Drive y se sirven mediante RPC tras comprobar la pertenencia al álbum. El almacenamiento es privado; los enlaces de sala son credenciales de acceso a su información pública.

## Ciclo de vida

`DRAFT → OPEN → LOCKED → DRAWN → COMPLETED`

La visibilidad es independiente del estado. Solo un evento visible y una inscripción abierta por sala; distintas salas pueden operar simultáneamente. El tipo de evento en el MVP siempre es amigo secreto. Puede reabrirse LOCKED antes del sorteo. No se permite repetir el sorteo ni editar integrantes después de DRAWN. Las exclusiones son direccionales: A no puede regalar a B; para una exclusión mutua configurar también B → A. El algoritmo usa emparejamiento bipartito con caminos aumentantes y orden aleatorio, encuentra una asignación válida si existe, pero no garantiza distribución uniforme entre todas las asignaciones posibles. Si no existe solución no modifica el evento. Al menos dos participantes. Fecha obligatoria, zona horaria Lima. Fotos desde la apertura de inscripciones y hasta la conclusión, hasta 15 por evento; se requiere una foto y alcanzar la fecha/hora programada para concluir. Los invitados consultan el resultado hasta la conclusión o hasta que se oculte el evento. Los recuerdos se muestran desde OPEN, durante LOCKED y DRAWN si el evento está habilitado, y siempre en COMPLETED. Cada foto muestra un indicador de carga hasta que se renderiza o un mensaje si falla.

## Privacidad y límites

La clave administrativa es larga, validada en servidor para todas las operaciones admin. El setup y el include son funciones privadas (sufijo `_`). Los PIN de tres dígitos (000–999) se guardan en texto plano, son únicos por evento y solo se retornan al invitado al registrarse y al administrador autorizado. El resultado se revela únicamente al presentar el PIN. **Tres dígitos no son autenticación fuerte:** cualquiera que adivine un PIN válido puede ver el resultado y las respuestas de otra persona. Hay un límite compartido de 15 intentos fallidos por evento durante aproximadamente diez minutos mediante CacheService (best effort; puede ser desalojado). Este límite también puede bloquear temporalmente a invitados legítimos. No está diseñado para exposición pública masiva. No compartas enlaces fuera del grupo; evita poner datos sensibles en el formulario. Los nombres y avatares son visibles en la sala. El administrador puede recuperar el PIN desde Participantes; no hay mecanismo de rotación en UI. Para rotar la clave admin, cambia ADMIN_KEY en propiedades por otra clave aleatoria larga y distribuye solo al responsable. Los permisos anónimos no hacen públicos los archivos de Drive. Las cuotas GAS/Drive pueden afectar la disponibilidad. No existe push al móvil: la campana se actualiza mediante polling cada 30 s mientras la página está activa. Los avatares son emoji con animaciones CSS breves, no modelos 3D.

## Validación

```powershell
npm run typecheck
npm test
npm run build
```

Pruebas locales realizadas: cinco pruebas del algoritmo (incluyen 200 sorteos de 30 personas y 100 con exclusiones), revisión sintáctica JS y TypeScript estricto con declaraciones de servicios simuladas. No se ejecutó esbuild ni se validaron las declaraciones oficiales de Google en este entorno sin dependencias npm instaladas; tampoco se desplegó en Google. Antes de usarlo con invitados, ejecuta los tres comandos y realiza la siguiente prueba de aceptación:

- Abrir admin con clave incorrecta (rechazado); abrir con clave correcta y crear sala.
- Crear evento y abrir inscripciones. Abrir URL de invitados en incógnito.
- Registrar 3 personas; comprobar duplicados de nombre, unicidad de PIN generados y recuperación de códigos con ceros iniciales.
- Configurar exclusiones incompatibles; cerrar y sortear (debe fallar sin cambiar estado). Reabrir, ajustar y cerrar; sortear correctamente.
- Verificar que la campana cambia y que cada PIN revela solo el destinatario; probar PIN incorrecto.
- Verificar agenda, fecha, móvil, teclado, foco, movimiento reducido y recarga.
- En evento de prueba, subir foto desde la apertura de inscripciones y antes de la fecha/hora; esperar fecha/hora, concluir; verificar álbum y bloqueo de revelación.

## Referencias

- https://developers.google.com/apps-script/guides/clasp
- https://developers.google.com/apps-script/guides/web
- https://developers.google.com/apps-script/manifest/web-app-api-executable
- https://developers.google.com/apps-script/reference/lock/lock-service
- https://web.dev/learn/accessibility/motion
- https://web.dev/learn/design/accessibility/
- https://www.business.reddit.com/learning-hub/articles/conversion-rate-optimization-best-practices (divulgación progresiva; no es un hilo comunitario)

### Administración de eventos

El Taller de Navidad abre el listado de salas. En cada sala se puede copiar el enlace de invitados, filtrar eventos por estado, crear uno nuevo y entrar a su detalle. El detalle separa Resumen, Participantes, Agenda y Recuerdos. En Resumen se puede editar nombre y fecha (salvo eventos concluidos), gestionar el ciclo de vida y eliminar el evento en cualquier estado previa confirmación explícita.

La eliminación retira el evento completo del snapshot de Sheets (inscripciones, preferencias, PIN, exclusiones, asignaciones y agenda), elimina su contador de intentos de CacheService y mueve sus fotos a la papelera de Drive. No modifica las demás salas/eventos. Drive y Sheets no tienen una transacción distribuida: si falla la limpieza, se conserva la referencia del evento para reintentar; algunas fotos podrían estar ya en la papelera. No hay restauración desde la aplicación. Las versiones históricas de Sheets y la papelera de Drive no se purgan. Se recomienda respaldar los datos antes de probar el borrado.

Pruebas: `npm test` incluye pruebas del sorteo y pruebas de RPC administrativo con servicios Google simulados (autorización, confirmación, eliminación en cascada, reintento y edición). Validar adicionalmente en un evento de prueba con fotos en una implementación real.

### Eliminación de salas

Desde Salas → Ver eventos → Eliminar sala, el administrador puede eliminar una sala en cualquier estado, incluso vacía, previa confirmación. Se reutiliza la eliminación de eventos para limpiar todos los artefactos asociados y enviar las fotos a la papelera de Drive. El enlace de invitados deja de funcionar y las otras salas se conservan. Si falla Drive, se conserva el snapshot para reintentar; las fotos ya enviadas a la papelera no se restauran automáticamente. No se purga el historial de Sheets ni la papelera.

### Deshacer un sorteo

En Resumen → Deshacer sorteo, el administrador puede revertir un evento `DRAWN` a `LOCKED` previa confirmación. Se eliminan las asignaciones, pero se conservan los participantes, PIN, preferencias, exclusiones, agenda, fotos y visibilidad configurada. Se pueden modificar exclusiones, reabrir inscripciones o sortear nuevamente (si el evento está habilitado). No se permite revertir eventos concluidos. Mientras está en `LOCKED`, no se permite consultar destinatarios; el álbum permanece disponible si el evento está visible. Los invitados que ya vieron una asignación deben ser avisados de que quedó invalidada; no es posible retirar información ya consultada.

### El trato secreto

En el detalle de cada evento, la pestaña Trato secreto permite añadir, editar o quitar hasta 20 reglas, seleccionando un emoji por regla. Los eventos nuevos y los existentes sin configuración usan las cuatro reglas originales. Una lista vacía oculta la sección del invitado. Los eventos concluidos son de solo lectura. No se requiere migración.

### Códigos secretos automáticos

El servidor asigna un código de tres dígitos único por evento (incluye ceros iniciales), dentro del bloqueo de la inscripción. El invitado lo recibe únicamente al finalizar el registro. Se almacena en texto plano y se incluye únicamente en el listado administrativo autorizado. El ojo muestra y oculta el código localmente. No se envía el código a invitados ajenos. El botón vuelve a ocultarlo y la navegación restablece la máscara. Un PIN de tres dígitos sigue siendo de baja entropía; el administrador debe verificar la identidad del solicitante y mantener su enlace privado.
