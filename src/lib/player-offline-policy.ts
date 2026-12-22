// Only public playback pages; never store panel, auth or API responses.
export const playerNavigationPattern = /^\/(?:app\/?|player\/[A-Za-z0-9]+\/?)$/;
export const hashedAssetPattern = /^\/assets\/.+[-.][A-Za-z0-9_-]{8,}\.(?:js|css|woff2?|png|jpe?g|svg|webp)$/;

export function allowPlayerWorker(production: boolean, hostname: string, framed: boolean, search: string) {
  const host = hostname.toLowerCase();
  const previewDomain = /\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host);
  const label = host.split(".")[0] ?? "";
  const preview = previewDomain && (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label) || /^project--.+-dev$/.test(label));
  const internal = /(^|\.)(?:lovableproject\.com|lovableproject-dev\.com|beta\.lovable\.dev)$/.test(host);
  return production && !framed && !preview && !internal && new URLSearchParams(search).get("sw") !== "off";
}