import React, { useRef, useState } from 'react';
import { X, Download, Upload, FileAudio, Music2, Plus, Keyboard } from 'lucide-react';
import type { Pattern, ProjectData, TransportMode } from '../types/daw';
import { DEMO_PROJECTS } from '../data/presets';
import { audioEngine } from '../audio/audioEngine';
import { encodeProjectToMidi } from '../audio/midiExporter';
import { validateProjectJson } from '../utils/storage';

interface ProjectModalProps {
  open: boolean;
  tab: 'project' | 'export' | 'shortcuts';
  project: ProjectData;
  activePattern: Pattern;
  onTabChange: (tab: 'project' | 'export' | 'shortcuts') => void;
  onClose: () => void;
  onRenameProject: (name: string) => void;
  onLoadProject: (proj: ProjectData) => void;
  onNewProject: () => void;
}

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
  const fileRef = useRef<HTMLInputElement | null>(null);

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
    setStatusMsg('File MIDI (.mid) pronto per essere importato in FL Studio.');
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

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Gestione Progetto SlagStudio"
        className="w-full max-w-xl bg-[#2A3238] border border-[#191F24] rounded-[3px] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="fl-window-header h-9 px-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-[12px] font-bold text-[#FF9C38]">SlagStudio</span>
            <div className="flex items-center gap-1">
              {(
                [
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
                    onTabChange(t.id);
                  }}
                  className={`px-2.5 py-1 text-[10px] font-semibold rounded-[2px] transition-colors ${
                    tab === t.id
                      ? 'bg-[#262E34] text-white border border-[#586570]'
                      : 'text-[#A2B0BA] hover:text-white'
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
            className="text-[#9AA8B4] hover:text-white p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-[12px]">
          {tab === 'project' && (
            <>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-[#CBD5DC]" htmlFor="proj-name">
                  Nome progetto
                </label>
                <input
                  id="proj-name"
                  type="text"
                  value={project.name}
                  onChange={(e) => onRenameProject(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[#1F262B] border border-[#3C464F] rounded-[2px] text-[#E6EEF4] focus:outline-none focus:border-[#FF9C38]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onNewProject();
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#3B4650] hover:bg-[#495661] border border-[#1E2429] rounded-[2px] text-[#E5EBF0] font-semibold text-[11px]"
                >
                  <Plus className="w-3.5 h-3.5 text-[#FF9C38]" />
                  <span>Nuovo vuoto</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#3B4650] hover:bg-[#495661] border border-[#1E2429] rounded-[2px] text-[#E5EBF0] font-semibold text-[11px]"
                >
                  <Download className="w-3.5 h-3.5 text-[#72E07E]" />
                  <span>Salva .slag.json</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#3B4650] hover:bg-[#495661] border border-[#1E2429] rounded-[2px] text-[#E5EBF0] font-semibold text-[11px]"
                >
                  <Upload className="w-3.5 h-3.5 text-[#95C5EB]" />
                  <span>Apri .slag.json</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleImportJson(file);
                    e.target.value = '';
                  }}
                />
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#3A444D]">
                <div className="text-[11px] font-semibold text-[#CFD8DF]">
                  Progetti demo inclusi
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {DEMO_PROJECTS.map((demo) => (
                    <button
                      key={demo.id}
                      type="button"
                      onClick={() => {
                        onLoadProject(demo);
                        onClose();
                      }}
                      className="p-2.5 bg-[#343E46] hover:bg-[#404C56] border border-[#1E252A] rounded-[2px] text-left transition-colors"
                    >
                      <div className="font-semibold text-[#E8EEF2] truncate">{demo.name}</div>
                      <div className="text-[10px] font-mono tabular-nums text-[#9BAAB6] mt-0.5">
                        {demo.bpm} BPM · {demo.channels.length} ch
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'export' && (
            <div className="space-y-4">
              <div className="bg-[#343E46] border border-[#1E252A] rounded-[2px] p-3 space-y-3">
                <div className="flex items-center gap-2 text-[#E8EEF2] font-semibold">
                  <FileAudio className="w-4 h-4 text-[#FF9C38]" />
                  <span>Esportazione Audio WAV (44.1 kHz / 16-bit Stereo)</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExportMode('pattern')}
                    className={`px-3 py-1 rounded-[2px] text-[11px] font-semibold border ${
                      exportMode === 'pattern'
                        ? 'bg-[#FF9C38] border-[#FFD09B] text-[#1A1F24]'
                        : 'bg-[#262E34] border-[#1D2328] text-[#B2BFC9]'
                    }`}
                  >
                    Solo Pattern corrente
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportMode('song')}
                    className={`px-3 py-1 rounded-[2px] text-[11px] font-semibold border ${
                      exportMode === 'song'
                        ? 'bg-[#72E07E] border-[#B4F4BC] text-[#142216]'
                        : 'bg-[#262E34] border-[#1D2328] text-[#B2BFC9]'
                    }`}
                  >
                    Intera Song (Playlist)
                  </button>
                </div>

                {exporting && (
                  <div className="w-full h-2 bg-[#1D2429] rounded-[1px] overflow-hidden">
                    <div
                      className="h-full bg-[#72E07E] transition-all duration-200"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                )}

                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExportWav()}
                  className="px-4 py-1.5 bg-[#FF9C38] hover:bg-[#FFB05B] disabled:opacity-50 text-[#1A1F24] font-bold rounded-[2px] text-[11px]"
                >
                  {exporting ? 'Esportazione...' : 'Renderizza & Scarica WAV'}
                </button>
              </div>

              <div className="bg-[#343E46] border border-[#1E252A] rounded-[2px] p-3 space-y-2">
                <div className="flex items-center gap-2 text-[#E8EEF2] font-semibold">
                  <Music2 className="w-4 h-4 text-[#72E07E]" />
                  <span>Compatibilità MIDI Standard (.mid) per FL Studio</span>
                </div>
                <p className="text-[11px] text-[#A2B0BA]">
                  Esporta in formato SMF 1 da importare direttamente in FL Studio tramite
                  File → Import → MIDI file.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportMidi(true)}
                    className="px-3 py-1.5 bg-[#2A333A] hover:bg-[#3A4650] border border-[#56636E] rounded-[2px] text-[11px] font-semibold text-[#B4E3B7]"
                  >
                    Esporta Pattern (.mid)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportMidi(false)}
                    className="px-3 py-1.5 bg-[#2A333A] hover:bg-[#3A4650] border border-[#56636E] rounded-[2px] text-[11px] font-semibold text-[#B4E3B7]"
                  >
                    Esporta Song (.mid)
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'shortcuts' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[#E8EEF2] font-semibold mb-2">
                <Keyboard className="w-4 h-4 text-[#FF9C38]" />
                <span>Scorciatoie identiche a FL Studio</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                {[
                  ['Spazio', 'Play / Pausa'],
                  ['F5', 'Apri Playlist'],
                  ['F6', 'Apri Channel Rack'],
                  ['F7', 'Apri Piano Roll'],
                  ['F8', 'Apri Sintetizzatore'],
                  ['F9', 'Apri Mixer'],
                  ['Alt + F8', 'Mostra / Nascondi Browser'],
                  ['Ctrl + Z / Y', 'Annulla / Ripeti'],
                  ['Tasto destro', 'Elimina nota o clip'],
                  ['A – L / W – P', 'Suona tastiera MIDI'],
                ].map(([k, desc]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between px-2.5 py-1.5 bg-[#333D45] border border-[#1E252A] rounded-[2px]"
                  >
                    <span className="font-mono text-[#FF9C38] font-semibold">{k}</span>
                    <span className="text-[#CBD5DC]">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {statusMsg && (
            <div className="px-3 py-2 bg-[#232D26] border border-[#3E6A47] rounded-[2px] text-[11px] text-[#A8EBB0]">
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
