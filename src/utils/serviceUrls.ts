/**
 * Builds the per-project service URLs (FROST, Node-RED, Grafana).
 *
 * Production publishes each project service behind its own hostname, e.g.
 * https://6072-frost.hef.tum.de. A local restore publishes them straight on
 * 127.0.0.1 instead, e.g. http://localhost:6072. REACT_APP_IS_DEVELOPMENT
 * selects between the two.
 *
 * Most call sites already inline this ternary; this module exists so the ones
 * that did not can share a single implementation.
 */

const isDevelopment = (): boolean =>
  process.env.REACT_APP_IS_DEVELOPMENT === 'true';

/** Scheme + host used for every service in development, without a port. */
const devRoot = (): string =>
  process.env.REACT_APP_BACKEND_URL_ROOT || 'http://localhost';

/**
 * Ports arrive from component state as `number | null` while they are still
 * being fetched. null/undefined is accepted so these helpers stringify it the
 * same way the inline template literals they replaced did, rather than
 * changing behaviour at the call sites. Guard before calling if a request for
 * a not-yet-known port would be wrong.
 */
type Port = string | number | null | undefined;

export const frostUrl = (port: Port): string =>
  isDevelopment()
    ? `${devRoot()}:${port}`
    : `https://${port}-${process.env.REACT_APP_FROST_URL}`;

/** FROST base URL including the SensorThings API version segment. */
export const frostApiUrl = (port: Port): string =>
  `${frostUrl(port)}/FROST-Server/v1.0`;

export const nodeRedUrl = (port: Port): string =>
  isDevelopment()
    ? `${devRoot()}:${port}`
    : `https://${port}-${process.env.REACT_APP_NODERED_URL}`;

export const grafanaUrl = (port: Port): string =>
  isDevelopment()
    ? `${devRoot()}:${port}`
    : `https://${port}-${process.env.REACT_APP_GRAFANA_URL}`;
