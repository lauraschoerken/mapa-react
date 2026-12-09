# Entre Sitios en CasaOS: instalación con datos y fotos separados

> **Configuración nueva:** la base va en `/DATA/AppData/entre-sitios`, las fotos y facturas en `/mnt/storage/4tb/hdd/EntreSitios` y las copias locales en `/mnt/storage/4tb/hdd/Backups/entre-sitios`. La guía antigua que aparece más abajo describe otro diseño y **no debe ejecutarse para esta instalación**.

## Pasos para Laura

1. Revisa y sube los cambios de `mapa-java` y después los de `mapa-react`; espera a que ambas publicaciones terminen correctamente. La imagen antigua de la API no acepta los adjuntos separados.
2. No reinstales todavía. El administrador debe preparar y proteger los tres directorios indicados más abajo: crear carpetas desde el explorador no garantiza que el disco esté montado ni que los permisos sean correctos.
3. Una vez preparados, importa `deploy/casaos/EntreSitios.casaos.yaml`. El importador de CasaOS no está verificado: comprueba los montajes reales antes de guardar fotos. No uses el puerto 8082 del host, que GamesDatabase ya utiliza; la web de Entre Sitios usa el 9877.
4. En la API, configura `ADMIN_EMAIL` y, si la cuenta no existe, `ADMIN_INITIAL_PASSWORD` con una contraseña nueva y privada. Para una instalación vacía configura `ALLOW_NEW_DATABASE=true` solo durante el primer arranque y después cámbialo a `false` y recrea la API. Si el primer arranque falla tras crear la base, no borres la base: revisa el error antes de continuar.
5. Comprueba que puedes iniciar sesión, guardar un sitio con foto y factura y que siguen ahí después de recrear la aplicación. La copia automática está inicialmente desactivada: no la consideres funcionando hasta verificarla y activarla.

**Las facturas y las copias contienen datos privados.** Si los recursos SMB del 4 TB permiten acceso de invitado o fuerzan root, los permisos de Linux no bastan. El administrador debe proteger y probar los recursos antes de instalar. No muevas ni borres la antigua base de `/tmp`; se puede conservar aunque se empiece de cero.

## Preparación técnica para el administrador

Se necesita acceso administrativo al servidor para verificar los montajes y los permisos. CasaOS puede no preservar los bind mounts de sintaxis larga del YAML: confirmar los montajes efectivos con `docker inspect` tras cualquier importación o edición. Si el panel los altera, no seguir con datos reales.

1. Verificar que `/mnt/storage/4tb` es realmente el disco esperado y que `/DATA/AppData` es persistente. Comprobar el espacio disponible. No crear directorios en un punto de montaje vacío.
2. Crear los tres directorios indicados arriba, propiedad `10001:10001` y modo `0700`. Crear un fichero vacío `.entre-sitios-storage` en los directorios de base y adjuntos, y `.entre-sitios-backups` en el de copias; las marcas deben permanecer en el almacenamiento real. En una instalación vacía no copiar una base anterior.
3. Revisar **todos** los recursos SMB que puedan alcanzar esas rutas. Excluir efectivamente `EntreSitios` y `entre-sitios` y verificar desde cada recurso, con un archivo canario, que ni listar ni descargar funciona; revisar también `/DATA/AppData`. No continuar si son accesibles a invitados. Una regla global puede quedar anulada por una regla específica del recurso.
4. Comprobar que los montajes de la API son exactamente:

   | Host | Contenedor |
   |---|---|
   | `/DATA/AppData/entre-sitios` | `/app/data` |
   | `/mnt/storage/4tb/hdd/EntreSitios` | `/app/media` |
   | `/mnt/storage/4tb/hdd/Backups/entre-sitios` | `/app/backups` |

5. Ejecutar `backup-now` dentro del contenedor API y verificar el ZIP con `verify-backup`; comprobar que contiene los adjuntos. Solo después activar `BACKUP_ENABLED=true` y verificar `backup-status`. El paquete completo debe verificarse y restaurarse en una instancia aislada antes de confiar en él.
6. La copia cifrada en el 1 TB necesita instalar el script y configurar la clave pública de Laura, marca, montaje, UUID y cron; `deploy/casaos/backup/offsite.conf.example` apunta a la nueva ubicación de copias. Ejecutar y verificar una copia manual, y pedir a Laura que pruebe su descifrado en el PC. No instalar su clave privada en el servidor.
7. El espejo con `rsync --delete` debe excluir las rutas de base, adjuntos y copias locales sin cifrar; comprobar que no puede borrar el destino de las copias cifradas.

---

# Archivo histórico: guía anterior con base y adjuntos juntos

> **Obsoleta para la configuración nueva.** Las rutas, los pasos B1–B8 y los comandos siguientes corresponden al diseño anterior; no los ejecutes sin adaptarlos. Se conservan como referencia de rescate y recuperación.

Esta guía tiene dos bloques:

- **A. Lo que hace Laura en sus repositorios** (y en su ordenador con Windows).
- **B. Lo que ejecuta el administrador de CasaOS** (por SSH en el host o en el panel de CasaOS, siempre tras su aprobación y en la ventana acordada).

Cada paso dice **dónde** se ejecuta y **cómo se comprueba**. Si una comprobación no da lo esperado, **para** y no sigas con el siguiente paso.

> Prioridad absoluta: hoy los datos viven en `/tmp/casaos-compose-app-388731048/[object Object]` (NVMe). `/tmp` puede limpiarse. **Antes de actualizar, reimportar o recrear nada, hay que rescatar y verificar esos datos (pasos B1 y B2).**

---

## Qué cambia en la aplicación

| Pieza | Qué hace |
|---|---|
| `mapa-react/deploy/casaos/EntreSitios.casaos.yaml` | Perfil de producción: bind mounts explícitos `/mnt/storage/4tb/appdata/entre-sitios → /app/data` y `/mnt/storage/4tb/app-backups/entre-sitios → /app/backups`, `create_host_path: false`, UID/GID 10001, `MEDIA_DIR=/app/data/media`, misma URL de H2. |
| `mapa-react/EntreSitios.yaml` | Sin cambios de comportamiento: volumen con nombre para desarrollo y pruebas. |
| Comprobación de arranque (API) | Con `STORAGE_REQUIRE_MARKER=true` la API **no arranca** si falta `/app/data`, si falta la marca `.entre-sitios-storage` (la crea el administrador, nunca la app), si la base o los adjuntos están fuera de `DATA_DIR`, o si falta `mapa.mv.db`. Una instalación nueva necesita `ALLOW_NEW_DATABASE=true` **solo en el primer arranque**; con una base ya existente esa variable impide arrancar. |
| Copia del servidor | `BACKUP TO` nativo de H2 + adjuntos del mismo instante, manifiesto con SHA‑256, verificación completa, publicación atómica (`.zip` + `.zip.sha256`), retención 7, sin ejecuciones simultáneas. Programada a las 02:15 UTC cuando `BACKUP_ENABLED=true`. Se lanza a mano con `docker exec <api> java -jar /app/app.jar backup-now` (socket local; no hay API pública). |
| Exportación ZIP de Laura | Igual que antes (máx. 500 MB). Ahora no puede incluir un adjunto que se borra a mitad de la descarga. |
| Panel de administración | «Almacenamiento y copias del servidor»: ruta interna de datos y adjuntos, espacio libre, marca, última copia verificada, último intento y aviso si no hay copia reciente. «4 TB» es solo la etiqueta configurada; el disco real se comprueba en el host. |
| `mapa-react/deploy/casaos/backup/entre_sitios_backup.py` | Herramienta del administrador: `verify`, `extract` y `offsite` (cifra con GPG las copias terminadas y las guarda en otro disco con retención y aviso). |
| `mapa-react/deploy/casaos/backup/offsite.conf.example` | Ejemplo de configuración para `/etc/entre-sitios/offsite.conf`. |

Formato de una copia del servidor (`entre-sitios-server-AAAAMMDDTHHMMSSZ.zip`):

```
manifest.json            formato, versión de H2 y de esquema, recuentos por tabla, tamaño y SHA-256 de todo
database/mapa.mv.db      base H2 capturada con BACKUP TO (conserva IDs y esquema)
files/<storage_key>      cada adjunto una sola vez aunque lo compartan varias filas
```

El fichero `.sha256` se escribe al final: **una copia sin `.sha256` está incompleta y nadie debe usarla**.

---

## A. Lo que hace Laura en sus repositorios

### A1. Revisar, hacer commit y publicar (Windows, VS Code / GitHub)

1. Revisa los cambios de los dos repos (`mapa-java` y `mapa-react`) en VS Code.
2. Haz commit y push **primero de `mapa-java`** y después de `mapa-react` (el workflow del frontend compila el backend desde `master`).
3. Espera a que terminen los workflows de GitHub Actions de ambos repos (pestaña *Actions*, todo en verde).
4. Anota los **digests** de las imágenes publicadas (en GitHub → *Packages* → `mapa-java` / `mapa-react` → la versión `latest` → `sha256:...`). Pásaselos al administrador: así sabe exactamente qué versión instala y cuál era la anterior.

Comprobación: los dos workflows en verde y dos digests `sha256:` anotados.

### A2. Crear la clave de recuperación GPG (Windows, una sola vez)

Las copias que salen del servidor hacia otro disco van cifradas para **tu** clave. Tú guardas la privada; el servidor solo tiene la pública.

1. Instala Gpg4win (<https://gpg4win.org>), o usa el `gpg` que trae Git for Windows.
2. En PowerShell (si ya creaste la clave, omite `--quick-gen-key`):

   ```powershell
   & "C:\Program Files\GnuPG\bin\gpg.exe" --quick-gen-key "Entre Sitios Recuperacion" default default 3y
   & "C:\Program Files\GnuPG\bin\gpg.exe" --fingerprint "Entre Sitios Recuperacion"
   & "C:\Program Files\GnuPG\bin\gpg.exe" --armor --output entre-sitios-recuperacion.pub.asc --export "Entre Sitios Recuperacion"
   & "C:\Program Files\GnuPG\bin\gpg.exe" --armor --output entre-sitios-recuperacion.PRIVADA.asc --export-secret-keys "Entre Sitios Recuperacion"
   ```

   - Usa `default default` (no solo `ed25519`): hace falta una subclave de **cifrado**.
   - Pon una frase de paso fuerte y guárdala en tu gestor de contraseñas.
3. Guarda `entre-sitios-recuperacion.PRIVADA.asc` y el certificado de revocación (Gpg4win lo crea en `%APPDATA%\gnupg\openpgp-revocs.d\`) **fuera del servidor**: por ejemplo en un USB cifrado guardado en casa y en tu gestor de contraseñas. Nunca en el NAS ni en GitHub.
4. Entrega al administrador **solo** `entre-sitios-recuperacion.pub.asc` y la huella (`fpr`, 40 caracteres).

Comprobación: `& "C:\Program Files\GnuPG\bin\gpg.exe" --list-secret-keys "Entre Sitios Recuperacion"` muestra la clave en tu PC, y el administrador confirma la misma huella.

### A3. Decidir la cuenta administradora

- Si ya tienes cuenta en Entre Sitios, el administrador solo necesita ese correo para `ADMIN_EMAIL` (sin contraseña).
- Si quieres una cuenta nueva solo para administrar, el administrador además pondrá `ADMIN_INITIAL_PASSWORD` **solo al crearla** (mínimo 10 caracteres y máximo 72 bytes UTF-8) y la quitará después. Si la cuenta ya existe, se conserva su contraseña y `ADMIN_INITIAL_PASSWORD` no la cambia.
- Pásaselo por un canal privado. **No lo escribas en ningún YAML del repositorio.**

### A4. Después de la migración (navegador)

1. Entra y revisa tus sitios, visitas, fotos y facturas.
2. En **Ajustes → Administrador** comprueba el panel «Almacenamiento y copias del servidor»:
   - Datos en `/app/data`.
   - Adjuntos con el número que te diga el administrador.
   - «Marca de disco: Comprobada».
   - «Última copia verificada» con fecha de hoy.
3. Descarga una **copia ZIP completa** y guárdala cifrada fuera del NAS. Contiene cuentas y hashes de contraseñas; el JSON no trae fotos ni facturas.

### A5. Prueba de recuperación (cada 3 meses, Windows)

1. Pide al administrador el último `entre-sitios-server-*.zip.gpg` y su `.gpg.sha256` del disco de 1 TB.
2. En PowerShell, dentro de esa carpeta:

   ```powershell
   (Get-FileHash .\entre-sitios-server-XXXX.zip.gpg -Algorithm SHA256).Hash.ToLower()   # debe coincidir con el .gpg.sha256
   gpg --output entre-sitios-server-XXXX.zip --decrypt .\entre-sitios-server-XXXX.zip.gpg
   python mapa-react\deploy\casaos\backup\entre_sitios_backup.py verify .\entre-sitios-server-XXXX.zip
   ```

   `verify` necesita el `.zip.sha256` original al lado. Si no lo tienes, copia `.zip` y `.zip.sha256` desde `/mnt/storage/4tb/app-backups/entre-sitios`.

3. Comprobación completa abriendo la base (Docker Desktop):

   ```powershell
   docker run --rm --network none -v "${PWD}:/check:ro" --entrypoint java ghcr.io/lauraschoerken/mapa-java:latest -jar /app/app.jar verify-backup /check/entre-sitios-server-XXXX.zip
   ```

   Debe terminar con `"ok" : true` y los recuentos de tablas.
4. Borra el `.zip` descifrado cuando termines.

---

## B. Lo que ejecuta el administrador de CasaOS

Todo esto se hace **por SSH en el host CasaOS**, como root (`sudo -i`), salvo lo marcado como «panel de CasaOS».

Reglas que valen para todo el bloque:

- Pon siempre las rutas entre comillas: `"$SRC"`.
- No uses `docker compose down -v`, `docker volume prune`, `docker system prune` ni `rm -rf` sobre rutas de datos.
- No uses la restauración lógica (JSON/ZIP de la app) para trasladar los datos.
- No imprimas el entorno completo de los contenedores (`docker inspect` sin `--format`, `docker exec env`).

### B0. Preparación (sin tocar la app)

```bash
sudo -i
TS=$(date -u +%Y%m%dT%H%M%SZ); echo "$TS"
API=$(docker ps -a --filter name=entre-sitios-api --format '{{.Names}}'); echo "$API"
WEB=$(docker ps -a --filter name=entre-sitios-web --format '{{.Names}}'); echo "$WEB"
timedatectl | grep -i 'time zone'
```

Comprobación:
- `API` y `WEB` muestran **un único** nombre cada uno (esperado `entre-sitios-entre-sitios-api-1` / `-web-1`).
- Anota la zona horaria del host para B7.

Instala lo necesario si falta:

```bash
apt-get install -y gnupg python3 smbclient
```

Clave pública de Laura (fuera de la compartición SMB):

```bash
install -d -o root -g root -m 0700 /etc/entre-sitios /etc/entre-sitios/gnupg
# copia aquí entre-sitios-recuperacion.pub.asc (scp desde el PC de Laura)
gpg --homedir /etc/entre-sitios/gnupg --import /root/entre-sitios-recuperacion.pub.asc
gpg --homedir /etc/entre-sitios/gnupg --list-keys --with-colons | awk -F: '/^fpr/{print $10; exit}'
```

Comprobación: la huella coincide **exactamente** con la que dio Laura.

Descarga las imágenes nuevas sin aplicarlas todavía (no afecta a lo que está corriendo):

```bash
docker pull ghcr.io/lauraschoerken/mapa-java:latest
docker pull ghcr.io/lauraschoerken/mapa-react:latest
docker image inspect --format '{{index .RepoDigests 0}}' ghcr.io/lauraschoerken/mapa-java:latest ghcr.io/lauraschoerken/mapa-react:latest
```

Comprobación: los digests coinciden con los que anotó Laura en A1.

Sustituye `NUEVA_API` en los comandos siguientes por `ghcr.io/lauraschoerken/mapa-java@sha256:...` (el digest nuevo).

### B1. Localizar y proteger lo que existe

1. Montajes del contenedor, sin entorno:

   ```bash
   docker inspect --format '{{json .Mounts}}' "$API" | python3 -m json.tool
   SRC=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Source}}{{end}}{{end}}' "$API")
   printf 'Origen real de /app/data: [%s]\n' "$SRC"
   ```

2. Qué hay en el host y qué ve el contenedor:

   ```bash
   ls -la -- "$SRC" "$SRC/media"
   docker exec "$API" sh -c 'ls -la /app/data /app/data/media'
   find "$SRC/media" -type f | wc -l
   du -sb -- "$SRC"
   ```

3. Discos:

   ```bash
   findmnt -T "$SRC" -o TARGET,SOURCE,FSTYPE,UUID
   df -h -- "$SRC"
   mountpoint /mnt/storage/4tb; findmnt -T /mnt/storage/4tb -o TARGET,SOURCE,FSTYPE,UUID; df -h /mnt/storage/4tb
   mountpoint /mnt/storage/1tb; findmnt -T /mnt/storage/1tb -o TARGET,SOURCE,FSTYPE,UUID; df -h /mnt/storage/1tb
   lsblk -f
   ```

4. Imágenes en uso y etiquetas de reversión:

   ```bash
   for c in "$API" "$WEB"; do docker inspect -f '{{.Name}} {{.Config.Image}} {{.Image}}' "$c"; done | tee "/root/entre-sitios-imagenes-$TS.txt"
   docker tag "$(docker inspect -f '{{.Image}}' "$API")" entre-sitios-rollback/api:pre-4tb
   docker tag "$(docker inspect -f '{{.Image}}' "$WEB")" entre-sitios-rollback/web:pre-4tb
   ```

5. Configuración actual de CasaOS, para poder volver atrás:

   ```bash
   install -d -m 0700 /root/entre-sitios-rollback
   ls /var/lib/casaos/apps/ 2>/dev/null
   cp -a /var/lib/casaos/apps/entre-sitios /root/entre-sitios-rollback/casaos-app-$TS 2>/dev/null || echo "Anota a mano la configuración del panel"
   ```

   No hagas `cat` del fichero: puede contener variables privadas.

Comprobación:
- Existe `mapa.mv.db` y `media/`.
- El recuento de `media` coincide dentro y fuera del contenedor (en la revisión: 3 JPG, unos 7,3 MiB).
- `/mnt/storage/4tb` y `/mnt/storage/1tb` son puntos de montaje de discos distintos (UUID distinto).

> **PARA** si `ls -- "$SRC"` falla o está vacío, pero el contenedor sí ve los datos: **no detengas ni recrees el contenedor**. Avisa a Laura y acordad el rescate desde el contenedor en marcha antes de seguir.

### B2. Copia previa recuperable (H2 cerrado, no por la interfaz)

1. Corta el tráfico y cierra limpiamente solo el backend:

   ```bash
   docker stop "$WEB"
   docker stop --time 60 "$API"
   docker inspect -f 'running={{.State.Running}} exit={{.State.ExitCode}}' "$API"
   docker logs --tail 30 "$API" 2>&1 | grep -Ei 'shutdown|closed|stopp' || true
   ```

   Comprobación: `running=false` y `exit=143` o `exit=0`. El log muestra el cierre del pool (HikariPool shutdown completed), es decir, H2 se cerró.

2. Copia a staging privado y persistente (NVMe, fuera de `/tmp`, fuera de SMB):

   ```bash
   RESCUE=/root/entre-sitios-rescate/$TS
   install -d -m 0700 "$RESCUE" "$RESCUE/data"
   cp -a -- "$SRC/." "$RESCUE/data/"
   (cd "$SRC" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$RESCUE/origen.sha256"
   (cd "$RESCUE/data" && sha256sum -c --quiet ../origen.sha256) && echo "COPIA IDENTICA"
   wc -l < "$RESCUE/origen.sha256"
   ```

   Comprobación: aparece `COPIA IDENTICA` y el número de líneas = `mapa.mv.db` + adjuntos.

3. Inspección de la copia con la versión nueva (solo lectura, sin red):

   ```bash
   docker run --rm --network none --user 0:0 -v "$RESCUE/data:/data:ro" --entrypoint java NUEVA_API \
     -jar /app/app.jar inspect-data /data | tee "$RESCUE/inspect.json"
   ```

   Comprobación:
   - `"ok" : true` y `"missingFiles" : 0`.
   - Recuentos de `places`, `visits`, `visit_attachments`, `app_users` razonables.
   - Guarda `inspect.json`: es la referencia del paso B5.

4. Prueba en una instancia aislada, sin red, sobre **otra** copia:

   ```bash
   TEST=/root/entre-sitios-prueba-$TS
   install -d -m 0700 "$TEST"; cp -a -- "$RESCUE/data" "$TEST/data"
   touch "$TEST/data/.entre-sitios-storage"; chown -R 10001:10001 "$TEST/data"
   docker run -d --name entre-sitios-prueba --network none \
     -e DATA_DIR=/app/data -e MEDIA_DIR=/app/data/media -e STORAGE_REQUIRE_MARKER=true \
     -e DATABASE_URL='jdbc:h2:file:/app/data/mapa;DB_CLOSE_ON_EXIT=FALSE' \
     -v "$TEST/data:/app/data" NUEVA_API
   sleep 60; docker exec entre-sitios-prueba curl -fsS http://127.0.0.1:8082/api/health; echo
   docker logs entre-sitios-prueba 2>&1 | grep -E 'Started|Migrating|ERROR' | head
   docker rm -f entre-sitios-prueba
   ```

   Comprobación: `{"status":"UP"}` y `Started MapaApplication` sin `ERROR`. Si aparece `Migrating schema`, la versión nueva actualizará el esquema; tenlo en cuenta en B8.

5. Segunda copia cifrada en otro disco:

   ```bash
   FPR=<huella de Laura>
   install -d -o root -g root -m 0700 /mnt/storage/1tb/CasaOS-EntreSitios
   tar -C "$RESCUE" -cf - data origen.sha256 inspect.json \
     | gpg --homedir /etc/entre-sitios/gnupg --batch --trust-model always -r "$FPR" -e \
       -o "/mnt/storage/1tb/CasaOS-EntreSitios/rescate-$TS.tar.gpg"
   (cd /mnt/storage/1tb/CasaOS-EntreSitios && sha256sum "rescate-$TS.tar.gpg" > "rescate-$TS.tar.gpg.sha256" && sha256sum -c "rescate-$TS.tar.gpg.sha256")
   ```

   Comprobación: `rescate-...tar.gpg: OK`. Laura puede descifrarlo en su PC con `gpg --decrypt` como en A5.

> **Si cualquier punto de B2 falla:** vuelve a arrancar lo anterior con `docker start "$API"`, espera a que esté sano y después `docker start "$WEB"`. **No reimportes la app.** No borres `$SRC`, `$RESCUE` ni la copia cifrada.

Deja el backend parado si sigues con B3 en la misma ventana.

### B3. Preparar el 4 TB en privado

1. Directorios con permisos mínimos (solo crea lo que falte; no cambies permisos de carpetas existentes de otras apps):

   ```bash
   mountpoint /mnt/storage/4tb
   [ -d /mnt/storage/4tb/appdata ] || install -d -o root -g root -m 0755 /mnt/storage/4tb/appdata
   [ -d /mnt/storage/4tb/app-backups ] || install -d -o root -g root -m 0755 /mnt/storage/4tb/app-backups
   install -d -o 10001 -g 10001 -m 0700 /mnt/storage/4tb/appdata/entre-sitios /mnt/storage/4tb/app-backups/entre-sitios
   install -o 10001 -g 10001 -m 0600 /dev/null /mnt/storage/4tb/app-backups/entre-sitios/.entre-sitios-backups
   install -o root -g root -m 0600 /dev/null /mnt/storage/1tb/CasaOS-EntreSitios/.entre-sitios-offsite
   stat -c '%U:%G %a %n' /mnt/storage/4tb/appdata/entre-sitios /mnt/storage/4tb/app-backups/entre-sitios
   ```

   Comprobación: `10001:10001 700` en ambos. **Nunca `chmod 777`.**

2. Ocultar las rutas a SMB. La compartición `4tb` acepta invitado y fuerza root, así que `0700` no protege por SMB. Localiza todos los recursos que puedan llegar a esas rutas:

   ```bash
   testparm -s 2>/dev/null | grep -E '^\[|path *=|veto files|guest ok|force user'
   grep -rn 'path *=' /etc/samba/
   ```

   Añade en la sección `[global]` de `/etc/samba/smb.conf` (vale para todos los recursos, también los que gestiona CasaOS):

   ```ini
   veto files = /entre-sitios/CasaOS-EntreSitios/
   delete veto files = no
   ```

   Si algún recurso ya tiene su propio `veto files`, añade allí también esos dos nombres. Luego:

   ```bash
   testparm -s >/dev/null && smbcontrol all reload-config
   ```

3. Prueba con un canario **antes** de copiar datos reales:

   ```bash
   install -o 10001 -g 10001 -m 0600 /dev/null /mnt/storage/4tb/appdata/entre-sitios/canario.txt
   smbclient -N //127.0.0.1/4tb -c 'ls appdata\*; ls app-backups\*'
   smbclient -N //127.0.0.1/4tb -c 'get appdata\entre-sitios\canario.txt /tmp/canario'
   smbclient -N //127.0.0.1/4tb -c 'ls appdata\entre-sitios\*'
   ```

   Repite con la IP LAN del servidor (`//192.168.x.x/4tb`) y con **cada** recurso del paso 2 cuya ruta contenga `/mnt/storage/4tb` o `/mnt/storage/1tb` (por ejemplo un recurso sobre `/mnt/storage`).

   Comprobación:
   - `entre-sitios` no aparece en los listados.
   - El `get` y el `ls` dentro fallan con `NT_STATUS_OBJECT_NAME_NOT_FOUND` o `NT_STATUS_ACCESS_DENIED`.
   - `/tmp/canario` no existe.

   Después: `rm -f /mnt/storage/4tb/appdata/entre-sitios/canario.txt /tmp/canario`.

> **PARA** si algún recurso sigue mostrando la carpeta. No copies datos reales hasta que el administrador tenga un destino privado.

Revisa esto también tras actualizar CasaOS (puede regenerar su configuración de Samba).

### B4. Migrar en frío y aplicar los montajes

1. Comprueba que el origen no cambió desde la copia previa y copia en frío:

   ```bash
   docker inspect -f 'running={{.State.Running}}' "$API"          # debe ser false
   (cd "$SRC" && sha256sum -c --quiet "$RESCUE/origen.sha256") && echo "ORIGEN SIN CAMBIOS"
   DST=/mnt/storage/4tb/appdata/entre-sitios
   cp -a -- "$RESCUE/data/." "$DST/"
   chown -R 10001:10001 "$DST"; find "$DST" -type d -exec chmod 0700 {} +; find "$DST" -type f -exec chmod 0600 {} +
   (cd "$DST" && sha256sum -c --quiet "$RESCUE/origen.sha256") && echo "DESTINO IDENTICO"
   install -o 10001 -g 10001 -m 0600 /dev/null "$DST/.entre-sitios-storage"
   ```

   La marca se crea **al final**, cuando los datos ya están completos.

2. Aplica la configuración. Elige **una** opción; nunca las dos a la vez.

   **Opción recomendada: Docker Compose normal gestionado por el administrador.** Es la sintaxis probada; no se ha probado el importador de CasaOS.

   ```bash
   install -d -m 0700 /opt/entre-sitios
   # copia mapa-react/deploy/casaos/EntreSitios.casaos.yaml a /opt/entre-sitios/compose.yaml
   install -m 0600 /dev/null /opt/entre-sitios/.env
   nano /opt/entre-sitios/.env      # ADMIN_EMAIL=<correo de A3>  (y ADMIN_INITIAL_PASSWORD=... solo si la cuenta no existe)
   ```

   - Opcional: fija las imágenes por digest en `compose.yaml` (`image: ghcr.io/lauraschoerken/mapa-java@sha256:...`).
   - La app de CasaOS sigue **parada** (no la arranques desde el panel). Desinstálala solo cuando termine B5, para que nadie la arranque por error.

   ```bash
   cd /opt/entre-sitios
   docker compose -p entre-sitios-4tb config --quiet && echo "YAML OK"
   docker compose -p entre-sitios-4tb up -d
   API=$(docker compose -p entre-sitios-4tb ps -q entre-sitios-api); WEB=$(docker compose -p entre-sitios-4tb ps -q entre-sitios-web)
   ```

   **Opción panel de CasaOS** (solo si el administrador prefiere que lo gestione CasaOS). En *Apps → Entre Sitios → Ajustes*:

   | Campo | Valor |
   |---|---|
   | Imagen API | `ghcr.io/lauraschoerken/mapa-java:latest` (o por digest) |
   | Volumen 1 | Host `/mnt/storage/4tb/appdata/entre-sitios` → Contenedor `/app/data` |
   | Volumen 2 | Host `/mnt/storage/4tb/app-backups/entre-sitios` → Contenedor `/app/backups` |
   | Variables | `DATA_DIR=/app/data`, `DATABASE_URL=jdbc:h2:file:/app/data/mapa;DB_CLOSE_ON_EXIT=FALSE`, `MEDIA_DIR=/app/data/media`, `STORAGE_REQUIRE_MARKER=true`, `STORAGE_LABEL=4 TB`, `BACKUP_DIR=/app/backups`, `BACKUP_ENABLED=false`, `BACKUP_CRON=0 15 2 * * *`, `BACKUP_ZONE=UTC`, `BACKUP_RETENTION=7`, `ADMIN_EMAIL=<correo>` |
   | Usuario | `10001:10001` |

   No uses `ALLOW_NEW_DATABASE`: es una migración, no una instalación nueva. El origen `[object Object]` salió de un importador que no entendió el YAML; si al guardar vuelve a aparecer algo así en B4.3, deshaz y usa la opción Compose.

3. Validación **después de guardar** (en las dos opciones):

   ```bash
   docker inspect -f '{{range .Mounts}}{{.Type}} {{.Source}} -> {{.Destination}}{{println}}{{end}}' "$API"
   findmnt -T /mnt/storage/4tb/appdata/entre-sitios -o TARGET,SOURCE,UUID
   docker exec "$API" sh -c 'test -f /app/data/.entre-sitios-storage && test -f /app/backups/.entre-sitios-backups && echo MARCAS OK'
   docker inspect -f '{{.Config.User}}' "$API"
   docker logs "$API" 2>&1 | grep -E 'Storage check|Started|ERROR' | head
   ```

   Comprobación:
   - Exactamente `bind /mnt/storage/4tb/appdata/entre-sitios -> /app/data` y `bind /mnt/storage/4tb/app-backups/entre-sitios -> /app/backups`.
   - UUID del 4 TB, `MARCAS OK`, usuario `10001:10001` y `Started MapaApplication`.
   - Si el log dice `Storage check failed`, el mensaje explica qué falta. Corrígelo, no lo saltes.

4. Cuenta administradora: si usaste `ADMIN_INITIAL_PASSWORD`, cuando Laura haya entrado borra esa línea del `.env` (o del panel) y recrea la API. El rol se mantiene mientras `ADMIN_EMAIL` siga puesto.

### B5. Verificar antes de devolver el tráfico

Aún sin avisar a nadie:

1. Salud, y que la API abrió **la base migrada**:

   ```bash
   curl -fsS http://127.0.0.1:9877/api/health; echo
   curl -s -o /dev/null -w 'places sin sesion: %{http_code}\n' http://127.0.0.1:9877/api/places    # 401
   docker exec "$API" java -jar /app/app.jar backup-now
   ```

   Comprobación: `"ok":true` y un nombre `entre-sitios-server-...zip`. El `/api/health` correcto por sí solo no demuestra nada; la copia sí lee la base real.

2. Compara con la copia previa:

   ```bash
   N=$(ls -1t /mnt/storage/4tb/app-backups/entre-sitios/entre-sitios-server-*.zip | head -1)
   docker run --rm --network none --user 0:0 -v /mnt/storage/4tb/app-backups/entre-sitios:/check:ro --entrypoint java NUEVA_API \
     -jar /app/app.jar verify-backup "/check/$(basename "$N")"
   grep -E '"(places|visits|visit_attachments|app_users|lists)"' "$RESCUE/inspect.json"
   (cd /mnt/storage/4tb/appdata/entre-sitios && grep ' ./media/' "$RESCUE/origen.sha256" | sha256sum -c --quiet) && echo "ADJUNTOS IDENTICOS"
   find /mnt/storage/4tb/appdata/entre-sitios ! -user 10001 -o -perm /077 | head     # no debe listar nada
   ```

   Comprobación:
   - `"ok" : true`.
   - Mismos recuentos de tablas que `inspect.json`.
   - `ADJUNTOS IDENTICOS`, y ningún fichero con otro dueño o con permisos abiertos.

3. Laura entra (A4): ve sus datos, las fotos se abren y el panel muestra la ruta, la marca y la copia.

4. Los datos sobreviven a recrear el contenedor:

   ```bash
   docker compose -p entre-sitios-4tb up -d --force-recreate   # opción panel: Ajustes → Guardar sin cambios
   ```

   Repite los puntos 1 y 3.

5. Restauración aislada de la copia del servidor:

   ```bash
   install -d -o root -g root -m 0755 /usr/local/lib/entre-sitios
   install -o root -g root -m 0755 entre_sitios_backup.py /usr/local/lib/entre-sitios/   # desde mapa-react/deploy/casaos/backup/
   R=/root/entre-sitios-restauracion-$TS
   python3 /usr/local/lib/entre-sitios/entre_sitios_backup.py extract "$N" "$R/data"
   touch "$R/data/.entre-sitios-storage"; chown -R 10001:10001 "$R/data"
   docker run -d --name entre-sitios-restauracion --network none -e DATA_DIR=/app/data -e MEDIA_DIR=/app/data/media \
     -e STORAGE_REQUIRE_MARKER=true -e DATABASE_URL='jdbc:h2:file:/app/data/mapa;DB_CLOSE_ON_EXIT=FALSE' -v "$R/data:/app/data" NUEVA_API
   sleep 60; docker exec entre-sitios-restauracion curl -fsS http://127.0.0.1:8082/api/health; echo
   docker rm -f entre-sitios-restauracion
   ```

   Comprobación: `{"status":"UP"}`. Después puedes borrar `$R`: es solo la prueba.

6. Activa la copia programada: cambia `BACKUP_ENABLED` a `"true"` (en `compose.yaml` o en el panel) y recrea la API.

   ```bash
   docker logs "$API" 2>&1 | grep 'Server backups scheduled'
   docker exec "$API" java -jar /app/app.jar backup-status
   ```

   Comprobación: `scheduled with cron '0 15 2 * * *' in zone UTC` y `"scheduleEnabled" : true`. Si el destino no estuviera listo, la API no arrancaría y el log diría por qué.

7. Devuelve el tráfico. En la opción Compose, el frontend ya está arriba. Cuando todo esté bien, desinstala la app antigua de CasaOS **sin** borrar `$RESCUE` ni la copia cifrada.

### B6. Si falla: revertir

- **Antes de abrir el tráfico:**
  1. Para lo nuevo: `docker compose -p entre-sitios-4tb stop`, o párala desde el panel.
  2. Si la app antigua de CasaOS sigue existiendo y su `/tmp` sigue intacto: `docker start "$API_ANTIGUA"`, espera a que esté sana y después `docker start "$WEB_ANTIGUA"`.
- **Si `/tmp` ya no está, o la versión nueva migró el esquema** (`Migrating schema` en B2.4): vuelve con la imagen anterior sobre una copia **del rescate**, no sobre los datos ya migrados:

  ```bash
  OLD=/mnt/storage/4tb/appdata/entre-sitios-rollback-$TS
  install -d -o 10001 -g 10001 -m 0700 "$OLD"; cp -a -- "$RESCUE/data/." "$OLD/"; chown -R 10001:10001 "$OLD"
  ```

  En `compose.yaml` pon `image: entre-sitios-rollback/api:pre-4tb` y `image: entre-sitios-rollback/web:pre-4tb`, y en el bind de `/app/data` pon `source: "$OLD"`. Quita `STORAGE_REQUIRE_MARKER` (la versión anterior no lo conoce). Después: `docker compose -p entre-sitios-4tb up -d`.
- **Si ya hubo escrituras después de abrir el tráfico:**
  1. Primero conserva el estado actual: `docker exec "$API" java -jar /app/app.jar backup-now`, para la API y copia `/mnt/storage/4tb/appdata/entre-sitios` completa a `/root/entre-sitios-posterior-$TS`.
  2. Revisa con Laura qué se añadió desde la migración antes de volver a un estado anterior.
  3. Nunca borres el directorio del 4 TB para revertir.
- La reversión **no depende de `/tmp`**: tienes `$RESCUE` en el NVMe, la copia cifrada en el 1 TB y las imágenes etiquetadas `pre-4tb`.

### B7. Envío cifrado a otro disco y backups generales

Instalación (si no la hiciste ya en B5.5), fuera de la compartición SMB:

```bash
install -d -o root -g root -m 0755 /usr/local/lib/entre-sitios
install -o root -g root -m 0755 entre_sitios_backup.py /usr/local/lib/entre-sitios/      # desde mapa-react/deploy/casaos/backup/
install -o root -g root -m 0600 offsite.conf.example /etc/entre-sitios/offsite.conf
nano /etc/entre-sitios/offsite.conf      # GPG_RECIPIENT=<huella>, DEST_UUID=<UUID del 1 TB>
python3 /usr/local/lib/entre-sitios/entre_sitios_backup.py offsite --config /etc/entre-sitios/offsite.conf; echo "exit=$?"
ls -l /mnt/storage/1tb/CasaOS-EntreSitios
```

Comprobación: `OK entre-sitios-server-...zip.gpg`, `exit=0` y ficheros `.zip.gpg` + `.zip.gpg.sha256` con permisos `600`.

Qué hace en cada ejecución:
- Se niega a escribir si el 1 TB no es un punto de montaje, si el UUID no coincide, si falta `.entre-sitios-offsite`, si está en el mismo sistema de archivos que el origen, si falta la clave pública o si no hay espacio.
- Solo recoge copias con `.sha256` y las verifica antes de cifrar.
- Cifra a un temporal, comprueba la estructura GPG, publica con renombrado atómico y escribe el `.gpg.sha256` al final.
- Retención de 30 copias, **solo** si no hubo errores y la última copia es reciente; solo toca sus propios nombres.
- Sale con `3` si no hay copia cifrada de las últimas 30 h (avisa y conserva las anteriores) y con `1` si hubo errores.

Programación (las horas son UTC; si `timedatectl` mostró otra zona, conviértelas):

```bash
cat > /etc/cron.d/entre-sitios-offsite <<'EOF'
40 2 * * * root /usr/bin/python3 /usr/local/lib/entre-sitios/entre_sitios_backup.py offsite --config /etc/entre-sitios/offsite.conf >> /var/log/entre-sitios-offsite.log 2>&1 || logger -p user.err -t entre-sitios-offsite "Copia de Entre Sitios: revisar /var/log/entre-sitios-offsite.log"
EOF
chmod 0644 /etc/cron.d/entre-sitios-offsite
```

Orden final de los trabajos:

| Hora (UTC) | Trabajo |
|---|---|
| 02:15 | Entre Sitios genera y verifica la copia local en `/mnt/storage/4tb/app-backups/entre-sitios` |
| 02:40 | `entre_sitios_backup.py offsite` cifra y copia a `/mnt/storage/1tb/CasaOS-EntreSitios` |
| 03:00 | `run_backups.sh` y `sync_4tb_to_mirror.sh` (sin cambios de horario) |

Qué integramos en el backup general:
- **Nada del árbol vivo.** No añadas `/mnt/storage/4tb/appdata/entre-sitios` al ZIP de `/mnt/storage/4tb/hdd/Backups/backup_config.sh`: comprimir un `.mv.db` abierto no es una copia válida. El backup cifrado de PostgreSQL no se toca.
- Si el administrador quiere que todo cuelgue de `run_backups.sh`, el único paso a añadir es ejecutar el `offsite` anterior (en vez de la entrada de cron) y comprobar su código de salida. Lo que sale del servidor son siempre los `.zip.gpg` ya cifrados y verificados.
- `run_backups.sh` vive en la compartición SMB modificable. Si lo usas, el comando debe llamar al script de `/usr/local/lib/entre-sitios/`; ni el script ni la configuración ni las claves se copian a `/mnt/storage/4tb`.

Qué revisar en el espejo `/DATA/Documents/sync_4tb_to_mirror.sh` (`rsync --delete`):

```bash
grep -n 'rsync' /DATA/Documents/sync_4tb_to_mirror.sh
```

1. Añade exclusiones relativas al origen del rsync. Por ejemplo, si el origen es `/mnt/storage/4tb/`:

   ```
   --exclude=/appdata/entre-sitios/ --exclude=/app-backups/entre-sitios/
   ```

   Son la base viva y las copias sin cifrar.
2. Comprueba que el destino del espejo **no** es `/mnt/storage/1tb` ni contiene `/mnt/storage/1tb/CasaOS-EntreSitios`: un `rsync --delete` borraría el historial cifrado. Si coincide, elige otro destino en `offsite.conf`.
3. El espejo no es historial: el historial está en `CasaOS-EntreSitios` (30 versiones) y en las 7 copias locales.

Recuperación de un paquete cifrado (en el PC de Laura, que es quien tiene la clave privada): pasos de A5. Para restaurarlo en un entorno aislado, sigue B5.5 con el `.zip` descifrado.

### B8. Revisiones periódicas

- **Semanal:**
  - `tail -n 20 /var/log/entre-sitios-offsite.log`;
  - `docker exec "$API" java -jar /app/app.jar backup-status` (`"stale" : false`);
  - o el panel de administración.
- **Tras actualizar CasaOS:** repite la prueba SMB de B3.3 y el `docker inspect` de B4.3.
- **Antes de cada actualización de imagen:**
  1. `backup-now`;
  2. anota los digests;
  3. si el log de la versión nueva muestra `Migrating schema`, guarda la copia anterior: no sirve para la imagen antigua tras la migración.

---

## Qué se ha probado y qué no

- Pruebas automáticas del backend (Maven):
  - captura con borrados y restauraciones simultáneos;
  - ficheros ausentes o alterados;
  - destino sin montar, sin marca, dentro de los datos o lleno;
  - paquetes truncados o manipulados;
  - retención tras un fallo;
  - comprobaciones de arranque;
  - panel solo para administradores;
  - socket local.
- Prueba con **Docker Compose normal** y rutas temporales:
  - arranque bloqueado sin marca;
  - alta nueva;
  - visita con foto y factura;
  - recrear la API conservando datos;
  - `backup-now`, `verify-backup`, `verify` y `extract`;
  - API aislada sobre la copia extraída, con privacidad comprobada;
  - `inspect-data` en frío;
  - arranque bloqueado con `BACKUP_ENABLED=true` y destino ausente.
- `offsite` probado en Debian con GPG real:
  - disco sin montar, sin marca;
  - cifrado, descifrado con la clave privada, verificación y extracción;
  - retención;
  - error que conserva las copias;
  - aviso de antigüedad;
  - clave pública ausente.
- `create_host_path: false` probado con el motor Docker de Linux: con la ruta ausente, Compose se niega a arrancar y no crea nada. Docker Desktop en Windows sí crea la ruta; para eso está la marca.
- **No probado:** el importador ni el panel de CasaOS. Por eso la opción recomendada es Compose normal y B4.3 obliga a comprobar los montajes reales.
