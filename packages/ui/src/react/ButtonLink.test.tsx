import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ButtonLink } from "./ButtonLink";

describe("ButtonLink", () => {
  it("stays in the same tab by default", () => {
    render(<ButtonLink href="/a">Go</ButtonLink>);
    const link = screen.getByRole("link", { name: "Go" });
    expect(link).not.toHaveAttribute("target");
    expect(link.querySelector("svg")).toBeNull();
  });

  it("opens an external link in a new tab safely and says so to screen readers", () => {
    render(
      <ButtonLink external variant="tertiary" href="https://example.com/a.pdf">
        View PDF
      </ButtonLink>,
    );
    const link = screen.getByRole("link", { name: "View PDF (opens in a new tab)" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
