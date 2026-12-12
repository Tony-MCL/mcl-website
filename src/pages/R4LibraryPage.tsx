import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useI18n } from "../i18n/useI18n";
import "./R4LibraryPage.css";

type Message = { id: string; title: string; text: string; language: string };
type Folder = { id: string; name: string; category: string; parentId: string; messages: Message[]; children: Folder[] };
type Pending = { id: string; folder_name: string; category: string | null; parent_name: string | null; title: string; body: string; language: string };
type Catalogue = { version: number; folders: Folder[]; siteKey: string };
type Turnstile = {
  render: (element: HTMLElement, options: {
    sitekey: string; action: string; theme: "auto"; callback: (token: string) => void;
    "expired-callback": () => void; "error-callback": () => void;
  }) => string;
  remove: (id: string) => void;
};
const apiPath = "/api/r4-library";
const categories = [["gaming","Gaming","Spill"],["work","Work and business","Jobb og næringsliv"],["customer-service","Customer service","Kundeservice"],["everyday","Everyday communication","Hverdagskommunikasjon"],["community","Communities and groups","Fellesskap og grupper"],["other","Other","Annet"]];
const countMessages = (folder: Folder): number => folder.messages.length + folder.children.reduce((sum, child) => sum + countMessages(child), 0);
const langs = [["ar","العربية"],["zh","中文"],["cs","Čeština"],["da","Dansk"],["de","Deutsch"],["en","English"],["es","Español"],["fi","Suomi"],["fr","Français"],["el","Ελληνικά"],["hi","हिन्दी"],["id","Bahasa Indonesia"],["it","Italiano"],["ja","日本語"],["ko","한국어"],["nl","Nederlands"],["no","Norsk"],["pl","Polski"],["pt","Português"],["ro","Română"],["ru","Русский"],["sv","Svenska"],["th","ไทย"],["tr","Türkçe"],["uk","Українська"],["vi","Tiếng Việt"],["other","Other"]].sort((a, b) => a[0] === "other" ? 1 : b[0] === "other" ? -1 : a[1].localeCompare(b[1]));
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

function LibraryModal({ title, closeLabel, busy, onClose, children, compact = false }: {
  title: string; closeLabel: string; busy: boolean; onClose: () => void; children: React.ReactNode; compact?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { dialog.close(); document.body.style.overflow = previous; };
  }, []);
  return <dialog ref={ref} className={"r4-library-modal" + (compact ? " r4-library-modal-compact" : "")} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="r4-library-modal-inner">
      <header className="r4-library-modal-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="r4-library-close" aria-label={closeLabel} disabled={busy} onClick={onClose}>×</button>
      </header>
      {children}
    </div>
  </dialog>;
}
function FolderIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M3 6h7l2 3h9v11H3z" fill="currentColor" fillOpacity=".14"/><path d="M3 9h18"/></svg>;
}
function Chevron() {
  return <svg className="r4-library-chevron" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m9 5 7 7-7 7"/></svg>;
}
type EditTarget = { kind: "message"; id: string; title: string; text: string; language: string } | { kind: "folder"; id: string; name: string };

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
  const [category, setCategory] = useState("");
  const [folderId, setFolderId] = useState("");
  const [subfolderChoice, setSubfolderChoice] = useState("");
  const [newSubfolder, setNewSubfolder] = useState("");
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
  const [openFolders, setOpenFolders] = useState<Set<string>>(new Set());
  const [openMessages, setOpenMessages] = useState<Set<string>>(new Set());
  const [closedFilteredFolders, setClosedFilteredFolders] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [editError, setEditError] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const toggle = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, id: string) =>
    setter(previous => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const isAdmin = manage && !!adminKey;
  const folders = catalogue?.folders || [];
  const siteKey = catalogue?.siteKey || "";
  const categoryName = (id: string) => { const cat = categories.find(item => item[0] === id); return cat ? l(cat[1], cat[2]) : id; };
  const categoryFolders = folders.filter(folder => folder.category === category);
  const selectedFolder = categoryFolders.find(folder => folder.id === folderId);
  function chooseCategory(value: string) { setCategory(value); setFolderId(""); setNewFolder(""); setSubfolderChoice(""); setNewSubfolder(""); }
  function chooseFolder(value: string) { setFolderId(value); setNewFolder(""); setSubfolderChoice(""); setNewSubfolder(""); }
  const errorText = (code: string) => {
    switch (code) {
      case "duplicate": return l("This message already exists or is awaiting approval.", "Meldingen finnes allerede eller venter på godkjenning.");
      case "folder_exists": return l("A folder with that name already exists.", "En mappe med dette navnet finnes allerede.");
      case "not_found": return l("The item no longer exists. Refresh and try again.", "Elementet finnes ikke lenger. Oppdater og prøv igjen.");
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
    if (!manage) { setAdminKey(""); setKeyInput(""); setPending([]); setAdminError(""); setEditing(null); setShowForm(false); }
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
  async function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!editing || !isAdmin || editBusy) return;
    setEditBusy(true); setEditError("");
    try {
      if (editing.kind === "message") await api("edit", { id: editing.id, title: editing.title, text: editing.text, language: editing.language }, adminKey);
      else await api("rename_folder", { id: editing.id, name: editing.name }, adminKey);
      await refresh(); await reloadPending(adminKey);
      setEditing(null);
    } catch (err) { setEditError(code(err)); }
    finally { setEditBusy(false); }
  }
  function startEdit(target: EditTarget) { setEditError(""); setEditing(target); }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || (!isAdmin && !token)) return;
    const folder = folderId ? folders.find(f => f.id === folderId)?.name || "" : newFolder.trim();
    setBusy(true); setError(""); setFeedback("");
    try {
      const result = await api<{status: "pending" | "published"; folderId: string; targetId: string}>("submit",
        { category, folder, folderId, subfolder: subfolderChoice === "new" ? newSubfolder : "", subfolderId: subfolderChoice !== "new" ? subfolderChoice : "", title, text: message, language, consent, token }, isAdmin ? adminKey : undefined);
      setTitle(""); setMessage(""); setConsent(false);
      setShowForm(false);
      setFeedback(result.status);
      if (result.status === "published") {
        await refresh();
        setOpenFolders(previous => new Set(previous).add("category:" + category).add(result.folderId).add(result.targetId));
        setFolderId(result.folderId);
        setNewFolder("");
        setSubfolderChoice(result.targetId === result.folderId ? "" : result.targetId);
        setNewSubfolder("");
      } else {
        chooseCategory("");
      }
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
  const filtering = !!term || !!filterLanguage;
  useEffect(() => { setClosedFilteredFolders(new Set()); }, [query, filterLanguage]);
  function filterFolder(folder: Folder, path: string): Folder {
    const fullPath = path + " " + folder.name;
    return {
      ...folder,
      messages: folder.messages.filter(item =>
        (!filterLanguage || item.language === filterLanguage) &&
        (!term || (fullPath + " " + item.title + " " + item.text).toLocaleLowerCase().includes(term))),
      children: folder.children.map(child => filterFolder(child, fullPath)).filter(child => countMessages(child) > 0),
    };
  }
  const filtered = folders.map(folder => filterFolder(folder, categoryName(folder.category))).filter(folder => countMessages(folder) > 0);
  const expandedFor = (id: string) => filtering ? !closedFilteredFolders.has(id) : openFolders.has(id);
  const toggleFolder = (id: string) => filtering ? toggle(setClosedFilteredFolders, id) : toggle(setOpenFolders, id);
  const countLabel = (count: number) => count + " " + (count === 1 ? l("message", "melding") : l("messages", "meldinger"));
  function renderFolder(folder: Folder, nested = false): React.ReactNode {
    const expanded = expandedFor(folder.id);
    return <section className={"r4-library-tree-folder" + (nested ? " r4-library-subfolder" : "")} key={folder.id}>
      <div className="r4-library-folder-row">
        <h3><button type="button" className="r4-library-disclosure" aria-expanded={expanded} onClick={() => toggleFolder(folder.id)}>
          <FolderIcon/><span className="r4-library-folder-label">{folder.name}<small>{countLabel(countMessages(folder))}</small></span><Chevron/>
        </button></h3>
        {isAdmin && <button type="button" className="status-button r4-library-secondary" disabled={adminBusy} onClick={() => startEdit({kind:"folder", id:folder.id, name:folder.name})}>{l("Rename", "Endre navn")}</button>}
      </div>
      {expanded && <div className="r4-library-folder-content">
        {folder.children.map(child => renderFolder(child, true))}
        {folder.messages.map(item => {
          const visible = openMessages.has(item.id);
          return <article className="r4-library-message" key={item.id}>
            <div className="r4-library-message-row">
              <h4><button type="button" className="r4-library-disclosure" aria-expanded={visible} onClick={() => toggle(setOpenMessages,item.id)}>
                <span className="r4-library-folder-label">{item.title}<small>{languageName(item.language)}</small></span><Chevron/>
              </button></h4>
              <button type="button" className="status-button r4-library-secondary" onClick={() => void copy(item)}>{copyStatus === item.id ? l("Copied!", "Kopiert!") : l("Copy message", "Kopier melding")}</button>
            </div>
            {visible && <div className="r4-library-message-detail">
              <p className="r4-library-message-text">{item.text}</p>
              <div className="r4-library-actions">
                <a href={report(item, folder)}>{l("Report", "Rapporter")}</a>
                {isAdmin && <>
                  <button type="button" className="status-button r4-library-secondary" disabled={adminBusy} onClick={() => startEdit({kind:"message", ...item})}>{l("Edit", "Rediger")}</button>
                  <button type="button" className="status-button r4-library-danger" disabled={adminBusy} onClick={() => void moderate(item.id, "remove")}>{l("Remove", "Fjern")}</button>
                </>}
              </div>
            </div>}
          </article>;
        })}
      </div>}
    </section>;
  }

  return (
    <main className="page r4-library">
      <section className="fs-hero">
        <Link to="/r4">← {l("Back to R4", "Tilbake til R4")}</Link>
        <h1>R4 Community Message Library</h1>
        <p>{l("Find ready-to-use messages, copy them for free or share your own templates with the community.", "Finn ferdige standardmeldinger, kopier dem gratis eller del dine egne med andre.")}</p>
        <p>{l("No account or app required.", "Du trenger verken konto eller app.")}</p>
        {(!manage || isAdmin) && <button type="button" className="status-button" onClick={() => {setShowForm(value => !value); setFeedback(""); setError("");}}>
          {isAdmin ? l("Add a message", "Legg til melding") : l("Contribute a message", "Bidra med en melding")}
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
            <strong>{item.title}</strong><small>{[item.category ? categoryName(item.category) : "", item.parent_name, item.folder_name].filter(Boolean).join(" / ")} · {languageName(item.language)}</small>
            <p className="r4-library-message-text">{item.body}</p>
            <div className="r4-library-actions">
              <button type="button" className="status-button" disabled={adminBusy} onClick={() => void moderate(item.id, "approve")}>{l("Approve", "Godkjenn")}</button>
              <button type="button" className="status-button" disabled={adminBusy} onClick={() => void moderate(item.id, "reject")}>{l("Reject", "Avvis")}</button>
            </div>
          </article>)}
        </>}
        {adminError && <p role="alert">{errorText(adminError)}</p>}
      </section>}

      {showForm && (!manage || isAdmin) && <LibraryModal title={l("Share a reusable message", "Del en standardmelding")} closeLabel={l("Close", "Lukk")} busy={busy} onClose={() => setShowForm(false)}>
        <form className="r4-library-form" onSubmit={submit}>
          <label>{l("Main category", "Hovedkategori")}
            <select required value={category} onChange={e => chooseCategory(e.target.value)}>
              <option value="">{l("Choose a category", "Velg hovedkategori")}</option>
              {categories.map(([id, english, norwegian]) => <option key={id} value={id}>{l(english, norwegian)}</option>)}
            </select>
          </label>
          {category && <>
            <label>{l("Folder", "Mappe")}
              <select value={folderId} onChange={e => chooseFolder(e.target.value)}>
                <option value="">{l("+ Create a new folder", "+ Opprett ny mappe")}</option>
                {categoryFolders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
              </select>
            </label>
            {!folderId && <label>{l("New folder name", "Navn på ny mappe")}
              <input required maxLength={80} value={newFolder} onChange={e => setNewFolder(e.target.value)} placeholder={l("e.g. Kingshot", "f.eks. Kingshot")} />
            </label>}
            <label>{l("Subfolder (optional)", "Undermappe (valgfritt)")}
              <select value={subfolderChoice} onChange={e => { setSubfolderChoice(e.target.value); setNewSubfolder(""); }}>
                <option value="">{l("No subfolder", "Ingen undermappe")}</option>
                <option value="new">{l("+ Create a new subfolder", "+ Opprett ny undermappe")}</option>
                {selectedFolder?.children.map(child => <option key={child.id} value={child.id}>{child.name}</option>)}
              </select>
            </label>
            {subfolderChoice === "new" && <label>{l("New subfolder name", "Navn på ny undermappe")}
              <input required maxLength={80} value={newSubfolder} onChange={e => setNewSubfolder(e.target.value)} placeholder={l("e.g. Alliance management", "f.eks. Allianseledelse")} />
            </label>}
          </>}
          <label>{l("Message title", "Meldingstittel")}
            <input required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} />
          </label>
          <label>{l("Message language", "Meldingsspråk")}
            <select value={language} onChange={e => setLanguage(e.target.value)}>
              {langs.map(([id, name]) => <option key={id} value={id}>{id === "other" ? l("Other", "Annet") : name}</option>)}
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
          <button className="status-button" disabled={busy || !catalogue || !category || (!isAdmin && !token)}>
            {busy ? l("Submitting…", "Sender…") : isAdmin ? l("Publish message", "Publiser melding") : l("Submit message", "Send inn melding")}
          </button>
          {error && <p role="alert">{errorText(error)}</p>}
        </form>
      </LibraryModal>}

      {feedback && !showForm && <LibraryModal compact title={feedback === "published" ? l("Message published", "Meldingen er publisert") : l("Thank you for contributing to the R4 message library", "Takk for ditt bidrag til å bygge R4s meldingsbibliotek")} closeLabel={l("Close", "Lukk")} busy={false} onClose={() => setFeedback("")}>
        <p role="status">{feedback === "published" ? l("Your message is now available in the library.", "Meldingen er nå tilgjengelig i biblioteket.") : l("The message will be published as soon as a moderator has approved it.", "Meldingen blir publisert så snart en moderator har godkjent den")}</p>
        <button type="button" className="status-button" onClick={() => setFeedback("")}>{l("Close", "Lukk")}</button>
      </LibraryModal>}

      {editing && isAdmin && <LibraryModal title={editing.kind === "folder" ? l("Rename folder", "Endre mappenavn") : l("Edit message", "Rediger melding")} closeLabel={l("Close", "Lukk")} busy={editBusy} onClose={() => setEditing(null)}>
        <form className="r4-library-form" onSubmit={saveEdit}>
          {editing.kind === "folder" ? <label>{l("Folder name", "Mappenavn")}
            <input required maxLength={80} value={editing.name} onChange={e => setEditing({...editing, name: e.target.value})} />
          </label> : <>
            <label>{l("Message title", "Meldingstittel")}
              <input required maxLength={120} value={editing.title} onChange={e => setEditing({...editing, title: e.target.value})} />
            </label>
            <label>{l("Message language", "Meldingsspråk")}
              <select value={editing.language} onChange={e => setEditing({...editing, language: e.target.value})}>{langs.map(([id, name]) => <option key={id} value={id}>{id === "other" ? l("Other", "Annet") : name}</option>)}</select>
            </label>
            <label>{l("Message", "Melding")}
              <textarea required rows={6} maxLength={4000} value={editing.text} onChange={e => setEditing({...editing, text: e.target.value})} />
            </label>
          </>}
          {editError && <p role="alert">{errorText(editError)}</p>}
          <div className="r4-library-actions">
            <button className="status-button" disabled={editBusy}>{editBusy ? l("Saving…", "Lagrer…") : l("Save changes", "Lagre endringer")}</button>
            <button type="button" className="status-button r4-library-secondary" disabled={editBusy} onClick={() => setEditing(null)}>{l("Cancel", "Avbryt")}</button>
          </div>
        </form>
      </LibraryModal>}

      <section className="r4-library-panel">
        <h2>{l("Browse the library", "Bla i biblioteket")}</h2>
        <div className="r4-library-filters">
          <label>{l("Search messages and folders", "Søk i meldinger og mapper")}
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} />
          </label>
          <label>{l("Language", "Språk")}
            <select value={filterLanguage} onChange={e => setFilterLanguage(e.target.value)}>
              <option value="">{l("All languages", "Alle språk")}</option>
              {langs.map(([id, name]) => <option key={id} value={id}>{id === "other" ? l("Other", "Annet") : name}</option>)}
            </select>
          </label>
        </div>
        {loadError ? <div role="alert"><p>{errorText(loadError)}</p><button type="button" className="status-button" onClick={() => void refresh()}>{l("Try again", "Prøv igjen")}</button></div> :
          !catalogue ? <p role="status">{l("Loading library…", "Laster biblioteket…")}</p> :
          !filtered.length ? <p>{folders.length ? l("No matching messages.", "Ingen meldinger samsvarer med søket.") : l("The library is new. Be the first to contribute!", "Biblioteket er nytt. Bli den første til å bidra!")}</p> : null}
        {copyStatus === "error" && <p role="alert">{l("Could not copy automatically. Select and copy the text manually.", "Kunne ikke kopiere automatisk. Marker og kopier teksten manuelt.")}</p>}
        <div className="r4-library-folders">
          {catalogue && categories.map(([id, english, norwegian]) => {
            const roots = filtered.filter(folder => folder.category === id);
            if (filtering && !roots.length) return null;
            const key = "category:" + id;
            const expanded = expandedFor(key);
            return <section className="intro-card r4-library-folder r4-library-category" key={id}>
              <h3><button type="button" className="r4-library-disclosure" aria-expanded={expanded} onClick={() => toggleFolder(key)}>
                <FolderIcon/><span className="r4-library-folder-label">{l(english, norwegian)}<small>{countLabel(roots.reduce((sum, folder) => sum + countMessages(folder), 0))}</small></span><Chevron/>
              </button></h3>
              {expanded && <div className="r4-library-category-content">
                {roots.length ? roots.map(folder => renderFolder(folder)) : <p className="r4-library-empty">{l("No messages yet.", "Ingen meldinger ennå.")}</p>}
              </div>}
            </section>;
          })}
        </div>
        <p aria-live="polite" className="r4-library-sr">{copyStatus && copyStatus !== "error" ? l("Message copied", "Meldingen er kopiert") : ""}</p>
      </section>
    </main>
  );
}
