/**
 * Action refusée par les règles. `code` est stable (anglais) pour le code appelant ;
 * `message` est affichable tel quel (français).
 */
export class RuleError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'RuleError';
    this.code = code;
  }
}
