"""Fonctions partagées : chemins du projet et lecture / écriture de suivi/suivi.csv."""
from __future__ import annotations

import csv
import datetime as dt
import os
import re
import tempfile
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SUIVI = ROOT / "suivi" / "suivi.csv"
CANDIDATURES = ROOT / "candidatures"

COLONNES = [
    "id", "date_vue", "entreprise", "poste", "url", "langue", "contrat", "lieu", "salaire",
    "score", "statut", "raison", "dossier", "date_envoi", "relance_le", "notes",
]
STATUTS = ["shortlist", "pret", "envoyee", "entretien", "offre", "refus", "sans_reponse", "ecartee"]
DELAI_RELANCE = 10  # jours


def aujourdhui() -> str:
    return dt.date.today().isoformat()


def slug(texte: str) -> str:
    t = unicodedata.normalize("NFKD", texte or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def lire_suivi() -> list[dict]:
    if not SUIVI.exists():
        return []
    with SUIVI.open(encoding="utf-8-sig", newline="") as fh:
        lignes = []
        for r in csv.DictReader(fh, delimiter=";"):
            lignes.append({c: (r.get(c) or "") for c in COLONNES})
        return lignes


def ecrire_suivi(lignes: list[dict]) -> None:
    """Écriture atomique (fichier temporaire puis remplacement)."""
    SUIVI.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=SUIVI.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=COLONNES, delimiter=";", extrasaction="ignore")
            w.writeheader()
            for r in lignes:
                w.writerow({c: r.get(c, "") for c in COLONNES})
        os.replace(tmp, SUIVI)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def changer_statut(id_: str, statut: str) -> dict:
    if statut not in STATUTS:
        raise ValueError(f"Statut inconnu : {statut}. Valeurs : {', '.join(STATUTS)}")
    lignes = lire_suivi()
    for r in lignes:
        if r["id"] == id_:
            r["statut"] = statut
            if statut == "envoyee" and not r["date_envoi"]:
                r["date_envoi"] = aujourdhui()
            if statut == "envoyee" and not r["relance_le"]:
                base = dt.date.fromisoformat(r["date_envoi"])
                r["relance_le"] = (base + dt.timedelta(days=DELAI_RELANCE)).isoformat()
            ecrire_suivi(lignes)
            return r
    raise KeyError(f"Aucune ligne avec l'id {id_!r} dans suivi.csv")


def ajouter(ligne: dict) -> dict:
    lignes = lire_suivi()
    ligne = {c: str(ligne.get(c, "") or "") for c in COLONNES}
    if not ligne["id"]:
        ligne["id"] = slug(f"{ligne['entreprise']}-{ligne['poste']}")
    if any(r["id"] == ligne["id"] for r in lignes):
        raise ValueError(f"L'id {ligne['id']!r} est déjà dans le suivi")
    ligne["date_vue"] = ligne["date_vue"] or aujourdhui()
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
