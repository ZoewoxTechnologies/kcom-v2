import type { FormEvent, ReactNode } from "react";
import { ministryNameLines } from "@kcom/brand";

interface AuthCardProps {
  title: string;
  /** Renders the card as a form when given. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /** Skips the browser's own field checks, for forms that show their own errors. */
  noValidate?: boolean;
  children: ReactNode;
}

/** The centered, logo-topped card shared by the signed-out pages. */
export function AuthCard({ title, onSubmit, noValidate, children }: AuthCardProps) {
  const head = (
    <div className="kc-admin-signin__head">
      <img src="/logo.png" alt="" width="64" height="64" />
      <span className="kc-admin-signin__org">
        {ministryNameLines[0]}
        <br />
        {ministryNameLines[1]}
      </span>
      <h1>{title}</h1>
    </div>
  );
  return (
    <div className="kc-admin-signin">
      {onSubmit ? (
        <form className="kc-admin-signin__card" onSubmit={onSubmit} noValidate={noValidate}>
          {head}
          {children}
        </form>
      ) : (
        <section className="kc-admin-signin__card">
          {head}
          {children}
        </section>
      )}
    </div>
  );
}
