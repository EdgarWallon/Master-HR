"""
Plan de sources et reprise : où chercher, dans quel ordre, et où reprendre (CLAUDE.md §3.4).

    python app/outils/sources.py plan                       # l'ordre à suivre + où reprendre chaque source
    python app/outils/sources.py noter wttj --page 7 --bonnes 2
    python app/outils/sources.py noter indeed --bonnes 0
    python app/outils/sources.py noter vc/alven --fin        # tour complet de ce board : repartir du début la prochaine fois
    python app/outils/sources.py noter indeed --connecte non # pas connecté : sautée (revérifiée dans 7 jours)

L'ordre vient du bloc ```sources``` de mes_donnees/criteres.md (écrit à la création du profil, selon
la personne) ; à défaut : wttj, indeed, ats, vc, apec. L'état (dernière visite, page atteinte,
recherches sans bonne offre, connexion) est gardé dans mes_donnees/etat/sources.json.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402

ETAT_SOURCES = commun.ETAT / "sources.json"
PLAN_DEFAUT = ["wttj", "indeed", "ats", "vc", "apec"]
PAUSE_APRES = 2          # recherches de suite sans bonne offre → la source passe en pause
PAUSE_JOURS = 7          # … pendant 7 jours
RECONNEXION_JOURS = 7    # une source « pas connecté » est revérifiée au bout de 7 jours
FROMAGE = (1, 3, 7, 14)  # valeurs acceptées par Indeed pour « publiée depuis N jours »

# reprise : "page" = reprendre à la page atteinte ; "date" = ne lire que les offres publiées depuis
# la dernière visite (liste triée par date) ; "aucune" = script, le suivi évite déjà les doublons.
CATALOGUE = {
    "wttj": {"nom": "Welcome to the Jungle (mes matchs)", "comment": "Chrome, connecté",
             "url": "https://www.welcometothejungle.com/fr/jobs-matches", "reprise": "page", "connexion": True},
    "indeed": {"nom": "Indeed", "comment": "Chrome, connecté",
               "url": "https://fr.indeed.com/jobs?q={mots}&l={lieu}&sort=date&fromage={jours}",
               "reprise": "date", "connexion": True},
    "ats": {"nom": "API Ashby / Lever / Greenhouse", "comment": "python app/outils/scanner_ats.py",
            "url": "", "reprise": "aucune", "connexion": False},
    "vc": {"nom": "Job boards de fonds VC", "comment": "Chrome, un board après l'autre (app/sources.json)",
           "url": "", "reprise": "page", "connexion": False},
    "stationf": {"nom": "Station F", "comment": "Chrome", "url": "https://jobs.stationf.co/search",
                 "reprise": "page", "connexion": False},
    "apec": {"nom": "APEC (cadres)", "comment": "Chrome : recherche par mots-clés et lieu, tri par date",
             "url": "https://www.apec.fr/candidat/recherche-emploi.html",
             "reprise": "date", "connexion": False},
    "service_public": {"nom": "Choisir le service public", "comment": "Chrome : recherche par mots-clés, tri par date",
                       "url": "https://choisirleservicepublic.gouv.fr/nos-offres/",
                       "reprise": "date", "connexion": False},
}


def aujourdhui() -> dt.date:
    return dt.date.today()


def lire_plan() -> list[str]:
    p = commun.DONNEES / "criteres.md"
    md = p.read_text(encoding="utf-8") if p.is_file() else ""
    m = re.search(r"```sources\s*\n(.*?)```", md, re.S)
    if not m:
        return list(PLAN_DEFAUT)
    plan = []
    for ligne in m.group(1).splitlines():
        s = ligne.split("#")[0].strip().lower()
        if s in CATALOGUE and s not in plan:
            plan.append(s)
        elif s:
            print(f"(source inconnue ignorée dans criteres.md : {s!r} ; connues : {', '.join(CATALOGUE)})")
    return plan or list(PLAN_DEFAUT)


def boards_vc() -> list[tuple[str, dict]]:
    """Les boards VC qui marchent, avec une clé courte : vc/alven, vc/sequoia…"""
    data = commun.lire_json(commun.APP / "sources.json", {})
    local = commun.lire_json(commun.DONNEES / "sources.local.json", {})
    out: dict[str, dict] = {}
    for b in (data.get("job_boards") or []) + (local.get("job_boards") or []):
        if b.get("statut") == "ne_marche_plus" or "jobs-matches" in b.get("url", "") or "stationf" in b.get("url", ""):
            continue
        cle = "vc/" + commun.slug(b.get("nom", "").split("(")[0]).split("-")[0]
        out[cle] = b  # sources.local.json (lu en dernier) a le dernier mot
    return list(out.items())


def lire_etat() -> dict:
    return commun.lire_json(ETAT_SOURCES, {})


def jours_depuis(date_iso: str | None) -> int | None:
    try:
        return (aujourdhui() - dt.date.fromisoformat(date_iso)).days
    except (TypeError, ValueError):
        return None


def fromage(jours: int | None) -> int:
    """Fenêtre Indeed qui couvre la dernière visite (14 jours la première fois)."""
    if jours is None:
        return 14
    return next((f for f in FROMAGE if f >= max(jours, 1)), 14)


def conseil(cle: str, info: dict, e: dict) -> tuple[str, str]:
    """(statut, consigne) pour une source : statut = a_faire | pause | sautee."""
    j = jours_depuis(e.get("derniere_visite"))
    if info.get("connexion") and e.get("connecte") == "non":
        jc = jours_depuis(e.get("connexion_verifiee"))
        if jc is not None and jc < RECONNEXION_JOURS:
            return "sautee", "pas connecté la dernière fois : sautée (le dire dans le résumé de la recherche)"
    if e.get("vides", 0) >= PAUSE_APRES and j is not None and j < PAUSE_JOURS:
        return "pause", (f"en pause : {e['vides']} recherches de suite sans bonne offre "
                         f"(de nouveau le {(aujourdhui() + dt.timedelta(days=PAUSE_JOURS - j)).isoformat()})")
    morceaux = []
    if info.get("connexion") and e.get("connecte") != "oui":
        morceaux.append("vérifier d'abord la connexion (sinon : noter --connecte non, et passer)")
    if info["reprise"] == "page":
        page = e.get("page") or 1
        morceaux.append(f"reprendre à la page {page}" if page > 1 else "commencer à la page 1")
    elif info["reprise"] == "date":
        if cle == "indeed":
            morceaux.append(f"offres publiées depuis {fromage(j)} jours (fromage={fromage(j)}, sort=date)")
        else:
            morceaux.append("liste triée par date : s'arrêter aux offres déjà vues"
                            + (f" (dernière visite il y a {j} j)" if j is not None else ""))
    else:
        morceaux.append("lancer le script ; les offres déjà au suivi sont retirées d'office")
    return "a_faire", " ; ".join(morceaux)


def afficher_plan() -> None:
    etat = lire_etat()
    plan = lire_plan()
    print("Plan de sources (dans l'ordre). S'arrêter dès qu'il y a ~2 × N bonnes candidates ;")
    print("après chaque source : python app/outils/sources.py noter <source> --page … --bonnes …\n")
    n = 0
    for cle in plan:
        info = CATALOGUE[cle]
        lignes = boards_vc() if cle == "vc" else [(cle, None)]
        for sous, board in lignes:
            n += 1
            e = etat.get(sous, {})
            statut, texte = conseil(cle, info, e)
            nom = f"{info['nom']} — {board['nom']}" + (" [à tester]" if board.get("statut") == "a_tester" else "") if board else info["nom"]
            url = board["url"] if board else info["url"]
            marque = {"a_faire": "→", "pause": "‖", "sautee": "✗"}[statut]
            vu = f", vue il y a {jours_depuis(e.get('derniere_visite'))} j" if e.get("derniere_visite") else ", jamais visitée"
            print(f"{n}. {marque} {sous} · {nom} ({info['comment']}{vu})")
            print(f"     {texte}")
            if url:
                print(f"     {url}")
    if not (commun.DONNEES / "criteres.md").is_file() or "```sources" not in (commun.DONNEES / "criteres.md").read_text(encoding="utf-8"):
        print("\n(Ordre par défaut : ajouter un bloc ```sources``` à criteres.md, CLAUDE.md §3.2.)")


def noter(cle: str, page: int | None, bonnes: int | None, fin: bool, connecte: str | None) -> dict:
    base = cle.split("/")[0]
    if base not in CATALOGUE:
        raise SystemExit(f"Source inconnue : {cle}. Connues : {', '.join(CATALOGUE)} (et vc/<board>).")
    with commun.verrou("sources"):
        etat = lire_etat()
        e = etat.setdefault(cle, {})
        if connecte:
            e["connecte"] = connecte
            e["connexion_verifiee"] = aujourdhui().isoformat()
        if connecte != "non":
            e["derniere_visite"] = aujourdhui().isoformat()
        if fin:
            e["page"] = 1
        elif page:
            e["page"] = page
        if bonnes is not None:
            e["vides"] = 0 if bonnes > 0 else e.get("vides", 0) + 1
            e["bonnes_derniere_fois"] = bonnes
        commun.ecrire_json(ETAT_SOURCES, etat)
    return e


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("plan", help="l'ordre des sources et où reprendre")
    n = sub.add_parser("noter", help="après avoir lu une source")
    n.add_argument("source")
    n.add_argument("--page", type=int, help="page atteinte (la prochaine recherche reprend là)")
    n.add_argument("--bonnes", type=int, help="nombre de bonnes candidates trouvées ici (0 = recherche vide)")
    n.add_argument("--fin", action="store_true", help="tour complet de la source : repartir du début")
    n.add_argument("--connecte", choices=["oui", "non"], help="résultat de la vérification de connexion")
    a = ap.parse_args()
    if a.cmd == "plan":
        afficher_plan()
    else:
        e = noter(a.source, a.page, a.bonnes, a.fin, a.connecte)
        print(f"{a.source} : {json.dumps(e, ensure_ascii=False)}")


if __name__ == "__main__":
    main()
