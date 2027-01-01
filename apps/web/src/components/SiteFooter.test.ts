import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it, vi } from "vitest";
import type { ContactDetails } from "../lib/data/types";
import SiteFooter from "./SiteFooter.astro";

let details: ContactDetails | null;
vi.mock("../lib/footer-contact", () => ({ footerContact: { get: async () => details } }));

const render = async () => (await AstroContainer.create()).renderToString(SiteFooter);
const contact = { email: null, phone: null, address: null, social: [] };

describe("footer registration line", () => {
  it("shows the number when it is set", async () => {
    details = { ...contact, registrationNumber: "0000000" };
    expect(await render()).toContain("Registration number: 0000000");
  });

  it("shows nothing when blank or the lookup failed", async () => {
    details = { ...contact, registrationNumber: null };
    expect(await render()).not.toContain("Registration number");
    details = null;
    expect(await render()).not.toContain("Registration number");
  });
});
