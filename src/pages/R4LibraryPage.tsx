import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useI18n } from "../i18n/useI18n";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "../firebase";
import "./R4LibraryPage.css";

type Message = { id: string; title: string; text: string; language: string; publishedAt: string; signature: string };
type Folder = { id: string; name: string; category: string; parentId: string; messages: Message[]; children: Folder[] };
type Pending = { id: string; folder_name: string; category: string | null; parent_name: string | null; title: string; body: string; language: string; signature: string; published_at: string | null };
type Feedback = "" | "published" | "published_pending_review" | "pending";
type Catalogue = { version: number; folders: Folder[]; siteKey: string };
type Turnstile = {
  render: (element: HTMLElement, options: {
    sitekey: string; action: string; theme: "auto" | "dark" | "light"; callback: (token: string) => void;
    "expired-callback": () => void; "error-callback": () => void;
  }) => string;
  remove: (id: string) => void;
};
const apiPath = "/api/r4-library";
const categories = [["gaming","Gaming","Spill"],["work","Work and business","Jobb og næringsliv"],["customer-service","Customer service","Kundeservice"],["everyday","Everyday communication","Hverdagskommunikasjon"],["community","Communities and groups","Fellesskap og grupper"],["ascii-art","ASCII art","ASCII art"],["other","Other","Annet"]];
const countMessages = (folder: Folder): number => folder.messages.length + folder.children.reduce((sum, child) => sum + countMessages(child), 0);
type SortOrder = "newest" | "alphabetical";
const sortPreferenceKey = "r4-library-sort";
function initialSortOrder(): SortOrder {
  try { return localStorage.getItem(sortPreferenceKey) === "alphabetical" ? "alphabetical" : "newest"; }
  catch { return "newest"; }
}
const publicationTime = (item: Message): number => Date.parse(item.publishedAt) || 0;
const latestPublication = (folder: Folder): number => {
  let latest = 0;
  for (const message of folder.messages) latest = Math.max(latest, publicationTime(message));
  for (const child of folder.children) latest = Math.max(latest, latestPublication(child));
  return latest;
};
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
async function api<T>(action: string, body?: object, user?: User): Promise<T> {
  const headers: Record<string, string> = {};
  if (body) headers["Content-Type"] = "application/json";
  if (user) headers.Authorization = "Bearer " + await user.getIdToken();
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

function LibraryModal({ title, closeLabel, busy, onClose, children, compact = false, embedded = false, showClose = true }: {
  title: string; closeLabel: string; busy: boolean; onClose: () => void; children: React.ReactNode; compact?: boolean; embedded?: boolean; showClose?: boolean;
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
  }, [embedded]);
  if (embedded) return <section className="r4-library-panel r4-library-embedded-form" aria-labelledby={titleId}><h2 id={titleId}>{title}</h2>{children}</section>;
  return <dialog ref={ref} className={"r4-library-modal" + (compact ? " r4-library-modal-compact" : "")} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="r4-library-modal-inner">
      <header className="r4-library-modal-header">
        <h2 id={titleId}>{title}</h2>
        {showClose && <button type="button" className="r4-library-close" aria-label={closeLabel} disabled={busy} onClick={onClose}>×</button>}
      </header>
      {children}
    </div>
  </dialog>;
}
const libraryBase = "/r4/library";
// Updated native apps opt in explicitly; ordinary web visitors never issue these commands.
// The native navigation delegate consumes these exact HTTPS navigations without loading them.
function signalNativeContribution(action: "complete" | "close") {
  const url = new URL(window.location.href);
  url.searchParams.set("nativeAction", action);
  window.location.assign(url.toString());
}
const categoryColors: Record<string, string> = {
  gaming: "#72a9f8", work: "#a58af5", "customer-service": "#56b89c",
  everyday: "#d6a14d", community: "#ce83b4", "ascii-art": "#65c5cd", other: "#929fb7", contribute: "#a78bfa",
};
function LibraryIcon({ kind }: { kind: string }) {
  const paths: Record<string, React.ReactNode> = {
    gaming: <><rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 10v4m-2-2h4m5 0h.01m3 0h.01"/></>,
    work: <><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18m-11 0v2h4v-2"/></>,
    "customer-service": <><path d="M3 13v-2a9 9 0 0 1 18 0v2M21 17v1a3 3 0 0 1-3 3h-4"/><rect x="3" y="11" width="4" height="7" rx="2"/><rect x="17" y="11" width="4" height="7" rx="2"/></>,
    everyday: <><path d="M21 11a8 8 0 0 1-8 8H7l-4 3 1-5a8 8 0 0 1 0-12 8 8 0 0 1 6-2h3a8 8 0 0 1 8 8Z"/><path d="M8 11h8m-8 3h5"/></>,
    community: <><circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3m2-16a3 3 0 0 1 0 6m1 4a4 4 0 0 1 3 4v2"/></>,
    "ascii-art": <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m9 8-3 4 3 4m6-8 3 4-3 4m-3-8-2 8"/></>,
    contribute: <><circle cx="12" cy="12" r="9"/><path d="M12 8v8m-4-4h8"/></>,
    other: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/></>,
    folder: <><path d="M3 6h7l2 3h9v11H3z" fill="currentColor" fillOpacity=".10"/><path d="M3 9h18"/></>,
    message: <><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">{paths[kind] || paths.folder}</svg>;
}
function Tile({ to, title, count, kind }: { to: string; title: string; count: string; kind: string }) {
  return <Link className="r4-library-tile" to={to} style={{"--r4-tile-accent": categoryColors[kind] || "#d6a14d"} as React.CSSProperties}>
    <span className="r4-library-tile-icon"><LibraryIcon kind={kind}/></span>
    <span className="r4-library-tile-title">{title}</span>
    <span className="r4-library-tile-count">{count}</span>
  </Link>;
}
type EditTarget = { kind: "message"; id: string; title: string; text: string; language: string; signature: string } | { kind: "folder"; id: string; name: string };

export default function R4LibraryPage() {
  const { lang } = useI18n();
  const en = lang === "en";
  const l = (english: string, norwegian: string) => en ? english : norwegian;
  const { search, pathname } = useLocation();
  const navigate = useNavigate();
  const manage = new URLSearchParams(search).get("manage") === "1";
  const embedded = !manage && pathname === libraryBase && new URLSearchParams(search).get("app") === "contribute";
  const nativeContribution = embedded && new URLSearchParams(search).get("native") === "1";
  const path = pathname.slice(libraryBase.length).split("/").filter(Boolean);
  const [routeCategory = "", routeFolder = "", routePart = "", routeFourth = "", routeFifth = ""] = path;
  const routeSubfolder = routePart === "message" ? "" : routePart;
  const routeMessage = routePart === "message" ? routeFourth : routeFourth === "message" ? routeFifth : "";
  const linkTo = (categoryId = "", rootId = "", childId = "", messageId = "") =>
    libraryBase + [categoryId, rootId, childId, ...(messageId ? ["message", messageId] : [])].filter(Boolean).map(encodeURIComponent).map(part => "/" + part).join("") + (manage ? "?manage=1" : "");
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [filterLanguage, setFilterLanguage] = useState("");
  const [sortOrder, setSortOrder] = useState<SortOrder>(initialSortOrder);
  useEffect(() => { try { localStorage.setItem(sortPreferenceKey, sortOrder); } catch { /* preference is optional */ } }, [sortOrder]);
  const [showForm, setShowForm] = useState(embedded);
  const [category, setCategory] = useState("");
  const [folderId, setFolderId] = useState("");
  const [subfolderChoice, setSubfolderChoice] = useState("");
  const [newSubfolder, setNewSubfolder] = useState("");
  const [newFolder, setNewFolder] = useState("");
  const [title, setTitle] = useState("");
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState("");
  const [language, setLanguage] = useState("en");
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  const [verificationError, setVerificationError] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>("");
  useEffect(() => {
    if (!embedded || !feedback) return;
    window.scrollTo(0, 0);
    if (nativeContribution) signalNativeContribution("complete");
  }, [embedded, feedback, nativeContribution]);
  function closeConfirmation() {
    if (nativeContribution) signalNativeContribution("close");
    else setFeedback("");
  }
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [adminChecked, setAdminChecked] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const [adminError, setAdminError] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [editError, setEditError] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const isAdmin = manage && !!adminUser;
  const folders = catalogue?.folders || [];
  const siteKey = catalogue?.siteKey || "";
  const categoryName = (id: string) => { const cat = categories.find(item => item[0] === id); return cat ? l(cat[1], cat[2]) : id; };
  const activeCategory = categories.find(item => item[0] === routeCategory);
  const activeRoot = folders.find(folder => folder.id === routeFolder && folder.category === routeCategory);
  const activeChild = activeRoot?.children.find(folder => folder.id === routeSubfolder);
  const activeFolder = activeChild || activeRoot;
  const activeMessage = activeFolder?.messages.find(item => item.id === routeMessage);
  const validShape = path.length <= 5 && (path.length < 4 || (routePart === "message" && path.length === 4) || (routeFourth === "message" && path.length === 5));
  const invalidPath = !!catalogue && (!validShape || (!!routeCategory && !activeCategory) || (!!routeFolder && !activeRoot) || (!!routeSubfolder && !activeChild) || (!!routeMessage && !activeMessage) || (routePart === "message" && !routeMessage));
  const parentLink = routeMessage ? linkTo(routeCategory, routeFolder, routeSubfolder) : routeSubfolder ? linkTo(routeCategory, routeFolder) : routeFolder ? linkTo(routeCategory) : linkTo();
  const categoryFolders = folders.filter(folder => folder.category === category);
  const selectedFolder = categoryFolders.find(folder => folder.id === folderId);
  function chooseCategory(value: string) { setCategory(value); setFolderId(""); setNewFolder(""); setSubfolderChoice(""); setNewSubfolder(""); }
  function chooseFolder(value: string) { setFolderId(value); setNewFolder(""); setSubfolderChoice(""); setNewSubfolder(""); }
  function openContribution() {
    chooseCategory(activeCategory ? routeCategory : "");
    setFolderId(activeRoot?.id || "");
    setSubfolderChoice(activeChild?.id || "");
    setFeedback(""); setError(""); setShowForm(true);
  }
  useEffect(() => { setQuery(""); setFilterLanguage(""); setCopyStatus(""); }, [pathname]);
  const errorText = (code: string) => {
    switch (code) {
      case "invalid_signature": return l("Use a single-line signature of up to 60 characters.", "Bruk en signatur på én linje, med maks 60 tegn.");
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
    setAdminUser(null); setAdminChecked(false); setPending([]); setAdminError(""); setEditing(null); setShowForm(embedded);
    if (!manage) return;
    let active = true;
    let generation = 0;
    const unsubscribe = onAuthStateChanged(auth, async user => {
      const current = ++generation;
      setAdminUser(null); setPending([]); setAdminError(""); setEditing(null); setShowForm(false);
      setAdminChecked(false);
      if (!user) { setAdminChecked(true); return; }
      try {
        const data = await api<{pending: Pending[]}>("pending", undefined, user);
        if (active && generation === current) { setAdminUser(user); setPending(data.pending); }
      } catch (err) {
        if (active && generation === current) setAdminError(code(err));
      } finally {
        if (active && generation === current) setAdminChecked(true);
      }
    });
    return () => { active = false; unsubscribe(); };
  }, [manage, embedded]);
  // The native app supplies an explicitly selected draft in memory, never in the URL.
  // Consume it once, including if the WebView finished before this effect was attached.
  useEffect(() => {
    if (!embedded) return;
    const bridge = window as Window & { r4ContributionDraft?: unknown };
    const receive = () => {
      const draft = bridge.r4ContributionDraft;
      delete bridge.r4ContributionDraft;
      if (!draft || typeof draft !== "object") return;
      const item = draft as { title?: unknown; text?: unknown };
      if (typeof item.title !== "string" || typeof item.text !== "string") return;
      setTitle(item.title); setMessage(item.text); setConsent(false); setShowForm(true);
    };
    window.addEventListener("r4:contribution-draft", receive);
    receive();
    return () => window.removeEventListener("r4:contribution-draft", receive);
  }, [embedded]);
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
        sitekey: siteKey, action: "r4_submit",
        theme: embedded ? (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light") : "auto",
        callback: value => { if (active) { setToken(value); setVerificationError(false); } },
        "expired-callback": () => { if (active) setToken(""); },
        "error-callback": () => { if (active) { setToken(""); setVerificationError(true); } },
      });
    }).catch(() => { if (active) setVerificationError(true); });
    return () => { active = false; if (widget && widgetId !== undefined) widget.remove(widgetId); };
  }, [showForm, siteKey, isAdmin, manage, challenge, embedded]);

  async function reloadPending(user: User) {
    const data = await api<{pending: Pending[]}>("pending", undefined, user);
    setPending(data.pending);
  }
  async function moderate(id: string, decision: "approve" | "reject" | "remove") {
    if (!adminUser) return;
    if (decision !== "approve" && !window.confirm(l("Delete this message?", "Slette denne meldingen?"))) return;
    setAdminError(""); setAdminBusy(true);
    try {
      await api("moderate", { id, decision }, adminUser);
      await refresh(); await reloadPending(adminUser);
      if (decision !== "approve" && routeMessage === id) navigate(parentLink, {replace: true});
    } catch (err) { setAdminError(code(err)); }
    finally { setAdminBusy(false); }
  }
  async function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!editing || !isAdmin || !adminUser || editBusy) return;
    setEditBusy(true); setEditError("");
    try {
      if (editing.kind === "message") await api("edit", { id: editing.id, title: editing.title, text: editing.text, language: editing.language, signature: editing.signature }, adminUser);
      else await api("rename_folder", { id: editing.id, name: editing.name }, adminUser);
      await refresh(); await reloadPending(adminUser);
      setEditing(null);
    } catch (err) { setEditError(code(err)); }
    finally { setEditBusy(false); }
  }
  function startEdit(target: EditTarget) { setEditError(""); setEditing(target); }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || title.length > 120 || message.length > 4000 || (manage && !adminUser) || (!isAdmin && !token) || !category || !folderId || (folderId === "new" && !newFolder.trim()) || (folderId !== "new" && !selectedFolder)) return;
    const folder = folderId === "new" ? newFolder.trim() : selectedFolder?.name || "";
    setBusy(true); setError(""); setFeedback("");
    try {
      const result = await api<{status: "pending" | "published"; published?: boolean; folderId: string; targetId: string}>("submit",
        { category, folder, folderId: folderId === "new" ? "" : folderId, subfolder: subfolderChoice === "new" ? newSubfolder : "", subfolderId: subfolderChoice !== "new" ? subfolderChoice : "", title, text: message, language, signature, consent, token }, isAdmin ? adminUser ?? undefined : undefined);
      setTitle(""); setMessage(""); setConsent(false);
      setShowForm(false);
      const isPublic = result.status === "published" || result.published === true;
      setFeedback(result.status === "published" ? "published" : isPublic ? "published_pending_review" : "pending");
      if (isPublic) {
        await refresh();
        // Keep the embedded app at its trusted contribution URL.
        if (!embedded) navigate(linkTo(category, result.folderId, result.targetId === result.folderId ? "" : result.targetId));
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
  const term = query.trim().normalize("NFKC").toLowerCase();
  const exactSignature = term.startsWith("<") && term.endsWith(">") ? term.slice(1, -1).trim() : "";
  const filtering = !!routeCategory && (!!term || !!filterLanguage);
  const countLabel = (count: number) => count + " " + (count === 1 ? l("message", "melding") : l("messages", "meldinger"));
  const scopeRoots = activeFolder ? [activeFolder] : folders.filter(folder => !routeCategory || folder.category === routeCategory);
  type SearchHit = {item: Message; folder: Folder; rootId: string; childId: string; label: string};
  const hits: SearchHit[] = [];
  if (filtering) {
    const collect = (folder: Folder, rootId: string, childId: string, label: string) => {
      for (const item of folder.messages) {
        if ((!filterLanguage || item.language === filterLanguage) && (!term || (exactSignature ? (item.signature || "").normalize("NFKC").toLowerCase() === exactSignature : (label + " " + item.title + " " + item.text + " " + (item.signature || "")).normalize("NFKC").toLowerCase().includes(term)))) {
          hits.push({item, folder, rootId, childId, label});
        }
      }
      for (const child of folder.children) collect(child, rootId, child.id, label + " / " + child.name);
    };
    for (const folder of scopeRoots) {
      const root = folder.parentId ? activeRoot : folder;
      if (root) collect(folder, root.id, folder.parentId ? folder.id : "", [categoryName(folder.category), root.name, folder.parentId ? folder.name : ""].filter(Boolean).join(" / "));
    }
  }
  const collator = new Intl.Collator(en ? "en" : "nb", { sensitivity: "base", numeric: true });
  const compareMessages = (a: Message, b: Message) =>
    (sortOrder === "newest" ? publicationTime(b) - publicationTime(a) : 0) ||
    collator.compare(a.title, b.title) || a.id.localeCompare(b.id);
  const sortFolders = (items: Folder[]) => items.map(folder => ({folder, newest: latestPublication(folder)}))
    .sort((a,b) => (sortOrder === "newest" ? b.newest - a.newest : 0) ||
      collator.compare(a.folder.name, b.folder.name) || a.folder.id.localeCompare(b.folder.id))
    .map(entry => entry.folder);
  hits.sort((a,b) => compareMessages(a.item, b.item));
  const signatureLabel = (value: string) => value ? l("Contributed by", "Bidratt av") + " " + value : "";
  function renderMessageRow(item: Message, to: string, context?: string) {
    return <article className="r4-library-list-row" key={item.id}>
      <Link className="r4-library-message-link" to={to}>
        <span className="r4-library-file-icon"><LibraryIcon kind="message"/></span>
        <span className="r4-library-list-label"><strong>{item.title}</strong><small>{context ? context + " · " : ""}{languageName(item.language)}{item.signature ? " · " + signatureLabel(item.signature) : ""}</small></span>
      </Link>
      <button type="button" className="status-button r4-library-secondary" onClick={() => void copy(item)}>{copyStatus === item.id ? l("Copied!", "Kopiert!") : l("Copy", "Kopier")}</button>
    </article>;
  }
  const viewTitle = activeMessage?.title || activeFolder?.name || (activeCategory ? categoryName(routeCategory) : l("Explore the library", "Utforsk biblioteket"));
  const breadcrumbs = [
    {label: l("Library", "Bibliotek"), to: linkTo()},
    ...(activeCategory ? [{label: categoryName(routeCategory), to: linkTo(routeCategory)}] : []),
    ...(activeRoot ? [{label: activeRoot.name, to: linkTo(routeCategory, activeRoot.id)}] : []),
    ...(activeChild ? [{label: activeChild.name, to: linkTo(routeCategory, routeFolder, activeChild.id)}] : []),
    ...(activeMessage ? [{label: activeMessage.title, to: linkTo(routeCategory, routeFolder, routeSubfolder, activeMessage.id)}] : []),
  ];

  return (
    <main className={"page r4-library" + (embedded ? " r4-library-embedded" : "")}>
      {!embedded && <section className="fs-hero">
        <Link className="r4-library-back" to={routeCategory ? (invalidPath ? linkTo() : parentLink) : manage ? "/admin" : "/r4"}>← {routeCategory ? l("Back", "Tilbake") : manage ? l("Back to Admin", "Tilbake til Admin") : l("Back to R4", "Tilbake til R4")}</Link>
        <h1>R4 Community Message Library</h1>
        {!routeCategory && <><p>{l("Find ready-to-use messages, copy them for free or share your own templates with the community.", "Finn ferdige standardmeldinger, kopier dem gratis eller del dine egne med andre.")}</p><p>{l("No account or app required.", "Du trenger verken konto eller app.")}</p></>}
        {routeCategory && (!manage || isAdmin) && <button type="button" className="status-button" onClick={openContribution}>
          {isAdmin ? l("Add a message", "Legg til melding") : l("Contribute a message", "Bidra med en melding")}
        </button>}
      </section>}

      {embedded && !showForm && !feedback && <button type="button" className="status-button" onClick={openContribution}>{l("Contribute a message", "Bidra med en melding")}</button>}
      {manage && <section className="intro-card r4-library-panel">
        <h2>{l("Library management", "Administrasjon av biblioteket")}</h2>
        {!adminChecked ? <p role="status">{l("Checking administrator access…", "Kontrollerer administratortilgang…")}</p> : !isAdmin ? <>
          <p>{l("Sign in through the MCL admin area to manage the library.", "Logg inn via MCLs adminområde for å administrere biblioteket.")}</p>
          <Link className="primary-button" to="/admin">{l("Open MCL Admin", "Åpne MCL Admin")}</Link>
        </> : <>
          <button type="button" className="status-button r4-library-secondary" disabled={adminBusy} onClick={() => void (async () => {
            if (!adminUser) return;
            setAdminBusy(true); setAdminError("");
            try { await reloadPending(adminUser); await refresh(); }
            catch (err) { setAdminError(code(err)); }
            finally { setAdminBusy(false); }
          })()}>{l("Refresh contributions", "Oppdater innsendte meldinger")}</button>
          <h3>{l("Awaiting moderation", "Venter på moderering")} ({pending.length})</h3>
          {!pending.length && <p>{l("Nothing awaiting moderation.", "Ingen meldinger venter på moderering.")}</p>}
          {pending.map(item => <article key={item.id} className="r4-library-message">
            <strong>{item.title}</strong><small>{[item.category ? categoryName(item.category) : "", item.parent_name, item.folder_name].filter(Boolean).join(" / ")} · {languageName(item.language)}{item.signature ? " · " + signatureLabel(item.signature) : ""}</small>
            <small>{item.published_at ? l("Visible in the public library", "Synlig i det offentlige biblioteket") : l("Not yet public", "Ikke publisert ennå")}</small>
            {item.category === "ascii-art" ? <pre className="r4-library-ascii" dir="ltr">{item.body}</pre> : <p className="r4-library-message-text">{item.body}</p>}
            <div className="r4-library-actions">
              <button type="button" className="status-button" disabled={adminBusy} onClick={() => void moderate(item.id, "approve")}>{l("Approve", "Godkjenn")}</button>
              <button type="button" className="status-button r4-library-danger" disabled={adminBusy} onClick={() => void moderate(item.id, "reject")}>{item.published_at ? l("Remove", "Fjern") : l("Reject", "Avvis")}</button>
            </div>
          </article>)}
        </>}
        {adminError && <p role="alert">{errorText(adminError)}</p>}
      </section>}

      {showForm && (!manage || isAdmin) && <LibraryModal title={l("Share a reusable message", "Del en standardmelding")} closeLabel={l("Close", "Lukk")} busy={busy} embedded={embedded} onClose={() => setShowForm(false)}>
        <form className="r4-library-form" onSubmit={submit}>
          {embedded && loadError && <div role="alert"><p>{errorText(loadError)}</p><button type="button" className="status-button" onClick={() => void refresh()}>{l("Try again", "Prøv igjen")}</button></div>}
          {embedded && !catalogue && !loadError && <p role="status">{l("Loading library…", "Laster biblioteket…")}</p>}
          <label>{l("Main category (required)", "Hovedkategori (påkrevd)")}
            <select required value={category} onChange={e => chooseCategory(e.target.value)}>
              <option value="">{l("Choose a category", "Velg hovedkategori")}</option>
              {categories.map(([id, english, norwegian]) => <option key={id} value={id}>{l(english, norwegian)}</option>)}
            </select>
          </label>
          {category && <>
            <label>{l("Folder (required)", "Mappe (påkrevd)")}
              <select required value={folderId} onChange={e => chooseFolder(e.target.value)}>
                <option value="" disabled>{l("Select a folder", "Velg mappe")}</option>
                {categoryFolders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                <option value="new">{l("+ Create a new folder", "+ Opprett ny mappe")}</option>
              </select>
            </label>
            {folderId === "new" && <label>{l("New folder name (required)", "Navn på ny mappe (påkrevd)")}
              <input required maxLength={80} value={newFolder} onChange={e => setNewFolder(e.target.value)} placeholder={l("e.g. Kingshot", "f.eks. Kingshot")} />
            </label>}
            {folderId && <>
            <label>{l("Subfolder (optional)", "Undermappe (valgfritt)")}
              <select value={subfolderChoice} onChange={e => { setSubfolderChoice(e.target.value); setNewSubfolder(""); }}>
                <option value="">{l("No subfolder", "Ingen undermappe")}</option>
                <option value="new">{l("+ Create a new subfolder", "+ Opprett ny undermappe")}</option>
                {selectedFolder?.children.map(child => <option key={child.id} value={child.id}>{child.name}</option>)}
              </select>
            </label>
            {subfolderChoice === "new" && <label>{l("New subfolder name (required)", "Navn på ny undermappe (påkrevd)")}
              <input required maxLength={80} value={newSubfolder} onChange={e => setNewSubfolder(e.target.value)} placeholder={l("e.g. Alliance management", "f.eks. Allianseledelse")} />
            </label>}
            </>}
          </>}
          <label>{l("Message title (required)", "Meldingstittel (påkrevd)")}
            <input required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} />
            {title.length > 120 && <small role="alert">{l("Shorten the title to 120 characters or fewer.", "Forkort tittelen til maks 120 tegn.")}</small>}
          </label>
          <label>{l("Signature (optional)", "Signatur (valgfritt)")}
            <input maxLength={60} value={signature} onChange={e => setSignature(e.target.value)} placeholder={l("Your Alias", "Ditt alias")} />
            <small>{l("Your signature is public and searchable. Use a nickname, not private contact information. Signatures are not unique or verified.", "Signaturen vises offentlig og er søkbar. Bruk et kallenavn, ikke privat kontaktinformasjon. Signaturer er ikke unike eller verifiserte.")}</small>
          </label>
          <label>{l("Message language (required)", "Meldingsspråk (påkrevd)")}
            <select value={language} onChange={e => setLanguage(e.target.value)}>
              {langs.map(([id, name]) => <option key={id} value={id}>{id === "other" ? l("Other", "Annet") : name}</option>)}
            </select>
          </label>
          <label>{l("Message (required)", "Melding (påkrevd)")}
            <textarea className={category === "ascii-art" ? "r4-library-ascii-input" : undefined} required rows={6} maxLength={4000} value={message} onChange={e => setMessage(e.target.value)} />
            <small>{message.length} / 4000</small>
            {message.length > 4000 && <small role="alert">{l("Shorten the message to 4000 characters or fewer before submitting.", "Forkort meldingen til maks 4000 tegn før innsending.")}</small>}
          </label>
          <label className="r4-library-consent"><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} />
            <span>{l("I have the right to share this text and grant permission for public display and reuse. It does not contain personal or confidential information. (required)", "Jeg har rett til å dele teksten og gir tillatelse til offentlig visning og gjenbruk. Den inneholder ikke personopplysninger eller konfidensiell informasjon. (påkrevd)")}</span>
          </label>
          {!isAdmin && <><p>{l("Contributions are published immediately, reviewed afterwards and may be removed if they do not meet our community standards.", "Bidrag publiseres umiddelbart, modereres i etterkant og kan fjernes dersom de ikke oppfyller fellesskapets retningslinjer.")}</p>
            {!siteKey ? <p role="status">{l("Submissions are currently unavailable.", "Innsending er for øyeblikket utilgjengelig.")}</p> : <div ref={widgetRef} />}
            {verificationError && <button type="button" className="status-button" onClick={() => setChallenge(v => v + 1)}>{l("Retry verification", "Prøv verifisering på nytt")}</button>}
          </>}
          <button className="status-button" disabled={busy || title.length > 120 || message.length > 4000 || !catalogue || !category || !folderId || (folderId === "new" && !newFolder.trim()) || (folderId !== "new" && !selectedFolder) || (!isAdmin && !token)}>
            {busy ? l("Submitting…", "Sender…") : isAdmin ? l("Publish message", "Publiser melding") : l("Submit message", "Send inn melding")}
          </button>
          {error && <p role="alert">{errorText(error)}</p>}
        </form>
      </LibraryModal>}

      {feedback && !showForm && <LibraryModal compact embedded={embedded} showClose={false} title={feedback === "published" ? l("Message published", "Meldingen er publisert") : l("Thank you for contributing!", "Takk for ditt bidrag!")} closeLabel={l("Close", "Lukk")} busy={false} onClose={closeConfirmation}>
        <div className="r4-library-confirmation">
          <span className="r4-library-confirmation-check" aria-hidden="true">✓</span>
          <div role="status">
            <p>{feedback !== "pending" ? l("Your message is now available in the community library.", "Meldingen din er nå tilgjengelig i det offentlige biblioteket.") : l("Your message has been received and is awaiting approval.", "Meldingen er mottatt og venter på godkjenning.")}</p>
            {feedback === "published_pending_review" && <p className="r4-library-moderation-notice">{l("Your contribution will be reviewed by a moderator and may be removed if it does not meet our community standards.", "Bidraget ditt blir vurdert av en moderator og kan fjernes dersom det ikke oppfyller fellesskapets retningslinjer.")}</p>}
          </div>
          <button type="button" className="status-button" onClick={closeConfirmation}>{l("Close", "Lukk")}</button>
        </div>
      </LibraryModal>}

      {editing && isAdmin && <LibraryModal title={editing.kind === "folder" ? l("Rename folder", "Endre mappenavn") : l("Edit message", "Rediger melding")} closeLabel={l("Close", "Lukk")} busy={editBusy} onClose={() => setEditing(null)}>
        <form className="r4-library-form" onSubmit={saveEdit}>
          {editing.kind === "folder" ? <label>{l("Folder name", "Mappenavn")}
            <input required maxLength={80} value={editing.name} onChange={e => setEditing({...editing, name: e.target.value})} />
          </label> : <>
            <label>{l("Message title", "Meldingstittel")}
              <input required maxLength={120} value={editing.title} onChange={e => setEditing({...editing, title: e.target.value})} />
            </label>
            <label>{l("Signature (optional)", "Signatur (valgfritt)")}
              <input maxLength={60} value={editing.signature || ""} onChange={e => setEditing({...editing, signature: e.target.value})} />
            </label>
            <label>{l("Message language", "Meldingsspråk")}
              <select value={editing.language} onChange={e => setEditing({...editing, language: e.target.value})}>{langs.map(([id, name]) => <option key={id} value={id}>{id === "other" ? l("Other", "Annet") : name}</option>)}</select>
            </label>
            <label>{l("Message", "Melding")}
              <textarea className={routeCategory === "ascii-art" ? "r4-library-ascii-input" : undefined} required rows={6} maxLength={4000} value={editing.text} onChange={e => setEditing({...editing, text: e.target.value})} />
            </label>
          </>}
          {editError && <p role="alert">{errorText(editError)}</p>}
          <div className="r4-library-actions">
            <button className="status-button" disabled={editBusy}>{editBusy ? l("Saving…", "Lagrer…") : l("Save changes", "Lagre endringer")}</button>
            <button type="button" className="status-button r4-library-secondary" disabled={editBusy} onClick={() => setEditing(null)}>{l("Cancel", "Avbryt")}</button>
          </div>
        </form>
      </LibraryModal>}

      {!embedded && <section className="r4-library-panel r4-library-browser">
        {routeCategory && <div className="r4-library-breadcrumbs" aria-label={l("Current location", "Gjeldende plassering")}>
          {breadcrumbs.map((crumb, index) => <React.Fragment key={crumb.to}>
            {index > 0 && <span aria-hidden="true">/</span>}
            <span aria-current={index === breadcrumbs.length - 1 && !invalidPath ? "page" : undefined}>{crumb.label}</span>
          </React.Fragment>)}
        </div>}
        <div className="r4-library-view-heading">
          <h2>{viewTitle}</h2>
          {isAdmin && activeFolder && !activeMessage && !invalidPath && <button type="button" className="status-button r4-library-secondary" disabled={adminBusy} onClick={() => startEdit({kind:"folder",id:activeFolder.id,name:activeFolder.name})}>{l("Rename folder", "Endre mappenavn")}</button>}
        </div>
        {routeCategory === "gaming" && !invalidPath && <p className="r4-library-format-note">
          <strong>{l("Note on formatting:", "Om formatering:")}</strong>{" "}
          {l("Messages copied from mobile games may look unusual in a web browser. We recommend keeping the original text unchanged, as editing spaces or line breaks may affect how the message appears in the game.", "Meldinger kopiert fra mobilspill kan se annerledes ut i en nettleser. Vi anbefaler å beholde originalteksten uendret, da endringer i mellomrom eller linjeskift kan påvirke hvordan meldingen vises i spillet.")}
        </p>}
        {routeCategory && <div className="r4-library-filters">
          <label>{l("Search messages, folders and signatures", "Søk i meldinger, mapper og signaturer")}
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={activeFolder ? activeFolder.name : activeCategory ? categoryName(routeCategory) : l("Entire library", "Hele biblioteket")} />
          </label>
          <label>{l("Language", "Språk")}
            <select value={filterLanguage} onChange={e => setFilterLanguage(e.target.value)}>
              <option value="">{l("All languages", "Alle språk")}</option>
              {langs.map(([id, name]) => <option key={id} value={id}>{id === "other" ? l("Other", "Annet") : name}</option>)}
            </select>
          </label>
          <label>{l("Sort by", "Sortering")}
            <select value={sortOrder} onChange={e => setSortOrder(e.target.value === "alphabetical" ? "alphabetical" : "newest")}>
              <option value="newest">{l("Newest first", "Nyeste først")}</option>
              <option value="alphabetical">{l("Alphabetical", "Alfabetisk")}</option>
            </select>
          </label>
        </div>}
        {copyStatus === "error" && <p role="alert">{l("Could not copy automatically. Open the message and copy the text manually.", "Kunne ikke kopiere automatisk. Åpne meldingen og kopier teksten manuelt.")}</p>}
        {loadError ? <div role="alert"><p>{errorText(loadError)}</p><button type="button" className="status-button" onClick={() => void refresh()}>{l("Try again", "Prøv igjen")}</button></div> :
          !catalogue ? <p role="status">{l("Loading library…", "Laster biblioteket…")}</p> :
          invalidPath ? <div className="r4-library-empty"><p>{l("This folder or message is no longer available.", "Denne mappen eller meldingen er ikke lenger tilgjengelig.")}</p></div> :
          filtering ? <div className="r4-library-results">
            <div className="r4-library-view-heading"><h3>{l("Search results", "Søkeresultater")} ({hits.length})</h3><button type="button" className="status-button r4-library-secondary" onClick={() => {setQuery("");setFilterLanguage("");}}>{l("Clear filters", "Nullstill søk")}</button></div>
            {hits.length ? <div className="r4-library-message-list">{hits.map(hit => renderMessageRow(hit.item, linkTo(hit.folder.category, hit.rootId, hit.childId, hit.item.id), hit.label))}</div> : <p>{l("No matching messages.", "Ingen meldinger samsvarer med søket.")}</p>}
          </div> :
          activeMessage && activeFolder ? <article className="r4-library-message-card">
            <p className="r4-library-message-language">{languageName(activeMessage.language)}{activeMessage.signature ? " · " + signatureLabel(activeMessage.signature) : ""}</p>
            {routeCategory === "ascii-art" ? <pre className="r4-library-ascii" dir="ltr">{activeMessage.text}</pre> : <p className="r4-library-message-text" dir="auto">{activeMessage.text}</p>}
            <div className="r4-library-actions">
              <button type="button" className="status-button" onClick={() => void copy(activeMessage)}>{copyStatus === activeMessage.id ? l("Copied!", "Kopiert!") : l("Copy message", "Kopier melding")}</button>
              <a href={report(activeMessage, activeFolder)}>{l("Report", "Rapporter")}</a>
              {isAdmin && <>
                <button type="button" className="status-button r4-library-secondary" disabled={adminBusy} onClick={() => startEdit({kind:"message", ...activeMessage})}>{l("Edit", "Rediger")}</button>
                <button type="button" className="status-button r4-library-danger" disabled={adminBusy} onClick={() => void moderate(activeMessage.id, "remove")}>{l("Remove", "Fjern")}</button>
              </>}
            </div>
          </article> :
          <>
            {!activeCategory ? <div className="r4-library-tile-grid">
              {categories.map(([id, english, norwegian]) => <Tile key={id} to={linkTo(id)} title={l(english,norwegian)} kind={id} count={countLabel(folders.filter(folder => folder.category === id).reduce((sum, folder) => sum + countMessages(folder), 0))}/>)}
              {(!manage || isAdmin) && <button type="button" className="r4-library-tile r4-library-contribute-tile" style={{"--r4-tile-accent": categoryColors.contribute} as React.CSSProperties} onClick={openContribution}>
                <span className="r4-library-tile-icon"><LibraryIcon kind="contribute"/></span>
                <span className="r4-library-tile-title">{isAdmin ? l("Add a message", "Legg til melding") : l("Contribute a message", "Bidra med en melding")}</span>
                <span className="r4-library-tile-count">{l("Share a template", "Del en standardtekst")}</span>
              </button>}
            </div> : <>
              {(activeFolder ? activeFolder.children : scopeRoots).length > 0 && <div className="r4-library-tile-grid">
                {sortFolders(activeFolder ? activeFolder.children : scopeRoots).map(folder => <Tile key={folder.id} to={folder.parentId ? linkTo(routeCategory, folder.parentId, folder.id) : linkTo(routeCategory, folder.id)} title={folder.name} kind="folder" count={countLabel(countMessages(folder))}/>)}
              </div>}
              {activeFolder && activeFolder.messages.length > 0 && <div className="r4-library-message-list-section">
                <h3>{l("Messages", "Meldinger")} ({activeFolder.messages.length})</h3>
                <div className="r4-library-message-list">{[...activeFolder.messages].sort(compareMessages).map(item => renderMessageRow(item, linkTo(routeCategory, routeFolder, routeSubfolder, item.id)))}</div>
              </div>}
              {!(activeFolder ? countMessages(activeFolder) : scopeRoots.length) && <div className="r4-library-empty"><span className="r4-library-file-icon"><LibraryIcon kind="folder"/></span><p>{l("No messages yet. Be the first to contribute!", "Ingen meldinger ennå. Bli den første til å bidra!")}</p></div>}
            </>}
          </>}
        <p aria-live="polite" className="r4-library-sr">{copyStatus && copyStatus !== "error" ? l("Message copied", "Meldingen er kopiert") : ""}</p>
      </section>}
    </main>
  );
}
