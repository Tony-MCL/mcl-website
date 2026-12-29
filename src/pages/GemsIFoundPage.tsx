import React from "react";
import { useI18n } from "../i18n/useI18n";
import "../styles/gems-i-found.css";

const assetBase = import.meta.env.BASE_URL || "/";
const asset = (name: string) => `${assetBase}gems-i-found/${name}.webp`;

// Add official public store URLs here when each store listing is live.
const storeLinks: { android: string | null; ios: string | null } = {
  android: "https://play.google.com/store/apps/details?id=no.morningcoffeelabs.gemsifound",
  ios: null,
};

const copy = {
  en: {
    headline: "Recommendations from you, for you.",
    intro: "That little café you found on holiday. The walk with the perfect view. The restaurant you promised yourself you would visit again. Gems I Found is your own private guide to the places and experiences worth remembering.",
    free: "Free • No account • No ads",
    status: "Coming to Android and iPhone",
    launch: "Launching soon",
    google: "Google Play",
    apple: "App Store",
    figures: [
      { image: "deck", title: "Your discoveries, in one place", body: "Save a photo, add your own notes and give each experience your personal rating." },
      { image: "map", title: "Find your way back", body: "See your saved places on a map and open directions when you want to return." },
      { image: "categories", title: "Make it yours", body: "Create categories, mark favourites, and search or filter your collection." },
    ],
    storyTitle: "A little reminder from your past self.",
    story: "Instead of relying on reviews from strangers, build a collection of your own experiences. Remember what made a place special, what to order next time, or what you would rather skip. Explore your neighbourhood or travel the world – your gems are yours to keep.",
    privacyTitle: "Private by default.",
    privacy: "Your entries, photos and ratings are stored on your own device. There is no public review feed and no account to create. Create a backup of your collection whenever you need one.",
    closing: "Discover. Remember. Return.",
    privacyLink: "Privacy policy",
    termsLink: "Terms of use",
    supportLink: "Support",
  },
  no: {
    headline: "Anbefalinger fra deg, til deg.",
    intro: "Den lille kaféen du fant på ferie. Turen med den perfekte utsikten. Restauranten du lovet deg selv å besøke igjen. Gems I Found er din egen private guide til steder og opplevelser det er verdt å huske.",
    free: "Gratis • Ingen konto • Ingen reklame",
    status: "Kommer til Android og iPhone",
    launch: "Lanseres snart",
    google: "Google Play",
    apple: "App Store",
    figures: [
      { image: "deck", title: "Samle oppdagelsene dine", body: "Lagre et bilde, legg til egne notater og gi hver opplevelse din personlige vurdering." },
      { image: "map", title: "Finn veien tilbake", body: "Se de lagrede stedene på kartet og åpne veibeskrivelse når du vil tilbake." },
      { image: "categories", title: "Organiser på din måte", body: "Lag egne kategorier, marker favoritter og søk eller filtrer samlingen din." },
    ],
    storyTitle: "En liten påminnelse fra ditt tidligere jeg.",
    story: "I stedet for å stole på anmeldelser fra fremmede, kan du bygge din egen samling av opplevelser. Husk hva som gjorde et sted spesielt, hva du vil bestille neste gang – eller hva du helst vil styre unna. Utforsk nærområdet eller reis verden rundt. Funnene dine er dine.",
    privacyTitle: "Privat som standard.",
    privacy: "Oppføringene, bildene og vurderingene dine lagres på din egen enhet. Ingen offentlige anmeldelser og ingen konto å opprette. Ta en sikkerhetskopi av samlingen når du trenger det.",
    closing: "Oppdag. Husk. Finn tilbake.",
    privacyLink: "Personvern",
    termsLink: "Brukervilkår",
    supportLink: "Brukerstøtte",
  },
};

const GemsIFoundPage: React.FC = () => {
  const { lang } = useI18n();
  const c = copy[lang];
  const legalLanguage = lang === "no" ? "norsk" : "english";
  const hasStoreLinks = Boolean(storeLinks.android || storeLinks.ios);

  return (
    <main className="page project-preview-page gems-page">
      <section className="project-preview-hero gems-hero" aria-labelledby="gems-title">
        <img className="gems-hero-image" src={asset("hero")} width={1440} height={617} alt="Gems I Found – Discover. Remember. Return." />
        <div className="gems-hero-copy">
          <h1 id="gems-title" className="project-preview-tagline">{c.headline}</h1>
          <p className="project-preview-lead">{c.intro}</p>
          <p className="gems-free">{c.free}</p>
          {hasStoreLinks ? (
            <div className="gems-store-links">
              {storeLinks.android && (
                <a className="receipt-store-badge-link" href={storeLinks.android} target="_blank" rel="noopener noreferrer" aria-label={`Gems I Found – ${c.google}`}>
                  <img className="receipt-store-badge-image" src={`${assetBase}google-play-badge-${lang === "en" ? "en" : "no"}.svg`} alt={c.google} />
                </a>
              )}
              {storeLinks.ios && (
                <a className="receipt-store-badge-link" href={storeLinks.ios} target="_blank" rel="noopener noreferrer" aria-label={`Gems I Found – ${c.apple}`}>
                  <img className="receipt-store-badge-image" src={`${assetBase}app-store-badge-${lang === "en" ? "en" : "no"}.svg`} alt={c.apple} />
                </a>
              )}
              {!storeLinks.android && <span>{c.google} · {c.launch}</span>}
              {!storeLinks.ios && <span>{c.apple} · {c.launch}</span>}
            </div>
          ) : (
            <div className="gems-launch"><strong>{c.status}</strong><span>{c.launch}</span></div>
          )}
        </div>
      </section>

      <section className="gems-showcase" aria-label="Gems I Found">
        {c.figures.map(({ image, title, body }) => (
          <figure key={image} className="gems-feature">
            <img src={asset(image)} alt={title} width={540} height={960} loading="lazy" />
            <figcaption><h2>{title}</h2><p>{body}</p></figcaption>
          </figure>
        ))}
      </section>

      <section className="mosaic-story">
        <h2>{c.storyTitle}</h2>
        <p>{c.story}</p>
      </section>

      <section className="mosaic-long-term gems-private">
        <h2>{c.privacyTitle}</h2>
        <p>{c.privacy}</p>
        <strong>{c.closing}</strong>
      </section>

      <nav className="project-preview-support gems-support" aria-label={c.supportLink}>
        <a href={`/gems-i-found/privacy/#${legalLanguage}`}>{c.privacyLink}</a>
        <a href={`/gems-i-found/terms/#${legalLanguage}`}>{c.termsLink}</a>
        <a href={`/gems-i-found/support/#${legalLanguage}`}>{c.supportLink}</a>
      </nav>
    </main>
  );
};

export default GemsIFoundPage;
