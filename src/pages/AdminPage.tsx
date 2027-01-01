import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "./AdminPage.css";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { auth } from "../firebase";
import { listenToSiteAnalytics, listenToArchivedPeriods, resetSiteAnalyticsPeriod, TRACKED_PAGES, type ArchivedPeriod, type PageAnalytics } from "../lib/siteAnalytics";
import {
  listenToHusketAnalytics,
  listenToKvittekAnalytics,
  listenToQrAnalytics,
  type AnalyticsData,
} from "../lib/kvittekAnalytics";

const ADMIN_EMAIL = "morningcoffeelabs@gmail.com";

const emptyAnalytics: AnalyticsData = {
  landingViews: 0,
  googlePlayClicks: 0,
  appStoreClicks: 0,
  downloadClicks: 0,
};

const cardStyle: React.CSSProperties = {
  border: "1px solid var(--mcl-border)",
  borderRadius: 18,
  padding: "1rem",
  background: "var(--mcl-surface)",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "0.75rem 0.9rem",
  borderRadius: 10,
  border: "1px solid var(--mcl-border)",
  background: "var(--mcl-bg)",
  color: "inherit",
  font: "inherit",
};

function numberValue(value: unknown): number {
  return typeof value === "number" ? value : 0;
}

function formatTimestamp(value: unknown): string {
  if (!value || typeof value !== "object") return "Ikke registrert ennå";

  const maybeTimestamp = value as { toDate?: () => Date };

  if (typeof maybeTimestamp.toDate !== "function") {
    return "Ikke registrert ennå";
  }

  return new Intl.DateTimeFormat("no-NO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(maybeTimestamp.toDate());
}

function StatCard(props: {
  title: string;
  value: number | string;
  description?: string;
}) {
  return (
    <div style={cardStyle}>
      <p style={{ margin: "0 0 0.45rem", opacity: 0.72 }}>{props.title}</p>
      <strong style={{ display: "block", fontSize: "2rem", lineHeight: 1.1 }}>
        {props.value}
      </strong>
      {props.description ? (
        <p style={{ margin: "0.55rem 0 0", opacity: 0.72 }}>{props.description}</p>
      ) : null}
    </div>
  );
}

function AnalyticsSection(props: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section style={{ ...cardStyle, marginBottom: "1rem" }}>
      <h2 style={{ marginTop: 0 }}>{props.title}</h2>
      <p style={{ marginTop: "-0.35rem", opacity: 0.72 }}>{props.description}</p>
      {props.children}
    </section>
  );
}

const AdminPage: React.FC<{ archive?: boolean }> = ({ archive = false }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  
  const [siteStats, setSiteStats] = useState<Record<string, PageAnalytics>>({});
  const [history, setHistory] = useState<{ pageId: string; periods: ArchivedPeriod[]; error?: string } | null>(null);
  const [resetError, setResetError] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetPageId, setResetPageId] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState("");
  const [selectedPage, setSelectedPage] = useState<string>("mosaic-me");

  useEffect(() => {
    if (!user || user.email !== ADMIN_EMAIL) return;
    return (() => {
      const unsubscribers = TRACKED_PAGES.map((page) =>
        listenToSiteAnalytics(page.id, (data) => setSiteStats((current) => ({ ...current, [page.id]: data })))
      );
      return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
    })();
  }, [user]);

  useEffect(() => {
    setHistory(null);
    if (!archive || !user || user.email !== ADMIN_EMAIL) return;
    return listenToArchivedPeriods(
      selectedPage,
      (periods) => setHistory({ pageId: selectedPage, periods }),
      () => setHistory({ pageId: selectedPage, periods: [], error: "Kunne ikke hente arkivet. Kontroller nettforbindelsen og administratorrettighetene." }),
    );
  }, [archive, user, selectedPage]);

  const selectedHistory = history?.pageId === selectedPage ? history : null;

  const handlePeriodReset = async (pageId: string) => {
    if (resetBusy) return;
    const label = TRACKED_PAGES.find((page) => page.id === pageId)?.label ?? pageId;
    if (!window.confirm(`Nullstille gjeldende periode for ${label}? Totaltallene beholdes, og perioden arkiveres.`)) return;
    setResetBusy(true);
    setResetPageId(pageId);
    setResetError("");
    setResetSuccess("");
    try {
      await resetSiteAnalyticsPeriod(pageId);
      setResetSuccess(`Perioden for ${label} er nullstilt.`);
    } catch {
      setResetError(`Nullstilling feilet for ${label}. Kontroller Firestore-regler og administratorrettigheter.`);
    } finally {
      setResetBusy(false);
      setResetPageId(null);
    }
  };

  const handleResetAllPeriods = async () => {
    if (resetBusy) return;
    if (!window.confirm(`Nullstille gjeldende periode for alle ${TRACKED_PAGES.length} sider? Totaltallene beholdes, og periodene arkiveres.`)) return;
    setResetBusy(true);
    setResetPageId(null);
    setResetError("");
    setResetSuccess("");
    const failedPages: string[] = [];
    try {
      // Sequential transactions avoid overlapping writes and preserve existing archives.
      for (const page of TRACKED_PAGES) {
        try {
          await resetSiteAnalyticsPeriod(page.id);
        } catch (error) {
          console.error(`Analytics reset failed for ${page.label}`, error);
          failedPages.push(page.label);
        }
      }
      if (failedPages.length) {
        setResetError(`Kunne ikke nullstille: ${failedPages.join(", ")}. Øvrige sider ble nullstilt.`);
      } else {
        setResetSuccess("Alle periodene er nullstilt. Totaltallene er beholdt.");
      }
    } finally {
      setResetBusy(false);
    }
  };

  const [kvittek, setKvittek] = useState<AnalyticsData>(emptyAnalytics);
  const [qr, setQr] = useState<AnalyticsData>(emptyAnalytics);
  const [husket, setHusket] = useState<AnalyticsData>(emptyAnalytics);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthChecked(true);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!archive || !user || user.email !== ADMIN_EMAIL) return;

    const unsubKvittek = listenToKvittekAnalytics(setKvittek);
    const unsubQr = listenToQrAnalytics(setQr);
    const unsubHusket = listenToHusketAnalytics(setHusket);

    return () => {
      unsubKvittek();
      unsubQr();
      unsubHusket();
    };
  }, [archive, user]);

  const kvittekStoreClicks =
    numberValue(kvittek.googlePlayClicks) + numberValue(kvittek.appStoreClicks);

  const kvittekStoreClickRate = useMemo(() => {
    const views = numberValue(kvittek.landingViews);
    if (!views) return "0 %";
    return `${Math.round((kvittekStoreClicks / views) * 100)} %`;
  }, [kvittek.landingViews, kvittekStoreClicks]);

  const qrDownloadRate = useMemo(() => {
    const views = numberValue(qr.landingViews);
    const downloads = numberValue(qr.downloadClicks);
    if (!views) return "0 %";
    return `${Math.round((downloads / views) * 100)} %`;
  }, [qr.landingViews, qr.downloadClicks]);

  const husketClickRate = useMemo(() => {
    const views = numberValue(husket.landingViews);
    const clicks = numberValue(husket.googlePlayClicks);
    if (!views) return "0 %";
    return `${Math.round((clicks / views) * 100)} %`;
  }, [husket.landingViews, husket.googlePlayClicks]);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginError("");

    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword("");
    } catch {
      setLoginError("Innlogging feilet. Sjekk e-post og passord.");
    }
  };

  if (!authChecked) {
    return (
      <main className="page mcl-admin">
        <section style={cardStyle}>
          <h1 style={{ marginTop: 0 }}>Admin</h1>
          <p>Laster innlogging...</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="page mcl-admin" style={{ maxWidth: 560 }}>
        <section style={cardStyle}>
          <h1 style={{ marginTop: 0 }}>Admin</h1>
          <p style={{ opacity: 0.76 }}>
            Logg inn for å administrere MCL-nettsiden og se statistikk.
          </p>

          <form onSubmit={handleLogin} style={{ display: "grid", gap: "0.9rem" }}>
            <label>
              <span style={{ display: "block", marginBottom: "0.35rem" }}>E-post</span>
              <input
                style={inputStyle}
                type="email"
                value={email}
                autoComplete="email"
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>

            <label>
              <span style={{ display: "block", marginBottom: "0.35rem" }}>Passord</span>
              <input
                style={inputStyle}
                type="password"
                value={password}
                autoComplete="current-password"
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>

            {loginError ? (
              <p className="admin-error" style={{ margin: 0 }}>{loginError}</p>
            ) : null}

            <button type="submit" className="primary-button admin-action admin-action-primary">
              Logg inn
            </button>
          </form>
        </section>
      </main>
    );
  }

  if (user.email !== ADMIN_EMAIL) {
    return (
      <main className="page mcl-admin">
        <section style={cardStyle}>
          <h1 style={{ marginTop: 0 }}>Ingen tilgang</h1>
          <p>Denne brukeren har ikke tilgang til adminpanelet.</p>
          <button type="button" className="admin-action" onClick={() => signOut(auth)}>
            Logg ut
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="page mcl-admin" style={{ maxWidth: 1100 }}>
      <section style={{ ...cardStyle, marginBottom: "1rem" }}>
        <div className="admin-heading">
          <div>
            <h1 style={{ margin: 0 }}>{archive ? "Statistikkarkiv" : "Morning Coffee Labs – Admin"}</h1>
            <p style={{ margin: "0.4rem 0 0", opacity: 0.72 }}>
              {archive ? "Avsluttede perioder og tidligere statistikk." : "Administrasjon og statistikk for MCL-produktene."}
            </p>
          </div>
          <div className="admin-actions">
            {archive ? (
              <Link className="admin-action" to="/admin">← Tilbake til admin</Link>
            ) : (
              <Link className="primary-button admin-action admin-action-primary" to="/admin/arkiv">Statistikkarkiv →</Link>
            )}
            <button type="button" className="admin-action" onClick={() => signOut(auth)}>
              Logg ut
            </button>
          </div>
        </div>
      </section>

      {!archive ? <>
      <section style={{ ...cardStyle, marginBottom: "1rem" }}>
        <h2 style={{ marginTop: 0 }}>Morning Coffee Time – Kundeadministrasjon</h2>
        <p>Administrer bedriftskunder, fakturaforespørsler og lisenser. Krever MCL-administratortilgang i MCT.</p>
        <a className="primary-button admin-action admin-action-primary" href="https://mct.morningcoffeelabs.no/?mcl-admin=1">Åpne kundeadministrasjon</a>
      </section>

      <section style={{ ...cardStyle, marginBottom: "1rem" }}>
        <h2 style={{ marginTop: 0 }}>R4 Community Message Library</h2>
        <p>Godkjenn brukerbidrag, publiser egne meldinger og administrer meldinger, mapper og signaturer.</p>
        <Link className="primary-button admin-action admin-action-primary" to="/r4/library?manage=1">Åpne moderatorgrensesnitt</Link>
      </section>

      <section style={{ ...cardStyle, marginBottom: "1rem" }}>
        <h2 style={{ marginTop: 0 }}>Morning Coffee Challenge – Workshop</h2>
        <p>Test alle utfordringene uten å påvirke offentlig statistikk eller topplister.</p>
        <a className="primary-button admin-action admin-action-primary" href="https://morningcoffeelabs.no/breakroom/?workshop=1">Åpne Workshop</a>
      </section>

      <AnalyticsSection
        title="Alle sider"
        description="Sidevisninger og butikk-klikk for gjeldende periode og totalt. Avsluttede perioder lagres automatisk i statistikkarkivet ved nullstilling."
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "1rem",
            marginBottom: "1.5rem",
          }}
        >
          <div style={cardStyle}>
            <p style={{ margin: "0 0 0.45rem", opacity: 0.72 }}>Sidevisninger – periode</p>
            <strong style={{ display: "block", fontSize: "2rem", lineHeight: 1.1 }}>
              {TRACKED_PAGES.reduce((sum, page) => sum + (siteStats[page.id]?.period.views ?? 0), 0)}
            </strong>
            <button
              type="button"
              className="admin-action admin-action-reset"
              style={{ marginTop: "1rem" }}
              disabled={resetBusy}
              onClick={handleResetAllPeriods}
            >
              {resetBusy && resetPageId === null ? "Nullstiller alle..." : "Nullstill alle perioder"}
            </button>
          </div>
          <StatCard
            title="Sidevisninger – totalt"
            value={TRACKED_PAGES.reduce((sum, page) => sum + (siteStats[page.id]?.total.views ?? 0), 0)}
          />
        </div>

        <div className="admin-table-scroll">
          <table className="admin-stats-table">
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: 8 }}>Side</th>
                <th>Periode</th>
                <th>Totalt</th>
                <th>Butikk-klikk periode</th>
                <th>Butikk-klikk totalt</th>
                <th style={{ padding: 8 }}>Nullstilling</th>
              </tr>
            </thead>
            <tbody>
              {TRACKED_PAGES.map((page) => {
                const data = siteStats[page.id];
                const p = data?.period;
                const t = data?.total;
                return (
                  <tr key={page.id} style={{ borderTop: "1px solid var(--mcl-border)" }}>
                    <td style={{ padding: 8, textAlign: "left" }}>{page.label}</td>
                    <td>{p?.views ?? 0}</td>
                    <td>{t?.views ?? 0}</td>
                    <td>{(p?.googlePlay ?? 0) + (p?.appStore ?? 0)}</td>
                    <td>{(t?.googlePlay ?? 0) + (t?.appStore ?? 0)}</td>
                    <td style={{ padding: 8 }}>
                      <button
                        type="button"
                        className="admin-action admin-action-reset admin-action-compact"
                        disabled={resetBusy}
                        onClick={() => void handlePeriodReset(page.id)}
                        aria-label={`Nullstill periode for ${page.label}`}
                        style={{ whiteSpace: "nowrap" }}
                      >
                        {resetBusy && resetPageId === page.id ? "Nullstiller..." : "Nullstill"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {resetError && <p role="alert" className="admin-error" style={{ marginBottom: 0 }}>{resetError}</p>}
        {resetSuccess && <p role="status" style={{ marginBottom: 0 }}>{resetSuccess}</p>}
      </AnalyticsSection>
      </> : <>
      <AnalyticsSection
        title="Avsluttede perioder"
        description="Velg en side for å se registrerte detaljer og hele periodehistorikken, nyeste først."
      >
        <div style={{ display: "grid", gap: 12 }}>
          <label htmlFor="admin-archive-page" style={{ fontWeight: 650 }}>Velg side</label>
          <select
            id="admin-archive-page"
            className="admin-analytics-select"
            style={inputStyle}
            value={selectedPage}
            onChange={(event) => setSelectedPage(event.target.value)}
            aria-label="Velg side for detaljer og periodehistorikk"
          >
            {TRACKED_PAGES.map((page) => (
              <option key={page.id} value={page.id}>{page.label}</option>
            ))}
          </select>
          <p style={{ margin: 0 }}>Siste nullstilling: {formatTimestamp(siteStats[selectedPage]?.resetAt)}</p>
          <p style={{ margin: 0 }}>Siste registrering: {formatTimestamp(siteStats[selectedPage]?.lastEventAt)}</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            {(["views", "googlePlay", "appStore"] as const).map((metric) => (
              <div key={metric} style={cardStyle}>
                <strong>{metric === "views" ? "Sidevisninger" : metric === "googlePlay" ? "Google Play" : "App Store"}</strong>
                <p style={{ margin: "0.5rem 0" }}>Periode: {siteStats[selectedPage]?.period[metric] ?? 0}</p>
                <p style={{ margin: 0 }}>Totalt: {siteStats[selectedPage]?.total[metric] ?? 0}</p>
              </div>
            ))}
          </div>
          <h3 style={{ margin: "0.5rem 0 0" }}>Tidligere perioder</h3>
          {!selectedHistory ? (
            <p role="status" style={{ margin: 0 }}>Henter arkiverte perioder …</p>
          ) : selectedHistory.error ? (
            <p role="alert" className="admin-error">{selectedHistory.error}</p>
          ) : selectedHistory.periods.length === 0 ? (
            <p style={{ margin: 0, opacity: 0.7 }}>Ingen avsluttede perioder ennå.</p>
          ) : (
            <>
              <p style={{ margin: 0, opacity: 0.72 }}>Antall arkiverte perioder: {selectedHistory.periods.length}</p>
              <div className="admin-table-scroll">
                <table className="admin-stats-table admin-archive-table">
                  <thead>
                    <tr>
                      <th scope="col">Fra</th>
                      <th scope="col">Til</th>
                      <th scope="col">Visninger</th>
                      <th scope="col">Google Play</th>
                      <th scope="col">App Store</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedHistory.periods.map((period) => (
                      <tr key={period.id}>
                        <td>{formatTimestamp(period.startedAt)}</td>
                        <td>{formatTimestamp(period.endedAt)}</td>
                        <td>{period.counts.views ?? 0}</td>
                        <td>{period.counts.googlePlay ?? 0}</td>
                        <td>{period.counts.appStore ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </AnalyticsSection>

      <h2 className="admin-legacy-heading">Statistikk fra tidligere målesystem</h2>
      <p className="admin-legacy-note">De opprinnelige målingene beholdes separat fra dagens sidevisningsstatistikk.</p>
      <details style={{...cardStyle,marginBottom:"1rem"}}><summary className="admin-archive-summary">Tidligere statistikk – Kvittek</summary><div style={{marginTop:"1rem"}}><AnalyticsSection
        title="Kvittek"
        description="Landingssiden /receipts og klikk videre til appbutikkene."
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "1rem",
            marginBottom: "1rem",
          }}
        >
          <StatCard title="Landingsside åpnet" value={numberValue(kvittek.landingViews)} />
          <StatCard title="Google Play-klikk" value={numberValue(kvittek.googlePlayClicks)} />
          <StatCard title="App Store-klikk" value={numberValue(kvittek.appStoreClicks)} />
          <StatCard
            title="Videre til butikk"
            value={kvittekStoreClickRate}
            description={`${kvittekStoreClicks} butikk-klikk totalt.`}
          />
        </div>

        <div style={{ display: "grid", gap: "0.65rem" }}>
          <p style={{ margin: 0 }}>
            <strong>Siste landingsside-visning:</strong>{" "}
            {formatTimestamp(kvittek.lastLandingViewAt)}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Siste Google Play-klikk:</strong>{" "}
            {formatTimestamp(kvittek.lastGooglePlayClickAt)}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Siste App Store-klikk:</strong>{" "}
            {formatTimestamp(kvittek.lastAppStoreClickAt)}
          </p>
        </div>
      </AnalyticsSection></div></details>

      <details style={{...cardStyle,marginBottom:"1rem"}}><summary className="admin-archive-summary">Tidligere statistikk – QR-generator</summary><div style={{marginTop:"1rem"}}><AnalyticsSection
        title="QR-generator"
        description="Besøk på QR-generatoren og klikk på Last ned-knappen."
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "1rem",
            marginBottom: "1rem",
          }}
        >
          <StatCard title="Side åpnet" value={numberValue(qr.landingViews)} />
          <StatCard title="Nedlastinger" value={numberValue(qr.downloadClicks)} />
          <StatCard title="Nedlastingsrate" value={qrDownloadRate} />
        </div>

        <div style={{ display: "grid", gap: "0.65rem" }}>
          <p style={{ margin: 0 }}>
            <strong>Siste sidevisning:</strong> {formatTimestamp(qr.lastLandingViewAt)}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Siste nedlasting:</strong> {formatTimestamp(qr.lastDownloadClickAt)}
          </p>
        </div>
      </AnalyticsSection></div></details>

      <details style={{...cardStyle,marginBottom:"1rem"}}><summary className="admin-archive-summary">Tidligere statistikk – Husk’et</summary><div style={{marginTop:"1rem"}}><AnalyticsSection
        title="Husk’et"
        description="Besøk på Husk’et-siden og klikk videre til Google Play."
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "1rem",
            marginBottom: "1rem",
          }}
        >
          <StatCard title="Side åpnet" value={numberValue(husket.landingViews)} />
          <StatCard title="Google Play-klikk" value={numberValue(husket.googlePlayClicks)} />
          <StatCard title="Videre til butikk" value={husketClickRate} />
        </div>

        <div style={{ display: "grid", gap: "0.65rem" }}>
          <p style={{ margin: 0 }}>
            <strong>Siste sidevisning:</strong> {formatTimestamp(husket.lastLandingViewAt)}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Siste Google Play-klikk:</strong>{" "}
            {formatTimestamp(husket.lastGooglePlayClickAt)}
          </p>
        </div>
      </AnalyticsSection></div></details>
      </>}
    </main>
  );
};

export default AdminPage;
