import { useState, useEffect, useMemo } from "react";

/* ---------- sabitler ---------- */
const AXES = [
  { id: "K", name: "Kariyer / İş" },
  { id: "S", name: "Sağlık / Spor" },
  { id: "F", name: "Finans" },
  { id: "I", name: "İlişkiler / Kişisel Gelişim" },
];
const TYPES = [
  { id: "calendar", label: "Takvim işaretleme", short: "TKV" },
  { id: "counter", label: "Sayaç", short: "SYÇ" },
  { id: "milestones", label: "Kilometre taşları", short: "KMT" },
];
const DAY_LABELS = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"];
const EMPTY_PLAN = { vision: "", axes: AXES.map((a) => ({ ...a, goals: [] })) };

/* ---------- tarih yardımcıları ---------- */
const dk = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const todayKey = () => dk(new Date());
function mondayOf(d) {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  x.setHours(0, 0, 0, 0);
  return x;
}
function quarterRange(d = new Date()) {
  const q = Math.floor(d.getMonth() / 3);
  return { start: new Date(d.getFullYear(), q * 3, 1), end: new Date(d.getFullYear(), q * 3 + 3, 0), label: `${d.getFullYear()} · Ç${q + 1}` };
}
function quarterWeeks() {
  const { start, end } = quarterRange();
  const weeks = [];
  let cur = mondayOf(start);
  while (cur <= end) {
    const w = [];
    for (let i = 0; i < 7; i++) {
      const day = new Date(cur);
      day.setDate(cur.getDate() + i);
      w.push(day);
    }
    weeks.push(w);
    cur = new Date(cur);
    cur.setDate(cur.getDate() + 7);
  }
  return weeks;
}
function isoWeek(d = new Date()) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const ys = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return `${date.getUTCFullYear()}-W${String(Math.ceil(((date - ys) / 86400000 + 1) / 7)).padStart(2, "0")}`;
}
const uid = () => Math.random().toString(36).slice(2, 9);

/* ---------- depolama ---------- */
async function loadKey(key) {
  try { const r = await window.storage.get(key); return r ? JSON.parse(r.value) : null; } catch { return null; }
}
async function saveKey(key, val) {
  try { await window.storage.set(key, JSON.stringify(val)); return true; } catch { return false; }
}

/* ---------- eski veriyi taşı ---------- */
function migrate(plan) {
  if (!plan) return EMPTY_PLAN;
  return {
    ...plan,
    axes: plan.axes.map((a) => ({
      ...a,
      goals: (a.goals || []).map((g) =>
        g.type ? g : {
          id: g.id, title: g.title, type: "milestones",
          items: (g.actions || []).map((x) => ({ id: x.id, text: x.text, done: x.done })),
        }
      ),
    })),
  };
}

/* ---------- ilerleme hesabı ---------- */
function goalProgress(g) {
  if (g.type === "counter") return g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
  if (g.type === "milestones") {
    const n = g.items?.length || 0;
    return n ? Math.round((g.items.filter((i) => i.done).length / n) * 100) : 0;
  }
  if (g.type === "calendar") {
    const totalWeeks = quarterWeeks().length;
    const target = (g.weeklyTarget || 3) * totalWeeks;
    const marks = Object.keys(g.marks || {}).length;
    return target ? Math.min(100, Math.round((marks / target) * 100)) : 0;
  }
  return 0;
}

/* ---------- ana bileşen ---------- */
export default function YasamYolHaritasi() {
  const [plan, setPlan] = useState(null);
  const [reviews, setReviews] = useState(null);
  const [tab, setTab] = useState("piramit");
  const [saveState, setSaveState] = useState("");
  const [backupOpen, setBackupOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [backupMsg, setBackupMsg] = useState("");

  useEffect(() => {
    (async () => {
      setPlan(migrate(await loadKey("yolharitasi-plan")));
      setReviews((await loadKey("yolharitasi-reviews")) || []);
    })();
  }, []);

  const flash = (ok) => { setSaveState(ok ? "kaydedildi" : "kayıt hatası — tekrar deneyin"); setTimeout(() => setSaveState(""), 1800); };
  const persistPlan = async (next) => { setPlan(next); flash(await saveKey("yolharitasi-plan", next)); };
  const persistReviews = async (next) => { setReviews(next); flash(await saveKey("yolharitasi-reviews", next)); };

  const allGoals = useMemo(
    () => (plan ? plan.axes.flatMap((a) => a.goals.map((g) => ({ ...g, axis: a }))) : []),
    [plan]
  );

  const toggleMark = (goalId, dateKey) => {
    const next = {
      ...plan,
      axes: plan.axes.map((a) => ({
        ...a,
        goals: a.goals.map((g) => {
          if (g.id !== goalId) return g;
          const marks = { ...(g.marks || {}) };
          if (marks[dateKey]) delete marks[dateKey]; else marks[dateKey] = true;
          return { ...g, marks };
        }),
      })),
    };
    persistPlan(next);
  };

  const exportJson = () => JSON.stringify({ v: 1, exportedAt: new Date().toISOString(), plan, reviews }, null, 2);

  const copyExport = async () => {
    try {
      await navigator.clipboard.writeText(exportJson());
      setBackupMsg("Panoya kopyalandı — güvenli bir yere (not uygulaması, dosya) yapıştır.");
    } catch {
      setBackupMsg("Otomatik kopyalama engellendi — metni elle seçip kopyala.");
    }
  };

  const runImport = async () => {
    try {
      const data = JSON.parse(importText);
      if (!data.plan || !Array.isArray(data.plan.axes)) throw new Error("plan yok");
      const p = migrate(data.plan);
      const r = Array.isArray(data.reviews) ? data.reviews : [];
      setPlan(p); setReviews(r);
      const ok1 = await saveKey("yolharitasi-plan", p);
      const ok2 = await saveKey("yolharitasi-reviews", r);
      setBackupMsg(ok1 && ok2 ? "Geri yükleme tamam — tüm veriler bu kopyaya taşındı." : "Veri yüklendi ama kayıt hatası oluştu, tekrar dene.");
      setImportText("");
    } catch {
      setBackupMsg("Bu metin geçerli bir yedek değil. Dışa aktarılan JSON'un tamamını yapıştırdığından emin ol.");
    }
  };

  if (!plan || !reviews) {
    return <div style={{ fontFamily: "Archivo, sans-serif", padding: 48, color: "#5E6E8C" }}>Yol haritası yükleniyor…</div>;
  }

  return (
    <div className="app">
      <style>{css}</style>
      <header className="hdr">
        <div className="hdr-top">
          <span className="eyebrow">Kişisel Yol Haritası · {quarterRange().label}</span>
          <span className="hdr-right">
            <span className="save-state">{saveState}</span>
            <button className="backup-btn" onClick={() => { setBackupOpen(!backupOpen); setBackupMsg(""); }}>
              {backupOpen ? "Yedek panelini kapat" : "Yedekle / Geri yükle"}
            </button>
          </span>
        </div>
        {backupOpen && (
          <div className="backup">
            <div className="backup-col">
              <span className="mono-label">Dışa aktar</span>
              <textarea readOnly rows={5} value={exportJson()} onFocus={(e) => e.target.select()} />
              <button className="btn" onClick={copyExport}>Panoya kopyala</button>
            </div>
            <div className="backup-col">
              <span className="mono-label">İçe aktar</span>
              <textarea rows={5} value={importText} onChange={(e) => setImportText(e.target.value)}
                placeholder="Daha önce dışa aktardığın JSON'u buraya yapıştır" />
              <button className="btn" onClick={runImport} disabled={!importText.trim()}>Geri yükle</button>
            </div>
            {backupMsg && <p className="backup-msg">{backupMsg}</p>}
            <p className="hint" style={{ margin: 0, flexBasis: "100%" }}>
              Geri yükleme bu kopyadaki mevcut verilerin üzerine yazar. Sohbetteki artifact ile yayınlanan kopya ayrı depolar kullanır — veriyi bu panelle aralarında taşıyabilirsin.
            </p>
          </div>
        )}
        <VisionBlock vision={plan.vision} onChange={(v) => persistPlan({ ...plan, vision: v })} />
        <div className="chain">
          <span>Vizyon</span><i>▸</i><span>Eksen</span><i>▸</i><span>Hedef</span><i>▸</i><span>Gösterge</span>
          <em>her işaretleme zincire bağlanır — bağlanamayan eylem gürültüdür</em>
        </div>
      </header>

      <nav className="tabs">
        {[["piramit", "Piramit"], ["takvim", "Takvim"], ["review", "Haftalık Review"], ["gidisat", "Gidişat"]].map(([id, label]) => (
          <button key={id} className={tab === id ? "tab on" : "tab"} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>

      {tab === "piramit" && <Piramit plan={plan} persistPlan={persistPlan} />}
      {tab === "takvim" && <TakvimTab goals={allGoals} onToggle={toggleMark} />}
      {tab === "review" && <Review goals={allGoals} reviews={reviews} persistReviews={persistReviews} />}
      {tab === "gidisat" && <Gidisat reviews={reviews} goals={allGoals} plan={plan} persistReviews={persistReviews} />}
    </div>
  );
}

/* ---------- vizyon ---------- */
function VisionBlock({ vision, onChange }) {
  const [editing, setEditing] = useState(!vision);
  const [draft, setDraft] = useState(vision);
  if (editing) {
    return (
      <div className="vision-edit">
        <label className="mono-label">Vizyon · 3–5 yıl</label>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2}
          placeholder="3–5 yıl sonra kim olmak istiyorsun? Tek, net bir cümle yaz." />
        <button className="btn primary" onClick={() => { if (draft.trim()) { onChange(draft.trim()); setEditing(false); } }}>
          Vizyonu kaydet
        </button>
      </div>
    );
  }
  return <h1 className="vision" onClick={() => { setDraft(vision); setEditing(true); }} title="Düzenlemek için tıkla">{vision}</h1>;
}

/* ---------- sekme: piramit ---------- */
function Piramit({ plan, persistPlan }) {
  const updateAxis = (axisId, goals) =>
    persistPlan({ ...plan, axes: plan.axes.map((a) => (a.id === axisId ? { ...a, goals } : a)) });
  return (
    <div className="axes">
      {plan.axes.map((axis) => (
        <AxisCard key={axis.id} axis={axis} onGoals={(g) => updateAxis(axis.id, g)} />
      ))}
    </div>
  );
}

function AxisCard({ axis, onGoals }) {
  const [newGoal, setNewGoal] = useState("");
  const [newType, setNewType] = useState("calendar");
  const avg = axis.goals.length ? Math.round(axis.goals.reduce((s, g) => s + goalProgress(g), 0) / axis.goals.length) : null;

  const addGoal = () => {
    if (!newGoal.trim()) return;
    const base = { id: uid(), title: newGoal.trim(), type: newType };
    const g =
      newType === "calendar" ? { ...base, marks: {}, weeklyTarget: 3 }
      : newType === "counter" ? { ...base, current: 0, target: 10, unit: "" }
      : { ...base, items: [] };
    onGoals([...axis.goals, g]);
    setNewGoal("");
  };

  return (
    <section className="axis">
      <div className="axis-head">
        <span className="axis-code">{axis.id}</span>
        <h2>{axis.name}</h2>
        {avg !== null && <span className="axis-avg">%{avg}</span>}
      </div>

      {axis.goals.length === 0 && <p className="empty">Bu eksende henüz hedef yok. Bu çeyrek için 1–3 hedef ekle ve göstergesini seç.</p>}

      {axis.goals.map((goal, gi) => (
        <GoalCard key={goal.id} code={`${axis.id}-${gi + 1}`} goal={goal}
          onChange={(g) => onGoals(axis.goals.map((x) => (x.id === goal.id ? g : x)))}
          onDelete={() => onGoals(axis.goals.filter((x) => x.id !== goal.id))} />
      ))}

      <div className="add-block">
        <div className="add-row">
          <input value={newGoal} onChange={(e) => setNewGoal(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addGoal()}
            placeholder="Yeni çeyreklik hedef (örn. haftada 3 gün koş)" />
          <button className="btn" onClick={addGoal}>Ekle</button>
        </div>
        <div className="type-pick">
          <span className="mono-label" style={{ margin: 0 }}>Gösterge:</span>
          {TYPES.map((t) => (
            <button key={t.id} className={newType === t.id ? "type on" : "type"} onClick={() => setNewType(t.id)}>{t.label}</button>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- hedef kartı ---------- */
function GoalCard({ code, goal, onChange, onDelete }) {
  const p = goalProgress(goal);
  const typeShort = TYPES.find((t) => t.id === goal.type)?.short;
  return (
    <div className="goal">
      <div className="goal-row">
        <span className="goal-code">{code}</span>
        <span className="goal-title">{goal.title}</span>
        <span className="type-badge">{typeShort}</span>
        <button className="x" onClick={onDelete} title="Hedefi sil">×</button>
      </div>
      <div className="mini-bar"><div className="mini-fill" style={{ width: `${p}%` }} /><span className="pct">%{p}</span></div>

      {goal.type === "calendar" && <CalendarTracker goal={goal} onChange={onChange} />}
      {goal.type === "counter" && <CounterTracker goal={goal} onChange={onChange} />}
      {goal.type === "milestones" && <MilestoneTracker goal={goal} onChange={onChange} />}
    </div>
  );
}

/* takvim işaretleme: bu hafta + geçen hafta */
function CalendarTracker({ goal, onChange }) {
  const today = todayKey();
  const marks = goal.marks || {};
  const rows = [-1, 0].map((off) => {
    const mon = mondayOf(new Date());
    mon.setDate(mon.getDate() + off * 7);
    return [...Array(7)].map((_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
  });
  const thisWeekCount = rows[1].filter((d) => marks[dk(d)]).length;

  const toggle = (key) => {
    const next = { ...marks };
    if (next[key]) delete next[key]; else next[key] = true;
    onChange({ ...goal, marks: next });
  };

  return (
    <div className="cal-tracker">
      <div className="cal-grid">
        <span className="cal-rowlabel">geçen</span>
        {rows[0].map((d) => <DayCell key={dk(d)} d={d} marked={!!marks[dk(d)]} future={dk(d) > today} onToggle={toggle} />)}
        <span className="cal-rowlabel">bu hafta</span>
        {rows[1].map((d) => <DayCell key={dk(d)} d={d} marked={!!marks[dk(d)]} future={dk(d) > today} onToggle={toggle} today={dk(d) === today} />)}
      </div>
      <div className="cal-meta">
        <span>Bu hafta <b>{thisWeekCount}/{goal.weeklyTarget || 3}</b></span>
        <label>
          haftalık hedef
          <input type="number" min="1" max="7" value={goal.weeklyTarget || 3}
            onChange={(e) => onChange({ ...goal, weeklyTarget: Math.max(1, Math.min(7, +e.target.value || 1)) })} />
          gün
        </label>
      </div>
    </div>
  );
}
function DayCell({ d, marked, future, today, onToggle }) {
  const key = dk(d);
  return (
    <button
      className={"day" + (marked ? " marked" : "") + (future ? " future" : "") + (today ? " today" : "")}
      disabled={future} onClick={() => onToggle(key)}
      title={`${key} · ${DAY_LABELS[(d.getDay() + 6) % 7]}`}
      aria-label={`${key} işaretle`}
    >
      <i>{DAY_LABELS[(d.getDay() + 6) % 7]}</i>
      <b>{d.getDate()}</b>
    </button>
  );
}

/* sayaç */
function CounterTracker({ goal, onChange }) {
  return (
    <div className="counter">
      <button className="step" onClick={() => onChange({ ...goal, current: Math.max(0, goal.current - 1) })}>−</button>
      <span className="counter-val">{goal.current}</span>
      <button className="step" onClick={() => onChange({ ...goal, current: goal.current + 1 })}>+</button>
      <span className="counter-sep">/</span>
      <input className="counter-target" type="number" min="1" value={goal.target}
        onChange={(e) => onChange({ ...goal, target: Math.max(1, +e.target.value || 1) })} />
      <input className="counter-unit" value={goal.unit || ""} placeholder="birim"
        onChange={(e) => onChange({ ...goal, unit: e.target.value })} />
    </div>
  );
}

/* kilometre taşları */
function MilestoneTracker({ goal, onChange }) {
  const [txt, setTxt] = useState("");
  const items = goal.items || [];
  const add = () => {
    if (!txt.trim()) return;
    onChange({ ...goal, items: [...items, { id: uid(), text: txt.trim(), done: false }] });
    setTxt("");
  };
  return (
    <div className="actions">
      {items.map((a) => (
        <label key={a.id} className={a.done ? "action done" : "action"}>
          <input type="checkbox" checked={a.done}
            onChange={() => onChange({ ...goal, items: items.map((x) => (x.id === a.id ? { ...x, done: !x.done } : x)) })} />
          <span>{a.text}</span>
          <button className="x sm" onClick={(e) => { e.preventDefault(); onChange({ ...goal, items: items.filter((x) => x.id !== a.id) }); }}>×</button>
        </label>
      ))}
      <div className="add-row">
        <input value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="Kilometre taşı ekle" />
        <button className="btn" onClick={add}>Ekle</button>
      </div>
    </div>
  );
}

/* ---------- sekme: takvim (çeyrek ısı haritası) ---------- */
function TakvimTab({ goals, onToggle }) {
  const calGoals = goals.filter((g) => g.type === "calendar");
  const weeks = quarterWeeks();
  const { start, end } = quarterRange();
  const today = todayKey();
  const [selected, setSelected] = useState(today);

  const dayData = useMemo(() => {
    const map = {};
    calGoals.forEach((g) => Object.keys(g.marks || {}).forEach((k) => {
      if (!map[k]) map[k] = [];
      map[k].push(g);
    }));
    return map;
  }, [goals]);

  const elapsed = weeks.flat().filter((d) => d >= start && d <= end && dk(d) <= today);
  const filledDays = elapsed.filter((d) => dayData[dk(d)]?.length).length;
  const doluluk = elapsed.length ? Math.round((filledDays / elapsed.length) * 100) : 0;
  const totalMarks = Object.values(dayData).reduce((s, a) => s + a.length, 0);

  if (calGoals.length === 0) {
    return <p className="empty pad">Takvim göstergeli hedef yok. Piramit sekmesinde "Takvim işaretleme" tipiyle hedef eklediğinde işaretlemelerin burada birikecek.</p>;
  }

  const selDate = new Date(selected + "T00:00:00");
  const selFuture = selected > today;
  const selMarks = dayData[selected]?.length || 0;

  return (
    <div className="takvim">
      <div className="stats">
        <div className="stat"><span className="mono-label">Çeyrek doluluğu</span><span className="stat-num" style={{ color: "#E8590C" }}>%{doluluk}</span></div>
        <div className="stat"><span className="mono-label">İşaretli gün</span><span className="stat-num">{filledDays}/{elapsed.length}</span></div>
        <div className="stat"><span className="mono-label">Toplam işaret</span><span className="stat-num">{totalMarks}</span></div>
      </div>

      <div className="takvim-body">
        <div className="heat-col">
          <div className="heat-head">{DAY_LABELS.map((l) => <span key={l}>{l}</span>)}</div>
          <div className="heat">
            {weeks.map((w, wi) => (
              <div className="heat-row" key={wi}>
                {w.map((d) => {
                  const key = dk(d);
                  const out = d < start || d > end;
                  const future = key > today;
                  const n = dayData[key]?.length || 0;
                  const cls = out ? "cell out" : future ? "cell future" : n === 0 ? "cell" : n === 1 ? "cell i1" : n === 2 ? "cell i2" : "cell i3";
                  return (
                    <button key={key} disabled={out}
                      className={cls + (key === today ? " now" : "") + (key === selected ? " sel" : "")}
                      onClick={() => !out && setSelected(key)}
                      aria-label={out ? undefined : `${key} gününü seç`}
                      title={out ? "" : key}>
                      {!out && d.getDate() === 1 ? <em>{d.toLocaleDateString("tr-TR", { month: "short" })}</em> : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="heat-legend">
            <span>az</span><div className="cell demo" /><div className="cell demo i1" /><div className="cell demo i2" /><div className="cell demo i3" /><span>çok</span>
          </div>
        </div>

        <aside className="day-detail">
          <span className="mono-label">Seçili gün</span>
          <h4 className="day-title">
            {selDate.toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" })}
            {selected === today && <em> · bugün</em>}
          </h4>
          <p className="day-sum">{selFuture ? "Gelecek gün — henüz işaretlenemez." : selMarks ? `${selMarks} hedefe işaretleme yapılmış.` : "Bu gün için işaretleme yok."}</p>
          <div className="dgoals">
            {calGoals.map((g) => {
              const marked = !!(g.marks || {})[selected];
              return (
                <button key={g.id} className={marked ? "dgoal on" : "dgoal"} disabled={selFuture}
                  onClick={() => onToggle(g.id, selected)}
                  title={selFuture ? "" : marked ? "İşareti kaldır" : "Bu gün için işaretle"}>
                  <span className="goal-code">{g.axis.id}</span>
                  <span className="dgoal-title">{g.title}</span>
                  <b>{marked ? "✓" : "—"}</b>
                </button>
              );
            })}
          </div>
          {!selFuture && <p className="hint" style={{ marginBottom: 0 }}>Satıra tıklayarak seçili gün için işareti ekleyip kaldırabilirsin.</p>}
        </aside>
      </div>
    </div>
  );
}

/* ---------- sekme: haftalık review ---------- */
function Review({ goals, reviews, persistReviews }) {
  const week = isoWeek();
  const existing = reviews.find((r) => r.week === week);
  const [scores, setScores] = useState(existing ? { ...existing.scores } : {});
  const [note, setNote] = useState(existing ? existing.note : "");

  if (goals.length === 0) return <p className="empty pad">Review yapmak için önce Piramit sekmesinden hedef ekle.</p>;

  const scored = goals.filter((g) => scores[g.id] != null);
  const alignment = scored.length ? Math.round((scored.reduce((s, g) => s + scores[g.id], 0) / (scored.length * 5)) * 100) : null;

  const save = () => {
    const entry = { week, date: todayKey(), scores, note: note.trim(), alignment: alignment ?? 0 };
    persistReviews([...reviews.filter((r) => r.week !== week), entry].sort((a, b) => (a.week < b.week ? -1 : 1)));
  };

  return (
    <div className="review">
      <div className="review-head">
        <div><span className="mono-label">Hafta</span><span className="week-code">{week}</span></div>
        <div className="align-box"><span className="mono-label">Hizalanma</span><span className="align-num">{alignment === null ? "—" : `%${alignment}`}</span></div>
      </div>
      <p className="hint">Her hedef için puanla: bu hafta yaptıkların bu hedefe ne kadar hizmet etti? (0 = hiç · 5 = tam odak)</p>
      {goals.map((g) => (
        <div className="score-row" key={g.id}>
          <div className="score-meta"><span className="goal-code">{g.axis.id}</span><span>{g.title}</span></div>
          <div className="score-btns">
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <button key={n} className={scores[g.id] === n ? "score on" : "score"} onClick={() => setScores({ ...scores, [g.id]: n })}>{n}</button>
            ))}
          </div>
        </div>
      ))}
      <label className="mono-label" style={{ marginTop: 18 }}>Haftanın notu</label>
      <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)}
        placeholder="Ne işe yaradı, ne gürültüydü? Gelecek hafta neyi değiştireceksin?" />
      <button className="btn primary" onClick={save} disabled={alignment === null}>
        {existing ? "Review'u güncelle" : "Review'u kaydet"}
      </button>
      {existing && <p className="hint">Bu hafta için kayıtlı review var — kaydedersen üzerine yazılır.</p>}
    </div>
  );
}

/* ---------- sekme: gidişat ---------- */
function Gidisat({ reviews, goals, plan, persistReviews }) {
  const [loadingWeek, setLoadingWeek] = useState(null);
  const [err, setErr] = useState("");

  if (reviews.length === 0) return <p className="empty pad">Henüz review yok. İlk haftalık review'unu kaydettiğinde gidişat burada birikecek.</p>;

  const last = reviews.slice(-12);
  const avgAll = Math.round(reviews.reduce((s, r) => s + r.alignment, 0) / reviews.length);
  const trend = reviews.length >= 2 ? reviews[reviews.length - 1].alignment - reviews[reviews.length - 2].alignment : 0;

  const getComment = async (rev) => {
    setLoadingWeek(rev.week);
    setErr("");
    try {
      const goalLines = goals.map((g) => {
        const score = rev.scores?.[g.id];
        return `- [${g.axis.id}] ${g.title} · çeyrek ilerlemesi %${goalProgress(g)}${score != null ? ` · bu haftaki odak puanı ${score}/5` : ""}`;
      }).join("\n");
      const history = reviews.filter((r) => r.week <= rev.week)
        .map((r) => `${r.week}: hizalanma %${r.alignment}${r.note ? ` · not: "${r.note}"` : ""}`).join("\n");

      const prompt = `Sen deneyimli, net konuşan bir kişisel strateji koçusun. Kullanıcı hayatını bir strateji piramidiyle yönetiyor: vizyon > eksenler > çeyreklik hedefler > eylemler. Aşağıdaki verilere bakarak SADECE ${rev.week} haftası için kısa bir değerlendirme yaz.

VİZYON (3-5 yıl): ${plan.vision || "(henüz yazılmamış)"}

HEDEFLER VE DURUM:
${goalLines || "(hedef yok)"}

HAFTALIK GEÇMİŞ (değerlendirilen haftaya kadar):
${history}

DEĞERLENDİRİLEN HAFTA: ${rev.week} · hizalanma %${rev.alignment}
KULLANICININ HAFTA NOTU: ${rev.note ? `"${rev.note}"` : "(not yazılmamış)"}

Kurallar:
- Türkçe yaz, samimi ama net bir koç tonu kullan.
- En fazla 4 cümle: 1-2 cümle bu haftanın dürüst değerlendirmesi (güçlü ve zayıf ekseni isimlendir), 1-2 cümle gelecek hafta için somut, uygulanabilir tek bir öneri.
- Genel geçer motivasyon cümlesi kurma; verilerdeki gerçek örüntülere dayan.
- SADECE düz metin döndür: başlık, madde işareti, markdown, tırnak kullanma.`;

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 1000,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      const data = await response.json();
      const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
      if (!text) throw new Error("boş yanıt");
      persistReviews(reviews.map((r) => (r.week === rev.week ? { ...r, aiComment: text } : r)));
    } catch {
      setErr(`${rev.week} için yorum alınamadı — bağlantıyı kontrol edip tekrar dene.`);
    } finally {
      setLoadingWeek(null);
    }
  };

  return (
    <div className="gidisat">
      <div className="stats">
        <div className="stat"><span className="mono-label">Son hafta</span><span className="stat-num">%{reviews[reviews.length - 1].alignment}</span></div>
        <div className="stat"><span className="mono-label">Ortalama</span><span className="stat-num">%{avgAll}</span></div>
        <div className="stat"><span className="mono-label">Değişim</span>
          <span className="stat-num" style={{ color: trend >= 0 ? "#1d7a3f" : "#c22" }}>{trend >= 0 ? "+" : ""}{trend}</span></div>
      </div>
      <div className="chart" role="img" aria-label="Haftalık hizalanma grafiği">
        {last.map((r) => (
          <div className="bar-wrap" key={r.week} title={`${r.week} · %${r.alignment}`}>
            <div className="bar" style={{ height: `${Math.max(r.alignment, 4)}%` }} />
            <span className="bar-label">{r.week.split("-W")[1]}</span>
          </div>
        ))}
      </div>
      {err && <p className="backup-msg" style={{ color: "#c22", marginTop: 10 }}>{err}</p>}
      <h3 className="mono-label" style={{ marginTop: 24 }}>Review geçmişi</h3>
      {[...reviews].reverse().map((r) => (
        <div className="hist" key={r.week}>
          <div className="hist-head"><span className="week-code sm">{r.week}</span><span className="pct">%{r.alignment}</span></div>
          <div className="hist-body">
            <div className="hist-half">
              <span className="mini-tag">Senin notun</span>
              <p className="hist-note">{r.note || "—"}</p>
            </div>
            <div className="hist-half ai">
              <span className="mini-tag ai-tag">Claude yorumu</span>
              {r.aiComment ? (
                <>
                  <p className="hist-note">{r.aiComment}</p>
                  <button className="ai-btn" onClick={() => getComment(r)} disabled={loadingWeek !== null}>
                    {loadingWeek === r.week ? "değerlendiriyor…" : "yeniden yorumla"}
                  </button>
                </>
              ) : (
                <button className="ai-btn" onClick={() => getComment(r)} disabled={loadingWeek !== null}>
                  {loadingWeek === r.week ? "değerlendiriyor…" : "Yorum al"}
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
      {goals.length > 0 && <p className="hint" style={{ marginTop: 16 }}>Aktif hedef sayısı: {goals.length}</p>}
    </div>
  );
}

/* ---------- stil ---------- */
const css = `
@import url('https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&family=IBM+Plex+Mono:wght@400;600&display=swap');
:root{--paper:#EDF1F7;--panel:#FFFFFF;--ink:#16233F;--cobalt:#2244C8;--signal:#E8590C;--muted:#5E6E8C;--line:#C9D4E6}
*{box-sizing:border-box;margin:0}
body{background:var(--paper)}
.app{font-family:'Archivo',sans-serif;color:var(--ink);min-height:100vh;padding:28px 20px 64px;max-width:860px;margin:0 auto;
  background:linear-gradient(var(--line) 1px,transparent 1px) 0 0/100% 56px,linear-gradient(90deg,var(--line) 1px,transparent 1px) 0 0/56px 100%;
  background-color:var(--paper)}
.hdr{margin-bottom:20px}
.hdr-top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:14px}
.eyebrow{font-family:'IBM Plex Mono',monospace;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--cobalt);font-weight:600}
.save-state{font-family:'IBM Plex Mono',monospace;font-size:11px;color:var(--muted)}
.hdr-right{display:flex;align-items:center;gap:10px}
.backup-btn{font-family:'IBM Plex Mono',monospace;font-size:11px;padding:5px 9px;border:1px solid var(--line);background:var(--panel);color:var(--ink);cursor:pointer;border-radius:2px}
.backup-btn:hover{border-color:var(--cobalt);color:var(--cobalt)}
.backup{display:flex;gap:14px;flex-wrap:wrap;border:1px dashed var(--cobalt);background:var(--panel);padding:14px;margin-bottom:14px}
.backup-col{flex:1 1 240px;display:flex;flex-direction:column;gap:8px}
.backup textarea{font-family:'IBM Plex Mono',monospace;font-size:11px}
.backup-msg{flex-basis:100%;font-size:12px;font-weight:600;color:var(--cobalt);margin:0}
.vision{font-size:clamp(24px,4.5vw,38px);font-weight:800;line-height:1.12;cursor:pointer;font-variation-settings:'wdth' 112;letter-spacing:-.01em;max-width:720px}
.vision:hover{color:var(--cobalt)}
.vision-edit{display:flex;flex-direction:column;gap:10px;max-width:640px}
.mono-label{font-family:'IBM Plex Mono',monospace;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);display:block;margin-bottom:6px}
.chain{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px;font-family:'IBM Plex Mono',monospace;font-size:11px;color:var(--muted)}
.chain span{border:1px solid var(--line);background:var(--panel);padding:3px 8px;border-radius:3px}
.chain i{font-style:normal;color:var(--signal)}
.chain em{font-style:italic;margin-left:6px;font-family:'Archivo',sans-serif;font-size:12px}
.tabs{display:flex;border:1px solid var(--ink);width:fit-content;margin:8px 0 22px;background:var(--panel);flex-wrap:wrap}
.tab{font-family:'IBM Plex Mono',monospace;font-size:12px;letter-spacing:.06em;padding:9px 14px;background:transparent;border:none;cursor:pointer;color:var(--ink);border-right:1px solid var(--line)}
.tab:last-child{border-right:none}
.tab.on{background:var(--ink);color:#fff}
.tab:focus-visible,.btn:focus-visible,.score:focus-visible,.day:focus-visible,.type:focus-visible{outline:2px solid var(--signal);outline-offset:2px}
.axes{display:flex;flex-direction:column;gap:16px}
.axis{background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--cobalt);padding:16px 18px}
.axis-head{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.axis-code{font-family:'IBM Plex Mono',monospace;font-weight:600;font-size:13px;color:#fff;background:var(--cobalt);width:26px;height:26px;display:grid;place-items:center;border-radius:3px}
.axis h2{font-size:17px;font-weight:700;flex:1}
.axis-avg{font-family:'IBM Plex Mono',monospace;font-size:14px;font-weight:600;color:var(--cobalt)}
.goal{border:1px solid var(--line);padding:12px;margin-bottom:10px;background:#FAFBFE}
.goal-row{display:flex;align-items:baseline;gap:8px}
.goal-code{font-family:'IBM Plex Mono',monospace;font-size:11px;color:var(--signal);font-weight:600;flex-shrink:0}
.goal-title{flex:1;font-weight:600;font-size:14px}
.type-badge{font-family:'IBM Plex Mono',monospace;font-size:10px;color:var(--muted);border:1px solid var(--line);padding:2px 5px;border-radius:2px}
.mini-bar{position:relative;height:6px;background:var(--line);margin:10px 0 4px;border-radius:3px}
.mini-fill{height:100%;background:var(--signal);border-radius:3px;transition:width .3s ease}
.mini-bar .pct{position:absolute;right:0;top:8px}
.pct{font-family:'IBM Plex Mono',monospace;font-size:12px;font-weight:600}
.cal-tracker{margin-top:22px}
.cal-grid{display:grid;grid-template-columns:52px repeat(7,1fr);gap:4px;align-items:center;max-width:420px}
.cal-rowlabel{font-family:'IBM Plex Mono',monospace;font-size:10px;color:var(--muted)}
.day{border:1px solid var(--line);background:var(--panel);cursor:pointer;padding:4px 0;display:flex;flex-direction:column;align-items:center;gap:1px;border-radius:3px}
.day i{font-style:normal;font-family:'IBM Plex Mono',monospace;font-size:9px;color:var(--muted)}
.day b{font-family:'IBM Plex Mono',monospace;font-size:12px}
.day.marked{background:var(--cobalt);border-color:var(--cobalt)}
.day.marked i,.day.marked b{color:#fff}
.day.today{border-color:var(--signal);border-width:2px}
.day.future{opacity:.35;cursor:not-allowed}
.cal-meta{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:12px;color:var(--muted);max-width:420px;flex-wrap:wrap;gap:8px}
.cal-meta b{color:var(--ink)}
.cal-meta label{display:flex;align-items:center;gap:6px;font-family:'IBM Plex Mono',monospace;font-size:11px}
.cal-meta input{width:44px;padding:3px 4px;border:1px solid var(--line);font-family:'IBM Plex Mono',monospace;text-align:center}
.counter{display:flex;align-items:center;gap:8px;margin-top:22px;flex-wrap:wrap}
.step{width:32px;height:32px;border:1px solid var(--ink);background:var(--panel);font-size:17px;cursor:pointer;font-family:'IBM Plex Mono',monospace}
.step:hover{background:var(--ink);color:#fff}
.counter-val{font-family:'IBM Plex Mono',monospace;font-size:22px;font-weight:600;min-width:44px;text-align:center}
.counter-sep{color:var(--muted)}
.counter-target{width:64px;padding:6px;border:1px solid var(--line);font-family:'IBM Plex Mono',monospace;font-size:14px;text-align:center}
.counter-unit{width:90px;padding:6px 8px;border:1px solid var(--line);font-family:'Archivo',sans-serif;font-size:13px}
.actions{margin-top:18px}
.action{display:flex;align-items:center;gap:8px;font-size:13px;padding:4px 0}
.action input{accent-color:var(--cobalt)}
.action.done span{text-decoration:line-through;color:var(--muted)}
.action span{flex:1}
.add-block{margin-top:12px}
.add-row{display:flex;gap:8px;margin-top:10px}
.add-row input,textarea{flex:1;font-family:'Archivo',sans-serif;font-size:13px;padding:9px 10px;border:1px solid var(--line);background:var(--panel);color:var(--ink);width:100%;resize:vertical}
.add-row input:focus,textarea:focus{outline:none;border-color:var(--cobalt)}
.type-pick{display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap}
.type{font-family:'IBM Plex Mono',monospace;font-size:11px;padding:5px 9px;border:1px solid var(--line);background:var(--panel);cursor:pointer;color:var(--ink);border-radius:2px}
.type.on{background:var(--cobalt);border-color:var(--cobalt);color:#fff}
.btn{font-family:'IBM Plex Mono',monospace;font-size:12px;padding:9px 14px;cursor:pointer;border:1px solid var(--ink);background:var(--panel);color:var(--ink);white-space:nowrap}
.btn:hover{background:var(--ink);color:#fff}
.btn.primary{background:var(--cobalt);border-color:var(--cobalt);color:#fff;align-self:flex-start;margin-top:10px}
.btn.primary:hover{background:#1a36a3}
.btn:disabled{opacity:.45;cursor:not-allowed}
.x{background:none;border:none;color:var(--muted);cursor:pointer;font-size:16px;line-height:1;padding:0 2px}
.x:hover{color:#c22}
.x.sm{font-size:13px}
.empty{color:var(--muted);font-size:13px;font-style:italic;padding:6px 0}
.empty.pad{padding:24px;background:var(--panel);border:1px dashed var(--line)}
.hint{font-size:12px;color:var(--muted);margin:8px 0 14px}
.takvim{background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--signal);padding:18px}
.stats{display:flex;gap:24px;margin-bottom:18px;flex-wrap:wrap}
.stat-num{font-family:'IBM Plex Mono',monospace;font-size:26px;font-weight:600}
.heat-head{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;max-width:460px;margin-bottom:4px}
.heat-head span{font-family:'IBM Plex Mono',monospace;font-size:10px;color:var(--muted);text-align:center}
.heat{display:flex;flex-direction:column;gap:4px;max-width:460px}
.heat-row{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.takvim-body{display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start}
.heat-col{flex:1 1 300px;max-width:460px}
.cell{aspect-ratio:1;border:1px solid var(--line);background:var(--panel);border-radius:3px;position:relative;padding:0;cursor:pointer;font:inherit}
.cell:disabled{cursor:default}
.cell.sel{outline:2px solid var(--ink);outline-offset:1px;z-index:1}
.cell:focus-visible{outline:2px solid var(--signal);outline-offset:1px}
.day-detail{flex:1 1 240px;min-width:240px;border:1px solid var(--line);border-left:3px solid var(--cobalt);background:#FAFBFE;padding:14px}
.day-title{font-size:16px;font-weight:700;margin:2px 0 6px}
.day-title em{font-style:normal;font-family:'IBM Plex Mono',monospace;font-size:11px;color:var(--signal);font-weight:600}
.day-sum{font-size:12px;color:var(--muted);margin-bottom:10px}
.dgoals{display:flex;flex-direction:column;gap:6px;margin-bottom:10px}
.dgoal{display:flex;align-items:baseline;gap:8px;text-align:left;border:1px solid var(--line);background:var(--panel);padding:8px 10px;cursor:pointer;font-family:'Archivo',sans-serif;font-size:13px;color:var(--ink);border-radius:3px}
.dgoal:hover:not(:disabled){border-color:var(--cobalt)}
.dgoal:disabled{opacity:.5;cursor:not-allowed}
.dgoal.on{background:var(--cobalt);border-color:var(--cobalt);color:#fff}
.dgoal.on .goal-code{color:#FFD9C2}
.dgoal-title{flex:1;font-weight:600}
.dgoal b{font-family:'IBM Plex Mono',monospace}
.dgoal:focus-visible{outline:2px solid var(--signal);outline-offset:2px}
.cell em{position:absolute;top:-2px;left:2px;font-family:'IBM Plex Mono',monospace;font-size:8px;font-style:normal;color:var(--signal);font-weight:600}
.cell.out{border:none;background:transparent}
.cell.future{border-style:dashed;opacity:.5}
.cell.i1{background:#B9C7F2;border-color:#B9C7F2}
.cell.i2{background:#6E8AE8;border-color:#6E8AE8}
.cell.i3{background:var(--cobalt);border-color:var(--cobalt)}
.cell.now{outline:2px solid var(--signal);outline-offset:1px}
.cell.demo{width:16px;height:16px;aspect-ratio:auto}
.heat-legend{display:flex;align-items:center;gap:5px;margin-top:10px;font-family:'IBM Plex Mono',monospace;font-size:10px;color:var(--muted)}
.review{background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--signal);padding:18px}
.review-head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6px}
.week-code{font-family:'IBM Plex Mono',monospace;font-size:20px;font-weight:600}
.week-code.sm{font-size:13px}
.align-box{text-align:right}
.align-num{font-family:'IBM Plex Mono',monospace;font-size:30px;font-weight:600;color:var(--signal)}
.score-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 0;border-bottom:1px dashed var(--line);flex-wrap:wrap}
.score-meta{display:flex;gap:8px;align-items:baseline;font-size:13px;font-weight:600;flex:1;min-width:180px}
.score-btns{display:flex;gap:4px}
.score{width:30px;height:30px;border:1px solid var(--line);background:var(--panel);cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:12px;color:var(--ink)}
.score.on{background:var(--signal);border-color:var(--signal);color:#fff;font-weight:600}
.gidisat{background:var(--panel);border:1px solid var(--line);padding:18px}
.chart{display:flex;align-items:flex-end;gap:8px;height:140px;border-bottom:2px solid var(--ink);padding:0 4px}
.bar-wrap{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;max-width:56px}
.bar{width:100%;background:var(--cobalt);transition:height .3s ease}
.bar-label{font-family:'IBM Plex Mono',monospace;font-size:10px;color:var(--muted);margin-top:4px}
.hist{border-bottom:1px dashed var(--line);padding:10px 0}
.hist-head{display:flex;justify-content:space-between}
.hist-body{display:flex;gap:14px;flex-wrap:wrap;margin-top:6px}
.hist-half{flex:1 1 240px;min-width:220px}
.hist-half.ai{border-left:3px solid var(--signal);padding-left:10px}
.mini-tag{font-family:'IBM Plex Mono',monospace;font-size:9px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);display:block;margin-bottom:3px}
.ai-tag{color:var(--signal)}
.ai-btn{font-family:'IBM Plex Mono',monospace;font-size:11px;padding:5px 10px;border:1px solid var(--signal);background:var(--panel);color:var(--signal);cursor:pointer;border-radius:2px;margin-top:4px}
.ai-btn:hover:not(:disabled){background:var(--signal);color:#fff}
.ai-btn:disabled{opacity:.5;cursor:wait}
.hist-note{font-size:13px;color:var(--muted);margin-top:4px}
@media (prefers-reduced-motion:reduce){.bar,.mini-fill{transition:none}}
@media (max-width:560px){.app{padding:20px 12px 48px}.score-row{flex-direction:column;align-items:flex-start}.cal-grid{grid-template-columns:44px repeat(7,1fr)}}
`;
