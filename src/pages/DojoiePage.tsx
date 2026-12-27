import React from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n/useI18n";

const assetBase = import.meta.env.BASE_URL || "/";

const DojoiePage: React.FC = () => {
  const { t, lang } = useI18n();
  const legalLanguage = lang === "no" ? "norsk" : "english";

  return (
    <main className="page project-preview-page dojoie-page">
      <section className="project-preview-hero" aria-labelledby="dojoie-title">
        <h1 id="dojoie-title" className="receipt-landing-visually-hidden">Dojoie</h1>
        <img
          className="mosaic-preview-logo"
          src={`${assetBase}Dojoie-logo.png`}
          alt=""
          style={{ maxWidth: "100%" }}
        />
        <p className="project-preview-tagline">{t("dojoiePage.tagline")}</p>
        <p className="project-preview-lead">{t("dojoiePage.lead")}</p>
        <p><strong>{t("dojoiePage.free")}</strong></p>
        <div className="project-preview-status">
          <img src={`${assetBase}dojoie-icon.png`} alt="" />
          <div>
            <strong>{t("dojoiePage.statusTitle")}</strong>
            <span>{t("dojoiePage.statusBody")}</span>
          </div>
        </div>
      </section>

      <div className="mosaic-principles">
        {["tasks", "progress", "rewards"].map((feature) => (
          <section key={feature}>
            <h2>{t(`dojoiePage.${feature}Title`)}</h2>
            <p>{t(`dojoiePage.${feature}Body`)}</p>
          </section>
        ))}
      </div>

      <section className="mosaic-story" aria-labelledby="dojoie-fund-title">
        <h2 id="dojoie-fund-title">{t("dojoiePage.fundTitle")}</h2>
        <p>{t("dojoiePage.fundBody")}</p>
      </section>

      <section className="mosaic-long-term" aria-labelledby="dojoie-private-title">
        <h2 id="dojoie-private-title">{t("dojoiePage.privateTitle")}</h2>
        <p>{t("dojoiePage.privateBody")}</p>
        <strong>{t("dojoiePage.promise")}</strong>
      </section>

      <p className="project-preview-support">
        <a href={`/dojoie/privacy/#${legalLanguage}`}>{t("dojoiePage.privacy")}</a>
        {" · "}
        <a href={`/dojoie/terms/#${legalLanguage}`}>{t("dojoiePage.terms")}</a>
        {" · "}
        <Link to="/kontakt">{t("header.nav.contact")}</Link>
      </p>
    </main>
  );
};

export default DojoiePage;
