import type { AppLocale } from '../i18n';

export type PrivacyPolicySection = {
  title: string;
  body: string;
};

export type PrivacyPolicyContent = {
  title: string;
  lastUpdated: string;
  intro: string;
  sections: PrivacyPolicySection[];
  contact: string;
};

const content: Record<AppLocale, PrivacyPolicyContent> = {
  fr: {
    title: 'Politique de confidentialité',
    lastUpdated: 'Dernière mise à jour : 30 juin 2026',
    intro:
      'La présente politique décrit comment Amplitude (« nous ») collecte, utilise et protège vos données lorsque vous utilisez l’application mobile Amplitude et les services associés.',
    sections: [
      {
        title: 'Responsable du traitement',
        body: 'Amplitude — contact : gustdesign.agency@gmail.com',
      },
      {
        title: 'Données collectées',
        body:
          'Nous pouvons collecter : identité de compte (email, prénom, nom), photo de profil, niveau d’expérience, préférences (thème, notifications, langue), historique de séances, mesures de progression, publications communauté, identifiant d’appareil pour la session active, et jeton de notification push si vous l’autorisez.',
      },
      {
        title: 'Apple Santé (HealthKit)',
        body:
          'Si vous activez la synchronisation avec Apple Santé, Amplitude peut lire et enregistrer des données d’activité liées à vos séances (durée, type d’entraînement). Ces données ne sont pas utilisées à des fins publicitaires ni vendues à des tiers. Vous pouvez révoquer l’accès à tout moment dans Réglages iPhone → Santé → Amplitude.',
      },
      {
        title: 'Finalités',
        body:
          'Les données servent à fournir le service (compte, programmes, suivi de progression), personnaliser votre expérience, envoyer des rappels si vous les activez, sécuriser l’accès au compte et améliorer l’application.',
      },
      {
        title: 'Base légale',
        body:
          'Exécution du contrat (utilisation de l’app), consentement (notifications, Apple Santé, partage communauté) et intérêt légitime (sécurité, amélioration du service).',
      },
      {
        title: 'Hébergement et sous-traitants',
        body:
          'Les données sont hébergées via Supabase (UE / infrastructure conforme). Nous pouvons faire appel à des prestataires techniques (hébergement, envoi d’emails transactionnels, analytics agrégés) strictement nécessaires au fonctionnement du service.',
      },
      {
        title: 'Durée de conservation',
        body:
          'Vos données sont conservées tant que votre compte est actif. Lors d’une suppression de compte, vos données personnelles sont effacées sous 30 jours, sauf obligation légale de conservation.',
      },
      {
        title: 'Vos droits',
        body:
          'Conformément au RGPD, vous disposez d’un droit d’accès, de rectification, d’effacement, de limitation, d’opposition et de portabilité. Pour exercer vos droits : gustdesign.agency@gmail.com. Vous pouvez aussi supprimer votre compte depuis Paramètres → Supprimer mon compte.',
      },
      {
        title: 'Sécurité',
        body:
          'Nous mettons en œuvre des mesures techniques et organisationnelles appropriées (chiffrement en transit, authentification sécurisée, accès restreint).',
      },
      {
        title: 'Mineurs',
        body: 'Amplitude n’est pas destinée aux personnes de moins de 16 ans.',
      },
      {
        title: 'Modifications',
        body:
          'Nous pouvons mettre à jour cette politique. La date de dernière mise à jour sera modifiée en conséquence.',
      },
    ],
    contact: 'Pour toute question : gustdesign.agency@gmail.com',
  },
  en: {
    title: 'Privacy Policy',
    lastUpdated: 'Last updated: 30 June 2026',
    intro:
      'This policy explains how Amplitude (“we”) collects, uses, and protects your data when you use the Amplitude mobile app and related services.',
    sections: [
      {
        title: 'Data controller',
        body: 'Amplitude — contact: gustdesign.agency@gmail.com',
      },
      {
        title: 'Data we collect',
        body:
          'We may collect: account identity (email, first name, last name), profile photo, experience level, preferences (theme, notifications, language), session history, progress measurements, community posts, device identifier for active session, and push notification token if enabled.',
      },
      {
        title: 'Apple Health (HealthKit)',
        body:
          'If you enable Apple Health sync, Amplitude may read and write workout-related data for your sessions (duration, activity type). This data is not used for advertising or sold to third parties. You can revoke access anytime in iPhone Settings → Health → Amplitude.',
      },
      {
        title: 'Purposes',
        body:
          'Data is used to provide the service (account, programs, progress tracking), personalize your experience, send reminders if enabled, secure account access, and improve the app.',
      },
      {
        title: 'Legal basis',
        body:
          'Contract performance (use of the app), consent (notifications, Apple Health, community sharing), and legitimate interest (security, service improvement).',
      },
      {
        title: 'Hosting and processors',
        body:
          'Data is hosted via Supabase. We may use technical providers (hosting, transactional email, aggregated analytics) strictly necessary to operate the service.',
      },
      {
        title: 'Retention',
        body:
          'Your data is kept while your account is active. Upon account deletion, personal data is erased within 30 days except where law requires retention.',
      },
      {
        title: 'Your rights',
        body:
          'Under GDPR, you have rights of access, rectification, erasure, restriction, objection, and portability. Contact: gustdesign.agency@gmail.com. You can also delete your account from Settings → Delete my account.',
      },
      {
        title: 'Security',
        body:
          'We implement appropriate technical and organizational measures (encryption in transit, secure authentication, restricted access).',
      },
      {
        title: 'Minors',
        body: 'Amplitude is not intended for users under 16.',
      },
      {
        title: 'Changes',
        body: 'We may update this policy. The last updated date will reflect changes.',
      },
    ],
    contact: 'Questions: gustdesign.agency@gmail.com',
  },
};

export function getPrivacyPolicyContent(locale: AppLocale): PrivacyPolicyContent {
  return content[locale];
}
