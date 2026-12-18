
import { NextRequest, NextResponse } from "next/server";
import { getGroqClient } from "@/lib/groq";
import {
  getHindsightClient,
  getCustomerBankId,
} from "@/lib/hindsight";
import { adminDb, adminAuth } from "@/lib/firebase-admin";

// ============================================
// AUTHENTICATION: Verify Firebase ID token
// ============================================

async function verifyUser(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return null;
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    return decodedToken;
  } catch (error) {
    console.error("FIREBASE TOKEN VERIFICATION ERROR:", error);
    return null;
  }
}

function unauthorizedResponse() {
  return NextResponse.json(
    {
      success: false,
      error: "Unauthorized. Please sign in again.",
    },
    { status: 401 }
  );
}

// ============================================
// POST: Send message and save conversation
// ============================================

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUser(request);

    if (!user) {
      return unauthorizedResponse();
    }

    // The customer ID comes only from the verified Firebase token.
    const customerId = user.uid;

    const body = await request.json();

    const message =
      typeof body.message === "string" ? body.message.trim() : "";

    const requestedConversationId =
      typeof body.conversationId === "string"
        ? body.conversationId.trim()
        : "";

    if (!message) {
      return NextResponse.json(
        { success: false, error: "Message is required." },
        { status: 400 }
      );
    }

    if (
      message.length > 4000 ||
      requestedConversationId.length > 150
    ) {
      return NextResponse.json(
        { success: false, error: "Input exceeds the allowed length." },
        { status: 400 }
      );
    }

    const hindsight = getHindsightClient();
    const groq = getGroqClient();
    const bankId = getCustomerBankId(customerId);

    // 1. Ensure this authenticated customer's memory bank exists.
    await hindsight.createBank(bankId, {
      name: `MemoraCX Customer ${customerId}`,
      background:
        "Stores customer support conversations, preferences and order information for this customer only.",
    });

    // 2. Find or create conversation.
    const conversationsRef = adminDb.collection("conversations");

    const conversationRef = requestedConversationId
      ? conversationsRef.doc(requestedConversationId)
      : conversationsRef.doc();

    let existingConversation = false;

    if (requestedConversationId) {
      const snapshot = await conversationRef.get();

      if (
        !snapshot.exists ||
        snapshot.data()?.customerId !== customerId
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Conversation not found.",
          },
          { status: 404 }
        );
      }

      existingConversation = true;
    }

    // 3. Retrieve this customer's memories.
    const memoryResult = await hindsight.recall(bankId, message);

    const memories = memoryResult.results
      .map((memory) => memory.text)
      .join("\n");

    // 4. Generate AI response.
    const completion = await groq.chat.completions.create({
      model: "openai/gpt-oss-120b",
      messages: [
        {
          role: "system",
          content: `
You are MemoraCX, an intelligent customer support assistant.

Be friendly, professional, helpful and concise.

Use the customer memories below when relevant.
Never invent customer details.
Do not claim to remember something unless it appears in the supplied memories.

Relevant customer memories:
${memories || "No previous memories found."}
          `,
        },
        {
          role: "user",
          content: message,
        },
      ],
      temperature: 0.5,
      max_completion_tokens: 500,
    });

    const reply = completion.choices[0]?.message?.content;

    if (!reply) {
      throw new Error("Groq returned an empty response.");
    }

    // 5. Save conversation and both messages together.
    const now = new Date();
    const batch = adminDb.batch();

    if (!existingConversation) {
      batch.set(conversationRef, {
        customerId,
        title:
          message.length > 60
            ? `${message.substring(0, 57)}...`
            : message,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      batch.update(conversationRef, {
        updatedAt: now,
      });
    }

    const messagesRef = conversationRef.collection("messages");

    const userMessageRef = messagesRef.doc();
    const assistantMessageRef = messagesRef.doc();

    batch.set(userMessageRef, {
      role: "user",
      content: message,
      createdAt: now,
    });

    batch.set(assistantMessageRef, {
      role: "assistant",
      content: reply,
      createdAt: now,
    });

    await batch.commit();

    // 6. Store memory separately. Memory failure won't invalidate chat.
    try {
      await hindsight.retain(
        bankId,
        `Customer message: ${message}
MemoraCX response: ${reply}`,
        {
          context: "MemoraCX customer support conversation",
        }
      );
    } catch (memoryError) {
      console.error("HINDSIGHT MEMORY ERROR:", memoryError);
    }

    return NextResponse.json({
      success: true,
      customerId,
      conversationId: conversationRef.id,
      reply,
      memoriesUsed: memoryResult.results.length,
    });
  } catch (error: unknown) {
    console.error("MEMORACX CHAT ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to process your message. Please try again.",
      },
      { status: 500 }
    );
  }
}

// ============================================
// GET: Load conversation history or messages
// ============================================

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUser(request);

    if (!user) {
      return unauthorizedResponse();
    }

    const customerId = user.uid;

    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId")?.trim();

    if (conversationId && conversationId.length > 150) {
      return NextResponse.json(
        { success: false, error: "Invalid conversation ID." },
        { status: 400 }
      );
    }

    const conversationsRef = adminDb.collection("conversations");

    // CASE 1: Get all conversations belonging to this user.
    if (!conversationId) {
      const snapshot = await conversationsRef
        .where("customerId", "==", customerId)
        .get();

      const conversations = snapshot.docs
        .map((doc) => {
          const data = doc.data();

          return {
            id: doc.id,
            title: data.title || "New conversation",
            createdAt: data.createdAt?.toMillis?.() || 0,
            updatedAt: data.updatedAt?.toMillis?.() || 0,
          };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt);

      return NextResponse.json({
        success: true,
        conversations,
      });
    }

    // CASE 2: Get one selected conversation.
    const conversationRef = conversationsRef.doc(conversationId);
    const conversation = await conversationRef.get();

    if (
      !conversation.exists ||
      conversation.data()?.customerId !== customerId
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Conversation not found.",
        },
        { status: 404 }
      );
    }

    const snapshot = await conversationRef
      .collection("messages")
      .orderBy("createdAt", "asc")
      .get();

    const messages = snapshot.docs.map((doc) => ({
      id: doc.id,
      role: doc.data().role,
      content: doc.data().content,
    }));

    return NextResponse.json({
      success: true,
      conversationId,
      messages,
    });
  } catch (error: unknown) {
    console.error("LOAD CONVERSATION ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to load conversation history.",
      },
      { status: 500 }
    );
  }
}

// ============================================
// PATCH: Rename conversation
// ============================================

export async function PATCH(request: NextRequest) {
  try {
    const user = await verifyUser(request);

    if (!user) {
      return unauthorizedResponse();
    }

    const customerId = user.uid;
    const body = await request.json();

    const conversationId =
      typeof body.conversationId === "string"
        ? body.conversationId.trim()
        : "";

    const title =
      typeof body.title === "string" ? body.title.trim() : "";

    if (!conversationId || !title) {
      return NextResponse.json(
        {
          success: false,
          error: "Conversation ID and title are required.",
        },
        { status: 400 }
      );
    }

    if (conversationId.length > 150 || title.length > 100) {
      return NextResponse.json(
        { success: false, error: "Input exceeds the allowed length." },
        { status: 400 }
      );
    }

    const conversationRef = adminDb
      .collection("conversations")
      .doc(conversationId);

    const snapshot = await conversationRef.get();

    if (
      !snapshot.exists ||
      snapshot.data()?.customerId !== customerId
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Conversation not found.",
        },
        { status: 404 }
      );
    }

    await conversationRef.update({
      title,
      updatedAt: new Date(),
    });

    return NextResponse.json({
      success: true,
      message: "Conversation renamed successfully.",
      conversationId,
      title,
    });
  } catch (error: unknown) {
    console.error("RENAME CONVERSATION ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to rename conversation.",
      },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE: Delete conversation and its messages
// ============================================

export async function DELETE(request: NextRequest) {
  try {
    const user = await verifyUser(request);

    if (!user) {
      return unauthorizedResponse();
    }

    const customerId = user.uid;
    const body = await request.json();

    const conversationId =
      typeof body.conversationId === "string"
        ? body.conversationId.trim()
        : "";

    if (!conversationId) {
      return NextResponse.json(
        {
          success: false,
          error: "Conversation ID is required.",
        },
        { status: 400 }
      );
    }

    if (conversationId.length > 150) {
      return NextResponse.json(
        { success: false, error: "Invalid conversation ID." },
        { status: 400 }
      );
    }

    const conversationRef = adminDb
      .collection("conversations")
      .doc(conversationId);

    const conversation = await conversationRef.get();

    if (
      !conversation.exists ||
      conversation.data()?.customerId !== customerId
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Conversation not found.",
        },
        { status: 404 }
      );
    }

    // Firestore does not automatically delete subcollection documents.
    const messagesSnapshot = await conversationRef
      .collection("messages")
      .get();

    const messageDocs = messagesSnapshot.docs;

    for (let i = 0; i < messageDocs.length; i += 450) {
      const batch = adminDb.batch();

      messageDocs.slice(i, i + 450).forEach((doc) => {
        batch.delete(doc.ref);
      });

      await batch.commit();
    }

    await conversationRef.delete();

    return NextResponse.json({
      success: true,
      message: "Conversation deleted successfully.",
      conversationId,
    });
  } catch (error: unknown) {
    console.error("DELETE CONVERSATION ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to delete conversation.",
      },
      { status: 500 }
    );
  }
}
