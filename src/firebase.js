// Import fungsi Firebase
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// PASTIKAN ANDA MENGGANTI BAGIAN INI DENGAN KODE YANG ANDA COPY DARI FIREBASE TADI
const firebaseConfig = {
  apiKey: "AIzaSyATA4MgppSL-KttW88OLPP6WOpaPQ6xDNY",
  authDomain: "hisyam-parfum-v2.firebaseapp.com",
  projectId: "hisyam-parfum-v2",
  storageBucket: "hisyam-parfum-v2.firebasestorage.app",
  messagingSenderId: "141411283944",
  appId: "1:141411283944:web:717d4e764a328a3e656a5d"
};

// Nyalakan Firebase dan Firestore
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);