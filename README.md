# Entre Sitios · Tu mapa personal

Frontend React/TypeScript de Entre Sitios, basado en el starter del workspace. Backend: [mapa-java](https://github.com/lauraschoerken/mapa-java).

## Funciones

- Entrada con usuario o correo, sesiones de un ano que se pueden cerrar una a una y gestion de accesos para el administrador.
- Cuentas privadas, mapa OpenStreetMap y busqueda de ciudades, negocios y direcciones, priorizando la zona visible o tu ubicacion.
- Identificacion aproximada al hacer clic, direccion separada y categoria sugerida; guardar solo tras confirmar.
- Sitios pendientes, visitados, favoritos y recurrentes; filtros por nombre, ciudad, codigo postal, categoria, listas y valoraciones.
- Visitas con fecha, compania, gasto, experiencia y cuatro notas de 1-10 mediante estrellas. Guardar sitio, valoracion opcional, grupo y listas en una sola operacion.
- Fotos JPG/PNG y facturas JPG/PNG/PDF por visita, con vista previa y galeria privada: hasta 40 archivos por visita (se pueden añadir en varias tandas) y 8 MB por archivo, con visor a pantalla completa. La portada de cada sitio y de las listas usa tus fotos, nunca las facturas. Se conservan al editar y se pueden eliminar individualmente. Fotos y facturas solo se comparten si seleccionas sus opciones independientes; los originales conservan sus metadatos.
- Iconos configurables para listas/etiquetas: con filtro se usa su icono; sin filtro, el de la primera lista propia con icono. Sin icono se mantiene el marcador habitual. Los grupos de marcadores siguen funcionando.
- Listas/etiquetas multiples por sitio, compartidas con usuarios, grupos o enlaces publicos revocables. Se actualizan cada 15 segundos mientras estan visibles. No exponen notas privadas ni valoraciones: estas se comparten mediante visitas/grupos.
- Rutas de 2-12 paradas en coche o a pie, origen desde tu posicion, finalizacion y notas.
- Presencias opcionales: desactivadas, preguntar o automaticas. Requieren activar Mi ubicacion, mantener la pagina visible y 60 segundos muy cerca con buena precision. Se guardan aparte, sin inventar una nota; no es seguimiento en segundo plano.
- Temas claro/oscuro, espanol/ingles/gallego, icono y movil con hamburguesa y mapa a todo el ancho.
- Enlaces Google compatibles, importacion/exportacion JSON/GeoJSON/KML y CSV de Takeout. Un archivo puede crear una lista desde su nombre. Los puntos sin coordenadas requieren buscar y confirmar.
- Administrador por correo configurado, copia ZIP con base y adjuntos (hasta 500 MB), JSON de metadatos y restauracion revisada/confirmada, combinando o reemplazando. Se aceptan las copias antiguas, tambien las de la version con H2.

**Una URL de lista completa de Google no ofrece acceso fiable a sus sitios.** Utiliza Google Takeout y selecciona el CSV/GeoJSON descomprimido; no se extraen sesiones ni se raspan paginas. Los enlaces de rutas conservan paradas y modo, no el trazado exacto de OSRM.

## Desarrollo desde los repositorios

Requisitos: Node 22.12+ y, para la API, Java 17/Maven. Coloca ambos repositorios como carpetas hermanas.

```powershell
# Terminal 1, desde mapa-java
mvn spring-boot:run

# Terminal 2, desde mapa-react
npm ci
npm run dev
```

Abre `http://127.0.0.1:5175`. Vite redirige `/api` al backend local en 8082. No alternes con localhost: cookies y permisos dependen del origen.

## CasaOS y Docker

Importa [EntreSitios.yaml](./EntreSitios.yaml) como aplicacion personalizada. Utiliza:

- `ghcr.io/lauraschoerken/mapa-react:latest`
- `ghcr.io/lauraschoerken/mapa-java:latest`

Las imagenes se publican para `linux/amd64` y `linux/arm64`. La web se publica en **9877**, espera al healthcheck de la API y la comunica por una red Docker privada. La API y PostgreSQL no publican puertos al host. Los datos persisten en el volumen **`entre_sitios_db`** y los adjuntos en **`entre_sitios_data`**; no los borres ni utilices `down -v` para actualizar.

En CasaOS configura `DATABASE_PASSWORD` (la misma para la base y la API), `ADMIN_EMAIL` y, si la cuenta no existe, `ADMIN_INITIAL_PASSWORD` (hasta 72 bytes). No hay una contrasena administradora predeterminada. Para Compose:

```powershell
Copy-Item .env.example .env
# Completa los valores; no subas .env a GitHub.
docker compose -f EntreSitios.yaml config --quiet
docker compose -f EntreSitios.yaml pull
docker compose -f EntreSitios.yaml up -d
```

CasaOS no importa automaticamente el archivo `.env`: completa las variables en su panel. Tambien puedes generar un YAML resuelto con `docker compose -f EntreSitios.yaml config > EntreSitios.local.yaml` e importarlo. Ese archivo incluye la contrasena inicial y esta excluido del repositorio: protegelo.

Para ubicacion en telefonos se necesita **HTTPS**; una IP LAN por HTTP no es un contexto seguro. Configura un reverse proxy del mismo origen y `COOKIE_SECURE=true` cuando uses HTTPS. Los enlaces de listas utilizan la URL desde la que abres la web: no los compartas desde localhost.

### Produccion en el disco de 4 TB

[deploy/casaos/EntreSitios.casaos.yaml](./deploy/casaos/EntreSitios.casaos.yaml) separa la base (`/DATA/AppData/entre-sitios/postgres`), los adjuntos (`/mnt/storage/4tb/hdd/EntreSitios`) y las copias (`/mnt/storage/4tb/hdd/Backups/entre-sitios`), exige marcas y genera copias verificadas. No lo instales sin preparar y proteger los directorios: las facturas, fotos y copias contienen datos privados. [deploy/casaos/backup/](./deploy/casaos/backup/) contiene la herramienta del administrador para verificar, extraer y enviar copias cifradas con GPG a otro disco. Lee [docs/GUIA-CASAOS-ALMACENAMIENTO-Y-BACKUPS.md](./docs/GUIA-CASAOS-ALMACENAMIENTO-Y-BACKUPS.md) y comprueba los montajes reales tras importar o editar en CasaOS.

Los paquetes GHCR nuevos empiezan privados incluso si el repositorio es publico. Para instalarlos sin login, ambos paquetes deben tener visibilidad **Public** en GitHub Packages; la disponibilidad anonima se comprueba al publicar esta version. No hace falta compilar en CasaOS.

## Privacidad y backups

Las contrasenas usan BCrypt y la API valida sesion/CSRF/propietario. Solo se comparten los campos elegidos. Los proveedores reciben consultas y coordenadas necesarias, nunca contrasenas, compania ni diarios. Nominatim/OSRM son servicios publicos limitados, sin garantias de disponibilidad; se muestran sus errores, no rutas o ubicaciones inventadas.

El administrador puede descargar todas las tablas de datos, incluidos hashes de contrasenas, invitaciones y notas privadas. La copia **no esta cifrada**: guardala protegida y cifrala externamente. Revisa los recuentos, descarga y comprueba una copia actual, elige combinar/reemplazar y confirma `RESTAURAR`. Una restauracion fallida revierte la transaccion; una correcta cierra todas las sesiones.

El JSON no incluye fotos ni facturas. El panel de administrador muestra tambien el almacenamiento y la ultima copia verificada del servidor.

Por defecto las fotos y facturas persisten en `/app/data/media`; en el perfil de produccion se montan por separado en `/app/media`. No se envian a proveedores de mapas. Las copias compartidas conservan sus archivos aunque se borre la visita original; salir del grupo revoca el acceso a sus adjuntos. Una lista publica nunca expone fotos ni facturas.

Usa **ZIP** para proteger o trasladar todo: el JSON no contiene los bytes de archivos y solo se restaura si siguen presentes en el servidor. La interfaz exige descargar y comprobar una copia ZIP actual antes de restaurar. Los archivos pueden incluir datos financieros, personales y metadatos GPS: revisalos antes de compartir.

## Verificacion

```powershell
npm run test
npm run build
npm run lint
```

9 pruebas frontend cubren intercambio de mapas, CSV, enlaces de rutas, coordenadas, estrellas accesibles y precision/frescura/ambiguedad de presencias.
Tambien cubren la prioridad de iconos y la separacion de fotos/facturas en multipart. Las imagenes admiten hasta 20 megapixeles y 10.000 pixeles por lado.

GitHub Actions obtiene la API desde su repositorio, construye ambos contenedores y ejecuta `scripts/ci_smoke.py` a traves de Nginx: archivos web, login/CSRF, privacidad entre cuentas, categorias, valoraciones, grupos/listas, enlaces revocables, rutas, presencias sin nota, importacion, backup/combinacion/restauracion y cierre de sesiones. Reinicia la API y comprueba que los datos persisten en un volumen aislado. Despues publica y prueba las imagenes de ambas arquitecturas. Las pruebas no usan tus datos ni los servicios de mapas externos.
