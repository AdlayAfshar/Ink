import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "../api/client";
import { AuthForm } from "./AuthForm";

// A component test has three steps, like a user would do it:
//   1. render  - draw the component into jsdom's fake page
//   2. act     - click and type with userEvent
//   3. assert  - look at the page with screen.getBy... and expect(...)

// Renders the form the way LoginPage does. onSubmit is a mock function so
// each test can decide what "the server" does and check how it was called.
function renderLoginForm(onSubmit = vi.fn<(email: string, password: string) => Promise<void>>()) {
  render(
    <AuthForm
      submitLabel="Log in"
      pendingLabel="Logging in..."
      passwordAutoComplete="current-password"
      onSubmit={onSubmit}
    />,
  );

  // userEvent.setup() creates a fake user who types and clicks like a person
  // (focus, key presses, change events), not just setting values directly.
  const user = userEvent.setup();

  return { user, onSubmit };
}

describe("AuthForm", () => {
  it("shows validation errors and does not submit when the fields are empty", async () => {
    const { user, onSubmit } = renderLoginForm();

    // Find the button by its role and visible name: the same way a screen
    // reader or a user finds it. That is why getByRole comes before test ids.
    await user.click(screen.getByRole("button", { name: "Log in" }));

    // getByText throws if the text is missing, so this line alone is a check;
    // toBeInTheDocument() makes the intent clearer to a reader.
    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("calls onSubmit with the email and password the user typed", async () => {
    const { user, onSubmit } = renderLoginForm();
    onSubmit.mockResolvedValue(undefined);

    // getByLabelText finds the input linked to <label htmlFor="...">.
    // If someone deletes the label, this test fails: a free accessibility check.
    await user.type(screen.getByLabelText("Email"), "  yalda@example.com ");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    // The form trims the email before sending it.
    expect(onSubmit).toHaveBeenCalledWith("yalda@example.com", "secret123");
  });

  it("shows the server's message when login fails with a 401", async () => {
    const { user, onSubmit } = renderLoginForm();
    // Pretend the server said "wrong password".
    onSubmit.mockRejectedValue(new ApiError(401, "Incorrect email or password"));

    await user.type(screen.getByLabelText("Email"), "yalda@example.com");
    await user.type(screen.getByLabelText("Password"), "wrongpass1");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    // findByRole waits (up to 1 s) for the element to appear, because the
    // error shows only after the rejected promise settles. Use findBy for
    // things that appear later, getBy for things already on the page.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Incorrect email or password",
    );
    // The button is usable again so the user can retry.
    expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
  });
});
