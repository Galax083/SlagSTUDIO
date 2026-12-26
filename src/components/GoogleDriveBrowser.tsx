import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ChevronRight,
  Download,
  FileCode2,
  Folder,
  FolderOpen,
  HardDrive,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  DriveAuthError,
  downloadDriveFileAsBrowserFile,
  downloadDriveFolderAsProjectFiles,
  initDriveAuth,
  isDriveFolder,
  isImportableProjectFile,
  isLogicPackageFolder,
  listDriveFiles,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  type DriveFileItem,
} from '../services/googleDrive';

interface GoogleDriveBrowserProps {
  onFilesReady: (files: File[]) => Promise<void>;
  importingProject: boolean;
}

interface BreadcrumbNode {
  id: string | null;
  name: string;
}

function formatFileSize(sizeStr?: string): string {
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatModifiedDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const GoogleDriveBrowser: React.FC<GoogleDriveBrowserProps> = ({
  onFilesReady,
  importingProject,
}) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'projects' | 'folders'>('projects');
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbNode[]>([
    { id: null, name: 'Il mio Drive' },
  ]);
  const [searchQuery, setSearchQuery] = useState('');
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<string | null>(null);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1];

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const fetchFiles = useCallback(
    async (
      activeToken: string,
      mode: 'projects' | 'folders',
      folderId: string | null,
      query: string
    ) => {
      setLoadingList(true);
      setListError(null);
      try {
        const items = await listDriveFiles(activeToken, {
          folderId: mode === 'folders' ? folderId : null,
          searchQuery: query,
          onlyProjects: mode === 'projects',
        });
        setFiles(items);
      } catch (err) {
        if (err instanceof DriveAuthError) {
          setToken(null);
          setNeedsAuth(true);
          setAuthNotice(err.message);
        } else {
          setListError(
            err instanceof Error ? err.message : 'Impossibile leggere i file da Google Drive.'
          );
        }
      } finally {
        setLoadingList(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!token || needsAuth) return;
    void fetchFiles(token, viewMode, currentFolder.id, searchQuery);
  }, [token, needsAuth, viewMode, currentFolder.id, fetchFiles]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    setListError(null);
    try {
      const result = await signInWithGoogleDrive();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
    } catch {
      setAuthNotice(
        'Accesso annullato o bloccato dal browser. Consenti i popup per questo sito e riprova.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogleDrive();
    setUser(null);
    setToken(null);
    setFiles([]);
    setNeedsAuth(true);
    setBreadcrumbs([{ id: null, name: 'Il mio Drive' }]);
  };

  const handleOpenFolder = (folder: DriveFileItem) => {
    setViewMode('folders');
    setSearchQuery('');
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  };

  const handleImportDriveItem = async (item: DriveFileItem) => {
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setDownloadingId(item.id);
    setListError(null);
    setDownloadProgress(`Download di "${item.name}" da Google Drive...`);
    try {
      let downloaded: File[];
      if (isDriveFolder(item)) {
        downloaded = await downloadDriveFolderAsProjectFiles(token, item, (msg) =>
          setDownloadProgress(msg)
        );
        if (downloaded.length === 0) {
          throw new Error(
            `La cartella "${item.name}" non contiene file importabili (.flp, MetaData.plist, ProjectData, .mid o .json).`
          );
        }
      } else {
        const f = await downloadDriveFileAsBrowserFile(token, item);
        downloaded = [f];
      }
      setDownloadProgress('Decodifica progetto in corso...');
      await onFilesReady(downloaded);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setListError(
          err instanceof Error ? err.message : 'Errore durante il download da Google Drive.'
        );
      }
    } finally {
      setDownloadingId(null);
      setDownloadProgress(null);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="rounded-[7px] border border-[#342F29] bg-[#181614] p-8 flex flex-col items-center justify-center gap-2.5 text-[#9A9082]">
        <Loader2 className="w-5 h-5 animate-spin text-[#E89A42]" />
        <span className="text-[11px]">Verifica collegamento Google Drive...</span>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <div className="rounded-[7px] border border-[#38332C] bg-[#171513] p-6 text-center space-y-4">
        <div className="w-11 h-11 rounded-[8px] bg-[#24201C] border border-[#423B33] flex items-center justify-center mx-auto">
          <HardDrive className="w-5 h-5 text-[#E89A42]" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h3 className="font-display text-[14px] font-semibold text-[#F5EFE6]">
            Collega Google Drive a SlagStudio
          </h3>
          <p className="text-[11px] text-[#9A9082] leading-relaxed">
            Accedi con il tuo account Google per sfogliare in sola lettura i tuoi file su{' '}
            <span className="text-[#EFEAE2] font-medium">Google Drive</span> e importare
            direttamente progetti <span className="font-mono text-[#D6CEC2]">.flp</span>,{' '}
            <span className="font-mono text-[#D6CEC2]">.logicx</span>,{' '}
            <span className="font-mono text-[#D6CEC2]">.zip</span>,{' '}
            <span className="font-mono text-[#D6CEC2]">.mid</span> e{' '}
            <span className="font-mono text-[#D6CEC2]">.slag.json</span>.
          </p>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void handleSignIn()}
            className="inline-flex items-center gap-2.5 px-4 py-2 rounded-[5px] bg-white hover:bg-[#F3F4F6] disabled:opacity-60 text-[#1F1F1F] font-medium text-[13px] shadow-sm border border-[#DADCE0] transition-colors cursor-pointer"
          >
            {isSigningIn ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#4285F4]" />
            ) : (
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
            )}
            <span>{isSigningIn ? 'Accesso in corso...' : 'Sign in with Google'}</span>
          </button>
        </div>

        {authNotice && (
          <div className="rounded-[5px] bg-[#2D1816] border border-[#7E312B] p-2.5 flex items-center justify-center gap-2 text-[11px] text-[#FCA5A5] max-w-md mx-auto">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{authNotice}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Connected Account Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#191714] border border-[#332E28] rounded-[6px] px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <HardDrive className="w-4 h-4 text-[#4FA872] shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[#F4ECE0] truncate">
              {user?.displayName || 'Account Google Drive'}
            </div>
            <div className="text-[10px] text-[#968D80] truncate">{user?.email}</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={loadingList}
            onClick={() =>
              token && void fetchFiles(token, viewMode, currentFolder.id, searchQuery)
            }
            className="flex items-center gap-1 px-2 py-1 rounded-[4px] bg-[#2A2622] hover:bg-[#38332D] text-[#D6CEC2] text-[10px] font-medium"
            title="Aggiorna lista file"
          >
            <RefreshCw className={`w-3 h-3 ${loadingList ? 'animate-spin' : ''}`} />
            <span>Aggiorna</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex items-center gap-1 px-2 py-1 rounded-[4px] bg-[#2A2622] hover:bg-[#3D2421] text-[#D7CFC3] hover:text-[#FCA5A5] text-[10px] font-medium"
          >
            <LogOut className="w-3 h-3" />
            <span>Disconnetti</span>
          </button>
        </div>
      </div>

      {/* Filter Mode & Search Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center bg-[#161412] border border-[#332E28] rounded-[5px] p-0.5">
          <button
            type="button"
            onClick={() => {
              setViewMode('projects');
              setBreadcrumbs([{ id: null, name: 'Il mio Drive' }]);
            }}
            className={`px-2.5 py-1 rounded-[4px] text-[10px] font-semibold transition-colors ${
              viewMode === 'projects'
                ? 'bg-[#C97324] text-[#FFF9F2]'
                : 'text-[#9A9082] hover:text-[#FFF8EE]'
            }`}
          >
            Progetti DAW
          </button>
          <button
            type="button"
            onClick={() => setViewMode('folders')}
            className={`px-2.5 py-1 rounded-[4px] text-[10px] font-semibold transition-colors ${
              viewMode === 'folders'
                ? 'bg-[#C97324] text-[#FFF9F2]'
                : 'text-[#9A9082] hover:text-[#FFF8EE]'
            }`}
          >
            Sfoglia Cartelle
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (token) void fetchFiles(token, viewMode, currentFolder.id, searchQuery);
          }}
          className="flex-1 flex items-center gap-1.5 min-w-[180px]"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#847B6F] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca .flp, .logicx, .zip, .mid..."
              className="w-full pl-8 pr-2.5 py-1.5 bg-[#161412] border border-[#38332D] rounded-[5px] text-[11px] text-[#F4ECE0] placeholder:text-[#787064] focus:outline-none focus:border-[#E89A42]"
            />
          </div>
          <button
            type="submit"
            disabled={loadingList}
            className="px-2.5 py-1.5 bg-[#2B2723] hover:bg-[#38332D] border border-[#453E36] rounded-[5px] text-[10px] font-semibold text-[#EFEAE2]"
          >
            Cerca
          </button>
        </form>
      </div>

      {/* Breadcrumbs when browsing folders */}
      {viewMode === 'folders' && (
        <div className="flex items-center gap-1 text-[10px] text-[#9A9082] flex-wrap px-0.5">
          {breadcrumbs.map((bc, idx) => (
            <React.Fragment key={`${bc.id ?? 'root'}_${idx}`}>
              {idx > 0 && <ChevronRight className="w-3 h-3 text-[#6E655A]" />}
              <button
                type="button"
                onClick={() => setBreadcrumbs((prev) => prev.slice(0, idx + 1))}
                className={`hover:text-[#FFF8EE] transition-colors ${
                  idx === breadcrumbs.length - 1 ? 'text-[#F4ECE0] font-semibold' : ''
                }`}
              >
                {bc.name}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Progress / Error banners */}
      {downloadProgress && (
        <div className="rounded-[5px] bg-[#292118] border border-[#8A511D] px-3 py-2 flex items-center gap-2 text-[11px] text-[#F5D2A6]">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[#E89A42]" />
          <span>{downloadProgress}</span>
        </div>
      )}

      {listError && (
        <div className="rounded-[5px] bg-[#2D1816] border border-[#7E312B] p-2.5 flex items-start justify-between gap-2 text-[11px] text-[#FCA5A5]">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{listError}</span>
          </div>
          <button
            type="button"
            onClick={() =>
              token && void fetchFiles(token, viewMode, currentFolder.id, searchQuery)
            }
            className="px-2 py-0.5 rounded bg-[#4A201D] hover:bg-[#5E2824] text-[#FECACA] text-[10px] shrink-0"
          >
            Riprova
          </button>
        </div>
      )}

      {/* Live File List */}
      <div className="rounded-[6px] border border-[#332E28] bg-[#161412] max-h-[260px] overflow-y-auto divide-y divide-[#25221E]">
        {loadingList ? (
          <div className="p-3 space-y-2">
            {[0, 1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-9 rounded-[4px] bg-[#201D1A] flex items-center px-3 justify-between"
              >
                <div className="h-2.5 w-40 bg-[#2E2A25] rounded" />
                <div className="h-2.5 w-16 bg-[#2E2A25] rounded" />
              </div>
            ))}
          </div>
        ) : files.length === 0 ? (
          <div className="p-6 text-center space-y-1.5">
            <div className="text-[12px] font-medium text-[#D6CEC2]">
              {viewMode === 'projects'
                ? 'Nessun progetto (.flp, .logicx, .zip, .mid) trovato in Drive'
                : 'Cartella vuota'}
            </div>
            <p className="text-[10px] text-[#8A8074]">
              {viewMode === 'projects'
                ? 'Prova a passare a "Sfoglia Cartelle" o cerca il nome del file nella barra qui sopra.'
                : 'Nessun file corrispondente in questa cartella.'}
            </p>
          </div>
        ) : (
          files.map((item) => {
            const folder = isDriveFolder(item);
            const logicBundle = isLogicPackageFolder(item);
            const importable = isImportableProjectFile(item);
            const isBusy = downloadingId === item.id || importingProject;

            return (
              <div
                key={item.id}
                className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#221F1B] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (folder && !logicBundle) {
                      handleOpenFolder(item);
                    } else if (importable && !isBusy) {
                      void handleImportDriveItem(item);
                    }
                  }}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                >
                  {logicBundle ? (
                    <FolderOpen className="w-4 h-4 text-[#DCA832] shrink-0" />
                  ) : folder ? (
                    <Folder className="w-4 h-4 text-[#CCA045] shrink-0" />
                  ) : (
                    <FileCode2
                      className={`w-4 h-4 shrink-0 ${
                        /\.flp$/i.test(item.name)
                          ? 'text-[#E89A42]'
                          : /\.(mid|midi)$/i.test(item.name)
                          ? 'text-[#4FA872]'
                          : 'text-[#D6CEC2]'
                      }`}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#F4ECE0] truncate">
                      {item.name}
                    </div>
                    <div className="text-[9px] text-[#8A8074] flex items-center gap-2">
                      <span>
                        {logicBundle
                          ? 'Pacchetto Logic Pro'
                          : folder
                          ? 'Cartella'
                          : formatFileSize(item.size) || 'File'}
                      </span>
                      {item.modifiedTime && <span>· {formatModifiedDate(item.modifiedTime)}</span>}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {folder && !logicBundle && (
                    <button
                      type="button"
                      onClick={() => handleOpenFolder(item)}
                      className="px-2 py-1 rounded-[4px] bg-[#292520] hover:bg-[#38332D] text-[#D6CEC2] text-[10px] font-medium"
                    >
                      Apri
                    </button>
                  )}
                  {importable && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleImportDriveItem(item)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#C97324] hover:bg-[#DC8230] disabled:opacity-50 text-[#FFF9F2] text-[10px] font-semibold"
                    >
                      {downloadingId === item.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>Importa</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
