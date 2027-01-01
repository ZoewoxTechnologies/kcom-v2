import { Route, Routes } from "react-router";
import { DonationDetailPage } from "./DonationDetailPage";
import { DonationsPage } from "./DonationsPage";

/** The Donations section: the list, and one donation by id. */
export const DonationsRoutes = () => (
  <Routes>
    <Route index element={<DonationsPage />} />
    <Route path=":id" element={<DonationDetailPage />} />
  </Routes>
);
