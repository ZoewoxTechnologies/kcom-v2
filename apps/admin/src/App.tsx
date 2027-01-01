import type { ReactElement } from "react";
import { Navigate, Route, Routes } from "react-router";
import { MotionConfig } from "motion/react";
import { ToastProvider } from "@kcom/ui";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAuth, RequirePermission, RequireSignedOut } from "./auth/guards";
import { navItems } from "./shell/nav";
import { Shell } from "./shell/Shell";
import { DashboardPage } from "./pages/DashboardPage";
import { BooksPage } from "./books/BooksPage";
import { EventsPage } from "./events/EventsPage";
import { DonationsRoutes } from "./donations/DonationsRoutes";
import { SubscribersPage } from "./subscribers/SubscribersPage";
import { InboxPage } from "./inbox/InboxPage";
import { SettingsPage } from "./settings/SettingsPage";
import { SitePagesPage } from "./site-pages/SitePagesPage";
import { DemoPage } from "./pages/DemoPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { BlogEditorPage } from "./blog/BlogEditorPage";
import { BlogPage } from "./blog/BlogPage";
import { CapsuleEditorPage } from "./capsules/CapsuleEditorPage";
import { CapsulesPage } from "./capsules/CapsulesPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { ProfilePage } from "./profile/ProfilePage";
import { UsersPage } from "./users/UsersPage";
import { SignInPage } from "./pages/SignInPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";

// Capsules and Blog have their own pages below.
const BUILT = new Set(["/", "/capsules", "/blog"]);
const sections = navItems.filter((item) => !BUILT.has(item.path));

/** Pages built so far, by nav path. Sections not listed show the placeholder. */
const pages: Partial<Record<string, ReactElement>> = {
  "/books": <BooksPage />,
  "/events": <EventsPage />,
  "/inbox": <InboxPage />,
  "/users": <UsersPage />,
  "/subscribers": <SubscribersPage />,
  "/donations": <DonationsRoutes />,
  "/settings": <SettingsPage />,
  "/pages": <SitePagesPage />,
};

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AuthProvider>
          <Routes>
            {/* Sign-in sends a signed-in user on by itself, to the page they asked for.
                Reset-password stays open: it comes from an emailed reset or invite link. */}
            <Route element={<RequireSignedOut />}>
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            </Route>
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/sign-in" element={<SignInPage />} />
            {import.meta.env.DEV && <Route path="/demo" element={<DemoPage />} />}
            <Route element={<RequireAuth />}>
              <Route element={<Shell />}>
                <Route index element={<DashboardPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route element={<RequirePermission permission="content:read" />}>
                  <Route path="capsules" element={<CapsulesPage />} />
                  <Route path="capsules/new" element={<CapsuleEditorPage isNew />} />
                  <Route path="capsules/:id" element={<CapsuleEditorPage />} />
                  <Route
                    path="calendar"
                    element={<Navigate to="/capsules?view=calendar" replace />}
                  />
                  <Route path="homepage/*" element={<Navigate to="/pages/homepage" replace />} />
                  <Route path="blog" element={<BlogPage />} />
                  <Route path="blog/new" element={<BlogEditorPage isNew />} />
                  <Route path="blog/:id" element={<BlogEditorPage />} />
                </Route>
                {sections.map((item) => (
                  <Route
                    key={item.path}
                    element={<RequirePermission permission={item.permission} />}
                  >
                    <Route
                      path={`${item.path}/*`}
                      element={pages[item.path] ?? <PlaceholderPage title={item.label} />}
                    />
                  </Route>
                ))}
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MotionConfig>
  );
}
