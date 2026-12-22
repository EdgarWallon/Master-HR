"""
Site local de Master-HR : accueil (dépôt du CV et des lettres), entretien, offres en cartes,
suivi des candidatures.

    python app/outils/serveur.py          # http://localhost:8765, ouvre le navigateur
    python app/outils/serveur.py --port 9000 --no-browser

Le site ne fait pas le travail lui-même : il dépose des demandes (mes_donnees/etat/taches.json) que Claude,
à l'écoute dans Claude Code (app/outils/attendre.py), traite puis met à jour.

Aucune dépendance (bibliothèque standard). Le serveur n'écoute que sur 127.0.0.1 :
rien n'est accessible depuis le réseau, et aucune donnée ne sort de la machine.
"""
from __future__ import annotations

import argparse
import contextlib
import datetime as dt
import json
import mimetypes
import re
import shutil
import sys
import threading
import time
import urllib.parse
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402
import questions  # noqa: E402
import voix  # noqa: E402

ROOT = commun.ROOT
SITE = commun.APP / "site"
SETUP = commun.SETUP
QUESTIONS = SETUP / "questions.json"
REPONSES = SETUP / "reponses.json"
FICHIERS_PERSO = commun.FICHIERS_PROFIL
TAILLE_MAX_JSON = 2_000_000
TAILLE_MAX_FICHIER = 15_000_000
DELAI_ANNULATION = 8  # secondes avant que Claude prenne une candidature demandée
DEMARRE = time.time()  # le hook compare à la date des scripts pour relancer un serveur périmé
EXTENSIONS = {".pdf", ".docx", ".doc", ".odt", ".txt", ".md", ".rtf"}

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

lire_json, ecrire_json = commun.lire_json, commun.ecrire_json


def lire_texte(p: Path) -> str | None:
    return p.read_text(encoding="utf-8") if p.is_file() else None


def nom_propre(nom: str) -> str:
    nom = Path(nom.replace("\\", "/")).name
    nom = re.sub(r"[^\w .,()'&+-]", "_", nom).strip(" .")
    return nom[:120] or "fichier"


def etape() -> str:
    dossier = commun.fichiers_dossier()
    rep = lire_json(REPONSES, {})
    taches = commun.lire_taches()
    actives = {t["type"] for t in taches if t["statut"] in ("en_attente", "en_cours")}
    if all((commun.DONNEES / f).is_file() for f in FICHIERS_PERSO) and not rep.get("refaire"):
        return "pret"
    if actives & {"generer_profil"}:
        return "generation"
    if actives & {"analyser_profil", "refaire_entretien"}:
        return "analyse"
    if QUESTIONS.is_file() and not rep.get("refaire"):
        return "generation_attente" if rep.get("terminee") else "entretien"
    if not dossier["cv"]:
        return "depot"
    return "depot_fini"


def _questions_avec_offre(taches: list[dict]) -> list[dict]:
    """Chaque question sait à quelle offre elle se rapporte, pour s'afficher juste en dessous."""
    ouvertes = questions.ouvertes()
    if not ouvertes:
        return []
    cartes, par_id = commun.lire_cartes(), {t["id"]: t for t in taches}
    sortie = []
    for q in ouvertes:
        t = par_id.get(q["tache"], {})
        cid = t.get("params", {}).get("id") or next(iter((t.get("resultat") or {}).get("cartes", [])), "")
        c = cartes.get(cid, {})
        sortie.append({**q, "offre": cid,
                       "titre": " — ".join(x for x in (c.get("entreprise"), c.get("poste")) if x)})
    return sortie


class Handler(BaseHTTPRequestHandler):
    server_version = "MasterHR"

    def log_message(self, fmt, *args):
        pass

    # --- utilitaires ------------------------------------------------------------------
    def _hote_ok(self) -> bool:
        """Protège contre le DNS rebinding et les requêtes envoyées par d'autres sites."""
        port = self.server.server_address[1]
        autorises = {f"localhost:{port}", f"127.0.0.1:{port}"}
        if self.headers.get("Host", "") not in autorises:
            return False
        origine = self.headers.get("Origin")
        return not origine or urllib.parse.urlparse(origine).netloc in autorises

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
            self.send_header("Content-Disposition", f"attachment; filename*=UTF-8''{urllib.parse.quote(p.name)}")
        self.end_headers()
        self.wfile.write(corps)

    def _corps(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > TAILLE_MAX_JSON:
            raise ValueError("Requête trop grosse")
        if "application/json" not in (self.headers.get("Content-Type") or ""):
            raise ValueError("Content-Type application/json attendu")
        return json.loads(self.rfile.read(n) or b"{}")

    # --- GET ----------------------------------------------------------------------------
    def do_GET(self):
        if not self._hote_ok():
            return self._erreur(HTTPStatus.FORBIDDEN, "Hôte non autorisé")
        url = urllib.parse.urlparse(self.path)
        chemin, qs = url.path, urllib.parse.parse_qs(url.query)

        if chemin == "/api/etat":
            taches = commun.lire_taches()
            en_cours = next((t for t in taches if t["statut"] == "en_cours"), None)
            return self._json({
                "etape": etape(),
                "demarre": DEMARRE,
                "racine": str(ROOT),
                "claude": {**commun.etat_ecoute(), "tache": en_cours,
                           "file": sum(t["statut"] == "en_attente" for t in taches)},
                "config_faite": all((commun.DONNEES / f).is_file() for f in FICHIERS_PERSO),
                "entretien_termine": bool(lire_json(REPONSES, {}).get("terminee")),
                "nb_candidatures": len(commun.lire_suivi()),
                # dernière tâche de chaque type : bilan ou erreur à montrer sur le site
                "dernieres": {t["type"]: t for t in taches},
                "questions": _questions_avec_offre(taches),
            })
        if chemin == "/api/dossier":
            return self._json(commun.fichiers_dossier())
        if chemin == "/api/taches":
            return self._json(commun.lire_taches()[-40:])
        if chemin == "/api/entretien":
            return self._json({"questions": lire_json(QUESTIONS, None),
                               "reponses": lire_json(REPONSES, {"reponses": {}, "terminee": False})})
        if chemin == "/api/suivi":
            return self._json({"colonnes": commun.COLONNES, "statuts": commun.STATUTS,
                               "lignes": commun.lire_suivi(), "aujourdhui": commun.aujourdhui()})
        if chemin == "/api/cartes":
            suivi = {r["id"]: r for r in commun.lire_suivi()}
            cartes = commun.lire_cartes()
            taches = commun.lire_taches()
            sortie = []
            for cid, c in cartes.items():
                ligne = suivi.get(cid)
                if not ligne:
                    continue
                prep = [t for t in taches if t["type"] == "preparer_candidature" and t["params"].get("id") == cid]
                sortie.append({**c, "statut": ligne["statut"], "dossier": ligne["dossier"],
                               "notes": ligne["notes"], "preparation": prep[-1] if prep else None})
            return self._json(sortie)
        if chemin == "/api/voix":
            texte = (qs.get("texte") or [""])[0].strip()
            if not texte or len(texte) > 600:
                return self._erreur(400, "Texte vide ou trop long")
            if not voix.disponible():
                return self._erreur(404, "Voix non installée")
            try:
                son = voix.dire(texte, (qs.get("recruteur") or [""])[0])
            except Exception as e:  # moteur abîmé : le site se rabat sur les voix de l'ordinateur
                return self._erreur(500, f"Voix indisponible : {e}")
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(son)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            with contextlib.suppress(ConnectionError):  # la page est passée à autre chose
                self.wfile.write(son)
            return None
        if chemin == "/api/profil":
            return self._json({f: lire_texte(commun.DONNEES / f) for f in [*FICHIERS_PERSO, questions.INFOS.name]})
        if chemin == "/api/candidature":
            d = commun.dossier_candidature((qs.get("dossier") or [""])[0])
            if not d:
                return self._erreur(404, "Dossier introuvable")
            return self._json({
                "dossier": d.name,
                "offre": lire_texte(d / "offre.md"),
                "reponses": lire_texte(d / "reponses.md"),
                "lettre": lire_texte(d / "lettre.md"),
                "relance": lire_texte(d / "relance.md"),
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

        if chemin in ("/", ""):
            chemin = "/index.html"
        p = (SITE / chemin.lstrip("/")).resolve()
        if SITE.resolve() not in p.parents or not p.is_file():
            return self._erreur(404, "Page introuvable")
        return self._fichier(p)

    # --- POST ---------------------------------------------------------------------------
    def _reinitialiser(self):
        """« Repartir de zéro » : profil, entretien et offres proposées non choisies sont rangés dans
        mes_donnees/setup/archives/profil_<date>/ (rien n'est effacé du disque). Le suivi des candidatures, les
        dossiers de candidature, le CV et les lettres sont gardés. Relance ensuite l'analyse du CV."""
        occupees = [t for t in commun.lire_taches()
                    if t["statut"] in ("en_attente", "en_cours") and t["type"] != "preparer_candidature"]
        if occupees:
            return self._erreur(409, "Claude travaille sur ton profil ou une recherche : attends qu'il ait fini, puis recommence.")
        horodatage = dt.datetime.now().strftime("%Y-%m-%d_%H%M%S")
        archive = SETUP / "archives" / f"profil_{horodatage}"
        archive.mkdir(parents=True, exist_ok=True)
        for nom in [*FICHIERS_PERSO, questions.INFOS.name]:
            if (commun.DONNEES / nom).is_file():
                shutil.move(str(commun.DONNEES / nom), str(archive / nom))
        for f in (QUESTIONS, REPONSES):
            if f.is_file():
                shutil.move(str(f), str(archive / f.name))
        # offres proposées que la personne n'a pas encore choisies : retirées du suivi et du paquet,
        # pour pouvoir être reproposées si elles collent au nouveau profil
        with commun.verrou("suivi"):
            lignes = commun.lire_suivi()
            retirees = {l["id"] for l in lignes if l["statut"] == "proposee"}
            if retirees:
                commun.ecrire_suivi([l for l in lignes if l["id"] not in retirees])
        with commun.verrou("cartes"):
            cartes = commun.lire_cartes()
            parties = {k: v for k, v in cartes.items() if k in retirees}
            if parties:
                ecrire_json(archive / "offres_proposees.json", parties)
                ecrire_json(commun.CARTES, {k: v for k, v in cartes.items() if k not in retirees})
        tache = commun.creer_tache("analyser_profil") if commun.fichiers_dossier()["cv"] else None
        return self._json({"ok": True, "archive": archive.relative_to(ROOT).as_posix(),
                           "offres_retirees": len(retirees), "tache": tache})

    def _annuler_decision(self, cid):
        """« Annuler » juste après Postuler ou Passer : l'offre revient dans le paquet."""
        carte = commun.lire_cartes().get(cid)
        ligne = next((r for r in commun.lire_suivi() if r["id"] == cid), None)
        if not carte or not ligne:
            raise KeyError("Offre inconnue")
        if ligne["statut"] == "a_preparer":
            prep = [t for t in commun.lire_taches()
                    if t["type"] == "preparer_candidature" and t["params"].get("id") == cid]
            if prep and prep[-1]["statut"] != "en_attente":
                return self._erreur(409, "Claude a déjà commencé à préparer cette candidature")
            if prep:
                commun.annuler_tache(prep[-1]["id"])
        elif not (ligne["statut"] == "ecartee" and ligne["raison"].startswith("Passée par toi")):
            return self._erreur(409, "Rien à annuler pour cette offre")
        pourquoi = carte.get("pourquoi", "")
        if isinstance(pourquoi, list):
            pourquoi = " ; ".join(map(str, pourquoi))
        commun.changer_statut(cid, "proposee", raison=str(pourquoi)[:200])
        return self._json({"ok": True})

    def _enregistrer_profil(self, data):
        nom, texte = data.get("nom"), str(data.get("texte", ""))
        if nom not in [*FICHIERS_PERSO, questions.INFOS.name]:
            raise ValueError("Fichier inconnu")
        if not texte.strip():
            raise ValueError("Le fichier ne peut pas être vide")
        p = commun.DONNEES / nom
        if p.is_file():  # l'ancienne version est gardée
            archives = SETUP / "archives"
            archives.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, archives / f"{p.stem}_{dt.datetime.now():%Y-%m-%d_%H%M%S}.md")
        p.write_text(texte.replace("\r\n", "\n"), encoding="utf-8")
        return self._json({"ok": True})

    def _offre_par_url(self, url):
        morceaux = urllib.parse.urlparse(url)
        if morceaux.scheme not in ("http", "https") or "." not in morceaux.netloc or len(url) > 1000 or " " in url:
            raise ValueError("Colle l'adresse complète de l'annonce (elle commence par https://)")
        deja = next((r for r in commun.lire_suivi() if r["url"] == url), None)
        if deja:
            return self._erreur(409, f"Tu as déjà cette offre dans ton suivi : {deja['entreprise']}")
        return self._json({"ok": True, "tache": commun.creer_tache("preparer_url", {"url": url})})

    def do_POST(self):
        if not self._hote_ok():
            return self._erreur(HTTPStatus.FORBIDDEN, "Hôte non autorisé")
        url = urllib.parse.urlparse(self.path)
        chemin, qs = url.path, urllib.parse.parse_qs(url.query)
        try:
            if chemin == "/api/upload":
                return self._upload(qs)
            data = self._corps()
            return self._post(chemin, data)
        except (ValueError, KeyError, json.JSONDecodeError, TimeoutError) as e:
            return self._erreur(400, str(e))

    def _upload(self, qs):
        type_ = (qs.get("type") or [""])[0]
        if type_ not in ("cv", "lettres"):
            raise ValueError("type = cv ou lettres")
        nom = nom_propre((qs.get("nom") or [""])[0])
        if Path(nom).suffix.lower() not in EXTENSIONS:
            raise ValueError("Formats acceptés : PDF, Word, ODT, TXT, MD, RTF")
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= TAILLE_MAX_FICHIER:
            raise ValueError("Fichier vide ou trop gros (15 Mo max)")
        dest = commun.DOSSIER / type_
        dest.mkdir(parents=True, exist_ok=True)
        cible = dest / nom
        i = 2
        while cible.exists():
            cible = dest / f"{Path(nom).stem} ({i}){Path(nom).suffix}"
            i += 1
        reste, morceaux = n, []
        while reste > 0:
            bloc = self.rfile.read(min(reste, 1 << 16))
            if not bloc:
                break
            morceaux.append(bloc)
            reste -= len(bloc)
        cible.write_bytes(b"".join(morceaux))
        return self._json({"ok": True, "nom": cible.name, "dossier": commun.fichiers_dossier()})

    def _post(self, chemin, data):
        if chemin == "/api/dossier/supprimer":
            type_, nom = data.get("type"), nom_propre(str(data.get("nom", "")))
            if type_ not in ("cv", "lettres"):
                raise ValueError("type inconnu")
            p = commun.DOSSIER / type_ / nom
            if p.is_file():
                p.unlink()
            return self._json({"ok": True, "dossier": commun.fichiers_dossier()})

        if chemin == "/api/dossier/linkedin":
            url = str(data.get("url", "")).strip()
            if url and not re.match(r"^https://([a-z]{2,3}\.)?(www\.)?linkedin\.com/in/[^\s]+$", url):
                raise ValueError("Colle l'adresse de ton profil, du type https://www.linkedin.com/in/ton-nom/")
            ecrire_json(commun.DOSSIER / "linkedin.json", {"url": url, "notes": str(data.get("notes", ""))[:5000]})
            return self._json({"ok": True, "dossier": commun.fichiers_dossier()})

        if chemin == "/api/tache":
            type_ = str(data.get("type", ""))
            params = data.get("params") or {}
            if type_ == "chercher_offres":
                params = {"nombre": max(1, min(int(params.get("nombre", 3)), 10)),
                          "consigne": str(params.get("consigne", ""))[:500]}
            elif type_ in ("analyser_profil", "generer_profil", "refaire_entretien"):
                params = {}
            else:
                raise ValueError("Cette tâche ne se lance pas directement")
            return self._json({"ok": True, "tache": commun.creer_tache(type_, params)})

        if chemin == "/api/carte/postuler":
            cid = str(data.get("id", ""))
            if cid not in commun.lire_cartes():
                raise KeyError("Offre inconnue")
            commun.changer_statut(cid, "a_preparer")
            return self._json({"ok": True, "tache": commun.creer_tache("preparer_candidature", {"id": cid}, delai=DELAI_ANNULATION)})

        if chemin == "/api/carte/annuler":
            return self._annuler_decision(str(data.get("id", "")))

        if chemin == "/api/tache/annuler":
            t = commun.annuler_tache(str(data.get("id", "")))
            cid = t["params"].get("id")
            if t["type"] == "preparer_candidature" and cid in commun.lire_cartes():
                commun.changer_statut(cid, "proposee")
            return self._json({"ok": True})

        if chemin == "/api/carte/reessayer":
            cid = str(data.get("id", ""))
            if cid not in commun.lire_cartes():
                raise KeyError("Offre inconnue")
            commun.changer_statut(cid, "a_preparer")
            return self._json({"ok": True, "tache": commun.creer_tache("preparer_candidature", {"id": cid})})

        if chemin == "/api/carte/passer":
            cid = str(data.get("id", ""))
            raison = str(data.get("raison", "")).strip()[:300]
            commun.changer_statut(cid, "ecartee", raison=f"Passée par toi{' : ' + raison if raison else ''}")
            return self._json({"ok": True})

        if chemin == "/api/reponses":
            if not isinstance(data.get("reponses"), dict):
                raise ValueError("Champ 'reponses' attendu")
            with commun.verrou("reponses"):
                rep = lire_json(REPONSES, {"reponses": {}, "terminee": False})
                rep.setdefault("reponses", {}).update(data["reponses"])
                if "terminee" in data:
                    rep["terminee"] = bool(data["terminee"])
                rep["maj"] = commun.maintenant()
                ecrire_json(REPONSES, rep)
            if data.get("terminee"):
                commun.creer_tache("generer_profil")
            return self._json({"ok": True, "maj": rep["maj"]})

        if chemin == "/api/entretien/refaire":
            horodatage = dt.datetime.now().strftime("%Y-%m-%d_%H%M%S")
            archives = SETUP / "archives"
            archives.mkdir(parents=True, exist_ok=True)
            for f in (QUESTIONS, REPONSES):
                if f.is_file():
                    shutil.copy2(f, archives / f"{f.stem}_{horodatage}.json")
            ecrire_json(REPONSES, {"reponses": {}, "terminee": False, "refaire": True, "maj": commun.maintenant()})
            return self._json({"ok": True, "tache": commun.creer_tache("refaire_entretien")})

        if chemin == "/api/profil/reinitialiser":
            return self._reinitialiser()

        if chemin == "/api/arreter":
            # utilisé par app/outils/demarrer.py quand le code a changé (git pull) : il relance ensuite
            self._json({"ok": True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return None

        if chemin == "/api/profil":
            return self._enregistrer_profil(data)

        if chemin == "/api/question/repondre":
            questions.repondre(str(data.get("id", "")), str(data.get("reponse", "")))
            return self._json({"ok": True})

        if chemin == "/api/offre/url":
            return self._offre_par_url(str(data.get("url", "")).strip())

        if chemin == "/api/suivi/notes":
            id_ = str(data.get("id", ""))
            ligne = next((r for r in commun.lire_suivi() if r["id"] == id_), None)
            if not ligne:
                raise KeyError("Candidature inconnue")
            r = commun.changer_statut(id_, ligne["statut"], notes=str(data.get("notes", "")).strip()[:2000])
            return self._json({"ok": True, "ligne": r})

        if chemin == "/api/relance/preparer":
            id_ = str(data.get("id", ""))
            if not any(r["id"] == id_ for r in commun.lire_suivi()):
                raise KeyError("Candidature inconnue")
            return self._json({"ok": True, "tache": commun.creer_tache("preparer_relance", {"id": id_})})

        if chemin == "/api/relance/faite":
            return self._json({"ok": True, "ligne": commun.noter_relance(str(data.get("id", "")))})

        if chemin == "/api/statut":
            r = commun.changer_statut(str(data.get("id", "")), str(data.get("statut", "")))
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
        print(f"Le port {args.port} est déjà utilisé : le site tourne sûrement déjà sur "
              f"http://localhost:{args.port} (sinon : --port 8766).")
        sys.exit(1)
    url = f"http://localhost:{args.port}"
    print(f"Master-HR tourne sur {url}  (Ctrl+C pour arrêter)", flush=True)
    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt.")


if __name__ == "__main__":
    main()
