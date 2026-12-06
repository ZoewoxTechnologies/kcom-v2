import { Skeleton, SkeletonCards, SkeletonRows, Spinner } from "@kcom/ui";

/** Loading indicators. Each one waits 300ms before showing; the demo uses delay={0} so they show at once. */
export function LoadingDemo() {
  return (
    <section>
      <h2>Loading</h2>
      <h3>Spinner (small inline areas)</h3>
      <Spinner label="Loading devices" showLabel delay={0} />
      <h3>Skeleton shapes</h3>
      <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
        <Skeleton label="Loading avatar" shape="circle" delay={0} />
        <Skeleton label="Loading title" shape="line" width="12rem" delay={0} />
        <Skeleton label="Loading image" shape="block" width="10rem" height="4rem" delay={0} />
      </div>
      <h3>SkeletonRows (lists and tables)</h3>
      <SkeletonRows label="Loading capsules" rows={4} avatar delay={0} />
      <h3>SkeletonCards (card grids)</h3>
      <SkeletonCards label="Loading posts" cards={3} delay={0} />
    </section>
  );
}
