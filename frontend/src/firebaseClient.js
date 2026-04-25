import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";
import { getAuth } from "firebase/auth";

// Your verified Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDNGnqNryWvS76DFfoPiM6iQtyB4UJHbIs",
  authDomain: "smartqueue-59209.firebaseapp.com",
  databaseURL: "https://smartqueue-59209-default-rtdb.firebaseio.com",
  projectId: "smartqueue-59209",
  storageBucket: "smartqueue-59209.firebasestorage.app",
  messagingSenderId: "537644607235",
  appId: "1:537644607235:web:543553aed22bf586caeb36",
  measurementId: "G-Q5KF1KZ3N8"
};

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// Export the specific services for use in your components
export const db = getDatabase(app);
export const auth = getAuth(app);

export default app;