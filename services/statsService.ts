import { doc, increment, serverTimestamp, onSnapshot, runTransaction } from 'firebase/firestore';
import { db, auth } from './firebase';
import { AppStats, StatCounterField, parseAppStats, buildInitialStatsPayload } from './statsUtils';

export type { AppStats };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const STATS_DOC_PATH = 'stats/global';

async function incrementCounter(field: StatCounterField): Promise<void> {
  const statsRef = doc(db, STATS_DOC_PATH);
  try {
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(statsRef);
      if (!snapshot.exists()) {
        transaction.set(statsRef, buildInitialStatsPayload(field, serverTimestamp()));
      } else {
        transaction.update(statsRef, {
          [field]: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, STATS_DOC_PATH);
  }
}

export const statsService = {
  /**
   * Subscribe to global stats and call callback with updates.
   * Never writes back to Firestore inside the snapshot callback.
   */
  subscribeToStats(callback: (stats: AppStats) => void) {
    const statsRef = doc(db, STATS_DOC_PATH);
    return onSnapshot(
      statsRef,
      (snapshot) => {
        if (snapshot.exists()) {
          callback(parseAppStats(snapshot.data()));
        } else {
          callback({ visitorCount: 0, replyCount: 0 });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, STATS_DOC_PATH);
      }
    );
  },

  /**
   * Atomically increment visitor count (creating stats/global if missing)
   */
  async incrementVisitors() {
    await incrementCounter('visitorCount');
  },

  /**
   * Atomically increment reply count (creating stats/global if missing)
   */
  async incrementReplies() {
    await incrementCounter('replyCount');
  },
};
