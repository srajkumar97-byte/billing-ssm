/* ═══════════════════════════════════════════════
   FIREBASE CONFIGURATION
   
   Follow these steps to enable cloud sync:
   
   1. Go to https://console.firebase.google.com
   2. Click "Create a project" (or "Add project")
   3. Enter project name: "voltride-billing" → Continue
   4. Disable Google Analytics (not needed) → Create Project
   5. Once created, click the </> (Web) icon to add a web app
   6. Enter app name: "VoltRide" → Register app
   7. Copy the firebaseConfig object and paste it below
   8. Go to "Build" → "Firestore Database" in the left menu
   9. Click "Create database"
   10. Select "Start in test mode" → Choose location (asia-south1 for India) → Enable
   
   That's it! Your app will now sync data across all devices.
   ═══════════════════════════════════════════════ */

const FIREBASE_CONFIG = {
    // Import the functions you need from the SDKs you need
    import { initializeApp } from "firebase/app";
    // TODO: Add SDKs for Firebase products that you want to use
    // https://firebase.google.com/docs/web/setup#available-libraries

    // Your web app's Firebase configuration
    const firebaseConfig = {
        apiKey: "AIzaSyAiXJPvyFOVu4G7v0n6dyNrsgiv3ZAORoA",
        authDomain: "ssm-billing.firebaseapp.com",
        projectId: "ssm-billing",
        storageBucket: "ssm-billing.firebasestorage.app",
        messagingSenderId: "339295155367",
        appId: "1:339295155367:web:76660ef73504478ad0d782"
    };

    // Initialize Firebase
    const app = initializeApp(firebaseConfig);
};
