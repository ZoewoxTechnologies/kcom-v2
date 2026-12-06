import { within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/** Opens a custom select and picks the option with this value, as a user would. */
export async function chooseOption(
  user: Pick<UserEvent, "click">,
  trigger: HTMLElement,
  value: string,
) {
  await user.click(trigger);
  const list = await within(document.body).findByRole("listbox");
  const option = list.querySelector<HTMLElement>(`[data-value="${value}"]`);
  if (!option) throw new Error(`No option with value "${value}"`);
  await user.click(option);
}
