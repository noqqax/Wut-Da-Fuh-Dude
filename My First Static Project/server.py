import json
import os
import time
import hashlib
from http.server import HTTPServer, SimpleHTTPRequestHandler

PORT = 8000
REKOR_DOSYA = "rekor.json"

# --- Anti-cheat kurallari ---
MAX_ARTIS = 1          # /kaydet her cagrida en fazla +1 artabilir
MIN_TIKLAMA_ARALIGI = 0.04  # saniye: iki kayit arasi bundan kisaysa bot/otomasyon


def rekorlari_oku():
    if os.path.exists(REKOR_DOSYA):
        with open(REKOR_DOSYA, "r", encoding="utf-8") as f:
            try:
                veri = json.load(f)
            except json.JSONDecodeError:
                veri = {}
    else:
        veri = {}
    if not isinstance(veri, dict) or "accounts" not in veri:
        veri = {"accounts": {}}
    return veri


def rekorlari_yaz(veri):
    with open(REKOR_DOSYA, "w", encoding="utf-8") as f:
        json.dump(veri, f, indent=2)


def yeni_hesap(ip):
    return {
        "ip": ip,
        "record": 0,
        "banned": False,
        "ban_reason": "",
        "last_save": 0.0
    }


class RekorHandler(SimpleHTTPRequestHandler):

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".mp3": "audio/mpeg",
    }

    def _json_gonder(self, veri, kod=200):
        govde = json.dumps(veri).encode("utf-8")
        self.send_response(kod)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(govde)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(govde)

    def _istek_govdesi(self):
        uzunluk = int(self.headers.get("Content-Length", 0))
        if uzunluk == 0:
            return {}
        ham = self.rfile.read(uzunluk)
        try:
            return json.loads(ham)
        except json.JSONDecodeError:
            return {}

    def _istemci_ip(self):
        return self.client_address[0]

    def _hesap_kimligi(self, cihaz):
        ip = self._istemci_ip()
        ham = f"{ip}|{cihaz}"
        return hashlib.sha256(ham.encode("utf-8")).hexdigest()[:16]

    def _hesabi_al(self, veri, hesap):
        if hesap not in veri["accounts"]:
            veri["accounts"][hesap] = yeni_hesap(self._istemci_ip())
        h = veri["accounts"][hesap]
        # Eski kayitlarda eksik alan olabilir, tamamla
        for k, v in yeni_hesap(self._istemci_ip()).items():
            h.setdefault(k, v)
        return h

    def _banla(self, veri, h, sebep):
        h["banned"] = True
        h["ban_reason"] = sebep
        rekorlari_yaz(veri)

    def do_POST(self):
        govde = self._istek_govdesi()
        cihaz = govde.get("device", "")
        hesap = self._hesap_kimligi(cihaz)
        veri = rekorlari_oku()
        h = self._hesabi_al(veri, hesap)

        # BANLIYSA her istege ayni cevap - hicbir sey yapma
        if h.get("banned"):
            self._json_gonder({
                "account": hesap,
                "banned": True,
                "ban_reason": h.get("ban_reason", "cheating")
            })
            return

        if self.path == "/hesap":
            rekorlari_yaz(veri)
            self._json_gonder({
                "account": hesap,
                "record": h["record"],
                "banned": False
            })

        elif self.path == "/kaydet":
            yeni = govde.get("tiklama", 0)
            try:
                yeni = int(yeni)
            except (ValueError, TypeError):
                yeni = 0

            simdi = time.time()
            onceki = h["record"]
            fark = yeni - onceki

            # --- ANTI-CHEAT KONTROLLERI ---
            sebep = None
            if yeni < 0:
                sebep = "negative count"
            elif fark > MAX_ARTIS:
                # Tek istekte 1'den fazla artis = sahte istek / injection
                sebep = f"impossible jump (+{fark})"
            elif fark < 0:
                sebep = "count went backwards"
            elif fark == MAX_ARTIS and (simdi - h["last_save"]) < MIN_TIKLAMA_ARALIGI:
                # Insan ustu hiz = bot
                sebep = "superhuman click speed"

            if sebep:
                self._banla(veri, h, sebep)
                self._json_gonder({
                    "account": hesap,
                    "banned": True,
                    "ban_reason": sebep
                })
                return

            # Temiz: kaydet
            h["record"] = yeni
            h["ip"] = self._istemci_ip()
            h["last_save"] = simdi
            rekorlari_yaz(veri)
            self._json_gonder({"durum": "kaydedildi", "record": yeni, "banned": False})

        elif self.path == "/sifirla":
            h["record"] = 0
            rekorlari_yaz(veri)
            self._json_gonder({"durum": "sifirlandi", "record": 0, "banned": False})

        else:
            self._json_gonder({"hata": "bilinmeyen adres"}, 404)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()


if __name__ == "__main__":
    print(f"Server running:  http://localhost:{PORT}")
    print("Stop with: Ctrl + C")
    HTTPServer(("", PORT), RekorHandler).serve_forever()
