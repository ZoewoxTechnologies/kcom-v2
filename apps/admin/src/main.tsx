import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@kcom/ui/tokens.css";
import "@kcom/ui/button.css";
import "@kcom/ui/loading.css";
import "@kcom/ui/a11y.css";
import "@kcom/ui/external-link.css";
import "@kcom/ui/avatar.css";
import "@kcom/ui/badge.css";
import "@kcom/ui/banner.css";
import "@kcom/ui/toast.css";
import "@kcom/ui/data-table.css";
import "@kcom/ui/pagination.css";
import "@kcom/ui/compact-list.css";
import "@kcom/ui/dialog.css";
import "@kcom/ui/menu.css";
import "@kcom/ui/tooltip.css";
import "@kcom/ui/segmented-control.css";
import "@kcom/ui/switch.css";
import "@kcom/ui/bulk-bar.css";
import "@kcom/ui/description-list.css";
import "@kcom/ui/forms.css";
import "@kcom/ui/datetime-picker.css";
import "./shell/shell.css";
import "./editor/editor.css";
import "./events/events.css";
import "./books/books.css";
import "./capsules/capsules.css";
import "./capsules/capsule-editor.css";
import "./blog/blog.css";
import "./dashboard/dashboard.css";
import "./inbox/inbox.css";
import "./users/users.css";
import "./subscribers/subscribers.css";
import "./donations/donations.css";
import "./settings/settings.css";
import "./homepage/homepage.css";
import "./site-pages/site-pages.css";
import { createBrowserRouter, RouterProvider } from "react-router";
import { App } from "./App";
import { initSentry } from "./sentry";

initSentry();

// A data router, so editors can block navigation while they have unsaved changes.
const router = createBrowserRouter([{ path: "*", element: <App /> }]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
