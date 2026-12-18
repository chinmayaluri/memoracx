
"use client";

import { useState } from "react";

export default function Home() {
  const [message, setMessage] = useState("");

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <nav className="flex items-center justify-between border-b border-slate-800 px-8 py-5">
        <h1 className="text-2xl font-bold text-cyan-400">
          MemoraCX
        </h1>
        <span className="text-sm text-slate-400">
          AI Customer Support
        </span>
      </nav>

      <section className="mx-auto max-w-5xl px-6 py-24">
        <div className="mb-5 inline-block rounded-full bg-cyan-950 px-4 py-2 text-sm text-cyan-300">
          Intelligent Customer Support
        </div>

        <h2 className="max-w-3xl text-5xl font-bold leading-tight md:text-6xl">
          Support that
          <span className="text-cyan-400">
            {" "}remembers.
          </span>
        </h2>

        <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-400">
          Meet your AI customer support assistant.
          It remembers customer conversations,
          understands their needs and provides
          personalized assistance over time.
        </p>

        <div className="mt-12 rounded-2xl border border-slate-700 bg-slate-900 p-6">
          <h3 className="mb-4 text-xl font-semibold">
            Start a conversation
          </h3>

          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="How can we help you today?"
            className="min-h-28 w-full rounded-xl border border-slate-700 bg-slate-950 p-4 text-white outline-none focus:border-cyan-400"
          />

          <button
            onClick={() => alert("Chat interface coming soon!")}
            className="mt-4 rounded-xl bg-cyan-500 px-6 py-3 font-semibold text-slate-950 hover:bg-cyan-400"
          >
            Start Chat
          </button>
        </div>
      </section>
    </main>
  );
}
