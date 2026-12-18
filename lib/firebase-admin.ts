
import "server-only";

import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

function initializeFirebaseAdmin() {
  const encodedCredentials =
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY_BASE64;

  if (!encodedCredentials) {
    throw new Error(
      "Firebase service account credentials are missing. Check .env.local."
    );
  }

  let serviceAccount;

  try {
    const decodedCredentials = Buffer.from(
      encodedCredentials,
      "base64"
    ).toString("utf8");

    serviceAccount = JSON.parse(decodedCredentials);
  } catch {
    throw new Error(
      "Firebase service account credentials are invalid."
    );
  }

  if (
    !serviceAccount.project_id ||
    !serviceAccount.client_email ||
    !serviceAccount.private_key
  ) {
    throw new Error(
      "Firebase service account is missing required fields."
    );
  }

  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: cert(serviceAccount),
        });

  return {
    db: getFirestore(app),
    auth: getAuth(app),
  };
}

const firebaseAdmin = initializeFirebaseAdmin();

export const adminDb = firebaseAdmin.db;
export const adminAuth = firebaseAdmin.auth;
