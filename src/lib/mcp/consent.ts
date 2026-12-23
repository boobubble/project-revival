/** Only trust HTTP(S) redirects returned by the authenticated OAuth server. */
export function consentRedirect(value: string, registered?: string) {
  const target = new URL(value);
  if (!["https:", "http:"].includes(target.protocol) || target.username || target.password)
    throw new Error("Invalid authorization redirect.");
  if (registered) {
    const expected = new URL(registered);
    if (target.origin !== expected.origin || target.pathname !== expected.pathname)
      throw new Error("Authorization redirect does not match the registered client.");
  }
  return target.href;
}
