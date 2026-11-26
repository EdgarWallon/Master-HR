# Master-HR

**Ton assistant de recherche d'emploi, propulsé par Claude.**
Tu déposes ton CV, Claude apprend à te connaître, puis il te propose des offres sous forme de
cartes : tu choisis **Postuler** ou **Passer**. Quand tu postules, il écrit la lettre et les
réponses dans ton style et remplit le formulaire dans ton Chrome.
**Il ne clique jamais sur « Envoyer » à ta place** : tu relis, tu envoies.

<!-- CAPTURE : ajouter ici une capture ou un GIF des cartes d'offres (docs/apercu.gif) -->
> 📸 *Aperçu à venir.*

---

## Avant de commencer (une seule fois)

Il te faut :

1. **Claude Desktop** avec un abonnement Claude (Pro ou Max) → [claude.com/download](https://claude.com/download)
2. **L'extension Claude in Chrome**, connectée à ton compte Claude → [claude.com/chrome](https://claude.com/chrome)
3. **Python** (version 3.10 ou plus) → [python.org/downloads](https://www.python.org/downloads/)
   *Sur Windows, coche bien « Add Python to PATH » pendant l'installation.*
4. **Git** → [git-scm.com/downloads](https://git-scm.com/downloads)
5. Un compte **Welcome to the Jungle**, connecté dans Chrome, avec ton CV et tes préférences de
   recherche remplis. C'est la principale source d'offres.

## Installation : 4 étapes

**1. Télécharge le projet.** Ouvre un terminal (sur Windows : *PowerShell*) et tape :
```
git clone https://github.com/EdgarPrimeo/Master-HR.git
```

**2. Ouvre le dossier `Master-HR` dans Claude Desktop** (onglet *Code* → choisir un dossier).

**3. Active Claude in Chrome (une seule fois).** Dans la fenêtre Claude, tape `/chrome` et
choisis **« Enabled by default »**. Sans ça, Claude ne peut ni lire tes offres WTTJ ni remplir
les formulaires.

**4. Écris « C'est parti » dans Claude.**
Le site Master-HR s'ouvre dans ton navigateur (http://localhost:8765). **Tout se passe là-bas.**
Laisse simplement la fenêtre Claude ouverte en arrière-plan : c'est elle qui travaille.

> La première fois, Claude Code te demande peut-être d'autoriser certaines actions (lancer un
> script Python, ouvrir une page dans Chrome…). Accepte celles qui concernent ce projet.

---

## Comment ça marche

**① Démarrage.** Sur le site, tu glisses ton CV, puis 2 à 5 lettres de motivation que tu as
écrites (Claude y apprend ton style), et tu colles le lien de ton LinkedIn.

**② Entretien.** Claude lit tout, puis te pose des questions faites pour toi : ce que tu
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

Tu peux aussi parler à Claude directement dans la fenêtre : « Trouve-moi 2 offres en fintech »,
« La lettre pour Fluxo est trop formelle », « Plus jamais de postes dans l'audit »…

---

## Tes données restent chez toi

- Ton CV, tes lettres, ton profil et ton suivi restent **sur ton ordinateur**, dans des dossiers
  que Git ignore. Le site n'est accessible que depuis ta machine.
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
| Le site affiche « Claude n'écoute pas » | Dans Claude Desktop, ouvre le projet et écris « C'est parti ». Garde la fenêtre ouverte. |
| Le site ne s'ouvre pas | Va sur http://localhost:8765. Sinon, dis à Claude « Ouvre le site ». |
| « Chrome n'est pas connecté » | Tape `/chrome` dans Claude et choisis « Enabled by default » (à faire une fois). Vérifie aussi que l'icône Claude est connectée dans Chrome, avec le même compte. Puis *Réessayer* sur le site. |
| Un bouton du site répond « Action inconnue » | Le site tourne avec une ancienne version (après une mise à jour). Ferme la session Claude et rouvre-la : le site redémarre tout seul. |
| « Ce site n'est pas autorisé » dans Chrome | L'extension demande ton accord par site : clique sur *Autoriser*. |
| Le formulaire ne se remplit pas | Certains sites bloquent le remplissage : Claude te donne alors les réponses à copier-coller (dossier *Lettre & réponses*). |
| Le CV ne s'ajoute pas au formulaire | Certains sites (Workday, Google…) l'interdisent : ajoute-le à la main. |
| Les offres ne me correspondent pas | Passe-les en disant pourquoi, et vérifie tes préférences sur Welcome to the Jungle. |
| `python` n'est pas reconnu (Windows) | Réinstalle Python en cochant « Add Python to PATH ». |
| Pas de PDF pour la lettre | Il faut Microsoft Word ou LibreOffice, et `pip install -r requirements.txt`. Sinon, Claude colle la lettre en texte. |
| Je veux tout recommencer | Supprime `profil.md`, `criteres.md`, `style_LM.md`, `infos.md` et le dossier `setup/`, puis recharge le site. |

---

<details>
<summary><strong>Pour les curieux : comment c'est construit</strong></summary>

- `CLAUDE.md` : le « cerveau » de l'agent (règles, procédures, astuces par site).
- `site/` + `outils/serveur.py` : le site local (Python standard, aucune dépendance).
- Le site dépose des demandes dans `etat/taches.json` ; Claude, à l'écoute via
  `outils/attendre.py`, les traite et rend compte avec `outils/tache.py`.
- `.claude/settings.json` : au démarrage de la session, lance le site (`outils/demarrer.py`).
- `outils/scanner_ats.py` : API publiques Ashby / Lever / Greenhouse ; boîtes de départ dans
  `sources.json`, les tiennes dans `sources.local.json` (privé).
- `outils/generer_lm.py` : lettre en Word / PDF (optionnel : `pip install -r requirements.txt`).
- `.githooks/pre-commit` : bloque tout commit de données personnelles.

</details>

Licence [MIT](LICENSE). Contributions bienvenues (code et astuces génériques, jamais de données personnelles).
