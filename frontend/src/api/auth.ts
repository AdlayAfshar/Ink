import { request } from "./client";

export type User = {
  id: string;
  email: string;
};

type TokenResponse = {
  access_token: string;
  token_type: string;
};

export function registerUser(email: string, password: string): Promise<User> {
  return request<User>("/auth/register", {
    method: "POST",
    auth: false,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

// The backend uses OAuth2PasswordRequestForm, so login is sent as form data
// and the email goes in the "username" field.
export function loginUser(
  email: string,
  password: string,
): Promise<TokenResponse> {
  return request<TokenResponse>("/auth/login", {
    method: "POST",
    auth: false,
    body: new URLSearchParams({ username: email, password }),
  });
}

export function getCurrentUser(): Promise<User> {
  return request<User>("/auth/me");
}
