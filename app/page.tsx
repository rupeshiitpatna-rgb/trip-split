"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Trip = {
  id: string; name: string; origin: string; destination: string;
  start_date: string; end_date: string; currency: string; join_code: string; closed: boolean;
  join_mode?: "auto" | "approval";
};
type Member = {
  id: string; trip_id: string; name: string; role: string; joined_on: string; left_on: string | null;
  status?: "pending" | "approved" | "rejected";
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
type Notification = { id: string; trip_id: string; actor_id: string | null; title: string; body: string; kind: string; created_at: string };
type Poll = { id: string; trip_id: string; question: string; options: string[]; created_by: string; created_at: string };
type PollVote = { id: string; poll_id: string; member_id: string; option_index: number };
type Tab = "route" | "expenses" | "people" | "notifications" | "summary";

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
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [pollVotes, setPollVotes] = useState<PollVote[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptionsText, setPollOptionsText] = useState("");
  const [showPollForm, setShowPollForm] = useState(false);
  const [me, setMe] = useState<Member | null>(null);
  const [tab, setTab] = useState<Tab>("route");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [screen, setScreen] = useState<"home" | "create" | "join">("home");

  const [tripName, setTripName] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [yourName, setYourName] = useState("");
  const [joinCode, setJoinCode] = useState("");

  const [stopName, setStopName] = useState("");
  const [stopArrive, setStopArrive] = useState("");
  const [stopDepart, setStopDepart] = useState("");
  const [stopNotes, setStopNotes] = useState("");
  const [stopMode, setStopMode] = useState("car");
  const [editingStop, setEditingStop] = useState<string | null>(null);
  const [showStopForm, setShowStopForm] = useState(false);

  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("food");
  const [expenseDate, setExpenseDate] = useState("");
  const [payer, setPayer] = useState("");
  const [splitType, setSplitType] = useState<"equal" | "exact">("equal");
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({});
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberJoinDate, setMemberJoinDate] = useState("");

  useEffect(() => {
  const inviteCode = new URLSearchParams(window.location.search).get("join");
  if (inviteCode) { setJoinCode(inviteCode.toUpperCase()); setScreen("join"); }
  const currentDate = new Date().toISOString().slice(0, 10);

  setStartDate(currentDate);
  setEndDate(currentDate);
  setExpenseDate(currentDate);
  setMemberJoinDate(currentDate);
}, []);

  const admin = me?.role === "admin";
  const unreadCount = notifications.filter(n => !readNotificationIds.includes(n.id)).length;
  const tripEnded = trip ? (trip.closed || trip.end_date < today()) : false;
  const fmt = (v: number) => money(v, trip?.currency || "INR");

  async function loadTrip(tripId: string, memberId?: string) {
    setBusy(true); setError("");
    const [t, m, s, e, n, p] = await Promise.all([
      supabase.from("trips").select("*").eq("id", tripId).single(),
      supabase.from("members").select("*").eq("trip_id", tripId).order("joined_on"),
      supabase.from("stops").select("*").eq("trip_id", tripId).order("position"),
      supabase.from("expenses").select("*").eq("trip_id", tripId).order("spent_on", { ascending: false }),
      supabase.from("trip_notifications").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }).limit(100),
      supabase.from("trip_polls").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }),
    ]);
    const issue = t.error || m.error || s.error || e.error || n.error || p.error;
    if (issue) { setError(issue.message); setBusy(false); return; }
    const loadedTrip = t.data as Trip;
    const loadedMembers = (m.data || []) as Member[];
    const loadedExpenses = (e.data || []) as Expense[];
    setTrip(loadedTrip); setMembers(loadedMembers); setStops((s.data || []) as Stop[]); setExpenses(loadedExpenses);
    setNotifications((n.data || []) as Notification[]);
    setPolls((p.data || []) as Poll[]);
    const foundMe = loadedMembers.find(x => x.id === memberId) || loadedMembers.find(x => x.id === localStorage.getItem(`tripsplit-member-${tripId}`));
    setMe(foundMe || null);
    if (foundMe) {
      try { setReadNotificationIds(JSON.parse(localStorage.getItem(`tripsplit-read-${tripId}-${foundMe.id}`) || "[]")); }
      catch { setReadNotificationIds([]); }
    }
    if (foundMe) localStorage.setItem(`tripsplit-member-${tripId}`, foundMe.id);
    if (loadedExpenses.length) {
      const ids = loadedExpenses.map(x => x.id);
      const sh = await supabase.from("expense_shares").select("*").in("expense_id", ids);
      if (sh.error) setError(sh.error.message); else setShares((sh.data || []) as Share[]);
    } else setShares([]);
    if ((p.data || []).length) {
      const pollIds = (p.data || []).map((x: Poll) => x.id);
      const votes = await supabase.from("trip_poll_votes").select("*").in("poll_id", pollIds);
      if (votes.error) setError(votes.error.message); else setPollVotes((votes.data || []) as PollVote[]);
    } else setPollVotes([]);
    setBusy(false); setScreen("home");
  }

  useEffect(() => {
    const lastTrip = localStorage.getItem("tripsplit-last-trip");
    if (lastTrip) void loadTrip(lastTrip);
    // Initial restore only; trip changes are explicitly loaded by user actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep every device viewing this trip in sync with database changes.
  useEffect(() => {
    if (!trip?.id) return;
    const tripId = trip.id;
    const memberId = me?.id;
    const channel = supabase
      .channel(`tripsplit-live-${tripId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "trips", filter: `id=eq.${tripId}` }, () => { void loadTrip(tripId, memberId); })
      .on("postgres_changes", { event: "*", schema: "public", table: "members", filter: `trip_id=eq.${tripId}` }, () => { void loadTrip(tripId, memberId); })
      .on("postgres_changes", { event: "*", schema: "public", table: "stops", filter: `trip_id=eq.${tripId}` }, () => { void loadTrip(tripId, memberId); })
      .on("postgres_changes", { event: "*", schema: "public", table: "expenses", filter: `trip_id=eq.${tripId}` }, () => { void loadTrip(tripId, memberId); })
      .on("postgres_changes", { event: "*", schema: "public", table: "expense_shares" }, () => { void loadTrip(tripId, memberId); })
      .on("postgres_changes", { event: "*", schema: "public", table: "trip_notifications", filter: `trip_id=eq.${tripId}` }, () => { void loadTrip(tripId, memberId); })
      .on("postgres_changes", { event: "*", schema: "public", table: "trip_polls", filter: `trip_id=eq.${tripId}` }, () => { void loadTrip(tripId, memberId); })
      .on("postgres_changes", { event: "*", schema: "public", table: "trip_poll_votes" }, () => { void loadTrip(tripId, memberId); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
    // loadTrip is intentionally kept out of dependencies: the channel is scoped to this trip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip?.id, me?.id]);

  async function pushNotification(title: string, body: string, kind = "activity") {
    if (!trip) return;
    const result = await supabase.from("trip_notifications").insert({
      trip_id: trip.id, actor_id: me?.id || null, title, body, kind,
    });
    if (result.error) setError(`Action saved, but notification failed: ${result.error.message}`);
  }

  function markNotificationsRead() {
    if (!trip || !me) return;
    const ids = notifications.map(n => n.id);
    const merged = Array.from(new Set([...readNotificationIds, ...ids]));
    setReadNotificationIds(merged);
    localStorage.setItem(`tripsplit-read-${trip.id}-${me.id}`, JSON.stringify(merged));
  }

  async function createPoll() {
    if (!trip || !me || !pollQuestion.trim()) { setError("Enter a question for the group."); return; }
    const options = pollOptionsText.split("\n").map(x => x.trim()).filter(Boolean);
    if (options.length < 2) { setError("Add at least two options, one per line."); return; }
    setBusy(true); setError("");
    const result = await supabase.from("trip_polls").insert({
      trip_id: trip.id, question: pollQuestion.trim(), options, created_by: me.id,
    });
    if (result.error) setError(result.error.message);
    else {
      setPollQuestion(""); setPollOptionsText(""); setShowPollForm(false);
      await pushNotification("New group decision", `${me.name} asked: ${pollQuestion.trim()}`, "poll");
      await refresh();
    }
    setBusy(false);
  }

  async function votePoll(poll: Poll, optionIndex: number) {
    if (!me) return;
    const existing = pollVotes.find(v => v.poll_id === poll.id && v.member_id === me.id);
    const result = existing
      ? await supabase.from("trip_poll_votes").update({ option_index: optionIndex }).eq("id", existing.id)
      : await supabase.from("trip_poll_votes").insert({ poll_id: poll.id, member_id: me.id, option_index: optionIndex });
    if (result.error) setError(result.error.message); else await refresh();
  }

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
      trip_id: t.id, name: yourName.trim(), role: "admin", joined_on: startDate, status: "approved",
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
      status: (t.join_mode || "auto") === "auto" ? "approved" : "pending",
    }).select("*").single();
    if (member.error) { setError(member.error.message); setBusy(false); return; }
    localStorage.setItem("tripsplit-last-trip", t.id);
    await loadTrip(t.id, (member.data as Member).id);
    if ((member.data as Member).status === "pending") {
      await supabase.from("trip_notifications").insert({ trip_id: t.id, actor_id: (member.data as Member).id, title: `${yourName.trim()} requested to join`, body: "An admin needs to review this request.", kind: "approval" });
    } else {
      await supabase.from("trip_notifications").insert({ trip_id: t.id, actor_id: (member.data as Member).id, title: "New group member", body: `${yourName.trim()} joined the trip.`, kind: "member" });
    }
    setNotice((member.data as Member).status === "pending"
      ? `Your request to join ${t.name} is awaiting admin approval.`
      : `You joined ${t.name}.`);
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
    else { await pushNotification(editingStop ? "Itinerary updated" : "New stop added", `${stopName.trim()} ${editingStop ? "was updated" : "was added"} to the route.`, "itinerary"); setStopName(""); setStopArrive(""); setStopDepart(""); setStopNotes(""); setEditingStop(null); setShowStopForm(false); await refresh(); }
    setBusy(false);
  }

  function beginEditStop(s: Stop) {
    setEditingStop(s.id); setStopName(s.name);
    setStopArrive(s.arrive_at ? s.arrive_at.slice(0, 16) : "");
    setStopDepart(s.depart_at ? s.depart_at.slice(0, 16) : "");
    setStopNotes(s.notes || ""); setStopMode(s.mode_to_next || "car"); setShowStopForm(true);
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
    else { await pushNotification("New expense added", `${expenseTitle.trim()} · ${fmt(amount)}`, "expense"); setShowExpenseForm(false); await refresh(); }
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
      trip_id: trip.id, name: memberName.trim(), role: "member", joined_on: memberJoinDate, status: "approved",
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

  async function approveMember(m: Member, status: "approved" | "rejected") {
    const r = await supabase.from("members").update({ status }).eq("id", m.id);
    if (r.error) setError(r.error.message); else {
      await supabase.from("trip_notifications").insert({ trip_id: trip?.id, actor_id: me?.id, title: `Join request ${status}`, body: `${m.name}'s request was ${status}.`, kind: "approval" });
      await refresh();
    }
  }

  async function setJoinMode(mode: "auto" | "approval") {
    if (!trip) return;
    const r = await supabase.from("trips").update({ join_mode: mode }).eq("id", trip.id);
    if (r.error) setError(r.error.message); else { setNotice(mode === "auto" ? "Anyone with the invite link can join." : "New members now require admin approval."); await refresh(); }
  }

  async function shareTrip() {
    if (!trip) return;
    const link = `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(trip.join_code)}`;
    try {
      if (navigator.share) await navigator.share({ title: `Join ${trip.name} on TripSplit`, text: "Join our trip on TripSplit", url: link });
      else { await navigator.clipboard.writeText(link); setNotice("Invite link copied."); }
    } catch { /* User cancelled the share sheet. */ }
  }

  async function toggleClosed() {
    if (!trip) return;
    const r = await supabase.from("trips").update({ closed: !trip.closed }).eq("id", trip.id);
    if (r.error) setError(r.error.message); else {
      await supabase.from("trip_notifications").insert({ trip_id: trip.id, actor_id: me?.id, title: trip.closed ? "Trip reopened" : "Trip finished", body: trip.closed ? "The trip is open for updates again." : "The final trip summary is ready for everyone.", kind: "trip" });
      await refresh();
    }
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

  if (trip && me && me.status !== "approved") {
    return <main className="min-h-screen bg-[#f4f3fa] p-6 text-[#17143a]"><section className="mx-auto mt-16 max-w-md rounded-3xl bg-white p-7 text-center shadow-xl"><div className="text-4xl">⏳</div><h1 className="mt-3 text-2xl font-serif text-[#241c7a]">Approval pending</h1><p className="mt-2 text-sm text-slate-600">{me.status === "rejected" ? "Your request to join this trip was declined." : "Your request has been sent to the trip admin. You’ll be able to see the trip once approved."}</p><button className="mt-5 rounded-xl border px-4 py-2" onClick={() => { localStorage.removeItem("tripsplit-last-trip"); setTrip(null); setMe(null); setScreen("home"); }}>Back to home</button></section></main>;
  }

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
    { id: "people", label: "👥 People" }, { id: "notifications", label: "🔔 Updates" },
    { id: "summary", label: "📊 Summary" },
  ];
  const card = "m-3 rounded-2xl border border-[#e3e1f0] bg-white p-4 shadow-[0_8px_24px_rgba(36,28,122,0.045)]";
  const input = "w-full rounded-lg border border-[#dcd9eb] bg-[#f8f7fc] p-2 text-sm text-[#17143a]";
  const names = (id: string) => members.find(m => m.id === id)?.name || "Unknown";
  const sortedExpenses = [...expenses].sort((a, b) => b.spent_on.localeCompare(a.spent_on));

  return <main className="min-h-screen bg-[#f4f3fa] pb-24 font-[Georgia,serif] text-[#17143a]">
    <header className="relative overflow-hidden border-b-4 border-[#ff8a2b] bg-gradient-to-br from-[#17114f] via-[#241c7a] to-[#5144ad] p-4 text-white shadow-lg">
      <div className="pointer-events-none absolute -right-8 -top-12 h-40 w-40 rounded-full border-[22px] border-white/5" />
      <div className="pointer-events-none absolute right-24 top-16 h-16 w-16 rounded-full bg-[#ff8a2b]/15 blur-xl" />
      <div className="relative flex items-center justify-between gap-2"><div><p className="mb-1 text-[9px] font-bold uppercase tracking-[0.28em] text-[#ffbd87]">TRIPSPLIT · YOUR JOURNEY</p><h1 className="text-2xl font-serif tracking-wide">{trip.name}</h1></div><div className="flex items-center gap-2">{admin && <button className="rounded-lg border border-white/50 px-3 py-2 text-xs font-semibold hover:bg-white/10" onClick={toggleClosed}>{trip.closed ? "Reopen trip" : "Close trip"}</button>}<button aria-label="Refresh trip" className="rounded-lg border border-white/40 px-3 py-2 text-sm" onClick={refresh}>↻</button></div></div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-white/80">
        <span>{trip.start_date} to {trip.end_date} · {trip.currency}{trip.closed ? " · Closed" : ""} · Live sync on</span>
        <span>{me.name} · {me.role}</span>
      </div>
      <div className="relative mt-3 flex items-center gap-2 text-xs"><span className="rounded-lg border border-white/20 bg-white/10 px-3 py-2">Join code: <b className="ml-1 select-all tracking-widest">{trip.join_code}</b></span><button className="rounded-lg border border-white/30 bg-white/10 px-3 py-2 font-semibold hover:bg-white/20" onClick={shareTrip}>↗ Share link</button><button className="rounded-lg border border-white/30 px-3 py-2" onClick={() => { void navigator.clipboard?.writeText(trip.join_code); setNotice("Join code copied."); }}>Copy code</button><button className="ml-auto underline" onClick={() => { localStorage.removeItem("tripsplit-last-trip"); setTrip(null); setMe(null); setScreen("home"); }}>Switch trip</button></div>
    </header>

    {(error || notice) && <div className="mx-3 mt-3 space-y-2">{error && <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</p>}{notice && <p className="rounded-lg bg-green-100 p-3 text-sm text-green-800">{notice}</p>}<button className="text-xs underline" onClick={() => { setError(""); setNotice(""); }}>Dismiss</button></div>}
    {busy && <p className="px-4 pt-2 text-xs text-slate-500">Saving / loading…</p>}

    {tab === "route" && <>
      <div className="mx-3 mt-3"><p className="text-xs text-slate-500">Route: {trip.origin} → {trip.destination}</p><button disabled={trip.closed} className="mt-2 w-full rounded-lg bg-[#ff8a2b] p-3 font-semibold shadow-sm disabled:opacity-40" onClick={() => { setEditingStop(null); setStopName(""); setStopArrive(""); setStopDepart(""); setStopNotes(""); setStopMode("car"); setShowStopForm(true); }}>+ Add stop</button></div>
      {showStopForm && !trip.closed && <section className={card}>
        <h2 className="mb-2 font-semibold">{editingStop ? "Edit stop" : "New stop"}</h2>
        <input className={input} placeholder="Place name" value={stopName} onChange={e => setStopName(e.target.value)} />
        <label className="mt-2 block text-xs text-slate-500">Arrive<input className={input} type="datetime-local" value={stopArrive} onChange={e => setStopArrive(e.target.value)} /></label>
        <label className="mt-2 block text-xs text-slate-500">Leave<input className={input} type="datetime-local" value={stopDepart} onChange={e => setStopDepart(e.target.value)} /></label>
        <textarea className={input} placeholder="Notes" value={stopNotes} onChange={e => setStopNotes(e.target.value)} />
        <select className={input} value={stopMode} onChange={e => setStopMode(e.target.value)}>{Object.entries(modes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <div className="mt-2 flex gap-2"><button className="rounded-lg bg-[#ff8a2b] px-4 py-2 font-semibold" onClick={saveStop}>Save stop</button><button className="rounded-lg border px-4 py-2" onClick={() => { setStopName(""); setStopArrive(""); setStopDepart(""); setStopNotes(""); setEditingStop(null); setShowStopForm(false); }}>Cancel</button></div>
      </section>}
      <section className="mx-3 my-4 rounded-2xl border border-[#e3e1f0] bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#8b86a8]">Your journey</p><h2 className="mt-1 font-serif text-xl text-[#241c7a]">The route itinerary</h2></div><span className="rounded-full bg-[#fff1e5] px-3 py-1 text-xs font-semibold text-[#b85b12]">{stops.length} {stops.length === 1 ? "stop" : "stops"}</span></div>
        <div className="relative">
          <div className="absolute bottom-7 left-[15px] top-7 w-px bg-gradient-to-b from-[#ff8a2b] via-[#c9c4e6] to-[#241c7a]" />
          <div className="relative flex gap-3 pb-5"><div className="z-10 mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#241c7a] text-sm text-white shadow">⌂</div><div className="min-w-0 flex-1 rounded-xl bg-[#f7f6fc] p-3"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#716b91]">Starting point</p><h3 className="mt-1 font-serif text-lg text-[#241c7a]">{trip.origin}</h3><p className="mt-1 text-xs text-slate-500">Journey begins here</p></div></div>
          {stops.map((s, i) => <div className="relative flex gap-3 pb-5" key={s.id}>
            <div className="z-10 mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#ff8a2b] bg-white text-xs font-bold text-[#b85b12] shadow-sm">{i + 1}</div>
            <div className="min-w-0 flex-1 rounded-xl border border-[#e9e6f3] bg-white p-3">
              <div className="flex items-center gap-2"><span className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#8b86a8]">Stop {i + 1}</span><span className="flex-1" /><button aria-label="Move stop up" className="px-1 text-slate-500 disabled:opacity-30" disabled={trip.closed || i === 0} onClick={() => moveStop(i, -1)}>↑</button><button aria-label="Move stop down" className="px-1 text-slate-500 disabled:opacity-30" disabled={trip.closed || i === stops.length - 1} onClick={() => moveStop(i, 1)}>↓</button><button aria-label="Edit stop" className="px-1 text-slate-500 disabled:opacity-30" disabled={trip.closed} onClick={() => beginEditStop(s)}>✎</button><button aria-label="Delete stop" className="px-1 text-slate-500 disabled:opacity-30" disabled={trip.closed} onClick={() => deleteStop(s.id)}>×</button></div>
              <h3 className="mt-1 font-serif text-lg text-[#241c7a]">{s.name}</h3><p className="mt-1 text-xs leading-relaxed text-slate-500">{s.arrive_at ? `Arrive ${new Date(s.arrive_at).toLocaleString()}` : "Arrival time not set"}{s.depart_at ? ` · Leave ${new Date(s.depart_at).toLocaleString()}` : ""}</p>
              {s.notes && <p className="mt-2 rounded-lg bg-[#f8f7fc] p-2 text-sm leading-relaxed text-[#514d69]">{s.notes}</p>}{s.mode_to_next && <p className="mt-2 inline-flex rounded-full bg-[#fff1e5] px-2.5 py-1 text-[11px] font-medium text-[#a65312]">{modes[s.mode_to_next] || s.mode_to_next} to next stop</p>}
            </div>
          </div>)}
          <div className="relative flex gap-3"><div className="z-10 mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ff8a2b] text-sm text-white shadow">✦</div><div className="min-w-0 flex-1 rounded-xl bg-[#f7f6fc] p-3"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#716b91]">Final destination</p><h3 className="mt-1 font-serif text-lg text-[#241c7a]">{trip.destination}</h3><p className="mt-1 text-xs text-slate-500">End of your planned journey</p></div></div>
        </div>
      </section>
    </>}

    {tab === "expenses" && <>
      <section className={card}><p className="text-xs text-slate-500">Total spent</p><h2 className="text-2xl font-semibold">{fmt(report.total)}</h2></section>
      {!trip.closed && <div className="mx-3"><button className="w-full rounded-lg bg-[#ff8a2b] p-3 font-semibold" onClick={resetExpense}>+ Add expense</button></div>}
      {showExpenseForm && !trip.closed && <section className={card}>
        <h2 className="mb-2 font-semibold">New expense</h2>
        <input className={input} placeholder="Expense title" value={expenseTitle} onChange={e => setExpenseTitle(e.target.value)} />
        <input className={input} type="number" min="0" step="0.01" placeholder={`Amount (${trip.currency})`} value={expenseAmount} onChange={e => setExpenseAmount(e.target.value)} />
        <div className="grid grid-cols-2 gap-2"><select className={input} value={expenseCategory} onChange={e => setExpenseCategory(e.target.value)}>{Object.entries(categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><input className={input} type="date" value={expenseDate} onChange={e => setExpenseDate(e.target.value)} /></div>
        <label className="block text-xs text-slate-500">Paid by<select className={input} value={payer || me.id} onChange={e => setPayer(e.target.value)}>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <div className="my-2 flex gap-2"><button className={`rounded-lg px-3 py-2 ${splitType === "equal" ? "bg-[#ff8a2b]" : "border"}`} onClick={() => setSplitType("equal")}>Equal split</button><button className={`rounded-lg px-3 py-2 ${splitType === "exact" ? "bg-[#ff8a2b]" : "border"}`} onClick={() => setSplitType("exact")}>Exact amounts</button></div>
        <p className="mb-1 text-xs text-slate-500">Split among</p>
        {members.map(m => <div className="flex items-center gap-2 py-1" key={m.id}><input type="checkbox" checked={selectedPeople.includes(m.id)} onChange={e => setSelectedPeople(old => e.target.checked ? [...old, m.id] : old.filter(x => x !== m.id))} /><span className="flex-1 text-sm">{m.name}</span>{splitType === "exact" && selectedPeople.includes(m.id) && <input className="w-28 rounded border p-2 text-sm" type="number" min="0" step="0.01" placeholder="Amount" value={exactAmounts[m.id] || ""} onChange={e => setExactAmounts(old => ({ ...old, [m.id]: e.target.value }))} />}</div>)}
        <div className="mt-3 flex gap-2"><button className="rounded-lg bg-[#ff8a2b] px-4 py-2 font-semibold" onClick={saveExpense}>Save expense</button><button className="rounded-lg border px-4 py-2" onClick={() => setShowExpenseForm(false)}>Cancel</button></div>
      </section>}
      {sortedExpenses.map(e => <section className={card} key={e.id}>
        <div className="flex items-start gap-2"><b className="flex-1">{categories[e.category] || "📦"} {e.title}</b><b>{fmt(Number(e.amount_paise))}</b></div>
        <p className="text-xs text-slate-500">{e.spent_on} · paid by {names(e.paid_by)} · {e.split_type} split</p>
        <p className="mt-1 text-xs text-slate-500">{shares.filter(s => s.expense_id === e.id).map(s => `${names(s.member_id)} ${fmt(Number(s.share_paise))}`).join(" · ")}</p>
        {!trip.closed && (admin || e.paid_by === me.id) && <button className="mt-2 rounded border px-3 py-1 text-sm" onClick={() => deleteExpense(e.id)}>Delete</button>}
      </section>)}
      {!expenses.length && <p className="p-6 text-center text-sm text-slate-500">No expenses yet. Add your first expense.</p>}
    </>}

    {tab === "people" && <>
      <section className={card}><div className="flex items-center justify-between gap-2"><div><b>Invite your group</b><p className="my-1 text-2xl font-serif tracking-widest">{trip.join_code}</p><p className="text-xs text-slate-500">Share the invite link or code with friends.</p></div><button className="rounded-xl bg-[#241c7a] px-3 py-2 text-sm font-semibold text-white" onClick={shareTrip}>↗ Share</button></div></section>
      {admin && <section className={card}><h2 className="font-semibold">Who can join?</h2><p className="mb-3 mt-1 text-xs text-slate-500">Choose whether new people can enter immediately or need your approval.</p><div className="grid grid-cols-2 gap-2"><button onClick={() => setJoinMode("auto")} className={`rounded-xl border p-3 text-left ${ (trip.join_mode || "auto") === "auto" ? "border-[#ff8a2b] bg-[#fff1e5]" : ""}`}><b className="block text-sm">⚡ Auto join</b><span className="text-xs text-slate-500">Anyone with link can join</span></button><button onClick={() => setJoinMode("approval")} className={`rounded-xl border p-3 text-left ${trip.join_mode === "approval" ? "border-[#ff8a2b] bg-[#fff1e5]" : ""}`}><b className="block text-sm">🛡 Approval</b><span className="text-xs text-slate-500">Admin approves requests</span></button></div></section>}
      {admin && members.some(m => m.status === "pending") && <section className={card}><h2 className="mb-2 font-semibold">Join requests</h2>{members.filter(m => m.status === "pending").map(m => <div key={m.id} className="flex items-center gap-2 border-b py-2"><span className="flex-1 text-sm">{m.name}</span><button className="rounded-lg bg-green-100 px-3 py-1 text-xs font-semibold text-green-800" onClick={() => approveMember(m, "approved")}>Approve</button><button className="rounded-lg bg-red-100 px-3 py-1 text-xs font-semibold text-red-800" onClick={() => approveMember(m, "rejected")}>Decline</button></div>)}</section>}
      {members.filter(m => m.status !== "rejected").map(m => { const net = report.net[m.id] || 0; return <section className={card} key={m.id}>
        <div className="flex items-center gap-2"><b>{m.name}</b><span className="rounded-full border px-2 py-0.5 text-xs text-slate-500">{m.role}</span>{m.status === "pending" && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Pending</span>}<span className="flex-1" /><b className={net > 0 ? "text-green-700" : net < 0 ? "text-red-700" : ""}>{net > 0 ? `Gets back ${fmt(net)}` : net < 0 ? `Owes ${fmt(-net)}` : "Settled"}</b></div>
        <div className="mt-2 grid grid-cols-2 gap-2"><label className="text-xs text-slate-500">Joined<input className={input} type="date" disabled={!admin} value={m.joined_on} onChange={e => updateMemberDate(m.id, "joined_on", e.target.value)} /></label><label className="text-xs text-slate-500">Left<input className={input} type="date" disabled={!admin} value={m.left_on || ""} onChange={e => updateMemberDate(m.id, "left_on", e.target.value)} /></label></div>
        {admin && <button className="mt-2 rounded border px-3 py-1 text-sm" onClick={() => toggleAdmin(m)}>Make {m.role === "admin" ? "member" : "admin"}</button>}
      </section>; })}
      {admin && <section className={card}><h2 className="mb-2 font-semibold">Add a person</h2><input className={input} placeholder="Name" value={memberName} onChange={e => setMemberName(e.target.value)} /><label className="block text-xs text-slate-500">Join date<input className={input} type="date" value={memberJoinDate} onChange={e => setMemberJoinDate(e.target.value)} /></label><button className="mt-2 rounded-lg bg-[#ff8a2b] px-4 py-2 font-semibold" onClick={addMember}>Add person</button></section>}
      {admin && <section className={card}><h2 className="mb-2 font-semibold">Trip settings</h2><p className="text-sm">{trip.name}</p><p className="text-xs text-slate-500">{trip.origin} → {trip.destination} · {trip.currency}</p><button className="mt-2 rounded-lg border px-3 py-2" onClick={toggleClosed}>{trip.closed ? "Reopen trip" : "Close trip and lock expenses"}</button></section>}
    </>}

    {tab === "notifications" && <>
      <section className="m-3 overflow-hidden rounded-2xl bg-gradient-to-br from-[#17114f] via-[#241c7a] to-[#5144ad] p-5 text-white shadow-lg">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#ffbd87]">TRIP ACTIVITY</p><h2 className="mt-1 font-serif text-2xl">Your group, in the loop.</h2><p className="mt-1 text-sm text-white/75">{unreadCount ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}` : "You're all caught up."}</p>
        <button onClick={markNotificationsRead} className="mt-3 rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-xs font-semibold">Mark all as read</button>
      </section>
      <section className={card}>
        <div className="flex items-center justify-between gap-2"><div><h2 className="font-semibold">🗳️ Group polls & decisions</h2><p className="mt-1 text-xs text-slate-500">Let everyone vote on plans, places, food and timings.</p></div><button className="rounded-lg bg-[#241c7a] px-3 py-2 text-xs font-semibold text-white" onClick={() => setShowPollForm(v => !v)}>＋ New poll</button></div>
        {showPollForm && <div className="mt-3 space-y-2"><input className={input} placeholder="Question (e.g. Where should we have dinner?)" value={pollQuestion} onChange={e => setPollQuestion(e.target.value)} /><textarea className={input} rows={4} placeholder={"Option 1\\nOption 2\\nOption 3"} value={pollOptionsText} onChange={e => setPollOptionsText(e.target.value)} /><div className="flex gap-2"><button className="rounded-lg bg-[#ff8a2b] px-4 py-2 text-sm font-semibold" onClick={createPoll}>Publish poll</button><button className="rounded-lg border px-4 py-2 text-sm" onClick={() => setShowPollForm(false)}>Cancel</button></div></div>}
        <div className="mt-3 space-y-3">{polls.map(poll => {
          const votes = pollVotes.filter(v => v.poll_id === poll.id);
          const myVote = votes.find(v => v.member_id === me.id);
          return <div className="rounded-xl border border-[#e8e5f2] bg-[#faf9fd] p-3" key={poll.id}>
            <p className="font-semibold">{poll.question}</p><p className="mb-2 mt-1 text-[11px] text-slate-500">{votes.length} vote{votes.length === 1 ? "" : "s"}</p>
            <div className="space-y-2">{poll.options.map((option, index) => {
              const count = votes.filter(v => v.option_index === index).length;
              const pct = votes.length ? Math.round(count / votes.length * 100) : 0;
              return <button key={`${poll.id}-${index}`} onClick={() => votePoll(poll, index)} className={`w-full rounded-lg border p-2 text-left ${myVote?.option_index === index ? "border-[#ff8a2b] bg-[#fff1e5]" : "bg-white"}`}><div className="flex justify-between gap-2 text-sm"><span>{myVote?.option_index === index ? "✓ " : ""}{option}</span><b>{count}</b></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#ff8a2b]" style={{ width: `${pct}%` }} /></div></button>;
            })}</div>
          </div>;
        })}{!polls.length && <p className="mt-3 text-sm text-slate-500">No polls yet. Create one to make a group decision.</p>}</div>
      </section>

      {notifications.map(n => <section className={`${card} ${!readNotificationIds.includes(n.id) ? "border-l-4 border-l-[#ff8a2b]" : ""}`} key={n.id}>
        <div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff1e5] text-lg">{n.kind === "approval" ? "🛡️" : n.kind === "poll" ? "🗳️" : n.kind === "expense" ? "💸" : n.kind === "itinerary" ? "🗺️" : "🔔"}</span><div className="min-w-0 flex-1"><div className="flex items-start gap-2"><b className="flex-1 text-sm">{n.title}</b>{!readNotificationIds.includes(n.id) && <span className="mt-1 h-2 w-2 rounded-full bg-[#ff8a2b]" />}</div><p className="mt-1 text-sm text-slate-600">{n.body}</p><p className="mt-2 text-[10px] text-slate-400">{new Date(n.created_at).toLocaleString()}</p></div></div>
      </section>)}
      {!notifications.length && <div className="m-3 rounded-2xl border border-dashed border-[#d8d4e8] bg-white p-8 text-center"><div className="text-3xl">🔔</div><h3 className="mt-2 font-semibold">No updates yet</h3><p className="mt-1 text-sm text-slate-500">Group activity, approvals and decisions will appear here.</p></div>}
    </>}

    {tab === "summary" && <>
      <section className={card}><b>{tripEnded ? "🏁 Your trip is complete — the final story" : "📊 Live trip analytics"}</b><p className="mt-1 text-xs text-slate-500">{tripEnded ? "The trip summary and analytics are available to everyone in the group." : `Trip dates: ${trip.start_date} – ${trip.end_date}. This report updates as your group spends.`}</p>{admin && !trip.closed && <button className="mt-3 rounded-lg bg-[#ff8a2b] px-4 py-2 font-semibold" onClick={toggleClosed}>Finish trip & lock expenses</button>}{admin && trip.closed && <button className="mt-3 rounded-lg border px-4 py-2" onClick={toggleClosed}>Reopen trip</button>}</section>
      <section className="m-3 overflow-hidden rounded-2xl bg-gradient-to-br from-[#17114f] via-[#241c7a] to-[#5144ad] p-5 text-white shadow-lg">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#ffbd87]">TRIP RECAP</p>
        <h2 className="mt-1 font-serif text-2xl">{trip.name}</h2>
        <p className="mt-1 text-sm text-white/75">{trip.origin} → {trip.destination}</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-white/10 p-3"><p className="text-[10px] text-white/65">Total spent</p><b className="mt-1 block text-lg">{fmt(report.total)}</b></div>
          <div className="rounded-xl bg-white/10 p-3"><p className="text-[10px] text-white/65">Travellers</p><b className="mt-1 block text-lg">{members.filter(m => m.status === "approved").length}</b></div>
          <div className="rounded-xl bg-white/10 p-3"><p className="text-[10px] text-white/65">Stops</p><b className="mt-1 block text-lg">{stops.length}</b></div>
          <div className="rounded-xl bg-white/10 p-3"><p className="text-[10px] text-white/65">Expenses</p><b className="mt-1 block text-lg">{expenses.length}</b></div>
        </div>
        <p className="mt-3 text-xs text-white/70">{tripEnded ? "Your trip is complete. Every approved member can view this recap and the detailed analytics below." : "Your live trip recap. Detailed spending analytics and settlements are below."}</p>
      </section>
      <section className={card}><p className="text-xs text-slate-500">Total trip cost</p><h2 className="text-2xl font-semibold">{fmt(report.total)}</h2></section>
      <section className={card}><b>Paid vs consumed</b><div className="mt-2 overflow-x-auto"><table className="w-full text-right text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="py-2 text-left">Person</th><th>Paid</th><th>Consumed</th><th>Net</th></tr></thead><tbody>{members.map(m => <tr className="border-b" key={m.id}><td className="py-2 text-left">{m.name}</td><td>{fmt(report.paid[m.id] || 0)}</td><td>{fmt(report.owed[m.id] || 0)}</td><td>{fmt(report.net[m.id] || 0)}</td></tr>)}</tbody></table></div></section>
      <section className={card}><b>Spending by category</b>{Object.entries(report.cat).sort((a, b) => b[1] - a[1]).map(([k, v]) => <div className="my-2" key={k}><div className="flex justify-between text-sm"><span>{categories[k] || k}</span><b>{fmt(v)}</b></div><div className="h-2 overflow-hidden rounded bg-slate-100"><div className="h-full bg-[#ff8a2b]" style={{ width: `${Math.round(v / Math.max(1, report.total) * 100)}%` }} /></div></div>)}{!Object.keys(report.cat).length && <p className="mt-2 text-sm text-slate-500">No expenses yet.</p>}</section>
      <section className={card}><b>Spending by day</b>{Object.entries(report.day).sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => <div className="my-2 flex justify-between text-sm" key={d}><span>{d}</span><b>{fmt(v)}</b></div>)}{!Object.keys(report.day).length && <p className="mt-2 text-sm text-slate-500">No expenses yet.</p>}</section>
      <section className={card}><b>Who pays whom</b>{report.settlements.length ? report.settlements.map((x, i) => <div className="flex items-center gap-2 border-b py-2 text-sm" key={i}><b>{names(x.from)}</b><span>pays</span><b>{names(x.to)}</b><span className="flex-1" /><b>{fmt(x.amount)}</b></div>) : <p className="mt-2 text-sm text-slate-500">Everyone is settled.</p>}</section>
    </>}
    <nav className="fixed bottom-0 left-0 right-0 flex border-t border-[#e8e5f2] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(36,28,122,0.06)] backdrop-blur">{tabItems.map(item => <button key={item.id} onClick={() => { setTab(item.id); if (item.id === "notifications") markNotificationsRead(); }} className={`relative flex-1 border-0 py-3 text-[11px] sm:text-xs ${tab === item.id ? "font-bold text-[#ff8a2b] shadow-[inset_0_3px_#ff8a2b]" : "text-slate-600"}`}><span>{item.label}</span>{item.id === "notifications" && unreadCount > 0 && <span className="absolute right-1/2 top-1 ml-3 flex h-4 min-w-4 translate-x-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white">{unreadCount > 9 ? "9+" : unreadCount}</span>}</button>)}</nav>
  </main>;
}
