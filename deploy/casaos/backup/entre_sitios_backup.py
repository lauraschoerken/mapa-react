#!/usr/bin/env python3
"""Entre Sitios: herramienta del administrador para las copias del servidor.

Solo usa la biblioteca estándar de Python 3 y, para `offsite`, el binario `gpg` del sistema.

  verify  PAQUETE.zip                 Comprueba el .sha256, el manifiesto y la suma de cada entrada.
  extract PAQUETE.zip DIRECTORIO      Verifica y extrae database.json + files/ en un directorio vacío.
  offsite --config FICHERO            Cifra con GPG las copias terminadas y las guarda en otro disco.

La comprobación completa (leer los datos y comparar recuentos) la hace la propia imagen:
  docker run --rm -v "$PWD:/check:ro" --entrypoint java ghcr.io/lauraschoerken/mapa-java@sha256:... \
      -jar /app/app.jar verify-backup /check/PAQUETE.zip

Códigos de salida: 0 correcto, 1 error, 2 uso incorrecto, 3 falta una copia reciente (se conservan las anteriores).
Los mensajes solo incluyen nombres de paquete, tamaños y estados; nunca contenido, correos ni claves.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile

FORMAT = "entre-sitios-server-backup"
NAME = re.compile(r"^entre-sitios-server-(\d{8}T\d{6}Z)\.zip$")
ENCRYPTED = re.compile(r"^entre-sitios-server-(\d{8}T\d{6}Z)\.zip\.gpg$")
KEY = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|pdf)$")
DATABASE = "database.json"
MANIFEST = "manifest.json"
DEST_MARKER = ".entre-sitios-offsite"
INCOMPLETE = ".incomplete-"


class Failure(Exception):
    pass


def log(message):
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    print(f"{stamp} {message}", flush=True)


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def created(name, pattern=NAME):
    match = pattern.match(name)
    return dt.datetime.strptime(match.group(1), "%Y%m%dT%H%M%SZ").replace(tzinfo=dt.timezone.utc) if match else None


def read_sidecar(path, expected_name):
    try:
        with open(path, encoding="ascii") as handle:
            parts = handle.read().strip().split()
    except (OSError, UnicodeDecodeError) as error:
        raise Failure(f"no se puede leer {os.path.basename(path)}") from error
    if len(parts) != 2 or not re.fullmatch(r"[0-9a-f]{64}", parts[0]) or parts[1].lstrip("*") != expected_name:
        raise Failure(f"{os.path.basename(path)} no tiene el formato '<sha256>  <nombre>'")
    return parts[0]


def verify(package, require_sidecar=True):
    """Checks the published package without reading its data. Returns the manifest."""
    name = os.path.basename(package)
    if not NAME.match(name):
        raise Failure(f"{name}: el nombre no corresponde a una copia del servidor")
    sidecar = package + ".sha256"
    if os.path.exists(sidecar):
        if read_sidecar(sidecar, name) != sha256(package):
            raise Failure(f"{name}: la suma del fichero no coincide con {name}.sha256")
    elif require_sidecar:
        raise Failure(f"{name}: falta {name}.sha256 (copia sin terminar)")
    try:
        with zipfile.ZipFile(package) as archive:
            entries = {}
            for info in archive.infolist():
                if info.filename in entries or info.is_dir():
                    raise Failure(f"{name}: entrada duplicada o directorio inesperado")
                entries[info.filename] = info
            if MANIFEST not in entries:
                raise Failure(f"{name}: falta el manifiesto")
            manifest = json.loads(archive.read(MANIFEST))
            if manifest.get("format") != FORMAT or manifest.get("formatVersion") != 2:
                raise Failure(f"{name}: formato de copia desconocido")
            expected = {MANIFEST: None, DATABASE: manifest["database"]}
            for item in manifest.get("files", []):
                if not KEY.match(item["key"]):
                    raise Failure(f"{name}: clave de adjunto no válida en el manifiesto")
                expected["files/" + item["key"]] = item
            if set(entries) != set(expected):
                raise Failure(f"{name}: las entradas del ZIP no coinciden con el manifiesto")
            for entry, item in expected.items():
                if item is None:
                    continue
                digest, size = hashlib.sha256(), 0
                with archive.open(entries[entry]) as handle:
                    for block in iter(lambda: handle.read(1024 * 1024), b""):
                        digest.update(block)
                        size += len(block)
                if size != item["size"] or digest.hexdigest() != item["sha256"]:
                    raise Failure(f"{name}: tamaño o suma incorrectos en {entry}")
    except (zipfile.BadZipFile, KeyError, ValueError, TypeError, OSError) as error:
        raise Failure(f"{name}: paquete dañado o incompleto ({type(error).__name__})") from error
    return manifest


def extract(package, target):
    manifest = verify(package)
    os.makedirs(target, mode=0o700, exist_ok=True)
    if os.listdir(target):
        raise Failure("el directorio de destino debe estar vacío")
    media = os.path.join(target, "files")
    os.mkdir(media, 0o700)
    with zipfile.ZipFile(package) as archive:
        jobs = [(DATABASE, os.path.join(target, "database.json"))]
        jobs += [("files/" + item["key"], os.path.join(media, item["key"])) for item in manifest["files"]]
        for entry, path in jobs:
            descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(descriptor, "wb") as output, archive.open(entry) as source:
                shutil.copyfileobj(source, output, 1024 * 1024)
    return manifest


def load_config(path):
    values = {}
    with open(path, encoding="utf-8") as handle:
        for number, line in enumerate(handle, 1):
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if "=" not in line:
                raise Failure(f"línea {number} de la configuración no válida")
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip('"').strip("'")
    required = ["SOURCE_DIR", "DEST_MOUNT", "DEST_DIR", "GPG_RECIPIENT", "GPG_HOMEDIR"]
    missing = [key for key in required if not values.get(key)]
    if missing:
        raise Failure("faltan en la configuración: " + ", ".join(missing))
    values.setdefault("KEEP", "30")
    values.setdefault("MAX_AGE_HOURS", "30")
    values.setdefault("MIN_FREE_BYTES", str(1024 ** 3))
    values.setdefault("LOCK_FILE", "/run/lock/entre-sitios-offsite.lock")
    values.setdefault("DEST_UUID", "")
    return values


def check_destination(config):
    mount, dest = os.path.realpath(config["DEST_MOUNT"]), os.path.realpath(config["DEST_DIR"])
    if not os.path.ismount(mount):
        raise Failure(f"{mount} no es un punto de montaje: el disco no está montado")
    if os.path.commonpath([mount, dest]) != mount:
        raise Failure("DEST_DIR debe estar dentro de DEST_MOUNT")
    if config["DEST_UUID"]:
        found = subprocess.run(["findmnt", "-n", "-o", "UUID", "--target", mount], capture_output=True, text=True).stdout.strip()
        if found != config["DEST_UUID"]:
            raise Failure("el UUID del disco montado no es el esperado")
    if not os.path.isdir(dest) or not os.path.isfile(os.path.join(dest, DEST_MARKER)):
        raise Failure(f"falta {DEST_MARKER} en DEST_DIR (el administrador la crea al preparar el disco)")
    if os.stat(dest).st_dev == os.stat(os.path.realpath(config["SOURCE_DIR"])).st_dev:
        raise Failure("DEST_DIR está en el mismo sistema de archivos que las copias del servidor")
    return dest


def complete_sources(source):
    copies = []
    for name in os.listdir(source):
        if NAME.match(name) and os.path.isfile(os.path.join(source, name + ".sha256")):
            copies.append(name)
    return sorted(copies, key=created, reverse=True)


def complete_encrypted(dest):
    return sorted((name for name in os.listdir(dest)
                   if ENCRYPTED.match(name) and os.path.isfile(os.path.join(dest, name + ".sha256"))),
                  key=lambda name: created(name, ENCRYPTED), reverse=True)


def gpg(config, *arguments):
    command = ["gpg", "--batch", "--no-tty", "--homedir", config["GPG_HOMEDIR"], *arguments]
    return subprocess.run(command, capture_output=True, text=True)


def write_sidecar(dest, name, digest):
    temporary = os.path.join(dest, f"{INCOMPLETE}{name}.sha256")
    with open(temporary, "w", encoding="ascii") as handle:
        handle.write(f"{digest}  {name}\n")
        handle.flush()
        os.fsync(handle.fileno())
    os.chmod(temporary, 0o600)
    os.replace(temporary, os.path.join(dest, name + ".sha256"))


def send(config, dest, name):
    source = os.path.join(os.path.realpath(config["SOURCE_DIR"]), name)
    verify(source)
    needed = os.path.getsize(source) + int(config["MIN_FREE_BYTES"]) + 16 * 1024 * 1024
    if shutil.disk_usage(dest).free < needed:
        raise Failure(f"{name}: espacio insuficiente en el disco de destino")
    final = name + ".gpg"
    temporary = os.path.join(dest, INCOMPLETE + final)
    try:
        result = gpg(config, "--yes", "--trust-model", "always", "--recipient", config["GPG_RECIPIENT"],
                     "--output", temporary, "--encrypt", source)
        if result.returncode != 0 or not os.path.isfile(temporary):
            reason = next((line for line in reversed(result.stderr.splitlines()) if line.startswith("gpg:")), "")
            raise Failure(f"{name}: falló el cifrado con GPG (código {result.returncode}) {reason[:160]}".rstrip())
        os.chmod(temporary, 0o600)
        with open(temporary, "rb") as handle:
            os.fsync(handle.fileno())
        packets = gpg(config, "--list-packets", temporary)
        encrypted_data = ":encrypted data packet:" in packets.stdout or ":aead encrypted packet:" in packets.stdout
        if ":pubkey enc packet:" not in packets.stdout or not encrypted_data:
            raise Failure(f"{name}: el fichero cifrado no tiene la estructura esperada")
        digest = sha256(temporary)
        os.replace(temporary, os.path.join(dest, final))
        write_sidecar(dest, final, digest)
        if sha256(os.path.join(dest, final)) != digest:
            raise Failure(f"{name}: la copia cifrada cambió tras publicarla")
    finally:
        if os.path.exists(temporary):
            os.remove(temporary)
    log(f"OK {final} ({os.path.getsize(os.path.join(dest, final))} bytes)")


def offsite(config):
    import fcntl  # Unix only: the off-site job runs on the CasaOS host

    os.umask(0o077)
    lock = open(config["LOCK_FILE"], "a")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        log("ERROR ya hay otra ejecución en curso")
        return 1
    source = os.path.realpath(config["SOURCE_DIR"])
    if not os.path.isdir(source) or not os.path.isfile(os.path.join(source, ".entre-sitios-backups")):
        log("ERROR no se encuentra el directorio de copias del servidor o su marca")
        return 1
    try:
        dest = check_destination(config)
    except Failure as error:
        log(f"ERROR {error}; no se toca ninguna copia")
        return 1
    if gpg(config, "--list-keys", config["GPG_RECIPIENT"]).returncode != 0:
        log("ERROR la clave pública del destinatario no está en GPG_HOMEDIR")
        return 1
    for name in os.listdir(dest):
        if name.startswith(INCOMPLETE):
            os.remove(os.path.join(dest, name))
    errors = 0
    keep = max(1, int(config["KEEP"]))
    present = set(complete_encrypted(dest))
    # Only the newest KEEP copies are candidates, so retention never deletes what was just sent.
    for name in complete_sources(source)[:keep]:
        if name + ".gpg" in present:
            continue
        try:
            send(config, dest, name)
        except (Failure, OSError) as error:
            errors += 1
            log(f"ERROR {error}")
    encrypted = complete_encrypted(dest)
    for name in encrypted:
        try:
            if read_sidecar(os.path.join(dest, name + ".sha256"), name) != sha256(os.path.join(dest, name)):
                errors += 1
                log(f"ERROR {name}: la suma no coincide; se conserva para revisarla")
        except Failure as error:
            errors += 1
            log(f"ERROR {error}")
    limit = dt.timedelta(hours=int(config["MAX_AGE_HOURS"]))
    newest = created(encrypted[0], ENCRYPTED) if encrypted else None
    stale = newest is None or dt.datetime.now(dt.timezone.utc) - newest > limit
    if errors == 0 and not stale:
        for name in encrypted[keep:]:
            os.remove(os.path.join(dest, name + ".sha256"))
            os.remove(os.path.join(dest, name))
            log(f"Retención: eliminado {name}")
    else:
        log("Retención omitida: hubo errores o no hay una copia reciente")
    if stale:
        log(f"AVISO no hay copia cifrada de las últimas {config['MAX_AGE_HOURS']} horas; se conservan las anteriores")
        return 3 if errors == 0 else 1
    log(f"Estado: {len(encrypted[:keep])} copias cifradas, la más reciente {encrypted[0]}")
    return 1 if errors else 0


def main(argv=None):
    parser = argparse.ArgumentParser(description="Copias del servidor de Entre Sitios")
    commands = parser.add_subparsers(dest="command", required=True)
    check = commands.add_parser("verify", help="comprueba un paquete .zip publicado")
    check.add_argument("package")
    unpack = commands.add_parser("extract", help="verifica y extrae en un directorio vacío")
    unpack.add_argument("package")
    unpack.add_argument("target")
    remote = commands.add_parser("offsite", help="cifra y copia a otro disco")
    remote.add_argument("--config", required=True)
    arguments = parser.parse_args(argv)
    try:
        if arguments.command == "verify":
            manifest = verify(arguments.package)
            log(f"OK {os.path.basename(arguments.package)}: {len(manifest['files'])} adjuntos, datos en versión {manifest.get('snapshotVersion')}")
            return 0
        if arguments.command == "extract":
            manifest = extract(arguments.package, arguments.target)
            log(f"OK extraído: database.json y {len(manifest['files'])} adjuntos en files/")
            return 0
        return offsite(load_config(arguments.config))
    except Failure as error:
        log(f"ERROR {error}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
