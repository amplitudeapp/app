# Amplitude

Application mobile premium de souplesse & mobilité — approche fitness, méthode structurée, minimaliste.

## Stack

- **Expo SDK 54** + **React Native 0.81** (compatible Expo Go App Store)
- **Expo Router** — navigation file-based
- **Supabase** — auth, contenu, données utilisateur
- **RevenueCat** — abonnement in-app (39 €/mois)
- **Satoshi** — typographie custom
- TypeScript

## Lancer l'app

```bash
npm install
cp .env.example .env   # puis renseigner les clés
npm start
```

Puis `i` pour iOS Simulator ou `a` pour Android Emulator.

## Configuration Supabase

1. Créer un projet sur [supabase.com](https://supabase.com)
2. Dans **SQL Editor**, exécuter dans l'ordre :
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_vimeo_videos.sql` *(si migration depuis une ancienne version avec `stream_url`)*
   - `supabase/seed.sql`
3. Activer **Email / Password** dans Authentication → Providers
4. Copier l'URL et la clé `anon` dans `.env`

Voir [`supabase/CONTENT_SYNC.md`](supabase/CONTENT_SYNC.md) pour le flux SaaS → Vimeo → Supabase → app.

## Vidéos Vimeo

- Hébergement : **Vimeo** (embed via WebView)
- Champs Supabase : `vimeo_video_id`, `vimeo_hash` (optionnel), `status` (`draft` / `published`)
- Le futur **SaaS admin** upsert les séances dans Supabase ; l'app lit uniquement le contenu `published`
- Cours signature : lecteur Vimeo avec contrôles · Trainings : overlay timer Amplitude

```env
EXPO_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

Sans `.env` configuré, l'app affiche un écran de setup (plus de données mock).

## SaaS admin (projet séparé)

Le back-office web sera un **projet distinct** (ex. `amplitude-saas` ou `amplitude-admin`) :

- Stack recommandée : Next.js + Supabase service role (serveur uniquement)
- Même base Supabase que l'app mobile
- Gestion Vimeo, programmes, publication (`draft` → `published`)

Voir [`supabase/CONTENT_SYNC.md`](supabase/CONTENT_SYNC.md).

## Abonnement Premium (39 €/mois)

- Produit IAP : `amplitude_premium_monthly` (App Store Connect + Google Play)
- Configurer [RevenueCat](https://app.revenuecat.com) et ajouter les clés dans `.env`
- En développement (`__DEV__`), l'achat est simulé si RevenueCat n'est pas configuré
- Les modales Premium s'affichent après onboarding, au lancement, à l'accès programme, après une séance, etc.

## Design

- Fond sombre `#0B0B0B`, accent crème `#EEDC9A`, coral `#FF6B4A`
- Border radius généreux (28–40px), boutons pill
- Tab bar flottante style fitness app
- Police Satoshi (`assets/fonts/satoshi/`)

## Structure

```
app/              → écrans (auth, tabs, programme, session, profil…)
supabase/         → migrations SQL + seed
src/
  lib/            → client Supabase, config, mappers
  services/       → API, auth Supabase, contenu, abonnement RevenueCat
  components/     → UI + PremiumModal
  context/        → Auth, Subscription
  hooks/          → usePrograms, useProgram, useVideos
  data/mock/      → fallback local si Supabase absent
```

## Fonctionnalités

| Feature | Statut |
|---------|--------|
| Auth Supabase + fallback mock | ✅ |
| Programmes & vidéos (Supabase + seed) | ✅ |
| Lecteur vidéo (cours + training silencieux) | ✅ |
| Calendrier & logs de séances | ✅ |
| Mesures de progression | ✅ |
| Communauté (posts, likes) | ✅ |
| Abonnement 39 €/mois + modales Premium | ✅ (IAP simulé en dev) |
| Apple Health / Google Fit | 🔶 stub |
| Notifications | 🔶 expo-notifications configuré |

## Prochaines étapes

1. Configurer le projet Supabase en production + CDN vidéos
2. Soumettre le produit IAP aux stores et valider RevenueCat
3. Brancher `react-native-health` + Google Fit
4. Build EAS pour soumission App Store / Play Store
