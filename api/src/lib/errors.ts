export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}
export const notFound = (what = "Record") => new HttpError(404, "NOT_FOUND", `${what} not found`);
export const forbidden = (msg = "You do not have access to this") => new HttpError(403, "FORBIDDEN", msg);
export const badRequest = (code: string, msg: string) => new HttpError(422, code, msg);
