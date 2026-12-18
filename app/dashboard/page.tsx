
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  onAuthStateChanged,
  signOut,
  User,
} from "firebase/auth";
import { auth } from "@/lib/firebase";

const menu = [
  "Overview",
  "AI Chat",
  "Conversations",
  "Customers",
  "Memory Center",
  "Analytics",
];

// Demo records only. These are not real authenticated customer records.
const customers = [
  {
    id: "demo-customer-001",
    name: "Demo Customer 001",
    email: "demo@example.com",
    status: "Active",
  },
  {
    id: "customer-002",
    name: "Test Customer 002",
    email: "customer2@example.com",
    status: "Active",
  },
  {
    id: "customer-003",
    name: "Test Customer 003",
    email: "customer3@example.com",
    status: "Pending",
  },
];

type Memory = {
  text: string;
};

export default function Dashboard() {
  const router = useRouter();

  const [active, setActive] = useState("Overview");
  const [search, setSearch] = useState("");

  const [user, setUser] = useState<User | null>(null);
  const [customerId, setCustomerId] = useState("");

  const [authLoading, setAuthLoading] = useState(true);

  const [memories, setMemories] = useState<Memory[]>([]);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [memoryError, setMemoryError] = useState("");

  // ==========================================
  // FIREBASE AUTHENTICATION
  // ==========================================

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (!currentUser) {
        setUser(null);
        setCustomerId("");
        setAuthLoading(false);
        router.replace("/login");
        return;
      }

      setUser(currentUser);
      setCustomerId(currentUser.uid);
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, [router]);

  // ==========================================
  // LOAD HINDSIGHT MEMORIES
  // ==========================================

  useEffect(() => {
    if (!customerId || !user) return;

    let cancelled = false;

    async function loadMemories() {
      setMemoryLoading(true);
      setMemoryError("");
      setMemories([]);

      try {
        const token = await user!.getIdToken();

        const response = await fetch("/api/memories", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.error || "Could not load customer memories."
          );
        }

        const receivedMemories: Memory[] = Array.isArray(data.memories)
          ? data.memories.filter(
              (memory: unknown): memory is Memory =>
                typeof memory === "object" &&
                memory !== null &&
                "text" in memory &&
                typeof memory.text === "string"
            )
          : [];

        // Remove duplicate memories
        const uniqueMemories = Array.from(
          new Map(
            receivedMemories.map((memory) => [
              memory.text.trim().toLowerCase(),
              memory,
            ])
          ).values()
        );

        if (!cancelled) {
          setMemories(uniqueMemories);
        }
      } catch (error) {
        if (!cancelled) {
          setMemoryError(
            error instanceof Error
              ? error.message
              : "Unable to load memories."
          );
        }
      } finally {
        if (!cancelled) {
          setMemoryLoading(false);
        }
      }
    }

    loadMemories();

    return () => {
      cancelled = true;
    };
  }, [customerId, user]);

  // ==========================================
  // SEARCH MEMORIES
  // ==========================================

  const filteredMemories = memories.filter((memory) =>
    memory.text.toLowerCase().includes(search.toLowerCase())
  );

  // ==========================================
  // NAVIGATION
  // ==========================================

  function handleNavigation(item: string) {
    if (item === "AI Chat") {
      router.push("/chat");
      return;
    }

    setActive(item);
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  async function handleLogout() {
    try {
      await signOut(auth);
      router.replace("/login");
    } catch (error) {
      console.error("Logout error:", error);
      alert("Unable to log out. Please try again.");
    }
  }

  // ==========================================
  // DASHBOARD STATS
  // ==========================================

  const stats = [
    { title: "Total Customers", value: "128", icon: "👥" },
    { title: "Conversations", value: "342", icon: "💬" },
    { title: "Issues Resolved", value: "89%", icon: "✓" },
  ];

  // ==========================================
  // AUTHENTICATION LOADING
  // ==========================================

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
          <p className="mt-4 text-sm text-slate-500">
            Checking authentication...
          </p>
        </div>
      </main>
    );
  }

  if (!user) {
    return null;
  }

  // ==========================================
  // DASHBOARD UI
  // ==========================================

  return (
    <main className="flex min-h-screen bg-slate-50 text-slate-800">

      {/* SIDEBAR */}
      <aside className="w-64 shrink-0 border-r border-slate-200 bg-white p-6">

        <div>
          <h1 className="text-2xl font-bold tracking-tight text-blue-600">
            MemoraCX
          </h1>

          <p className="mt-2 text-xs font-semibold tracking-widest text-slate-400">
            AI CUSTOMER SUPPORT
          </p>
        </div>

        <nav className="mt-10 space-y-2">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>

          {menu.map((item) => (
            <button
              key={item}
              onClick={() => handleNavigation(item)}
              className={`w-full rounded-xl px-4 py-3 text-left text-sm font-medium transition ${
                active === item
                  ? "bg-blue-600 text-white shadow-md shadow-blue-100"
                  : "text-slate-600 hover:bg-slate-100 hover:text-blue-600"
              }`}
            >
              {item === "AI Chat" ? "✦  " : ""}
              {item}
            </button>
          ))}
        </nav>

        <div className="mt-12 rounded-2xl bg-blue-50 p-4">
          <p className="text-sm font-semibold text-blue-800">
            MemoraCX AI
          </p>

          <p className="mt-1 text-xs leading-5 text-blue-600">
            Customer conversations with persistent memory.
          </p>
        </div>

      </aside>

      {/* MAIN CONTENT */}
      <section className="min-w-0 flex-1 p-5 md:p-8">

        {/* HEADER */}
        <header className="flex flex-wrap items-center justify-between gap-4">

          <div>
            <p className="text-sm text-slate-400">
              Dashboard / {active}
            </p>

            <h2 className="mt-2 text-3xl font-bold text-slate-900">
              {active}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Manage your customer support workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">

            <div className="flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-4 py-2">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              <span className="text-sm font-medium text-green-700">
                AI Agent Online
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="rounded-xl bg-red-50 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-100"
            >
              Logout
            </button>

          </div>
        </header>

        {/* OVERVIEW */}
        {active === "Overview" && (
          <>
            <div className="mt-8 grid gap-5 md:grid-cols-3">

              {stats.map((stat) => (
                <div
                  key={stat.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-slate-500">
                      {stat.title}
                    </p>

                    <span className="text-2xl">
                      {stat.icon}
                    </span>
                  </div>

                  <h3 className="mt-5 text-3xl font-bold text-blue-600">
                    {stat.value}
                  </h3>

                  <p className="mt-2 text-xs text-slate-400">
                    Sample dashboard data
                  </p>
                </div>
              ))}

            </div>

            <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">

              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600">
                WELCOME
              </span>

              <h3 className="mt-5 text-2xl font-bold text-slate-900">
                Welcome to MemoraCX
              </h3>

              <p className="mt-3 max-w-2xl leading-7 text-slate-500">
                Your AI support assistant is ready to provide personalized
                customer experiences using conversation history and
                Hindsight memory.
              </p>

              <p className="mt-3 break-all text-xs text-slate-400">
                Signed in as: {user.email || user.uid}
              </p>

              <button
                onClick={() => router.push("/chat")}
                className="mt-6 rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                Start AI Conversation →
              </button>

            </div>
          </>
        )}

        {/* CUSTOMERS */}
        {active === "Customers" && (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

            <h3 className="text-xl font-semibold text-slate-900">
              Customer Management
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Sample customer records for the dashboard demonstration.
            </p>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left">

                <thead className="bg-slate-50 text-sm text-slate-500">
                  <tr>
                    <th className="rounded-l-lg p-4">Customer</th>
                    <th className="p-4">Email</th>
                    <th className="rounded-r-lg p-4">Status</th>
                  </tr>
                </thead>

                <tbody>
                  {customers.map((customer) => (
                    <tr
                      key={customer.email}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <td className="p-4 font-medium text-slate-800">
                        {customer.name}
                      </td>

                      <td className="p-4 text-slate-500">
                        {customer.email}
                      </td>

                      <td className="p-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            customer.status === "Active"
                              ? "bg-green-50 text-green-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {customer.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>

              </table>
            </div>

          </div>
        )}

        {/* MEMORY CENTER */}
        {active === "Memory Center" && (
          <div className="mt-8 space-y-6">

            {/* MEMORY OVERVIEW */}
            <div className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">

              <div className="flex flex-wrap items-start justify-between gap-4">

                <div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                    HINDSIGHT INTEGRATION
                  </span>

                  <h3 className="mt-4 text-2xl font-bold text-slate-900">
                    AI Memory Center
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    Customer memories retrieved from Hindsight AI.
                  </p>
                </div>

                <div className="rounded-xl bg-blue-50 px-4 py-3">
                  <p className="text-xs text-blue-500">
                    Stored memories
                  </p>

                  <p className="mt-1 text-2xl font-bold text-blue-700">
                    {memories.length}
                  </p>
                </div>

              </div>

              <div className="mt-6 border-t border-slate-100 pt-5">

                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Logged-in Customer
                </p>

                <p className="mt-3 break-all text-sm font-medium text-slate-700">
                  {customerId}
                </p>

                <p className="mt-2 text-xs text-slate-400">
                  Showing memories belonging to your authenticated account.
                </p>

              </div>
            </div>

            {/* SEARCH MEMORIES */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

              <h3 className="font-semibold text-slate-900">
                Search Memories
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Search through remembered customer information.
              </p>

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search preferences, order numbers, conversations..."
                className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              />

            </div>

            {/* LOADING */}
            {memoryLoading && (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-slate-500">
                Loading your memories...
              </div>
            )}

            {/* ERROR */}
            {memoryError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
                {memoryError}
              </div>
            )}

            {/* MEMORY CARDS */}
            {!memoryLoading &&
              !memoryError &&
              filteredMemories.length > 0 && (
                <div>

                  <div className="mb-4 flex items-center justify-between">

                    <h3 className="font-semibold text-slate-900">
                      Remembered Information
                    </h3>

                    <span className="text-sm text-slate-400">
                      {filteredMemories.length} results
                    </span>

                  </div>

                  <div className="grid gap-4 md:grid-cols-2">

                    {filteredMemories.map((memory, index) => (
                      <div
                        key={index}
                        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md"
                      >

                        <div className="flex items-center gap-2">

                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                            ✦
                          </span>

                          <span className="text-xs font-semibold tracking-wide text-blue-600">
                            CUSTOMER MEMORY
                          </span>

                        </div>

                        <p className="mt-4 text-sm leading-7 text-slate-700">
                          {memory.text}
                        </p>

                      </div>
                    ))}

                  </div>
                </div>
              )}

            {/* EMPTY STATE */}
            {!memoryLoading &&
              !memoryError &&
              filteredMemories.length === 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">

                  <div className="text-3xl">
                    🔍
                  </div>

                  <h3 className="mt-3 text-lg font-semibold text-slate-900">
                    No memories found
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    This account has no matching memories yet. Try another
                    search term or start a conversation to create memories.
                  </p>

                </div>
              )}

          </div>
        )}

        {/* CONVERSATIONS */}
        {active === "Conversations" && (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

            <h3 className="text-xl font-semibold text-slate-900">
              Recent Conversations
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Sample conversation entries for the demo. Live conversation
              history is available in AI Chat.
            </p>

            {customers.map((customer) => (
              <div
                key={customer.email}
                className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4"
              >

                <p className="font-semibold text-slate-800">
                  {customer.name}
                </p>

                <p className="mt-1 text-sm text-slate-500">
                  {customer.email}
                </p>

                <p className="mt-2 text-sm text-blue-600">
                  Sample customer support conversation
                </p>

              </div>
            ))}

          </div>
        )}

        {/* ANALYTICS */}
        {active === "Analytics" && (
          <>

            <p className="mt-6 text-sm text-slate-500">
              These are sample analytics values, not live platform metrics.
            </p>

            <div className="mt-4 grid gap-5 md:grid-cols-2">

              {[
                ["Customer Satisfaction", "92%"],
                ["Resolution Rate", "89%"],
                ["Total Customers", "128"],
                ["Total Conversations", "342"],
              ].map(([title, value]) => (
                <div
                  key={title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >

                  <p className="text-sm font-medium text-slate-500">
                    {title}
                  </p>

                  <h3 className="mt-4 text-3xl font-bold text-blue-600">
                    {value}
                  </h3>

                </div>
              ))}

            </div>

          </>
        )}

      </section>
    </main>
  );
}
