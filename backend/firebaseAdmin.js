import admin from 'firebase-admin';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serviceAccountPath = path.join(__dirname, '../firebase-config/serviceAccountKey.json');
const databaseURL = process.env.FIREBASE_DATABASE_URL;

const loadServiceAccountFromEnv = () => {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    } catch (error) {
      console.error('ERROR: FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed.');
      console.error(error.message);
      process.exit(1);
    }
  }

  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    return {
      project_id: process.env.FIREBASE_PROJECT_ID,
      client_email: process.env.FIREBASE_CLIENT_EMAIL,
      private_key: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    };
  }

  return null;
};

const loadServiceAccount = () => {
  const envServiceAccount = loadServiceAccountFromEnv();
  if (envServiceAccount) {
    return envServiceAccount;
  }

  if (fs.existsSync(serviceAccountPath)) {
    return JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
  }

  console.error('ERROR: Firebase admin credentials were not found.');
  console.error('Provide FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY.');
  console.error('For local development, you can also keep firebase-config/serviceAccountKey.json on disk.');
  process.exit(1);
};

if (!databaseURL) {
  console.error('ERROR: FIREBASE_DATABASE_URL is missing in backend/.env.');
  process.exit(1);
}

const serviceAccount = loadServiceAccount();

try {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL,
  });
  console.log('SmartQueue: Firebase Admin SDK initialized successfully.');
} catch (error) {
  console.error('ERROR: Failed to initialize Firebase Admin SDK:', error.message);
  process.exit(1);
}

export const db = admin.database();
