
import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth } from "@/lib/firebase-admin";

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
    try {
      await adminAuth.verifyIdToken(token);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid or expired authentication token.",
        },
        { status: 401 }
      );
    }

    // Test Firestore connection
    await adminDb.collection("connection_tests").doc("test").set({
      message: "MemoraCX Firebase connection successful",
      createdAt: new Date(),
    });

    return NextResponse.json({
      success: true,
      message: "Firebase Firestore connected successfully!",
    });

  } catch (error: unknown) {
    console.error("Firebase connection error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Firebase connection failed.",
      },
      { status: 500 }
    );
  }
}
