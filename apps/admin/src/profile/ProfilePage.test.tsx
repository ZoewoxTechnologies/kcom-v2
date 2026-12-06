import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "../App";
import { deviceLabel, lastActive } from "./device";

type Reply = { status: number; body: unknown };
const ok = (body: unknown = { status: true }): Reply => ({ status: 200, body });

const NOW = Date.now();
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
const WIN =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0";

const sessions = [
  { id: "s2", userAgent: IPHONE, updatedAt: ago(2) },
  { id: "s1", userAgent: MAC, updatedAt: ago(0) },
  { id: "s3", userAgent: WIN, updatedAt: ago(9) },
];

function mockApi(replies: Record<string, Reply | (() => Reply | Promise<Reply>)> = {}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    void init;
    const path = new URL(url).pathname.replace("/api/auth", "");
    const r = replies[path];
    const reply =
      typeof r === "function"
        ? await r()
        : (r ??
          (path === "/get-session"
            ? ok({
                session: { id: "s1" },
                user: {
                  id: "u1",
                  name: "Grace Adeyemi",
                  email: "grace@example.org",
                  role: "editor",
                },
              })
            : path === "/list-sessions"
              ? ok(sessions)
              : path.startsWith("/admin")
                ? ok({ items: [], total: 0, unread: 0 })
                : ok()));
    return new Response(JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const renderProfile = () =>
  render(
    <MemoryRouter initialEntries={["/profile"]}>
      <App />
    </MemoryRouter>,
  );

const bodyOf = (fetchMock: ReturnType<typeof mockApi>, path: string) =>
  JSON.parse(String(fetchMock.mock.calls.find(([url]) => String(url).endsWith(path))![1]!.body));

const card = async (name: RegExp) => {
  const heading = await screen.findByRole("heading", { name });
  return heading.closest("form, section") as HTMLElement;
};

afterEach(() => vi.unstubAllGlobals());

describe("Your details", () => {
  it("shows the avatar, role tag and read-only email, with Save off until the name changes", async () => {
    mockApi();
    renderProfile();
    const c = await card(/your details/i);
    expect(within(c).getByText("Editor")).toBeInTheDocument();
    expect(within(c).getByText("grace@example.org").tagName).toBe("SPAN");
    expect(within(c).queryByRole("textbox", { name: /email/i })).toBeNull();
    const save = within(c).getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    await userEvent.type(within(c).getByLabelText("Name"), " Jr");
    expect(save).toBeEnabled();
  });

  it("saves, toasts, disables Save again and renames the account menu", async () => {
    let release!: () => void;
    const fetchMock = mockApi({
      "/update-user": () => new Promise((r) => (release = () => r(ok()))),
    });
    renderProfile();
    const c = await card(/your details/i);
    const input = within(c).getByLabelText("Name");
    await userEvent.clear(input);
    await userEvent.type(input, "Grace A. Adeyemi");
    await userEvent.click(within(c).getByRole("button", { name: "Save" }));
    expect(await within(c).findByRole("button", { name: /saving/i })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    release();
    expect(await screen.findByText("Profile saved")).toBeInTheDocument();
    expect(bodyOf(fetchMock, "/update-user")).toEqual({ name: "Grace A. Adeyemi" });
    expect(within(c).getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getAllByRole("img", { name: "Grace A. Adeyemi" }).length).toBeGreaterThan(1);
  });

  it("keeps the name and shows an error when saving fails", async () => {
    mockApi({ "/update-user": { status: 500, body: {} } });
    renderProfile();
    const c = await card(/your details/i);
    await userEvent.type(within(c).getByLabelText("Name"), "!");
    await userEvent.click(within(c).getByRole("button", { name: "Save" }));
    expect(await within(c).findByText(/couldn.t save your details/i)).toBeInTheDocument();
    expect(within(c).getByLabelText("Name")).toHaveValue("Grace Adeyemi!");
    expect(within(c).getByRole("button", { name: "Save" })).toBeEnabled();
  });
});

describe("Profile photo", () => {
  const PHOTO = "https://res.cloudinary.com/demo/image/upload/v1/kcom/avatars/u1.jpg";

  it("uploads a new photo without submitting the details form", async () => {
    const fetchMock = mockApi({ "/admin/profile/photo": ok({ image: PHOTO }) });
    renderProfile();
    const c = await card(/your details/i);
    expect(within(c).queryByRole("menuitem", { name: "Remove photo", hidden: true })).toBeNull();
    const file = new File(["x"], "me.png", { type: "image/png" });
    await userEvent.upload(within(c).getByLabelText("Profile photo"), file);
    expect(
      await within(c).findByRole("menuitem", { name: "Remove photo", hidden: true }),
    ).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith("/admin/profile/photo"),
    )!;
    expect(call[1]!.method).toBe("PUT");
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/update-user"))).toBe(false);
  });

  it("removes the photo", async () => {
    const fetchMock = mockApi({
      "/get-session": ok({
        session: { id: "s1" },
        user: { id: "u1", name: "Grace Adeyemi", email: "g@x.org", role: "editor", image: PHOTO },
      }),
      "/admin/profile/photo": { status: 200, body: null },
    });
    renderProfile();
    const c = await card(/your details/i);
    await userEvent.click(within(c).getByRole("menuitem", { name: "Remove photo", hidden: true }));
    await waitFor(() =>
      expect(within(c).queryByRole("menuitem", { name: "Remove photo", hidden: true })).toBeNull(),
    );
    const call = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith("/admin/profile/photo"),
    )!;
    expect(call[1]!.method).toBe("DELETE");
  });
});

describe("Password", () => {
  const fill = async (c: HTMLElement) => {
    await userEvent.type(within(c).getByLabelText("Current password"), "old-password-1");
    await userEvent.type(within(c).getByLabelText("New password"), "new-password-123");
  };

  it("changes the password, signing out other devices by default, then clears the fields", async () => {
    let release!: () => void;
    const fetchMock = mockApi({
      "/change-password": () => new Promise((r) => (release = () => r(ok()))),
    });
    renderProfile();
    const c = await card(/^password$/i);
    expect(
      within(c).getByRole("checkbox", { name: /sign out of my other devices/i }),
    ).toBeChecked();
    await fill(c);
    await userEvent.click(within(c).getByRole("button", { name: "Change password" }));
    expect(await within(c).findByRole("button", { name: /changing/i })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    release();
    expect(await screen.findByText("Password changed")).toBeInTheDocument();
    expect(bodyOf(fetchMock, "/change-password")).toEqual({
      currentPassword: "old-password-1",
      newPassword: "new-password-123",
      revokeOtherSessions: true,
    });
    expect(within(c).getByLabelText("Current password")).toHaveValue("");
    expect(within(c).getByLabelText("New password")).toHaveValue("");
  });

  it("can keep other devices signed in", async () => {
    const fetchMock = mockApi();
    renderProfile();
    const c = await card(/^password$/i);
    await userEvent.click(within(c).getByRole("checkbox"));
    await fill(c);
    await userEvent.click(within(c).getByRole("button", { name: "Change password" }));
    await screen.findByText("Password changed");
    expect(bodyOf(fetchMock, "/change-password").revokeOtherSessions).toBe(false);
  });

  it("shows one generic error on failure and keeps the entries", async () => {
    mockApi({ "/change-password": { status: 400, body: { code: "INVALID_PASSWORD" } } });
    renderProfile();
    const c = await card(/^password$/i);
    await fill(c);
    await userEvent.click(within(c).getByRole("button", { name: "Change password" }));
    expect(
      await within(c).findByText(
        "We couldn’t change your password. Check your entries and try again.",
      ),
    ).toBeInTheDocument();
    expect(within(c).getByLabelText("Current password")).toHaveValue("old-password-1");
    expect(within(c).getByLabelText("New password")).toHaveValue("new-password-123");
  });

  it("shows the same error without calling the API when the new password is too short", async () => {
    const fetchMock = mockApi();
    renderProfile();
    const c = await card(/^password$/i);
    await userEvent.type(within(c).getByLabelText("Current password"), "old-password-1");
    await userEvent.type(within(c).getByLabelText("New password"), "short");
    await userEvent.click(within(c).getByRole("button", { name: "Change password" }));
    expect(await within(c).findByText(/couldn.t change your password/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/change-password"))).toBe(
      false,
    );
  });
});

describe("Where you're signed in", () => {
  it("lists every device, this one first and marked", async () => {
    mockApi();
    renderProfile();
    const c = await card(/where you.re signed in/i);
    const rows = await within(c).findAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([
      "Chrome on Macactive nowThis device",
      "Safari on iPhone2 days ago",
      "Edge on Windows9 days ago",
    ]);
  });

  it("signs out other devices", async () => {
    const fetchMock = mockApi();
    renderProfile();
    const c = await card(/where you.re signed in/i);
    await userEvent.click(await within(c).findByRole("button", { name: "Sign out other devices" }));
    expect(await screen.findByText("Signed out of other devices")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).endsWith("/revoke-other-sessions")),
      ).toBe(true),
    );
  });

  it("hides the button when this is the only device", async () => {
    mockApi({ "/list-sessions": ok([sessions[1]]) });
    renderProfile();
    const c = await card(/where you.re signed in/i);
    await within(c).findByText("This device");
    expect(within(c).queryByRole("button", { name: /sign out other/i })).toBeNull();
  });
});

describe("after a password change", () => {
  it("reloads the devices, keeping this device marked under its new session", async () => {
    let changed = false;
    mockApi({
      "/change-password": () => {
        changed = true;
        return ok();
      },
      "/get-session": () =>
        ok({
          session: { id: changed ? "s9" : "s1" },
          user: { id: "u1", name: "Grace Adeyemi", email: "grace@example.org", role: "editor" },
        }),
      "/list-sessions": () =>
        ok(changed ? [{ id: "s9", userAgent: MAC, updatedAt: ago(0) }] : sessions),
    });
    renderProfile();
    const devices = await card(/where you.re signed in/i);
    expect(await within(devices).findAllByRole("listitem")).toHaveLength(3);
    const c = await card(/^password$/i);
    await userEvent.type(within(c).getByLabelText("Current password"), "old-password-1");
    await userEvent.type(within(c).getByLabelText("New password"), "new-password-123");
    await userEvent.click(within(c).getByRole("button", { name: "Change password" }));
    await waitFor(() => expect(within(devices).getAllByRole("listitem")).toHaveLength(1));
    expect(within(devices).getByRole("listitem")).toHaveTextContent("This device");
    expect(within(devices).queryByRole("button", { name: /sign out other/i })).toBeNull();
  });
});

describe("device labels", () => {
  it("reads browser and OS from the user agent", () => {
    expect(deviceLabel(MAC)).toBe("Chrome on Mac");
    expect(deviceLabel(IPHONE)).toBe("Safari on iPhone");
    expect(deviceLabel(WIN)).toBe("Edge on Windows");
    expect(deviceLabel(null)).toBe("Unknown device");
  });

  it("describes when a device was last active", () => {
    expect(lastActive(ago(0), NOW)).toBe("active now");
    expect(lastActive(ago(1), NOW)).toBe("yesterday");
    expect(lastActive(ago(9), NOW)).toBe("9 days ago");
  });
});
