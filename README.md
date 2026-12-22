# Master-HR

**Ton assistant de recherche d'emploi, propulsé par Claude.**
Tu déposes ton CV, Claude apprend à te connaître, puis il te propose des offres sous forme de
cartes : tu choisis **Postuler** ou **Passer**. Quand tu postules, il écrit la lettre et les
réponses dans ton style et remplit le formulaire dans ton Chrome.
**Il ne clique jamais sur « Envoyer » à ta place** : tu relis, tu envoies.

<p align="center">
  <img src=".github/apercu.png" alt="La page Offres de Master-HR : une carte d'offre fictive (Lumen Santé, Business Operations Manager, 8/10) avec pourquoi ça colle, ce qu'ils demandent, le risque, et les boutons Passer et Postuler" width="820">
</p>
<p align="center"><sub>Une offre fictive : glisse la carte à droite pour postuler, à gauche pour passer.</sub></p>

---

## Installation : une seule commande

**Mac** : ouvre *Terminal* (Cmd + Espace, tape « Terminal », Entrée), colle cette ligne, Entrée :
```bash
curl -fsSL https://raw.githubusercontent.com/EdgarWallon/Master-HR/main/installer.sh | bash
```

**Windows** : ouvre *PowerShell* (touche Windows, tape « PowerShell », Entrée), colle cette ligne, Entrée :
```powershell
irm https://raw.githubusercontent.com/EdgarWallon/Master-HR/main/installer.ps1 | iex
```

C'est tout : ce qui manque s'installe tout seul, puis le site s'ouvre dans ton navigateur.
**Les fois suivantes : double-clique sur l'icône « Master-HR » de ton Bureau.** Le site s'ouvre
dans Chrome. Une fenêtre de texte s'ouvre aussi : c'est Claude qui travaille, laisse-la ouverte.

**Il te faut** un abonnement Claude (Pro ou Max) et
[Google Chrome](https://www.google.com/chrome/) avec l'extension
[Claude in Chrome](https://claude.com/chrome). Un compte
[Welcome to the Jungle](https://www.welcometothejungle.com/fr) rempli (et, si tu veux, Indeed)
permet à Claude de trouver plus d'offres.

**La première fois**, connecte-toi à ton compte Claude et accepte les autorisations qui
concernent ce projet. Sur Mac, des fenêtres peuvent te demander d'installer des outils :
accepte-les, l'installation continue ensuite toute seule.

---

## Tout supprimer

Mets à la corbeille le dossier **Master-HR** et l'icône **Master-HR** du Bureau. Tes données et les
bibliothèques sont dans ce dossier. Restent Git, Python et Claude Code, qui servent aussi à autre
chose, et l'historique que Claude Code garde dans le dossier caché `.claude` de ton compte.

---

## Comment ça marche

**① Démarrage.** Sur le site, tu glisses ton CV, puis 2 à 5 lettres de motivation que tu as
écrites (Claude y apprend ton style), et tu colles le lien de ton LinkedIn.

**② Entretien.** Un recruteur choisi selon ton profil (Camille, Dominique ou Samir) te pose les
questions à voix haute, une par une ; tu peux aussi remplir un simple formulaire. Tu réponds au
clavier, ou avec la dictée de ton ordinateur. Claude lit tout, puis te pose des questions faites pour toi : ce que tu
cherches, ton salaire minimum, tes secteurs, tes réalisations… Tu réponds à ton rythme.
Il en tire ton profil, tes critères et ton guide d'écriture.

**③ Offres.** Clique sur *Trouve-moi 3 offres*. Claude cherche (tes matchs Welcome to the
Jungle, les pages carrières des startups, les job boards des fonds d'investissement), lit
chaque annonce en entier et te présente les meilleures en cartes : salaire, pourquoi ça colle,
ce qu'ils demandent, le risque, un score sur 10.
→ **Postuler** (ou glisse à droite) / **Passer** (ou glisse à gauche, et dis pourquoi : il
apprend de tes choix).

**④ Candidature.** Quand tu postules, Claude vérifie que l'offre est encore ouverte, écrit la
lettre et les réponses, et remplit le formulaire dans un onglet de ton Chrome. Il te dit ce
qu'il reste à faire (case à cocher, CAPTCHA…). Tu relis, tu cliques sur *Envoyer*, puis
*C'est envoyé* sur le site.

**⑤ Suivi.** La page *Suivi* liste toutes tes candidatures, avec les relances à faire et le
détail de chacune (offre, réponses, lettre). Tu y notes un entretien obtenu ou un refus.

Une fois ton profil prêt, l'accueil montre ce qui t'attend aujourd'hui (à envoyer, à relancer,
à découvrir). Tu peux aussi coller l'adresse d'une offre que tu as repérée, relire et corriger
tes fiches, et demander à Claude d'écrire une relance. Après *Postuler* ou *Passer*, tu as
quelques secondes pour *Annuler*.

Tu peux aussi parler à Claude directement dans le terminal : « Trouve-moi 2 offres en fintech »,
« La lettre pour Fluxo est trop formelle », « Plus jamais de postes dans l'audit »…

---

## Ce qu'il y a dans le dossier

```
Master-HR/
├── app/            le programme : tu n'as pas besoin d'y toucher
├── mes_donnees/    tout ce qui est à toi : CV, lettres, profil, suivi, candidatures
├── CLAUDE.md       les consignes de l'agent
└── installer.ps1 / installer.sh
```

Tout se fait depuis le site : tu n'as normalement jamais besoin d'ouvrir ces dossiers.

## Tes données restent chez toi

- Ton CV, tes lettres, ton profil et ton suivi restent **sur ton ordinateur**, dans
  `mes_donnees/`, que Git ignore. Le site n'est accessible que depuis ta machine.
  Seules tes conversations avec Claude passent par ton compte Claude, comme pour tout usage de Claude.
- Une protection empêche d'envoyer ces fichiers sur GitHub par erreur.
- ⚠️ **Ne rends jamais public un fork de ce projet dans lequel tu aurais ajouté tes fichiers.**

## Bonnes pratiques

- C'est un **assistant**, pas un robot d'envoi : **relis chaque candidature** avant d'envoyer.
- Quelques candidatures soignées par semaine valent mieux que 50 envois en masse.
- Master-HR lit les sites normalement, dans ton navigateur, et respecte leurs protections.
  Il ne coche jamais de case de consentement et ne crée pas de compte à ta place.
- Il ne mentionne jamais dans une candidature qu'une IA t'aide.

---

## Problèmes fréquents

| Le problème | La solution |
|---|---|
| Le site affiche « Claude n'écoute pas » | La fenêtre de Claude a été fermée : double-clique sur l'icône **Master-HR** du Bureau (ou recolle la commande d'installation). |
| Le site ne s'ouvre pas | Va sur http://localhost:8765. Sinon, dis à Claude « Ouvre le site ». |
| « Chrome n'est pas connecté » | Vérifie que Chrome est ouvert et que l'icône Claude de l'extension est connectée, avec le même compte. Puis *Réessayer* sur le site. Si tu as lancé Claude sans la commande : tape `/chrome` dans Claude. |
| Un bouton du site répond « Action inconnue » | Le site tourne avec une ancienne version. Ferme le terminal et recolle la commande : le site redémarre tout seul. |
| « Ce site n'est pas autorisé » dans Chrome | L'extension demande ton accord par site : clique sur *Autoriser*. |
| Le formulaire ne se remplit pas | Certains sites bloquent le remplissage : Claude te donne alors les réponses à copier-coller (dossier *Lettre & réponses*). |
| Le CV ne s'ajoute pas au formulaire | Certains sites (Workday, Google…) l'interdisent : ajoute-le à la main. |
| Les offres ne me correspondent pas | Passe-les en disant pourquoi, et vérifie tes préférences sur Welcome to the Jungle. L'ordre des sites où Claude cherche est dans `mes_donnees/criteres.md` (bloc `sources`) : demande-lui de le changer. |
| « … n'est pas reconnu » ou « pas encore visible » (Windows) | Ferme PowerShell, rouvre-le et recolle la commande. |
| `irm` ou `winget` refusé (PC d'entreprise) | Ton PC bloque les installations : installe à la main [Git](https://git-scm.com/downloads), [Python](https://www.python.org/downloads/) et [Claude Code](https://claude.com/claude-code), puis recolle la commande. |
| Pas de PDF pour la lettre | Il faut Microsoft Word ou LibreOffice. Sinon, Claude colle la lettre en texte. |
| Je veux tout recommencer | Page *Mon profil* → **Repartir de zéro**. Ton suivi et tes candidatures sont gardés. |

---

<details>
<summary><strong>Pour les curieux : comment c'est construit</strong></summary>

- `CLAUDE.md` : le « cerveau » de l'agent (règles, procédures, astuces par site).
- `app/site/` + `app/outils/serveur.py` : le site local (Python standard, aucune dépendance).
- Le site dépose des demandes dans `mes_donnees/etat/taches.json` ; Claude, à l'écoute via
  `app/outils/attendre.py`, les traite et rend compte avec `app/outils/tache.py`.
- `installer.ps1` / `installer.sh` : installation et lancement (`claude --chrome "C'est parti"`).
- `.claude/settings.json` : au démarrage de la session, lance le site (`app/outils/demarrer.py`).
- `app/outils/scanner_ats.py` : API publiques Ashby / Lever / Greenhouse ; boîtes de départ dans
  `app/sources.json`, les tiennes dans `mes_donnees/sources.local.json` (privé).
- `app/outils/generer_lm.py` : lettre en Word / PDF (optionnel : `pip install -r app/requirements.txt`).
- `app/modeles/` : la structure des fichiers de profil et des questions de l'entretien.
- `.githooks/pre-commit` : bloque tout commit de données personnelles.

</details>

La voix des recruteurs est produite sur ton ordinateur par [Piper](https://github.com/OHF-Voice/piper1-gpl)
(GPL-3.0), avec la voix [`fr_FR-upmc-medium`](https://huggingface.co/rhasspy/piper-voices/tree/main/fr/fr_FR/upmc/medium)
(corpus UPMC Jessica et Pierre, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)).

Licence [MIT](LICENSE). Contributions bienvenues (code et astuces génériques, jamais de données personnelles).
