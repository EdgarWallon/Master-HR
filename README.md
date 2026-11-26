# Master-HR — ton assistant de candidatures, avec Claude

**En une phrase :** Master-HR transforme Claude en assistant de recherche d'emploi. Il trouve
des offres qui te correspondent, te les présente avec un score, écrit tes lettres et tes
réponses de formulaire **dans ton style**, pré-remplit les formulaires dans ton Chrome et tient
ton suivi.
Il **ne clique jamais sur « Envoyer » à ta place** : c'est toujours toi qui relis et qui envoies.

<!-- CAPTURE : ajouter ici une capture ou un GIF du tableau de bord (docs/tableau-de-bord.png) -->
> 📸 *Capture du tableau de bord à venir.*

---

## Sommaire
1. [Ce qu'il te faut](#1-ce-quil-te-faut)
2. [Installation en 5 étapes](#2-installation-en-5-étapes)
3. [Ce qu'il faut déposer dans `mon_dossier/`](#3-ce-quil-faut-déposer-dans-mon_dossier)
4. [Les phrases à dire à Claude](#4-les-phrases-à-dire-à-claude)
5. [Le site local : entretien et tableau de bord](#5-le-site-local--entretien-et-tableau-de-bord)
6. [Comment marche la recherche d'offres](#6-comment-marche-la-recherche-doffres)
7. [Confidentialité : tout reste chez toi](#7-confidentialité--tout-reste-chez-toi)
8. [Limites et bonnes pratiques](#8-limites-et-bonnes-pratiques)
9. [FAQ et dépannage](#9-faq-et-dépannage)

---

## 1. Ce qu'il te faut

| Quoi | Pourquoi | Lien |
|---|---|---|
| **Claude Code** : l'app desktop (onglet *Code*) ou le CLI, avec un abonnement Claude (Pro ou Max) | C'est Claude qui fait tout le travail | [claude.com/claude-code](https://claude.com/claude-code) |
| **L'extension Claude in Chrome**, installée et connectée à ton compte Claude | Pour lire les offres et pré-remplir les formulaires dans ton navigateur | [claude.com/chrome](https://claude.com/chrome) |
| **Un compte Welcome to the Jungle**, connecté dans ce Chrome, avec un profil rempli (CV uploadé + préférences de recherche) | La meilleure source d'offres passe par tes « matchs » WTTJ | [welcometothejungle.com](https://www.welcometothejungle.com/fr) |
| **Python 3.10 ou plus** | Pour le site local et les petits outils | [python.org/downloads](https://www.python.org/downloads/) (Windows : coche *Add Python to PATH*) |
| **Git** | Pour récupérer le projet | [git-scm.com](https://git-scm.com/downloads) |

Pas besoin d'être développeur : tu parles à Claude en français, il s'occupe du reste.

---

## 2. Installation en 5 étapes

**1. Récupère le projet.** Ouvre un terminal (sur Windows : *PowerShell*) et tape :
```
git clone https://github.com/EdgarPrimeo/Master-HR.git
cd Master-HR
```

**2. Active la protection de tes données.** Ça empêche tout envoi accidentel de tes fichiers sur GitHub :
```
git config core.hooksPath .githooks
```

**3. (Optionnel) Installe la génération des lettres en Word / PDF :**
```
pip install -r requirements.txt
```
Sans ça, tout marche quand même. Les lettres restent en texte, et tu les colles dans les formulaires.

**4. Dépose tes documents** dans le dossier `mon_dossier/` : ton CV et 2 à 5 lettres de motivation
(voir [§3](#3-ce-quil-faut-déposer-dans-mon_dossier)).

**5. Ouvre le dossier avec Claude Code** (app desktop : *Code* → choisis le dossier `Master-HR` ;
ou dans le terminal : `claude`), puis dis-lui :
> **Lance la configuration**

Claude lit tes documents, puis t'ouvre un **entretien** dans ton navigateur
(http://localhost:8765). Tu réponds à ses questions à ton rythme. Ensuite, il crée tes fichiers
de profil et te demande de les relire. C'est prêt.

---

## 3. Ce qu'il faut déposer dans `mon_dossier/`

| Quoi | Obligatoire ? | Pourquoi |
|---|---|---|
| **Ton CV** en PDF (et en DOCX si tu l'as) | Oui | C'est la source de tes expériences et de tes chiffres. Claude ne dira **rien** qui n'y est pas ou que tu ne lui as pas dit. |
| **2 à 5 lettres de motivation** déjà écrites, tes meilleures | Fortement conseillé | Claude **apprend ton style** : ton ton, tes tournures, ta longueur. Sans elles, les lettres sonnent « IA générique ». Même anciennes, même pour un autre métier : ce qui compte, c'est que ce soit **toi** qui les aies écrites. |
| Ton profil LinkedIn en PDF | Optionnel | Complète le CV (LinkedIn → ton profil → *Plus* → *Enregistrer au format PDF*). |
| Des notes libres (.txt / .md) | Optionnel | Ce que tu veux, ce que tu ne veux plus, des boîtes qui te font rêver… |

Le dossier `mon_dossier/` n'est **jamais** envoyé sur GitHub.

---

## 4. Les phrases à dire à Claude

| Tu dis… | Claude… |
|---|---|
| « **Lance la configuration** » | lit `mon_dossier/`, prépare un entretien personnalisé sur le site local, puis crée ton profil. |
| « **Trouve-moi 3 offres** » | cherche sur tes sources, lit les offres en entier, les note sur 10 et te présente les 3 meilleures : salaire, ce qu'ils demandent, pourquoi ça colle, le risque. |
| « **Prépare la 1 et la 3** » | vérifie que l'offre est encore ouverte, ouvre le formulaire, écrit la lettre et les réponses, **pré-remplit** le formulaire dans Chrome, puis te dit ce qu'il te reste à faire (cases à cocher, CAPTCHA…). |
| « **J'ai envoyé Hublo et Sierra** » | met ton suivi à jour et fixe une relance à J+10. |
| « **Montre-moi le tableau de bord** » | lance le site local et te donne le lien. |
| « **Regarde tout ce que recrute [entreprise]** » | passe en revue toutes ses offres et te propose la meilleure pour toi (ou une candidature spontanée). |
| « **Pas de retour vers l'audit, jamais** » | note la règle avec la date dans tes critères et l'applique ensuite. |
| « **Refais l'entretien** » | te repose des questions quand ta recherche évolue. |

Tu peux aussi corriger une lettre en langage naturel (« trop formel », « enlève la phrase sur
le stage ») : Claude corrige, et retient la leçon pour les suivantes.

---

## 5. Le site local : entretien et tableau de bord

Lance-le à tout moment (ou demande-le à Claude) :
```
python outils/serveur.py
```
Il s'ouvre sur **http://localhost:8765**. Il tourne uniquement sur ton ordinateur.

- **Entretien** (`/entretien.html`) : les questions que Claude a préparées pour toi, avec des
  champs texte, des choix et des curseurs pour le salaire. Tout est sauvegardé automatiquement :
  tu peux fermer et revenir. Le bouton *Refaire l'entretien* archive tes réponses et repart de zéro.
- **Tableau de bord** (`/`) : toutes tes candidatures, avec des filtres par statut, une recherche,
  et des compteurs (envoyées, en attente, relances de la semaine). Clique sur une ligne pour
  voir l'offre, les questions du formulaire avec tes réponses, et la lettre (avec le PDF).
  Tu peux **changer un statut** (« entretien obtenu ! ») : Claude le verra à la session suivante.

---

## 6. Comment marche la recherche d'offres

Claude combine plusieurs sources, listées dans [`sources.json`](sources.json) :

1. **Tes matchs Welcome to the Jungle** : Claude lit la page
   [jobs-matches](https://www.welcometothejungle.com/fr/jobs-matches) dans ton Chrome connecté,
   comme tu le ferais. **La qualité dépend de tes préférences WTTJ** (intitulés de poste, niveau,
   salaire minimum). Règle-les bien.
2. **Les job boards publics de startups** (Ashby, Lever, Greenhouse) : beaucoup de boîtes tech
   n'utilisent pas WTTJ. `python outils/scanner_ats.py` interroge leurs API publiques et filtre
   avec tes mots-clés (dans ton `criteres.md`).
3. **Les job boards de fonds d'investissement** (Sequoia, Alven, Accel…) : des centaines de
   startups financées, lus dans Chrome.

**Ajouter tes propres entreprises :** crée un fichier `sources.local.json` (il reste privé) :
```json
{ "ats": { "ashby": ["nom-de-la-boite"], "lever": [], "greenhouse": [] } }
```
Le nom à mettre est la fin de l'adresse de leur page carrières, par exemple
`jobs.ashbyhq.com/`**`nom-de-la-boite`**. Ou demande simplement à Claude : « Ajoute Fluxo à mes sources ».

---

## 7. Confidentialité : tout reste chez toi

- Tes documents, ton profil, tes lettres et ton suivi restent **sur ton ordinateur**. Le site local
  n'écoute que ta machine (`127.0.0.1`), et aucune donnée n'est envoyée ailleurs. Seules les
  conversations avec Claude passent par ton compte Claude, comme pour tout usage de Claude.
- Le `.gitignore` exclut tous les fichiers personnels. Le hook installé à l'étape 2
  **bloque** tout commit qui contiendrait ton CV, ton profil, ton suivi, ou même ton nom, ton
  email ou ton téléphone.
- ⚠️ **Si tu forkes ce projet, tes données restent locales. Ne rends jamais public un fork
  dans lequel tu aurais ajouté tes fichiers.**

Vérification à la main, à tout moment :
```
python outils/verifier_confidentialite.py --tout
```

---

## 8. Limites et bonnes pratiques

- C'est un outil d'**assistance**, pas un robot d'envoi. **Relis chaque candidature** avant
  d'envoyer : tu en es responsable.
- Claude n'invente rien, mais il peut mal interpréter. Si une phrase ne te ressemble pas, dis-le-lui.
- **Pas d'envoi en masse.** Quelques candidatures soignées par semaine valent mieux que 50
  candidatures moyennes, pour toi comme pour les recruteurs.
- **Respecte les conditions d'utilisation des sites.** Master-HR lit les pages normalement, dans
  ton navigateur, et n'utilise que des API publiques documentées. Il ne contourne aucune protection.
- Claude ne coche **jamais** de case de consentement, ne résout pas de CAPTCHA et ne crée pas de
  compte à ta place : il te le signale, tu le fais.
- Claude ne mentionne jamais dans une candidature qu'une IA t'aide à postuler.

---

## 9. FAQ et dépannage

**Claude dit que l'extension Chrome n'est pas connectée.**
Ouvre Chrome, clique sur l'icône Claude dans la barre d'extensions et connecte-toi avec le même
compte que Claude Code. Garde Chrome ouvert. Dans l'app desktop, vérifie que Claude in Chrome
est activé dans les connecteurs de la session.

**« Ce site n'est pas autorisé » dans Claude in Chrome.**
L'extension demande ton accord site par site. Clique sur *Autoriser* quand elle te le propose
(welcometothejungle.com, jobs.ashbyhq.com, jobs.lever.co…), ou ajoute le site dans les
paramètres de l'extension.

**Le formulaire ne se remplit pas, ou les champs se vident.**
Certains sites (Lever, Teamtailor…) ignorent la saisie « simple ». Claude connaît les astuces
(voir `CLAUDE.md` §7) : redemande-lui en précisant le site. En dernier recours, il te donne les
réponses prêtes à copier-coller.

**Le CV ne s'uploade pas.**
Certains formulaires (iframes, Google Careers, Workday) bloquent l'upload automatique. Joins-le
à la main : Claude te le signale dans son récap.

**Le site local ne s'ouvre pas / « port déjà utilisé ».**
Il tourne peut-être déjà : va sur http://localhost:8765. Sinon : `python outils/serveur.py --port 8766`.

**`python` n'est pas reconnu (Windows).**
Réinstalle Python en cochant *Add Python to PATH*, ou utilise `py` à la place de `python`.

**Les matchs WTTJ sont hors sujet.**
Règle tes préférences dans ton profil WTTJ (intitulés, niveau, salaire). Claude ne peut pas
chercher librement sur WTTJ : le site ne le permet plus.

**Le PDF de la lettre n'est pas généré.**
La conversion utilise Microsoft Word (ou LibreOffice). Sans eux, ouvre le `.docx` et fais
*Enregistrer sous → PDF*.

**Je veux tout recommencer.**
Supprime `profil.md`, `criteres.md`, `style_LM.md`, `infos.md` et le dossier `setup/`, puis dis
« Lance la configuration ».

---

## Pour les curieux : l'arborescence

```
Master-HR/
├── CLAUDE.md            ← le « cerveau » de l'agent : règles, workflow, astuces
├── mon_dossier/         ← [privé] ton CV, tes lettres, tes notes
├── modeles/             ← modèles des fichiers que Claude génère pour toi
├── profil.md, criteres.md, style_LM.md, infos.md   ← [privés] générés pendant la configuration
├── sources.json         ← sources d'offres de départ (+ sources.local.json, privé)
├── setup/               ← [privé] questions et réponses de l'entretien
├── suivi/suivi.csv      ← [privé] ton suivi
├── candidatures/        ← [privé] un dossier par candidature : offre, réponses, lettre
├── offres/              ← [privé] résultats des recherches
├── outils/              ← petits scripts Python (serveur, scanner, lettres, suivi…)
└── site/                ← le site local
```

Licence : [MIT](LICENSE). Contributions bienvenues (code et astuces génériques uniquement, jamais de données personnelles).
