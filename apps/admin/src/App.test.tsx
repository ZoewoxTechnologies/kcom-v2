import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useNavigate } from "react-router";
import { App } from "./App";
import type { UserRole as Role } from "@kcom/permissions";
import { ministryName } from "@kcom/brand";

type Session = { user: { id: string; name: string; email: string; role: Role } } | null;

/** Fake API: a session that sign-in creates and sign-out clears. */
function mockApi(initial: Session, validPassword = "correct-horse-battery") {
  let session = initial;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    if (url.endsWith("/get-session")) return json(session);
    if (url.endsWith("/sign-in/email")) {
      const { password } = JSON.parse(String(init?.body));
      if (password !== validPassword) return json({ code: "INVALID" }, 401);
      session = {
        user: { id: "1", name: "Grace Adeyemi", email: "grace@example.com", role: "admin" },
      };
      return json({});
    }
    if (url.endsWith("/sign-out")) {
      session = null;
      return json({});
    }
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const user = (role: Role): Session => ({
  user: { id: "1", name: "Grace Adeyemi", email: "grace@example.com", role },
});

function BackButton() {
  const navigate = useNavigate();
  return <button onClick={() => void navigate(-1)}>Back</button>;
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("route guard", () => {
  it("redirects visitors without a session to sign-in", async () => {
    mockApi(null);
    renderAt("/capsules");
    expect(await screen.findByRole("heading", { name: /sign in to manage/i })).toBeInTheDocument();
  });

  it("serves the demo page without a session in development", async () => {
    mockApi(null);
    renderAt("/demo");
    expect(await screen.findByRole("heading", { name: "KCOM Admin" })).toBeInTheDocument();
  });

  it("does not register the demo page in production", async () => {
    vi.stubEnv("DEV", false);
    mockApi(null);
    renderAt("/demo");
    expect(await screen.findByRole("heading", { name: /sign in to manage/i })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "KCOM Admin" })).not.toBeInTheDocument();
    vi.unstubAllEnvs();
  });
});

describe("sign in", () => {
  it("shows an error for wrong credentials", async () => {
    mockApi(null);
    renderAt("/");
    await userEvent.type(await screen.findByLabelText(/email address/i), "grace@example.com");
    await userEvent.type(screen.getByLabelText(/password/i), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/incorrect/i);
  });

  it("links to the forgot-password page", async () => {
    mockApi(null);
    renderAt("/sign-in");
    expect(await screen.findByRole("link", { name: "Forgot password?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  it("signs in, lands on the shell, then signs out", async () => {
    mockApi(null);
    renderAt("/");
    await userEvent.type(await screen.findByLabelText(/email address/i), "grace@example.com");
    await userEvent.type(screen.getByLabelText(/password/i), "correct-horse-battery");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("link", { name: "Dashboard" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("menuitem", { name: "Sign out", hidden: true }));
    expect(await screen.findByRole("heading", { name: /sign in to manage/i })).toBeInTheDocument();
  });

  it("returns to the page that was asked for after signing in", async () => {
    mockApi(null);
    renderAt("/capsules");
    await userEvent.type(await screen.findByLabelText(/email address/i), "grace@example.com");
    await userEvent.type(screen.getByLabelText(/password/i), "correct-horse-battery");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Capsules" })).toBeInTheDocument();
  });

  it("ignores a protocol-relative return address", async () => {
    mockApi(null);
    render(
      <MemoryRouter initialEntries={[{ pathname: "/sign-in", state: { from: "//evil.example" } }]}>
        <App />
      </MemoryRouter>,
    );
    await userEvent.type(await screen.findByLabelText(/email address/i), "grace@example.com");
    await userEvent.type(screen.getByLabelText(/password/i), "correct-horse-battery");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByRole("heading", { name: /good (morning|afternoon|evening)/i }),
    ).toBeInTheDocument();
  });
});

describe("signed-out pages", () => {
  it("sends a signed-in user from sign-in to the dashboard", async () => {
    mockApi(user("editor"));
    renderAt("/sign-in");
    expect(
      await screen.findByRole("heading", { name: /^good (morning|afternoon|evening)/i, level: 1 }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Password")).toBeNull();
  });

  it("sends a signed-in user from forgot-password to the dashboard", async () => {
    mockApi(user("editor"));
    renderAt("/forgot-password");
    expect(
      await screen.findByRole("heading", { name: /^good (morning|afternoon|evening)/i, level: 1 }),
    ).toBeInTheDocument();
  });

  it("still shows forgot-password to visitors without a session", async () => {
    mockApi(null);
    renderAt("/forgot-password");
    expect(await screen.findByRole("button", { name: /send/i })).toBeInTheDocument();
  });

  it("keeps reset-password reachable when signed in, for emailed reset and invite links", async () => {
    mockApi(user("editor"));
    renderAt("/reset-password?token=abc");
    expect(await screen.findByLabelText(/new password/i)).toBeInTheDocument();
  });
});

describe("account menu", () => {
  it("shows the role as a capitalised tag", async () => {
    mockApi(user("editor"));
    renderAt("/");
    await screen.findByRole("button", { name: /account menu/i });
    expect(screen.getByRole("menu", { hidden: true })).toHaveTextContent("Editor");
  });

  it("shows name, role, profile and sign out, with no View site entry", async () => {
    vi.stubEnv("VITE_SITE_URL", "https://site.example");
    mockApi(user("editor"));
    renderAt("/");
    await screen.findByRole("button", { name: "Account menu" });
    const menu = screen.getByRole("menu", { hidden: true });
    expect(menu).toHaveTextContent("Grace Adeyemi");
    expect(menu).toHaveTextContent("Editor");
    expect(screen.queryByRole("menuitem", { name: "View site", hidden: true })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Profile", hidden: true })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Sign out", hidden: true })).toBeInTheDocument();
  });
});

describe("logo link", () => {
  it("links to the public site in the same tab, with an accessible name", async () => {
    vi.stubEnv("VITE_SITE_URL", "https://site.example");
    mockApi(user("editor"));
    renderAt("/");
    const link = await screen.findByRole("link", {
      name: `${ministryName} site`,
      hidden: true,
    });
    expect(link).toHaveAttribute("href", "https://site.example");
    expect(link).not.toHaveAttribute("target");
    vi.unstubAllEnvs();
  });

  it("is not a link when no site URL is configured", async () => {
    vi.stubEnv("VITE_SITE_URL", "");
    mockApi(user("editor"));
    renderAt("/");
    await screen.findByRole("button", { name: /account menu/i });
    expect(
      screen.queryByRole("link", {
        name: `${ministryName} site`,
        hidden: true,
      }),
    ).toBeNull();
    vi.unstubAllEnvs();
  });
});

describe("phone drawer", () => {
  const stubPhone = (matches: boolean) =>
    vi.stubGlobal("matchMedia", () => ({
      matches,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));

  it("is inert while closed at phone width, and not at desktop width", async () => {
    stubPhone(true);
    mockApi(user("editor"));
    const { unmount } = renderAt("/");
    const nav = await screen.findByRole("navigation", { hidden: true });
    const side = nav.closest("aside")!;
    expect(side).toHaveAttribute("inert");
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(side).not.toHaveAttribute("inert");
    unmount();

    stubPhone(false);
    renderAt("/");
    const desktopSide = (await screen.findByRole("navigation")).closest("aside")!;
    expect(desktopSide).not.toHaveAttribute("inert");
  });

  it("closes when the scrim is clicked", async () => {
    stubPhone(true);
    mockApi(user("editor"));
    const { container } = renderAt("/");
    const burger = await screen.findByRole("button", { name: "Menu" });
    await userEvent.click(burger);
    expect(burger).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(container.querySelector(".kc-admin__scrim")!);
    expect(burger).toHaveAttribute("aria-expanded", "false");
    expect(container.querySelector(".kc-admin__scrim")).toBeNull();
  });

  it("moves focus in on open, and closes on Escape back to the menu button", async () => {
    mockApi(user("editor"));
    renderAt("/");
    const burger = await screen.findByRole("button", { name: "Menu" });
    await userEvent.click(burger);
    expect(burger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    expect(burger).toHaveAttribute("aria-expanded", "false");
    expect(burger).toHaveFocus();
  });
});

describe("page title", () => {
  it("does not match a path that merely starts with a section name", async () => {
    mockApi(user("editor"));
    renderAt("/blogx");
    await screen.findByRole("link", { name: "Blog" });
    expect(document.querySelector(".kc-admin__title")).toBeEmptyDOMElement();
  });
});

describe("role-aware menu", () => {
  it("shows every item to an admin", async () => {
    mockApi(user("admin"));
    renderAt("/");
    expect(await screen.findByRole("link", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Calendar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Homepage sections" })).not.toBeInTheDocument();
    const side = screen.getByRole("navigation").closest("aside")!;
    expect(within(side).getAllByRole("link")).toHaveLength(11);
  });

  it("redirects the old calendar URL into Capsules", async () => {
    mockApi(user("admin"));
    renderAt("/calendar");
    expect(await screen.findByRole("heading", { name: "Capsules" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Calendar" })).toBeChecked();
  });

  it("switches Capsules between list and calendar", async () => {
    mockApi(user("admin"));
    renderAt("/capsules");
    expect(await screen.findByRole("radio", { name: "List" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Calendar" }));
    expect(screen.getByRole("radio", { name: "Calendar" })).toBeChecked();
    expect(screen.getAllByRole("link", { name: "New capsule" })).toHaveLength(1);
  });

  it("goes back from the calendar to the list", async () => {
    mockApi(user("admin"));
    render(
      <MemoryRouter initialEntries={["/capsules"]}>
        <App />
        <BackButton />
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByRole("radio", { name: "Calendar" }));
    expect(screen.getByRole("radio", { name: "Calendar" })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("radio", { name: "List" })).toBeChecked();
  });

  it("redirects the old homepage URL to the builder under Pages", async () => {
    mockApi(user("admin"));
    renderAt("/homepage");
    expect(await screen.findByRole("heading", { name: "Homepage sections" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pages" })).toHaveAttribute("aria-current", "page");
  });

  it("redirects homepage subpaths to the builder", async () => {
    mockApi(user("admin"));
    renderAt("/homepage/anything");
    expect(await screen.findByRole("heading", { name: "Homepage sections" })).toBeInTheDocument();
  });

  it("hides admin-only items from an editor", async () => {
    mockApi(user("editor"));
    renderAt("/");
    expect(await screen.findByRole("link", { name: "Capsules" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Settings" })).not.toBeInTheDocument();
  });

  it("gives an editor a friendly 403 on an admin URL", async () => {
    mockApi(user("editor"));
    renderAt("/users");
    expect(await screen.findByRole("heading", { name: /don’t have access/i })).toBeInTheDocument();
  });

  it("lets an admin open an admin page", async () => {
    mockApi(user("admin"));
    renderAt("/users");
    expect(await screen.findByRole("heading", { name: "Users" })).toBeInTheDocument();
  });
});
