import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
// Tambahan Baru: Import fungsi Authentication (Keamanan)
import { getAuth } from "firebase/auth";

// PERHATIAN: JANGAN UBAH BAGIAN INI, TETAP GUNAKAN KODE API KEY MILIK ANDA
const firebaseConfig = {
  apiKey: "AIzaSyAz0ycsxW9AmDzlsod9w4VEinswqGuEzYY",
  authDomain: "menara-wangi.firebaseapp.com",
  projectId: "menara-wangi",
  storageBucket: "menara-wangi.firebasestorage.app",
  messagingSenderId: "721785155661",
  appId: "1:721785155661:web:6f5623195cb6d3ba426c04"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

// Tambahan Baru: Menyalakan mesin keamanan
export const auth = getAuth(app);