import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DescriptionList } from "./DescriptionList";

describe("DescriptionList", () => {
  it("renders each label with its value and a dash when empty", () => {
    render(
      <DescriptionList
        items={[
          { label: "Email", value: "a@example.org" },
          { label: "Note", value: null },
        ]}
      />,
    );
    expect(screen.getByText("Email").tagName).toBe("DT");
    expect(screen.getByText("a@example.org").tagName).toBe("DD");
    expect(screen.getByText("—").tagName).toBe("DD");
  });
});
