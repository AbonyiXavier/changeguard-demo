import type { ErrorRequestHandler } from "express";
import {
  ApplicationError,
  BadRequestError,
  PayloadTooLargeError,
} from "./errors";

function hasErrorType(error: unknown, type: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === type
  );
}

export const handleApplicationError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  _next,
) => {
  const applicationError = hasErrorType(error, "entity.too.large")
    ? new PayloadTooLargeError(
        "PAYLOAD_TOO_LARGE",
        "Request body exceeds the 100kb limit",
      )
    : hasErrorType(error, "entity.parse.failed")
      ? new BadRequestError("INVALID_JSON", "Request body must be valid JSON")
      : error;

  if (applicationError instanceof ApplicationError) {
    response.status(applicationError.statusCode).json({
      error: {
        code: applicationError.code,
        message: applicationError.message,
      },
    });
    return;
  }

  response.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred",
    },
  });
};
