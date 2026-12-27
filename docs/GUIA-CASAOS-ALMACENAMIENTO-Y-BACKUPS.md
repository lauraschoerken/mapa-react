# Entre Sitios en CasaOS: instalación, almacenamiento y copias

Los datos viven en tres sitios del servidor:

| Qué | En el servidor | En el contenedor |
|---|---|---|
| Base PostgreSQL 16 | `/DATA/AppData/entre-sitios/postgres` | `entre-sitios-db:/var/lib/postgresql/data` |
| Fotos y facturas | `/mnt/storage/4tb/hdd/EntreSitios` | `entre-sitios-api:/app/media` |
| Copias verificadas | `/mnt/storage/4tb/hdd/Backups/entre-sitios` | `entre-sitios-api:/app/backups` |

**Las facturas y las copias contienen datos privados.** Comprueba que ninguna carpeta compartida de la red las enseña a invitados.

## Instalar por primera vez

1. Publica primero `mapa-java` y después `mapa-react` desde `master`, y espera a que los dos workflows terminen en verde. Solo `master` publica versión, etiqueta y `latest`.
2. Comprueba que `/mnt/storage/4tb` es el disco esperado y está montado (`findmnt /mnt/storage/4tb`). No crees carpetas en un punto de montaje vacío.
3. Crea las carpetas y las marcas:

   ```bash
   sudo install -d -m 0700 /DATA/AppData/entre-sitios /DATA/AppData/entre-sitios/postgres
   sudo install -d -m 0700 -o 10001 -g 10001 /mnt/storage/4tb/hdd/EntreSitios /mnt/storage/4tb/hdd/Backups/entre-sitios
   sudo install -m 0600 -o 10001 -g 10001 /dev/null /mnt/storage/4tb/hdd/EntreSitios/.entre-sitios-storage
   sudo install -m 0600 -o 10001 -g 10001 /dev/null /mnt/storage/4tb/hdd/Backups/entre-sitios/.entre-sitios-backups
   ```

   La app nunca crea las marcas: si faltan, el disco no está montado y no arranca.
4. Importa `deploy/casaos/EntreSitios.casaos.yaml` y rellena las variables. No las guardes en Git:
   - `DATABASE_PASSWORD`: larga y aleatoria. Es la misma en la base y en la API. Cambiarla después en el YAML no la cambia dentro de PostgreSQL.
   - `ADMIN_EMAIL` y, si la cuenta no existe, `ADMIN_INITIAL_PASSWORD`. Solo se usa al crearla; quítala después.
   - `ALLOW_NEW_DATABASE=true` **solo en el primer arranque**. Después, `false`: así una base vacía por un disco sin montar detiene la app en vez de empezar de cero.

   Comprueba los montajes reales con el comando que aparece al principio del YAML; el importador de CasaOS puede cambiarlos.
5. Entra, guarda un sitio con foto y factura, recrea la app y confirma que siguen ahí. Haz una copia a mano y compruébala:

   ```bash
   docker exec <contenedor-api> java -jar /app/app.jar backup-now
   docker exec <contenedor-api> java -jar /app/app.jar verify-backup /app/backups/<copia>.zip
   ```

   Cuando funcione, pon `BACKUP_ENABLED: 'true'`. La copia se hace cada día a las 02:15 UTC y se guardan 7.

## Qué contiene una copia

`entre-sitios-server-AAAAMMDDTHHMMSSZ.zip`:

```
manifest.json          formato, versiones, recuentos por tabla, tamaño y SHA-256 de todo
database.json          todos los datos, sin las sesiones abiertas
files/<adjunto>        cada foto o factura una sola vez
```

Los datos y los adjuntos son del mismo instante. La copia se verifica entera antes de publicarse y el `.sha256` se escribe al final: **una copia sin `.sha256` está incompleta**. Si falla, no se borra ninguna anterior.

En **Ajustes → Administrador** se ven el espacio libre, las marcas y la última copia verificada. El administrador puede descargar allí el mismo ZIP cuando quiera.

## Restaurar

- **Desde la web:** Ajustes → Administrador → «Revisar una copia JSON o ZIP». Admite tanto el ZIP descargado como una copia del servidor, hasta 500 MB. Se cierran todas las sesiones.
- **En un servidor nuevo:** instala la app vacía con el mismo `ADMIN_EMAIL`, entra y restaura con «Reemplazar toda la base de datos». Las contraseñas serán las de la copia.
- **Más de 500 MB, 50 MB de datos o 100.000 registros:** la web no la admite. Usa un volcado de PostgreSQL y copia la carpeta de adjuntos con la API parada:

  ```bash
  docker exec <contenedor-db> pg_dump -U entre_sitios -d entre_sitios -Fc > mapa.dump
  docker exec -i <contenedor-db> pg_restore -U entre_sitios -d entre_sitios --clean --if-exists < mapa.dump
  ```

- **Desde la versión antigua con H2:** descarga allí la copia ZIP y restáurala en la nueva.

No copies la carpeta de PostgreSQL con la base en marcha: esa copia no sirve.

## Copia cifrada en otro disco (opcional)

`deploy/casaos/backup/entre_sitios_backup.py` comprueba (`verify`), extrae (`extract`) y cifra con GPG (`offsite`) las copias terminadas.

1. Crea la clave en tu PC, no en el servidor, y guarda la privada fuera de él:

   ```powershell
   gpg --quick-gen-key "Entre Sitios Recuperacion" default default 3y
   gpg --armor --output entre-sitios-recuperacion.pub.asc --export "Entre Sitios Recuperacion"
   ```

2. En el servidor, importa solo la pública en `/etc/entre-sitios/gnupg` y copia `offsite.conf.example` a `/etc/entre-sitios/offsite.conf` (root, `0600`) con la huella y el disco de destino.
3. Crea la marca `.entre-sitios-offsite` en el destino, ejecuta `offsite --config /etc/entre-sitios/offsite.conf` a mano y prueba a descifrar una copia en tu PC antes de confiar en ella.

## Si algo falla

| Síntoma | Qué mirar |
|---|---|
| La API no arranca y habla de la marca | El disco de 4 TB no está montado o falta `.entre-sitios-storage` |
| La API no arranca y dice que la base está vacía | La carpeta de PostgreSQL no es la buena. No pongas `ALLOW_NEW_DATABASE` sin comprobarlo |
| «El destino de copias no tiene su marca» | Disco de copias sin montar |
| Un adjunto falta o no coincide | No borres copias antiguas: recupéralo de una anterior con `extract` |
| Alguien ha olvidado su contraseña | Ajustes → Administrador → Cuentas: pon una nueva. Se cierran sus sesiones |
