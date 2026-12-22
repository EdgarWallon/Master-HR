"""
Ce que Claude utilise pour rendre compte au site local pendant une tâche.

    python app/outils/tache.py progres <id> "Je lis tes matchs WTTJ (page 3/10)…"
    python app/outils/tache.py cartes <id> mes_donnees/offres/cartes_a_proposer.json   # chercher_offres : les offres trouvées
    python app/outils/tache.py terminer <id> [--resume "…"] [--a-faire "Cocher le consentement" --a-faire "…"]
    python app/outils/tache.py erreur <id> "Claude in Chrome n'est pas connecté"
    python app/outils/tache.py question <id> "Ta question ?" [--aide "…"]   # EN ARRIÈRE-PLAN : attend la réponse
    python app/outils/tache.py liste

Format du fichier de cartes (liste JSON) — une carte par offre :
    [{"id": "ashby-voodoo-045d86cf", "entreprise": "Voodoo", "poste": "Chief of Staff",
      "url": "https://…", "lieu": "Paris (hybride)", "contrat": "CDI", "salaire": "60–70 k€",
      "langue": "en", "score": 8, "stade": "Scale-up, 500 pers.", "secteur": "Jeux mobiles",
      "pourquoi": ["…", "…"], "demande": ["…", "…", "…"], "risque": "…",
      "source": "Ashby", "exception_salaire": false,
      "approche": false, "ecart": ""}]
    « approche » = pas un match à 100 % : « ecart » dit en une phrase ce qui ne correspond pas.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402
import questions  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("progres"); p.add_argument("id"); p.add_argument("message")
    c = sub.add_parser("cartes"); c.add_argument("id"); c.add_argument("fichier")
    t = sub.add_parser("terminer"); t.add_argument("id"); t.add_argument("--resume", default="")
    t.add_argument("--a-faire", action="append", default=[], dest="a_faire")
    e = sub.add_parser("erreur"); e.add_argument("id"); e.add_argument("message")
    q = sub.add_parser("question"); q.add_argument("id"); q.add_argument("texte"); q.add_argument("--aide", default="")
    sub.add_parser("liste")
    a = ap.parse_args()
    try:
        executer(a)
    except (commun.TacheAnnulee, ValueError) as ex:
        sys.exit(str(ex))


def executer(a):
    if a.cmd == "progres":
        commun.maj_tache(a.id, message=a.message)
        print("ok")
    elif a.cmd == "cartes":
        cartes = json.loads(Path(a.fichier).read_text(encoding="utf-8"))
        commun.maj_tache(a.id)  # refuse tout de suite si la personne a annulé
        ids = commun.ajouter_cartes(cartes)
        tache = commun.maj_tache(a.id, message=f"{len(ids)} offre(s) prête(s) à découvrir")
        res = tache.get("resultat") or {}
        res["cartes"] = res.get("cartes", []) + ids
        commun.maj_tache(a.id, resultat=res)
        print(f"{len(ids)} carte(s) ajoutée(s) : {', '.join(ids)}")
    elif a.cmd == "terminer":
        tache = next((x for x in commun.lire_taches() if x["id"] == a.id), None)
        if not tache:
            sys.exit(f"Tâche {a.id} introuvable")
        res = tache.get("resultat") or {}
        if tache["type"] == "chercher_offres" and not res.get("cartes"):
            sys.exit("Refusé : une recherche propose toujours au moins une offre. Élargis (CLAUDE.md §3.4, "
                     "étape 4) et marque-la « approche ». Si aucune source n'est lisible : tache.py erreur.")
        if a.resume:
            res["resume"] = a.resume
        if a.a_faire:
            res["a_faire"] = a.a_faire
        commun.maj_tache(a.id, statut="terminee", resultat=res, message=a.resume or "Terminé")
        print("Tâche terminée. Relance maintenant : python app/outils/attendre.py (en arrière-plan)")
    elif a.cmd == "erreur":
        commun.maj_tache(a.id, statut="erreur", message=a.message)
        print("Erreur signalée au site. Relance : python app/outils/attendre.py (en arrière-plan)")
    elif a.cmd == "question":
        attendre_reponse(a)
    elif a.cmd == "liste":
        for x in commun.lire_taches()[-20:]:
            print(f"{x['id']}  {x['statut']:<10} {x['type']:<22} {json.dumps(x['params'], ensure_ascii=False)}")


def attendre_reponse(a):
    commun.maj_tache(a.id)  # refuse si la personne a annulé
    q = questions.poser(a.id, a.texte, a.aide)
    if q["reponse"] is None:
        commun.maj_tache(a.id, message="J'ai une question pour toi : réponds juste au-dessus")
    while q["reponse"] is None:
        time.sleep(2)
        commun.maj_tache(a.id)
        q = next(x for x in questions.lire() if x["id"] == q["id"])
    print("Réponse :", q["reponse"] or "(elle ne sait pas : débrouille-toi sans, sans rien inventer)")


if __name__ == "__main__":
    main()
