import React, { useRef, useState } from 'react';
import {
  X,
  Download,
  Upload,
  FileAudio,
  Music2,
  Plus,
  Keyboard,
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  FileCode2,
} from 'lucide-react';
import type { Pattern, ProjectData, TransportMode } from '../types/daw';
import { DEMO_PROJECTS } from '../data/presets';
import { audioEngine } from '../audio/audioEngine';
import { encodeProjectToMidi } from '../audio/midiExporter';
import { importExternalProjectFiles, type ImportReport } from '../audio/projectImporters';
import { validateProjectJson } from '../utils/storage';
import { GoogleDriveBrowser } from './GoogleDriveBrowser';

export type ProjectModalTab = 'import' | 'drive' | 'project' | 'export' | 'shortcuts';

interface ProjectModalProps {
  open: boolean;
  tab: ProjectModalTab;
  project: ProjectData;
  activePattern: Pattern;
  onTabChange: (tab: ProjectModalTab) => void;
  onClose: () => void;
  onRenameProject: (name: string) => void;
  onLoadProject: (proj: ProjectData) => void;
  onNewProject: () => void;
}

const FORMAT_LABELS: Record<ImportReport['format'], string> = {
  flp: 'FL Studio (.flp)',
  logic: 'Logic Pro (.logicx)',
  midi: 'Standard MIDI (.mid)',
  slag: 'SlagStudio (.slag.json)',
};

export const ProjectModal: React.FC<ProjectModalProps> = ({
  open,
  tab,
  project,
  activePattern,
  onTabChange,
  onClose,
  onRenameProject,
  onLoadProject,
  onNewProject,
}) => {
  const [exportMode, setExportMode] = useState<TransportMode>('song');
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importReport, setImportReport] = useState<ImportReport | null>(null);
  const [importing, setImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const jsonFileRef = useRef<HTMLInputElement | null>(null);
  const multiFileRef = useRef<HTMLInputElement | null>(null);
  const logicFolderRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const readEntryRecursive = async (entry: FileSystemEntry, prefix = ''): Promise<File[]> => {
    if (entry.isFile) {
      return new Promise<File[]>((resolve) => {
        (entry as FileSystemFileEntry).file(
          (file) => {
            const rel = prefix ? `${prefix}/${file.name}` : file.name;
            try {
              Object.defineProperty(file, 'webkitRelativePath', {
                value: rel,
                configurable: true,
              });
            } catch {
              // ignore readonly fallback
            }
            resolve([file]);
          },
          () => resolve([])
        );
      });
    }
    if (entry.isDirectory) {
      const dirReader = (entry as FileSystemDirectoryEntry).createReader();
      const allEntries: FileSystemEntry[] = [];
      const readBatch = (): Promise<void> =>
        new Promise((resolve) => {
          dirReader.readEntries(
            (batch) => {
              if (batch.length === 0) {
                resolve();
              } else {
                allEntries.push(...batch);
                void readBatch().then(resolve);
              }
            },
            () => resolve()
          );
        });
      await readBatch();
      const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
      const nested = await Promise.all(allEntries.map((child) => readEntryRecursive(child, nextPrefix)));
      return nested.flat();
    }
    return [];
  };

  const handleDropTransfer = async (dt: DataTransfer) => {
    const items = dt.items ? Array.from(dt.items) : [];
    const entries: FileSystemEntry[] = [];
    for (const item of items) {
      const withEntry = item as DataTransferItem & {
        webkitGetAsEntry?: () => FileSystemEntry | null;
      };
      const entry = withEntry.webkitGetAsEntry?.();
      if (entry) entries.push(entry);
    }

    if (entries.length > 0) {
      setImporting(true);
      try {
        const collected = (await Promise.all(entries.map((ent) => readEntryRecursive(ent)))).flat();
        if (collected.length > 0) {
          await handleImportFiles(collected);
          return;
        }
      } catch {
        // fall through to dt.files
      } finally {
        setImporting(false);
      }
    }

    const fallbackFiles = dt.files ? Array.from(dt.files) : [];
    await handleImportFiles(fallbackFiles);
  };

  const handleImportFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    try {
      setImporting(true);
      setImportError(null);
      setImportReport(null);
      const res = await importExternalProjectFiles(files);
      onLoadProject(res.project);
      setImportReport(res.report);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Errore durante la lettura del progetto.'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleExportWav = async () => {
    try {
      setExporting(true);
      setProgress(5);
      setStatusMsg('Rendering audio stereo 44.1 kHz / 16-bit in corso...');
      const blob = await audioEngine.exportToWav(project, exportMode, activePattern.id, (p) =>
        setProgress(p)
      );
      const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      downloadBlob(blob, `${safeName}_${exportMode}.wav`);
      setStatusMsg('File WAV esportato con successo.');
    } catch {
      setStatusMsg('Errore durante il rendering WAV.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportMidi = (onlyPattern: boolean) => {
    const midiBytes = encodeProjectToMidi(project, onlyPattern ? activePattern : undefined);
    const blob = new Blob([midiBytes], { type: 'audio/midi' });
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    downloadBlob(blob, `${safeName}_${onlyPattern ? 'pattern' : 'song'}.mid`);
    setStatusMsg('File MIDI (.mid) pronto per Logic Pro e FL Studio.');
  };

  const handleExportJson = () => {
    const json = JSON.stringify(project, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    downloadBlob(blob, `${safeName}.slag.json`);
    setStatusMsg('Progetto SlagStudio (.slag.json) salvato.');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = validateProjectJson(JSON.parse(text));
      if (!parsed) {
        setStatusMsg('File JSON non valido o incompatibile.');
        return;
      }
      onLoadProject(parsed);
      setStatusMsg(`Progetto "${parsed.name}" caricato.`);
      onClose();
    } catch {
      setStatusMsg('Impossibile leggere il file selezionato.');
    }
  };

  const folderInputAttrs = {
    webkitdirectory: '',
    directory: '',
  } as React.InputHTMLAttributes<HTMLInputElement>;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !exporting && !importing) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Gestione Progetto SlagStudio"
        className="w-full max-w-2xl bg-[#1F1D1A] border border-[#3E3830] rounded-[8px] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        {/* SlagStudio Dialog Header */}
        <div className="lp-control-bar h-10 px-3.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0 overflow-x-auto">
            <span className="font-display text-[13px] font-bold tracking-tight text-[#F5EFE6] whitespace-nowrap">
              SlagStudio
            </span>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'import', label: 'Importa FL / Logic' },
                  { id: 'drive', label: 'Google Drive' },
                  { id: 'project', label: 'Progetto' },
                  { id: 'export', label: 'Esporta WAV / MIDI' },
                  { id: 'shortcuts', label: 'Scorciatoie' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setStatusMsg(null);
                    setImportError(null);
                    onTabChange(t.id);
                  }}
                  className={`px-2.5 py-1 text-[10px] font-semibold rounded-[4px] transition-colors whitespace-nowrap ${
                    tab === t.id
                      ? 'bg-[#C97324] text-[#FFF9F2]'
                      : 'text-[#A89F92] hover:text-[#FFF8EE] hover:bg-[#302C27]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra"
            className="text-[#9A9082] hover:text-[#FFF8EE] p-1 rounded-[4px] hover:bg-[#322E29] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-[12px]">
          {/* IMPORT TAB: FL Studio (.flp) + Logic Pro (.logicx / MetaData.plist) + MIDI (.mid) + ZIP */}
          {tab === 'import' && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  void handleDropTransfer(e.dataTransfer);
                }}
                className={`rounded-[7px] border-2 border-dashed p-5 text-center transition-colors ${
                  dragActive
                    ? 'border-[#E89A42] bg-[#C97324]/15'
                    : 'border-[#3D3730] bg-[#171513]'
                }`}
              >
                <Upload className="w-7 h-7 text-[#E89A42] mx-auto mb-2" />
                <div className="font-display text-[14px] font-semibold text-[#F4ECE0]">
                  Trascina qui un progetto FL Studio, Logic Pro, ZIP o MIDI
                </div>
                <p className="text-[11px] text-[#9A9082] mt-1 max-w-md mx-auto">
                  Supporta file binari <span className="text-[#EFEAE2] font-mono">.flp</span> e{' '}
                  <span className="text-[#EFEAE2] font-mono">.zip</span> (FL Studio), cartelle{' '}
                  <span className="text-[#EFEAE2] font-mono">.logicx</span>,{' '}
                  <span className="text-[#EFEAE2] font-mono">MetaData.plist</span> (XML &amp;
                  binario) e <span className="text-[#EFEAE2] font-mono">ProjectData</span> (Logic
                  Pro), <span className="text-[#EFEAE2] font-mono">.mid</span> e{' '}
                  <span className="text-[#EFEAE2] font-mono">.slag.json</span>.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => multiFileRef.current?.click()}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-[#C97324] hover:bg-[#DC8230] disabled:opacity-50 text-[#FFF9F2] font-semibold text-[11px] rounded-[5px] transition-colors"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                    <span>
                      {importing ? 'Analisi in corso...' : 'Seleziona File (.flp / .zip / .mid / .plist)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => logicFolderRef.current?.click()}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-[#2B2723] hover:bg-[#38332D] border border-[#453E36] disabled:opacity-50 text-[#F4ECE0] font-semibold text-[11px] rounded-[5px] transition-colors"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#4FA872]" />
                    <span>Seleziona Cartella .logicx (Logic Pro)</span>
                  </button>
                </div>

                <input
                  ref={multiFileRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files ? Array.from(e.target.files) : [];
                    e.target.value = '';
                    if (picked.length > 0) void handleImportFiles(picked);
                  }}
                />
                <input
                  ref={logicFolderRef}
                  type="file"
                  multiple
                  {...folderInputAttrs}
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files ? Array.from(e.target.files) : [];
                    e.target.value = '';
                    if (picked.length > 0) void handleImportFiles(picked);
                  }}
                />
              </div>

              {/* Import Result Report */}
              {importReport && (
                <div className="rounded-[6px] bg-[#16221B] border border-[#2F6847] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[#7CE0A6] font-semibold text-[12px]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Importato: {importReport.projectName} ({FORMAT_LABELS[importReport.format]})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-2.5 py-1 bg-[#2E7E4E] hover:bg-[#38945D] text-[#F6FFF8] text-[10px] font-semibold rounded-[4px] shrink-0"
                    >
                      Apri nelle Tracce
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center bg-[#111A15] rounded-[4px] p-2 font-mono text-[10px]">
                    <div>
                      <div className="text-[#82AD94]">BPM</div>
                      <div className="text-[#EBF9F0] font-semibold">{importReport.bpm}</div>
                    </div>
                    <div>
                      <div className="text-[#82AD94]">Tracce</div>
                      <div className="text-[#EBF9F0] font-semibold">{importReport.channelCount}</div>
                    </div>
                    <div>
                      <div className="text-[#82AD94]">Regioni</div>
                      <div className="text-[#EBF9F0] font-semibold">{importReport.patternCount}</div>
                    </div>
                    <div>
                      <div className="text-[#82AD94]">Note / Step</div>
                      <div className="text-[#EBF9F0] font-semibold">{importReport.noteCount}</div>
                    </div>
                  </div>
                  {importReport.tracks && importReport.tracks.length > 0 && (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-[#254A34] pt-2 text-[10px] font-mono">
                      {importReport.tracks.slice(0, 10).map((tr, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between gap-2 text-[#B8E6CA] py-0.5 border-b border-[#1E3A2A]/60"
                        >
                          <span className="truncate">{tr.name}</span>
                          <span className="text-[#7FA891] shrink-0">
                            {tr.noteCount > 0
                              ? `${tr.noteCount} note`
                              : tr.stepCount > 0
                              ? `${tr.stepCount} step`
                              : 'vuota'}
                          </span>
                        </div>
                      ))}
                      {importReport.tracks.length > 10 && (
                        <div className="text-[#7FA891] pt-0.5">
                          +{importReport.tracks.length - 10} altre tracce
                        </div>
                      )}
                    </div>
                  )}
                  <ul className="space-y-1 text-[11px] text-[#B8E6CD]">
                    {importReport.notes.map((line, i) => (
                      <li key={i}>• {line}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Import Error */}
              {importError && (
                <div className="rounded-[6px] bg-[#2D1816] border border-[#7E312B] p-3 flex items-start gap-2 text-[11px] text-[#FCA5A5]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{importError}</span>
                </div>
              )}

              {/* Compatibility Matrix */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                <div className="bg-[#191714] border border-[#302B25] rounded-[6px] p-3 space-y-1">
                  <div className="font-semibold text-[#E89A42]">FL Studio (.flp / .zip)</div>
                  <p className="text-[#9A9082] text-[10px] leading-relaxed">
                    Decodifica BPM, titolo, nomi sample/plugin, Step Sequencer, note Piano Roll
                    multi-battuta e clip Playlist.
                  </p>
                </div>
                <div className="bg-[#191714] border border-[#302B25] rounded-[6px] p-3 space-y-1">
                  <div className="font-semibold text-[#DCA832]">Logic Pro (.logicx / .zip)</div>
                  <p className="text-[#9A9082] text-[10px] leading-relaxed">
                    Legge <span className="font-mono text-[#D6CEC2]">MetaData.plist</span> (XML e
                    binario bplist00), BPM, tonalità, tracce e{' '}
                    <span className="font-mono text-[#D6CEC2]">.mid</span> inclusi.
                  </p>
                </div>
                <div className="bg-[#191714] border border-[#302B25] rounded-[6px] p-3 space-y-1">
                  <div className="font-semibold text-[#4FA872]">MIDI Multitraccia (.mid)</div>
                  <p className="text-[#9A9082] text-[10px] leading-relaxed">
                    Importa fino a 24 tracce, tempo, batteria canale 10 e melodie esportate da
                    Logic Pro o FL Studio.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* GOOGLE DRIVE TAB */}
          {tab === 'drive' && (
            <div className="space-y-4">
              <GoogleDriveBrowser
                importingProject={importing}
                onFilesReady={async (picked) => {
                  await handleImportFiles(picked);
                }}
              />

              {importReport && (
                <div className="rounded-[6px] bg-[#16221B] border border-[#2F6847] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[#7CE0A6] font-semibold text-[12px]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Importato da Drive: {importReport.projectName} ({FORMAT_LABELS[importReport.format]})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-2.5 py-1 bg-[#2E7E4E] hover:bg-[#38945D] text-[#F6FFF8] text-[10px] font-semibold rounded-[4px] shrink-0"
                    >
                      Apri nelle Tracce
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center bg-[#111A15] rounded-[4px] p-2 font-mono text-[10px]">
                    <div>
                      <div className="text-[#82AD94]">BPM</div>
                      <div className="text-[#EBF9F0] font-semibold">{importReport.bpm}</div>
                    </div>
                    <div>
                      <div className="text-[#82AD94]">Tracce</div>
                      <div className="text-[#EBF9F0] font-semibold">{importReport.channelCount}</div>
                    </div>
                    <div>
                      <div className="text-[#82AD94]">Regioni</div>
                      <div className="text-[#EBF9F0] font-semibold">{importReport.patternCount}</div>
                    </div>
                    <div>
                      <div className="text-[#82AD94]">Note / Step</div>
                      <div className="text-[#EBF9F0] font-semibold">{importReport.noteCount}</div>
                    </div>
                  </div>
                  <ul className="space-y-1 text-[11px] text-[#B8E6CD]">
                    {importReport.notes.map((line, i) => (
                      <li key={i}>• {line}</li>
                    ))}
                  </ul>
                </div>
              )}

              {importError && (
                <div className="rounded-[6px] bg-[#2D1816] border border-[#7E312B] p-3 flex items-start gap-2 text-[11px] text-[#FCA5A5]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{importError}</span>
                </div>
              )}
            </div>
          )}

          {/* PROJECT TAB */}
          {tab === 'project' && (
            <>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-[#D6CEC2]" htmlFor="proj-name">
                  Nome sessione
                </label>
                <input
                  id="proj-name"
                  type="text"
                  value={project.name}
                  onChange={(e) => onRenameProject(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[#161412] border border-[#3B352E] rounded-[5px] text-[#F4ECE0] focus:outline-none focus:border-[#E89A42]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onNewProject();
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2B2723] hover:bg-[#38332D] border border-[#141210] rounded-[5px] text-[#EFEAE2] font-semibold text-[11px]"
                >
                  <Plus className="w-3.5 h-3.5 text-[#4FA872]" />
                  <span>Nuova sessione vuota</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2B2723] hover:bg-[#38332D] border border-[#141210] rounded-[5px] text-[#EFEAE2] font-semibold text-[11px]"
                >
                  <Download className="w-3.5 h-3.5 text-[#E89A42]" />
                  <span>Salva .slag.json</span>
                </button>
                <button
                  type="button"
                  onClick={() => jsonFileRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2B2723] hover:bg-[#38332D] border border-[#141210] rounded-[5px] text-[#EFEAE2] font-semibold text-[11px]"
                >
                  <Upload className="w-3.5 h-3.5 text-[#DCA832]" />
                  <span>Apri .slag.json</span>
                </button>
                <input
                  ref={jsonFileRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void handleImportJson(file);
                  }}
                />
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#342F29]">
                <div className="text-[11px] font-semibold text-[#D6CEC2]">
                  Sessioni demo incluse
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DEMO_PROJECTS.map((demo) => (
                    <button
                      key={demo.id}
                      type="button"
                      onClick={() => {
                        onLoadProject(demo);
                        onClose();
                      }}
                      className={`p-2.5 border rounded-[5px] text-left transition-colors ${
                        project.id === demo.id
                          ? 'bg-[#2E261E] border-[#C97324]'
                          : 'bg-[#191714] hover:bg-[#27231F] border-[#332E28]'
                      }`}
                    >
                      <div className="font-semibold text-[#F4ECE0] truncate">{demo.name}</div>
                      <div className="text-[10px] font-mono tabular-nums text-[#968D80] mt-0.5">
                        {demo.bpm} BPM · {demo.channels.length} tracce
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* EXPORT TAB */}
          {tab === 'export' && (
            <div className="space-y-4">
              <div className="bg-[#191714] border border-[#302B25] rounded-[6px] p-3.5 space-y-3">
                <div className="flex items-center gap-2 text-[#F4ECE0] font-semibold">
                  <FileAudio className="w-4 h-4 text-[#E89A42]" />
                  <span>Bounce Audio WAV (44.1 kHz / 16-bit Stereo)</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExportMode('pattern')}
                    className={`px-3 py-1 rounded-[4px] text-[11px] font-semibold border ${
                      exportMode === 'pattern'
                        ? 'bg-[#C97324] border-[#F0A955] text-[#FFF9F2]'
                        : 'bg-[#25221E] border-[#141210] text-[#A69D90]'
                    }`}
                  >
                    Solo Regione corrente
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportMode('song')}
                    className={`px-3 py-1 rounded-[4px] text-[11px] font-semibold border ${
                      exportMode === 'song'
                        ? 'bg-[#2E7E4E] border-[#4FA872] text-[#F6FFF8]'
                        : 'bg-[#25221E] border-[#141210] text-[#A69D90]'
                    }`}
                  >
                    Intero Arrangiamento (Ciclo)
                  </button>
                </div>

                {exporting && (
                  <div className="w-full h-2 bg-[#12100E] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#4FA872] transition-all duration-200"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                )}

                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExportWav()}
                  className="px-4 py-1.5 bg-[#C97324] hover:bg-[#DC8230] disabled:opacity-50 text-[#FFF9F2] font-semibold rounded-[5px] text-[11px]"
                >
                  {exporting ? 'Bounce in corso...' : 'Bounce & Scarica WAV'}
                </button>
              </div>

              <div className="bg-[#191714] border border-[#302B25] rounded-[6px] p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-[#F4ECE0] font-semibold">
                  <Music2 className="w-4 h-4 text-[#4FA872]" />
                  <span>Esporta MIDI Standard (.mid) per Logic Pro e FL Studio</span>
                </div>
                <p className="text-[11px] text-[#9A9082]">
                  Esporta in formato SMF 1 multitraccia da importare direttamente in Logic Pro o FL
                  Studio.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportMidi(true)}
                    className="px-3 py-1.5 bg-[#292520] hover:bg-[#36312A] border border-[#453E36] rounded-[5px] text-[11px] font-semibold text-[#F5D8B2]"
                  >
                    Esporta Regione (.mid)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportMidi(false)}
                    className="px-3 py-1.5 bg-[#292520] hover:bg-[#36312A] border border-[#453E36] rounded-[5px] text-[11px] font-semibold text-[#B9E9CA]"
                  >
                    Esporta Intera Song (.mid)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SHORTCUTS TAB */}
          {tab === 'shortcuts' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-[#F4ECE0] font-semibold">
                <Keyboard className="w-4 h-4 text-[#E89A42]" />
                <span>Scorciatoie da tastiera SlagStudio</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                {[
                  ['Spazio', 'Play / Pausa'],
                  ['Y', 'Mostra / Nascondi Libreria Patch'],
                  ['I', 'Mostra / Nascondi Inspector'],
                  ['E', 'Apri / Chiudi Piano Roll'],
                  ['D', 'Apri / Chiudi Step Sequencer'],
                  ['X', 'Apri / Chiudi Mixer'],
                  ['B', 'Apri / Chiudi Smart Controls'],
                  ['C', 'Attiva / Disattiva Ciclo (Loop)'],
                  ['K', 'Attiva / Disattiva Metronomo'],
                  ['Ctrl / Cmd + Z / Y', 'Annulla / Ripeti'],
                  ['Tasto destro', 'Elimina nota o regione'],
                  ['A – L / W – P', 'Suona (con Tastiera PC ON)'],
                ].map(([k, desc]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between px-2.5 py-1.5 bg-[#191714] border border-[#302B25] rounded-[4px]"
                  >
                    <span className="font-mono text-[#E89A42] font-semibold">{k}</span>
                    <span className="text-[#D6CEC2]">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {statusMsg && (
            <div className="px-3 py-2 bg-[#16221B] border border-[#2F6847] rounded-[5px] text-[11px] text-[#9BE8BA]">
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
