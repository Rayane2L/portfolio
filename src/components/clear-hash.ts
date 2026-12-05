// Retire « #nuages » de l'adresse une fois le voile dissipé : l'URL reste propre à partager.
export function clearCloudHash() {
  if (location.hash !== '#nuages') return;
  setTimeout(() => history.replaceState(null, '', location.pathname + location.search), 1600);
}
