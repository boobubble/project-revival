// A recovery page must not mistake an ordinary signed-in session for a reset link.
export function isRecoveryCallback(hash: string): boolean {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return params.get("type") === "recovery" && !params.has("error");
}

export function hasAuthCallbackError(hash: string, search: string): boolean {
  return [hash.replace(/^#/, ""), search.replace(/^\?/, "")].some((value) => {
    const params = new URLSearchParams(value);
    return params.has("error") || params.has("error_code");
  });
}
