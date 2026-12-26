import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Piano, LayoutGrid, Sliders, AudioWaveform, X } from 'lucide-react';
import type {
  Channel,
  DrumKind,
  MasterEffects,
  NoteEvent,
  ProjectData,
  ScaleType,
  SynthParams,
  TransportMode,
  ViewMode,
} from './types/daw';
import {
  CHANNEL_COLORS,
  CHORD_PROGRESSIONS,
  DEFAULT_FX,
  DEMO_PROJECTS,
  SYNTH_PRESETS,
  createEmptyProject,
} from './data/presets';
import { audioEngine } from './audio/audioEngine';
import { buildChordNotes, quantizeStep } from './audio/musicTheory';
import {
  addNotesToPattern,
  cloneProject,
  createEmptyPatternChannel,
  duplicatePattern,
  loadProjectFromStorage,
  removeNoteFromPattern,
  resizePatternSteps,
  saveProjectToStorage,
  setStepVelocityInProject,
  toggleStepInProject,
  updateNoteInPattern,
} from './utils/storage';
import { TopBar } from './components/TopBar';
import { LibrarySidebar } from './components/LibrarySidebar';
import { TrackInspector } from './components/TrackInspector';
import { PlaylistView } from './components/PlaylistView';
import { PianoRoll } from './components/PianoRoll';
import { ChannelRack } from './components/ChannelRack';
import { MixerView } from './components/MixerView';
import { SynthView } from './components/SynthView';
import { BottomDock } from './components/BottomDock';
import { ProjectModal, type ProjectModalTab } from './components/ProjectModal';

const KEY_TO_MIDI_OFFSET: Record<string, number> = {
  a: 0, // C
  w: 1, // C#
  s: 2, // D
  e: 3, // D#
  d: 4, // E
  f: 5, // F
  t: 6, // F#
  g: 7, // G
  y: 8, // G#
  h: 9, // A
  u: 10, // A#
  j: 11, // B
  k: 12, // C5
  o: 13,
  l: 14,
};

type BottomEditor = Exclude<ViewMode, 'playlist'>;

export default function App() {
  const [project, setProject] = useState<ProjectData>(() => {
    return loadProjectFromStorage() ?? cloneProject(DEMO_PROJECTS[0]);
  });
  const [history, setHistory] = useState<ProjectData[]>([]);
  const [future, setFuture] = useState<ProjectData[]>([]);

  // Authentic Logic Pro 4-pane workspace toggles
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [bottomOpen, setBottomOpen] = useState(true);
  const [bottomEditor, setBottomEditor] = useState<BottomEditor>('pianoroll');
  const [musicalTyping, setMusicalTyping] = useState(false);

  const [activePatternId, setActivePatternId] = useState<string>(
    () => project.patterns[0]?.id ?? 'pat_1'
  );
  const [selectedChannelId, setSelectedChannelId] = useState<string>(() => {
    const rhodes = project.channels.find((c) => c.id === 'ch_rhodes');
    const arp = project.channels.find((c) => c.id === 'ch_arp');
    const firstSynth = project.channels.find((c) => c.type === 'synth');
    return rhodes?.id ?? arp?.id ?? firstSynth?.id ?? project.channels[0]?.id ?? 'ch_kick';
  });

  const [cycleEnabled, setCycleEnabled] = useState(true);
  const [transportMode] = useState<TransportMode>('song');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [metronome, setMetronome] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [currentBar, setCurrentBar] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<ProjectModalTab>('import');

  const projectRef = useRef(project);
  projectRef.current = project;

  const activePattern = useMemo(
    () => project.patterns.find((p) => p.id === activePatternId) ?? project.patterns[0],
    [project.patterns, activePatternId]
  );

  const selectedChannel = useMemo(
    () => project.channels.find((c) => c.id === selectedChannelId) ?? project.channels[0],
    [project.channels, selectedChannelId]
  );

  // Autosave to localStorage
  useEffect(() => {
    saveProjectToStorage(project);
  }, [project]);

  // Sync live changes to Web Audio engine
  useEffect(() => {
    audioEngine.updateProject(project, activePattern.id, transportMode, metronome, cycleEnabled);
  }, [project, activePattern.id, transportMode, metronome, cycleEnabled]);

  const commitProject = useCallback((updater: (prev: ProjectData) => ProjectData) => {
    setProject((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-29), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setFuture((f) => [projectRef.current, ...f.slice(0, 29)]);
      setProject(previous);
      return h.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory((h) => [...h.slice(-29), projectRef.current]);
      setProject(next);
      return f.slice(1);
    });
  }, []);

  const handleSelectBottomEditor = useCallback((view: ViewMode) => {
    if (view === 'playlist') return;
    setBottomEditor((prev) => {
      if (prev === view) {
        setBottomOpen((open) => !open);
        return prev;
      }
      setBottomOpen(true);
      return view;
    });
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      audioEngine.stop();
      setIsPlaying(false);
    } else {
      audioEngine.ensureContext();
      setIsPlaying(true);
      audioEngine.start(
        projectRef.current,
        activePattern.id,
        transportMode,
        metronome,
        transportMode === 'song' ? Math.floor(currentBar * 16) : currentStep,
        (step, bar) => {
          setCurrentStep(step);
          setCurrentBar(bar);
        },
        cycleEnabled
      );
    }
  }, [isPlaying, activePattern.id, transportMode, metronome, currentBar, currentStep, cycleEnabled]);

  const handleStop = useCallback(() => {
    audioEngine.stop();
    setIsPlaying(false);
    setCurrentStep(0);
    setCurrentBar(project.loopStartBar);
  }, [project.loopStartBar]);

  const handleRewind = useCallback(() => {
    setCurrentStep(0);
    setCurrentBar(0);
    audioEngine.seek(0);
  }, []);

  // Logic Pro authentic keyboard shortcuts (Space, Y, I, E, D, X, B, C, K, Ctrl+Z/Y, Musical Typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setModalOpen(false);
        }
        return;
      }

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();

      if (musicalTyping) {
        if (!e.repeat) {
          const offset = KEY_TO_MIDI_OFFSET[key];
          if (offset !== undefined) {
            audioEngine.previewNote(selectedChannel, 60 + offset, 0.84, 0.36);
          }
        }
        return;
      }

      if (key === 'y') {
        e.preventDefault();
        setLibraryOpen((o) => !o);
      } else if (key === 'i') {
        e.preventDefault();
        setInspectorOpen((o) => !o);
      } else if (key === 'e') {
        e.preventDefault();
        handleSelectBottomEditor('pianoroll');
      } else if (key === 'd') {
        e.preventDefault();
        handleSelectBottomEditor('sequencer');
      } else if (key === 'x') {
        e.preventDefault();
        handleSelectBottomEditor('mixer');
      } else if (key === 'b') {
        e.preventDefault();
        handleSelectBottomEditor('synth');
      } else if (key === 'c') {
        e.preventDefault();
        setCycleEnabled((c) => !c);
      } else if (key === 'k') {
        e.preventDefault();
        setMetronome((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    modalOpen,
    handleTogglePlay,
    handleUndo,
    handleRedo,
    handleSelectBottomEditor,
    musicalTyping,
    selectedChannel,
  ]);

  const handleLoadProject = (nextProj: ProjectData) => {
    audioEngine.stop();
    setIsPlaying(false);
    setHistory([]);
    setFuture([]);
    const cloned = cloneProject(nextProj);
    setProject(cloned);

    // Focus the first pattern that actually contains notes or drum steps
    const richestPattern =
      cloned.patterns.find((p) =>
        Object.values(p.channels).some(
          (pc) => pc.notes.length > 0 || pc.steps.some((s) => s.active)
        )
      ) ?? cloned.patterns[0];

    setActivePatternId(richestPattern?.id ?? 'pat_1');

    // Focus the channel with the most notes (or active steps) in that pattern
    let bestChId: string | null = null;
    let bestNoteCount = 0;
    let bestStepCount = 0;
    if (richestPattern) {
      for (const ch of cloned.channels) {
        const pc = richestPattern.channels[ch.id];
        if (!pc) continue;
        if (pc.notes.length > bestNoteCount) {
          bestNoteCount = pc.notes.length;
          bestChId = ch.id;
        }
        const activeSteps = pc.steps.filter((s) => s.active).length;
        if (activeSteps > bestStepCount) {
          bestStepCount = activeSteps;
          if (bestNoteCount === 0) bestChId = ch.id;
        }
      }
    }

    const firstSynth = cloned.channels.find((c) => c.type === 'synth');
    setSelectedChannelId(bestChId ?? firstSynth?.id ?? cloned.channels[0]?.id ?? 'ch_kick');

    if (bestNoteCount > 0) {
      setBottomEditor('pianoroll');
      setBottomOpen(true);
    } else if (bestStepCount > 0) {
      setBottomEditor('sequencer');
      setBottomOpen(true);
    }

    setCurrentStep(0);
    setCurrentBar(0);
  };

  const handleAddPattern = () => {
    const nextIdx = project.patterns.length + 1;
    const newId = `pat_${Date.now()}`;
    const channelsMap: ProjectData['patterns'][number]['channels'] = {};
    for (const ch of project.channels) {
      channelsMap[ch.id] = createEmptyPatternChannel(16);
    }
    const newPat = {
      id: newId,
      name: `Regione ${nextIdx}`,
      color: CHANNEL_COLORS[(nextIdx - 1) % CHANNEL_COLORS.length],
      lengthSteps: 16,
      channels: channelsMap,
    };
    commitProject((prev) => ({
      ...prev,
      patterns: [...prev.patterns, newPat],
    }));
    setActivePatternId(newId);
  };

  const handleDuplicatePattern = (patId: string) => {
    const source = project.patterns.find((p) => p.id === patId);
    if (!source) return;
    const dup = duplicatePattern(source, project.patterns.length + 1);
    dup.color = CHANNEL_COLORS[project.patterns.length % CHANNEL_COLORS.length];
    commitProject((prev) => ({
      ...prev,
      patterns: [...prev.patterns, dup],
    }));
    setActivePatternId(dup.id);
  };

  const handleAddChannel = (
    type: 'drum' | 'synth',
    drumKind: DrumKind = 'kick',
    label?: string,
    color?: string,
    synthPreset?: SynthParams
  ) => {
    const id = `ch_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const nextColor = color ?? CHANNEL_COLORS[project.channels.length % CHANNEL_COLORS.length];
    const newCh: Channel =
      type === 'drum'
        ? {
            id,
            name: label ?? `Drum ${project.channels.length + 1}`,
            type: 'drum',
            drumKind,
            color: nextColor,
            volume: 0.85,
            pan: 0,
            muted: false,
            solo: false,
            synth: { ...SYNTH_PRESETS.drum_default },
            fx: { ...DEFAULT_FX },
          }
        : {
            id,
            name: label ?? synthPreset?.presetName ?? `SlagSynth ${project.channels.length + 1}`,
            type: 'synth',
            color: nextColor,
            volume: 0.62,
            pan: 0,
            muted: false,
            solo: false,
            synth: { ...(synthPreset ?? SYNTH_PRESETS.pluck_arp) },
            fx: { ...DEFAULT_FX },
          };

    commitProject((prev) => ({
      ...prev,
      channels: [...prev.channels, newCh],
      patterns: prev.patterns.map((pat) => ({
        ...pat,
        channels: {
          ...pat.channels,
          [id]: createEmptyPatternChannel(pat.lengthSteps),
        },
      })),
    }));
    setSelectedChannelId(id);
    audioEngine.previewNote(newCh, 60, 0.8);
  };

  const handleRemoveChannel = (channelId: string) => {
    if (project.channels.length <= 1) return;
    commitProject((prev) => ({
      ...prev,
      channels: prev.channels.filter((c) => c.id !== channelId),
      patterns: prev.patterns.map((pat) => {
        const next = { ...pat.channels };
        delete next[channelId];
        return { ...pat, channels: next };
      }),
    }));
    if (selectedChannelId === channelId) {
      const remaining = project.channels.find((c) => c.id !== channelId);
      if (remaining) setSelectedChannelId(remaining.id);
    }
  };

  const handleUpdateChannel = (id: string, patch: Partial<Channel>) => {
    setProject((prev) => ({
      ...prev,
      channels: prev.channels.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleUpdateChannelFx = (id: string, fxPatch: Partial<Channel['fx']>) => {
    setProject((prev) => ({
      ...prev,
      channels: prev.channels.map((c) =>
        c.id === id ? { ...c, fx: { ...c.fx, ...fxPatch } } : c
      ),
    }));
  };

  const handleUpdateSynth = (id: string, synthPatch: Partial<SynthParams>) => {
    setProject((prev) => ({
      ...prev,
      channels: prev.channels.map((c) =>
        c.id === id ? { ...c, synth: { ...c.synth, ...synthPatch } } : c
      ),
    }));
  };

  const handleUpdateMaster = (patch: Partial<MasterEffects>) => {
    setProject((prev) => ({
      ...prev,
      master: { ...prev.master, ...patch },
    }));
  };

  const handleToggleMute = (chId: string) => {
    const ch = project.channels.find((c) => c.id === chId);
    if (ch) handleUpdateChannel(chId, { muted: !ch.muted });
  };

  const handleToggleSolo = (chId: string) => {
    const ch = project.channels.find((c) => c.id === chId);
    if (ch) handleUpdateChannel(chId, { solo: !ch.solo });
  };

  const handleApplyFxPreset = (fxId: string) => {
    const presets: Record<string, Partial<Channel['fx']>> = {
      tape_warmth: { drive: 0.3, eqLow: 1.5, eqHigh: -1, lpFilter: 13500 },
      dub_echo: { delaySend: 0.62, reverbSend: 0.28 },
      vinyl_dust: { drive: 0.18, hpFilter: 180, lpFilter: 4800, eqMid: 1.5 },
      mpc_punch: { drive: 0.26, eqLow: 3.5, eqHigh: 1.5 },
      spring_space: { reverbSend: 0.66, hpFilter: 220 },
      sub_drive: { drive: 0.42, eqLow: 3.5, lpFilter: 2600 },
      distructor: { drive: 0.45, eqHigh: 2 },
      overdrive: { drive: 0.28, eqMid: 1.5 },
      fastdist: { drive: 0.65, lpFilter: 11000 },
      softclip: { drive: 0.2, eqLow: 3 },
      delay_space: { delaySend: 0.55 },
      reverb_hall: { reverbSend: 0.68 },
    };
    handleUpdateChannelFx(selectedChannel.id, presets[fxId] ?? {});
    audioEngine.previewNote(selectedChannel, 60, 0.85);
  };

  const handleInsertChordProgression = (progId: string) => {
    const prog = CHORD_PROGRESSIONS.find((p) => p.id === progId);
    if (!prog) return;
    const notes: NoteEvent[] = [];
    prog.chords.forEach((ch, idx) => {
      notes.push(
        ...buildChordNotes(
          ch.root,
          ch.startStep,
          ch.duration,
          0.74,
          ch.intervals,
          `prog_${idx}`
        )
      );
    });
    commitProject((prev) => ({
      ...prev,
      patterns: prev.patterns.map((pat) => {
        if (pat.id !== activePattern.id) return pat;
        const existing = pat.channels[selectedChannel.id] ?? createEmptyPatternChannel(pat.lengthSteps);
        return {
          ...pat,
          channels: {
            ...pat.channels,
            [selectedChannel.id]: {
              ...existing,
              notes,
            },
          },
        };
      }),
    }));
    setBottomEditor('pianoroll');
    setBottomOpen(true);
    if (notes[0]) audioEngine.previewNote(selectedChannel, notes[0].pitch, 0.78);
  };

  const handleRandomizePattern = () => {
    commitProject((prev) => ({
      ...prev,
      patterns: prev.patterns.map((pat) => {
        if (pat.id !== activePattern.id) return pat;
        const nextChannels = { ...pat.channels };
        for (const ch of prev.channels) {
          if (ch.type !== 'drum') continue;
          const density =
            ch.drumKind === 'hihat' ? 0.58 : ch.drumKind === 'kick' ? 0.28 : 0.18;
          nextChannels[ch.id] = {
            ...(nextChannels[ch.id] ?? createEmptyPatternChannel(pat.lengthSteps)),
            steps: Array.from({ length: pat.lengthSteps }, (_, idx) => {
              const forceKick = ch.drumKind === 'kick' && idx % 4 === 0;
              const forceSnare = ch.drumKind === 'snare' && (idx === 4 || idx === 12);
              const active = forceKick || forceSnare || Math.random() < density;
              return { active, velocity: 0.65 + Math.random() * 0.35, pitchOffset: 0 };
            }),
          };
        }
        return { ...pat, channels: nextChannels };
      }),
    }));
  };

  const handleClearPattern = () => {
    commitProject((prev) => ({
      ...prev,
      patterns: prev.patterns.map((pat) => {
        if (pat.id !== activePattern.id) return pat;
        const nextChannels: typeof pat.channels = {};
        for (const ch of prev.channels) {
          nextChannels[ch.id] = createEmptyPatternChannel(pat.lengthSteps);
        }
        return { ...pat, channels: nextChannels };
      }),
    }));
  };

  return (
    <div
      className="h-screen w-screen flex flex-col bg-[#151412] text-[#EFEAE2] overflow-hidden"
      data-playing={isPlaying ? 'true' : 'false'}
    >
      {/* Top SlagStudio Console Bar */}
      <TopBar
        projectName={project.name}
        bpm={project.bpm}
        rootNote={project.rootNote}
        scale={project.scale}
        isPlaying={isPlaying}
        isRecording={isRecording}
        metronome={metronome}
        cycleEnabled={cycleEnabled}
        transportMode={transportMode}
        currentStep={currentStep}
        currentBar={currentBar}
        bottomEditor={bottomEditor}
        bottomOpen={bottomOpen}
        libraryOpen={libraryOpen}
        inspectorOpen={inspectorOpen}
        canUndo={history.length > 0}
        canRedo={future.length > 0}
        masterVolume={project.master.volume}
        onTogglePlay={handleTogglePlay}
        onStop={handleStop}
        onRewind={handleRewind}
        onToggleRecord={() => setIsRecording((r) => !r)}
        onToggleCycle={() => setCycleEnabled((c) => !c)}
        onToggleMetronome={() => setMetronome((m) => !m)}
        onBpmChange={(bpm) => setProject((prev) => ({ ...prev, bpm }))}
        onMasterVolumeChange={(volume) => handleUpdateMaster({ volume })}
        onToggleLibrary={() => setLibraryOpen((o) => !o)}
        onToggleInspector={() => setInspectorOpen((o) => !o)}
        onSelectBottomEditor={handleSelectBottomEditor}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenModal={(tab) => {
          setModalTab(tab);
          setModalOpen(true);
        }}
      />

      {/* Main 4-Pane Studio Workspace: Library | Channel Inspector | Tracks + Docked Editor */}
      <main className="flex-1 flex min-h-0 min-w-0 overflow-hidden bg-[#151412]">
        {libraryOpen && (
          <LibrarySidebar
            project={project}
            selectedChannel={selectedChannel}
            onLoadProject={handleLoadProject}
            onApplySynthPreset={(preset) => {
              handleUpdateSynth(selectedChannel.id, preset);
              audioEngine.previewNote({ ...selectedChannel, synth: preset }, 60, 0.8);
            }}
            onAddDrumChannel={(kind, label, color) =>
              handleAddChannel('drum', kind, label, color)
            }
            onAddSynthChannel={(preset) =>
              handleAddChannel('synth', 'kick', preset.presetName, undefined, preset)
            }
            onInsertChordProgression={handleInsertChordProgression}
            onApplyFxPreset={handleApplyFxPreset}
          />
        )}

        {inspectorOpen && (
          <TrackInspector
            channel={selectedChannel}
            onUpdateChannel={handleUpdateChannel}
            onUpdateChannelFx={handleUpdateChannelFx}
            onToggleMute={handleToggleMute}
            onToggleSolo={handleToggleSolo}
            onOpenSynth={() => {
              setBottomEditor('synth');
              setBottomOpen(true);
            }}
            onOpenMixer={() => {
              setBottomEditor('mixer');
              setBottomOpen(true);
            }}
          />
        )}

        {/* Center Column: Upper Tracks Area + Docked Lower Editor Drawer */}
        <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden">
          <div className={`flex min-h-0 min-w-0 ${bottomOpen ? 'flex-[52]' : 'flex-1'}`}>
            <PlaylistView
              project={project}
              activePatternId={activePattern.id}
              selectedChannelId={selectedChannel.id}
              currentBar={currentBar}
              isPlaying={isPlaying}
              cycleEnabled={cycleEnabled}
              onSelectPattern={setActivePatternId}
              onSelectChannel={setSelectedChannelId}
              onAddPattern={handleAddPattern}
              onDuplicatePattern={handleDuplicatePattern}
              onAddChannel={(type) => handleAddChannel(type)}
              onUpdateChannel={handleUpdateChannel}
              onToggleMute={handleToggleMute}
              onToggleSolo={handleToggleSolo}
              onPlaceClip={(patternId, trackIndex, startBar) => {
                const pat = project.patterns.find((p) => p.id === patternId);
                const lenBars = Math.max(1, Math.round((pat?.lengthSteps ?? 16) / 16));
                commitProject((prev) => ({
                  ...prev,
                  playlist: [
                    ...prev.playlist,
                    {
                      id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                      patternId,
                      trackIndex,
                      startBar,
                      lengthBars: lenBars,
                    },
                  ],
                }));
              }}
              onRemoveClip={(clipId) =>
                commitProject((prev) => ({
                  ...prev,
                  playlist: prev.playlist.filter((c) => c.id !== clipId),
                }))
              }
              onMoveClip={(clipId, nextTrack, nextStartBar) =>
                setProject((prev) => ({
                  ...prev,
                  playlist: prev.playlist.map((c) =>
                    c.id === clipId
                      ? { ...c, trackIndex: nextTrack, startBar: nextStartBar }
                      : c
                  ),
                }))
              }
              onSeekBar={(bar) => {
                setCurrentBar(bar);
                audioEngine.seek(bar * 16);
              }}
              onOpenPatternInPianoRoll={(patId, chId) => {
                setActivePatternId(patId);
                if (chId) setSelectedChannelId(chId);
                setBottomEditor('pianoroll');
                setBottomOpen(true);
              }}
              onSetLoopEndBar={(loopEndBar) =>
                setProject((prev) => ({ ...prev, loopEndBar }))
              }
            />
          </div>

          {bottomOpen && (
            <section
              aria-label="Editor Inferiore SlagStudio"
              className="flex flex-[48] flex-col min-h-0 min-w-0 border-t-2 border-[#0F0E0C] bg-[#181614]"
            >
              {/* Docked Editor Tab Strip */}
              <div className="h-7 px-2.5 bg-[#221F1C] border-b border-[#11100E] flex items-center justify-between gap-2 shrink-0 select-none">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(
                    [
                      { id: 'pianoroll', label: 'Piano Roll', keyHint: 'E', icon: Piano },
                      { id: 'sequencer', label: 'Step Sequencer', keyHint: 'D', icon: LayoutGrid },
                      { id: 'mixer', label: 'Mixer', keyHint: 'X', icon: Sliders },
                      { id: 'synth', label: 'Smart Controls', keyHint: 'B', icon: AudioWaveform },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = bottomEditor === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setBottomEditor(item.id)}
                        className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#C97324] text-[#FFF9F2]'
                            : 'text-[#A89F92] hover:text-[#FFF8EE] hover:bg-[#302C27]'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{item.label}</span>
                        <span className="text-[9px] opacity-65 font-mono">{item.keyHint}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden md:inline text-[10px] text-[#968D80] truncate max-w-[180px]">
                    {activePattern.name} · {selectedChannel.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setBottomOpen(false)}
                    aria-label="Chiudi editor inferiore"
                    title="Chiudi pannello inferiore"
                    className="p-0.5 rounded-[3px] text-[#968D80] hover:text-[#FFF8EE] hover:bg-[#34302B]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Active Editor Body */}
              <div className="flex flex-1 min-h-0 min-w-0">
                {bottomEditor === 'pianoroll' && (
                  <PianoRoll
                    channel={selectedChannel}
                    channels={project.channels}
                    pattern={activePattern}
                    rootNote={project.rootNote}
                    scale={project.scale}
                    currentStep={currentStep}
                    isPlaying={isPlaying}
                    onSelectChannel={setSelectedChannelId}
                    onPreviewNote={(ch, pitch, vel) => audioEngine.previewNote(ch, pitch, vel)}
                    onAddNotes={(notes) =>
                      commitProject((prev) =>
                        addNotesToPattern(prev, activePattern.id, selectedChannel.id, notes)
                      )
                    }
                    onRemoveNote={(noteId) =>
                      commitProject((prev) =>
                        removeNoteFromPattern(prev, activePattern.id, selectedChannel.id, noteId)
                      )
                    }
                    onUpdateNote={(noteId, patch) =>
                      setProject((prev) =>
                        updateNoteInPattern(prev, activePattern.id, selectedChannel.id, noteId, patch)
                      )
                    }
                    onClearNotes={() =>
                      commitProject((prev) => ({
                        ...prev,
                        patterns: prev.patterns.map((pat) => {
                          if (pat.id !== activePattern.id) return pat;
                          const existing =
                            pat.channels[selectedChannel.id] ??
                            createEmptyPatternChannel(pat.lengthSteps);
                          return {
                            ...pat,
                            channels: {
                              ...pat.channels,
                              [selectedChannel.id]: { ...existing, notes: [] },
                            },
                          };
                        }),
                      }))
                    }
                    onScaleChange={(rootNote: number, scale: ScaleType) =>
                      setProject((prev) => ({ ...prev, rootNote, scale }))
                    }
                    onQuantizeNotes={(snap) =>
                      commitProject((prev) => ({
                        ...prev,
                        patterns: prev.patterns.map((pat) => {
                          if (pat.id !== activePattern.id) return pat;
                          const existing = pat.channels[selectedChannel.id];
                          if (!existing) return pat;
                          return {
                            ...pat,
                            channels: {
                              ...pat.channels,
                              [selectedChannel.id]: {
                                ...existing,
                                notes: existing.notes.map((n) => ({
                                  ...n,
                                  startStep: quantizeStep(n.startStep, snap),
                                })),
                              },
                            },
                          };
                        }),
                      }))
                    }
                  />
                )}

                {bottomEditor === 'sequencer' && (
                  <ChannelRack
                    project={project}
                    pattern={activePattern}
                    selectedChannelId={selectedChannel.id}
                    currentStep={currentStep}
                    isPlaying={isPlaying}
                    onSelectChannel={setSelectedChannelId}
                    onToggleStep={(chId, sIdx) => {
                      commitProject((prev) =>
                        toggleStepInProject(prev, activePattern.id, chId, sIdx)
                      );
                      const ch = project.channels.find((c) => c.id === chId);
                      if (ch) audioEngine.previewNote(ch, 60, 0.8);
                    }}
                    onSetStepVelocity={(chId, sIdx, vel) =>
                      setProject((prev) =>
                        setStepVelocityInProject(prev, activePattern.id, chId, sIdx, vel)
                      )
                    }
                    onToggleMute={handleToggleMute}
                    onToggleSolo={handleToggleSolo}
                    onUpdateChannel={handleUpdateChannel}
                    onOpenPianoRoll={(chId) => {
                      setSelectedChannelId(chId);
                      setBottomEditor('pianoroll');
                    }}
                    onOpenSynth={(chId) => {
                      setSelectedChannelId(chId);
                      setBottomEditor('synth');
                    }}
                    onAddChannel={(type) => handleAddChannel(type)}
                    onRemoveChannel={handleRemoveChannel}
                    onResizePattern={(len) =>
                      commitProject((prev) => ({
                        ...prev,
                        patterns: prev.patterns.map((p) =>
                          p.id === activePattern.id ? resizePatternSteps(p, len) : p
                        ),
                      }))
                    }
                    onDuplicatePattern={() => handleDuplicatePattern(activePattern.id)}
                    onClearPattern={handleClearPattern}
                    onRandomizePattern={handleRandomizePattern}
                  />
                )}

                {bottomEditor === 'mixer' && (
                  <MixerView
                    project={project}
                    selectedChannelId={selectedChannel.id}
                    onSelectChannel={setSelectedChannelId}
                    onUpdateChannel={handleUpdateChannel}
                    onUpdateChannelFx={handleUpdateChannelFx}
                    onUpdateMaster={handleUpdateMaster}
                    onToggleMute={handleToggleMute}
                    onToggleSolo={handleToggleSolo}
                  />
                )}

                {bottomEditor === 'synth' && (
                  <SynthView
                    channel={selectedChannel}
                    channels={project.channels}
                    onSelectChannel={setSelectedChannelId}
                    onUpdateSynth={handleUpdateSynth}
                    onPreviewNote={(ch, pitch) => audioEngine.previewNote(ch, pitch ?? 60, 0.85)}
                  />
                )}
              </div>
            </section>
          )}
        </div>
      </main>

      <BottomDock
        selectedChannel={selectedChannel}
        musicalTyping={musicalTyping}
        onToggleMusicalTyping={() => setMusicalTyping((m) => !m)}
        onPlayNote={(midi) => audioEngine.previewNote(selectedChannel, midi, 0.86, 0.36)}
      />

      <ProjectModal
        open={modalOpen}
        tab={modalTab}
        project={project}
        activePattern={activePattern}
        onTabChange={setModalTab}
        onClose={() => setModalOpen(false)}
        onRenameProject={(name) => setProject((prev) => ({ ...prev, name }))}
        onLoadProject={handleLoadProject}
        onNewProject={() => handleLoadProject(createEmptyProject('Nuovo Progetto Slag'))}
      />
    </div>
  );
}
