import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { App } from "../App";

type Reply = { status: number; body: unknown };

/** Fake API: no session; the reset endpoints answer with the given replies. */
function mockApi(replies: { request?: Reply; reset?: Reply } = {}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    void init;
    const json = ({ status, body }: Reply) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    if (url.endsWith("/get-session")) return json({ status: 200, body: null });
    if (url.endsWith("/request-password-reset"))
      return json(replies.request ?? { status: 200, body: { status: true } });
    if (url.endsWith("/reset-password"))
      return json(replies.reset ?? { status: 200, body: { status: true } });
    return json({ status: 404, body: {} });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

const bodyOf = (fetchMock: ReturnType<typeof mockApi>, path: string) =>
  JSON.parse(String(fetchMock.mock.calls.find(([url]) => url.endsWith(path))![1]!.body));

afterEach(() => vi.unstubAllGlobals());

describe("forgot password", () => {
  it("is reached from sign-in", async () => {
    mockApi();
    renderAt("/sign-in");
    await userEvent.click(await screen.findByRole("link", { name: /forgot password/i }));
    expect(screen.getByRole("heading", { name: /reset your password/i })).toBeInTheDocument();
  });

  it("requests a link to the reset page and shows a neutral confirmation", async () => {
    const fetchMock = mockApi();
    renderAt("/forgot-password");
    await userEvent.type(await screen.findByLabelText(/email address/i), "grace@example.com");
    await userEvent.click(screen.getByRole("button", { name: /send reset link/i }));
    expect(await screen.findByRole("heading", { name: /check your email/i })).toBeInTheDocument();
    expect(screen.getByText(/has an account, we’ve sent it a link/i)).toBeInTheDocument();
    expect(screen.getByText(/the link is valid for one hour/i)).toBeInTheDocument();
    expect(bodyOf(fetchMock, "/request-password-reset")).toEqual({
      email: "grace@example.com",
      redirectTo: `${window.location.origin}/reset-password`,
    });
    expect(screen.getByRole("link", { name: /back to sign in/i })).toHaveAttribute(
      "href",
      "/sign-in",
    );
  });

  it("says when there were too many requests", async () => {
    mockApi({ request: { status: 429, body: {} } });
    renderAt("/forgot-password");
    await userEvent.type(await screen.findByLabelText(/email address/i), "grace@example.com");
    await userEvent.click(screen.getByRole("button", { name: /send reset link/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/too many requests/i);
  });
});

describe("reset password", () => {
  it("sets the new password with the token from the link", async () => {
    const fetchMock = mockApi();
    renderAt("/reset-password?token=abc");
    expect(
      await screen.findByRole("heading", { name: /choose a new password/i }),
    ).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/new password/i), "a brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: /reset password/i }));
    expect(
      await screen.findByRole("heading", { name: /your password has been reset/i }),
    ).toBeInTheDocument();
    expect(bodyOf(fetchMock, "/reset-password")).toEqual({
      token: "abc",
      newPassword: "a brand new passphrase",
    });
    expect(screen.getByRole("link", { name: /go to sign in/i })).toHaveAttribute(
      "href",
      "/sign-in",
    );
  });

  it("refuses a password under 12 characters without calling the API", async () => {
    const fetchMock = mockApi();
    renderAt("/reset-password?token=abc");
    await userEvent.type(await screen.findByLabelText(/new password/i), "too short");
    await userEvent.click(screen.getByRole("button", { name: /reset password/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/too short/i);
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith("/reset-password"))).toBe(false);
  });

  it("refuses a password over 128 characters without calling the API", async () => {
    const fetchMock = mockApi();
    renderAt("/reset-password?token=abc");
    const field = await screen.findByLabelText(/new password/i);
    await userEvent.click(field);
    await userEvent.paste("x".repeat(129));
    await userEvent.click(screen.getByRole("button", { name: /reset password/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/too long/i);
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith("/reset-password"))).toBe(false);
  });

  it("shows the API's too-long error on the field", async () => {
    mockApi({
      reset: {
        status: 400,
        body: { error: { code: "password_too_long", message: "Password too long" } },
      },
    });
    renderAt("/reset-password?token=abc");
    await userEvent.type(await screen.findByLabelText(/new password/i), "a brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: /reset password/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/too long/i);
  });

  it("shows the API's breached-password error on the field", async () => {
    mockApi({
      reset: {
        status: 400,
        body: { error: { code: "password_compromised", message: "breached" } },
      },
    });
    renderAt("/reset-password?token=abc");
    await userEvent.type(await screen.findByLabelText(/new password/i), "password12345678");
    await userEvent.click(screen.getByRole("button", { name: /reset password/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This password has appeared in a data breach. Choose another.",
    );
  });

  it("shows the breached-password error when an invited user sets a password", async () => {
    mockApi({
      reset: {
        status: 400,
        body: { error: { code: "password_compromised", message: "breached" } },
      },
    });
    renderAt("/reset-password?token=abc&invite=1");
    await userEvent.type(await screen.findByLabelText(/^password/i), "password12345678");
    await userEvent.click(screen.getByRole("button", { name: /set password/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/data breach/i);
  });

  it("takes the token out of the URL and still uses it", async () => {
    const fetchMock = mockApi();
    let search = "";
    function Spy() {
      search = useLocation().search;
      return null;
    }
    render(
      <MemoryRouter initialEntries={["/reset-password?invite=1&token=abc"]}>
        <App />
        <Spy />
      </MemoryRouter>,
    );
    await screen.findByRole("heading", { name: /set your password/i });
    await waitFor(() => expect(search).toBe("?invite=1"));
    await userEvent.type(screen.getByLabelText(/^password/i), "a brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: /set password/i }));
    await screen.findByRole("heading", { name: /your password is set/i });
    expect(bodyOf(fetchMock, "/reset-password").token).toBe("abc");
  });

  it("explains an expired link the API redirected with an error", async () => {
    mockApi();
    renderAt("/reset-password?error=INVALID_TOKEN");
    expect(
      await screen.findByRole("heading", { name: /this link has expired/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/reset links can be used once and are valid for one hour/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /request a new link/i })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  it("treats a link without a token as expired", async () => {
    mockApi();
    renderAt("/reset-password");
    expect(
      await screen.findByRole("heading", { name: /this link has expired/i }),
    ).toBeInTheDocument();
  });

  it("explains a token the API rejects on submit", async () => {
    mockApi({
      reset: { status: 400, body: { error: { code: "invalid_token", message: "Invalid token" } } },
    });
    renderAt("/reset-password?token=used");
    await userEvent.type(await screen.findByLabelText(/new password/i), "a brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: /reset password/i }));
    expect(
      await screen.findByRole("heading", { name: /this link has expired/i }),
    ).toBeInTheDocument();
  });
});

describe("invite", () => {
  it("asks an invited user to set their password", async () => {
    mockApi();
    renderAt("/reset-password?invite=1&token=abc");
    expect(await screen.findByRole("heading", { name: /set your password/i })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^password/i), "a brand new passphrase");
    await userEvent.click(screen.getByRole("button", { name: /set password/i }));
    expect(
      await screen.findByRole("heading", { name: /your password is set/i }),
    ).toBeInTheDocument();
  });

  it("mentions asking an admin when an invite link has expired", async () => {
    mockApi();
    renderAt("/reset-password?invite=1&error=INVALID_TOKEN");
    expect(await screen.findByText(/ask an admin to resend your invite/i)).toHaveTextContent(
      /valid for one hour/i,
    );
  });
});
