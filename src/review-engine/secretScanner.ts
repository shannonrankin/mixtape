/**
 * Local client-side secret & credential hygiene scanner.
 * Ensures zero API keys, OAuth tokens, private keys, or connection strings
 * are embedded inside component metadata, workflow notes, or submissions.
 */

const SECRET_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: 'Google API / Cloud Key', regex: /AIza[0-9A-Za-z\-_]{35}/ },
  { label: 'Google OAuth Access Token', regex: /ya29\.[0-9A-Za-z\-_]+/ },
  { label: 'GitHub Personal Access Token', regex: /gh[pousr]_[A-Za-z0-9_]{30,}/ },
  { label: 'AWS Access Key ID', regex: /AKIA[0-9A-Z]{16}/ },
  { label: 'PEM Private Key Block', regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { label: 'Database Connection Password URI', regex: /postgres(ql)?:\/\/[^/\s:@]+:[^/\s@]+@/i },
  { label: 'Bearer Authorization Header', regex: /Bearer\s+[A-Za-z0-9\-._~+/]{28,}=*/ },
];

export function scanObjectForSecrets(payload: unknown): string[] {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload ?? {});
  const hits: string[] = [];
  for (const { label, regex } of SECRET_PATTERNS) {
    if (regex.test(serialized)) {
      hits.push(label);
    }
  }
  return hits;
}
