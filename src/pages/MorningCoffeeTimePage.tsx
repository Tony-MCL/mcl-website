import React from "react";
import { Link } from "react-router-dom";
import { LINKS } from "../config/links";
import { useI18n } from "../i18n/useI18n";

const assetBase = import.meta.env.BASE_URL || "/";

const MorningCoffeeTimePage: React.FC = () => {
  const { t } = useI18n();

  return (
    <main className="page project-preview-page">
      <section className="project-preview-hero" aria-labelledby="mct-title">
        <img
          className="mosaic-preview-logo"
          src={`${assetBase}morning_coffee_time_logo.png`}
          alt=""
        />
        <h1 id="mct-title">Morning Coffee Time</h1>
        <p className="project-preview-tagline">{t("mctPage.tagline")}</p>
        <p className="project-preview-lead">{t("mctPage.lead")}</p>
        <p><strong>{t("mctPage.free")}</strong></p>
        <a className="primary-button" href={LINKS.mct} target="_blank" rel="noopener noreferrer">
          {t("mctPage.cta")} <span aria-hidden="true">&nbsp;↗</span>
        </a>
      </section>

      <div className="mosaic-principles">
        {["record", "activities", "reports"].map((feature) => (
          <section key={feature}>
            <h2>{t(`mctPage.${feature}Title`)}</h2>
            <p>{t(`mctPage.${feature}Body`)}</p>
          </section>
        ))}
      </div>

      <section className="mosaic-story" aria-labelledby="mct-audience-title">
        <h2 id="mct-audience-title">{t("mctPage.audienceTitle")}</h2>
        <p>{t("mctPage.audienceBody")}</p>
      </section>

      <section className="mosaic-long-term" aria-labelledby="mct-pro-title">
        <h2 id="mct-pro-title">{t("mctPage.proTitle")}</h2>
        <p>{t("mctPage.proBody")}</p>
      </section>

      <section className="mosaic-story" aria-labelledby="mct-web-title">
        <h2 id="mct-web-title">{t("mctPage.webTitle")}</h2>
        <p>{t("mctPage.webBody")}</p>
        <p>
          <a className="primary-button" href={LINKS.mct} target="_blank" rel="noopener noreferrer">
            {t("mctPage.cta")} <span aria-hidden="true">&nbsp;↗</span>
          </a>
        </p>
        <p>{t("mctPage.legal")}</p>
      </section>

      <p className="project-preview-support">
        {t("mctPage.support")} <Link to="/kontakt">{t("header.nav.contact")}</Link>
      </p>
    </main>
  );
};

export default MorningCoffeeTimePage;
