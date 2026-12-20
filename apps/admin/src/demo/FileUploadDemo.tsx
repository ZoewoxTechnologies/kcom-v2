import { useState } from "react";
import { FileUploadField } from "../editor";
import { validatePdfFile } from "../uploads/uploadPdf";

const done = "https://res.cloudinary.com/demo/raw/upload/v1/the-renewed-mind.pdf";

/** Pretends to upload: reports progress, then stalls (`stall`), fails (`fail`) or finishes. */
const fakeUpload =
  (mode: "stall" | "fail" | "ok") => async (_file: File, onProgress: (f: number) => void) => {
    onProgress(0.42);
    if (mode === "stall") return new Promise<never>(() => {});
    await new Promise((r) => setTimeout(r, 600));
    if (mode === "fail") throw new Error("upload failed");
    return { src: done };
  };

const states = [
  { title: "Empty", initial: null, mode: "ok" },
  { title: "Uploading: choose a PDF to see the percentage", initial: null, mode: "stall" },
  { title: "Uploaded", initial: done, mode: "ok" },
  { title: "Error: choose any PDF to see it fail", initial: null, mode: "fail" },
] as const;

function State({ title, initial, mode }: (typeof states)[number]) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      <h3 style={{ margin: 0 }}>{title}</h3>
      <FileUploadField
        label="PDF"
        optional
        noun="PDF"
        accept="application/pdf"
        help="The “Download PDF” button on the book page appears once a PDF is attached."
        value={value}
        onChange={setValue}
        upload={fakeUpload(mode)}
        validate={validatePdfFile}
      />
    </div>
  );
}

/** File upload field: its four states, with uploads faked so no sign-in or Cloudinary is needed. */
export function FileUploadDemo() {
  return (
    <section
      aria-label="File upload field demo"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(18rem, 1fr))",
        gap: "2rem",
        marginTop: "2rem",
        maxInlineSize: "60rem",
      }}
    >
      {states.map((s) => (
        <State key={s.title} {...s} />
      ))}
    </section>
  );
}
