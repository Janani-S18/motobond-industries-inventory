import { useMemo, useState } from "react";
import { CheckCircle2, Clock3, Eye, Inbox, Mail, Phone, Building2, Search, SearchX } from "lucide-react";
import { useInventory } from "@/lib/store";
import { api, errorMessage } from "@/lib/api";
import { ENQUIRY_STATUSES } from "@/lib/inventory";
import { fmtDateTime } from "@/lib/format";
import type { Enquiry, EnquiryStatus } from "@/lib/types";
import { Badge, Button, Card, EmptyState, KpiCard, Modal, PageHeader, PageSkeleton, Pagination, SortTh, compare, usePagination, useSort, useToast, type Tone } from "@/components/ui";

const STATUS_META: Record<EnquiryStatus, [Tone, string]> = {
  new: ["info", "New"],
  "in-progress": ["warning", "In Progress"],
  resolved: ["success", "Resolved"],
};
export const EnquiryBadge = ({ status }: { status: EnquiryStatus }) => <Badge tone={STATUS_META[status][0]}>{STATUS_META[status][1]}</Badge>;

type SortKey = "date" | "reference" | "name" | "status";
const STATUS_ORDER: Record<EnquiryStatus, number> = { new: 0, "in-progress": 1, resolved: 2 };

export default function Enquiries() {
  const { data, loading, mutate } = useInventory();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<EnquiryStatus | "all">("all");
  const [view, setView] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const { sort, onSort } = useSort<SortKey>("date", "desc");

  const all = useMemo(() => data?.enquiries ?? [], [data]);
  const counts = useMemo(() => Object.fromEntries(ENQUIRY_STATUSES.map((s) => [s, all.filter((e) => e.status === s).length])) as Record<EnquiryStatus, number>, [all]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all
      .filter((e) => status === "all" || e.status === status)
      .filter((e) => !q || [e.reference, e.name, e.email, e.phone, e.company, e.message].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => {
        const v = (e: Enquiry): string | number => ({ date: e.createdAt, reference: e.reference, name: e.name, status: STATUS_ORDER[e.status] })[sort.key];
        return compare(v(a), v(b), sort.dir);
      });
  }, [all, search, status, sort]);
  const pager = usePagination(rows, 10, `${search}|${status}|${sort.key}${sort.dir}`);
  if (loading || !data) return <PageSkeleton />;

  const current = all.find((e) => e.id === view) ?? null;

  const setEnquiryStatus = async (e: Enquiry, next: EnquiryStatus) => {
    if (next === e.status) return;
    setUpdating(e.id);
    try {
      await mutate(() => api.updateEnquiryStatus(e.id, next));
      toast({ tone: "success", title: "Enquiry status updated", text: `${e.reference} is now ${STATUS_META[next][1]}.` });
    } catch (err) {
      toast({ tone: "danger", title: "Status not updated", text: errorMessage(err) });
    } finally {
      setUpdating(null);
    }
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Customer requests" title="Enquiries" description="Enquiries submitted through the company website contact form. Update each enquiry's status as your team responds." />
      <div className="kpi-grid kpi-3">
        <KpiCard icon={Inbox} label="New" value={String(counts.new)} hint="Awaiting first response" tone="info" onClick={() => setStatus("new")} />
        <KpiCard icon={Clock3} label="In Progress" value={String(counts["in-progress"])} hint="Being handled" tone="warning" onClick={() => setStatus("in-progress")} />
        <KpiCard icon={CheckCircle2} label="Resolved" value={String(counts.resolved)} hint="Completed enquiries" tone="success" onClick={() => setStatus("resolved")} />
      </div>
      <div className="type-tabs" role="tablist">
        <button role="tab" aria-selected={status === "all"} className={status === "all" ? "on" : ""} onClick={() => setStatus("all")}>
          All <em>{all.length}</em>
        </button>
        {ENQUIRY_STATUSES.map((s) => (
          <button key={s} role="tab" aria-selected={status === s} className={`${status === s ? "on" : ""} e-${s}`} onClick={() => setStatus(s)}>
            <i />
            {STATUS_META[s][1]} <em>{counts[s]}</em>
          </button>
        ))}
      </div>
      <Card padded={false}>
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reference, name, email, company or message" aria-label="Search enquiries" />
          </div>
        </div>
        {all.length === 0 ? (
          <EmptyState icon={Inbox} title="No enquiries yet" text="Enquiries submitted from the website contact form will appear here with their reference numbers." />
        ) : rows.length === 0 ? (
          <EmptyState icon={SearchX} title="No enquiries match your filters" action={<Button variant="secondary" size="sm" onClick={() => { setSearch(""); setStatus("all"); }}>Clear filters</Button>} />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <SortTh k="reference" label="Reference" sort={sort} onSort={onSort} />
                    <SortTh k="name" label="Customer" sort={sort} onSort={onSort} />
                    <th>Contact</th>
                    <th>Message</th>
                    <SortTh k="date" label="Submitted" sort={sort} onSort={onSort} />
                    <SortTh k="status" label="Status" sort={sort} onSort={onSort} />
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.rows.map((e) => {
                    const dt = fmtDateTime(e.createdAt);
                    return (
                      <tr key={e.id} className={`clickable ${e.status === "new" ? "unread" : ""}`} onClick={() => setView(e.id)}>
                        <td className="mono"><b>{e.reference}</b></td>
                        <td>
                          <b>{e.name}</b>
                          <small className="sub">{e.company || "—"}</small>
                        </td>
                        <td>
                          {e.email}
                          <small className="sub">{e.phone || "—"}</small>
                        </td>
                        <td className="msg-cell">{e.message}</td>
                        <td>
                          {dt.date}
                          <small className="sub">{dt.time}</small>
                        </td>
                        <td onClick={(ev) => ev.stopPropagation()}>
                          <select className={`status-select s-${e.status}`} value={e.status} disabled={updating === e.id} onChange={(ev) => setEnquiryStatus(e, ev.target.value as EnquiryStatus)} aria-label={`Status for ${e.reference}`}>
                            {ENQUIRY_STATUSES.map((s) => (
                              <option key={s} value={s}>{STATUS_META[s][1]}</option>
                            ))}
                          </select>
                        </td>
                        <td className="num" onClick={(ev) => ev.stopPropagation()}>
                          <div className="row-actions">
                            <button title="View enquiry" onClick={() => setView(e.id)}><Eye size={15} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination {...pager} />
          </>
        )}
      </Card>

      <Modal
        open={!!current}
        onClose={() => setView(null)}
        title={current ? current.reference : ""}
        subtitle={current ? `Submitted ${fmtDateTime(current.createdAt).date} at ${fmtDateTime(current.createdAt).time}` : ""}
        footer={
          current && (
            <>
              {ENQUIRY_STATUSES.filter((s) => s !== current.status).map((s) => (
                <Button key={s} variant={s === "resolved" ? "primary" : "secondary"} loading={updating === current.id} onClick={() => setEnquiryStatus(current, s)}>
                  Mark as {STATUS_META[s][1]}
                </Button>
              ))}
            </>
          )
        }
      >
        {current && (
          <div className="stack">
            <div className="enquiry-head">
              <div>
                <h3>{current.name}</h3>
                <span>{current.company || "No company provided"}</span>
              </div>
              <EnquiryBadge status={current.status} />
            </div>
            <div className="vendor-contact">
              <a href={`mailto:${current.email}?subject=${encodeURIComponent(`Re: ${current.reference}`)}`}><Mail size={16} />{current.email}</a>
              {current.phone ? <a href={`tel:${current.phone.replace(/\s/g, "")}`}><Phone size={16} />{current.phone}</a> : <span><Phone size={16} />No phone provided</span>}
              <span><Building2 size={16} />{current.company || "—"}</span>
              <span><Clock3 size={16} />Last updated {fmtDateTime(current.updatedAt).date}, {fmtDateTime(current.updatedAt).time}</span>
            </div>
            <div>
              <span className="small-label">Enquiry message</span>
              <p className="enquiry-message">{current.message}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
