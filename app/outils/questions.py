"""Questions que Claude pose sur le site quand il ne peut vraiment rien déduire.

Les réponses sont gardées dans mes_donnees/infos_diverses.md (rubrique « Infos diverses » du site),
que Claude relit avant de poser quoi que ce soit : une question n'est jamais posée deux fois.
"""
from __future__ import annotations

import uuid

import commun

FICHIER = commun.ETAT / "questions_claude.json"
INFOS = commun.DONNEES / "infos_diverses.md"
MAX_PAR_TACHE = 3
ENTETE = "# Infos diverses\n\nTes réponses aux questions de Claude. Tu peux les corriger ou en ajouter.\n"


def lire() -> list[dict]:
    return commun.lire_json(FICHIER, [])


def ouvertes() -> list[dict]:
    """Questions sans réponse d'une tâche encore en cours."""
    actives = {t["id"] for t in commun.lire_taches() if t["statut"] == "en_cours"}
    return [q for q in lire() if q["reponse"] is None and q["tache"] in actives]


def poser(tache: str, texte: str, aide: str = "") -> dict:
    texte = " ".join(texte.split())
    if not texte:
        raise ValueError("Question vide")
    with commun.verrou("questions"):
        toutes = lire()
        deja = next((q for q in toutes if commun.slug(q["question"]) == commun.slug(texte)
                     and (q["reponse"] is not None or q["tache"] == tache)), None)
        if deja:
            return deja
        if sum(q["tache"] == tache for q in toutes) >= MAX_PAR_TACHE:
            raise ValueError(f"Déjà {MAX_PAR_TACHE} questions pour cette tâche : déduis le reste du profil.")
        q = {"id": uuid.uuid4().hex[:8], "tache": tache, "question": texte, "aide": aide,
             "reponse": None, "posee_le": commun.maintenant()}
        commun.ecrire_json(FICHIER, (toutes + [q])[-100:])
        return q


def repondre(id_: str, reponse: str) -> None:
    """Réponse vide = « je ne sais pas » : Claude se débrouille sans."""
    reponse = reponse.strip()[:3000]
    with commun.verrou("questions"):
        toutes = lire()
        q = next((q for q in toutes if q["id"] == id_), None)
        if not q:
            raise KeyError("Question inconnue")
        q["reponse"] = reponse
        commun.ecrire_json(FICHIER, toutes)
        if reponse:
            avant = INFOS.read_text(encoding="utf-8") if INFOS.is_file() else ENTETE
            INFOS.parent.mkdir(parents=True, exist_ok=True)
            INFOS.write_text(f"{avant.rstrip()}\n\n## {q['question']}\n{reponse}\n", encoding="utf-8")
