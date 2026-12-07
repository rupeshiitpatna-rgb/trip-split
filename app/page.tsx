"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Trip = { id: string; name: string; join_code: string };

export default function Home() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [msg, setMsg] = useState("Loading...");

  async function load() {
    const { data, error } = await supabase
      .from("trips")
      .select("id, name, join_code");
    if (error) return setMsg("Error: " + error.message);
    setTrips(data);
    setMsg(data.length ? "" : "No trips yet.");
  }

  async function addTest() {
    const { error } = await supabase.from("trips").insert({
      name: "Test Trip",
      origin: "Delhi",
      destination: "Jaipur",
      start_date: "2026-12-20",
      end_date: "2026-12-25",
      join_code: "T" + Math.floor(Math.random() * 100000),
    });
    if (error) return setMsg("Error: " + error.message);
    load();
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <main style={{ padding: 24, maxWidth: 420, margin: "0 auto" }}>
      <h1>TripSplit connection test</h1>
      <button onClick={addTest}>Add test trip</button>
      <p>{msg}</p>
      {trips.map((t) => (
        <p key={t.id}>{t.name} (code {t.join_code})</p>
      ))}
    </main>
  );
}
