import { Router, Request, Response } from 'express';
import { createSupabasePersistence } from './supabasePersistence';
import { requireAppAuth } from './security';
import { readSupabaseServerConfig } from './supabasePersistence';
import { SupabaseDurableSessionStore } from './supabaseDurableSessions';
import { isSnapshotEncryptionConfigured } from './snapshotEncryption';

const router = Router();

const SNAPSHOT_ENCRYPTION_BLOCKED = {
  error: 'Cloud snapshots are disabled until application-level encryption and key-rotation tests are complete.',
  code: 'snapshot_encryption_not_ready',
};

function checkSupabaseConfiguration(res: Response): boolean {
  try {
    if (!createSupabasePersistence()) {
      res.status(503).json({ error: 'Supabase persistence is not configured.' });
      return false;
    }
    return true;
  } catch {
    res.status(503).json({ error: 'Supabase persistence configuration is invalid.' });
    return false;
  }
}

// Deliberately disabled for now: integrity hashes are not encryption. No app state
// may be written to plaintext JSONB until owner-bound AES-GCM encryption,
// key rotation and restore tests have been completed.
router.get('/snapshot', (_req: Request, res: Response) => {
  if (!checkSupabaseConfiguration(res)) return;
  return res.status(503).json(SNAPSHOT_ENCRYPTION_BLOCKED);
});

router.post('/snapshot', (_req: Request, res: Response) => {
  if (!checkSupabaseConfiguration(res)) return;
  return res.status(503).json(SNAPSHOT_ENCRYPTION_BLOCKED);
});

// The app-facing endpoints use the HttpOnly owner session. State is encrypted
// server-side (AES-256-GCM, owner-bound) before it reaches Postgres; without an
// encryption key the endpoints stay locked.
const SOURCES = ['migration', 'autosave', 'manual_backup', 'restore'] as const;
type Source = typeof SOURCES[number];

export async function resolveOwnerId(req: Request, res: Response): Promise<string | null> {
  if (!checkSupabaseConfiguration(res)) return null;
  if (!isSnapshotEncryptionConfigured()) {
    res.status(503).json(SNAPSHOT_ENCRYPTION_BLOCKED);
    return null;
  }
  try {
    const config = readSupabaseServerConfig();
    const cookieToken = req.cookies?.pm_alchemy_session;
    const record = config && typeof cookieToken === 'string'
      ? await new SupabaseDurableSessionStore(config).findActive(cookieToken)
      : null;
    if (!record) {
      res.status(401).json({ error: 'Application authentication required.', authenticationRequired: true });
      return null;
    }
    return record.owner_id;
  } catch {
    res.status(503).json({ error: 'Authentication storage is temporarily unavailable.' });
    return null;
  }
}

router.get('/app-snapshot', requireAppAuth, async (req: Request, res: Response) => {
  const ownerId = await resolveOwnerId(req, res);
  if (!ownerId) return;
  res.setHeader('Cache-Control', 'no-store');
  try {
    const snapshot = await createSupabasePersistence()!.loadLatestEncryptedSnapshotForOwner(ownerId);
    return res.json({ snapshot });
  } catch {
    return res.status(503).json({ error: 'De cloudkopie kon niet veilig gelezen worden.', code: 'snapshot_read_failed' });
  }
});

router.post('/app-snapshot', requireAppAuth, async (req: Request, res: Response) => {
  const ownerId = await resolveOwnerId(req, res);
  if (!ownerId) return;
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body ?? {};
  const source: Source = SOURCES.includes(body.source) ? body.source : 'autosave';
  const expected = body.expectedRevision;
  if (expected !== null && expected !== undefined && (!Number.isInteger(expected) || expected < 0)) {
    return res.status(400).json({ error: 'expectedRevision must be a non-negative integer.' });
  }
  if (body.schemaVersion !== 1) {
    return res.status(400).json({ error: 'Unsupported schema version.' });
  }
  try {
    const snapshot = await createSupabasePersistence()!.saveEncryptedSnapshotForOwner(
      ownerId, body.payload, source, expected ?? undefined,
    );
    return res.json({ snapshot });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('snapshot_revision_conflict')) {
      return res.status(409).json({ error: 'Er is intussen een nieuwere versie opgeslagen.', code: 'snapshot_revision_conflict' });
    }
    if (message.includes('required Alchemy state structure')) {
      return res.status(400).json({ error: 'De gegevens zijn onvolledig en zijn niet opgeslagen.' });
    }
    if (message.includes('persistence limit')) {
      return res.status(413).json({ error: 'De gegevens zijn te groot voor de cloudkopie.' });
    }
    return res.status(503).json({ error: 'De cloudkopie kon niet opgeslagen worden.', code: 'snapshot_write_failed' });
  }
});

export default router;
