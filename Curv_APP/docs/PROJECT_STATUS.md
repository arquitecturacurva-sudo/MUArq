# Curv App — Project Status

**Actualizado:** 15 de diciembre de 2026 (America/Lima).
**Master verificado:** `10d167298d979b5fd7b4a66c80873390b058442c` (PR #47, 24 de noviembre de 2026).
**Producto:** Curv App, workspace comercial y tecnico para estudios de arquitectura, interiorismo y construccion.
**Estado:** pre-Beta avanzada, en uso diario por Curva Arquitectos.
**Preparacion estimada:** se mantiene **7,2/10** de octubre hasta una nueva evaluacion por dimension (ver seccion 3). **Captacion:** sin datos nuevos desde 5/10 estudios fundadores.

## 1. Resumen vigente

Curv dispone de nueve herramientas separadas en capas (`domain`, `application`, `infrastructure`, `composition`, `features`), ficha compartida, documentos con identidad del estudio, demos, autenticacion, sincronizacion completa de proyectos con resolucion de conflictos, invitaciones con acceso Viewer y un panel de superadministrador para soporte. `runtime.tsx` es una fachada congelada de 112 lineas. Hay 572 pruebas Vitest, pruebas de Functions, de reglas y de invitaciones en emuladores, y desde este pase una prueba E2E de navegador (login → proyecto → PDF) en CI.

Desde el 12 de octubre se cerraron la resolucion de conflictos de sincronizacion, la identidad visual CURV APP y la pantalla Identidad, el borrado con purga a 30 dias, el despliegue automatico de Firebase al fusionar en master, correcciones de impresion, el OCR local de cotizaciones y la personalizacion de honorarios e hitos de pago. Sigue abierto demostrar la asociacion pago → estudio en Mercado Pago.

Este documento sustituye al del 12 de octubre, archivado en [history/PROJECT_STATUS_2026-10-12.md](history/PROJECT_STATUS_2026-10-12.md). Fusionar codigo no acredita por si solo una version probada en produccion.

## 2. Master y procedencia

| Referencia | Estado comprobado |
|---|---|
| Master | `10d167298d979b5fd7b4a66c80873390b058442c`, consultado el 15 de diciembre |
| Ultimo cambio | PR #47: OCR local mejorado y comparacion opcional con NVIDIA (24 de noviembre) |
| Master de la revision anterior | `94444a0398a51c1459f4fd79f83276533a42c77c` (PR #32, 11 de octubre) |
| Diferencia | 19 commits, PRs #33 a #47 (detalle en la seccion 2.1) |
| Produccion | No se verifico en este pase que el despliegue live ejecute este SHA |
| Pruebas ejecutadas en este pase | Vitest, lint, typecheck, Functions, invitaciones y E2E en un contenedor limpio (seccion 11) |

### 2.1 Cambios desde el 12 de octubre

| PR | Fecha | Cambio |
|---|---|---|
| #33 | 12 oct | Actualizacion documental del estado (version anterior de este archivo) |
| #34 | 12 oct | Herramientas centradas en el panel del workspace |
| #35 | 19 oct | Conflictos de sync: elegir version local o de la nube y reanudar la edicion |
| #36 | 19 oct | Identidad CURV APP aplicada a la interfaz, logo y landing |
| #37 | 19 oct | Nueva pantalla Identidad del estudio |
| #39 | 21 oct | Deteccion y reparacion de Identidad en estudios sin id canonico |
| #40 | 21 oct | Pantalla de carga tras login, panel de superadministrador con acceso de soporte y despliegue de Firebase al fusionar en master |
| #41 | 21 oct | Script de superadministrador con credenciales de gcloud |
| #42 | 21 oct | Proyectos borrados ocultos y purgados a los 30 dias (`purgeDeletedProjectsDaily`) |
| #43 | 23 oct | Impresion restaurada y PDF de propuesta sin recortes |
| #44 | 4 nov | Titulos de documentos legibles con acentos oscuros |
| #45 | 4 nov | Curv OCR local para cotizaciones sin APIs externas |
| #46 | 4 nov | Tarifas personalizadas por proyecto e hitos de pago en honorarios |
| #47 | 24 nov | OCR local mejorado y comparacion opcional con NVIDIA (`api/quotation/parse.js`) |

## 3. Evaluacion de preparacion

> Nota del 15 de diciembre: la tabla siguiente es la evaluacion de octubre y no se recalculo. Los cambios de la seccion 2.1 favorecen continuidad de datos, coherencia de experiencia y calidad (E2E en CI), y la puerta de branding del Dashboard quedo cerrada. Una nueva nota requiere repetir la evaluacion con el product owner.

Se mantiene la evaluacion solicitada para la primera semana de octubre, elaborada el 10 de octubre con avances documentados hasta el dia 9 y confirmaciones del product owner del dia 10. La revision del 12 confirma que el nuevo master solo incorpora documentacion: no justifica subir las notas.

Son estimaciones razonadas de preparacion, no porcentajes de funcionalidades completadas. Media simple de seis dimensiones: 43/6, redondeada a **7,2/10**. El indicador no sustituye las puertas criticas de salida. El 5,3/10 de agosto es historico y no documentaba una formula de agregacion comparable.

| Dimension | Agosto, historico | Octubre, vigente | Fundamento / limite |
|---|---:|---:|---|
| Cobertura funcional | 8/10 | **8/10** | Nueve herramientas y recorridos validados por el product owner. Tramitologia sigue siendo futura. |
| Coherencia de experiencia | 6/10 | **8/10** | Sistema visual alineado y dashboard centrado. Branding e Identidad pendientes. |
| Continuidad de datos | 5/10 | **6/10** | Snapshots, revisiones, conflictos, reintentos y listener de proyectos implementados. Matriz de dos sesiones pendiente. |
| Seguridad y permisos | 6/10 | **7/10** | Permisos validados por el product owner y cobertura de reglas/invitaciones. Asociacion del pago al estudio pendiente de confirmacion. |
| Publicacion y calidad | 3/10 | **6/10** | CI y suites documentadas; falta cierre del artefacto, tiempos de navegador y comprobacion final en produccion. |
| Capacidad de evolucion | 4/10 | **8/10** | Nueve herramientas separadas; runtime es una fachada. App sigue concentrando orquestacion y subsiste compatibilidad legacy. |
| **Preparacion global** | **5,3/10** | **7,2/10** | **Pre-Beta avanzada, condicionada al cierre de pendientes.** |

## 4. Puertas de salida a Beta cerrada

| Puerta | Estado al 15 de diciembre | Trabajo restante |
|---|---|---|
| 1. Recorridos de nueve herramientas | **Validada por el product owner el 10 de octubre** | Adjuntar version y evidencia al registro de aceptacion. |
| 2. Sincronizacion, conflictos y recuperacion | **Resolucion de conflictos implementada (PR #35); sin registro de la matriz de dos sesiones en el repositorio** | Probar dos sesiones, recarga, cambios concurrentes, ambas resoluciones de conflicto, offline y eliminacion/recuperacion. |
| 3. Permisos y aislamiento | **Validada por el product owner el 10 de octubre** | Adjuntar version, perfiles y evidencia de backend al cierre. |
| 4. Oferta y cobro | **Precios mensuales definidos; recorrido comercial sin confirmacion de cierre** | Alinear oferta y planes del proveedor; verificar pago → estudio → acceso, webhook, cancelacion y reintentos. |
| 5. Preparacion y publicacion | **Pendiente (branding cerrado)** | Branding del Dashboard e Identidad resueltos en PRs #36, #37 y #39. Falta medir rendimiento, publicar el artefacto probado y comprobar produccion/recuperacion. |

Las matrices versionadas aun contienen casillas de aceptacion desplegada pendientes. Se conserva la distincion entre validacion comunicada por el product owner y evidencia incorporada al repositorio; no se atribuye una nueva ejecucion de QA a esta actualizacion. Cualquier fallo critico de perdida de datos, acceso indebido o cobro incorrecto impide el cierre.

Fuentes de aceptacion:
- [Curv_APP/docs/qa/2026-10-07-phase-4-integration-preview.md](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/docs/qa/2026-10-07-phase-4-integration-preview.md).
- [Curv_APP/docs/qa/2026-07-26-firestore-snapshot-sync.md](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/docs/qa/2026-07-26-firestore-snapshot-sync.md).
- [Curv_APP/docs/qa/2026-10-07-phase-4-access-evidence.md](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/docs/qa/2026-10-07-phase-4-access-evidence.md).

## 5. Producto disponible y limites

| Familia | Herramientas actuales |
|---|---|
| Diseño | Honorarios, matriz de entregables, exclusiones y supuestos, cronograma por etapas |
| Construccion | Cotizacion de obra, cronograma de obra, programa arquitectonico |
| Seguimiento | Valorizacion de avance, orden de cambio |
| PRO futuro | Tramitologia: notificaciones a partir de un calendario; no implementada ni exigida para la Beta BASE |

Capacidades transversales: proyectos con ficha compartida, monedas y documentos, importacion PDF/OCR con revision, demos, identidad del estudio y vistas de lectura para Viewer. El programa arquitectonico distingue resumen para cliente y detalle interno. La valorizacion muestra advertencias y distingue datos declarados de certificacion.

La ficha compartida no implica propagacion automatica de todos los calculos. Exportar una valorizacion no acredita cobro. Facturacion SUNAT, ERP, BIM, firma contractual y nuevos informes/actas no se presentan como capacidades probadas.

## 6. Arquitectura y deuda actual

| Capa | Responsabilidad vigente |
|---|---|
| `src/domain/` | Reglas, tipos y calculos puros de proyecto, herramientas y acceso |
| `src/application/` | Contratos y casos de uso; estado y operaciones de herramientas |
| `src/infrastructure/` | Adaptadores de persistencia y servicios externos |
| `src/composition/` | Conexion de vistas, contratos y adaptadores; registro de herramientas |
| `src/features/` | Experiencia, herramientas, UI compartida, documentos, branding y equipo |
| `src/features/runtime/runtime.tsx` | Fachada congelada de compatibilidad; **112 lineas fisicas** (sin cambios desde octubre) |
| `src/App.tsx` | Orquestacion de sesion, proyectos, sincronizacion, rutas y exportacion; **2.509 lineas fisicas** (2.380 en octubre) |
| `api/billing/`, `api/quotation/` | Checkout y webhook con Firebase Admin y Mercado Pago; comparacion OCR opcional con NVIDIA |
| `functions/` | Aprovisionamiento canonico (`ensureTenant`), invitaciones, sesion, plazas, identidad, soporte de superadministrador y purga diaria de proyectos borrados |
| `e2e/` | Prueba Playwright de login, proyecto y exportacion contra emuladores |
| `.github/workflows/` | Validacion de Team Access en PR (incluye E2E), despliegue de Firebase al fusionar y publicacion desktop |

Las cifras de lineas se obtienen del SHA verificado. `App.tsx` crece y es ahora el principal punto de riesgo de regresion.

Se preservan claves legacy de localStorage y el contrato ProjectSnapshot. Persisten snapshots de documento completo y conflictos por revision, sin fusion de campos. El arranque hacia landing sigue presente en App. Mantener la fachada y reducir gradualmente la orquestacion de App son deuda posterior al cierre de Beta.

Stack revisado: React 19, TypeScript 5.9, Vite 8, Tailwind 4, Firebase Auth/Firestore/Storage/Functions, Mercado Pago, Electron 37, jsPDF/html2canvas y pdfjs/Tesseract. Functions declara Node 20, mientras el CI de PR usa Node 24 y el de despliegue Node 22: revisar la actualizacion y compatibilidad del runtime de Functions. No se ha revalidado en este pase la distribucion desktop ni standalone.

Fuentes: [Curv_APP/src/features/runtime/runtime.tsx](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/src/features/runtime/runtime.tsx), [Curv_APP/src/App.tsx](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/src/App.tsx), [Curv_APP/package.json](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/package.json), [Curv_APP/functions/package.json](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/functions/package.json).

## 7. Datos, proyectos y equipos

La sincronizacion incluye contenido de herramientas, revisiones, tombstones, reintentos y exclusion de escritores. Desde el PR #35 el usuario puede resolver un conflicto quedandose con la version local o la de la nube y seguir editando. Desde el PR #42 los proyectos borrados se ocultan y una funcion diaria los purga a los 30 dias. La correccion de consistencia Live/Preview ya incorpora lectura confirmada por servidor y listener de cambios comprometidos; la afirmacion antigua de que no existe listener queda retirada. Los proyectos limpios ausentes en nube no deben recrearse; las copias con trabajo pendiente deben conservarse como conflicto recuperable.

Equipo y acceso ya incluye invitacion por enlace, renovacion/cancelacion, aceptacion con correo verificado, comprobacion de plazas y Viewer limitado a proyectos asignados. Los enlaces vencen en siete dias y se almacenan como hash. No hay envio automatico de correo. Desde el PR #40 existe un panel de superadministrador que concede y revoca acceso de soporte a un estudio. Cambio de rol, revocacion de membresias y transferencia de propietario siguen fuera del flujo operativo documentado; no confundirlos con cancelar una invitacion.

Hay evidencia historica del 23 de septiembre de Functions presentes, rechazo anonimo y reglas/indices comprobados. No se convierte esa comprobacion historica en una nueva verificacion del 12 de octubre.

Fuentes: [Curv_APP/docs/qa/2026-10-05-project-sync-consistency.md](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/docs/qa/2026-10-05-project-sync-consistency.md), [Curv_APP/docs/architecture/team-invitations-release.md](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/docs/architecture/team-invitations-release.md).

## 8. Branding e Identidad

Cerrado desde octubre: el encabezado muestra la marca de producto CURV APP (PR #36), no la de Curva Arquitectura, y la pantalla Identidad se rehizo (PR #37) con reparacion de estudios sin id canonico (PR #39). Los titulos de documentos con acentos oscuros mantienen contraste (PR #44).

Identidad dispone de nombre/datos de contacto, logo, colores, presets de tipografia, vista previa, guardado y controles de contraste. Validar que su aplicacion a documentos conserva legibilidad y no altera calculos ni contenido.

Fuentes: [Curv_APP/src/features/layout/AppHeader.tsx](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/src/features/layout/AppHeader.tsx), [Curv_APP/src/features/branding/BrandSettingsView.tsx](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/src/features/branding/BrandSettingsView.tsx).

## 9. Oferta, estudios fundadores y validacion comercial

| Oferta aprobada por el product owner | Precio mensual |
|---|---:|
| Primeros diez estudios fundadores | **S/ 29,00** |
| BASE regular posterior | **S/ 59,90** |
| PRO | **S/ 89,90** |

**Captacion vigente:** cinco estudios de diez; faltan cinco. No se comunicaron nuevas altas desde el reporte del 10 de octubre. Duracion del beneficio fundador, plan incluido, impuestos y limites comerciales definitivos no estan especificados.

Estos precios sustituyen las alternativas anuales antiguas. El LandingView actual se divide en Hero, Problems, Solution y About; ya no corresponde atribuirle la antigua tabla de precios en ese mismo archivo. Falta cotejar el importe y frecuencia realmente configurados en Mercado Pago y alinear toda la oferta.

Posicionamiento vigente: ayudar al estudio a preparar propuestas, ordenar alcances y documentar valorizaciones y cambios desde una ficha de proyecto. Prioridad comercial: estudios pequenos de arquitectura/interiorismo con propuestas u obra activas. Lima sigue siendo el foco operativo propuesto del piloto.

No hay resultados nuevos documentados de pagos, retencion o rentabilidad. Medir por estudio primer documento real, segundo uso, ahorro de tiempo comparable, incidencias, minutos de soporte y pago confirmado. El analisis de mercado del 1 de octubre se conserva en el archivo historico local; sus fuentes externas y periodos no se actualizaron en este pase.

## 10. Cobro y escenarios economicos

El checkout exige token y membresia. El proveedor tiene firmas de webhook y controles de eventos duplicados, tardios y de suscripcion incorrecta. En el codigo revisado, la rama sin `cardTokenId` retorna un enlace al plan; la rama con token escribe `external_reference = clientId`. El input frontend no declara ese token. Por tanto sigue pendiente demostrar la asociacion efectiva del recorrido normal pago → estudio, sin afirmar que ya este resuelta.

Escenarios aritmeticos de ingreso mensual, suponiendo cuentas activas que pagan el precio indicado; no son ventas observadas ni beneficio:

| Escenario | Ingreso mensual bruto |
|---|---:|
| Cinco fundadores pagados | S/ 145 |
| Diez fundadores pagados | S/ 290 |
| Diez cuentas BASE regulares | S/ 599 |
| Diez cuentas PRO | S/ 899 |

No extrapolar los antiguos TAM/SAM/SOM, punto de equilibrio o ingresos anuales calculados a otros precios. Recalcularlos con mezcla de planes, impuestos, comisiones, soporte y costos reales antes de usarlos para una decision financiera. No hay datos suficientes para estimar CAC, LTV o renovacion.

Fuentes: [Curv_APP/api/_lib/billing/mercado-pago-provider.js](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/api/_lib/billing/mercado-pago-provider.js), [Curv_APP/src/lib/billing/billingService.ts](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/src/lib/billing/billingService.ts).

## 11. Calidad, rendimiento y release

Ejecucion del 15 de diciembre sobre `10d1672` en un contenedor limpio:

| Comprobacion | Resultado |
|---|---:|
| Frontend unitario/integracion (Vitest) | **572 pruebas en 85 archivos, todas correctas** (433 en 65 en octubre) |
| Functions (`node --test`) | **16 correctas** (14 en octubre) |
| Invitaciones en emuladores | **12 correctas** |
| Reglas Firestore/Storage en emulador | 21 pruebas; 20 correctas en local. La de lectura de logo fallo por el entorno Java del contenedor; el CI de los PRs recientes la pasa |
| E2E de navegador (Playwright + emuladores) | **1 correcta**: login, crear proyecto, comprobar que llega a Firestore y exportar el PDF |
| Lint y TypeScript | Correctos |

El workflow Team Access ejecuta en cada PR hacia master: Vitest, lint, typecheck, build, Functions, reglas, invitaciones y, desde este pase, la E2E. El workflow Deploy Firebase vuelve a validar Functions, reglas e invitaciones antes de desplegar al fusionar. El workflow desktop existe; queda por comprobar un release desktop actual.

La medicion limpia de la integracion registra **1.782.465 bytes brutos / 518.316 gzip** de JS/CSS inicial enlazado desde HTML. El script de entrada sigue siendo grande. El baseline anterior era 518.618 gzip: no se atribuye una mejora perceptible a 302 bytes. Los tiempos de arranque, apertura e impresion/exportacion siguen pendientes de medicion con navegador y condiciones fijas.

La E2E cubre el camino feliz de login, proyecto y exportacion contra emuladores. Aun no cubre recuperacion de conflictos entre dos sesiones, Viewer, retorno de checkout ni el despliegue real; esos recorridos siguen dependiendo de QA manual.

Orden de cierre: identificar Preview/SHA/Firebase/reglas, adjuntar aceptacion, completar sync y tiempos, revisar cobro, promover el mismo artefacto, comprobar produccion con proyecto QA desechable y dejar referencia de rollback. No usar proyectos de clientes para pruebas destructivas.

Fuentes: [Curv_APP/docs/qa/2026-10-07-phase-4-integration-preview.md](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/docs/qa/2026-10-07-phase-4-integration-preview.md), [Curv_APP/docs/qa/2026-10-07-phase-4-performance-baseline.md](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/docs/qa/2026-10-07-phase-4-performance-baseline.md), [.github/workflows/team-access.yml](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/.github/workflows/team-access.yml), [.github/workflows/release-desktop.yml](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/.github/workflows/release-desktop.yml).

## 12. Prioridades y responsables funcionales

| Prioridad | Responsable funcional | Resultado de cierre |
|---|---|---|
| Sincronizacion | Ingenieria + QA | Registrar la matriz de dos sesiones y extender la E2E a conflicto y recuperacion |
| Reducir `App.tsx` | Ingenieria | Extraer orquestacion de sync y exportacion sin cambiar comportamiento |
| Oferta y cobro | Producto + comercial + backend | Precios coherentes y pago asociado al estudio correcto |
| Evidencia de release | Lider tecnico + QA | Version identificada, aceptacion adjunta, rendimiento, promocion y rollback |
| Piloto fundador | Comercial + soporte | Seguimiento de los cinco estudios actuales y captacion de cinco adicionales |

Tras estos cierres: decidir Beta cerrada, actualizar la nota con evidencia, medir uso recurrente y construir Tramitologia PRO con alcance definido (calendario, eventos, canales y preferencias de notificacion). No se fija una fecha de lanzamiento solo por la prevision de cierre de sync.

## 13. Variables y operacion

Cliente: configuracion Firebase `VITE_FIREBASE_*` y portal de billing `VITE_BILLING_PORTAL_URL`. Servidor: proveedor, token/secreto de Mercado Pago, IDs de planes BASE/PRO, credencial Firebase Admin y `APP_BASE_URL`. No copiar valores de secretos a documentacion ni asumir que Preview/produccion usan identica configuracion.

Web y API: Vercel. Identidad/datos/acceso: Firebase. Desktop: Electron/NSIS/portable. Standalone: artefacto HTML. Verificar cada superficie antes de declararla lista para Beta; esta revision no prueba todas las distribuciones.

## 14. Historial conservado

- [Project Status del 12 de octubre](history/PROJECT_STATUS_2026-10-12.md): version anterior de este documento, con master `94444a0`.
- [Copia local anterior a esta revision](history/PROJECT_STATUS_LOCAL_BEFORE_2026-10-12.md): conserva el analisis peruano, decisiones y evaluaciones anteriores de esta conversacion.
- [Project Status de master al SHA revisado](history/PROJECT_STATUS_MASTER_94444a0.md): conserva la secuencia de extracciones y notas de julio a octubre.
- Los archivos historicos conservan su contenido original; sus rutas relativas se interpretaban desde docs/ antes de archivarlos. Para navegar el master historico usar [la version inmutable original](https://github.com/arquitecturacurva-sudo/MUArq/blob/94444a0398a51c1459f4fd79f83276533a42c77c/Curv_APP/docs/PROJECT_STATUS.md).

Las conclusiones vigentes son las de este documento. Las cifras de mercado, fechas, resultados de pruebas y pendientes antiguos en los archivos historicos no se consideran revalidados ni automaticamente activos.
