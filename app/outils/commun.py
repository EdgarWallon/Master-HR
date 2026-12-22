"""Fonctions partagées : chemins, suivi/suivi.csv, file de tâches site ↔ Claude, cartes d'offres."""
from __future__ import annotations

import contextlib
import csv
import datetime as dt
import json
import os
import re
import tempfile
import time
import unicodedata
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent   # racine du projet
APP = ROOT / "app"                                      # le code : outils, site, modèles
DONNEES = ROOT / "mes_donnees"                          # tout ce qui est personnel (ignoré par git)
SUIVI = DONNEES / "suivi" / "suivi.csv"
CANDIDATURES = DONNEES / "candidatures"
DOSSIER = DONNEES / "mon_dossier"
ETAT = DONNEES / "etat"
TACHES = ETAT / "taches.json"
ECOUTE = ETAT / "ecoute.json"
OFFRES = DONNEES / "offres"
CARTES = OFFRES / "cartes.json"
SETUP = DONNEES / "setup"
FICHIERS_PROFIL = ["profil.md", "criteres.md", "style_LM.md", "infos.md"]

# Avant la réorganisation (déc. 2026), les données étaient à la racine du projet.
ANCIENS_EMPLACEMENTS = ["mon_dossier", "setup", "suivi", "candidatures", "offres", "etat",
                        *FICHIERS_PROFIL, "sources.local.json"]

COLONNES = [
    "id", "date_vue", "entreprise", "poste", "url", "langue", "contrat", "lieu", "salaire",
    "score", "statut", "raison", "dossier", "date_envoi", "relance_le", "notes",
]
STATUTS = ["proposee", "a_preparer", "pret", "envoyee", "entretien", "offre", "refus",
           "sans_reponse", "shortlist", "ecartee"]
DELAI_RELANCE = 10  # jours

TYPES_TACHES = {
    "analyser_profil": "Analyser ton dossier et préparer l'entretien",
    "generer_profil": "Lire tes réponses et créer ton profil",
    "refaire_entretien": "Préparer un nouvel entretien",
    "chercher_offres": "Chercher des offres",
    "preparer_candidature": "Préparer la candidature",
    "preparer_url": "Préparer l'offre que tu as collée",
    "preparer_relance": "Écrire ta relance",
}


def _fusionner(src: Path, dst: Path) -> bool:
    """Déplace src vers dst ; si dst existe déjà (dossier), y déplace ce qui manque.
    Renvoie False si quelque chose n'a pas pu être déplacé (fichier ouvert…)."""
    if not dst.exists():
        dst.parent.mkdir(parents=True, exist_ok=True)
        try:
            os.replace(src, dst)
            return True
        except OSError:
            if not src.is_dir():
                return False
            dst.mkdir()
    if not (src.is_dir() and dst.is_dir()):
        return False  # même fichier aux deux endroits : on ne touche à rien
    ok = True
    for enfant in list(src.iterdir()):
        ok = _fusionner(enfant, dst / enfant.name) and ok
    with contextlib.suppress(OSError):
        src.rmdir()  # seulement s'il est vide
    return ok


def migrer_anciens_dossiers() -> list[str]:
    """Range dans mes_donnees/ les données restées à l'ancien emplacement (racine du projet).
    Sans risque : rien n'est écrasé, et un élément bloqué reste où il est jusqu'au prochain lancement."""
    deplaces = []
    for nom in ANCIENS_EMPLACEMENTS:
        src = ROOT / nom
        if not src.exists():
            continue
        if src.is_dir() and not any(src.iterdir()):
            with contextlib.suppress(OSError):
                src.rmdir()
            continue
        if _fusionner(src, DONNEES / nom):
            deplaces.append(nom)
    return deplaces


def aujourdhui() -> str:
    return dt.date.today().isoformat()


def maintenant() -> str:
    return dt.datetime.now().isoformat(timespec="seconds")


def slug(texte: str) -> str:
    t = unicodedata.normalize("NFKD", texte or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


# ------------------------------------------------------------------ fichiers
def _remplacer(tmp: Path | str, p: Path) -> None:
    """os.replace, avec quelques essais : sous Windows (et dans un dossier OneDrive), le fichier
    cible peut être ouvert un court instant par un autre processus."""
    for essai in range(40):
        try:
            os.replace(tmp, p)
            return
        except PermissionError:
            if essai == 39:
                raise
            time.sleep(0.05)


def lire_json(p: Path, defaut):
    for essai in range(20):
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except (FileNotFoundError, json.JSONDecodeError):
            return defaut
        except PermissionError:
            time.sleep(0.05)
    return defaut


def ecrire_json(p: Path, data) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(f".{p.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    try:
        _remplacer(tmp, p)
    finally:
        with contextlib.suppress(FileNotFoundError):
            tmp.unlink()


@contextlib.contextmanager
def verrou(nom: str = "etat"):
    """Verrou inter-processus simple (serveur, scripts de Claude)."""
    ETAT.mkdir(parents=True, exist_ok=True)
    chemin = ETAT / f".{nom}.lock"
    debut = time.time()
    while True:
        try:
            fd = os.open(chemin, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.close(fd)
            break
        except FileExistsError:
            try:
                if time.time() - chemin.stat().st_mtime > 20:  # verrou abandonné
                    chemin.unlink()
                    continue
            except FileNotFoundError:
                continue
            if time.time() - debut > 10:
                raise TimeoutError("Fichiers occupés, réessaie dans un instant")
            time.sleep(0.05)
    try:
        yield
    finally:
        with contextlib.suppress(FileNotFoundError):
            chemin.unlink()


# ------------------------------------------------------------------ suivi.csv
def lire_suivi() -> list[dict]:
    for essai in range(20):
        if not SUIVI.exists():
            return []
        try:
            with SUIVI.open(encoding="utf-8-sig", newline="") as fh:
                return [{c: (r.get(c) or "") for c in COLONNES} for r in csv.DictReader(fh, delimiter=";")]
        except PermissionError:
            if essai == 19:
                raise
            time.sleep(0.05)
    return []


def ecrire_suivi(lignes: list[dict]) -> None:
    SUIVI.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=SUIVI.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=COLONNES, delimiter=";", extrasaction="ignore")
            w.writeheader()
            for r in lignes:
                w.writerow({c: r.get(c, "") for c in COLONNES})
        _remplacer(tmp, SUIVI)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def changer_statut(id_: str, statut: str, raison: str | None = None, notes: str | None = None) -> dict:
    if statut not in STATUTS:
        raise ValueError(f"Statut inconnu : {statut}. Valeurs : {', '.join(STATUTS)}")
    with verrou("suivi"):
        lignes = lire_suivi()
        for r in lignes:
            if r["id"] == id_:
                r["statut"] = statut
                if raison is not None:
                    r["raison"] = raison
                if notes is not None:
                    r["notes"] = notes
                if statut == "envoyee" and not r["date_envoi"]:
                    r["date_envoi"] = aujourdhui()
                if statut == "envoyee" and not r["relance_le"]:
                    base = dt.date.fromisoformat(r["date_envoi"])
                    r["relance_le"] = (base + dt.timedelta(days=DELAI_RELANCE)).isoformat()
                ecrire_suivi(lignes)
                return r
    raise KeyError(f"Aucune ligne avec l'id {id_!r} dans suivi.csv")


def noter_relance(id_: str) -> dict:
    """La personne a relancé : prochaine relance dans DELAI_RELANCE jours, trace dans les notes."""
    with verrou("suivi"):
        lignes = lire_suivi()
        for r in lignes:
            if r["id"] == id_ and r["statut"] == "envoyee":
                r["relance_le"] = (dt.date.today() + dt.timedelta(days=DELAI_RELANCE)).isoformat()
                r["notes"] = f"{r['notes']} · Relancé le {aujourdhui()}".strip(" ·")
                ecrire_suivi(lignes)
                return r
    raise KeyError("Aucune candidature envoyée à relancer avec cet id")


def ajouter(ligne: dict, remplacer: bool = False) -> dict:
    ligne = {c: str(ligne.get(c, "") or "") for c in COLONNES}
    if not ligne["id"]:
        ligne["id"] = slug(f"{ligne['entreprise']}-{ligne['poste']}")
    ligne["date_vue"] = ligne["date_vue"] or aujourdhui()
    with verrou("suivi"):
        lignes = lire_suivi()
        existante = next((i for i, r in enumerate(lignes) if r["id"] == ligne["id"]), None)
        if existante is not None and not remplacer:
            raise ValueError(f"L'id {ligne['id']!r} est déjà dans le suivi")
        if existante is not None:
            lignes[existante] = ligne
        else:
            lignes.append(ligne)
        ecrire_suivi(lignes)
    return ligne


def dossier_candidature(nom: str) -> Path | None:
    """Chemin sûr vers candidatures/<nom>, ou None si le nom sort du dossier."""
    if not nom or "/" in nom or "\\" in nom or nom.startswith("."):
        return None
    p = (CANDIDATURES / nom).resolve()
    if p.parent != CANDIDATURES.resolve() or not p.is_dir():
        return None
    return p


# ------------------------------------------------------------------ tâches site ↔ Claude
def lire_taches() -> list[dict]:
    return lire_json(TACHES, [])


def creer_tache(type_: str, params: dict | None = None, delai: int = 0) -> dict:
    """`delai` : secondes pendant lesquelles Claude ne prend pas la tâche (le temps d'annuler)."""
    if type_ not in TYPES_TACHES:
        raise ValueError(f"Type de tâche inconnu : {type_}")
    params = params or {}
    with verrou():
        taches = lire_taches()
        # pas de doublon : même type + mêmes paramètres déjà en attente / en cours
        for t in taches:
            if t["type"] == type_ and t["params"] == params and t["statut"] in ("en_attente", "en_cours"):
                return t
        t = {"id": uuid.uuid4().hex[:8], "type": type_, "titre": TYPES_TACHES[type_], "params": params,
             "statut": "en_attente", "cree": maintenant(), "maj": maintenant(), "progression": [],
             "resultat": None}
        if delai:
            t["pas_avant"] = time.time() + delai
        taches.append(t)
        ecrire_json(TACHES, taches[-200:])
        return t


class TacheAnnulee(Exception):
    pass


def annuler_tache(id_: str) -> dict:
    with verrou():
        taches = lire_taches()
        for t in taches:
            if t["id"] == id_ and t["statut"] in ("en_attente", "en_cours", "annulee"):
                t.update(statut="annulee", maj=maintenant())
                ecrire_json(TACHES, taches)
                return t
    raise KeyError("Cette demande est déjà terminée")


def maj_tache(id_: str, **champs) -> dict:
    with verrou():
        taches = lire_taches()
        for t in taches:
            if t["id"] == id_:
                if t["statut"] == "annulee":
                    raise TacheAnnulee(f"Tâche {id_} annulée par la personne : arrête-la et relance attendre.py")
                msg = champs.pop("message", None)
                if msg:
                    t["progression"].append({"t": maintenant(), "msg": msg})
                    t["progression"] = t["progression"][-50:]
                t.update(champs)
                t["maj"] = maintenant()
                ecrire_json(TACHES, taches)
                return t
    raise KeyError(f"Tâche {id_!r} introuvable")


def prendre_tache() -> dict | None:
    """Renvoie la tâche à traiter (une tâche restée « en cours » d'abord, sinon la plus ancienne
    en attente) et la marque « en cours »."""
    with verrou():
        taches = lire_taches()
        cible = next((t for t in taches if t["statut"] == "en_cours"), None)
        if cible:
            cible["reprise"] = True
        else:
            cible = next((t for t in taches if t["statut"] == "en_attente" and t.get("pas_avant", 0) <= time.time()), None)
        if not cible:
            return None
        cible["statut"] = "en_cours"
        cible["maj"] = maintenant()
        ecrire_json(TACHES, taches)
        return cible


def etat_ecoute() -> dict:
    e = lire_json(ECOUTE, {})
    return {"ecoute": bool(e) and time.time() - e.get("ts", 0) < 8}


# ------------------------------------------------------------------ cartes d'offres
def lire_cartes() -> dict:
    return lire_json(CARTES, {})


def ajouter_cartes(cartes: list[dict]) -> list[str]:
    """Ajoute des cartes (offres proposées) et les lignes de suivi correspondantes."""
    propres = []
    for c in cartes:
        c = dict(c)
        c["id"] = c.get("id") or slug(f"{c.get('entreprise', '')}-{c.get('poste', '')}")
        c["proposee_le"] = maintenant()
        propres.append(c)
    with verrou("cartes"):
        toutes = lire_cartes()
        for c in propres:
            toutes[c["id"]] = c
        ecrire_json(CARTES, toutes)
    for c in propres:
        pourquoi = c.get("pourquoi", "")
        if isinstance(pourquoi, list):
            pourquoi = " ; ".join(map(str, pourquoi))
        ajouter({"id": c["id"], "entreprise": c.get("entreprise", ""), "poste": c.get("poste", ""),
                 "url": c.get("url", ""), "langue": c.get("langue", ""), "contrat": c.get("contrat", ""),
                 "lieu": c.get("lieu", ""), "salaire": c.get("salaire", ""), "score": c.get("score", ""),
                 "statut": "proposee", "raison": str(pourquoi)[:200]}, remplacer=True)
    return [c["id"] for c in propres]


# ------------------------------------------------------------------ mon_dossier
def fichiers_dossier() -> dict:
    def liste(sous):
        d = DOSSIER / sous
        if not d.is_dir():
            return []
        return sorted(({"nom": p.name, "taille": p.stat().st_size} for p in d.iterdir()
                       if p.is_file() and not p.name.startswith(".")), key=lambda x: x["nom"])
    infos = lire_json(DOSSIER / "linkedin.json", {})
    return {"cv": liste("cv"), "lettres": liste("lettres"),
            "linkedin": infos.get("url", ""), "notes": infos.get("notes", "")}
