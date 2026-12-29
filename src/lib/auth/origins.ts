// Addresses this deployment answers under. Always exact hosts: anyone can own a neighbour of *.app.github.dev.

/** DEPLOY_PRIME_URL and DEPLOY_URL exist only during a Netlify build, so next.config.ts bakes them in. */
export function appOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const urls = [env.URL, ...(process.env.PALIMPSEST_DEPLOY_URLS ?? "").split(",")];
  if (!env.NETLIFY && !env.URL) {
    urls.push(`http://localhost:${env.PORT ?? 3000}`, `http://127.0.0.1:${env.PORT ?? 3000}`);
    if (env.CODESPACE_NAME) urls.push(`https://${env.CODESPACE_NAME}-${env.PORT ?? 3000}.${env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN ?? "app.github.dev"}`);
  }
  const origins = urls.flatMap((url) => (url && URL.canParse(url) ? [new URL(url).origin] : []));
  return [...new Set(origins)];
}
