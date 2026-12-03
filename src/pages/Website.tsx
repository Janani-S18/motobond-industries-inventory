import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Boxes,
  Building2,
  CheckCircle2,
  Clock,
  Factory,
  Mail,
  Menu,
  Package,
  PencilRuler,
  Send,
  ShieldCheck,
  Truck,
  Wrench,
  X,
  Zap,
  Car,
  ScanSearch,
  Layers,
} from "lucide-react";
import Logo from "@/components/Logo";
import { Alert, Button, EmptyState, Field, Modal, TapeImage, useToast } from "@/components/ui";
import { useInventory } from "@/lib/store";
import { api, errorMessage } from "@/lib/api";
import { CATEGORIES, CATEGORY_IMAGE, imageUrl } from "@/lib/inventory";
import { navigate } from "@/lib/router";
import type { Category, Enquiry } from "@/lib/types";
import { prefersReducedMotion, webglAvailable } from "@/components/three/support";
import SceneBoundary from "@/components/three/SceneBoundary";

const HeroTapes = lazy(() => import("@/components/three/HeroTapes"));

const SECTIONS = [
  { id: "home", label: "Home" },
  { id: "about", label: "About Us" },
  { id: "products", label: "Products" },
  { id: "industries", label: "Industries" },
  { id: "capabilities", label: "Capabilities" },
  { id: "contact", label: "Contact" },
];

const CATEGORY_COPY: Record<Category, { title: string; tag: string; text: string }> = {
  "Double-Sided": { title: "Double-Sided Tapes", tag: "Lamination & Assembly", text: "Tissue-carrier tapes for lamination, mounting and clean assembly bonds." },
  Foam: { title: "Foam Tapes", tag: "Cushioning & Sealing", text: "Black and white closed-cell foam for cushioning, sealing and gap filling." },
  PVC: { title: "PVC Insulation Tapes", tag: "Electrical Insulation", text: "Flexible, flame-retardant insulation for wiring, harnessing and colour coding." },
  Transparent: { title: "Transparent Tapes", tag: "Carton Sealing", text: "Clear BOPP film tapes for reliable carton sealing and packaging lines." },
  "Aluminium Foil": { title: "Aluminium Foil Tapes", tag: "Heat & HVAC Barrier", text: "Foil tapes for heat reflection, HVAC joints and moisture barriers." },
  Masking: { title: "Masking Tapes", tag: "Paint & Protection", text: "Crepe paper tapes for paint masking, bundling and surface protection." },
  Fabric: { title: "Industrial Fabric Tapes", tag: "Heavy-Duty Bundling", text: "Cloth-backed tapes for heavy-duty bundling, sealing and repairs." },
};

const WHY_CHOOSE = [
  { code: "01", title: "Roll-Level Traceability", text: "Every physical roll carries a unique ID tracked from receipt through cutting and final dispatch." },
  { code: "02", title: "Quality-Checked Stock", text: "Damaged or unusable rolls are isolated immediately so only verified stock enters fulfilment." },
  { code: "03", title: "Multi-Vendor Continuity", text: "Multiple approved suppliers and minimum stock thresholds help prevent production bottlenecks." },
  { code: "04", title: "Application-Matched Specs", text: "Width, thickness and roll length matched precisely to your substrate, load and operating environment." },
];

const INDUSTRIES: { name: string; icon: typeof Factory; text: string; tapes: Category[] }[] = [
  { name: "Manufacturing", icon: Factory, text: "Mounting, assembly and lamination tapes that keep production lines consistent.", tapes: ["Double-Sided", "Foam"] },
  { name: "Electrical", icon: Zap, text: "Insulation and identification tapes for panels, wiring looms and maintenance.", tapes: ["PVC", "Fabric"] },
  { name: "Construction", icon: Building2, text: "Sealing, jointing and protection for insulation, ducting and site finishing.", tapes: ["Aluminium Foil", "Fabric", "Masking"] },
  { name: "Packaging", icon: Package, text: "Clear sealing and masking tapes for dependable cartons and dispatch.", tapes: ["Transparent", "Masking"] },
  { name: "Automotive Manufacturing", icon: Car, text: "Foam, double-sided and masking tapes for component assembly and paint shops.", tapes: ["Foam", "Double-Sided", "Masking"] },
  { name: "General Industrial", icon: Wrench, text: "Everyday maintenance, repair and operations tapes for every facility.", tapes: ["Fabric", "PVC", "Masking"] },
];

const CAPABILITIES = [
  { icon: ScanSearch, title: "Product Selection", text: "We match substrate, load, temperature and environment to the right tape construction." },
  { icon: PencilRuler, title: "Customisation", text: "Specify width, length, thickness and roll format to suit your process." },
  { icon: Truck, title: "Industrial Supply", text: "Planned replenishment backed by multi-vendor sourcing and live stock visibility." },
  { icon: Award, title: "Quality", text: "Controlled specifications with roll-level traceability from receipt to consumption." },
];

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

export default function Website() {
  const { data, stock, mutate } = useInventory();
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const [activeSection, setActiveSection] = useState("home");
  const [scrolled, setScrolled] = useState(false);
  const [category, setCategory] = useState<Category | null>(null);
  const [industry, setIndustry] = useState(0);
  const [form, setForm] = useState({ name: "", email: "", phone: "", company: "", message: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<Enquiry | null>(null);
  const [webgl, setWebgl] = useState(() => webglAvailable());
  const disable3d = useCallback(() => setWebgl(false), []);
  const [heroReady, setHeroReady] = useState(false);
  const onHeroReady = useCallback(() => setHeroReady(true), []);
  const [sendError, setSendError] = useState("");
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateScroll = () => {
      setScrolled(window.scrollY > 12);
      if (progressRef.current) {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const ratio = Math.max(0, Math.min(1, window.scrollY / max));
        progressRef.current.style.transform = `scaleX(${ratio})`;
      }
    };
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll, { passive: true });

    const navObserver = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActiveSection(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) navObserver.observe(el);
    });

    const reveals = Array.from(document.querySelectorAll("main > .reveal-section"));
    let revealObserver: IntersectionObserver | null = null;
    if (prefersReducedMotion()) {
      reveals.forEach((el) => el.classList.add("is-visible"));
    } else {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add("is-visible");
              revealObserver?.unobserve(e.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -40px 0px" },
      );
      reveals.forEach((el) => revealObserver?.observe(el));
    }

    return () => {
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("resize", updateScroll);
      navObserver.disconnect();
      revealObserver?.disconnect();
    };
  }, []);

  const catalogue = useMemo(() => (data?.products ?? []).filter((p) => p.active), [data]);
  const byCategory = (c: Category) => catalogue.filter((p) => p.category === c);

  const go = (id: string) => {
    setMenu(false);
    scrollTo(id);
  };

  const enquire = (topic: string) => {
    setCategory(null);
    setSent(null);
    setForm((f) => ({ ...f, message: f.message || `I would like more information about ${topic}.` }));
    setTimeout(() => scrollTo("contact"), 60);
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v: typeof errors = {};
    if (form.name.trim().length < 2) v.name = "Please enter your name.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) v.email = "Please enter a valid email address.";
    if (form.phone.trim() && !/^[+\d][\d\s-]{7,}$/.test(form.phone.trim())) v.phone = "Please enter a valid phone number.";
    if (form.message.trim().length < 10) v.message = "Please describe your requirement (at least 10 characters).";
    setErrors(v);
    if (Object.keys(v).length) return;
    setSending(true);
    setSendError("");
    try {
      // Success is shown only after the backend confirms the enquiry was saved.
      const saved = await mutate(() => api.submitEnquiry({ ...form, name: form.name.trim(), email: form.email.trim() }));
      setSent(saved);
      toast({ tone: "success", title: "Enquiry saved", text: `Reference ${saved.reference}` });
      setForm({ name: "", email: "", phone: "", company: "", message: "" });
    } catch (err) {
      setSendError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const ind = INDUSTRIES[industry];
  const totalProducts = catalogue.length;
  const inStock = stock.filter((s) => s.product.active && s.availableRolls > 0).length;

  return (
    <div className="site">
      <div className="scroll-progress" ref={progressRef} aria-hidden="true" />
      <header className={`site-header ${scrolled ? "scrolled" : ""}`}>
        <div className="site-header-inner">
          <Logo onClick={() => go("home")} />
          <nav className={`site-nav ${menu ? "open" : ""}`} aria-label="Main">
            {SECTIONS.map((s) => (
              <button key={s.id} className={activeSection === s.id ? "active" : ""} onClick={() => go(s.id)}>
                {s.label}
              </button>
            ))}
            <div className="site-nav-portals">
              <Button variant="secondary" size="sm" onClick={() => navigate("/employee/dashboard")}>
                Employee Portal
              </Button>
              <Button size="sm" iconRight={ArrowUpRight} onClick={() => navigate("/admin/dashboard")}>
                Admin Portal
              </Button>
            </div>
          </nav>
          <button className="site-menu" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            {menu ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      <main>
        <section id="home" className="hero-wrap">
          <div className="hero">
            <div className="hero-copy">
              <span className="pill">
                <ShieldCheck size={15} /> Industrial adhesive tape specialists
              </span>
              <h1>
                Industrial bonding,
                <br />
                <span>engineered to perform.</span>
              </h1>
              <p>
                Motobond Industries supplies double-sided, foam, PVC, transparent, aluminium foil, masking and fabric tapes, backed by roll-level inventory control and dependable supply.
              </p>
              <div className="hero-cta">
                <Button size="lg" iconRight={ArrowRight} onClick={() => go("products")}>
                  Explore Products
                </Button>
                <Button size="lg" variant="outline" onClick={() => go("contact")}>
                  Contact Us
                </Button>
              </div>
              <dl className="hero-stats">
                <div><dt>Tape categories</dt><dd>{CATEGORIES.length}</dd></div>
                <div><dt>Catalogue products</dt><dd>{totalProducts || "—"}</dd></div>
                <div><dt>Ready to supply</dt><dd>{inStock || "—"}</dd></div>
              </dl>
            </div>
            <div className={`hero-visual ${webgl ? "is-3d" : ""} ${heroReady ? "ready" : ""}`}>
              <div className="hero-stage">
                <TapeImage className="hero-photo" src={imageUrl("hero")} alt="Motobond industrial adhesive tape range: double-sided, foam, PVC, transparent, foil, masking and fabric tape rolls" />
                {webgl && (
                  <SceneBoundary onError={disable3d}>
                    <Suspense fallback={null}>
                      <HeroTapes onReady={onHeroReady} />
                    </Suspense>
                  </SceneBoundary>
                )}
              </div>
              <div className="hero-float f1">
                <span><Layers size={16} /></span>
                <div><b>Roll-level traceability</b><small>Every roll has a unique ID</small></div>
              </div>
              <div className="hero-float f2">
                <span><CheckCircle2 size={16} /></span>
                <div><b>Quality checked</b><small>Damaged stock never ships</small></div>
              </div>
            </div>
          </div>
        </section>

        <section id="about" className="section reveal-section">
          <div className="container">
            <div className="about-head">
              <div>
                <span className="kicker">01 · About Motobond Industries</span>
                <h2>The right bond for every industrial application.</h2>
                <Button variant="secondary" iconRight={ArrowRight} onClick={() => go("capabilities")}>
                  Our capabilities
                </Button>
              </div>
              <p className="lead">
                We help production, maintenance and packaging teams choose, source and manage the industrial adhesive tapes their processes depend on, with technical guidance and precise stock control.
              </p>
            </div>
            <div className="about-cards">
              <article className="about-card feature">
                <div>
                  <h3>Industrial tape expertise</h3>
                  <p>From foam gaskets to foil sealing, we understand how each construction behaves on real substrates and in real environments.</p>
                </div>
                <TapeImage src={imageUrl("detail")} alt="Close-up of foam tape edge and aluminium foil tape surface" className="about-img" />
              </article>
              <article className="about-card dark">
                <Boxes size={22} />
                <h3>Traceable inventory</h3>
                <p>Every roll is tracked from receipt to the last metre cut, so availability is always accurate.</p>
              </article>
              <article className="about-card dark">
                <Truck size={22} />
                <h3>Reliable supply</h3>
                <p>Multi-vendor sourcing and minimum stock levels keep critical tapes available.</p>
              </article>
            </div>
          </div>
        </section>

        <section id="products" className="section tint reveal-section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="kicker">02 · Product Range</span>
                <h2>Adhesive tape categories</h2>
              </div>
              <p>Select a category to view available specifications from our catalogue.</p>
            </div>
            <div className="cat-grid">
              {CATEGORIES.map((c, idx) => {
                const count = byCategory(c).length;
                return (
                  <button key={c} className="cat-card" onClick={() => setCategory(c)}>
                    <div className="cat-img">
                      <TapeImage src={imageUrl(CATEGORY_IMAGE[c])} alt={`${CATEGORY_COPY[c].title} roll`} />
                      <span className="cat-code mono">{String(idx + 1).padStart(2, "0")}</span>
                    </div>
                    <div className="cat-body">
                      <span className="cat-tag">{CATEGORY_COPY[c].tag}</span>
                      <h3>{CATEGORY_COPY[c].title}</h3>
                      <p>{CATEGORY_COPY[c].text}</p>
                      <span className="cat-link">
                        {count ? `${count} specification${count > 1 ? "s" : ""}` : "Enquire for specifications"}
                        <ArrowRight size={15} />
                      </span>
                    </div>
                  </button>
                );
              })}
              <div className="cat-card cat-cta">
                <span className="kicker">Custom Slitting &amp; Supply</span>
                <h3>Need a specific construction?</h3>
                <p>Tell us your width, thickness, adhesive backing and application, and our engineering team will recommend the right tape.</p>
                <Button iconRight={ArrowRight} onClick={() => enquire("a custom tape specification")}>
                  Request a recommendation
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section id="industries" className="section reveal-section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="kicker">03 · Industries</span>
                <h2>Tapes for the environments you work in</h2>
              </div>
              <p>Choose an industry to see the tape categories we recommend for it.</p>
            </div>
            <div className="industry">
              <div className="industry-list" role="tablist" aria-label="Industries">
                {INDUSTRIES.map((x, i) => (
                  <button key={x.name} role="tab" aria-selected={industry === i} className={industry === i ? "on" : ""} onClick={() => setIndustry(i)}>
                    <span><x.icon size={19} /></span>
                    <b>{x.name}</b>
                    <ArrowRight size={16} />
                  </button>
                ))}
              </div>
              <div className="industry-panel" role="tabpanel">
                <div className="industry-img">
                  <TapeImage key={ind.tapes[0]} src={imageUrl(CATEGORY_IMAGE[ind.tapes[0]])} alt={`${ind.tapes[0]} tape for ${ind.name}`} />
                </div>
                <div className="industry-info">
                  <span className="kicker">{ind.name}</span>
                  <h3>{ind.text}</h3>
                  <span className="small-label">Recommended tapes</span>
                  <div className="tape-chips">
                    {ind.tapes.map((t) => (
                      <button key={t} onClick={() => setCategory(t)}>
                        <TapeImage src={imageUrl(CATEGORY_IMAGE[t])} alt="" />
                        {CATEGORY_COPY[t].title}
                      </button>
                    ))}
                  </div>
                  <Button variant="secondary" iconRight={ArrowRight} onClick={() => enquire(`tapes for ${ind.name.toLowerCase()}`)}>
                    Discuss your application
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="capabilities" className="section tint reveal-section">
          <div className="container cap">
            <div className="cap-visual">
              <TapeImage src={imageUrl("fabric")} alt="Industrial cloth tape roll" />
              <div className="cap-badge">
                <b>Roll-level</b>
                <span>inventory traceability</span>
              </div>
            </div>
            <div>
              <span className="kicker">04 · Capabilities</span>
              <h2>From specification to supply</h2>
              <p className="lead">More than a catalogue. We combine product knowledge with disciplined inventory management.</p>
              <div className="cap-grid">
                {CAPABILITIES.map((c) => (
                  <article key={c.title}>
                    <span><c.icon size={20} /></span>
                    <h3>{c.title}</h3>
                    <p>{c.text}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="section why-band reveal-section">
          <div className="container">
            <div className="why-head">
              <div>
                <span className="kicker light">Why Motobond Industries</span>
                <h2>Engineered consistency from warehouse receipt to production floor.</h2>
              </div>
              <Button variant="secondary" iconRight={ArrowRight} onClick={() => go("contact")}>
                Speak with our team
              </Button>
            </div>
            <div className="why-grid">
              {WHY_CHOOSE.map((item) => (
                <article key={item.code} className="why-card">
                  <span className="why-code mono">{item.code}</span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="contact" className="section reveal-section">
          <div className="container contact">
            <div className="contact-info">
              <span className="kicker">05 · Contact</span>
              <h2>Let's find the right tape for you.</h2>
              <p className="lead">Share your application, material or supply requirement. Our team will reply with practical guidance.</p>
              <ul>
                <li><span><Mail size={18} /></span><div><small>Email</small><a href="mailto:enquiries@motobondindustries.com">enquiries@motobondindustries.com</a></div></li>
                <li><span><Clock size={18} /></span><div><small>Business hours</small><b>Monday – Saturday · 9:00 – 18:00</b></div></li>
              </ul>
            </div>
            <form className="contact-form" onSubmit={submit} noValidate>
              {sent ? (
                <div className="sent">
                  <span><CheckCircle2 size={28} /></span>
                  <h3>Thank you, your enquiry has been received.</h3>
                  <div className="ref-box">
                    <small>Your enquiry reference number</small>
                    <b className="mono">{sent.reference}</b>
                  </div>
                  <p>Please quote this reference when contacting us. A Motobond Industries specialist will reply to {sent.email} shortly.</p>
                  <Button variant="secondary" onClick={() => setSent(null)}>Send another enquiry</Button>
                </div>
              ) : (
                <>
                  <div className="form-grid">
                    <Field label="Name" required error={errors.name}><input value={form.name} onChange={set("name")} placeholder="Your full name" autoComplete="name" /></Field>
                    <Field label="Email" required error={errors.email}><input type="email" value={form.email} onChange={set("email")} placeholder="name@company.com" autoComplete="email" /></Field>
                    <Field label="Phone" error={errors.phone}><input type="tel" value={form.phone} onChange={set("phone")} placeholder="+91 98000 00000" autoComplete="tel" /></Field>
                    <Field label="Company"><input value={form.company} onChange={set("company")} placeholder="Company name" autoComplete="organization" /></Field>
                    <Field label="Enquiry message" required error={errors.message} className="span-2">
                      <textarea rows={5} value={form.message} onChange={set("message")} placeholder="Tell us about the tape type, dimensions, quantity or application" />
                    </Field>
                  </div>
                  {sendError && <Alert tone="danger">{sendError}</Alert>}
                  <Button type="submit" size="lg" icon={Send} loading={sending}>
                    Submit enquiry
                  </Button>
                </>
              )}
            </form>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-grid">
          <div>
            <Logo light onClick={() => go("home")} />
            <p>Industrial adhesive tape solutions, specified with confidence and supplied with care.</p>
          </div>
          <div>
            <h4>Company</h4>
            {SECTIONS.slice(1).map((s) => (
              <button key={s.id} onClick={() => go(s.id)}>{s.label}</button>
            ))}
          </div>
          <div>
            <h4>Products</h4>
            {CATEGORIES.slice(0, 5).map((c) => (
              <button key={c} onClick={() => setCategory(c)}>{CATEGORY_COPY[c].title}</button>
            ))}
          </div>
          <div>
            <h4>Portals &amp; contact</h4>
            <button onClick={() => navigate("/employee/dashboard")}>Employee Portal</button>
            <button onClick={() => navigate("/admin/dashboard")}>Admin Portal</button>
            <a href="mailto:enquiries@motobondindustries.com">enquiries@motobondindustries.com</a>
            <span>Mon – Sat · 9:00 – 18:00</span>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} Motobond Industries. All rights reserved.</span>
          <span>Industrial Adhesive Tape Inventory Management System</span>
        </div>
      </footer>

      <Modal open={!!category} onClose={() => setCategory(null)} size="lg" title={category ? CATEGORY_COPY[category].title : ""} subtitle={category ? CATEGORY_COPY[category].text : ""}>
        {category && (
          <div className="cat-modal">
            <div className="cat-modal-img">
              <TapeImage src={imageUrl(CATEGORY_IMAGE[category])} alt={`${CATEGORY_COPY[category].title} roll`} />
            </div>
            <div>
              {byCategory(category).length === 0 ? (
                <EmptyState title="Specifications on request" text="Contact us for available widths, thicknesses and roll lengths." />
              ) : (
                <ul className="spec-list">
                  {byCategory(category).map((p) => (
                    <li key={p.id}>
                      <div>
                        <b>{p.name}</b>
                        <small>{p.tapeType}</small>
                      </div>
                      <dl>
                        <div><dt>Width</dt><dd>{p.width} mm</dd></div>
                        <div><dt>Thickness</dt><dd>{p.thickness} mm</dd></div>
                        <div><dt>Roll</dt><dd>{p.standardRollLength} m</dd></div>
                      </dl>
                    </li>
                  ))}
                </ul>
              )}
              <Button iconRight={ArrowRight} onClick={() => enquire(CATEGORY_COPY[category].title.toLowerCase())}>
                Enquire about {CATEGORY_COPY[category].title.toLowerCase()}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
