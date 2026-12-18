
import { NextRequest, NextResponse } from "next/server";
import {
  getHindsightClient,
  getCustomerBankId,
} from "@/lib/hindsight";
import { adminAuth } from "@/lib/firebase-admin";

export async function GET(request: NextRequest) {
  try {
    // Check Firebase authentication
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

    // Verify Firebase ID token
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

    // Create a separate Hindsight bank for each authenticated user
    const customerId = decodedToken.uid;
    const client = getHindsightClient();
    const bankId = getCustomerBankId(customerId);

    // Test Hindsight connection
    const result = await client.recall(
      bankId,
      "MemoraCX connection test"
    );

    return NextResponse.json({
      success: true,
      message: "MemoraCX connected to Hindsight successfully!",
      bankId,
      memoriesFound: result.results.length,
    });

  } catch (error: unknown) {
    console.error("HINDSIGHT ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to connect to Hindsight.",
      },
      { status: 500 }
    );
  }
}
