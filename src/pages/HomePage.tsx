import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n/useI18n";

const assetBase = import.meta.env.BASE_URL || "/";

function useSiteTheme() {
  const readTheme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const [theme, setTheme] = useState<"light" | "dark">(readTheme);

  useEffect(() => {
    const syncTheme = () => setTheme(readTheme());
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    syncTheme();
    return () => observer.disconnect();
  }, []);

  return theme;
}

function useMobileCarousel() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const lane = ref.current;
    if (!lane) return;

    const mobileQuery = window.matchMedia("(max-width: 760px)");
    let startX = 0;
    let startIndex = 0;

    const getCards = () => Array.from(lane.children) as HTMLElement[];
    const getNearestIndex = (cards: HTMLElement[]) => {
      let nearestIndex = 0;
      let nearestDistance = Number.POSITIVE_INFINITY;

      cards.forEach((card, index) => {
        const cardPosition = card.offsetLeft - lane.offsetLeft;
        const distance = Math.abs(cardPosition - lane.scrollLeft);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = index;
        }
      });

      return nearestIndex;
    };

    const onTouchStart = (event: TouchEvent) => {
      if (!mobileQuery.matches || event.touches.length !== 1) return;
      const cards = getCards();
      startX = event.touches[0].clientX;
      startIndex = getNearestIndex(cards);
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (!mobileQuery.matches || event.changedTouches.length !== 1) return;
      const cards = getCards();
      if (!cards.length) return;

      const distance = startX - event.changedTouches[0].clientX;
      const direction = Math.abs(distance) < 32 ? 0 : distance > 0 ? 1 : -1;
      const targetIndex = direction === 0
        ? getNearestIndex(cards)
        : (startIndex + direction + cards.length) % cards.length;
      const wraps = direction !== 0 && Math.abs(targetIndex - startIndex) > 1;

      requestAnimationFrame(() => {
        lane.scrollTo({
          left: cards[targetIndex].offsetLeft - lane.offsetLeft,
          behavior: wraps ? "auto" : "smooth",
        });
      });
    };

    lane.addEventListener("touchstart", onTouchStart, { passive: true });
    lane.addEventListener("touchend", onTouchEnd, { passive: true });

    return () => {
      lane.removeEventListener("touchstart", onTouchStart);
      lane.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  return ref;
}

type ProductCardProps = {
  name: string;
  description: string;
  image?: string;
  imageClassName?: string;
  accent: string;
  href?: string;
  cta?: string;
  reloadDocument?: boolean;
};

const ProductCard: React.FC<ProductCardProps> = ({ name, description, image, imageClassName = "", accent, href, cta, reloadDocument = false }) => {
  const content = <>
    <div className="product-card-media" style={{ "--product-accent": accent } as React.CSSProperties}>
      {image ? <img className={imageClassName} src={`${assetBase}${image}`} alt={`${name} logo`} /> : <div className="media-placeholder" aria-hidden="true"><span>{name.charAt(0)}</span></div>}
    </div>
    <div className="product-card-copy">
      <h3>{name}</h3>
      <p>{description}</p>
      {cta ? <span className="text-link">{cta} <span aria-hidden="true">→</span></span> : null}
    </div>
  </>;

  return href ? <Link className="product-card product-card-link" to={href} reloadDocument={reloadDocument}>{content}</Link> : <article className="product-card">{content}</article>;
};

const HomePage: React.FC = () => {
  const { t, lang } = useI18n();
  const theme = useSiteTheme();
  const appsCarouselRef = useMobileCarousel();
  const currentCarouselRef = useMobileCarousel();
  const pipelineCarouselRef = useMobileCarousel();

  return (
    <main className="home-page-new">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <span className="hero-kicker">{t("homeNew.hero.kicker")}</span>
          <h1 id="home-title">{t("homeNew.hero.title")}</h1>
          <p>{t("homeNew.hero.body")}</p>
          <div className="hero-continuity">
            <strong>{t("homeNew.hero.continuityTitle")}</strong>
            <span>{t("homeNew.hero.continuityBody")}</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: ".75rem" }}>
            <a className="primary-button" href="#solutions">{t("homeNew.hero.cta")}</a>
            <a
              className="primary-button"
              href="https://discord.gg/D5gQgV6PfU"
              target="_blank"
              rel="noopener noreferrer"
              style={{ background: "transparent", color: "var(--mcl-text)", border: "1px solid var(--mcl-border)", boxShadow: "none" }}
            >
              {t("homeNew.hero.discordCta")}
            </a>
          </div>
        </div>
        <div className="hero-cup-art" aria-hidden="true">
          <img src={`${assetBase}mcl-cup-paint.png`} alt="" />
        </div>
      </section>

      <section className="home-section" id="solutions" aria-labelledby="solutions-title">
        <div className="section-heading">
          <div><span className="section-kicker">{t("homeNew.apps.kicker")}</span><h2 id="solutions-title">{t("homeNew.apps.title")}</h2></div>
          <p>{t("homeNew.apps.intro")}</p>
        </div>
        <div ref={appsCarouselRef} className="product-grid product-grid-featured">
          <ProductCard name="Morning Coffee Challenge" description={t("homeNew.apps.challenge")} image="morning_coffee_challenge_icon.webp" imageClassName="product-logo-contain" accent="#ba8457" href={`/breakroom?lang=${lang}&theme=${theme}`} cta={t("homeNew.actions.playChallenge")} reloadDocument />
          <ProductCard name="Mosaic ME" description={t("homeNew.apps.mosaic")} image="mosaic_me_logo.png" imageClassName="product-logo-contain" accent="#9064e8" href="/mosaic-me" cta={t("homeNew.actions.readMore")} />
          <ProductCard name="Kvittek" description={t("homeNew.apps.kvittek")} image="kvitteklogo.png" accent="#ff9a3d" href="/receipts" cta={t("homeNew.actions.readMore")} />
          <ProductCard name="FindBack" description={t("homeNew.apps.findback")} image="findback-icon.png" imageClassName="product-logo-app-icon" accent="#087cf0" href="/findback" cta={t("homeNew.actions.readMore")} />
          <ProductCard name="husk'et" description={t("homeNew.apps.husket")} image="husketlogo.svg" accent="#ea386f" href="/husket" cta={t("homeNew.actions.readMore")} />
          <ProductCard name="Fury O" description={t("homeNew.apps.fury")} image="fury-logo.png" imageClassName="product-logo-contain" accent="#ff6b2d" href="/fury-o" cta={t("homeNew.actions.readMore")} />
          <ProductCard name="R4" description={t("homeNew.apps.r4")} image="r4-logo.png" imageClassName="product-logo-cover" accent="#a7e93d" href="/r4" cta={t("homeNew.actions.readMore")} />
          <ProductCard name="Morning Coffee Time" description={t("homeNew.apps.mct")} image="morning_coffee_time_appicon_512.png" imageClassName="product-logo-app-icon" accent="#ba8457" href="/mct" cta={t("homeNew.actions.readMore")} />
        </div>
      </section>

      <section className="home-section lab-section" id="ideas" aria-labelledby="ideas-title">
        <div className="section-heading section-heading-light">
          <div><span className="section-kicker">{t("homeNew.now.kicker")}</span><h2 id="ideas-title">{t("homeNew.now.title")}</h2></div>
          <p>{t("homeNew.now.intro")}</p>
        </div>
        <div ref={currentCarouselRef} className="current-grid">
          <Link className="current-project current-project-link current-project-bop" to="/bop">
            <div className="current-media bop-placeholder" aria-label={t("homeNew.now.bopAlt")}><span className="bop-ball" /><strong>BOP</strong><small>{t("homeNew.status.visualComing")}</small></div>
            <div className="current-copy"><span className="project-number">01</span><span className="section-kicker">{t("homeNew.now.priority")}</span><h3>{t("homeNew.now.bopTitle")}</h3><p>{t("homeNew.now.bop")}</p></div>
          </Link>
          <Link className="current-project current-project-link current-project-mine-oppdrag" to="/mine-oppdrag">
            <div className="current-media mine-oppdrag-media"><img src={`${assetBase}mine_oppdrag_logo.png`} alt="Mine Oppdrag logo" /></div>
            <div className="current-copy"><span className="project-number">02</span><span className="section-kicker">{t("homeNew.now.workTool")}</span><h3>Mine Oppdrag</h3><p>{t("homeNew.now.mineOppdrag")}</p></div>
          </Link>
          <Link className="current-project current-project-link current-project-elkrafttorget" to="/elkrafttorget">
            <div className="current-media elkrafttorget-media"><img src={`${assetBase}elkrafttorget_icon_light.png`} alt="ElKraftTorget" /></div>
            <div className="current-copy"><span className="project-number">03</span><span className="section-kicker">{t("homeNew.now.workTool")}</span><h3>ElKraftTorget</h3><p>{t("elkrafttorget.home")}</p></div>
          </Link>
          <Link className="current-project current-project-link current-project-dojoie" to="/dojoie">
            <div className="current-media"><img src={`${assetBase}dojoie-icon.png`} alt="" /></div>
            <div className="current-copy"><span className="project-number">04</span><span className="section-kicker">{t("homeNew.now.dojoieStatus")}</span><h3>Dojoie</h3><p>{t("homeNew.now.dojoie")}</p></div>
          </Link>
        </div>
      </section>

      <section className="home-section pipeline-section" id="challenges" aria-labelledby="challenges-title">
        <div className="section-heading">
          <div><span className="section-kicker">{t("homeNew.pipeline.kicker")}</span><h2 id="challenges-title">{t("homeNew.pipeline.title")}</h2></div>
          <p>{t("homeNew.pipeline.intro")}</p>
        </div>
        <div ref={pipelineCarouselRef} className="pipeline-list">
          <article className="pipeline-item pipeline-taptoken"><span className="pipeline-index">01</span><div className="pipeline-icon" aria-hidden="true">T</div><div><h3>TapToken</h3><p>{t("homeNew.pipeline.taptoken")}</p></div><span className="pipeline-status">{t("homeNew.status.inDevelopment")}</span></article>
          <article className="pipeline-item pipeline-husket"><span className="pipeline-index">02</span><img src={`${assetBase}husketlogo.svg`} alt="" aria-hidden="true" /><div><h3>husk'et v2</h3><p>{t("homeNew.pipeline.husket")}</p></div><span className="pipeline-status">{t("homeNew.status.workingTitle")}</span></article>
          <article className="pipeline-item pipeline-gems"><span className="pipeline-index">03</span><div className="pipeline-icon" aria-hidden="true">G</div><div><h3>Gems I Found</h3><p>{t("homeNew.pipeline.gems")}</p></div><span className="pipeline-status">{t("homeNew.status.concept")}</span></article>
          <article className="pipeline-item pipeline-ideas"><span className="pipeline-index">04</span><div className="pipeline-icon" aria-hidden="true">+</div><div><h3>{t("homeNew.pipeline.ideasTitle")}</h3><p>{t("homeNew.pipeline.ideas")}</p></div><Link className="pipeline-status pipeline-link" to="/idebank">{t("homeNew.actions.visit")}</Link></article>
        </div>
      </section>

      <section className="origin-note" aria-labelledby="origin-title">
        <div className="origin-icon" aria-hidden="true">⌁</div>
        <div><span className="section-kicker">{t("homeNew.origin.kicker")}</span><h2 id="origin-title">{t("homeNew.origin.title")}</h2><p>{t("homeNew.origin.body")}</p></div>
        <div className="origin-actions">
          <Link className="origin-link" to="/qr-generator">{t("homeNew.origin.qrCta")} <span aria-hidden="true">→</span></Link>
          <Link className="origin-link origin-link-secondary" to="/idebank">{t("homeNew.origin.cta")} <span aria-hidden="true">→</span></Link>
        </div>
      </section>
    </main>
  );
};

export default HomePage;
