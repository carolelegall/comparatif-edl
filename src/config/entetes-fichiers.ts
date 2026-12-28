/**
 * En-têtes de défense en profondeur pour les fichiers déposés par les utilisateurs (les routes /api ne passent pas par le middleware).
 * Images : rien ne peut s'exécuter ni se charger. Documents (PDF affichés en ligne) : pas de `default-src 'none'` ni de `sandbox`,
 * qui empêcheraient le lecteur PDF de Chrome de s'afficher ; on interdit les scripts, l'intégration et les formulaires.
 */
export const CSP_IMAGE = "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; frame-ancestors 'none'";
export const CSP_DOCUMENT = "script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
