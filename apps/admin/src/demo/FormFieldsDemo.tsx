import { Button, Checkbox, Fieldset, Radio, SelectField, TextField, TextareaField } from "@kcom/ui";

const columns = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(18rem, 1fr))",
  gap: "2rem",
  marginTop: "2rem",
} as const;
const column = { display: "flex", flexDirection: "column", gap: "1rem" } as const;

/** Every form field state, for visual review. */
const demoSeries = [
  "The Renewed Mind",
  "Walking in Love",
  "Faith Under Pressure",
  "Grace Abounding",
];

export function FormFieldsDemo() {
  return (
    <section aria-label="Form fields demo" style={columns}>
      <div style={column}>
        <TextField label="Your name" required placeholder="Default (required)" />
        <TextField label="Focused" defaultValue="Grace Adeyemi" autoFocus />
        <TextField label="Phone" optional help="Only used if you ask us to call." />
        <TextField
          label="Email address"
          defaultValue="grace@"
          error="Please enter a full email address."
        />
        <TextField label="Disabled" defaultValue="Locked" disabled />
        <TextareaField label="Message" placeholder="I'd like to request prayer for…" />
      </div>
      <div style={column}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: "1rem" }}>
          <TextField label="Medium input" placeholder="Same height as the button" />
          <Button style={{ marginBlockStart: "1.75rem" }}>Medium button</Button>
        </div>
        <TextField label="Small input" size="sm" placeholder="Small" />
        <TextField label="Large input" size="lg" placeholder="Large" />
        <SelectField label="Small select" size="sm">
          <option>Prayer request</option>
        </SelectField>
        <SelectField label="Topic">
          <option>Prayer request</option>
          <option>Question</option>
        </SelectField>
        <SelectField label="Searchable select (more than 15 options)" size="sm" defaultValue="s7">
          <option value="">All series</option>
          {Array.from({ length: 40 }, (_, i) => (
            <option key={i} value={`s${i + 1}`}>
              {demoSeries[i % demoSeries.length]} {Math.floor(i / demoSeries.length) + 1}
            </option>
          ))}
        </SelectField>
        <SelectField label="Select with error" error="Pick a topic.">
          <option>Choose…</option>
        </SelectField>
        <SelectField label="Select disabled" disabled>
          <option>Prayer request</option>
        </SelectField>
        <Checkbox label="Keep my request private" defaultChecked />
        <Checkbox label="Send me the daily capsule" />
        <Checkbox label="Disabled option" disabled />
        <Fieldset legend="Radio">
          <Radio name="contact" label="Email" defaultChecked />
          <Radio name="contact" label="Phone" />
          <Radio name="contact" label="Post" disabled />
        </Fieldset>
        <Fieldset legend="I'm writing about (pill)">
          <Radio name="topic" label="A question" pill />
          <Radio name="topic" label="A prayer request" pill defaultChecked />
          <Radio name="topic" label="Other" pill disabled />
        </Fieldset>
      </div>
    </section>
  );
}
