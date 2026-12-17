# Activación de Particulares

## Actualización de la instalación V2 existente (cuenta común)

Si la instalación V2 ya funciona, sustituye únicamente `Code.gs` en el mismo proyecto y publica una nueva versión de la implementación actual. No ejecutes `setup`, no crees otra hoja ni cambies `ADS_DB`, `SECRET` o la URL de la aplicación. La columna privada `Cuenta firmada` se añade al asociar el primer anuncio. La respuesta de lectura `?version=2` debe incluir `accountVersion:1`. Comprueba con una cuenta verificada que puedes publicar, vincular y administrar tus anuncios, y que el PIN sigue funcionando. La clave Firebase del foro se reutiliza; si su restricción impide las llamadas desde Apps Script, configura `FIREBASE_API_KEY` en las propiedades privadas del proyecto, con acceso a Identity Toolkit.

## Instalación inicial (solo si no existe V2)

El HTML requiere la versión 2. El despliegue actual devuelve una lista simple y es incompatible con el formulario nuevo.

1. Guarda una copia del Apps Script actual y su versión. Comprueba que se usa exclusivamente para particulares y si hay anuncios pendientes. Esta versión crea un archivo privado independiente en Drive. No migra anuncios ni PIN anteriores. Si hay altas nuevas, aplaza el cambio hasta migrarlas.
2. En un proyecto de Apps Script privado para particulares coloca Code.gs. Si reutilizas el actual, sustituye los controladores antiguos sin duplicar doGet o doPost. En Configuración del proyecto añade la propiedad IMGBB_KEY con una clave nueva de ImgBB. La antigua está en el historial público del HTML. Retírala cuando hayas comprobado qué otros formularios la utilizan.
3. Ejecuta setup una vez como propietario. Autoriza la hoja privada, el envío de correos, la conexión a ImgBB y el activador horario. No publiques la hoja. Conserva SECRET y ADS_DB, necesarios para validar PIN y localizar los anuncios.
4. Implementar → Nueva implementación → Aplicación web. Ejecutar como propietario, acceso para cualquier persona. Usa una URL nueva para poder validar antes del cambio. Sustituye SCRIPT_URL en particulares.html por la URL terminada en /exec. Comprueba que al añadir ?version=2 devuelve un objeto con version 2 y ads.
5. Con datos de prueba verifica desde una copia local la publicación, el correo, la edición sin cambiar la foto, el rechazo de un PIN erróneo y el borrado. Después fusiona el cambio de la página y desactiva la implementación antigua si es exclusiva. Para volver atrás, restaura juntos la versión de la web y su URL anterior.

La lista excluye anuncios a los 60 días desde el alta. El activador elimina las filas caducadas en la siguiente limpieza horaria. La edición mantiene la fecha original. La foto se envía a ImgBB con vencimiento. Si se borra o sustituye antes, la copia alojada allí puede permanecer hasta su vencimiento. El correo se usa para enviar el PIN y no se guarda en la hoja. Cinco intentos erróneos bloquean la gestión del anuncio durante 15 minutos. El límite de altas por teléfono es de cinco minutos. Se aplican las cuotas de Apps Script, correo e ImgBB.
