// Storage requests use the server origin, but signed links rendered by a browser
// must use the browser-accessible origin (including the preview proxy).
export function attachmentBrowserUrl(signedUrl: string, browserBase: string): string {
  const signed = new URL(signedUrl);
  return new URL(signed.pathname + signed.search, browserBase).href;
}
