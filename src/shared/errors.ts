export class ApplicationError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BadRequestError extends ApplicationError {
  constructor(code: string, message: string) {
    super(400, code, message);
  }
}

export class PayloadTooLargeError extends ApplicationError {
  constructor(code: string, message: string) {
    super(413, code, message);
  }
}

export class ConflictError extends ApplicationError {
  constructor(code: string, message: string) {
    super(409, code, message);
  }
}

export class NotFoundError extends ApplicationError {
  constructor(code: string, message: string) {
    super(404, code, message);
  }
}

export class ServiceUnavailableError extends ApplicationError {
  constructor(code: string, message: string) {
    super(503, code, message);
  }
}
