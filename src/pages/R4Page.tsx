import React from "react";
import { Link } from "react-router-dom";
import { LINKS } from "../config/links";
import { useI18n } from "../i18n/useI18n";

const assetBase = import.meta.env.BASE_URL || "/";

const storeBadges = {
  no: {
    google: `${assetBase}google-play-badge-no.svg`,
    apple: `${assetBase}app-store-badge-no.svg`,
  },
  en: {
    google: `${assetBase}google-play-badge-en.svg`,
    apple: `${assetBase}app-store-badge-en.svg`,
  },
} as const;

const R4Page: React.FC = () => {
  const { t, lang } = useI18n();
  const badges = lang === "en" ? storeBadges.en : storeBadges.no;

  return (
    <main className="page receipt-landing-page">
      <section
        className="receipt-landing-card r4-landing-card"
        aria-labelledby="r4-title"
      >
        <div className="receipt-landing-logo-wrap">
          <img
            className="r4-landing-logo"
            src={`${assetBase}r4-logo.png`}
            alt="R4"
          />
        </div>

        <h1 id="r4-title" >
          R4 – {lang === "en" ? "Save and reuse messages" : "Lagre og gjenbruk meldinger"}
        </h1>
        <p className="r4-landing-tagline">{t("r4.tagline")}</p>
        <p className="receipt-landing-intro">{t("r4.intro")}</p>
        <p className="r4-landing-purpose">{t("r4.purpose")}</p>
        <p className="r4-landing-copy">{t("r4.audience")}</p>
        <p className="r4-landing-promise">{t("r4.promise")}</p>
        <p className="r4-landing-privacy">{t("r4.privacy")}</p>


        <section className="mosaic-story" aria-labelledby="r4-how-title">
          <h2 id="r4-how-title">{lang === "en" ? "How R4 works" : "Slik fungerer R4"}</h2>
          <p>{lang === "en"
            ? "Write and save messages you use often. When you need one again, select it instead of typing it from scratch."
            : "Skriv og lagre meldinger du bruker ofte. Neste gang du trenger en melding, velger du den i stedet for å skrive alt på nytt."}</p>
          <p>{lang === "en"
            ? "On Android, R4 offers a floating overlay for quick access. On iPhone, saved messages are available through a custom keyboard."
            : "På Android gir R4 rask tilgang via en flytende boble. På iPhone finner du de lagrede meldingene via et eget tastatur."}</p>
        </section>

        <section className="mosaic-story" aria-labelledby="r4-library-title">
          <h2 id="r4-library-title">R4 Community Message Library</h2>
          <p>{lang === "en"
            ? "Discover free, reusable message templates for gaming, work and everyday communication. Copy a message or contribute your own."
            : "Finn gratis standardmeldinger til spill, jobb og hverdagen. Kopier en melding eller bidra med dine egne."}</p>
          <Link to="/r4/library" className="status-button" style={{ display: "inline-block" }}>
            {lang === "en" ? "Explore the message library" : "Åpne meldingsbiblioteket"}
          </Link>
        </section>

        <section className="mosaic-story" aria-labelledby="r4-demo-title">
          <h2 id="r4-demo-title">{lang === "en" ? "See R4 in action" : "Se R4 i bruk"}</h2>
          <video
            controls
            playsInline
            preload="metadata"
            aria-label={lang === "en" ? "R4 app demonstration" : "Demonstrasjon av R4-appen"}
            style={{ display: "block", width: "100%", maxWidth: 420, height: "auto", margin: "0 auto", borderRadius: 14 }}
          >
            <source src={`${assetBase}R4-second.mp4`} type="video/mp4" />
            {lang === "en" ? "Your browser does not support video playback." : "Nettleseren din støtter ikke videoavspilling."}
          </video>
        </section>

        <section
          className="receipt-landing-download"
          aria-labelledby="r4-download-title"
        >
          <h2 id="r4-download-title">{t("r4.download.title")}</h2>

          <div className="receipt-store-badges">
            <a
              className="receipt-store-badge-link"
              href={LINKS.r4GooglePlay}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("r4.download.googleAria")}
            >
              <img
                className="receipt-store-badge-image"
                src={badges.google}
                alt={t("r4.download.googleAlt")}
              />
            </a>

            <a
              className="receipt-store-badge-link"
              href={LINKS.r4AppStore}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("r4.download.appleAria")}
            >
              <img
                className="receipt-store-badge-image"
                src={badges.apple}
                alt={t("r4.download.appleAlt")}
              />
            </a>
          </div>
        </section>

        <p className="r4-landing-platform">{t("r4.platform")}</p>
        <p className="product-peerpush-link">
          <a href={LINKS.r4PeerPush} target="_blank" rel="noopener noreferrer">
            {t("r4.peerPush")}
          </a>
        </p>

        <p className="receipt-landing-support">
          <span>{t("r4.support")}</span>
          <a href="mailto:post@morningcoffeelabs.no">
            post@morningcoffeelabs.no
          </a>
        </p>
      </section>
    </main>
  );
};

export default R4Page;
