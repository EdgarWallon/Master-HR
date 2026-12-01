"""
Attend qu'une demande arrive du site local, puis l'affiche et s'arrête.

Claude le lance EN ARRIÈRE-PLAN au début de chaque session :
    python app/outils/attendre.py
Quand la personne clique sur un bouton du site (« Trouve-moi 3 offres », « Postuler »…), le
script se termine en affichant la tâche : Claude est alors réveillé, la traite (CLAUDE.md §3),
puis relance ce script. Pendant l'attente, il signale au site que Claude écoute.
"""
from __future__ import annotations

import atexit
import contextlib
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

INTERVALLE = 2  # secondes


def battement():
    commun.ETAT.mkdir(parents=True, exist_ok=True)
    commun.ecrire_json(commun.ECOUTE, {"ts": time.time(), "pid": os.getpid()})


def fin():
    with contextlib.suppress(FileNotFoundError):
        if commun.lire_json(commun.ECOUTE, {}).get("pid") == os.getpid():
            commun.ECOUTE.unlink()


def main():
    atexit.register(fin)
    while True:
        battement()
        try:
            t = commun.prendre_tache()
        except TimeoutError:
            t = None
        if t:
            fin()
            print(f"TÂCHE {t['id']} — {t['type']} : {t['titre']}" + (" (REPRISE : elle était restée en cours)" if t.get("reprise") else ""))
            print("Paramètres :", json.dumps(t["params"], ensure_ascii=False))
            print(f"→ Procédure : CLAUDE.md §3, rubrique « {t['type']} ».")
            print(f"→ Avancement visible sur le site : python app/outils/tache.py progres {t['id']} \"message court\"")
            print(f"→ À la fin : python app/outils/tache.py terminer {t['id']} (ou : erreur {t['id']} \"raison\")")
            print("→ Puis relance immédiatement : python app/outils/attendre.py (en arrière-plan).")
            return
        time.sleep(INTERVALLE)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
