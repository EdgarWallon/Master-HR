"""
Site local de Master-HR : entretien de configuration + tableau de bord des candidatures.

    python outils/serveur.py              # http://localhost:8765, ouvre le navigateur
    python outils/serveur.py --port 9000 --no-browser

Aucune dépendance (bibliothèque standard). Le serveur n'écoute que sur 127.0.0.1 :
rien n'est accessible depuis le réseau, et aucune donnée ne sort de la machine.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import mimetypes
import shutil
import sys
import threading
import urllib.parse
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402

ROOT = commun.ROOT
SITE = ROOT / "site"
SETUP = ROOT / "setup"
QUESTIONS = SETUP / "questions.json"
REPONSES = SETUP / "reponses.json"
FICHIERS_PERSO = ["profil.md", "criteres.md", "style_LM.md", "infos.md"]
TAILLE_MAX = 2_000_000  # octets acceptés dans un POST
VERROU = threading.Lock()  # une seule écriture de fichier à la fois

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def lire_json(p: Path, defaut):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return defaut


def ecrire_json(p: Path, data) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(p)


def lire_texte(p: Path) -> str | None:
    return p.read_text(encoding="utf-8") if p.is_file() else None


class Handler(BaseHTTPRequestHandler):
    server_version = "MasterHR"

    # --- utilitaires ---------------------------------------------------------------
    def log_message(self, fmt, *args):  # journal discret
        if "/api/" in (self.path or "") and self.command == "POST":
            sys.stderr.write("%s %s\n" % (self.command, self.path))

    def _hote_ok(self) -> bool:
        """Protège contre le DNS rebinding et les requêtes d'autres sites."""
        port = self.server.server_address[1]
        autorises = {f"localhost:{port}", f"127.0.0.1:{port}"}
        if self.headers.get("Host", "") not in autorises:
            return False
        origine = self.headers.get("Origin")
        if origine and urllib.parse.urlparse(origine).netloc not in autorises:
            return False
        return True

    def _json(self, data, code=200):
        corps = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corps)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(corps)

    def _erreur(self, code, message):
        self._json({"erreur": message}, code)

    def _fichier(self, p: Path, telecharger=False):
        type_, _ = mimetypes.guess_type(p.name)
        if p.suffix == ".js":
            type_ = "text/javascript"
        corps = p.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", (type_ or "application/octet-stream")
                         + ("; charset=utf-8" if (type_ or "").startswith("text") else ""))
        self.send_header("Content-Length", str(len(corps)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if telecharger:
            self.send_header("Content-Disposition", f'attachment; filename*=UTF-8\'\'{urllib.parse.quote(p.name)}')
        self.end_headers()
        self.wfile.write(corps)

    def _corps(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > TAILLE_MAX:
            raise ValueError("Requête trop grosse")
        if "application/json" not in (self.headers.get("Content-Type") or ""):
            raise ValueError("Content-Type application/json attendu")
        return json.loads(self.rfile.read(n) or b"{}")

    # --- GET ----------------------------------------------------------------------
    def do_GET(self):
        if not self._hote_ok():
            return self._erreur(HTTPStatus.FORBIDDEN, "Hôte non autorisé")
        url = urllib.parse.urlparse(self.path)
        chemin, qs = url.path, urllib.parse.parse_qs(url.query)

        if chemin == "/api/etat":
            rep = lire_json(REPONSES, {})
            return self._json({
                "config_faite": all((ROOT / f).is_file() for f in FICHIERS_PERSO),
                "fichiers": {f: (ROOT / f).is_file() for f in FICHIERS_PERSO},
                "questions_pretes": QUESTIONS.is_file(),
                "entretien_termine": bool(rep.get("terminee")),
                "nb_candidatures": len(commun.lire_suivi()),
            })
        if chemin == "/api/entretien":
            return self._json({
                "questions": lire_json(QUESTIONS, None),
                "reponses": lire_json(REPONSES, {"reponses": {}, "terminee": False}),
            })
        if chemin == "/api/suivi":
            return self._json({"colonnes": commun.COLONNES, "statuts": commun.STATUTS,
                               "lignes": commun.lire_suivi(), "aujourdhui": commun.aujourdhui()})
        if chemin == "/api/candidature":
            d = commun.dossier_candidature((qs.get("dossier") or [""])[0])
            if not d:
                return self._erreur(404, "Dossier introuvable")
            return self._json({
                "dossier": d.name,
                "offre": lire_texte(d / "offre.md"),
                "reponses": lire_texte(d / "reponses.md"),
                "lettre": lire_texte(d / "lettre.md"),
                "fichiers": sorted(p.name for p in d.iterdir()
                                   if p.is_file() and p.suffix.lower() in (".pdf", ".docx")),
            })
        if chemin.startswith("/fichiers/"):
            morceaux = [urllib.parse.unquote(m) for m in chemin.split("/")[2:]]
            if len(morceaux) != 2:
                return self._erreur(404, "Introuvable")
            d = commun.dossier_candidature(morceaux[0])
            if not d:
                return self._erreur(404, "Introuvable")
            p = (d / morceaux[1]).resolve()
            if p.parent != d or not p.is_file() or p.suffix.lower() not in (".pdf", ".docx"):
                return self._erreur(404, "Introuvable")
            return self._fichier(p, telecharger=p.suffix.lower() == ".docx")

        # fichiers statiques du site
        if chemin in ("/", ""):
            chemin = "/index.html"
        p = (SITE / chemin.lstrip("/")).resolve()
        if SITE.resolve() not in p.parents or not p.is_file():
            return self._erreur(404, "Page introuvable")
        return self._fichier(p)

    # --- POST ---------------------------------------------------------------------
    def do_POST(self):
        if not self._hote_ok():
            return self._erreur(HTTPStatus.FORBIDDEN, "Hôte non autorisé")
        try:
            data = self._corps()
        except (ValueError, json.JSONDecodeError) as e:
            return self._erreur(400, str(e))
        chemin = urllib.parse.urlparse(self.path).path

        with VERROU:
            if chemin == "/api/reponses":
                rep = lire_json(REPONSES, {"reponses": {}, "terminee": False})
                if not isinstance(data.get("reponses"), dict):
                    return self._erreur(400, "Champ 'reponses' attendu")
                rep.setdefault("reponses", {}).update(data["reponses"])
                if "terminee" in data:
                    rep["terminee"] = bool(data["terminee"])
                rep["maj"] = dt.datetime.now().isoformat(timespec="seconds")
                ecrire_json(REPONSES, rep)
                return self._json({"ok": True, "maj": rep["maj"]})

            if chemin == "/api/entretien/rouvrir":
                rep = lire_json(REPONSES, {"reponses": {}})
                rep["terminee"] = False
                ecrire_json(REPONSES, rep)
                return self._json({"ok": True})

            if chemin == "/api/entretien/refaire":
                horodatage = dt.datetime.now().strftime("%Y-%m-%d_%H%M%S")
                archives = SETUP / "archives"
                archives.mkdir(parents=True, exist_ok=True)
                for f in (QUESTIONS, REPONSES):
                    if f.is_file():
                        shutil.copy2(f, archives / f"{f.stem}_{horodatage}.json")
                ecrire_json(REPONSES, {"reponses": {}, "terminee": False, "refaire": True,
                                       "maj": dt.datetime.now().isoformat(timespec="seconds")})
                return self._json({"ok": True, "archive": horodatage})

            if chemin == "/api/statut":
                try:
                    r = commun.changer_statut(str(data.get("id", "")), str(data.get("statut", "")))
                except (KeyError, ValueError) as e:
                    return self._erreur(400, str(e))
                return self._json({"ok": True, "ligne": r})

        return self._erreur(404, "Action inconnue")


def main():
    ap = argparse.ArgumentParser(description="Site local Master-HR")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-browser", action="store_true", help="ne pas ouvrir le navigateur")
    args = ap.parse_args()
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    except OSError:
        print(f"Le port {args.port} est déjà utilisé : le site tourne peut-être déjà sur "
              f"http://localhost:{args.port} (sinon : --port 8766).")
        sys.exit(1)
    url = f"http://localhost:{args.port}"
    page = "/entretien.html" if (QUESTIONS.is_file() and not (ROOT / "profil.md").is_file()) else "/"
    print(f"Master-HR tourne sur {url}  (Ctrl+C pour arrêter)")
    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url + page)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt.")


if __name__ == "__main__":
    main()
