import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useI18n } from "../i18n/useI18n";
import "./R4LibraryPage.css";

type Message = { id: string; title: string; text: string; language: string };
type Folder = { id: string; name: string; messages: Message[] };
type Pending = { id: string; folder_name: string; title: string; body: string; language: string };
type Catalogue = { version: number; folders: Folder[]; siteKey: string };
type Turnstile = {
  render: (element: HTMLElement, options: {
    sitekey: string; action: string; theme: "auto"; callback: (token: string) => void;
    "expired-callback": () => void; "error-callback": () => void;
  }) => string;
  remove: (id: string) => void;
};
const apiPath = "/api/r4-library";
const langs = [
  ["en", "English"], ["no", "Norsk"], ["de", "Deutsch"],
  ["fr", "Français"], ["pl", "Polski"], ["es", "Español"], ["other", "Other / Annet"],
] as const;
const languageName = (code: string) => langs.find(([id]) => id === code)?.[1] || code;
const getTurnstile = () => (window as Window & { turnstile?: Turnstile }).turnstile;
let turnstileLoading: Promise<Turnstile> | undefined;
function loadTurnstile(): Promise<Turnstile> {
  const current = getTurnstile();
  if (current) return Promise.resolve(current);
  if (!turnstileLoading) {
    turnstileLoading = new Promise<Turnstile>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => {
        const loaded = getTurnstile();
        if (loaded) resolve(loaded);
        else { script.remove(); reject(new Error("verification_failed")); }
      };
      script.onerror = () => { script.remove(); reject(new Error("verification_failed")); };
      document.head.appendChild(script);
    }).catch(error => { turnstileLoading = undefined; throw error; });
  }
  return turnstileLoading;
}
async function api<T>(action: string, body?: object, key?: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (body) headers["Content-Type"] = "application/json";
  if (key) headers.Authorization = "Bearer " + key;
  const response = await fetch(apiPath + "?action=" + encodeURIComponent(action), {
    method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  let result;
  try { result = await response.json(); }
  catch { throw new Error("not_configured"); }
  if (!response.ok) throw new Error(result.error || "server_error");
  return result as T;
}

export default function R4LibraryPage() {
  const { lang } = useI18n();
  const en = lang === "en";
  const l = (english: string, norwegian: string) => en ? english : norwegian;
  const { search } = useLocation();
  const manage = new URLSearchParams(search).get("manage") === "1";
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [filterLanguage, setFilterLanguage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [folderId, setFolderId] = useState("");
  const [newFolder, setNewFolder] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [language, setLanguage] = useState("en");
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  const [verificationError, setVerificationError] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [adminKey, setAdminKey] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [adminError, setAdminError] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const isAdmin = manage && !!adminKey;
  const folders = catalogue?.folders || [];
  const siteKey = catalogue?.siteKey || "";
  const errorText = (code: string) => {
    switch (code) {
      case "duplicate": return l("This message already exists or is awaiting approval.", "Meldingen finnes allerede eller venter på godkjenning.");
      case "unauthorized": return l("Administrator access denied.", "Administratortilgang avvist.");
      case "verification_failed": return l("Verification failed. Please try again.", "Verifisering feilet. Prøv igjen.");
      case "invalid_fields": return l("Check the folder, title, message, language and consent.", "Kontroller mappe, tittel, melding, språk og samtykke.");
      case "not_configured": return l("The library is not available yet.", "Biblioteket er ikke tilgjengelig ennå.");
      default: return l("Something went wrong. Please try again.", "Noe gikk galt. Prøv igjen.");
    }
  };
  const code = (value: unknown) => value instanceof Error ? value.message : "server_error";
  async function refresh() {
    setLoadError("");
    try {
      const data = await api<Catalogue>("library");
      if (!Array.isArray(data.folders)) throw new Error("server_error");
      setCatalogue(data);
    } catch (err) { setLoadError(code(err)); }
  }
  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    if (!manage) { setAdminKey(""); setKeyInput(""); setPending([]); setAdminError(""); }
  }, [manage]);
  useEffect(() => {
    setToken("");
    setVerificationError(false);
    if (!showForm || isAdmin || manage || !siteKey || !widgetRef.current) return;
    const element = widgetRef.current;
    let active = true;
    let widgetId: string | undefined;
    let widget: Turnstile | undefined;
    loadTurnstile().then(instance => {
      if (!active) return;
      widget = instance;
      widgetId = instance.render(element, {
        sitekey: siteKey, action: "r4_submit", theme: "auto",
        callback: value => { if (active) { setToken(value); setVerificationError(false); } },
        "expired-callback": () => { if (active) setToken(""); },
        "error-callback": () => { if (active) { setToken(""); setVerificationError(true); } },
      });
    }).catch(() => { if (active) setVerificationError(true); });
    return () => { active = false; if (widget && widgetId !== undefined) widget.remove(widgetId); };
  }, [showForm, siteKey, isAdmin, manage, challenge]);

  async function login(event: React.FormEvent) {
    event.preventDefault();
    setAdminError(""); setAdminBusy(true);
    try {
      const key = keyInput.trim();
      const data = await api<{pending: Pending[]}>("pending", undefined, key);
      setAdminKey(key); setKeyInput(""); setPending(data.pending);
    } catch (err) { setAdminError(code(err)); }
    finally { setAdminBusy(false); }
  }
  async function reloadPending(key: string) {
    const data = await api<{pending: Pending[]}>("pending", undefined, key);
    setPending(data.pending);
  }
  async function moderate(id: string, decision: "approve" | "reject" | "remove") {
    if (decision !== "approve" && !window.confirm(l("Delete this message?", "Slette denne meldingen?"))) return;
    setAdminError(""); setAdminBusy(true);
    try {
      await api("moderate", { id, decision }, adminKey);
      await refresh(); await reloadPending(adminKey);
    } catch (err) { setAdminError(code(err)); }
    finally { setAdminBusy(false); }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || (!isAdmin && !token)) return;
    const folder = folderId ? folders.find(f => f.id === folderId)?.name || "" : newFolder.trim();
    setBusy(true); setError(""); setFeedback("");
    try {
      const result = await api<{status: "pending" | "published"}>("submit",
        { folder, title, text: message, language, consent, token }, isAdmin ? adminKey : undefined);
      setTitle(""); setMessage(""); setConsent(false);
      setFeedback(result.status);
      if (result.status === "published") await refresh();
    } catch (err) { setError(code(err)); }
    finally { setBusy(false); setChallenge(value => value + 1); }
  }
  async function copy(item: Message) {
    try {
      await navigator.clipboard.writeText(item.text);
      setCopyStatus(item.id);
    } catch { setCopyStatus("error"); }
  }
  function report(item: Message, folder: Folder) {
    const subject = encodeURIComponent("R4 library report: " + item.id);
    const body = encodeURIComponent("Folder: " + folder.name + "\nMessage: " + item.title + "\nID: " + item.id + "\nReason: ");
    return "mailto:post@morningcoffeelabs.no?subject=" + subject + "&body=" + body;
  }
  const term = query.trim().toLocaleLowerCase();
  const filtered = folders.map(folder => ({
    ...folder,
    messages: folder.messages.filter(item =>
      (!filterLanguage || item.language === filterLanguage) &&
      (!term || (folder.name + " " + item.title + " " + item.text).toLocaleLowerCase().includes(term))),
  })).filter(folder => folder.messages.length > 0);

  return (
    <main className="page r4-library">
      <section className="fs-hero">
        <Link to="/r4">← {l("Back to R4", "Tilbake til R4")}</Link>
        <h1>R4 Community Message Library</h1>
        <p>{l("Find ready-to-use messages, copy them for free or share your own templates with the community.", "Finn ferdige standardmeldinger, kopier dem gratis eller del dine egne med andre.")}</p>
        <p>{l("No account or app required.", "Du trenger verken konto eller app.")}</p>
        {(!manage || isAdmin) && <button type="button" className="status-button" onClick={() => {setShowForm(value => !value); setFeedback(""); setError("");}}>
          {showForm ? l("Close contribution form", "Lukk skjema") : l("Contribute a message", "Bidra med en melding")}
        </button>}
      </section>

      {manage && <section className="intro-card r4-library-panel">
        <h2>{l("Library management", "Administrasjon av biblioteket")}</h2>
        {!isAdmin ? <form className="r4-library-form" onSubmit={login}>
          <label>{l("Administrator key", "Administratornøkkel")}
            <input type="password" autoComplete="off" required value={keyInput} onChange={e => setKeyInput(e.target.value)} />
          </label>
          <button className="status-button" disabled={adminBusy}>{l("Sign in", "Logg inn")}</button>
        </form> : <>
          <button type="button" className="status-button" onClick={() => { setAdminKey(""); setPending([]); setShowForm(false); setAdminError(""); }} disabled={adminBusy}>{l("Sign out", "Logg ut")}</button>
          <h3>{l("Pending contributions", "Innsendte meldinger")} ({pending.length})</h3>
          {!pending.length && <p>{l("Nothing awaiting approval.", "Ingen meldinger venter på godkjenning.")}</p>}
          {pending.map(item => <article key={item.id} className="r4-library-message">
            <strong>{item.title}</strong><small>{item.folder_name} · {languageName(item.language)}</small>
            <p className="r4-library-message-text">{item.body}</p>
            <div className="r4-library-actions">
              <button type="button" className="status-button" disabled={adminBusy} onClick={() => void moderate(item.id, "approve")}>{l("Approve", "Godkjenn")}</button>
              <button type="button" className="status-button" disabled={adminBusy} onClick={() => void moderate(item.id, "reject")}>{l("Reject", "Avvis")}</button>
            </div>
          </article>)}
        </>}
        {adminError && <p role="alert">{errorText(adminError)}</p>}
      </section>}

      {showForm && (!manage || isAdmin) && <section className="intro-card r4-library-panel">
        <h2>{l("Share a reusable message", "Del en standardmelding")}</h2>
        <form className="r4-library-form" onSubmit={submit}>
          <label>{l("Category / folder", "Kategori / mappe")}
            <select value={folderId} onChange={e => setFolderId(e.target.value)}>
              <option value="">{l("+ Create a new folder", "+ Opprett ny mappe")}</option>
              {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
            </select>
          </label>
          {!folderId && <label>{l("New folder name", "Navn på ny mappe")}
            <input required maxLength={80} value={newFolder} onChange={e => setNewFolder(e.target.value)} placeholder={l("e.g. Kingshot – Alliance Management", "f.eks. Kingshot – Alliance Management")} />
          </label>}
          <label>{l("Message title", "Meldingstittel")}
            <input required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} />
          </label>
          <label>{l("Message language", "Meldingsspråk")}
            <select value={language} onChange={e => setLanguage(e.target.value)}>
              {langs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>{l("Message", "Melding")}
            <textarea required rows={6} maxLength={4000} value={message} onChange={e => setMessage(e.target.value)} />
            <small>{message.length} / 4000</small>
          </label>
          <label className="r4-library-consent"><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} />
            <span>{l("I have the right to share this text and grant permission for public display and reuse. It does not contain personal or confidential information.", "Jeg har rett til å dele teksten og gir tillatelse til offentlig visning og gjenbruk. Den inneholder ikke personopplysninger eller konfidensiell informasjon.")}</span>
          </label>
          {!isAdmin && <><p>{l("Contributions are reviewed before publication.", "Bidrag vurderes før publisering.")}</p>
            {!siteKey ? <p role="status">{l("Submissions are currently unavailable.", "Innsending er for øyeblikket utilgjengelig.")}</p> : <div ref={widgetRef} />}
            {verificationError && <button type="button" className="status-button" onClick={() => setChallenge(v => v + 1)}>{l("Retry verification", "Prøv verifisering på nytt")}</button>}
          </>}
          <button className="status-button" disabled={busy || !catalogue || (!isAdmin && !token)}>
            {busy ? l("Submitting…", "Sender…") : isAdmin ? l("Publish message", "Publiser melding") : l("Submit message", "Send inn melding")}
          </button>
          {feedback && <p role="status">{feedback === "published" ? l("Message published.", "Meldingen er publisert.") : l("Thank you! Your message is awaiting approval.", "Takk! Meldingen venter på godkjenning.")}</p>}
          {error && <p role="alert">{errorText(error)}</p>}
        </form>
      </section>}

      <section className="r4-library-panel">
        <h2>{l("Browse the library", "Bla i biblioteket")}</h2>
        <div className="r4-library-filters">
          <label>{l("Search messages and folders", "Søk i meldinger og mapper")}
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} />
          </label>
          <label>{l("Language", "Språk")}
            <select value={filterLanguage} onChange={e => setFilterLanguage(e.target.value)}>
              <option value="">{l("All languages", "Alle språk")}</option>
              {langs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        </div>
        {loadError ? <div role="alert"><p>{errorText(loadError)}</p><button type="button" className="status-button" onClick={() => void refresh()}>{l("Try again", "Prøv igjen")}</button></div> :
          !catalogue ? <p role="status">{l("Loading library…", "Laster biblioteket…")}</p> :
          !filtered.length ? <p>{folders.length ? l("No matching messages.", "Ingen meldinger samsvarer med søket.") : l("The library is new. Be the first to contribute!", "Biblioteket er nytt. Bli den første til å bidra!")}</p> : null}
        {copyStatus === "error" && <p role="alert">{l("Could not copy automatically. Select and copy the text manually.", "Kunne ikke kopiere automatisk. Marker og kopier teksten manuelt.")}</p>}
        <div className="r4-library-folders">
          {filtered.map(folder => <section className="intro-card r4-library-folder" key={folder.id}>
            <h3>{folder.name}</h3>
            <p className="r4-library-count">{folder.messages.length} {l("messages", "meldinger")}</p>
            {folder.messages.map(item => <article className="r4-library-message" key={item.id}>
              <h4>{item.title}</h4><small>{languageName(item.language)}</small>
              <p className="r4-library-message-text">{item.text}</p>
              <div className="r4-library-actions">
                <button type="button" className="status-button" onClick={() => void copy(item)}>{copyStatus === item.id ? l("Copied!", "Kopiert!") : l("Copy message", "Kopier melding")}</button>
                <a href={report(item, folder)}>{l("Report", "Rapporter")}</a>
                {isAdmin && <button type="button" className="status-button" disabled={adminBusy} onClick={() => void moderate(item.id, "remove")}>{l("Remove", "Fjern")}</button>}
              </div>
            </article>)}
          </section>)}
        </div>
        <p aria-live="polite" className="r4-library-sr">{copyStatus && copyStatus !== "error" ? l("Message copied", "Meldingen er kopiert") : ""}</p>
      </section>
    </main>
  );
}
