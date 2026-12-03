import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Ban, Scissors, SlidersHorizontal } from "lucide-react";
import { useInventory } from "@/lib/store";
import { api, errorMessage } from "@/lib/api";
import { imageUrl, isAvailable } from "@/lib/inventory";
import { fmtDate, fmtINRExact, fmtM, fmtNum } from "@/lib/format";
import { navigate } from "@/lib/router";
import type { Actor, Roll } from "@/lib/types";
import { Alert, Badge, Button, EmptyState, Field, Modal, StockBadge, TapeImage, useToast, type Tone } from "./ui";

const ROLL_META: Record<Roll["status"], [Tone, string]> = {
  available: ["success", "Unused"],
  "in-use": ["purple", "In use"],
  depleted: ["neutral", "Depleted"],
  damaged: ["danger", "Damaged"],
};
export const RollBadge = ({ status }: { status: Roll["status"] }) => <Badge tone={ROLL_META[status][0]}>{ROLL_META[status][1]}</Badge>;

export function LengthBar({ original, remaining }: { original: number; remaining: number }) {
  const pct = original ? Math.max(0, Math.min(100, (remaining / original) * 100)) : 0;
  return (
    <span className="length-bar" title={`${remaining} of ${original} m remaining`}>
      <i style={{ width: `${pct}%` }} className={pct < 20 ? "low" : ""} />
    </span>
  );
}

type Action = { kind: "damage" | "adjust"; roll: Roll } | null;

export default function ProductDetail({ productId, onClose, portal }: { productId: string | null; onClose: () => void; portal: "employee" | "admin" }) {
  const { data, stock, vendorById, mutate } = useInventory();
  const toast = useToast();
  const [showAll, setShowAll] = useState(false);
  const [action, setAction] = useState<Action>(null);
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const actor: Actor = portal === "admin" ? "Admin" : "Employee";

  useEffect(() => {
    setAction(null);
    setShowAll(false);
  }, [productId]);

  const entry = stock.find((s) => s.product.id === productId);
  const rolls = useMemo(
    () =>
      (data?.rolls ?? [])
        .filter((r) => r.productId === productId && (showAll || isAvailable(r)))
        .sort((a, b) => Number(isAvailable(b)) - Number(isAvailable(a)) || a.remainingLength - b.remainingLength),
    [data, productId, showAll],
  );
  if (!entry) return null;
  const p = entry.product;

  const open = (kind: "damage" | "adjust", roll: Roll) => {
    setAction({ kind, roll });
    setValue(kind === "adjust" ? String(roll.remainingLength) : "");
    setReason("");
    setErr("");
  };

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    setErr("");
    try {
      if (action.kind === "damage") {
        await mutate(() => api.markRollDamaged(action.roll.id, { reason, performedBy: actor }));
        toast({ tone: "success", title: "Roll marked as damaged", text: `${action.roll.id} has been removed from available stock.` });
      } else {
        await mutate(() => api.adjustRoll(action.roll.id, { remainingLength: Number(value), reason, performedBy: actor }));
        toast({ tone: "success", title: "Stock adjustment recorded", text: `${action.roll.id} now has ${fmtM(Number(value))} remaining.` });
      }
      setAction(null);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!productId}
      onClose={onClose}
      size="lg"
      title={action ? (action.kind === "damage" ? "Record damaged roll" : "Adjust roll length") : p.name}
      subtitle={action ? `${action.roll.id} · ${p.name}` : `${p.sku} · ${p.category}`}
      footer={
        action ? (
          <>
            <Button variant="ghost" icon={ArrowLeft} onClick={() => setAction(null)}>
              Back to rolls
            </Button>
            <Button variant={action.kind === "damage" ? "danger" : "primary"} loading={saving} onClick={submit}>
              {action.kind === "damage" ? "Mark as damaged" : "Save adjustment"}
            </Button>
          </>
        ) : undefined
      }
    >
      {action ? (
        <div className="stack">
          <div className="roll-summary">
            <div>
              <small>Original length</small>
              <b>{fmtM(action.roll.originalLength)}</b>
            </div>
            <div>
              <small>Current remaining</small>
              <b>{fmtM(action.roll.remainingLength)}</b>
            </div>
            <div>
              <small>Status</small>
              <RollBadge status={action.roll.status} />
            </div>
          </div>
          {action.kind === "damage" ? (
            <Alert tone="warning" title="Damaged stock is excluded from availability">
              The remaining {fmtM(action.roll.remainingLength)} on this roll will no longer count towards available rolls or metres.
            </Alert>
          ) : (
            <Field label="Corrected remaining length (m)" required hint={`Between 0 and ${action.roll.originalLength} m (original roll length).`}>
              <input type="number" min={0} max={action.roll.originalLength} step="0.1" value={value} onChange={(e) => setValue(e.target.value)} />
            </Field>
          )}
          <Field label={action.kind === "damage" ? "Damage reason" : "Adjustment reason"} required>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={action.kind === "damage" ? "e.g. Edge contamination found during inspection" : "e.g. Cycle count correction"} />
          </Field>
          {err && <Alert tone="danger">{err}</Alert>}
        </div>
      ) : (
        <div className="detail">
          <div className="detail-top">
            <div className="detail-img">
              <TapeImage src={imageUrl(p.image)} alt={`${p.name} roll`} />
            </div>
            <div className="detail-info">
              <div className="detail-badges">
                <StockBadge status={entry.status} />
                <Badge tone="neutral" dot={false}>
                  {p.category}
                </Badge>
              </div>
              <div className="detail-stats">
                <div>
                  <small>Available rolls</small>
                  <b>{fmtNum(entry.availableRolls)}</b>
                </div>
                <div>
                  <small>Available metres</small>
                  <b>{fmtM(entry.availableMetres)}</b>
                </div>
                <div>
                  <small>Minimum level</small>
                  <b>{p.minStockLevel} rolls</b>
                </div>
              </div>
              <dl className="spec-grid">
                <div><dt>Tape type</dt><dd>{p.tapeType}</dd></div>
                <div><dt>Width</dt><dd>{p.width} mm</dd></div>
                <div><dt>Thickness</dt><dd>{p.thickness} mm</dd></div>
                <div><dt>Standard roll</dt><dd>{p.standardRollLength} m</dd></div>
                <div><dt>Brand</dt><dd>{p.brand}</dd></div>
                <div><dt>Manufacturer</dt><dd>{p.manufacturer}</dd></div>
                {portal === "admin" && (
                  <>
                    <div><dt>Purchase price</dt><dd>{fmtINRExact(p.purchasePrice)}</dd></div>
                    <div><dt>Selling price</dt><dd>{fmtINRExact(p.sellingPrice)}</dd></div>
                  </>
                )}
                <div><dt>Damaged rolls</dt><dd>{entry.damagedRolls}</dd></div>
              </dl>
            </div>
          </div>

          <div className="detail-rolls-head">
            <h3>Individual rolls</h3>
            <label className="check">
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
              Show depleted &amp; damaged
            </label>
          </div>
          {rolls.length === 0 ? (
            <EmptyState title="No rolls to show" text="Receive stock for this product to create individual roll records." />
          ) : (
            <div className="table-wrap">
              <table className="table compact">
                <thead>
                  <tr>
                    <th>Roll ID</th>
                    <th>Vendor</th>
                    <th>Received</th>
                    <th>Remaining / Original</th>
                    <th>Status</th>
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rolls.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{r.id}</td>
                      <td>{vendorById.get(r.vendorId)?.name ?? "—"}</td>
                      <td>{fmtDate(r.receivedAt)}</td>
                      <td>
                        <div className="len-cell">
                          <span>
                            <b>{fmtNum(r.status === "damaged" ? 0 : r.remainingLength)}</b> / {fmtNum(r.originalLength)} m
                          </span>
                          <LengthBar original={r.originalLength} remaining={r.status === "damaged" ? 0 : r.remainingLength} />
                        </div>
                      </td>
                      <td>
                        <RollBadge status={r.status} />
                      </td>
                      <td className="num">
                        {isAvailable(r) || r.status === "depleted" ? (
                          <div className="row-actions">
                            {isAvailable(r) && (
                              <button title="Cut tape from this roll" onClick={() => navigate(`/${portal}/cutting?product=${p.id}&roll=${r.id}`)}>
                                <Scissors size={15} />
                              </button>
                            )}
                            <button title="Adjust remaining length" onClick={() => open("adjust", r)}>
                              <SlidersHorizontal size={15} />
                            </button>
                            {isAvailable(r) && (
                              <button title="Mark as damaged" className="danger" onClick={() => open("damage", r)}>
                                <Ban size={15} />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
