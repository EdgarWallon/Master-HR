"""
Génère une lettre de motivation Word (.docx) + PDF à partir de lettre.md, avec une mise en
page neutre et sobre. Les coordonnées (prénom, nom, email, téléphone, ville) sont lues dans
infos.md : rien n'est écrit en dur.

Format de lettre.md :
    ---
    entreprise: Fluxo
    date: Paris, 12 mars 2026
    objet: Candidature – Business Operations Manager
    salutation: Madame, Monsieur,
    formule: Cordialement,
    ---
    Paragraphe 1…

    Paragraphe 2…

Usage :
    python app/outils/generer_lm.py mes_donnees/candidatures/2026-03-12_Fluxo/lettre.md
→ « Lettre de motivation - Prénom Nom.docx » (+ .pdf) dans le même dossier
  (« Cover Letter - Prénom Nom » si la salutation est en anglais).

Dépendances (optionnelles) : pip install -r app/requirements.txt
  - python-docx : obligatoire pour ce script ;
  - PDF : docx2pdf (nécessite Microsoft Word, Windows / macOS) ou LibreOffice (`soffice`).
    Sans l'un des deux, seul le .docx est créé.
"""
from __future__ import annotations

import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

try:
    import docx
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Cm, Pt, RGBColor
except ImportError:
    sys.exit("python-docx manque. Installe-le avec :  pip install -r app/requirements.txt\n"
             "(ou colle simplement le texte de lettre.md dans le formulaire)")

POLICE = "Calibri"
TAILLE = 11

CHAMPS = {
    "prenom": ("prénom", "prenom", "first name"),
    "nom": ("nom", "last name"),
    "email": ("email", "e-mail"),
    "telephone": ("téléphone", "telephone", "phone"),
    "ville": ("ville", "city"),
}


def lire_infos() -> dict[str, str]:
    p = commun.DONNEES / "infos.md"
    if not p.is_file():
        sys.exit("infos.md introuvable : fais d'abord la configuration (« Lance la configuration »).")
    infos = {}
    for ligne in p.read_text(encoding="utf-8").splitlines():
        cell = [c.strip() for c in ligne.strip().strip("|").split("|")]
        if len(cell) < 2:
            continue
        cle = cell[0].lower().split("/")
        cle = [c.strip(" *") for c in cle]
        val = cell[1].strip("[]` ")
        for k, alias in CHAMPS.items():
            if k not in infos and any(c in alias for c in cle):
                infos[k] = val
    manquants = [k for k in ("prenom", "nom") if not infos.get(k)]
    if manquants:
        sys.exit(f"infos.md : champ(s) {', '.join(manquants)} introuvable(s) dans le tableau.")
    return infos


def parse(src: Path):
    raw = src.read_text(encoding="utf-8").replace("\r\n", "\n")
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n(.*)$", raw, re.S)
    if not m:
        sys.exit(f"En-tête --- manquant dans {src}")
    meta = {k.strip(): v.strip() for k, v in (l.split(":", 1) for l in m.group(1).splitlines() if ":" in l)}
    corps = [re.sub(r"\s*\n\s*", " ", p.strip()) for p in re.split(r"\n\s*\n", m.group(2)) if p.strip()]
    return meta, corps


def paragraphe(d, texte="", gras=False, aligne=None, apres=0, couleur=None, taille=TAILLE):
    p = d.add_paragraph()
    p.paragraph_format.space_after = Pt(apres)
    p.paragraph_format.space_before = Pt(0)
    if aligne is not None:
        p.alignment = aligne
    if texte:
        r = p.add_run(texte)
        r.bold = gras
        r.font.size = Pt(taille)
        if couleur:
            r.font.color.rgb = couleur
    return p


def construire(src: Path) -> None:
    infos = lire_infos()
    meta, corps = parse(src)
    nom_complet = f"{infos['prenom']} {infos['nom']}"
    anglais = meta.get("salutation", "").lower().startswith(("dear", "hello", "hi "))

    d = docx.Document()
    sec = d.sections[0]
    sec.top_margin = sec.bottom_margin = Cm(2.2)
    sec.left_margin = sec.right_margin = Cm(2.5)
    style = d.styles["Normal"]
    style.font.name = POLICE
    style.font.size = Pt(TAILLE)
    style.paragraph_format.line_spacing = 1.15

    gris = RGBColor(0x55, 0x5E, 0x6B)
    paragraphe(d, nom_complet, gras=True, taille=13)
    for k in ("email", "telephone", "ville"):
        if infos.get(k):
            paragraphe(d, infos[k], couleur=gris)
    paragraphe(d, apres=10)
    paragraphe(d, meta.get("entreprise", ""), gras=True, aligne=WD_ALIGN_PARAGRAPH.RIGHT)
    paragraphe(d, meta.get("date", ""), aligne=WD_ALIGN_PARAGRAPH.RIGHT, apres=18)
    if meta.get("objet"):
        paragraphe(d, meta["objet"], gras=True, apres=14)
    paragraphe(d, meta.get("salutation", "Dear Hiring Team," if anglais else "Madame, Monsieur,"), apres=10)
    for texte in corps:
        paragraphe(d, texte, aligne=WD_ALIGN_PARAGRAPH.JUSTIFY, apres=9)
    paragraphe(d, apres=4)
    paragraphe(d, meta.get("formule", "Kind regards," if anglais else "Cordialement,"))
    paragraphe(d, nom_complet)

    base = f"{'Cover Letter' if anglais else 'Lettre de motivation'} - {nom_complet}"
    out_docx = src.parent / f"{base}.docx"
    out_pdf = src.parent / f"{base}.pdf"
    d.save(out_docx)

    pdf_ok, raison = False, ""
    try:
        from docx2pdf import convert  # nécessite Word
        convert(str(out_docx), str(out_pdf))
        pdf_ok = out_pdf.exists()
    except Exception as e:  # docx2pdf absent, Word absent ou occupé
        raison = f"docx2pdf : {type(e).__name__}"
    if not pdf_ok:
        soffice = shutil.which("soffice") or shutil.which("libreoffice")
        if soffice:
            subprocess.run([soffice, "--headless", "--convert-to", "pdf", "--outdir", str(src.parent), str(out_docx)],
                           capture_output=True, timeout=120)
            pdf_ok = out_pdf.exists()
        elif not raison:
            raison = "ni Word ni LibreOffice trouvés"

    mots = sum(len(p.split()) for p in corps)
    print(f"OK : {out_docx.name}{' + PDF' if pdf_ok else ''} — {mots} mots dans le corps")
    if not pdf_ok:
        print(f"PDF non généré ({raison}). Ouvre le .docx et fais « Enregistrer en PDF ».")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for arg in sys.argv[1:]:
        construire(Path(arg))
