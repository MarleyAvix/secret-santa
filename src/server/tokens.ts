import { createHash, randomBytes } from 'node:crypto';

/** Génère un token secret non devinable (32 octets, encodé en base64url). */
export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Les tokens ne sont jamais stockés en clair : seule leur empreinte SHA-256
 * va en base. Une fuite de la base ne donne donc aucun lien utilisable.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function generateId(): string {
  return randomBytes(16).toString('base64url');
}
