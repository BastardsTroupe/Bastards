# Pliego · Presentaciones de diseño

**Para instalarlo sin programar, extrae el ZIP y abre Empezar.html con doble clic.** La guía calcula las direcciones para GitHub y te permite consultar el ID público de tu cuenta. En ningún momento te pedirá una contraseña o un secreto.

El sitio se publica en Cloudflare desde un repositorio de GitHub. GitHub Pages por sí solo sirve archivos estáticos. Esta edición utiliza un Worker para comprobar la identidad del administrador y un espacio privado R2 para los PDF. **No actives GitHub Pages ni publiques por separado la carpeta web.** Los controles de acceso los aplica el Worker.

## Configuración única

1. Crea un [repositorio privado](https://github.com/new) llamado **pliego** en tu cuenta personal. En «uploading an existing file» arrastra el contenido descomprimido y confirma con «Commit changes». Deben quedar en el nivel principal worker.mjs, acceso.mjs, wrangler.jsonc, package.json, las carpetas web y tests y los archivos de ayuda. Nunca subas PDF de clientes, claves ni contraseñas al repositorio.
2. En [Cloudflare](https://dash.cloudflare.com/) activa [R2](https://developers.cloudflare.com/r2/get-started/) y crea un bucket **privado** de clase Standard llamado `pliego-documentos`. Mantén desactivado su acceso público. R2 requiere activar la suscripción. Revisa las [tarifas de R2](https://developers.cloudflare.com/r2/pricing/) y los [límites de Workers](https://developers.cloudflare.com/workers/platform/limits/) antes de confirmar. El uso por encima de la cuota incluida puede generar cargos.
3. En «Workers & Pages → Create application → GitHub» conecta solo ese repositorio. Usa un Worker llamado `pliego`, raíz del repositorio, comando de compilación vacío y comando de despliegue `npx wrangler deploy`. Pulsa «Save and Deploy». El archivo wrangler.jsonc ya incluye la vinculación a R2. [Guía de Cloudflare](https://developers.cloudflare.com/workers/ci-cd/builds/).
4. Copia la URL de producción, por ejemplo `https://pliego.tu-subdominio.workers.dev`. Crea una [OAuth App en GitHub](https://github.com/settings/applications/new) en tu cuenta. Pon Pliego en «Application name» y la URL de producción en «Homepage URL». El campo «Authorization callback URL» es esa misma URL seguida de `/auth/callback`. Deja sin activar el flujo de dispositivo. Registra la aplicación.
5. En «Workers & Pages → pliego → Settings → Variables and Secrets» añade los tres valores de la tabla como **Secret**. Guarda y despliega. La aplicación no necesita permisos de lectura ni de escritura en tus repositorios para identificarte.
6. Abre tu URL seguida de `/admin`, pulsa **Entrar con GitHub** y elige tu cuenta personal. Guarda esta dirección en tus favoritos. El panel verifica el ID de la cuenta en el servidor y cierra la sesión al cabo de ocho horas. Para salir antes, pulsa el botón de cerrar sesión.

| Nombre en Cloudflare | De dónde sale el valor |
| --- | --- |
| `GITHUB_OWNER_ID` | El número del campo `id` de tu perfil. Consulta `https://api.github.com/users/TU_USUARIO` sustituyendo TU_USUARIO, o usa Empezar.html. Comprueba el perfil antes de copiarlo. |
| `GITHUB_CLIENT_ID` | El campo Client ID de tu aplicación OAuth. |
| `GITHUB_CLIENT_SECRET` | El valor que obtienes con «Generate a new client secret». Pégalo directamente en Cloudflare. Nunca lo pongas en un archivo ni lo envíes por chat. |

## Cuando presentes un proyecto

- **Subir PDF** crea un borrador visible solo para tu cuenta. Se admiten PDF legibles sin contraseña de hasta 80 MB por archivo. El nombre interno identifica el proyecto en el panel.
- **Mi marca** modifica el encabezado de todas las presentaciones, también las que ya compartiste. Elige un PNG transparente, SVG, WebP o JPG de hasta 5 MB. Se guarda como PNG optimizado, con un máximo de 900 × 270 px. Si el diseño ya incluye el nombre, marca la casilla correspondiente.
- **PC / Móvil** simula dos tamaños de pantalla antes de compartir. En Auto, los documentos verticales con proporción ancho/alto menor de 0,87 se muestran por parejas si hay al menos 1100 píxeles de ancho. En pantallas menores se usa una página por fila. Puedes forzar Una o Doble. Doble también vuelve a una página cuando falta espacio.
- **Añadir PDF móvil** permite preparar una composición diferente para pantallas de hasta 700 píxeles. La web elige automáticamente el archivo y mantiene un único enlace. Sin este segundo PDF se adapta el ancho del original. Se conserva la posición de cada elemento dentro de la página. El visor no reconstruye columnas, textos ni ilustraciones.
- **Crear enlace** habilita la lectura sin cuenta de GitHub. Comparte únicamente la dirección que empieza por tu dominio y sigue con `/p/`. La persona verá el encabezado y el PDF. Puede desplazarse, usar las flechas izquierda y derecha o ampliar con el gesto habitual del navegador. La página principal del sitio no enumera tus trabajos.
- **Reemplazar PDF principal** actualiza el archivo sin cambiar el enlace. Si ya hay un PDF móvil, comprueba si también necesitas reemplazarlo. Los cambios serán visibles al volver a abrir la presentación. Para preparar una revisión sin afectar al enlace activo, crea un borrador separado.
- **Desactivar enlace** bloquea nuevas consultas y mantiene el documento en el panel. Si lo vuelves a compartir se genera otra dirección. **Eliminar presentación** retira el enlace y borra los PDF asociados. Conserva tus originales.
- **Lector local** permite abrir imágenes, HTML, Markdown y texto con ancho de lectura adaptable. Es de uso personal. El sistema de enlaces comparte PDF.

### Antes de enviar el enlace

Prueba primero con un PDF de ejemplo. Abre el enlace de lectura en una ventana de incógnito, comprueba que la dirección de administración pide iniciar sesión y desactiva el enlace para verificar que ya no funciona al recargarlo.

**El enlace de lectura permite acceder al archivo a cualquier persona que lo tenga.** Podrá copiarlo, reenviarlo o guardarlo. No hay un botón de descarga en el visor, pero esto no impide descargar el PDF. El acceso es por enlace, sin identificación de cada lector. Los dos PDF, si los hay, están disponibles para quien tenga el enlace. Retirar el enlace no borra copias ya descargadas ni páginas ya abiertas. Evita este sistema para contenido que requiera identificar a cada destinatario.

### Si algo falla

- Si aparece «Configuración pendiente», comprueba los tres secretos y el nombre del bucket en el Worker. Aplica los cambios con Deploy.
- Si GitHub rechaza el acceso, revisa que el ID numérico corresponda a tu cuenta personal y que la dirección de retorno coincida con el dominio desde el que abres el panel. Cambiar el ID del dueño invalida las sesiones de la cuenta anterior.
- Si ves «Hay cambios en otra ventana», recarga el panel y vuelve a aplicar el último cambio. Así evitas sobrescribir cambios más recientes.
- Si el PDF es ilegible, vuelve a exportarlo sin contraseña. Para tipografía pequeña o gráficos complejos, usa una versión móvil. Si es un logotipo muy pesado, exporta una versión más sencilla con fondo transparente.
- Si el despliegue no encuentra wrangler.jsonc, comprueba que los archivos estén en la raíz y que hayas elegido un Worker.

## Verificación técnica opcional

Con Node.js 24 se pueden ejecutar las pruebas con `npm test` sin instalar dependencias. Se simulan las respuestas de GitHub, R2 y los archivos estáticos. Cubren autorización, cambios desde otra página, revisiones concurrentes, gestión de archivos, enlaces y disposición. El acceso real y el almacenamiento se comprueban en el dominio configurado.

Las bibliotecas, tipografías y avisos están recogidos en LICENCIAS.txt. El motor de PDF se distribuye con el proyecto para que la lectura no dependa de un servicio externo de visualización.
