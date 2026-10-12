import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
// Tambahan Baru: Import fungsi Authentication (Keamanan)
import { getAuth } from "firebase/auth";

// PERHATIAN: JANGAN UBAH BAGIAN INI, TETAP GUNAKAN KODE API KEY MILIK ANDA
const firebaseConfig = {
  apiKey: "AIzaSyATA4MgppSL-KttW88OLPP6WOpaPQ6xDNY",
  authDomain: "hisyam-parfum-v2.firebaseapp.com",
  projectId: "hisyam-parfum-v2",
  storageBucket: "hisyam-parfum-v2.firebasestorage.app",
  messagingSenderId: "141411283944",
  appId: "1:141411283944:web:717d4e764a328a3e656a5d"
};


const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

// Tambahan Baru: Menyalakan mesin keamanan
export const auth = getAuth(app);