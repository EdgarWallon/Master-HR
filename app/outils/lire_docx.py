"""
Extrait le texte d'un fichier .docx, sans dépendance (un .docx est un zip de XML).

    python app/outils/lire_docx.py "mes_donnees/mon_dossier/Lettre Fluxo.docx"
"""
import re
import sys
import zipfile
from xml.etree import ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def lire(chemin: str) -> str:
    with zipfile.ZipFile(chemin) as z:
        racine = ET.fromstring(z.read("word/document.xml"))
    paragraphes = []
    for p in racine.iter(W + "p"):
        morceaux = []
        for el in p.iter():
            if el.tag == W + "t" and el.text:
                morceaux.append(el.text)
            elif el.tag in (W + "br", W + "cr"):
                morceaux.append("\n")
            elif el.tag == W + "tab":
                morceaux.append("\t")
        paragraphes.append("".join(morceaux))
    return re.sub(r"\n{3,}", "\n\n", "\n".join(paragraphes)).strip()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for f in sys.argv[1:]:
        if len(sys.argv) > 2:
            print(f"===== {f} =====")
        print(lire(f))
