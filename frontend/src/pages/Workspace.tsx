import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, NavLink, Navigate, useLocation } from "react-router-dom";
import { useAuth, useUser, UserButton } from "@clerk/react";
import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertTriangle, BookOpen, Check, ChevronRight, Clock3, FileText, FolderOpen, History, LayoutDashboard, Loader2, LogOut, Menu, Plus, Search, Settings, ShieldCheck, Sparkles, UploadCloud, X } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiUpload } from "@/lib/api";
import type { ChangeHistory, Commitment, Conflict, DashboardSummary, DocumentRecord, SettingsResponse } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const navItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/documents", label: "Documents", icon: FolderOpen },
  { href: "/commitments", label: "Commitments", icon: BookOpen },
  { href: "/conflicts", label: "Conflicts", icon: AlertTriangle },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

function formatDate(value?: string | null) {
  if (!value) return "No deadline";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function statusTone(value: string) {
  if (["completed", "confirmed", "ready", "resolved"].includes(value)) return "bg-[#DCEBDD] text-[#315B3A] border-[#BBD4BD]";
  if (["unresolved", "error", "needs_ocr"].includes(value)) return "bg-[#F2DEDF] text-[#854952] border-[#E5BFC3]";
  return "bg-[#F5E7C5] text-[#69552B] border-[#E6D3A0]";
}

function LoadingRow({ label = "Loading workspace data…" }: { label?: string }) {
  return <div className="flex items-center gap-3 py-8 text-sm text-[#687386]" data-testid="loading-state"><Loader2 className="size-4 animate-spin text-[#8DAA91]" />{label}</div>;
}

function ErrorRow() {
  return <div className="rounded-xl border border-[#E5BFC3] bg-[#F2DEDF] p-4 text-sm text-[#854952]" data-testid="data-error-state">This section could not be loaded. Try refreshing the page.</div>;
}

function WorkspaceShell({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const [mobileNav, setMobileNav] = useState(false);
  const location = useLocation();
  if (!isLoaded) return <div className="grid min-h-svh place-items-center bg-[#F8F7F3] text-[#687386]" data-testid="workspace-auth-loading">Loading your workspace…</div>;
  if (!isSignedIn) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  return (
    <div className="min-h-svh bg-[#F8F7F3] text-[#23334D]" data-testid="workspace-shell">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-[#E4E7E1] bg-white lg:flex lg:flex-col" data-testid="desktop-sidebar">
        <SidebarContent pathname={location.pathname} onNavigate={() => undefined} />
      </aside>
      {mobileNav && <div className="fixed inset-0 z-40 bg-[#23334D]/20 lg:hidden" onClick={() => setMobileNav(false)} data-testid="mobile-nav-overlay" />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r border-[#E4E7E1] bg-white transition-transform lg:hidden ${mobileNav ? "translate-x-0" : "-translate-x-full"}`} data-testid="mobile-sidebar">
        <SidebarContent pathname={location.pathname} onNavigate={() => setMobileNav(false)} />
      </aside>
      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-[#E4E7E1] bg-[#F8F7F3]/95 px-5 backdrop-blur sm:px-8" data-testid="workspace-header">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileNav(true)} aria-label="Open navigation" data-testid="mobile-nav-open-button"><Menu /></Button>
            <div className="hidden text-sm text-[#687386] sm:block" data-testid="header-context">Student workspace <span className="mx-2 text-[#B5BCAF]">/</span> {pageTitle(location.pathname)}</div>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden text-right sm:block" data-testid="header-user-name"><span className="block text-sm font-medium">{user?.firstName || "Student"}</span><span className="block text-xs text-[#687386]">Personal workspace</span></span>
            <UserButton />
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-10" data-testid="workspace-main">{children}</main>
      </div>
    </div>
  );
}

function SidebarContent({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return (
    <div className="flex h-full flex-col px-5 py-6">
      <Link to="/" onClick={onNavigate} className="mb-12 flex items-center gap-3" data-testid="sidebar-brand-link">
        <span className="grid size-9 place-items-center rounded-xl bg-[#8DAA91] text-lg font-bold text-[#23334D]">C</span>
        <span><span className="block text-[15px] font-semibold tracking-tight">CommitmentOS</span><span className="block text-[10px] uppercase tracking-[0.18em] text-[#687386]">Academic intelligence</span></span>
      </Link>
      <nav className="space-y-1" aria-label="Main navigation" data-testid="main-navigation">
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9AA4A2]">Workspace</p>
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return <NavLink key={href} to={href} onClick={onNavigate} className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${active ? "bg-[#E7EFE7] font-medium text-[#315B3A]" : "text-[#687386] hover:bg-[#F4F6F1] hover:text-[#23334D]"}`} data-testid={`nav-${label.toLowerCase()}-link`}><Icon className={`size-[17px] ${active ? "text-[#63876A]" : "text-[#9AA4A2] group-hover:text-[#63876A]"}`} /><span>{label}</span>{label === "Conflicts" && <span className="ml-auto size-1.5 rounded-full bg-[#C77B84]" data-testid="conflict-nav-indicator" />}</NavLink>;
        })}
      </nav>
      <div className="mt-auto rounded-2xl border border-[#D9E1D8] bg-[#F4F8F1] p-4" data-testid="evidence-principle-card">
        <ShieldCheck className="mb-3 size-5 text-[#63876A]" />
        <p className="text-xs font-semibold text-[#315B3A]">Evidence first</p>
        <p className="mt-1 text-xs leading-5 text-[#687386]">Every extracted commitment stays connected to its source page.</p>
      </div>
    </div>
  );
}

function pageTitle(pathname: string) {
  return navItems.find((item) => item.href !== "/" && pathname.startsWith(item.href))?.label || "Dashboard";
}

function DashboardPage() {
  const summary = useQuery({ queryKey: ["dashboard"], queryFn: () => apiGet<DashboardSummary>("/commitmentos/dashboard") });
  const commitments = useQuery({ queryKey: ["commitments"], queryFn: () => apiGet<Commitment[]>("/commitmentos/commitments") });
  const conflicts = useQuery({ queryKey: ["conflicts"], queryFn: () => apiGet<Conflict[]>("/commitmentos/conflicts") });
  const docs = useQuery({ queryKey: ["documents"], queryFn: () => apiGet<DocumentRecord[]>("/commitmentos/documents") });
  const values = summary.data;
  const upcoming = [...(commitments.data || [])].filter((item) => item.due_date).sort((a, b) => (a.due_date || "").localeCompare(b.due_date || "")).slice(0, 4);
  return (
    <div className="space-y-8" data-testid="dashboard-page">
      <PageIntro eyebrow="Overview" title="Good morning, stay ahead of what matters." description="A grounded view of your academic commitments, source evidence, and open decisions." action={<Link to="/documents" className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#8DAA91] px-3 text-sm font-medium text-[#23334D] hover:bg-[#7F9E84]" data-testid="dashboard-upload-link"><Plus className="size-4" /> Add document</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5" data-testid="dashboard-metrics">
        <MetricCard label="Documents" value={values?.total_documents ?? "—"} detail="Uploaded sources" icon={FolderOpen} tone="sage" />
        <MetricCard label="Commitments" value={values?.total_commitments ?? "—"} detail="Extracted responsibilities" icon={BookOpen} tone="blue" />
        <MetricCard label="Due soon" value={values?.upcoming_deadlines ?? "—"} detail="With a known deadline" icon={Clock3} tone="amber" />
        <MetricCard label="Conflicts" value={values?.unresolved_conflicts ?? "—"} detail="Awaiting your decision" icon={AlertTriangle} tone="rose" />
        <MetricCard label="Needs review" value={values?.awaiting_confirmation ?? "—"} detail="Not yet confirmed" icon={ShieldCheck} tone="sage" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <Card className="border-[#E4E7E1] shadow-[0_8px_30px_rgba(35,51,77,0.04)]" data-testid="upcoming-overview-card">
          <CardHeader className="border-b border-[#EDF0EB] pb-5"><div className="flex items-start justify-between"><div><CardTitle className="text-lg">Today’s academic overview</CardTitle><CardDescription className="mt-1">Upcoming work ordered by the dates your sources provide.</CardDescription></div><span className="rounded-lg bg-[#E7EFE7] px-2.5 py-1 text-xs font-medium text-[#315B3A]" data-testid="overview-date">{values?.today || "Today"}</span></div></CardHeader>
          <CardContent className="pt-2">{commitments.isLoading ? <LoadingRow /> : commitments.isError ? <ErrorRow /> : upcoming.length ? <div className="divide-y divide-[#EDF0EB]">{upcoming.map((item) => <div className="flex items-center justify-between gap-4 py-4" key={item.id} data-testid={`upcoming-commitment-${item.id}`}><div className="min-w-0"><div className="flex items-center gap-2"><span className="truncate text-sm font-medium">{item.title}</span><Badge variant="outline" className="hidden border-[#D9E1D8] text-[10px] sm:inline-flex">{item.category}</Badge></div><p className="mt-1 truncate text-xs text-[#687386]">{item.subject || item.course_code || "Academic commitment"} · Source evidence attached</p></div><span className="shrink-0 text-sm font-semibold text-[#315B3A]">{formatDate(item.due_date)}</span></div>)}</div> : <EmptyState icon={BookOpen} title="No commitments yet" description="Upload a source document to find your first academic responsibility." actionLabel="Upload a document" actionHref="/documents" />}</CardContent>
        </Card>
        <Card className="border-[#E4E7E1] shadow-[0_8px_30px_rgba(35,51,77,0.04)]" data-testid="dashboard-activity-card"><CardHeader><CardTitle className="text-lg">Recent activity</CardTitle><CardDescription>What changed in your workspace.</CardDescription></CardHeader><CardContent className="space-y-4">{docs.isLoading ? <LoadingRow /> : docs.isError ? <ErrorRow /> : <><ActivityItem icon={FileText} title={`${docs.data?.length || 0} source documents`} detail="Documents in your library" /><ActivityItem icon={AlertTriangle} title={`${conflicts.data?.filter((item) => item.status === "unresolved").length || 0} unresolved conflicts`} detail="Evidence needs your review" tone="rose" /><ActivityItem icon={Sparkles} title={values?.provider_mode === "llm" ? "AI extraction connected" : "Extraction needs configuration"} detail={values?.provider_mode === "llm" ? "Using gpt-5.4" : "MOCK fallback is clearly labeled"} tone={values?.provider_mode === "llm" ? "sage" : "amber"} /></>}</CardContent></Card>
      </div>
    </div>
  );
}

function DocumentsPage() {
  const queryClient = useQueryClient();
  const docs = useQuery({ queryKey: ["documents"], queryFn: () => apiGet<DocumentRecord[]>("/commitmentos/documents") });
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useMutation({ mutationFn: (file: File) => apiUpload<DocumentRecord>("/commitmentos/documents", file), onSuccess: (doc) => { toast.success(`${doc.filename} is ready to review`); void queryClient.invalidateQueries({ queryKey: ["documents"] }); void queryClient.invalidateQueries({ queryKey: ["dashboard"] }); }, onError: () => toast.error("The PDF could not be uploaded") });
  const extract = useMutation({ mutationFn: (id: string) => apiPost<{ provider: string; commitments: Commitment[]; conflicts: Conflict[] }>(`/commitmentos/documents/${id}/extract`), onSuccess: (result) => { toast.success(`${result.commitments.length} commitments extracted`); void queryClient.invalidateQueries({ queryKey: ["documents"] }); void queryClient.invalidateQueries({ queryKey: ["commitments"] }); void queryClient.invalidateQueries({ queryKey: ["conflicts"] }); void queryClient.invalidateQueries({ queryKey: ["dashboard"] }); }, onError: () => toast.error("Extraction could not be completed") });
  const remove = useMutation({ mutationFn: (id: string) => apiDelete<void>(`/commitmentos/documents/${id}`), onSuccess: () => { toast.success("Document removed"); void queryClient.invalidateQueries({ queryKey: ["documents"] }); void queryClient.invalidateQueries({ queryKey: ["dashboard"] }); } });
  const handleFile = (file?: File) => { if (!file) return; if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return toast.error("Please choose a PDF file"); upload.mutate(file); };
  const onInput = (event: ChangeEvent<HTMLInputElement>) => handleFile(event.target.files?.[0]);
  return <div className="space-y-8" data-testid="documents-page"><PageIntro eyebrow="Source library" title="Documents" description="Upload the syllabi, notices, and timetables behind your commitments." action={<Button onClick={() => inputRef.current?.click()} data-testid="documents-upload-button"><UploadCloud className="size-4" /> Upload PDF</Button>} />
    <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={onInput} data-testid="document-file-input" />
    <div className={`rounded-2xl border border-dashed p-8 text-center transition-colors sm:p-12 ${dragging ? "border-[#8DAA91] bg-[#E7EFE7]" : "border-[#BFCDBF] bg-white"}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); handleFile(event.dataTransfer.files[0]); }} data-testid="document-upload-dropzone"><div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#E7EFE7] text-[#63876A]"><UploadCloud className="size-6" /></div><h2 className="mt-4 text-base font-semibold">Drop a PDF here, or browse your files</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#687386]">CommitmentOS extracts selectable text and preserves page references. Maximum file size is 15 MB.</p><Button variant="outline" className="mt-5" onClick={() => inputRef.current?.click()} data-testid="document-browse-button">Browse files</Button>{upload.isPending && <p className="mt-4 text-xs text-[#63876A]" data-testid="document-upload-progress">Uploading and preparing your source…</p>}</div>
    <Card className="border-[#E4E7E1]" data-testid="document-library-card"><CardHeader><CardTitle className="text-lg">Your source library</CardTitle><CardDescription>Original files remain available for evidence review.</CardDescription></CardHeader><CardContent>{docs.isLoading ? <LoadingRow /> : docs.isError ? <ErrorRow /> : docs.data?.length ? <div className="space-y-3">{docs.data.map((doc) => <div className="flex flex-col gap-4 rounded-xl border border-[#EDF0EB] p-4 sm:flex-row sm:items-center sm:justify-between" key={doc.id} data-testid={`document-row-${doc.id}`}><div className="flex min-w-0 items-center gap-3"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#F2DEDF] text-[#854952]"><FileText className="size-5" /></div><div className="min-w-0"><p className="truncate text-sm font-medium">{doc.filename}</p><p className="mt-1 text-xs text-[#687386]">Uploaded {formatTimestamp(doc.upload_timestamp)} · {doc.page_count} pages</p></div></div><div className="flex items-center gap-2 sm:justify-end"><Badge variant="outline" className={statusTone(doc.extraction_status)}>{doc.extraction_status === "not_started" ? "Ready to extract" : doc.extraction_status.replace("_", " ")}</Badge>{doc.extraction_status === "not_started" && <Button size="sm" onClick={() => extract.mutate(doc.id)} disabled={extract.isPending} data-testid={`document-extract-button-${doc.id}`}><Sparkles className="size-3.5" /> Extract</Button>}<Button variant="ghost" size="icon-sm" aria-label={`Delete ${doc.filename}`} onClick={() => { if (window.confirm(`Delete ${doc.filename}?`)) remove.mutate(doc.id); }} data-testid={`document-delete-button-${doc.id}`}><X className="size-4" /></Button></div></div>)}</div> : <EmptyState icon={FolderOpen} title="Your library is empty" description="Start with a syllabus or faculty notice. The original PDF will become the evidence layer for your commitments." actionLabel="Choose a PDF" onAction={() => inputRef.current?.click()} />}</CardContent></Card>
  </div>;
}

function CommitmentsPage() {
  const commitments = useQuery({ queryKey: ["commitments"], queryFn: () => apiGet<Commitment[]>("/commitmentos/commitments") });
  const docs = useQuery({ queryKey: ["documents"], queryFn: () => apiGet<DocumentRecord[]>("/commitmentos/documents") });
  const [search, setSearch] = useState("");
  const filtered = (commitments.data || []).filter((item) => `${item.title} ${item.subject || ""} ${item.course_code || ""}`.toLowerCase().includes(search.toLowerCase()));
  return <div className="space-y-8" data-testid="commitments-page"><PageIntro eyebrow="Academic workload" title="Commitments" description="Extracted responsibilities, always connected to their original source." /><Card className="border-[#E4E7E1]" data-testid="commitments-table-card"><CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle className="text-lg">All commitments</CardTitle><CardDescription>Search by title, subject, or course code.</CardDescription></div><div className="relative w-full sm:w-64"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#9AA4A2]" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search commitments" className="pl-9" data-testid="commitments-search-input" /></div></CardHeader><CardContent>{commitments.isLoading ? <LoadingRow /> : commitments.isError ? <ErrorRow /> : filtered.length ? <div className="space-y-3">{filtered.map((item) => { const source = docs.data?.find((doc) => doc.id === item.source_document_id); return <div className="rounded-xl border border-[#EDF0EB] p-4" key={item.id} data-testid={`commitment-row-${item.id}`}><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold">{item.title}</h3><Badge variant="outline" className="border-[#D9E1D8] text-[10px]">{item.category}</Badge><Badge variant="outline" className={statusTone(item.confirmation_status)}>{item.confirmation_status.replaceAll("_", " ")}</Badge></div><p className="mt-1 text-sm text-[#687386]">{item.subject || "Subject not identified"}{item.course_code ? ` · ${item.course_code}` : ""}</p></div><div className="text-left sm:text-right"><p className="text-sm font-semibold text-[#315B3A]">{formatDate(item.due_date || item.date_expression)}</p><p className="mt-1 text-xs text-[#687386]">Deadline from evidence</p></div></div><div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#EDF0EB] pt-3 text-xs text-[#687386]"><span className="inline-flex items-center gap-1.5"><FileText className="size-3.5" /> {source?.filename || "Source document"}</span><span>Updated {formatTimestamp(item.updated_at)}</span><span className="inline-flex items-center gap-1 text-[#63876A]"><ShieldCheck className="size-3.5" /> Evidence attached</span></div></div>; })}</div> : <EmptyState icon={BookOpen} title="No extracted commitments" description="Your commitments will appear here after you upload and extract a PDF." actionLabel="Go to documents" actionHref="/documents" />}</CardContent></Card></div>;
}

function ConflictsPage() {
  const queryClient = useQueryClient();
  const conflicts = useQuery({ queryKey: ["conflicts"], queryFn: () => apiGet<Conflict[]>("/commitmentos/conflicts") });
  const [selected, setSelected] = useState<Conflict | null>(null);
  const [manualValue, setManualValue] = useState("");
  const resolve = useMutation({ mutationFn: ({ id, decision, selected_value }: { id: string; decision: "first" | "second" | "manual" | "unresolved" | "separate"; selected_value?: string }) => apiPost<Conflict>(`/commitmentos/conflicts/${id}/resolve`, { decision, selected_value }), onSuccess: (result) => { setSelected(null); setManualValue(""); toast.success(result.status === "resolved" ? "Conflict resolved and history preserved" : "Conflict status updated"); ["conflicts", "commitments", "dashboard", "history"].forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] })); }, onError: () => toast.error("The conflict decision could not be saved") });
  const unresolved = (conflicts.data || []).filter((item) => item.status === "unresolved");
  return <div className="space-y-8" data-testid="conflicts-page"><PageIntro eyebrow="Evidence review" title="Conflicts" description="When sources disagree, CommitmentOS pauses and puts the decision in your hands." /><div className="rounded-2xl border border-[#E5BFC3] bg-[#F2DEDF] px-5 py-4 text-sm text-[#854952]" data-testid="conflicts-principle-banner"><div className="flex gap-3"><AlertTriangle className="mt-0.5 size-5 shrink-0" /><p><strong>No automatic resolution.</strong> Review the source pages below and explicitly choose a value, enter a confirmed value, keep the conflict open, or mark records as separate.</p></div></div><div className="space-y-4" data-testid="conflict-list">{conflicts.isLoading ? <LoadingRow /> : conflicts.isError ? <ErrorRow /> : unresolved.length ? unresolved.map((conflict) => <ConflictCard key={conflict.id} conflict={conflict} onReview={() => setSelected(conflict)} />) : <Card className="border-[#E4E7E1]"><CardContent><EmptyState icon={Check} title="No unresolved conflicts" description="When CommitmentOS finds contradictory evidence, it will appear here for your decision." /></CardContent></Card>}</div>{selected && <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}><DialogContent className="max-w-2xl" data-testid="conflict-review-dialog"><DialogHeader><DialogTitle>Review conflicting evidence</DialogTitle><DialogDescription>{selected.explanation}</DialogDescription></DialogHeader><div className="grid gap-3 md:grid-cols-2">{selected.values.map((value, index) => <div className="rounded-xl border border-[#E4E7E1] bg-[#FCFCFA] p-4" key={`${value.document_id}-${index}`} data-testid={`conflict-value-${index + 1}`}><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#687386]">Source {index + 1}</p><p className="mt-2 text-lg font-semibold text-[#315B3A]">{String(value.value)}</p><p className="mt-2 text-xs font-medium">{value.document_name} · page {value.page_number}</p><p className="mt-3 border-l-2 border-[#BFCDBF] pl-3 text-xs leading-5 text-[#687386]">“{value.supporting_text}”</p><Button className="mt-4 w-full" variant={index === 0 ? "default" : "outline"} onClick={() => resolve.mutate({ id: selected.id, decision: index === 0 ? "first" : "second" })} disabled={resolve.isPending} data-testid={`conflict-select-${index + 1}-button`}>Select this value</Button></div>)}</div><div className="space-y-2"><label className="text-sm font-medium" htmlFor="manual-conflict-value">Or enter a manually confirmed value</label><div className="flex gap-2"><Input id="manual-conflict-value" value={manualValue} onChange={(event) => setManualValue(event.target.value)} placeholder="e.g. 15 December 2026" data-testid="conflict-manual-value-input" /><Button variant="outline" onClick={() => resolve.mutate({ id: selected.id, decision: "manual", selected_value: manualValue })} disabled={!manualValue || resolve.isPending} data-testid="conflict-save-manual-button">Save value</Button></div></div><DialogFooter><Button variant="ghost" onClick={() => resolve.mutate({ id: selected.id, decision: "unresolved" })} data-testid="conflict-keep-unresolved-button">Keep unresolved</Button><Button variant="outline" onClick={() => resolve.mutate({ id: selected.id, decision: "separate" })} data-testid="conflict-mark-separate-button">Mark as separate</Button></DialogFooter></DialogContent></Dialog>}</div>;
}

function HistoryPage() {
  const history = useQuery({ queryKey: ["history"], queryFn: () => apiGet<ChangeHistory[]>("/commitmentos/history") });
  return <div className="space-y-8" data-testid="history-page"><PageIntro eyebrow="Audit trail" title="History" description="A chronological record of uploads, extraction, decisions, and commitment changes." /><Card className="border-[#E4E7E1]" data-testid="history-timeline-card"><CardHeader><CardTitle className="text-lg">Workspace timeline</CardTitle><CardDescription>Original values are never deleted when a conflict is resolved.</CardDescription></CardHeader><CardContent>{history.isLoading ? <LoadingRow /> : history.isError ? <ErrorRow /> : history.data?.length ? <div className="relative space-y-0">{history.data.map((item, index) => <div className="relative flex gap-4 pb-7" key={item.id} data-testid={`history-event-${item.id}`}><div className="relative flex w-6 shrink-0 justify-center"><span className="z-10 mt-1.5 grid size-3 rounded-full border-2 border-[#F8F7F3] bg-[#8DAA91] ring-1 ring-[#BFCDBF]" />{index < history.data.length - 1 && <span className="absolute top-4 h-full w-px bg-[#D9E1D8]" />}</div><div className="min-w-0"><p className="text-sm font-medium">{item.description}</p><div className="mt-1 flex flex-wrap gap-3 text-xs text-[#687386]"><span>{formatTimestamp(item.timestamp)}</span><span className="rounded bg-[#F0F1EC] px-1.5 py-0.5">{item.event_type.replaceAll("_", " ")}</span></div>{item.old_value !== undefined && <p className="mt-2 text-xs text-[#687386]">Previous: <span className="font-medium text-[#854952]">{String(item.old_value)}</span> → New: <span className="font-medium text-[#315B3A]">{String(item.new_value)}</span></p>}</div></div>)}</div> : <EmptyState icon={History} title="No activity yet" description="Your document and commitment history will build here as you work." />}</CardContent></Card></div>;
}

function SettingsPage() {
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => apiGet<SettingsResponse>("/commitmentos/settings") });
  const value = settings.data;
  return <div className="space-y-8" data-testid="settings-page"><PageIntro eyebrow="Workspace controls" title="Settings" description="Understand how CommitmentOS is configured for this workspace." /><div className="grid gap-6 lg:grid-cols-2"><Card className="border-[#E4E7E1]" data-testid="ai-settings-card"><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Sparkles className="size-5 text-[#63876A]" /> AI extraction</CardTitle><CardDescription>Structured output is validated before it becomes a commitment.</CardDescription></CardHeader><CardContent className="space-y-4">{settings.isLoading ? <LoadingRow /> : settings.isError ? <ErrorRow /> : <><InfoRow label="Provider" value={value?.provider || "—"} /><InfoRow label="Model" value={value?.model || "—"} /><InfoRow label="Status" value={value?.configured ? "Connected" : "MOCK fallback active"} badge={value?.configured ? "success" : "warning"} /><p className="rounded-xl bg-[#F5E7C5] p-3 text-xs leading-5 text-[#69552B]">{value?.configured ? "The managed LLM is ready for document extraction." : "Real extraction is not active until EMERGENT_LLM_KEY is configured. The fallback is labeled and never presented as AI."}</p></>}</CardContent></Card><Card className="border-[#E4E7E1]" data-testid="privacy-settings-card"><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><ShieldCheck className="size-5 text-[#63876A]" /> Data & access</CardTitle><CardDescription>Your academic sources are scoped to your signed-in account.</CardDescription></CardHeader><CardContent className="space-y-4"><InfoRow label="Document storage" value={value?.storage || "Local pod storage"} /><InfoRow label="MCP endpoint" value={value?.mcp_endpoint || "/mcp"} /><InfoRow label="Application version" value={value?.version || "0.1.0"} /><p className="rounded-xl bg-[#E1EAF3] p-3 text-xs leading-5 text-[#455E76]">MCP clients must provide an explicit user scope to every data tool. External calendar and messaging actions are not enabled.</p></CardContent></Card></div></div>;
}

function PageIntro({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between" data-testid={`${title.toLowerCase().replaceAll(" ", "-")}-page-intro`}><div><p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#63876A]">{eyebrow}</p><h1 className="text-3xl font-semibold tracking-[-0.03em] text-[#23334D] sm:text-4xl">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#687386]">{description}</p></div>{action}</div>;
}

function MetricCard({ label, value, detail, icon: Icon, tone }: { label: string; value: string | number; detail: string; icon: typeof FolderOpen; tone: "sage" | "blue" | "amber" | "rose" }) {
  const tones = { sage: "bg-[#E7EFE7] text-[#63876A]", blue: "bg-[#E1EAF3] text-[#58738D]", amber: "bg-[#F5E7C5] text-[#8A7138]", rose: "bg-[#F2DEDF] text-[#A15C65]" };
  return <Card className="border-[#E4E7E1] shadow-[0_8px_30px_rgba(35,51,77,0.03)]" data-testid={`metric-card-${label.toLowerCase().replaceAll(" ", "-")}`}><CardContent className="p-4"><div className={`mb-5 grid size-9 place-items-center rounded-xl ${tones[tone]}`}><Icon className="size-[18px]" /></div><p className="text-xs text-[#687386]">{label}</p><p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-[11px] text-[#9AA4A2]">{detail}</p></CardContent></Card>;
}

function ActivityItem({ icon: Icon, title, detail, tone = "sage" }: { icon: typeof FileText; title: string; detail: string; tone?: "sage" | "rose" | "amber" }) {
  const color = tone === "rose" ? "bg-[#F2DEDF] text-[#A15C65]" : tone === "amber" ? "bg-[#F5E7C5] text-[#8A7138]" : "bg-[#E7EFE7] text-[#63876A]";
  return <div className="flex gap-3" data-testid={`activity-${title.toLowerCase().replaceAll(" ", "-")}`}><div className={`grid size-8 shrink-0 place-items-center rounded-lg ${color}`}><Icon className="size-4" /></div><div><p className="text-sm font-medium">{title}</p><p className="mt-0.5 text-xs text-[#687386]">{detail}</p></div></div>;
}

function ConflictCard({ conflict, onReview }: { conflict: Conflict; onReview: () => void }) {
  return <Card className="border-[#E5BFC3] bg-white" data-testid={`conflict-card-${conflict.id}`}><CardContent className="p-5"><div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between"><div><div className="flex flex-wrap items-center gap-2"><Badge className="border-[#E5BFC3] bg-[#F2DEDF] text-[#854952]">Unresolved</Badge><span className="text-xs text-[#687386]">{conflict.field_name.replaceAll("_", " ")}</span></div><h2 className="mt-3 text-base font-semibold">{conflict.commitment_title}</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-[#687386]">{conflict.explanation}</p></div><Button onClick={onReview} data-testid={`conflict-review-button-${conflict.id}`}>Review conflict <ChevronRight className="size-4" /></Button></div><div className="mt-5 grid gap-3 md:grid-cols-2">{conflict.values.map((value, index) => <div className="rounded-xl border border-[#EDF0EB] bg-[#FCFCFA] p-3" key={`${value.document_id}-${index}`} data-testid={`conflict-source-summary-${conflict.id}-${index}`}><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9AA4A2]">Source {index + 1}</p><p className="mt-1 font-semibold text-[#315B3A]">{String(value.value)}</p><p className="mt-1 text-xs text-[#687386]">{value.document_name} · page {value.page_number}</p></div>)}</div></CardContent></Card>;
}

function InfoRow({ label, value, badge }: { label: string; value: string; badge?: "success" | "warning" }) {
  return <div className="flex items-center justify-between gap-4 border-b border-[#EDF0EB] pb-3 text-sm" data-testid={`settings-info-${label.toLowerCase().replaceAll(" ", "-")}`}><span className="text-[#687386]">{label}</span>{badge ? <Badge variant="outline" className={statusTone(badge === "success" ? "confirmed" : "needs_confirmation")}>{value}</Badge> : <span className="text-right font-medium">{value}</span>}</div>;
}

function EmptyState({ icon: Icon, title, description, actionLabel, actionHref, onAction }: { icon: typeof BookOpen; title: string; description: string; actionLabel?: string; actionHref?: string; onAction?: () => void }) {
  return <div className="flex flex-col items-center justify-center py-12 text-center" data-testid={`empty-state-${title.toLowerCase().replaceAll(" ", "-")}`}><div className="grid size-11 place-items-center rounded-2xl bg-[#F0F1EC] text-[#8DAA91]"><Icon className="size-5" /></div><h3 className="mt-4 text-sm font-semibold">{title}</h3><p className="mt-1 max-w-sm text-sm leading-6 text-[#687386]">{description}</p>{actionLabel && (actionHref ? <Link to={actionHref} className="mt-5 inline-flex h-8 items-center rounded-lg bg-[#8DAA91] px-3 text-xs font-medium text-[#23334D]" data-testid="empty-state-action-link">{actionLabel}</Link> : <Button className="mt-5" size="sm" onClick={onAction} data-testid="empty-state-action-button">{actionLabel}</Button>)}</div>;
}

export default function Workspace() {
  const pathname = useLocation().pathname;
  let page: ReactNode = <DashboardPage />;
  if (pathname.startsWith("/documents")) page = <DocumentsPage />;
  if (pathname.startsWith("/commitments")) page = <CommitmentsPage />;
  if (pathname.startsWith("/conflicts")) page = <ConflictsPage />;
  if (pathname.startsWith("/history")) page = <HistoryPage />;
  if (pathname.startsWith("/settings")) page = <SettingsPage />;
  return <WorkspaceShell>{page}</WorkspaceShell>;
}