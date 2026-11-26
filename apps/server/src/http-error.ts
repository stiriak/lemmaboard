/**
 * An error with an HTTP status code. When a route throws one, Fastify answers with
 * that status and a JSON body: { statusCode, error, message }. The web app shows `message`.
 */
export class HttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}
