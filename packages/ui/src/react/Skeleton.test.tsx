import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { Skeleton, SkeletonCards, SkeletonForm, SkeletonRows } from "./Skeleton";
import { Spinner } from "./Spinner";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const cases = [
  ["Spinner", <Spinner key="s" label="Loading devices" />],
  ["Skeleton", <Skeleton key="k" label="Loading devices" shape="circle" />],
  ["SkeletonRows", <SkeletonRows key="r" label="Loading devices" rows={3} />],
  ["SkeletonCards", <SkeletonCards key="c" label="Loading devices" cards={2} />],
  ["SkeletonForm", <SkeletonForm key="f" label="Loading devices" fields={2} />],
] as const;

describe.each(cases)("%s", (_name, element) => {
  it("mounts an empty status at once, adds its label after 300ms", () => {
    render(element);
    expect(screen.getByRole("status").textContent).toBe("");
    act(() => vi.advanceTimersByTime(299));
    expect(screen.getByRole("status").textContent).toBe("");
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole("status").textContent).toContain("Loading devices");
    expect(screen.getByText("Loading devices").className).toContain("kc-visually-hidden");
  });

  it("shows nothing if unmounted before the delay", () => {
    const { unmount } = render(element);
    unmount();
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText("Loading devices")).toBeNull();
  });
});

describe("options", () => {
  it("delay={0} shows at once", () => {
    render(<Skeleton label="Loading" delay={0} />);
    expect(screen.getByRole("status")).toBeTruthy();
  });

  it("builds the requested number of rows and cards", () => {
    const rows = render(<SkeletonRows label="Loading" rows={5} delay={0} avatar />);
    expect(rows.container.querySelectorAll(".kc-skeleton-row")).toHaveLength(5);
    expect(rows.container.querySelectorAll(".kc-skeleton--circle")).toHaveLength(5);
    const cards = render(<SkeletonCards label="Loading" cards={2} delay={0} />);
    expect(cards.container.querySelectorAll(".kc-skeleton-card")).toHaveLength(2);
    const form = render(<SkeletonForm label="Loading" fields={4} delay={0} />);
    expect(form.container.querySelectorAll(".kc-skeleton-field")).toHaveLength(4);
    expect(form.container.querySelectorAll(".kc-skeleton-input")).toHaveLength(4);
  });

  it("Spinner can show its label as text", () => {
    render(<Spinner label="Loading" showLabel delay={0} />);
    expect(screen.getByText("Loading").className).not.toContain("kc-visually-hidden");
  });
});
