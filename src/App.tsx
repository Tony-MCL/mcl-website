import React from "react";
import ScrollToTop from "./ScrollToTop";
import { useEffect, useLayoutEffect } from "react";
import { pageIdForPath, trackSiteEvent } from "./lib/siteAnalytics";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";

import Header from "./components/Header";
import Footer from "./components/Footer";
import Seo from "./components/Seo";

import HomePage from "./pages/HomePage";
import AboutPage from "./pages/AboutPage";
import ContactPage from "./pages/ContactPage";
import IdeaBankPage from "./pages/IdeaBankPage";
import ProgressPage from "./pages/ProgressPage";
import QrGeneratorPage from "./pages/QrGeneratorPage";
import AdminPage from "./pages/AdminPage";

import KjopsvilkarPage from "./pages/KjopsvilkarPage";
import BrukervilkarPage from "./pages/BrukervilkarPage";
import PersonvernPage from "./pages/PersonvernPage";
import RefusjonPage from "./pages/RefusjonPage";

import HusketPage from "./pages/HusketPage";
import FindBackPage from "./pages/FindBackPage";
import FuryOPage from "./pages/FuryOPage";
import R4Page from "./pages/R4Page";
import R4LibraryPage from "./pages/R4LibraryPage";
import MosaicMePage from "./pages/MosaicMePage";
import MorningCoffeeTimePage from "./pages/MorningCoffeeTimePage";
import BopGamePage from "./pages/BopGamePage";
import MineOppdragPage from "./pages/MineOppdragPage";
import DojoiePage from "./pages/DojoiePage";
import GemsIFoundPage from "./pages/GemsIFoundPage";
import ElKraftTorgetPage from "./pages/ElKraftTorgetPage";
import ElKraftTorgetLegalPage from "./pages/ElKraftTorgetLegalPage";
import ElKraftTorgetDeleteAccountPage from "./pages/ElKraftTorgetDeleteAccountPage";
import ReceiptPage from "./pages/ReceiptPage";
import ReceiptLandingPage from "./pages/ReceiptLandingPage";
import HusketKjopsvilkarPage from "./pages/HusketKjopsvilkarPage";
import HusketBrukervilkarPage from "./pages/HusketBrukervilkarPage";
import HusketPersonvernPage from "./pages/HusketPersonvernPage";
import HusketRefusjonPage from "./pages/HusketRefusjonPage";
import KvittekKjopsvilkarPage from "./pages/KvittekKjopsvilkarPage";
import KvittekBrukervilkarPage from "./pages/KvittekBrukervilkarPage";
import KvittekPersonvernPage from "./pages/KvittekPersonvernPage";
import KvittekRefusjonPage from "./pages/KvittekRefusjonPage";
import ReceiptDeleteAccountPage from "./pages/ReceiptDeleteAccountPage";
import FindBackPrivacyPage from "./pages/FindBackPrivacyPage";
import FindBackTermsPage from "./pages/FindBackTermsPage";
import FuryOPrivacyPage from "./pages/FuryOPrivacyPage";
import FuryOTermsPage from "./pages/FuryOTermsPage";
import R4PrivacyPage from "./pages/R4PrivacyPage";
import R4TermsPage from "./pages/R4TermsPage";
import MosaicMePrivacyPage from "./pages/MosaicMePrivacyPage";
import MosaicMeTermsPage from "./pages/MosaicMeTermsPage";

const AppShell: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    const id = pageIdForPath(location.pathname);
    if (id) void trackSiteEvent(id, "views").catch((error) => console.warn("Analytics view tracking failed", error));
  }, [location.pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const id = pageIdForPath(window.location.pathname);
      if (!id) return;
      const url = new URL(anchor.href);
      const metric = url.hostname === "play.google.com" ? "googlePlay" : url.hostname === "apps.apple.com" ? "appStore" : null;
      if (metric) void trackSiteEvent(id, metric).catch((error) => console.warn("Analytics click tracking failed", error));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const embeddedContribution = location.pathname === "/r4/library" &&
    new URLSearchParams(location.search).get("app") === "contribute" &&
    new URLSearchParams(location.search).get("manage") !== "1";

  // The normal site's Header owns its theme preference; the embedded form has
  // no Header. Use the app's explicit device theme (or the browser media
  // preference for a direct embedded-page visit), without touching saved site preferences.
  useLayoutEffect(() => {
    if (!embeddedContribution) return;
    const root = document.documentElement;
    const previousTheme = root.getAttribute("data-theme");
    const previousColorScheme = root.style.colorScheme;
    const requested = new URLSearchParams(location.search).get("theme");
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const theme = requested === "dark" || requested === "light"
        ? requested
        : media.matches ? "dark" : "light";
      if (theme === "dark") root.setAttribute("data-theme", "dark");
      else root.removeAttribute("data-theme");
      root.style.colorScheme = theme;
    };
    apply();
    media.addEventListener("change", apply);
    return () => {
      media.removeEventListener("change", apply);
      if (previousTheme === null) root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", previousTheme);
      root.style.colorScheme = previousColorScheme;
    };
  }, [embeddedContribution, location.search]);

  const isCleanProductRoute =
    location.pathname === "/husket" ||
    location.pathname.startsWith("/husket/") ||
    location.pathname === "/findback" ||
    location.pathname === "/fury-o" ||
    location.pathname === "/r4" ||
    location.pathname === "/mosaic-me" ||
    location.pathname === "/mct" ||
    location.pathname === "/bop" ||
    location.pathname === "/mine-oppdrag" ||
    location.pathname === "/dojoie" ||
    location.pathname === "/gems-i-found" ||
    location.pathname === "/elkrafttorget" ||
    location.pathname === "/receipts" ||
    location.pathname.startsWith("/receipts/") ||
    location.pathname === "/kvittek";

  return (
    <div className="app-shell">
      <Seo />
      <ScrollToTop />

      {!embeddedContribution && <Header />}

      <div className="app-content">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/om" element={<AboutPage />} />
          <Route path="/kontakt" element={<ContactPage />} />
          <Route path="/idebank" element={<IdeaBankPage />} />
          <Route path="/admin" element={<AdminPage key="dashboard" />} />
          <Route path="/admin/arkiv" element={<AdminPage key="archive" archive />} />

          <Route path="/qr-generator" element={<QrGeneratorPage />} />

          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/husket" element={<HusketPage />} />
          <Route path="/findback" element={<FindBackPage />} />
          <Route path="/fury-o" element={<FuryOPage />} />
          <Route path="/r4" element={<R4Page />} />
          <Route path="/r4/library/*" element={<R4LibraryPage />} />
          <Route path="/mosaic-me" element={<MosaicMePage />} />
          <Route path="/mct" element={<MorningCoffeeTimePage />} />
          <Route path="/bop" element={<BopGamePage />} />
          <Route path="/mine-oppdrag" element={<MineOppdragPage />} />
          <Route path="/dojoie" element={<DojoiePage />} />
          <Route path="/gems-i-found" element={<GemsIFoundPage />} />
          <Route path="/elkrafttorget" element={<ElKraftTorgetPage />} />
          <Route path="/elkrafttorget/personvern" element={<ElKraftTorgetLegalPage kind="privacy" />} />
          <Route path="/elkrafttorget/brukervilkar" element={<ElKraftTorgetLegalPage kind="terms" />} />
          <Route path="/elkrafttorget/slett-konto" element={<ElKraftTorgetDeleteAccountPage />} />
          <Route path="/kvittek" element={<ReceiptPage />} />
          <Route path="/receipts" element={<ReceiptLandingPage />} />

          <Route path="/kjopsvilkar" element={<KjopsvilkarPage />} />
          <Route path="/brukervilkar" element={<BrukervilkarPage />} />
          <Route path="/personvern" element={<PersonvernPage />} />
          <Route path="/refusjon" element={<RefusjonPage />} />

          <Route path="/husket/kjopsvilkar" element={<HusketKjopsvilkarPage />} />
          <Route path="/husket/brukervilkar" element={<HusketBrukervilkarPage />} />
          <Route path="/husket/personvern" element={<HusketPersonvernPage />} />
          <Route path="/husket/refusjon" element={<HusketRefusjonPage />} />

          <Route path="/receipts/kjopsvilkar" element={<KvittekKjopsvilkarPage />} />
          <Route path="/receipts/brukervilkar" element={<KvittekBrukervilkarPage />} />
          <Route path="/receipts/personvern" element={<KvittekPersonvernPage />} />
          <Route path="/receipts/refusjon" element={<KvittekRefusjonPage />} />
          <Route path="/receipts/delete-account" element={<ReceiptDeleteAccountPage />} />

          <Route path="/findback-privacy" element={<FindBackPrivacyPage />} />
          <Route path="/findback-terms" element={<FindBackTermsPage />} />

          <Route path="/fury-o/privacy" element={<FuryOPrivacyPage />} />
          <Route path="/fury-o/terms" element={<FuryOTermsPage />} />

          <Route path="/r4/privacy" element={<R4PrivacyPage />} />
          <Route path="/r4/terms" element={<R4TermsPage />} />

          <Route path="/mosaic-me/privacy" element={<MosaicMePrivacyPage />} />
          <Route path="/mosaic-me/terms" element={<MosaicMeTermsPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>

      {!embeddedContribution && <Footer />}
    </div>
  );
};

const App: React.FC = () => {
  return <AppShell />;
};

export default App;
