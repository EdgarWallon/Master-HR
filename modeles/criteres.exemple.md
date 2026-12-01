# Critères de sélection des offres — {{PRENOM}}

> L'agent lit ce fichier **avant de filtrer**. Il est mis à jour à chaque retour de {{PRENOM}}
> (voir le journal en bas). *Les valeurs entre crochets sont des exemples fictifs.*

## 1. Critères durs (élimination directe)
| Critère | Règle |
|---|---|
| Lieu | [Paris / Île-de-France, hybride OK, ou full remote France] |
| Contrat | [CDI. CDD seulement si score ≥ 8. Stage, alternance, freelance : exclus] |
| Salaire plancher | [45 k€ brut annuel **fixe**, hors variable]. Max affiché < plancher → exclu. Non affiché → gardé, signalé. |
| Langues | [Pas de poste exigeant l'allemand] |
| Secteurs exclus | [Tabac, armement, …] |
| Expérience maximale exigée | [Ne pas postuler si l'offre exige **4 ans ou plus**] (aussi dans le bloc `experience-max` ci-dessous, lu par le scanner) |
| Doublon | Offre déjà dans `suivi/suivi.csv` → ignorée. |

## 2. Signaux d'alerte (à peser, pas éliminatoires)
- [5+ ans exigés dans la fonction exacte]
- [Poste purement exécutant]
- [Langue non maîtrisée « appréciée »]

## 3. Secteurs et stade
- Secteurs aimés : [fintech, santé, climat…]
- Stade : [seed → série B ; pas de grand groupe]
- Taille : [10 à 300 personnes]

## 4. Familles de postes visées
1. **[Ex. Business Operations / Ops Manager]**
2. **[Ex. Strategy & Operations / Chief of Staff]**
3. **[Ex. FP&A en startup]**

### Mots-clés pour le scanner (`outils/scanner_ats.py`)
<!-- Une ligne = un mot-clé ; le scanner garde les offres dont le titre en contient au moins un. -->
```mots-cles
operations
bizops
strategy
chief of staff
```
```mots-exclus
intern
internship
end-of-study
stage
alternance
senior staff
```
```experience-max
# offres exigeant ce nombre d'années ou plus : écartées par le scanner
4
```
```lieux
paris
remote
france
```

## 5. Grille de score (/10)
| Axe | Points | Comment noter |
|---|---|---|
| Adéquation poste ↔ preuves de `profil.md` | 0–3 | 3 = au moins 3 besoins de l'offre couverts par des preuves |
| Envie / ce que {{PRENOM}} cherche | 0–2 | [ownership, impact, apprentissage…] |
| Secteur | 0–2 | 2 = secteur aimé ; 1 = neutre ; 0 = peu d'attrait |
| Conditions (contrat, lieu, salaire) | 0–2 | 2 = tout confirmé ; 1 = salaire inconnu ; 0 = un critère douteux |
| Qualité de la boîte | 0–1 | traction, levée récente, équipe, produit clair |

- **≥ 8** : priorité.
- **6–7** : bonne cible si la semaine n'est pas pleine.
- **< 6** : signalée, pas préparée (sauf exception salaire ci-dessous).

## 6. Exception salaire
Une offre à **≥ [55 k€] fixe** peut être présentée même si le fit est partiel (score < 6),
en le signalant clairement.

## 7. Rythme
[10] candidatures maximum par semaine. Mieux vaut 2 bonnes que 3 moyennes.

## 8. Journal des retours de {{PRENOM}}
<!-- AAAA-MM-JJ — retour — modification faite -->
- [AAAA-MM-JJ] — Version initiale issue de l'entretien de configuration.
