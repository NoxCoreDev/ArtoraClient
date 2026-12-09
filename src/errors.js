/** Erreur renvoyée par l'API bot ARTORA. `code` est le error_code HTTP. */
export class ArtoraApiError extends Error {
  constructor(code, description, method) {
    super(`${method}: ${code} ${description}`);
    this.name = "ArtoraApiError";
    this.code = code;
    this.description = description;
    this.method = method;
  }
}
