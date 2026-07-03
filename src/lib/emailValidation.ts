const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  '@gmail.om': '@gmail.com',
  '@gmial.com': '@gmail.com',
  '@gmal.com': '@gmail.com',
  '@gmail.co': '@gmail.com',
  '@hotmal.com': '@hotmail.com',
  '@outlok.com': '@outlook.com',
};

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

/** Détecte les fautes de frappe fréquentes dans le domaine (ex. gmail.om). */
export function getEmailTypoHint(email: string): string | null {
  const normalized = email.trim().toLowerCase();
  for (const [typo, suggestion] of Object.entries(COMMON_DOMAIN_TYPOS)) {
    if (normalized.endsWith(typo)) {
      return suggestion;
    }
  }
  return null;
}
