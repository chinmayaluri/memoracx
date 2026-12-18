
import { NextRequest, NextResponse } from "next/server";
import {
  getHindsightClient,
  getCustomerBankId,
} from "@/lib/hindsight";
import { adminAuth } from "@/lib/firebase-admin";

export async function GET(request: NextRequest) {
  try {
    // Verify Firebase authentication token
    const authorization =
      request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized. Please sign in.",
        },
        { status: 401 }
      );
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: "Authentication token is missing.",
        },
        { status: 401 }
      );
    }

    // Verify token with Firebase Admin
    let decodedToken;

    try {
      decodedToken = await adminAuth.verifyIdToken(token);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid or expired authentication token.",
        },
        { status: 401 }
      );
    }

    // Use verified Firebase UID instead of client-supplied customerId
    const customerId = decodedToken.uid;

    const client = getHindsightClient();
    const bankId = getCustomerBankId(customerId);

    // Retrieve memories from this user's Hindsight bank
    const result = await client.recall(
      bankId,
      "Retrieve relevant customer preferences, order details, complaints and previous support interactions."
    );

    return NextResponse.json({
      success: true,
      customerId,
      bankId,
      memories: result.results.map((memory) => ({
        text: memory.text,
      })),
    });

  } catch (error: unknown) {
    console.error("MEMORY API ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve memories.",
      },
      { status: 500 }
    );
  }
}
