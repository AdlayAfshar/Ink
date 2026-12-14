import {
  clearToken,
  getToken,
  notifyUnauthorized,
} from "../auth/tokenStorage";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type RequestOptions = RequestInit & {
  // Set to false for endpoints such as login and register, which must not
  // send a (possibly stale) token and must not log the user out on a 401.
  auth?: boolean;
};

type ValidationErrorItem = {
  msg?: string;
};

function messageFromDetail(detail: unknown): string | null {
  if (typeof detail === "string") {
    return detail;
  }

  // FastAPI validation errors (422) return a list of { loc, msg, type }.
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item: ValidationErrorItem) => item?.msg)
      .filter((msg): msg is string => typeof msg === "string");

    return messages.length > 0 ? messages.join(". ") : null;
  }

  return null;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    const message = messageFromDetail(body.detail);

    if (message) {
      return message;
    }
  } catch {
    // The body was empty or not JSON; fall back to the status text below.
  }

  return response.statusText || `Request failed with status ${response.status}`;
}

export async function request<T>(
  path: string,
  { auth = true, headers, ...init }: RequestOptions = {},
): Promise<T> {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

  if (!apiBaseUrl) {
    throw new Error("VITE_API_BASE_URL is not configured");
  }

  const requestHeaders = new Headers(headers);
  const token = auth ? getToken() : null;

  if (token) {
    requestHeaders.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers: requestHeaders,
    });
  } catch {
    throw new ApiError(0, "Unable to reach the server. Please try again.");
  }

  if (!response.ok) {
    const message = await readErrorMessage(response);

    // A 401 on a request that carried a token means the token is expired
    // or invalid, so the session is over.
    if (response.status === 401 && token) {
      clearToken();
      notifyUnauthorized();
    }

    throw new ApiError(response.status, message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}
