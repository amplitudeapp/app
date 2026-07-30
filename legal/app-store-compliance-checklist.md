# Checklist conformité App Store — Guideline 3.1.1

> Dernière mise à jour : juillet 2026  
> Statut 3.1.1 : **validé** par Apple. En cours : Guideline 2.1 (compte démo accès expiré).

---

## Règles UI (ce que le reviewer voit)

### Interdictions absolues

- [x] **Aucun bouton d’achat ou d’abonnement** visible dans l’app
- [x] **Aucun prix affiché** (pas de « 15 €/mois », symboles €/$/£, etc.)
- [x] **Aucun lien cliquable** vers le site pour s’inscrire ou payer
- [ ] **Aucune mention textuelle** incitant à aller sur le web pour s’inscrire ou payer  
  - ⚠️ **Reste à faire** : `auth.noAccountCreateHint` — *« rendez-vous sur le site Amplitude »* (`login.tsx`, écran « Aucun compte trouvé »). À supprimer ou reformuler sans *site / web / inscription*.
- [x] **Pas de bouton « Créer un compte »** — l’écran de connexion propose uniquement email / mot de passe / se connecter (+ définition du mot de passe si le profil existe déjà côté serveur)

### Lexique à éviter dans les textes i18n (strings visibles)

| Catégorie | Mots à bannir des strings UI |
|-----------|------------------------------|
| Prix & monnaies | `€`, `$`, `£`, EUR, USD, prix, price, coût, cost, tarif, rate |
| Actions d’achat | acheter, buy, purchase, payer, pay, payment, s’abonner, subscribe, subscription, commander, order, débloquer, unlock, renouveler, renew |
| Statuts « payants » | premium, pro, vip, upgrade, mise à niveau (éviter *membre* / *member* si contexte commercial) |
| Paiement tiers | stripe, paypal, cb, visa, mastercard, panier, cart |
| Redirections web | boutique, shop, store, site, website, web, register, inscription, « vers le site », « go to web » |

### Nettoyage lexique — état actuel

- [x] **Tagline accueil** — plus de « premium » (`welcome.tagline`)
- [x] **Profil** — badge « Accès actif » / « Active access » (plus Premium / Pro / Max)
- [x] **Réglages notifications** — « Nouveautés » (plus « Nouveautés Premium »)
- [x] **Clé `common.premium`** supprimée des traductions
- [x] **Écran accès inactif** — « Accès inactif », bouton « Réessayer » uniquement (pas de lien paiement)
- [x] **Écran welcome** — seul CTA : « Se connecter »

### Code interne — ne pas sur-nettoyer

Ces éléments **ne sont pas affichés** à l’utilisateur ; les renommer ou supprimer **casse des fonctionnalités** sans gain review :

| Élément | Action |
|---------|--------|
| `isPremium`, `subscription_status`, `premiumPrompts` (variables / DB) | **Garder** |
| Edge function `sync-stripe-subscription` (bouton « Réessayer ») | **Garder** — resync accès post-paiement web, pas un checkout |
| Paramètre deep link `from_payment` (création mot de passe post-achat web) | **Garder** — onboarding, pas un flux d’achat in-app |
| Webhook Stripe, admin SaaS (`amplitude-saas/`) | **Garder** — hors app, conforme 3.1.1 |
| `src/lib/formatPrice.ts` | **Optionnel** — fichier mort, non importé ; peut être supprimé pour hygiène |

---

## Technique (binaire & dépendances)

- [x] **Aucun SDK paiement** dans `package.json` (`@stripe/stripe-react-native`, PayPal, etc.)
- [x] **Aucun plugin Stripe** dans `app.json`
- [x] **L’app n’appelle pas** d’URL `/pay`, `/checkout` ou `/billing`  
  - Seul appel lié : `sync-stripe-subscription` (Supabase Edge Function, invisible pour l’utilisateur)

---

## Comptes démo — App Store Connect (Guideline 2.1)

Fournir dans **Informations pour la review** :

### 1. Accès actif (parcours complet)

- Email : `contact@amplitudeapp.fr`
- Mot de passe : `Amplitude`
- Parcours : Accueil → Se connecter → accès complet (séances, progrès, profil)

### 2. Accès expiré / inactif (demandé par Apple)

- Email : `apple-review@amplitudeapp.fr`
- Mot de passe : `AppleReview2026!`
- Parcours : Connexion → écran **« Accès inactif »** (icône cadenas, « Réessayer », « Se déconnecter »)
- **Important** : il n’y a **pas** de flux d’achat in-app depuis cet écran. Le renouvellement se fait sur le site, hors app.

Vérifier côté Supabase (`profiles`) pour le compte expiré :

- `subscription_status` = `expired` ou `none`
- `subscription_expires_at` = date passée ou `null`
- Aucun abonnement Stripe actif lié à cet email (sinon « Réessayer » peut réactiver l’accès)

---

## Parcours reviewer — résumé

| Scénario | Étapes | Résultat attendu |
|----------|--------|------------------|
| Sans compte | Accueil → Se connecter → email inconnu | « Aucun compte trouvé » → retour |
| Accès actif | Connexion compte démo actif | App complète |
| Accès inactif | Connexion compte démo expiré | Écran « Accès inactif » (fin du parcours in-app) |
| Post-achat web | Deep link `from_payment=1` + email avec profil créé par webhook | Écran « Créez votre mot de passe » (pas d’achat) |

---

## Avant chaque soumission iOS

- [ ] Relire les strings FR + EN (`src/i18n/translations/`)
- [ ] Vérifier qu’aucune nouvelle string UI ne contient le lexique interdit
- [ ] Confirmer les comptes démo (actif + expiré) dans App Store Connect
- [ ] Mettre à jour `legal/app-store-review-notes.md` si les identifiants changent
- [ ] Build EAS production + notes de review à jour

---

## Fichiers de référence

- Notes courtes pour App Store Connect : `legal/app-store-review-notes.md`
- Écran connexion : `app/(auth)/login.tsx`
- Écran accès inactif : `src/components/access/SubscriptionExpiredScreen.tsx`
- Traductions : `src/i18n/translations/fr.ts`, `en.ts`
