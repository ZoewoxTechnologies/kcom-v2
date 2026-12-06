import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AvatarUploadField } from "./AvatarUploadField";

const PHOTO = "https://res.cloudinary.com/demo/image/upload/v1/kcom/avatars/u.jpg";
const png = (bytes = 10) => new File([new Uint8Array(bytes)], "me.png", { type: "image/png" });

function setup(overrides: Partial<Parameters<typeof AvatarUploadField>[0]> = {}) {
  const props = {
    name: "Grace Hopper",
    src: null,
    upload: vi.fn(async () => PHOTO),
    remove: vi.fn(async () => undefined),
    onChange: vi.fn(),
    ...overrides,
  };
  render(<AvatarUploadField {...props} />);
  return props;
}

const fileInput = () => screen.getByLabelText<HTMLInputElement>("Profile photo");

describe("AvatarUploadField", () => {
  it("shows initials and a pencil that opens the file picker when there is no photo", async () => {
    setup();
    expect(await screen.findByRole("img", { name: "Grace Hopper" })).toHaveTextContent("GH");
    const pencil = screen.getByRole("button", { name: "Edit photo" });
    expect(pencil).not.toHaveAttribute("aria-haspopup");
    expect(screen.queryByRole("menuitem", { hidden: true })).toBeNull();
    const click = vi.spyOn(fileInput(), "click");
    await userEvent.click(pencil);
    expect(click).toHaveBeenCalledOnce();
  });

  it("labels the pencil Upload photo in its tooltip when there is no menu", async () => {
    setup();
    await userEvent.hover(screen.getByRole("button", { name: "Edit photo" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent(/^Upload photo$/);
  });

  it("opens a menu to upload or remove when there is a photo, with the file rules", () => {
    setup({ src: PHOTO });
    const pencil = screen.getByRole("button", { name: "Edit photo" });
    expect(pencil).toHaveAttribute("aria-haspopup", "menu");
    expect(
      screen.getByRole("menuitem", { name: "Upload photo", hidden: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Remove photo", hidden: true }),
    ).toBeInTheDocument();
    expect(screen.getByRole("menu", { hidden: true })).toHaveTextContent(
      "PNG, JPEG or WebP, up to 5 MB.",
    );
  });

  it("opens the file picker from Upload photo", async () => {
    setup({ src: PHOTO });
    const click = vi.spyOn(fileInput(), "click");
    await userEvent.click(screen.getByRole("menuitem", { name: "Upload photo", hidden: true }));
    expect(click).toHaveBeenCalledOnce();
  });

  it("shows Uploading… under the avatar while the upload runs", async () => {
    let finish!: (url: string) => void;
    setup({ upload: vi.fn(() => new Promise<string>((r) => (finish = r))) });
    await userEvent.upload(fileInput(), png());
    expect(await screen.findByRole("status")).toHaveTextContent("Uploading…");
    expect(screen.getByRole("button", { name: "Edit photo" })).toBeDisabled();
    finish(PHOTO);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });

  it("uploads a picked file and reports the new URL", async () => {
    const props = setup();
    const file = png();
    await userEvent.upload(fileInput(), file);
    await waitFor(() => expect(props.onChange).toHaveBeenCalledWith(PHOTO));
    expect(props.upload).toHaveBeenCalledWith(file);
  });

  it("refuses unsupported and oversized files without uploading", async () => {
    const props = setup();
    const gif = new File(["x"], "a.gif", { type: "image/gif" });
    await userEvent.upload(fileInput(), gif, { applyAccept: false });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Use a PNG, JPEG or WebP image, up to 5 MB.",
    );
    await userEvent.upload(fileInput(), png(5 * 1024 * 1024 + 1));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Photo is too large. Use a PNG, JPEG or WebP image, up to 5 MB.",
    );
    expect(props.upload).not.toHaveBeenCalled();
    // The pencil is described by the error.
    const describedBy = screen
      .getByRole("button", { name: "Edit photo" })
      .getAttribute("aria-describedby");
    expect(document.getElementById(describedBy!)).toBe(screen.getByRole("alert"));
  });

  it("shows an error when the upload fails", async () => {
    const props = setup({ upload: vi.fn(async () => Promise.reject(new Error("boom"))) });
    await userEvent.upload(fileInput(), png());
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t upload the photo.");
    expect(props.onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Edit photo" })).toBeEnabled();
  });

  it("removes the photo and reports null", async () => {
    const props = setup({ src: PHOTO });
    await userEvent.click(screen.getByRole("menuitem", { name: "Remove photo", hidden: true }));
    expect(props.remove).toHaveBeenCalledOnce();
    await waitFor(() => expect(props.onChange).toHaveBeenCalledWith(null));
  });

  it("shows an error when removal fails", async () => {
    const props = setup({ src: PHOTO, remove: vi.fn(async () => Promise.reject(new Error())) });
    await userEvent.click(screen.getByRole("menuitem", { name: "Remove photo", hidden: true }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t remove the photo.");
    expect(props.onChange).not.toHaveBeenCalled();
  });
});
