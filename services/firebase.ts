import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId); /* CRITICAL: The app will break without this line */
export const auth = getAuth(app);

/**
 * Validates connection to Firestore on initialization
 */
export async function testConnection() {
  try {
    const testDoc = doc(db, 'stats', 'global');
    await getDocFromServer(testDoc);
    console.log('Successfully connected to Firestore');
  } catch (error) {
    if (error instanceof Error && error.message.includes('offline')) {
      console.error('Firestore is offline or connection failed. Check your configuration.');
    }
  }
}
