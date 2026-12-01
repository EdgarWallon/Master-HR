# Guide d'écriture des lettres de {{PRENOM}}

> À relire **avant chaque lettre et chaque réponse de formulaire**. Objectif : une lettre qu'un
> recruteur lit en 30 secondes et dont il se dit « je veux lui parler ». Elle doit sonner comme
> {{PRENOM}}, pas comme un modèle, pas comme une IA.
>
> *Ce guide est tiré des lettres déposées dans `mes_donnees/mon_dossier/`. Les valeurs entre crochets et les
> exemples ci-dessous sont fictifs : Claude les réécrit dans le style de la personne.*

## 1. Langue
- Langue de l'offre. Offre rédigée en anglais dans une boîte française → anglais.
- Doute → [français], et le signaler dans le récap.

## 2. Format (`app/outils/generer_lm.py`)
En-tête de `lettre.md` :
```
---
entreprise: Nom exact de l'entreprise
date: Paris, 12 mars 2026            | Paris, 12 March 2026
objet: Candidature – Intitulé exact   | Application – Exact Job Title
salutation: Madame, Monsieur,         | Dear Hiring Team,   (ou « Bonjour Prénom, » si connu)
formule: Cordialement,                | Kind regards,
---
```
Puis le corps : [4] paragraphes, séparés par une ligne vide.

## 3. Longueur et rythme (mesurés sur ses lettres)
- Corps : [220 à 320] mots. Jamais plus de [350].
- Phrases : [~20] mots en moyenne, aucune au-delà de [35].
- [Au moins une phrase très courte par lettre.]

## 4. Structure type
- **§1 — Qui, quoi, pourquoi vous** : [qui elle est en une phrase, le poste, un élément **spécifique** à la boîte]
- **§2 — Le récit** : [pourquoi ce changement / ce choix, positivement]
- **§3 — Ce que j'apporte, prouvé** : [2–3 besoins de l'offre ↔ 2–3 preuves de `profil.md`, avec l'effet]
- **§4 — Conclusion** : [simple, demande l'échange ; ouverture à d'autres postes si pertinent]

## 5. Ton et tournures signature (relevées dans ses lettres)
- [« Ce qui me plaît chez X, c'est… »]
- [Tutoiement / vouvoiement, degré de formalité, humour ou non…]
- [Tournure 3]

Chaque tournure signature : **une seule fois par lettre**, et pas les mêmes dans deux lettres d'affilée.

## 6. Interdits
- Ouvertures bateau : « Je me permets de… », « Suite à votre annonce… », « I am writing to apply… ».
- Mots creux : dynamique, motivé(e) (le montrer, pas le dire), synergie, valeur ajoutée,
  « fort(e) de mon expérience », « n'hésitez pas ».
- Tics d'IA : tirets cadratins en série, triplets d'adjectifs, « Dans un monde où… »,
  « non seulement… mais aussi… », « véritable », conclusions en morale.
- Toute critique d'un employeur. Tout ton plaintif.
- Tout fait absent de `profil.md` / du CV. Toute compétence prétendue.
- **Toute mention d'un agent IA qui trouve les offres ou rédige les candidatures.**
- [Interdits propres à la personne]

## 7. Checklist qualité (réécrire tant qu'un point échoue)
- [ ] Langue = langue de l'offre ; nom de l'entreprise et intitulé exacts.
- [ ] Le §1 cite un élément **spécifique** à cette boîte.
- [ ] Test anti-générique : remplacer le nom par un concurrent rendrait la lettre fausse.
- [ ] Au moins 2 besoins de l'offre reliés à 2 preuves concrètes.
- [ ] Longueur dans la fourchette ; aucune phrase trop longue.
- [ ] Zéro interdit. Zéro fait inventé.
- [ ] Lue à voix haute, ça sonne comme {{PRENOM}}.

## 8. Exemples de référence (fictifs, dans son style)

### Exemple FR — [« Fluxo », logistique B2B, poste Business Operations]
> [Je suis contrôleuse de gestion chez Groupe Exemple depuis trois ans, et je postule au poste de
> Business Operations chez Fluxo. Ce qui me plaît, c'est votre choix de vendre aux transporteurs
> régionaux, un marché que les gros acteurs ignorent. …]

(≈ [X] mots.)

### Exemple EN — [« Brightdesk », SaaS RH, poste Strategy & Operations Associate]
> [I have spent three years as a financial controller at Groupe Exemple, and I would like to join
> Brightdesk as Strategy & Operations Associate. …]

(≈ [X] mots.)

## 9. Réponses aux questions de formulaire
- Même ton, [40–120] mots par réponse sauf limite indiquée.
- « Pourquoi nous ? » → 1 élément spécifique + 1 lien avec la personne.
- Questions d'opinion (« votre avis, pas celui de ChatGPT ») → **demander d'abord ses idées**.
- Salaire / disponibilité → `infos.md` ; si absent, laisser vide et signaler.

## 10. Journal des retours de {{PRENOM}}
<!-- AAAA-MM-JJ — ce qui a été corrigé — règle ajoutée/modifiée -->
- [AAAA-MM-JJ] — Version initiale tirée de [N] lettres déposées.
