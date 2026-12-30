/**
 * Clarity stores page addresses, so it never starts on pages whose address holds a
 * secret (password reset, appointment link) nor in the platform admin.
 */
export function isRecordablePath(pathname: string): boolean {
  return !/^\/(reset-password|mail|a\/g\/s)(\/|$)|^\/[^/]+\/cita\//.test(pathname);
}
