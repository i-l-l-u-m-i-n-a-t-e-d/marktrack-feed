export type DomainStatus = 401 | 403 | 404 | 409 | 422 | 429;

/** An expected failure. `status` goes to the HTTP response, `code` to the interface. */
export class DomainError extends Error {
  constructor(public status: DomainStatus, public code: string, public data?: unknown) {
    super(code);
    this.name = "DomainError";
  }
}
