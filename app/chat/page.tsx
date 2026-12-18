
"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged, signOut } from "firebase/auth";
import type { User } from "firebase/auth";
import ReactMarkdown from "react-markdown";
import { auth } from "@/lib/firebase";

type Message = {
  id?: string;
  role: "user" | "assistant";
  content: string;
};

type Conversation = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
};

const welcomeMessage: Message = {
  role: "assistant",
  content: "Hello! I'm MemoraCX AI. How can I help you today?",
};

export default function ChatPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [messages, setMessages] = useState<Message[]>([welcomeMessage]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [conversationId, setConversationId] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [historyError, setHistoryError] = useState("");

  // Monitor Firebase Authentication.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (!currentUser) {
        router.replace("/login");
      }
    });

    return () => unsubscribe();
  }, [router]);

  // Get a fresh Firebase ID token for API requests.
  const getAuthHeaders = useCallback(async () => {
    if (!auth.currentUser) {
      throw new Error("Please sign in to continue.");
    }

    const token = await auth.currentUser.getIdToken();

    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  }, []);

  // Load the authenticated user's conversation list.
  const refreshHistory = useCallback(
    async (signal?: AbortSignal) => {
      const headers = await getAuthHeaders();

      const response = await fetch("/api/chat", {
        method: "GET",
        headers,
        signal,
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to load conversation history.");
      }

      setConversations(data.conversations || []);
    },
    [getAuthHeaders]
  );

  // Load history when authentication is ready.
  useEffect(() => {
    if (authLoading || !user) return;

    const controller = new AbortController();

    async function loadHistory() {
      setHistoryLoading(true);
      setHistoryError("");
      setMessages([welcomeMessage]);
      setConversationId("");

      try {
        await refreshHistory(controller.signal);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;

        console.error("Conversation history error:", error);

        setHistoryError(
          error instanceof Error
            ? error.message
            : "Unable to load conversation history."
        );

        setConversations([]);
      } finally {
        if (!controller.signal.aborted) {
          setHistoryLoading(false);
        }
      }
    }

    loadHistory();

    return () => controller.abort();
  }, [authLoading, user, refreshHistory]);

  // Load a selected conversation.
  async function loadConversation(id: string) {
    if (loading || historyLoading) return;

    setHistoryLoading(true);
    setHistoryError("");
    setSidebarOpen(false);

    try {
      const headers = await getAuthHeaders();

      const params = new URLSearchParams({
        conversationId: id,
      });

      const response = await fetch(`/api/chat?${params.toString()}`, {
        method: "GET",
        headers,
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to load conversation.");
      }

      setConversationId(data.conversationId);
      setMessages(data.messages?.length ? data.messages : [welcomeMessage]);
    } catch (error) {
      console.error("Conversation loading error:", error);

      setHistoryError(
        error instanceof Error
          ? error.message
          : "Unable to load conversation."
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  // Start a new chat.
  function startNewChat() {
    if (loading || historyLoading) return;

    setConversationId("");
    setMessages([welcomeMessage]);
    setInput("");
    setHistoryError("");
    setSidebarOpen(false);
  }

  // Send a message to MemoraCX.
  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const message = input.trim();

    if (!message || loading || historyLoading) return;

    setMessages((previous) => [
      ...previous,
      { role: "user", content: message },
    ]);

    setInput("");
    setLoading(true);
    setHistoryError("");

    try {
      const headers = await getAuthHeaders();

      const response = await fetch("/api/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          message,
          conversationId: conversationId || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Something went wrong.");
      }

      if (data.conversationId) {
        setConversationId(data.conversationId);

        try {
          await refreshHistory();
        } catch (historyError) {
          console.error("History refresh error:", historyError);

          setHistoryError(
            "Message sent, but conversation history could not refresh."
          );
        }
      }

      setMessages((previous) => [
        ...previous,
        { role: "assistant", content: data.reply },
      ]);
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Unable to connect to MemoraCX.";

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content: `Error: ${errorMessage}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  // Sign out the Firebase user.
  async function handleLogout() {
    try {
      await signOut(auth);
      router.replace("/login");
    } catch (error) {
      console.error("Logout error:", error);
      setHistoryError("Unable to sign out. Please try again.");
    }
  }

  if (authLoading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        <p className="text-slate-400">Checking your account...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 p-3 text-white md:p-6">
      <div className="mx-auto flex min-h-[90vh] max-w-7xl overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        {sidebarOpen && (
          <button
            aria-label="Close conversation history"
            className="fixed inset-0 z-30 cursor-default bg-black/60 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Conversation history sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-800 bg-slate-950 p-4 transition-transform duration-300 md:static md:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-lg font-bold">MemoraCX</h2>

            <button
              onClick={() => setSidebarOpen(false)}
              className="text-slate-400 hover:text-white md:hidden"
              aria-label="Close sidebar"
            >
              ✕
            </button>
          </div>

          <button
            onClick={startNewChat}
            disabled={loading || historyLoading}
            className="mb-6 w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            + New Chat
          </button>

          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Recent Conversations
          </h3>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
            {historyLoading && (
              <p className="py-3 text-sm text-slate-400">
                Loading history...
              </p>
            )}

            {!historyLoading && conversations.length === 0 && (
              <p className="py-3 text-sm text-slate-500">
                No previous conversations.
              </p>
            )}

            {conversations.map((conversation) => (
              <button
                key={conversation.id}
                onClick={() => loadConversation(conversation.id)}
                disabled={loading || historyLoading}
                className={`w-full rounded-lg p-3 text-left text-sm transition hover:bg-slate-800 disabled:opacity-50 ${
                  conversationId === conversation.id
                    ? "border border-violet-500 bg-slate-800 text-violet-300"
                    : "text-slate-300"
                }`}
              >
                <span className="block truncate font-medium">
                  {conversation.title}
                </span>

                <span className="mt-1 block text-xs text-slate-500">
                  {conversation.updatedAt
                    ? new Date(conversation.updatedAt).toLocaleString()
                    : "Recently"}
                </span>
              </button>
            ))}
          </div>

          {historyError && (
            <p className="mt-3 text-xs text-amber-400">{historyError}</p>
          )}

          <div className="mt-4 rounded-xl bg-slate-900 p-3">
            <p className="text-xs text-slate-500">Signed in as</p>
            <p className="mt-1 break-all text-sm font-semibold text-violet-400">
              {user.email || user.uid}
            </p>

            <button
              onClick={handleLogout}
              className="mt-3 w-full rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Logout
            </button>
          </div>
        </aside>

        {/* Main chat */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-slate-800 p-4 md:p-5">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg bg-slate-800 px-3 py-2 text-lg hover:bg-slate-700 md:hidden"
                aria-label="Open conversation history"
              >
                ☰
              </button>

              <div>
                <h1 className="text-xl font-bold md:text-2xl">
                  MemoraCX AI
                </h1>

                <p className="mt-1 text-xs text-slate-400 md:text-sm">
                  Intelligent customer support with persistent memory
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-green-400">
              <span className="h-2 w-2 rounded-full bg-green-400" />
              <span className="hidden sm:inline">AI Assistant Online</span>
            </div>
          </header>

          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
            <p className="text-xs text-slate-400">
              {conversationId ? "Existing Conversation" : "New Conversation"}
            </p>

            {conversationId && (
              <span className="text-xs text-green-400">
                Conversation Saved
              </span>
            )}
          </div>

          <section className="flex min-h-[500px] flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
            {historyLoading && (
              <div className="mr-auto rounded-xl bg-slate-800 p-4 text-sm text-slate-400">
                Loading previous conversation...
              </div>
            )}

            {messages.map((message, index) => (
              <div
                key={message.id || index}
                className={`max-w-[90%] rounded-2xl p-4 md:max-w-[85%] ${
                  message.role === "user"
                    ? "ml-auto bg-violet-600 text-white"
                    : "mr-auto border border-slate-700 bg-slate-800 text-slate-100"
                }`}
              >
                <p className="mb-2 text-xs font-semibold opacity-70">
                  {message.role === "user" ? "You" : "MemoraCX AI"}
                </p>

                {message.role === "assistant" ? (
                  <div className="text-sm leading-7 [&_a]:text-violet-300 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-violet-400 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-slate-700 [&_code]:px-1 [&_code]:py-0.5 [&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:font-semibold [&_li]:ml-1 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_p]:mb-3 [&_p:last-child]:mb-0 [&_strong]:font-bold [&_strong]:text-white [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
                    <ReactMarkdown>{message.content}</ReactMarkdown>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap text-sm leading-6">
                    {message.content}
                  </p>
                )}
              </div>
            ))}

            {loading && (
              <div className="mr-auto rounded-xl bg-slate-800 p-4 text-sm text-slate-400">
                MemoraCX is thinking...
              </div>
            )}
          </section>

          <form
            onSubmit={sendMessage}
            className="flex gap-3 border-t border-slate-800 p-4"
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask MemoraCX anything..."
              disabled={loading || historyLoading}
              className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm outline-none focus:border-violet-500"
            />

            <button
              type="submit"
              disabled={loading || historyLoading || !input.trim()}
              className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Sending..." : "Send"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
