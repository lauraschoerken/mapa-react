import argparse
import datetime
import http.cookiejar
import json
import os
import re
import struct
import zlib
import urllib.error
import urllib.parse
import urllib.request


class Client:
    def __init__(self, base):
        self.base = base.rstrip("/") + "/api"
        self.cookies = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.cookies)
        )
        self.csrf = None

    def refresh(self):
        self.csrf = self.request("GET", "/auth/csrf")

    def request(self, method, path, body=None, status=200, form=False, csrf=True, files=None, raw=False):
        headers = {}
        data = None
        if method != "GET" and csrf:
            if self.csrf is None:
                self.refresh()
            headers[self.csrf["headerName"]] = self.csrf["token"]
        if files is not None:
            boundary = "EntreSitios" + os.urandom(16).hex()
            parts = []
            for name, value in (body or {}).items():
                parts.append((f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n').encode())
            for name, filename, mime, content in files:
                parts.append((f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{filename}"\r\nContent-Type: {mime}\r\n\r\n').encode() + content + b"\r\n")
            data = b"".join(parts) + f"--{boundary}--\r\n".encode()
            headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
        elif body is not None:
            data = (
                urllib.parse.urlencode(body) if form else json.dumps(body)
            ).encode("utf-8")
            headers["Content-Type"] = (
                "application/x-www-form-urlencoded" if form else "application/json"
            )
        request = urllib.request.Request(
            self.base + path, data=data, headers=headers, method=method
        )
        try:
            response = self.opener.open(request, timeout=20)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            payload = response.read()
            assert response.status == status, (
                f"{method} {path}: expected {status}, got {response.status}"
            )
            if status == 204:
                assert not payload, f"{path}: 204 response must be empty"
                return None
            if raw:
                return payload
            assert "application/json" in response.headers.get("Content-Type", ""), (
                f"{path}: API returned non-JSON content"
            )
            return json.loads(payload)

    def login(self, email, password):
        self.refresh()
        self.request(
            "POST", "/auth/login",
            {"email": email, "password": password}, status=204, form=True,
        )
        self.refresh()
        return self.request("GET", "/auth/me")


OWNER = "owner@example.test"
RECIPIENT = "recipient@example.test"
ADMIN = "admin@example.test"


def photo():
    def chunk(name, data):
        return struct.pack(">I", len(data)) + name + data + struct.pack(">I", zlib.crc32(name + data))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(b"\x00\x55\xaa\x00")) + chunk(b"IEND", b""))


def is_webp(data):
    return data[:4] == b"RIFF" and data[8:12] == b"WEBP"


def web_assets(base):
    with urllib.request.urlopen(base.rstrip("/") + "/", timeout=20) as response:
        html = response.read().decode("utf-8")
        assert response.status == 200 and '<div id="root">' in html
    scripts = re.findall(r'src="(/assets/[^"]+\.js)"', html)
    assert scripts, "Built frontend entry point is missing"
    for script in scripts:
        with urllib.request.urlopen(base.rstrip("/") + script, timeout=20) as response:
            assert response.status == 200
            assert "javascript" in response.headers.get("Content-Type", "")
            assert len(response.read()) > 10000, "JavaScript returned a SPA fallback"
    with urllib.request.urlopen(base.rstrip("/") + "/icon.svg", timeout=20) as response:
        assert response.status == 200 and b"<svg" in response.read()


def place(name, latitude, longitude, **extra):
    return {
        "name": name, "category": "CAFE", "address": "Santiago QA",
        "latitude": latitude, "longitude": longitude, "status": "WANT_TO_GO",
        "notes": "", "favorite": False, "recurrent": False, **extra,
    }


def verify(base, password):
    owner, recipient, admin = Client(base), Client(base), Client(base)
    assert owner.login(OWNER, password)["admin"] is False
    assert recipient.login(RECIPIENT, password)["admin"] is False
    assert admin.login(ADMIN, password)["admin"] is True
    sites = {site["name"]: site for site in owner.request("GET", "/places")}
    assert len(sites) == 3, "Places were lost or duplicated after restore/restart"
    cafe, shop = sites["QA cafe"], sites["QA shop"]
    assert cafe["favorite"] and cafe["recurrent"]
    assert cafe["ratings"]["visitCount"] == 1 and cafe["ratings"]["overall"] == 2
    assert cafe["addressParts"]["city"] == "Santiago"
    assert shop["customCategoryName"] == "QA category"
    assert shop["status"] == "VISITED" and shop["ratings"]["visitCount"] == 0
    visits = owner.request("GET", f'/places/{cafe["id"]}/visits')
    assert visits[0]["cost"] == 12.34 and visits[0]["serviceRating"] == 3
    attachments = visits[0]["attachments"]
    assert [item["kind"] for item in attachments] == ["PHOTO", "RECEIPT"]
    assert owner.request("GET", attachments[0]["url"].removeprefix("/api"), raw=True) == photo()
    recipient.request("GET", attachments[1]["url"].removeprefix("/api"), status=404)
    routes = owner.request("GET", "/routes")
    assert len(routes) == 1 and routes[0]["completed"]
    assert routes[0]["mode"] == "WALKING" and routes[0]["notes"] == "QA completed"
    assert routes[0]["stopIds"] == [cafe["id"], shop["id"]]
    checkins = owner.request("GET", "/checkins")
    assert len(checkins) == 1 and checkins[0]["placeId"] == shop["id"]
    lists = {item["name"]: item for item in owner.request("GET", "/lists")}
    assert set(lists) == {"QA No volver", "QA Tiendas", "QA import"}
    assert len(lists["QA No volver"]["placeIds"]) == 2
    assert lists["QA No volver"]["icon"] == "ban"
    assert len(lists["QA Tiendas"]["placeIds"]) == 1
    assert len(lists["QA import"]["placeIds"]) == 1
    assert len(owner.request("GET", "/groups")) == 1
    received = recipient.request("GET", "/shared")
    assert len(received) == 1 and received[0]["rating"] == 2
    assert [item["kind"] for item in received[0]["attachments"]] == ["PHOTO"]
    assert is_webp(recipient.request("GET", received[0]["attachments"][0]["url"].removeprefix("/api"), raw=True))
    assert "QA companions" not in json.dumps(received)
    assert "QA private" not in json.dumps(received)
    assert recipient.request("GET", "/places") == []
    recipient.request("GET", f'/places/{cafe["id"]}/visits', status=404)
    recipient.request("GET", "/admin/backup", status=403)
    snapshot = admin.request("GET", "/admin/backup")
    assert snapshot["format"] == "entre-sitios-backup"
    assert snapshot["version"] == 4 and len(snapshot["tables"]) == 18
    return owner, recipient, admin


def seed(base, password):
    anonymous, owner, recipient, admin = (
        Client(base), Client(base), Client(base), Client(base)
    )
    assert anonymous.request("GET", "/health") == {"status": "UP"}
    assert not list(anonymous.cookies), "Health probe created a session"
    anonymous.request("GET", "/places", status=401)
    anonymous.request(
        "POST", "/admin/users",
        {"email": OWNER, "displayName": "QA owner", "password": password},
        status=403, csrf=False,
    )
    assert admin.login(ADMIN, password)["admin"] is True
    initial = admin.request("GET", "/admin/backup")["tables"]
    assert len(initial["app_users"]) == 1 and initial["app_users"][0]["email"] == ADMIN
    assert all(not rows for table, rows in initial.items() if table != "app_users"), (
        "Smoke tests require an empty isolated database, not existing user data"
    )
    for client, email, name in (
        (owner, OWNER, "QA owner"), (recipient, RECIPIENT, "QA recipient")
    ):
        admin.request(
            "POST", "/admin/users",
            {"email": email, "displayName": name, "password": password}, status=201,
        )
        assert client.login(email, password)["admin"] is False
    owner.request("PATCH", "/auth/me", {"displayName": "QA owner", "username": "QAowner"})
    second = Client(base)
    assert second.login("qaOWNER", password)["email"] == OWNER
    assert len(owner.request("GET", "/auth/sessions")) == 2
    assert owner.request("DELETE", "/auth/sessions")["closed"] == 1
    second.request("GET", "/auth/me", status=401)
    owner.request("GET", "/admin/users", status=403)
    assert admin.login(ADMIN, password)["admin"] is True
    category = owner.request("POST", "/categories", {"name": "QA category"}, status=201)
    first_list = owner.request("POST", "/lists", {"name": "QA No volver"})
    second_list = owner.request("POST", "/lists", {"name": "QA Tiendas"})
    cafe = owner.request("POST", "/places/entry", {
        "place": place("QA cafe", 42.88, -8.54, notes="QA private",
                       favorite=True, recurrent=True, addressParts={
                           "street": "QA road", "number": "1", "district": "",
                           "city": "Santiago", "region": "Galicia",
                           "postalCode": "15701", "country": "Spain", "extra": "",
                       }),
        "visit": {
            "visitedOn": datetime.date.today().isoformat(), "rating": 2,
            "foodRating": 1, "atmosphereRating": 6, "serviceRating": 3,
            "companions": "QA companions", "notes": "QA private",
            "cost": 12.34, "wouldReturn": False,
        },
        "includeNotes": False, "listIds": [first_list, second_list],
    }, status=201)
    shop = owner.request("POST", "/places",
                         place("QA shop", 42.89, -8.53, category="CUSTOM",
                               customCategoryId=category["id"]), status=201)
    route = owner.request("POST", "/routes", {
        "name": "QA walk", "stopIds": [cafe["id"], shop["id"]], "mode": "WALKING",
    }, status=201)
    owner.request("PUT", f'/routes/{route["id"]}/progress',
                  {"completed": True, "notes": "QA completed"}, status=204)
    group = owner.request("POST", "/groups", {"name": "QA group"}, status=201)
    recipient.request("POST", "/groups/join", {"inviteCode": group["inviteCode"]})
    owner.request("POST", f'/groups/{group["id"]}/places',
                  {"placeId": cafe["id"]}, status=201)
    visit = owner.request("GET", f'/places/{cafe["id"]}/visits')[0]
    owner.request("POST", f'/places/{cafe["id"]}/visits/{visit["id"]}/attachments',
                  files=[("photos", "bad.png", "image/png", b"not an image")], status=400)
    owner.request("POST", f'/places/{cafe["id"]}/visits/{visit["id"]}/attachments',
                  files=[("photos", "photo.png", "image/png", photo()),
                         ("receipts", "bill.pdf", "application/pdf", b"%PDF-1.7\nQA receipt\n%%EOF")], status=204)
    owner.request("POST", f'/places/{cafe["id"]}/visits/{visit["id"]}/share',
                  {"recipientEmail": RECIPIENT, "includeNotes": False, "includePhotos": True, "includeReceipts": False}, status=201)
    owner.request("PUT", f"/lists/{first_list}", {"name": "QA No volver", "icon": "ban"}, status=204)
    owner.request("PUT", f"/lists/{first_list}/sharing",
                  {"publicEnabled": True, "emails": [RECIPIENT], "groupIds": []},
                  status=204)
    token = next(item for item in owner.request("GET", "/lists")
                 if item["id"] == first_list)["publicToken"]
    public = anonymous.request("GET", f"/public/lists/{token}")
    assert len(public["places"]) == 1
    assert "QA private" not in json.dumps(public)
    assert "ratings" not in json.dumps(public)
    recipient.request("GET", f"/lists/{first_list}", status=404)
    inbox = recipient.request("GET", "/invitations")
    assert [item["id"] for item in inbox["lists"]] == [first_list]
    recipient.request("POST", f"/invitations/lists/{first_list}", {"accept": True}, status=204)
    assert recipient.request("GET", "/invitations")["lists"] == []
    shared = recipient.request("GET", f"/lists/{first_list}")
    review = shared["places"][0]["reviews"][0]
    assert review["rating"] == 2 and review["foodRating"] == 1
    assert "QA companions" not in json.dumps(shared) and "12.34" not in json.dumps(shared)
    assert [file["kind"] for file in review["photos"]] == ["PHOTO"]
    # Quien no es el autor recibe una copia WebP sin los metadatos de la camara.
    assert is_webp(recipient.request("GET", review["photos"][0]["url"].removeprefix("/api"), raw=True))
    recipient.request("PUT", f"/lists/{first_list}", {"name": "Forbidden"}, status=404)
    owner.request("POST", f"/lists/{first_list}/places",
                  {"placeId": shop["id"]}, status=204)
    assert len(anonymous.request("GET", f"/public/lists/{token}")["places"]) == 2
    owner.request("PUT", f"/lists/{first_list}/sharing",
                  {"publicEnabled": False, "emails": [], "groupIds": [group["id"]]},
                  status=204)
    anonymous.request("GET", f"/public/lists/{token}", status=404)
    recipient.request("GET", f"/lists/{first_list}")
    recipient.request("DELETE", f'/groups/{group["id"]}/membership', status=204)
    recipient.request("GET", f"/lists/{first_list}", status=404)
    owner.request("POST", f'/places/{shop["id"]}/checkins',
                  {"latitude": 42.89, "longitude": -8.53, "accuracy": 4}, status=409)
    owner.request("PUT", "/presence/settings", {"mode": "ASK"}, status=204)
    owner.request("POST", f'/places/{shop["id"]}/checkins',
                  {"latitude": 42.88, "longitude": -8.53, "accuracy": 4}, status=400)
    position = {"latitude": 42.89, "longitude": -8.53, "accuracy": 4}
    checkin = owner.request("POST", f'/places/{shop["id"]}/checkins', position)
    assert owner.request("POST", f'/places/{shop["id"]}/checkins', position) == checkin
    owner.request("POST", "/import", {
        "places": [{"place": place("QA imported", 42.9, -8.5)}],
        "routes": [], "listName": "QA import",
    }, status=201)
    snapshot = admin.request("GET", "/admin/backup")
    archive = admin.request("GET", "/admin/backup/archive", raw=True)
    assert archive.startswith(b"PK")
    assert admin.request("POST", "/admin/backup/archive/preview", files=[("file", "backup.zip", "application/zip", archive)])["rows"] > 0
    assert admin.request("POST", "/admin/backup/preview", snapshot)["rows"] > 0
    for mode in ("MERGE", "REPLACE"):
        if mode == "MERGE":
            admin.request("POST", "/admin/backup/restore", {"backup": snapshot, "mode": mode, "confirmation": "RESTAURAR"})
        else:
            admin.request("POST", "/admin/backup/archive/restore", {"mode": mode, "confirmation": "RESTAURAR"},
                          files=[("file", "backup.zip", "application/zip", archive)])
        for client in (admin, owner, recipient):
            client.request("GET", "/auth/me", status=401)
        admin.login(ADMIN, password)
        if mode == "MERGE":
            owner.login(OWNER, password)
            assert len(owner.request("GET", "/places")) == 6
    verify(base, password)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("url")
    parser.add_argument("--phase", choices=("seed", "verify"), default="seed")
    args = parser.parse_args()
    password = os.environ["ADMIN_INITIAL_PASSWORD"]
    web_assets(args.url)
    if args.phase == "seed":
        seed(args.url, password)
    else:
        verify(args.url, password)
    print(f"Full-stack {args.phase} passed: UI assets, sessions, privacy, lists, "
          "reviews, routes, presence, import and complete restore.")


if __name__ == "__main__":
    main()
