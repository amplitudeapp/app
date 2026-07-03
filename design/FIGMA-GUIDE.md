# Amplitude → Figma (guide rapide)

Tu ne peux **pas coller du code React Native** dans Figma et obtenir des composants automatiquement.  
En revanche, tu peux gagner énormément de temps avec ces 2 méthodes (30–60 min pour une lib de base).

---

## Méthode 1 — La plus rapide : importer les vrais écrans (recommandée)

**Plugin : [html.to.design](https://www.html.to.design/)** (gratuit avec limites)

1. Lance l’app en **web** :
   ```bash
   npm run web
   ```
2. Ouvre `http://localhost:8081` dans Chrome
3. Dans Figma : **Plugins → html.to.design → Import from URL**
4. Colle l’URL de chaque écran (Méthodes, Programme, Séance, Calendrier…)
5. Le plugin crée des **frames éditables** (pas parfaites à 100 %, mais très proches)

**Astuce :** importe écran par écran, puis regroupe les éléments récurrents en composants Figma (bouton, carte, chip).

---

## Méthode 2 — Design tokens (couleurs, typo, spacing)

**Plugin : [Tokens Studio for Figma](https://tokens.studio/)**

1. Installe **Tokens Studio** dans Figma
2. **Settings → Load from file** → choisis `design/figma-tokens.json`
3. **Sync to Figma Variables** → tu obtiens toutes les couleurs / tailles / radius

Ensuite tu construis les composants une fois avec les variables (ou tu les ajustes après import html.to.design).

### Police Satoshi
- Télécharge Satoshi sur [Fontshare](https://www.fontshare.com/fonts/satoshi)
- Installe-la sur ton Mac
- Dans Figma : même famille pour Regular / Medium / Bold / Black

---

## Composants à créer (specs depuis le code)

| Composant | Fichier source | Taille clé |
|-----------|----------------|------------|
| Button primary | `src/components/ui/Button.tsx` | h 56, pill, fond `accent`, texte `text-inverse` |
| Button secondary | idem | fond `surface-elevated` |
| ProgramCard | `src/components/program/ProgramCard.tsx` | h 240, radius 28, play 44×44 |
| SessionCard | `src/components/session/SessionCard.tsx` | thumb 96, play 40 |
| TextField | `src/components/ui/TextField.tsx` | h 52, border 1.5 |
| Chip / Badge | `src/components/ui/Card.tsx` | pill, caption 11px uppercase |
| FloatingTabBar | `src/components/ui/FloatingTabBar.tsx` | fond `tab-bar`, radius pill |

### Variantes utiles
- **Button** : primary · secondary · ghost · outline · coral · disabled
- **ProgramCard** : default · locked (opacité 0.9 + cadenas) · hideDuration
- **SessionCard** : signature · mobility · complementary · locked · completed

---

## Workflow conseillé (ordre)

```
1. Importer figma-tokens.json (Tokens Studio)
2. Installer Satoshi
3. html.to.design → écrans Méthodes + Programme + Séance
4. Créer 5 composants maîtres depuis les frames importées
5. Recomposer les autres écrans avec les composants
```

---

## Ce qui ne marchera pas

- Coller du `.tsx` dans Figma ❌
- Export Figma → React Native automatique fidèle ❌ (plugins existent mais approximatifs)
- Expo Go sur téléphone → import direct ❌ (il faut la version **web** ou des screenshots)

---

## Fichiers dans ce dossier

- `figma-tokens.json` — tokens alignés sur `src/theme/`
- `FIGMA-GUIDE.md` — ce guide

Les tokens sont synchronisés avec le thème **dark** (couleur principale de l’app cliente).
