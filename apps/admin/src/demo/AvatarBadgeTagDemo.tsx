import { useState } from "react";
import { Avatar, Badge, Tag } from "@kcom/ui";
import { AvatarUploadField } from "../editor";
import type { BadgeVariant } from "@kcom/ui";
import { capitalise } from "../lib/text";

const variants: BadgeVariant[] = [
  "draft",
  "scheduled",
  "published",
  "confirmed",
  "pending",
  "unsubscribed",
];

const row = { display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center" } as const;
const stack = { display: "flex", flexDirection: "column", gap: "1.5rem" } as const;

/** Stands in for the API: shows the picked file without saving it. */
const previewUpload = (file: File) => Promise.resolve(URL.createObjectURL(file));

export function AvatarBadgeTagDemo() {
  const [photo, setPhoto] = useState<string | null>(null);
  return (
    <section style={stack}>
      <h2 style={{ margin: 0 }}>Avatar, badge, tag</h2>
      <div style={{ ...row, padding: "0.25rem" }}>
        <Avatar name="Ada Lovelace" size="sm" />
        <Avatar name="Ada Lovelace" />
        <Avatar name="Ada Lovelace" size="lg" />
        <Avatar name="Ada Lovelace" size="xl" />
        <Avatar name="Broken Image" src="/missing.jpg" size="lg" />
      </div>
      <AvatarUploadField
        name="Ada Lovelace"
        src={photo}
        upload={previewUpload}
        remove={() => Promise.resolve()}
        onChange={setPhoto}
      />
      <div style={row}>
        {variants.map((v) => (
          <Badge key={v} variant={v}>
            {capitalise(v)}
          </Badge>
        ))}
      </div>
      <div style={row}>
        <Tag>New Year Message</Tag>
        <Tag href="#">Prophetic</Tag>
      </div>
    </section>
  );
}
