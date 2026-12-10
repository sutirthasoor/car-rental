import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
export const cfg = {
  apiKey: "AIzaSyBaZFjbTWUdIZktZkqmtu1dvmoHMYygMew",
  authDomain: "blog-app-55355.firebaseapp.com",
  projectId: "blog-app-55355",
  storageBucket: "blog-app-55355.firebasestorage.app",
  messagingSenderId: "170320183967",
  appId: "1:170320183967:web:0225aad733b3894fd698aa",
  measurementId: "G-NJKVDJN5TV",
};
export const app = getApps().length ? getApp() : initializeApp(cfg);
export const auth = getAuth(app);
export const db = getFirestore(app);
