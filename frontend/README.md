# Ink frontend

React + TypeScript + Vite. Setup, environment variables and run commands are in the [root README](../README.md#frontend).

## Structure

- `src/App.tsx`: routes. `/` search, `/login`, `/register`, and the signed-in pages `/glossary`, `/glossary/:id` and `/review`.
- `src/components/Layout.tsx`: shared header with navigation and the log out button.
- `src/api/client.ts`: `request<T>()`, the one place that calls `fetch`. It adds the API base URL and the `Authorization: Bearer <token>` header, and throws an `ApiError { status, message }` built from the backend's `detail`.
- `src/api/auth.ts`, `src/api/dictionary.ts`: typed calls to the backend.
- `src/auth/`: the session. `AuthProvider` keeps the token and the current user, `RequireAuth` protects routes, `useAuth()` reads the session in components.

## How the session works

1. Login posts the email and password as form fields (`username`, `password`), because the backend uses OAuth2's password form. It returns a JWT access token.
2. The token is saved in `localStorage`. On every page load the app calls `GET /auth/me` to check it and to load the user.
3. Every request made through `request<T>()` sends the token. If the backend answers 401, the token is expired or invalid: the client deletes it and the app sends the user to `/login`, where it shows "Your session has expired". After logging in again, the user goes back to the page they were on.
4. Logout deletes the token and clears the React Query cache, so the next user never sees the previous user's data.

Tokens expire after 30 minutes and there is no refresh token yet, so the user has to log in again after that.

## Why `localStorage` and not an httpOnly cookie

An httpOnly cookie is the safer place for a token, because JavaScript cannot read it. If an attacker manages to run script on the page (XSS), a token in `localStorage` can be read and sent elsewhere, and used until it expires.

Ink stores it in `localStorage` for now because:

- The frontend and the API are separate Cloud Run services on different domains. A cookie set by the API would be a third-party cookie for the frontend, which browsers increasingly block, and it would need `SameSite=None`, CORS with credentials, and CSRF protection.
- The backend already issues a bearer token (`OAuth2PasswordBearer`), so the frontend can use it without backend changes.

What limits the risk:

- React escapes rendered text by default, and the app does not use `dangerouslySetInnerHTML`.
- Tokens are short-lived (30 minutes).
- The token is read and written only in `src/auth/tokenStorage.ts`, so moving to a cookie later changes one module plus the backend.

The better long-term setup is to serve the API under the same domain as the frontend (for example `/api` through a proxy) and switch to an httpOnly, `Secure`, `SameSite=Lax` cookie.
