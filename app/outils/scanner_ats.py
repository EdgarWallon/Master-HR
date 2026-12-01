"""
Scanne les API PUBLIQUES et documentées des job boards Ashby, Lever et Greenhouse.

    python app/outils/scanner_ats.py                 # toutes les boîtes de sources*.json, filtrées
    python app/outils/scanner_ats.py --tout          # sans filtre mots-clés / lieux
    python app/outils/scanner_ats.py --entreprise photoroom   # toutes les offres d'une boîte (mode « boîte d'abord »)
    python app/outils/scanner_ats.py --entreprise photoroom --ats ashby

Filtres lus dans criteres.md (blocs ```mots-cles```, ```mots-exclus```, ```lieux```, ```experience-max```,
```entreprises-exclues``` ; les ```entreprises-reve``` passent en tête de liste).
Sortie : mes_donnees/offres/ats_AAAA-MM-JJ.json (avec descriptions complètes) + résumé à l'écran.
Les offres déjà présentes dans mes_donnees/suivi/suivi.csv (même id ou même URL) sont marquées et retirées.
Aucune dépendance : bibliothèque standard uniquement.
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import html
import json
import re
import sys
import unicodedata
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402

ROOT = commun.ROOT
UA = "Master-HR/1.0 (assistant de recherche d'emploi open source)"
URLS = {
    "ashby": "https://api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true",
    "lever": "https://api.lever.co/v0/postings/{slug}?mode=json",
    "greenhouse": "https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true",
}

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


# ---------------------------------------------------------------- utilitaires
def norm(s) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode()
    return s.lower()


def texte_html(h: str) -> str:
    h = html.unescape(h or "")
    h = re.sub(r"(?i)<br\s*/?>|</p>|</li>|</h\d>", "\n", h)
    h = re.sub(r"(?i)<li[^>]*>", "- ", h)
    h = re.sub(r"<[^>]+>", "", h)
    h = html.unescape(h)
    return re.sub(r"\n{3,}", "\n\n", re.sub(r"[ \t\xa0]+", " ", h)).strip()


def get_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def charger_sources() -> dict[str, list[str]]:
    ats: dict[str, list[str]] = {k: [] for k in URLS}
    for p in (commun.APP / "sources.json", commun.DONNEES / "sources.local.json"):
        if not p.is_file():
            continue
        data = json.loads(p.read_text(encoding="utf-8"))
        for k, slugs in (data.get("ats") or {}).items():
            if k in ats:
                ats[k] += [s for s in slugs if s not in ats[k]]
    return ats


def bloc(md: str, nom: str) -> list[str]:
    m = re.search(r"```" + re.escape(nom) + r"\s*\n(.*?)```", md, re.S)
    if not m:
        return []
    return [norm(l.strip()) for l in m.group(1).splitlines() if l.strip() and not l.strip().startswith("#")]


def charger_filtres() -> dict[str, list[str]]:
    p = commun.DONNEES / "criteres.md"
    if not p.is_file():
        p = commun.APP / "modeles" / "criteres.exemple.md"
        print(f"(criteres.md absent : filtres d'exemple de {p.relative_to(ROOT)})")
    md = p.read_text(encoding="utf-8")
    xp = [int(x) for x in bloc(md, "experience-max") if x.strip().isdigit()]
    return {"mots": bloc(md, "mots-cles"), "exclus": bloc(md, "mots-exclus"), "lieux": bloc(md, "lieux"),
            "experience_max": xp[0] if xp else None,
            "boites_exclues": bloc(md, "entreprises-exclues"), "boites_reve": bloc(md, "entreprises-reve")}


SUFFIXES = {"inc", "sas", "sa", "sarl", "ltd", "gmbh", "group", "groupe", "co", "hq", "io", "ai", "app", "france"}


def compact(s) -> str:
    """« Datadog Inc. » → « datadog » : minuscules, sans accents, sans suffixe juridique ni espaces."""
    mots = re.findall(r"[a-z0-9]+", norm(s))
    while len(mots) > 1 and mots[-1] in SUFFIXES:
        mots.pop()
    return "".join(mots)


def meme_boite(o: dict, noms: list[str]) -> str | None:
    """« Back Market » reconnaît le slug « backmarket » ; « Datadog Inc » reconnaît « datadog »."""
    cibles = {compact(o["entreprise"]), compact(o["slug"])}
    for n in noms:
        c = compact(n)
        if c and (c in cibles or (len(c) >= 5 and any(x.startswith(c) for x in cibles))):
            return n
    return None


MOTS_NOMBRES = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
                "eight": 8, "ten": 10, "un": 1, "une": 1, "deux": 2, "trois": 3, "quatre": 4,
                "cinq": 5, "sept": 7, "huit": 8, "dix": 10}
_NB = r"(\d{1,2}|" + "|".join(MOTS_NOMBRES) + r")"
# « 5+ years of experience », « at least 3 years », « 3-5 years' experience »,
# « 4 ans d'expérience », « minimum 5 ans », « expérience de 3 ans »
# Le texte est passé par norm() : minuscules, sans accents (« expérience » → « experience »).
RE_EXPERIENCE = re.compile(
    r"\b" + _NB + r"\s*(?:\+|\s*(?:-|a|to)\s*\d{1,2})?\s*\+?\s*(?:years?|yrs?|ans|annees)\b"
    r"(?=[^.\n]{0,40}?\bd?exp)"  # « d’expérience » : l'apostrophe typographique disparaît
    r"|\bexperience\b[^.\n]{0,25}?\b" + _NB + r"\s*\+?\s*(?:years?|ans|annees)\b")


def experience_exigee(texte: str) -> int | None:
    """Plus petit nombre d'années demandé dans l'annonce (borne basse d'une fourchette), ou None.
    On prend le minimum des mentions trouvées : mieux vaut garder une offre à tort que l'écarter."""
    valeurs = []
    for m in RE_EXPERIENCE.finditer(norm(texte)[:20000]):
        brut = next(g for g in m.groups() if g)
        n = int(brut) if brut.isdigit() else MOTS_NOMBRES.get(brut)
        if n and 1 <= n <= 20:
            valeurs.append(n)
    return min(valeurs) if valeurs else None


def contient(texte: str, motifs: list[str]) -> str | None:
    t = f" {norm(texte)} "
    for m in motifs:
        if re.search(r"(?<![a-z0-9])" + re.escape(m) + r"(?![a-z0-9])", t):
            return m
    return None


# ---------------------------------------------------------------- normalisation par ATS
def ashby(slug: str, data: dict) -> list[dict]:
    out = []
    for j in data.get("jobs", []):
        if j.get("isListed") is False:
            continue
        lieux = [j.get("location") or ""] + [x.get("location", "") for x in j.get("secondaryLocations") or []]
        comp = j.get("compensation") or {}
        out.append({
            "id": f"ashby-{slug}-{j.get('id')}",
            "ats": "ashby", "slug": slug, "entreprise": slug,
            "poste": j.get("title", ""),
            "equipe": j.get("department") or j.get("team") or "",
            "lieu": " / ".join(x for x in lieux if x),
            "remote": bool(j.get("isRemote")) or (j.get("workplaceType") or "").lower() == "remote",
            "contrat": j.get("employmentType") or "",
            "salaire": comp.get("compensationTierSummary") or comp.get("scrapeableCompensationSalarySummary") or "",
            "publiee": (j.get("publishedAt") or "")[:10],
            "url": j.get("jobUrl") or "",
            "url_candidature": j.get("applyUrl") or "",
            "description": j.get("descriptionPlain") or texte_html(j.get("descriptionHtml", "")),
        })
    return out


def lever(slug: str, data: list) -> list[dict]:
    out = []
    for j in data if isinstance(data, list) else []:
        cat = j.get("categories") or {}
        lieux = cat.get("allLocations") or [cat.get("location") or ""]
        sal = j.get("salaryRange") or {}
        salaire = ""
        if sal.get("min") or sal.get("max"):
            salaire = f"{sal.get('min', '?')}–{sal.get('max', '?')} {sal.get('currency', '')} / {sal.get('interval', '')}".strip()
        desc = [j.get("descriptionPlain") or ""]
        for l in j.get("lists") or []:
            desc.append(f"\n{l.get('text', '')}\n{texte_html(l.get('content', ''))}")
        desc.append(j.get("additionalPlain") or "")
        ts = j.get("createdAt")
        out.append({
            "id": f"lever-{slug}-{j.get('id')}",
            "ats": "lever", "slug": slug, "entreprise": slug,
            "poste": j.get("text", ""),
            "equipe": cat.get("team") or cat.get("department") or "",
            "lieu": " / ".join(x for x in lieux if x),
            "remote": (j.get("workplaceType") or "").lower() == "remote",
            "contrat": cat.get("commitment") or "",
            "salaire": salaire,
            "publiee": datetime.fromtimestamp(ts / 1000, timezone.utc).date().isoformat() if ts else "",
            "url": j.get("hostedUrl") or "",
            "url_candidature": j.get("applyUrl") or "",
            "description": "\n".join(d for d in desc if d).strip(),
        })
    return out


def greenhouse(slug: str, data: dict) -> list[dict]:
    out = []
    for j in data.get("jobs", []):
        lieu = (j.get("location") or {}).get("name", "")
        out.append({
            "id": f"greenhouse-{slug}-{j.get('id')}",
            "ats": "greenhouse", "slug": slug, "entreprise": j.get("company_name") or slug,
            "poste": j.get("title", ""),
            "equipe": ", ".join(d.get("name", "") for d in j.get("departments") or []),
            "lieu": lieu,
            "remote": "remote" in norm(lieu),
            "contrat": "",
            "salaire": "",
            "publiee": (j.get("first_published") or j.get("updated_at") or "")[:10],
            "url": j.get("absolute_url") or "",
            "url_candidature": j.get("absolute_url") or "",
            "description": texte_html(j.get("content", "")),
        })
    return out


PARSEURS = {"ashby": ashby, "lever": lever, "greenhouse": greenhouse}


def scanner(ats: str, slug: str) -> tuple[str, str, list[dict] | str]:
    try:
        return ats, slug, PARSEURS[ats](slug, get_json(URLS[ats].format(slug=slug)))
    except urllib.error.HTTPError as e:
        return ats, slug, f"HTTP {e.code}"
    except Exception as e:  # réseau, JSON…
        return ats, slug, type(e).__name__


# ---------------------------------------------------------------- programme
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--entreprise", help="slug d'une seule boîte (toutes ses offres, sans filtre)")
    ap.add_argument("--ats", choices=list(URLS), help="avec --entreprise : limiter à un ATS")
    ap.add_argument("--tout", action="store_true", help="ne pas filtrer par mots-clés / lieux")
    ap.add_argument("--max", type=int, default=60, help="nombre max d'offres affichées (défaut 60)")
    args = ap.parse_args()

    if args.entreprise:
        cibles = [(a, args.entreprise) for a in ([args.ats] if args.ats else URLS)]
        filtrer = False
    else:
        cibles = [(a, s) for a, slugs in charger_sources().items() for s in slugs]
        filtrer = not args.tout
    filtres = charger_filtres() if filtrer else {"mots": [], "exclus": [], "lieux": [], "experience_max": None,
                                                 "boites_exclues": [], "boites_reve": []}
    trop_xp = boites_exclues = 0

    vus = commun.lire_suivi()
    ids_vus = {r["id"] for r in vus}
    urls_vues = {r["url"].split("?")[0].rstrip("/") for r in vus if r["url"]}

    offres, erreurs = [], []
    with cf.ThreadPoolExecutor(max_workers=8) as ex:
        for ats, slug, res in ex.map(lambda c: scanner(*c), cibles):
            if isinstance(res, str):
                erreurs.append(f"{ats}/{slug} : {res}")
            else:
                offres += res

    total = len(offres)
    gardees = []
    for o in offres:
        if o["id"] in ids_vus or o["url"].split("?")[0].rstrip("/") in urls_vues:
            continue
        if filtrer and meme_boite(o, filtres["boites_exclues"]):
            boites_exclues += 1
            continue
        o["reve"] = bool(filtrer and meme_boite(o, filtres["boites_reve"]))
        if filtrer:
            if filtres["exclus"] and contient(o["poste"], filtres["exclus"]):
                continue
            mot = contient(f"{o['poste']} {o['equipe']}", filtres["mots"]) if filtres["mots"] else "—"
            if not mot:
                continue
            if filtres["lieux"] and not (contient(o["lieu"], filtres["lieux"])
                                         or (o["remote"] and "remote" in filtres["lieux"])):
                continue
            o["mot_cle"] = mot
        o["experience_min"] = experience_exigee(o["description"])
        if filtrer and filtres["experience_max"] and (o["experience_min"] or 0) >= filtres["experience_max"]:
            trop_xp += 1
            continue
        gardees.append(o)
    gardees.sort(key=lambda o: o["publiee"], reverse=True)
    gardees.sort(key=lambda o: not o.get("reve"))  # entreprises de rêve d'abord (tri stable)

    dossier = commun.OFFRES
    dossier.mkdir(parents=True, exist_ok=True)
    nom = f"ats_{args.entreprise}_{commun.aujourdhui()}.json" if args.entreprise else f"ats_{commun.aujourdhui()}.json"
    sortie = dossier / nom
    sortie.write_text(json.dumps(gardees, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"{len(cibles)} job boards interrogés, {total} offres, {len(gardees)} retenues"
          f"{' après filtres' if filtrer else ''} (hors suivi)."
          + (f" {trop_xp} écartées car elles exigent {filtres['experience_max']} ans d'expérience ou plus."
             if trop_xp else "")
          + (f" {boites_exclues} chez des entreprises que tu exclus." if boites_exclues else ""))
    for i, o in enumerate(gardees[: args.max]):
        sal = f" · {o['salaire']}" if o["salaire"] else ""
        sal += f" · {o['experience_min']}+ ans" if o.get("experience_min") else ""
        print(f"[{i}] {'★ ' if o.get('reve') else ''}{o['entreprise']} — {o['poste']} · {o['lieu'] or '?'}{' (remote)' if o['remote'] else ''}{sal} · {o['publiee']}\n     {o['url']}")
    if len(gardees) > args.max:
        print(f"… et {len(gardees) - args.max} autres dans le fichier.")
    if erreurs:
        print("\nJob boards sans réponse (slug faux, boîte partie sur un autre ATS…) :")
        for e in erreurs:
            print("  -", e)
    print(f"\nDétail complet (descriptions) : {sortie.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
