/** Affichage prix — espace insécable pour éviter la coupure du symbole € */
export function formatEuroPrice(amount: number): string {
  return `${amount}\u00a0€`;
}

export function formatAnnualPrice(amount: number): string {
  return `${amount}\u00a0€/an`;
}

/** @deprecated Utiliser formatEuroPrice ou formatAnnualPrice */
export function formatMonthlyPrice(amount: number): string {
  return formatEuroPrice(amount);
}
