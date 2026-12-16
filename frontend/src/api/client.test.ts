import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setToken } from "../auth/tokenStorage";
import { ApiError, request } from "./client";

// Builds a fake fetch Response with a JSON body, like the backend sends.
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// vi.fn() is a "mock function": a fake that records how it was called and
// returns whatever we tell it to. We put it in place of the real fetch, so
// the tests never touch the network.
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  // The client refuses to run without this variable, so give it a fake one.
  vi.stubEnv("VITE_API_BASE_URL", "http://api.test");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  // Undo the stubs and forget recorded calls, so tests don't leak into each other.
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  localStorage.clear();
});

describe("request error mapping", () => {
  // it.each runs the same test once per row: less copy-paste, same coverage.
  it.each([
    { status: 401, detail: "Incorrect email or password" },
    { status: 404, detail: "Word not found" },
    { status: 409, detail: "Email already registered" },
  ])("turns a $status into an ApiError with that status", async ({ status, detail }) => {
    fetchMock.mockResolvedValueOnce(jsonResponse(status, { detail }));

    // The promise should reject; we catch it to look at the error itself.
    const error = await request("/anything").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status, message: detail });
  });

  it("joins FastAPI's 422 validation messages into one message", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(422, {
        detail: [
          { loc: ["body", "email"], msg: "value is not a valid email address" },
          { loc: ["body", "password"], msg: "String should have at least 8 characters" },
        ],
      }),
    );

    const error = await request("/auth/register").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      message:
        "value is not a valid email address. String should have at least 8 characters",
    });
  });

  it("turns a network failure into an ApiError with status 0", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(request("/anything")).rejects.toMatchObject({ status: 0 });
  });
});

describe("request auth header", () => {
  it("sends the token as a Bearer header when one is saved", async () => {
    setToken("abc123");
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    await request("/me");

    // mock.calls holds the arguments of every call: [url, options].
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api.test/me");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer abc123");
  });

  it("sends no Authorization header when there is no token", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    await request("/me");

    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
  });

  it("leaves the token out when auth is false, as login does", async () => {
    setToken("stale-token");
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    await request("/auth/login", { auth: false });

    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
  });
});
