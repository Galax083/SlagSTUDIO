import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

// In-memory access token cache ONLY (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export class DriveAuthError extends Error {
  constructor(message = 'Sessione Google Drive scaduta. Accedi nuovamente per continuare.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  parents?: string[];
}

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

export function isDriveFolder(item: DriveFileItem): boolean {
  return item.mimeType === DRIVE_FOLDER_MIME;
}

export function isLogicPackageFolder(item: DriveFileItem): boolean {
  return isDriveFolder(item) && /\.logicx$/i.test(item.name);
}

export function isImportableProjectFile(item: DriveFileItem): boolean {
  if (isLogicPackageFolder(item)) return true;
  if (isDriveFolder(item)) return false;
  return /\.(flp|zip|mid|midi|plist|json)$/i.test(item.name) || /^ProjectData$/i.test(item.name);
}

export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Token di accesso Google Drive non ricevuto. Riprova l\'accesso.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedDriveToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleDrive(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

function escapeDriveQueryValue(input: string): string {
  return input.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function listDriveFiles(
  accessToken: string,
  options: {
    folderId?: string | null;
    searchQuery?: string;
    onlyProjects?: boolean;
  } = {}
): Promise<DriveFileItem[]> {
  const clauses: string[] = ['trashed = false'];
  const trimmedSearch = (options.searchQuery ?? '').trim();

  if (options.onlyProjects && !options.folderId) {
    clauses.push(
      "(name contains '.flp' or name contains '.logicx' or name contains '.zip' or name contains '.mid' or name contains '.midi' or name contains '.plist' or name contains '.slag.json')"
    );
  } else if (!trimmedSearch) {
    const parent = options.folderId || 'root';
    clauses.push(`'${escapeDriveQueryValue(parent)}' in parents`);
  }

  if (trimmedSearch) {
    clauses.push(`name contains '${escapeDriveQueryValue(trimmedSearch)}'`);
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields: 'files(id,name,mimeType,size,modifiedTime,parents)',
    orderBy: 'folder,modifiedTime desc',
    pageSize: '100',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthError();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Errore Google Drive (${res.status}): ${errText.slice(0, 140) || res.statusText}`);
  }

  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

export async function downloadDriveFileAsBrowserFile(
  accessToken: string,
  item: DriveFileItem,
  relativePath?: string
): Promise<File> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.id)}?alt=media&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthError();
  }
  if (!res.ok) {
    throw new Error(`Impossibile scaricare "${item.name}" da Google Drive (${res.status}).`);
  }

  const buffer = await res.arrayBuffer();
  const file = new File([buffer], item.name, {
    type: item.mimeType || 'application/octet-stream',
  });

  if (relativePath) {
    try {
      Object.defineProperty(file, 'webkitRelativePath', {
        value: relativePath,
        configurable: true,
      });
    } catch {
      // ignore readonly fallback
    }
  }
  return file;
}

export async function downloadDriveFolderAsProjectFiles(
  accessToken: string,
  folder: DriveFileItem,
  onProgress?: (status: string) => void
): Promise<File[]> {
  const collected: File[] = [];
  const MAX_DEPTH = 4;
  const MAX_SINGLE_FILE_BYTES = 40 * 1024 * 1024;

  const walk = async (folderId: string, prefix: string, depth: number): Promise<void> => {
    if (depth > MAX_DEPTH) return;
    onProgress?.(`Scansione cartella ${prefix}...`);
    const children = await listDriveFiles(accessToken, { folderId });

    for (const child of children) {
      const childPath = `${prefix}/${child.name}`;
      if (isDriveFolder(child)) {
        if (/^(Freeze Files|Undo Data|Project File Backups|Bounces)$/i.test(child.name)) {
          continue;
        }
        await walk(child.id, childPath, depth + 1);
      } else {
        const isRelevant =
          /\.(flp|mid|midi|plist|json|zip)$/i.test(child.name) ||
          /^ProjectData$/i.test(child.name);
        const sizeBytes = Number(child.size ?? 0);
        if (isRelevant && sizeBytes <= MAX_SINGLE_FILE_BYTES) {
          onProgress?.(`Download ${child.name}...`);
          const f = await downloadDriveFileAsBrowserFile(accessToken, child, childPath);
          collected.push(f);
        }
      }
    }
  };

  await walk(folder.id, folder.name, 0);
  return collected;
}
