import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, RotateCcw, Scissors, Search } from "lucide-react";
import { useInventory } from "@/lib/store";
import { api, errorMessage } from "@/lib/api";
import { imageUrl, isAvailable } from "@/lib/inventory";
import { fmtDate, fmtM, fmtNum } from "@/lib/format";
import { navigate } from "@/lib/router";
import { Alert, Button, Card, EmptyState, Field, Modal, PageHeader, PageSkeleton, TapeImage, useToast } from "@/components/ui";
import { LengthBar, RollBadge } from "@/components/ProductDetail";
import type { PortalKind } from "@/components/PortalLayout";
import { kindFor, webglAvailable } from "@/components/three/support";
import SceneBoundary from "@/components/three/SceneBoundary";
import type { CutEvent } from "@/components/three/CuttingScene";

const CuttingScene = lazy(() => import("@/components/three/CuttingScene"));

const r2 = (n: number) => Math.round(n * 100) / 100;

export default function TapeCutting({ portal, query }: { portal: PortalKind; query: URLSearchParams }) {
  const { data, stock, loading, mutate, vendorById } = useInventory();
  const toast = useToast();
  const [productId, setProductId] = useState(query.get("product") ?? "");
  const [rollId, setRollId] = useState(query.get("roll") ?? "");
  const [rollSearch, setRollSearch] = useState("");
  const [length, setLength] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState("");
  const [last, setLast] = useState<{ rollId: string; before: number; cut: number; after: number } | null>(null);
  const [cutEvent, setCutEvent] = useState<CutEvent | null>(null);
  const [animating, setAnimating] = useState(false);
  const [webgl] = useState(() => webglAvailable());
  const onCutAnimationDone = useCallback(() => setAnimating(false), []);

  const options = useMemo(() => stock.filter((s) => s.availableRolls > 0).sort((a, b) => a.product.name.localeCompare(b.product.name)), [stock]);
  const rolls = useMemo(
    () =>
      (data?.rolls ?? [])
        .filter((r) => r.productId === productId && isAvailable(r) && r.id.toLowerCase().includes(rollSearch.trim().toLowerCase()))
        .sort((a, b) => a.remainingLength - b.remainingLength),
    [data, productId, rollSearch],
  );
  const roll = data?.rolls.find((r) => r.id === rollId && r.productId === productId);
  const product = data?.products.find((p) => p.id === productId);

  useEffect(() => {
    setRollSearch("");
  }, [productId]);

  if (loading || !data) return <PageSkeleton />;

  const cut = Number(length);
  const available = roll && isAvailable(roll) ? roll.remainingLength : 0;
  let lengthError = "";
  if (roll && length !== "") {
    if (!(cut > 0)) lengthError = "Enter a cutting length greater than 0 m.";
    else if (cut > available) lengthError = `Only ${fmtM(available)} is available on this roll. You cannot cut more than the available length.`;
  } else if (roll && touched) lengthError = "Enter the length to cut.";
  const valid = !!roll && isAvailable(roll) && length !== "" && !lengthError;
  const after = valid ? r2(available - cut) : available;

  const chooseProduct = (id: string) => {
    setProductId(id);
    setRollId("");
    setLength("");
    setTouched(false);
    setLast(null);
  };
  const chooseRoll = (id: string) => {
    setRollId(id);
    setLength("");
    setTouched(false);
    setServerError("");
    setLast(null);
  };

  const confirm = async () => {
    if (!roll || !valid) return;
    setSaving(true);
    setServerError("");
    try {
      const res = await mutate(() => api.cutRoll(roll.id, { length: cut, reference, notes, performedBy: portal === "admin" ? "Admin" : "Employee" }));
      setLast({ rollId: res.roll.id, before: available, cut, after: res.roll.remainingLength });
      // The animation replays exactly what the server confirmed for this roll.
      setCutEvent({ id: Date.now(), rollId: res.roll.id, original: res.roll.originalLength, before: available, cut, after: res.roll.remainingLength });
      setAnimating(true);
      toast({ tone: "success", title: "Cut recorded", text: `${res.roll.id} now has ${fmtM(res.roll.remainingLength)} remaining.` });
      setLength("");
      setReference("");
      setNotes("");
      setTouched(false);
      setConfirming(false);
    } catch (e) {
      setServerError(errorMessage(e));
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  };

  // Visual proportions for the roll length bar.
  const original = roll?.originalLength ?? 0;
  const usedPct = original ? ((original - available) / original) * 100 : 0;
  const cutPct = original && valid ? (cut / original) * 100 : 0;
  const remPct = original ? (after / original) * 100 : 0;

  return (
    <div className="page">
      <PageHeader eyebrow="Consumption" title="Tape Cutting" description="Cut tape from a specific roll. The same roll record is updated with its new remaining length." />

      {last && (
        <div className="cut-success">
          <CheckCircle2 size={22} />
          <div>
            <b>Roll {last.rollId} updated</b>
            <span>
              {fmtM(last.before)} − {fmtM(last.cut)} = <strong>{fmtM(last.after)} remaining</strong>
              {last.after === 0 && " · roll fully consumed"}
            </span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => navigate(`/${portal}/history`)}>
            View in history
          </Button>
        </div>
      )}

      <div className="cut-layout">
        <div className="stack">
          <Card title="1. Select product" subtitle="Only products with usable rolls are listed">
            {options.length === 0 ? (
              <EmptyState title="No rolls available to cut" text="Receive stock first to create rolls." />
            ) : (
              <Field label="Product" required>
                <select value={productId} onChange={(e) => chooseProduct(e.target.value)}>
                  <option value="">Choose a product…</option>
                  {options.map((s) => (
                    <option key={s.product.id} value={s.product.id}>
                      {s.product.name} — {s.product.sku} ({s.availableRolls} rolls, {fmtM(s.availableMetres)})
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </Card>

          <Card
            title="2. Select roll"
            subtitle={productId ? "Partially used rolls are listed first" : "Choose a product to see its rolls"}
            actions={
              productId && (
                <div className="search small">
                  <Search size={15} />
                  <input value={rollSearch} onChange={(e) => setRollSearch(e.target.value)} placeholder="Find roll ID" aria-label="Search roll ID" />
                </div>
              )
            }
          >
            {!productId ? (
              <p className="muted small">No product selected.</p>
            ) : rolls.length === 0 ? (
              <EmptyState title="No matching rolls" text="Try another roll ID or product." />
            ) : (
              <div className="roll-picker" role="radiogroup" aria-label="Rolls">
                {rolls.map((r) => (
                  <button key={r.id} role="radio" aria-checked={r.id === rollId} className={r.id === rollId ? "on" : ""} onClick={() => chooseRoll(r.id)}>
                    <span className="mono">{r.id}</span>
                    <b>{fmtM(r.remainingLength)}</b>
                    <LengthBar original={r.originalLength} remaining={r.remainingLength} />
                    <small>
                      of {fmtM(r.originalLength)} · {vendorById.get(r.vendorId)?.name}
                    </small>
                    <RollBadge status={r.status} />
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card title="3. Enter cutting length">
            {!roll ? (
              <p className="muted small">Select a roll to enter the cutting length.</p>
            ) : (
              <div className="form-grid">
                <Field label="Cutting length (m)" required error={lengthError} hint={`Available on this roll: ${fmtM(available)}`} className="span-2">
                  <input
                    type="number"
                    min={0}
                    max={available}
                    step="0.1"
                    value={length}
                    onChange={(e) => {
                      setLength(e.target.value);
                      setTouched(true);
                    }}
                    placeholder="0.0"
                    autoFocus
                  />
                </Field>
                <div className="chips span-2">
                  {[1, 5, 10, 25].filter((n) => n <= available).map((n) => (
                    <button key={n} type="button" onClick={() => { setLength(String(n)); setTouched(true); }}>
                      {n} m
                    </button>
                  ))}
                  <button type="button" onClick={() => { setLength(String(available)); setTouched(true); }}>
                    Full remaining ({fmtM(available)})
                  </button>
                </div>
                <Field label="Job / work order reference">
                  <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. JOB-4821" />
                </Field>
                <Field label="Notes">
                  <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Issued to assembly line 2" />
                </Field>
              </div>
            )}
          </Card>
          {serverError && <Alert tone="danger" title="Cut not recorded">{serverError}</Alert>}
        </div>

        <aside className="summary sticky">
          <Card title="Length preview">
            {!roll || !product ? (
              <EmptyState icon={Scissors} title="Select a roll" text="The original, cut and remaining length will be shown here." />
            ) : (
              <>
                <div className="summary-product">
                  <TapeImage src={imageUrl(product.image)} alt={product.name} className="summary-img" />
                  <div>
                    <b>{product.name}</b>
                    <small className="mono">{roll.id}</small>
                    <small>Received {fmtDate(roll.receivedAt)}</small>
                  </div>
                </div>
                {webgl && (
                  <SceneBoundary>
                  <Suspense fallback={<div className="cut-stage loading" />}>
                    <CuttingScene
                      kind={kindFor(product.image, product.name)}
                      original={original}
                      available={available}
                      cut={valid ? cut : 0}
                      event={cutEvent && cutEvent.rollId === roll.id ? cutEvent : null}
                      onDone={onCutAnimationDone}
                      cutLabel={animating && cutEvent ? `Cut ${fmtM(cutEvent.cut)}` : valid ? `Cut ${fmtM(cut)}` : ""}
                      remainingLabel={`${fmtM(animating && cutEvent ? cutEvent.after : after)} on ${roll.id}`}
                    />
                  </Suspense>
                  </SceneBoundary>
                )}
                <div className="cut-visual" aria-label="Roll length breakdown">
                  <span className="seg used" style={{ width: `${usedPct}%` }} />
                  <span className="seg cut" style={{ width: `${cutPct}%` }} />
                  <span className="seg rem" style={{ width: `${remPct}%` }} />
                </div>
                <div className="cut-legend">
                  <span><i className="used" />Used earlier</span>
                  <span><i className="cut" />This cut</span>
                  <span><i className="rem" />Remaining</span>
                </div>
                <dl className="cut-figures">
                  <div><dt>Original length</dt><dd>{fmtM(original)}</dd></div>
                  <div><dt>Available now</dt><dd>{fmtM(available)}</dd></div>
                  <div><dt>Cutting length</dt><dd className={lengthError ? "danger" : "accent"}>{valid ? `− ${fmtM(cut)}` : "—"}</dd></div>
                  <div className="total"><dt>Remaining after cut</dt><dd>{fmtM(after)}</dd></div>
                </dl>
                <Button size="lg" icon={Scissors} className="full" disabled={!valid} onClick={() => setConfirming(true)}>
                  Confirm cutting
                </Button>
              </>
            )}
          </Card>
        </aside>
      </div>

      <Modal
        open={confirming}
        onClose={() => !saving && setConfirming(false)}
        size="sm"
        title="Confirm tape cut"
        subtitle="This updates the existing roll record."
        footer={
          <>
            <Button variant="ghost" icon={RotateCcw} onClick={() => setConfirming(false)} disabled={saving}>
              Review
            </Button>
            <Button icon={Scissors} loading={saving} onClick={confirm}>
              Confirm cut
            </Button>
          </>
        }
      >
        {roll && (
          <dl className="confirm-list">
            <div><dt>Product</dt><dd>{product?.name}</dd></div>
            <div><dt>Roll ID</dt><dd className="mono">{roll.id}</dd></div>
            <div><dt>Available length</dt><dd>{fmtM(available)}</dd></div>
            <div><dt>Cutting length</dt><dd className="accent">− {fmtNum(cut)} m</dd></div>
            <div className="total"><dt>Remaining length</dt><dd>{fmtM(after)}</dd></div>
            {reference && <div><dt>Reference</dt><dd>{reference}</dd></div>}
          </dl>
        )}
      </Modal>
    </div>
  );
}
