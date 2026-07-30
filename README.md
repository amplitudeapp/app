# Amplitude

Application mobile de souplesse et mobilité — approche fitness, méthode structurée, minimaliste.

**Réservée aux membres existants** : connexion, contenu, progression. L’inscription et les paiements se font sur le site web ([amplitudeapp.fr](https://www.amplitudeapp.fr)) ; il n’y a **pas d’achat in-app** (conformité App Store 3.1.1).

## Stack

- **Expo SDK 54** + **React Native 0.81**
- **Expo Router** — navigation file-based
- **Supabase** — auth, contenu, données utilisateur, edge functions
- **Stripe** — paiements et abonnements **côté web uniquement** (webhook + sync serveur, pas de SDK dans l’app)
- **Vimeo** — hébergement vidéo (lecteur WebView)
- **Satoshi** — typographie custom
- TypeScript

Projet admin associé : `amplitude-saas/` (Next.js, même base Supabase).

## Lancer l’app

```bash
npm install
cp .env.example .env   # puis renseigner Supabase (voir ci-dessous)
npm start
```

Puis `i` pour le simulateur iOS ou `a` pour l’émulateur Android.

```bash
npm run build:ios      # build EAS production iOS
npm run submit:ios     # soumission App Store (dernier build)
```

## Configuration

### Variables d’environnement (app mobile)

```env
EXPO_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

Sans Supabase configuré, l’app ne peut pas fonctionner correctement.

### Supabase

1. Créer un projet sur [supabase.com](https://supabase.com)
2. Exécuter les migrations dans `supabase/migrations/` (ordre numérique)
3. Activer **Email / Password** dans Authentication → Providers
4. Déployer les edge functions utiles :

```bash
npm run supabase:deploy:auth
npm run supabase:deploy:stripe
```

Voir [`supabase/CONTENT_SYNC.md`](supabase/CONTENT_SYNC.md) pour le flux SaaS → Vimeo → Supabase → app.

### Accès membre (hors app)

- Création de compte et paiement : site **amplitudeapp.fr** (Stripe Payment Links)
- Webhook `stripe-webhook` : crée / met à jour le profil Supabase après paiement
- L’app peut ensuite proposer la **création du mot de passe** si le profil existe déjà (`from_payment` ou statut `password_setup`)
- Bouton **« Réessayer »** sur l’écran accès inactif : appelle `sync-stripe-subscription` (resync serveur, pas un checkout)
- Après paiement **Amplitude Max** (Payment Link Stripe) : redirect web → `legal/payment-success.html` → deep link `amplitude://payment-success` → écran connexion (`from_payment=1`) pour créer le mot de passe

## Vidéos

- Champs Supabase : `vimeo_video_id`, `vimeo_hash` (optionnel), `status` (`draft` / `published`)
- Le SaaS admin publie le contenu ; l’app lit uniquement le statut `published`
- Cours signature : lecteur Vimeo · Trainings complémentaires : overlay timer

## Design

- Fond sombre `#0B0B0B`, accent doré `#E3D3A4`, coral `#FF6B4A`
- Border radius généreux, boutons pill, tab bar flottante
- Police Satoshi (`assets/fonts/satoshi/`)

## Structure

```
app/                    → écrans (auth, tabs, session, profil, réglages…)
amplitude-saas/         → admin web (contenu, utilisateurs, Stripe)
supabase/               → migrations SQL, edge functions, templates email
legal/                  → notes App Store, checklist conformité 3.1.1
src/
  components/           → UI, AccessGate, écrans session…
  context/              → Auth, thème, locale
  hooks/                → contenu, cache séances…
  i18n/                 → traductions FR / EN
  services/             → API Supabase, auth, sync abonnement
  lib/                  → client Supabase, mappers, uploads
```

## Fonctionnalités

| Feature | Statut |
|---------|--------|
| Auth email / mot de passe (membres existants) | ✅ |
| Onboarding | ✅ |
| Programmes, méthodes et vidéos (Supabase) | ✅ |
| Lecteur vidéo (cours + training) | ✅ |
| Calendrier et logs de séances | ✅ |
| Mesures de progression (angles, photos) | ✅ |
| Communauté (posts, commentaires) | ✅ |
| Écran accès inactif si compte sans accès actif | ✅ |
| Apple Santé (HealthKit) | ✅ |
| Notifications push | ✅ |
| Achat / abonnement in-app | ❌ (volontaire — web uniquement) |

## App Store

- Checklist conformité : [`legal/app-store-compliance-checklist.md`](legal/app-store-compliance-checklist.md)
- Notes pour la review : [`legal/app-store-review-notes.md`](legal/app-store-review-notes.md)

## Scripts utiles

| Commande | Description |
|----------|-------------|
| `npm start` | Dev Expo |
| `npm run start:tunnel` | Dev avec tunnel (appareil physique) |
| `npm run supabase:deploy:auth` | Edge functions auth |
| `npm run supabase:deploy:stripe` | Webhook + sync Stripe |
