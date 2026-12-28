import configJson from '../../ngsw-config.json';
import { matches } from './glob.testing';

interface ServiceWorkerConfig {
  navigationUrls: string[];
  assetGroups: { installMode: string; resources: { files: string[] } }[];
  dataGroups: {
    urls: string[];
    cacheConfig: { strategy: string; timeout?: string; maxAge: string };
  }[];
}

describe('service worker caching', () => {
  const config = configJson as ServiceWorkerConfig;

  // The worker does not anchor the patterns of a data group.
  const dataGroupFor = (url: string) =>
    config.dataGroups.find((group) => group.urls.some((glob) => matches(glob, url, false)));

  it.each([
    '/index.html',
    '/main-4DJ7QWXV.js',
    '/styles-5INURTSO.css',
    '/manifest.webmanifest',
    '/icon.svg',
    '/icons/icon-192.png',
    '/media/inter-latin-wght-normal-NRMW37G5.woff2',
  ])('fetches %s up front, so the app opens without a connection', (path) => {
    const shell = config.assetGroups.find((group) => group.installMode === 'prefetch');

    expect(shell?.resources.files.some((glob) => matches(glob, path))).toBe(true);
  });

  it('opens the app shell for app routes but not for the API', () => {
    const opensAppShell = (path: string) =>
      config.navigationUrls.some((glob) => !glob.startsWith('!') && matches(glob, path)) &&
      !config.navigationUrls.some((glob) => glob.startsWith('!') && matches(glob.slice(1), path));

    expect(opensAppShell('/')).toBe(true);
    expect(opensAppShell('/manad/2026-11')).toBe(true);
    expect(opensAppShell('/api/health')).toBe(false);
  });

  it.each([
    '/api/overview',
    '/api/years/current',
    '/api/years/2025',
    '/api/months',
    '/api/months/2026-11',
    '/api/yearly-prices',
    '/api/investments',
    '/api/adjustments',
  ])('saves %s for 30 days, asking the network first', (url) => {
    const config = dataGroupFor(url)?.cacheConfig;

    expect(config?.strategy).toBe('freshness');
    expect(config?.timeout).toBeDefined();
    expect(config?.maxAge).toBe('30d');
  });

  it.each([
    '/api/auth/me',
    '/api/auth/logout',
    // The check that tells whether the server can be reached must never be answered from saved data.
    '/api/health',
    // GodEl's price is only of use when registering a month, which needs the server.
    '/api/variable-supply-price/2026-11',
  ])('does not save %s', (url) => {
    expect(dataGroupFor(url)).toBeUndefined();
  });
});
