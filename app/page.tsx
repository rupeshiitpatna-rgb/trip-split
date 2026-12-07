"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Trip = {
  id: string; name: string; origin: string; destination: string;
  start_date: string; end_date: string; currency: string; join_code: string; closed: boolean;
};
type Member = {
  id: string; trip_id: string; name: string; role: string; joined_on: string; left_on: string | null;
};
type Stop = {
  id: string; trip_id: string; position: number; name: string;
  arrive_at: string | null; depart_at: string | null; notes: string | null; mode_to_next: string | null;
};
type Expense = {
  id: string; trip_id: string; title: string; amount_paise: number;
  category: string; spent_on: string; paid_by: string; split_type: string;
};
type Share = { expense_id: string; member_id: string; share_paise: number };
type Tab = "route" | "expenses" | "people" | "summary";

const currencySymbols: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };
const modes: Record<string, string> = {
  car: "🚗 Car / cab", bus: "🚌 Bus", train: "🚆 Train",
  flight: "✈️ Flight", bike: "🏍️ Bike", walk: "🚶 Walk",
};
const categories: Record<string, string> = {
  stay: "🏨 Stay", food: "🍽️ Food", transport: "🚕 Transport",
  activities: "🎟️ Activities", shopping: "🛍️ Shopping", other: "📦 Other",
};
const today = () => new Date().toISOString().slice(0, 10);
const makeCode = () => Math.random().toString(36).slice(2, 6).toUpperCase() + "-" + Math.floor(1000 + Math.random() * 9000);
const money = (paise: number, currency: string) =>
  `${currencySymbols[currency] || currency + " "}${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function Home() {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [shares, setShares] = useState<Share[]>([]);
  const [me, setMe] = useState<Member | null>(null);
  const [tab, setTab] = useState<Tab>("route");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [screen, setScreen] = useState<"home" | "create" | "join">("home");

  const [tripName, setTripName] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState(today());
  const [endDate, setEndDate] = useState(today());
  const [currency, setCurrency] = useState("INR");
  const [yourName, setYourName] = useState("");
  const [joinCode, setJoinCode] = useState("");

  const [stopName, setStopName] = useState("");
  const [stopArrive, setStopArrive] = useState("");
  const [stopDepart, setStopDepart] = useState("");
  const [stopNotes, setStopNotes] = useState("");
  const [stopMode, setStopMode] = useState("car");
  const [editingStop, setEditingStop] = useState<string | null>(null);

  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("food");
  const [expenseDate, setExpenseDate] = useState(today());
  const [payer, setPayer] = useState("");
  const [splitType, setSplitType] = useState<"equal" | "exact">("equal");
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({});
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberJoinDate, setMemberJoinDate] = useState(today());

  const admin = me?.role === "admin";
  const fmt = (v: number) => money(v, trip?.currency || "INR");

  async function loadTrip(tripId: string, memberId?: string) {
    setBusy(true); setError("");
    const [t, m, s, e] = await Promise.all([
      supabase.from("trips").select("*").eq("id", tripId).single(),
      supabase.from("members").select("*").eq("trip_id", tripId).order("joined_on"),
      supabase.from("stops").select("*").eq("trip_id", tripId).order("position"),
      supabase.from("expenses").select("*").eq("trip_id", tripId).order("spent_on", { ascending: false }),
    ]);
    const issue = t.error || m.error || s.error || e.error;
    if (issue) { setError(issue.message); setBusy(false); return; }
    const loadedTrip = t.data as Trip;
    const loadedMembers = (m.data || []) as Member[];
    const loadedExpenses = (e.data || []) as Expense[];
    setTrip(loadedTrip); setMembers(loadedMembers); setStops((s.data || []) as Stop[]); setExpenses(loadedExpenses);
    const foundMe = loadedMembers.find(x => x.id === memberId) || loadedMembers.find(x => x.id === localStorage.getItem(`tripsplit-member-${tripId}`));
    setMe(foundMe || null);
    if (foundMe) localStorage.setItem(`tripsplit-member-${tripId}`, foundMe.id);
    if (loadedExpenses.length) {
      const ids = loadedExpenses.map(x => x.id);
      const sh = await supabase.from("expense_shares").select("*").in("expense_id", ids);
      if (sh.error) setError(sh.error.message); else setShares((sh.data || []) as Share[]);
    } else setShares([]);
    setBusy(false); setScreen("home");
  }

  useEffect(() => {
    const lastTrip = localStorage.getItem("tripsplit-last-trip");
    if (lastTrip) void loadTrip(lastTrip);
    // Initial restore only; trip changes are explicitly loaded by user actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createTrip() {
    if (!tripName.trim() || !origin.trim() || !destination.trim() || !yourName.trim() || !startDate || !endDate) {
      setError("Please complete all trip details."); return;
    }
    if (endDate < startDate) { setError("End date must be on or after the start date."); return; }
    setBusy(true); setError("");
    const code = makeCode();
    const created = await supabase.from("trips").insert({
      name: tripName.trim(), origin: origin.trim(), destination: destination.trim(),
      start_date: startDate, end_date: endDate, currency, join_code: code, closed: false,
    }).select("*").single();
    if (created.error) { setError(created.error.message); setBusy(false); return; }
    const t = created.data as Trip;
    const member = await supabase.from("members").insert({
      trip_id: t.id, name: yourName.trim(), role: "admin", joined_on: startDate,
    }).select("*").single();
    if (member.error) { setError(member.error.message); setBusy(false); return; }
    localStorage.setItem("tripsplit-last-trip", t.id);
    await loadTrip(t.id, (member.data as Member).id);
    setNotice(`Trip created. Share join code ${code} with your group.`);
  }

  async function joinTrip() {
    if (!joinCode.trim() || !yourName.trim()) { setError("Enter the join code and your name."); return; }
    setBusy(true); setError("");
    const found = await supabase.from("trips").select("*").ilike("join_code", joinCode.trim()).limit(1).maybeSingle();
    if (found.error || !found.data) { setError(found.error?.message || "No trip found with that join code."); setBusy(false); return; }
    const t = found.data as Trip;
    const member = await supabase.from("members").insert({
      trip_id: t.id, name: yourName.trim(), role: "member", joined_on: today(),
    }).select("*").single();
    if (member.error) { setError(member.error.message); setBusy(false); return; }
    localStorage.setItem("tripsplit-last-trip", t.id);
    await loadTrip(t.id, (member.data as Member).id);
    setNotice(`You joined ${t.name}.`);
  }

  async function refresh() {
    if (trip) await loadTrip(trip.id, me?.id);
  }

  async function saveStop() {
    if (!trip || !stopName.trim()) { setError("Enter a stop name."); return; }
    setBusy(true); setError("");
    const position = editingStop ? (stops.find(x => x.id === editingStop)?.position ?? stops.length) : (Math.max(-1, ...stops.map(x => x.position)) + 1);
    const payload = {
      trip_id: trip.id, position, name: stopName.trim(),
      arrive_at: stopArrive || null, depart_at: stopDepart || null,
      notes: stopNotes.trim() || null, mode_to_next: stopMode,
    };
    const result = editingStop
      ? await supabase.from("stops").update(payload).eq("id", editingStop)
      : await supabase.from("stops").insert(payload);
    if (result.error) setError(result.error.message);
    else { setStopName(""); setStopArrive(""); setStopDepart(""); setStopNotes(""); setEditingStop(null); await refresh(); }
    setBusy(false);
  }

  function beginEditStop(s: Stop) {
    setEditingStop(s.id); setStopName(s.name);
    setStopArrive(s.arrive_at ? s.arrive_at.slice(0, 16) : "");
    setStopDepart(s.depart_at ? s.depart_at.slice(0, 16) : "");
    setStopNotes(s.notes || ""); setStopMode(s.mode_to_next || "car");
  }

  async function deleteStop(id: string) {
    if (!confirm("Delete this stop?")) return;
    const result = await supabase.from("stops").delete().eq("id", id);
    if (result.error) setError(result.error.message); else await refresh();
  }

  async function moveStop(index: number, delta: number) {
    const next = [...stops]; const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setBusy(true);
    for (let i = 0; i < next.length; i++) {
      const r = await supabase.from("stops").update({ position: i }).eq("id", next[i].id);
      if (r.error) { setError(r.error.message); break; }
    }
    await refresh(); setBusy(false);
  }

  function resetExpense() {
    setExpenseTitle(""); setExpenseAmount(""); setExpenseCategory("food"); setExpenseDate(today());
    setPayer(me?.id || ""); setSplitType("equal");
    setSelectedPeople(members.filter(m => m.joined_on <= today() && (!m.left_on || m.left_on >= today())).map(m => m.id));
    setExactAmounts({}); setShowExpenseForm(true);
  }

  async function saveExpense() {
    if (!trip || !expenseTitle.trim() || !(Number(expenseAmount) > 0) || !payer || !selectedPeople.length) {
      setError("Enter a title, a valid amount, payer and at least one participant."); return;
    }
    const amount = Math.round(Number(expenseAmount) * 100);
    let portions: Record<string, number> = {};
    if (splitType === "equal") {
      const base = Math.floor(amount / selectedPeople.length); const remainder = amount - base * selectedPeople.length;
      selectedPeople.forEach((id, i) => portions[id] = base + (i < remainder ? 1 : 0));
    } else {
      selectedPeople.forEach(id => portions[id] = Math.round(Number(exactAmounts[id] || 0) * 100));
      if (Object.values(portions).reduce((a, b) => a + b, 0) !== amount) {
        setError("Exact shares must add up to the expense total."); return;
      }
    }
    setBusy(true); setError("");
    const exp = await supabase.from("expenses").insert({
      trip_id: trip.id, title: expenseTitle.trim(), amount_paise: amount,
      category: expenseCategory, spent_on: expenseDate, paid_by: payer, split_type: splitType,
    }).select("*").single();
    if (exp.error) { setError(exp.error.message); setBusy(false); return; }
    const rows = Object.entries(portions).map(([member_id, share_paise]) => ({
      expense_id: (exp.data as Expense).id, member_id, share_paise,
    }));
    const sh = await supabase.from("expense_shares").insert(rows);
    if (sh.error) setError(`Expense saved, but shares failed: ${sh.error.message}`);
    else { setShowExpenseForm(false); await refresh(); }
    setBusy(false);
  }

  async function deleteExpense(id: string) {
    if (!confirm("Delete this expense?")) return;
    const a = await supabase.from("expense_shares").delete().eq("expense_id", id);
    if (a.error) { setError(a.error.message); return; }
    const b = await supabase.from("expenses").delete().eq("id", id);
    if (b.error) setError(b.error.message); else await refresh();
  }

  async function addMember() {
    if (!trip || !memberName.trim()) return;
    setBusy(true);
    const r = await supabase.from("members").insert({
      trip_id: trip.id, name: memberName.trim(), role: "member", joined_on: memberJoinDate,
    });
    if (r.error) setError(r.error.message); else { setMemberName(""); await refresh(); }
    setBusy(false);
  }

  async function updateMemberDate(id: string, field: "joined_on" | "left_on", value: string) {
    const r = await supabase.from("members").update({ [field]: value || null }).eq("id", id);
    if (r.error) setError(r.error.message); else await refresh();
  }

  async function toggleAdmin(m: Member) {
    const r = await supabase.from("members").update({ role: m.role === "admin" ? "member" : "admin" }).eq("id", m.id);
    if (r.error) setError(r.error.message); else await refresh();
  }

  async function toggleClosed() {
    if (!trip) return;
    const r = await supabase.from("trips").update({ closed: !trip.closed }).eq("id", trip.id);
    if (r.error) setError(r.error.message); else await refresh();
  }

  const report = useMemo(() => {
    const paid: Record<string, number> = {}; const owed: Record<string, number> = {};
    const cat: Record<string, number> = {}; const day: Record<string, number> = {};
    members.forEach(m => { paid[m.id] = 0; owed[m.id] = 0; });
    let total = 0;
    expenses.forEach(e => {
      const amount = Number(e.amount_paise); total += amount;
      paid[e.paid_by] = (paid[e.paid_by] || 0) + amount;
      cat[e.category] = (cat[e.category] || 0) + amount;
      day[e.spent_on] = (day[e.spent_on] || 0) + amount;
      shares.filter(s => s.expense_id === e.id).forEach(s => owed[s.member_id] = (owed[s.member_id] || 0) + Number(s.share_paise));
    });
    const net: Record<string, number> = {};
    members.forEach(m => net[m.id] = (paid[m.id] || 0) - (owed[m.id] || 0));
    const creditors = Object.entries(net).filter(([, v]) => v > 0).map(([id, v]) => [id, v] as [string, number]).sort((a, b) => b[1] - a[1]);
    const debtors = Object.entries(net).filter(([, v]) => v < 0).map(([id, v]) => [id, -v] as [string, number]).sort((a, b) => b[1] - a[1]);
    const settlements: { from: string; to: string; amount: number }[] = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const amount = Math.min(debtors[i][1], creditors[j][1]);
      settlements.push({ from: debtors[i][0], to: creditors[j][0], amount });
      debtors[i][1] -= amount; creditors[j][1] -= amount;
      if (!debtors[i][1]) i++; if (!creditors[j][1]) j++;
    }
    return { paid, owed, cat, day, net, total, settlements };
  }, [members, expenses, shares]);

  if (!trip || !me) {
    return <main className="min-h-screen bg-[#f4f3fa] text-[#17143a] p-4 sm:p-8">
      <section className="mx-auto max-w-xl rounded-2xl bg-white p-6 shadow-sm">
        <h1 className="mb-2 text-3xl font-serif text-[#241c7a]">🧭 TripSplit</h1>
        <p className="mb-5 text-sm text-slate-600">Plan routes, share expenses and settle up with your group.</p>
        {error && <p className="mb-3 rounded-lg bg-red-100 p-3 text-red-800">{error}</p>}
        {screen === "home" && <div className="grid gap-3">
          <button className="rounded-xl bg-[#ff8a2b] p-3 font-semibold" onClick={() => { setScreen("create"); setError(""); }}>Create a new trip</button>
          <button className="rounded-xl border p-3 font-semibold" onClick={() => { setScreen("join"); setError(""); }}>Join a trip with code</button>
          <p className="text-xs text-slate-500">Your trips are stored in Supabase, so members can join from different phones.</p>
        </div>}
        {screen === "create" && <div className="grid gap-3">
          <h2 className="text-xl font-semibold">New trip</h2>
          <input className="rounded-lg border p-3" placeholder="Trip name" value={tripName} onChange={e => setTripName(e.target.value)} />
          <div className="grid grid-cols-2 gap-2"><input className="min-w-0 rounded-lg border p-3" placeholder="Origin" value={origin} onChange={e => setOrigin(e.target.value)} /><input className="min-w-0 rounded-lg border p-3" placeholder="Destination" value={destination} onChange={e => setDestination(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2"><label className="text-xs">Start date<input className="block w-full rounded-lg border p-2" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></label><label className="text-xs">End date<input className="block w-full rounded-lg border p-2" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} /></label></div>
          <select className="rounded-lg border p-3" value={currency} onChange={e => setCurrency(e.target.value)}><option>INR</option><option>USD</option><option>EUR</option><option>GBP</option></select>
          <input className="rounded-lg border p-3" placeholder="Your name (trip admin)" value={yourName} onChange={e => setYourName(e.target.value)} />
          <button disabled={busy} className="rounded-xl bg-[#ff8a2b] p-3 font-semibold disabled:opacity-50" onClick={createTrip}>{busy ? "Creating…" : "Create trip"}</button>
          <button className="p-2 text-sm" onClick={() => setScreen("home")}>Cancel</button>
        </div>}
        {screen === "join" && <div className="grid gap-3">
          <h2 className="text-xl font-semibold">Join a trip</h2>
          <input className="rounded-lg border p-3 uppercase" placeholder="Join code" value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} />
          <input className="rounded-lg border p-3" placeholder="Your name" value={yourName} onChange={e => setYourName(e.target.value)} />
          <button disabled={busy} className="rounded-xl bg-[#ff8a2b] p-3 font-semibold disabled:opacity-50" onClick={joinTrip}>{busy ? "Joining…" : "Join trip"}</button>
          <button className="p-2 text-sm" onClick={() => setScreen("home")}>Cancel</button>
        </div>}
      </section>
    </main>;
  }

  const tabItems: { id: Tab; label: string }[] = [
    { id: "route", label: "🗺️ Route" }, { id: "expenses", label: "💸 Expenses" },
    { id: "people", label: "👥 People" }, { id: "summary", label: "📊 Summary" },
  ];
  const card = "m-3 rounded-xl border border-[#e3e1f0] bg-white p-4 shadow-sm";
  const input = "w-full rounded-lg border border-[#dcd9eb] bg-[#f8f7fc] p-2 text-sm text-[#17143a]";
  const names = (id: string) => members.find(m => m.id === id)?.name || "Unknown";
  const sortedExpenses = [...expenses].sort((a, b) => b.spent_on.localeCompare(a.spent_on));

  return <main className="min-h-screen bg-[#f4f3fa] pb-24 text-[#17143a]">
    <header className="border-b-4 border-[#ff8a2b] bg-[#241c7a] p-4 text-white">
      <div className="flex items-center justify-between gap-2"><h1 className="text-xl font-serif">🧭 {trip.name}</h1><button className="rounded-lg border border-white/40 px-3 py-2 text-sm" onClick={refresh}>Refresh</button></div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-white/80">
        <span>{trip.start_date} to {trip.end_date} · {trip.currency}{trip.closed ? " · Closed" : ""}</span>
        <span>{me.name} · {me.role}</span>
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs"><span>Join code: <b className="select-all tracking-widest">{trip.join_code}</b></span><button className="rounded border border-white/40 px-2 py-1" onClick={() => { void navigator.clipboard?.writeText(trip.join_code); setNotice("Join code copied."); }}>Copy</button><button className="ml-auto underline" onClick={() => { localStorage.removeItem("tripsplit-last-trip"); setTrip(null); setMe(null); setScreen("home"); }}>Switch trip</button></div>
    </header>

    {(error || notice) && <div className="mx-3 mt-3 space-y-2">{error && <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</p>}{notice && <p className="rounded-lg bg-green-100 p-3 text-sm text-green-80
