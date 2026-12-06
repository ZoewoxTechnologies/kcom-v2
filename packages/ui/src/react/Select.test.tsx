import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { SelectField } from "./Field";
import { Select } from "./Select";

const fruit = ["Apple", "Banana", "Cherry", "Date"];
const many = Array.from({ length: 20 }, (_, i) => `Series ${i + 1}`);

const short = (props: Partial<React.ComponentProps<typeof Select>> = {}) => (
  <SelectField label="Fruit" {...props}>
    <option value="">Any fruit</option>
    {fruit.map((f) => (
      <option key={f} value={f.toLowerCase()}>
        {f}
      </option>
    ))}
  </SelectField>
);

const long = (props: Partial<React.ComponentProps<typeof Select>> = {}) => (
  <SelectField label="Series" {...props}>
    {many.map((m, i) => (
      <option key={m} value={`s${i + 1}`}>
        {m}
      </option>
    ))}
  </SelectField>
);

describe("Select", () => {
  it("shows the selected label on the trigger and is named by its label", () => {
    render(short({ defaultValue: "banana" }));
    expect(screen.getByRole("combobox", { name: "Fruit" })).toHaveTextContent("Banana");
  });

  it("names the list by the field label from the first render", async () => {
    const user = userEvent.setup();
    render(short());
    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    expect(screen.getByRole("listbox", { name: "Fruit" })).toBeInTheDocument();
  });

  it("opens by click, picks an option and reports it like a change event", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(short({ name: "fruit", onChange }));
    await user.click(screen.getByRole("combobox"));
    expect(screen.getAllByRole("option")).toHaveLength(5);
    expect(screen.queryByRole("textbox")).toBeNull();
    await user.click(screen.getByRole("option", { name: "Cherry" }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ target: { name: "fruit", value: "cherry" } }),
    );
    expect(screen.getByRole("combobox")).toHaveTextContent("Cherry");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("supports arrows, Enter, Home, End and Escape from the trigger", async () => {
    const user = userEvent.setup();
    render(short());
    const trigger = screen.getByRole("combobox");
    trigger.focus();
    await user.keyboard("{ArrowDown}");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{End}");
    expect(trigger).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: "Date" }).id,
    );
    await user.keyboard("{Home}");
    expect(screen.getByRole("option", { name: "Any fruit" })).toHaveAttribute("data-active");
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(trigger).toHaveTextContent("Banana");
    await user.keyboard("{Enter}{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveTextContent("Banana");
  });

  it("opens with Space and picks with Space", async () => {
    const user = userEvent.setup();
    render(short({ defaultValue: "apple" }));
    screen.getByRole("combobox").focus();
    await user.keyboard(" ");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{ArrowDown} ");
    expect(screen.getByRole("combobox")).toHaveTextContent("Banana");
  });

  it("jumps to an option by typeahead", async () => {
    const user = userEvent.setup();
    render(short());
    screen.getByRole("combobox").focus();
    await user.keyboard("ch");
    expect(screen.getByRole("option", { name: "Cherry" })).toHaveAttribute("data-active");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("combobox")).toHaveTextContent("Cherry");
  });

  it("skips disabled options", async () => {
    const user = userEvent.setup();
    render(
      <SelectField label="X" defaultValue="a">
        <option value="a">A</option>
        <option value="b" disabled>
          B
        </option>
        <option value="c">C</option>
      </SelectField>,
    );
    screen.getByRole("combobox").focus();
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(screen.getByRole("combobox")).toHaveTextContent("C");
  });

  it("stays a plain listbox at the threshold and gains search above it", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <SelectField label="X" options={many.slice(0, 15).map((m) => ({ value: m, label: m }))} />,
    );
    await user.click(screen.getByRole("combobox"));
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.getByRole("listbox", { name: "X" })).toBeInTheDocument();
    unmount();

    render(long());
    await user.click(screen.getByRole("combobox", { name: "Series" }));
    expect(screen.getByRole("combobox", { name: "Search" })).toHaveFocus();
  });

  it("honours a custom threshold", async () => {
    const user = userEvent.setup();
    render(short({ searchThreshold: 3 }));
    await user.click(screen.getByRole("combobox"));
    expect(screen.getByRole("combobox", { name: "Search" })).toBeInTheDocument();
  });

  it("filters as you type, highlights the match and picks with the keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(long({ onChange }));
    await user.click(screen.getByRole("combobox", { name: "Series" }));
    await user.keyboard("1");
    const list = screen.getByRole("listbox");
    expect(within(list).getAllByRole("option").length).toBe(11);
    expect(list.querySelector("mark")?.textContent).toBe("1");
    await user.keyboard("9{Enter}");
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ target: { name: "", value: "s19" } }),
    );
    expect(screen.getByRole("combobox", { name: "Series" })).toHaveTextContent("Series 19");
  });

  it("shows an empty state when nothing matches", async () => {
    const user = userEvent.setup();
    render(long());
    await user.click(screen.getByRole("combobox", { name: "Series" }));
    await user.keyboard("zzz");
    expect(screen.getByText("No matches")).toBeInTheDocument();
    expect(screen.queryByRole("option")).toBeNull();
    await user.keyboard("{Enter}");
    expect(screen.getByText("No matches")).toBeInTheDocument();
  });

  it("clears the search when it closes and reopens", async () => {
    const user = userEvent.setup();
    render(long());
    const trigger = screen.getByRole("combobox", { name: "Series" });
    await user.click(trigger);
    await user.keyboard("12{Escape}");
    expect(trigger).toHaveFocus();
    await user.click(trigger);
    expect(screen.getByRole("combobox", { name: "Search" })).toHaveValue("");
    expect(screen.getAllByRole("option")).toHaveLength(20);
  });

  it("submits name and value with a form, and not when disabled", () => {
    const { container, rerender } = render(
      <form>{short({ name: "fruit", defaultValue: "date" })}</form>,
    );
    const form = container.querySelector("form")!;
    expect(new FormData(form).get("fruit")).toBe("date");
    rerender(<form>{short({ name: "fruit", defaultValue: "date", disabled: true })}</form>);
    expect(new FormData(form).has("fruit")).toBe(false);
    expect(screen.getByRole("combobox")).toBeDisabled();
  });

  it("follows a controlled value", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [v, setV] = useState("apple");
      return (
        <>
          {short({ name: "fruit", value: v, onChange: (e) => setV(e.target.value) })}
          <output>{v}</output>
        </>
      );
    }
    const { container } = render(<Controlled />);
    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: "Date" }));
    expect(container.querySelector("output")).toHaveTextContent("date");
    expect(container.querySelector<HTMLInputElement>("input[name=fruit]")?.value).toBe("date");
  });
});
