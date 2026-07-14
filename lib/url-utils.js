// lib/url-utils.js — URL parsing, domain matching, and environment switching

/**
 * Parse a URL string into its components.
 * @param {string} urlString
 * @returns {{ protocol: string, hostname: string, port: string, pathname: string, search: string, hash: string }}
 */
function parseUrl(urlString) {
  try {
    const url = new URL(urlString);
    return {
      protocol: url.protocol.replace(':', ''),  // "https"
      hostname: url.hostname,
      port: url.port,
      pathname: url.pathname,
      search: url.search,
      hash: url.hash
    };
  } catch {
    return null;
  }
}

/**
 * Build a switched URL by replacing the domain/protocol/port and optionally
 * adding a path prefix, while preserving the original path, query params, and hash.
 *
 * @param {string} currentUrl        — the full URL the user is currently on
 * @param {object} targetEnv         — the target environment config
 * @param {string} targetEnv.domain  — e.g. "uat.myapp.com"
 * @param {string} [targetEnv.protocol] — "http" or "https"
 * @param {string} [targetEnv.port]     — e.g. "3000"
 * @param {string} [targetEnv.pathPrefix] — e.g. "/v2"
 * @param {object} [currentEnv]       — the current environment config (to strip its pathPrefix)
 * @param {object} settings           — global settings
 * @param {boolean} settings.preserveQueryParams
 * @param {boolean} settings.preserveHash
 * @returns {string}                  — the new URL
 */
function switchEnvironment(currentUrl, targetEnv, currentEnv, settings) {
  const parsed = parseUrl(currentUrl);
  if (!parsed) return currentUrl;

  const protocol = targetEnv.protocol || parsed.protocol || 'https';
  const domain = targetEnv.domain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const port = targetEnv.port ? `:${targetEnv.port}` : '';

  // Strip current env's pathPrefix if present, then add target's pathPrefix
  let pathname = parsed.pathname;
  if (currentEnv && currentEnv.pathPrefix) {
    const prefix = currentEnv.pathPrefix.replace(/\/+$/, '');
    if (pathname.startsWith(prefix)) {
      pathname = pathname.slice(prefix.length) || '/';
    }
  }
  if (targetEnv.pathPrefix) {
    const prefix = targetEnv.pathPrefix.replace(/\/+$/, '');
    pathname = prefix + pathname;
  }

  const query = settings.preserveQueryParams ? parsed.search : '';
  const hash = settings.preserveHash ? parsed.hash : '';

  return `${protocol}://${domain}${port}${pathname}${query}${hash}`;
}

/**
 * Check whether a URL belongs to a given domain (exact hostname match).
 */
function matchesDomain(urlString, domain) {
  const parsed = parseUrl(urlString);
  if (!parsed) return false;
  const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/+$/, '').split(':')[0];
  return parsed.hostname === cleanDomain;
}

/**
 * Extract just the hostname (and port if non-standard) from a URL.
 */
function extractDomain(urlString) {
  const parsed = parseUrl(urlString);
  if (!parsed) return '';
  return parsed.port ? `${parsed.hostname}:${parsed.port}` : parsed.hostname;
}

/**
 * Extract the protocol from a URL.
 */
function extractProtocol(urlString) {
  const parsed = parseUrl(urlString);
  return parsed ? parsed.protocol : 'https';
}

export { parseUrl, switchEnvironment, matchesDomain, extractDomain, extractProtocol };
