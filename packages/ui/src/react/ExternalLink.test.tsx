import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ExternalLink } from "./ExternalLink";

describe("ExternalLink", () => {
  it("opens in a new tab safely and says so to screen readers", () => {
    render(<ExternalLink href="https://example.com/a.pdf">View PDF</ExternalLink>);
    const link = screen.getByRole("link", { name: "View PDF (opens in a new tab)" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(link.querySelector(".kc-visually-hidden")).toHaveTextContent("(opens in a new tab)");
  });
});
