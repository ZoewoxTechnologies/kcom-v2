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
  it("shows initials and only Change photo when there is no photo", async () => {
    setup();
    expect(await screen.findByRole("img", { name: "Grace Hopper" })).toHaveTextContent("GH");
    expect(screen.getByRole("button", { name: "Change photo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("offers Remove when there is a photo", () => {
    setup({ src: PHOTO });
    expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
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
    expect(await screen.findByRole("alert")).toHaveTextContent("Use a PNG, JPEG or WebP image.");
    await userEvent.upload(fileInput(), png(5 * 1024 * 1024 + 1));
    expect(screen.getByRole("alert")).toHaveTextContent("Photo must be 5 MB or smaller.");
    expect(props.upload).not.toHaveBeenCalled();
    // The error takes the hint's id, so the button's description stays valid.
    const describedBy = screen
      .getByRole("button", { name: "Change photo" })
      .getAttribute("aria-describedby");
    expect(document.getElementById(describedBy!)).toBe(screen.getByRole("alert"));
  });

  it("shows an error when the upload fails", async () => {
    const props = setup({ upload: vi.fn(async () => Promise.reject(new Error("boom"))) });
    await userEvent.upload(fileInput(), png());
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t upload the photo.");
    expect(props.onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Change photo" })).toBeEnabled();
  });

  it("removes the photo and reports null", async () => {
    const props = setup({ src: PHOTO });
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(props.remove).toHaveBeenCalledOnce();
    await waitFor(() => expect(props.onChange).toHaveBeenCalledWith(null));
  });

  it("shows an error when removal fails", async () => {
    const props = setup({ src: PHOTO, remove: vi.fn(async () => Promise.reject(new Error())) });
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t remove the photo.");
    expect(props.onChange).not.toHaveBeenCalled();
  });
});
