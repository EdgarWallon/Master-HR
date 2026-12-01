"""
Petit utilitaire en ligne de commande pour mes_donnees/suivi/suivi.csv.

    python app/outils/suivi.py ajouter --entreprise Fluxo --poste "Ops Manager" --url https://... \
                                   --statut shortlist --score 7.5 --raison "..."
    python app/outils/suivi.py statut <id> envoyee     # remplit date_envoi + relance_le (+10 j)
    python app/outils/suivi.py dossier <id> 2026-03-12_Fluxo
    python app/outils/suivi.py relances                # relances dues aujourd'hui ou en retard
    python app/outils/suivi.py liste [--statut envoyee]
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    a = sub.add_parser("ajouter")
    for c in commun.COLONNES:
        a.add_argument(f"--{c}", default="")

    s = sub.add_parser("statut")
    s.add_argument("id")
    s.add_argument("statut", choices=commun.STATUTS)

    d = sub.add_parser("dossier")
    d.add_argument("id")
    d.add_argument("nom")

    sub.add_parser("relances")
    l = sub.add_parser("liste")
    l.add_argument("--statut", default="")

    args = ap.parse_args()
    if args.cmd == "ajouter":
        r = commun.ajouter({c: getattr(args, c) for c in commun.COLONNES})
        print(f"Ajouté : {r['id']} ({r['entreprise']} — {r['poste']})")
    elif args.cmd == "statut":
        r = commun.changer_statut(args.id, args.statut)
        print(f"{r['entreprise']} — {r['poste']} → {r['statut']}"
              + (f" (relance le {r['relance_le']})" if r["relance_le"] else ""))
    elif args.cmd == "dossier":
        with commun.verrou("suivi"):
            lignes = commun.lire_suivi()
            ligne = next((r for r in lignes if r["id"] == args.id), None)
            if not ligne:
                sys.exit(f"Aucune ligne avec l'id {args.id!r}")
            ligne["dossier"] = args.nom
            commun.ecrire_suivi(lignes)
        print(f"{ligne['entreprise']} → dossier {args.nom}")
    elif args.cmd == "relances":
        today = commun.aujourdhui()
        dues = [r for r in commun.lire_suivi()
                if r["statut"] == "envoyee" and r["relance_le"] and r["relance_le"] <= today]
        if not dues:
            print("Aucune relance due.")
        for r in dues:
            print(f"- {r['entreprise']} — {r['poste']} (envoyée le {r['date_envoi']}, relance le {r['relance_le']}) {r['url']}")
    elif args.cmd == "liste":
        for r in commun.lire_suivi():
            if not args.statut or r["statut"] == args.statut:
                print(f"{r['statut']:<12} {r['score']:>4}  {r['entreprise']} — {r['poste']}  [{r['id']}]")


if __name__ == "__main__":
    main()
