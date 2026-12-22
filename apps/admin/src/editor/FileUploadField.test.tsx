import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FileUploadField } from "./FileUploadField";
import { validatePdfFile } from "../uploads/uploadPdf";

const props = {
  label: "PDF",
  value: null,
  onChange: () => {},
  upload: async () => ({ src: "https://res.cloudinary.com/x/raw/upload/a.pdf" }),
  validate: validatePdfFile,
  accept: "application/pdf",
  noun: "PDF",
};
const pdf = new File(["x"], "a.pdf", { type: "application/pdf" });

describe("FileUploadField", () => {
  it("offers Choose when empty, and Replace, a link and Remove when set", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<FileUploadField {...props} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Choose PDF" })).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    rerender(
      <FileUploadField
        {...props}
        value="https://res.cloudinary.com/x/raw/upload/a.pdf"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole("button", { name: "Replace PDF" })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "View current PDF (opens in a new tab)" }),
    ).toHaveAttribute("href", "https://res.cloudinary.com/x/raw/upload/a.pdf");
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("uploads a PDF and reports its URL", async () => {
    const onChange = vi.fn();
    render(<FileUploadField {...props} onChange={onChange} />);
    await userEvent.upload(screen.getByLabelText(/PDF/), pdf);
    await vi.waitFor(() =>
      expect(onChange).toHaveBeenCalledWith("https://res.cloudinary.com/x/raw/upload/a.pdf"),
    );
  });

  it("rejects a file that is not a PDF", async () => {
    const onChange = vi.fn();
    render(<FileUploadField {...props} onChange={onChange} />);
    await userEvent.upload(
      screen.getByLabelText(/PDF/),
      new File(["x"], "a.png", { type: "image/png" }),
      { applyAccept: false },
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Use a PDF file, up to 10 MB.");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows an error when the upload fails", async () => {
    render(
      <FileUploadField
        {...props}
        upload={async () => {
          throw new Error("x");
        }}
      />,
    );
    await userEvent.upload(screen.getByLabelText(/PDF/), pdf);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn’t upload the PDF. Try again.",
    );
  });
});
