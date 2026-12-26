import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { encodeProjectToMidi } from './audio/midiExporter';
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
import { PlaylistView } from './components/PlaylistView';
import { PianoRoll } from './components/PianoRoll';
import { ChannelRack } from './components/ChannelRack';
import { MixerView } from './components/MixerView';
import { SynthView } from './components/SynthView';
import { BottomDock } from './components/BottomDock';
import { ProjectModal } from './components/ProjectModal';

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

export default function App() {
  const [project, setProject] = useState<ProjectData>(() => {
    return loadProjectFromStorage() ?? cloneProject(DEMO_PROJECTS[0]);
  });
  const [history, setHistory] = useState<ProjectData[]>([]);
  const [future, setFuture] = useState<ProjectData[]>([]);

  const [activeView, setActiveView] = useState<ViewMode>('playlist');
  // Default splitMode=true recreates the attached FL Studio screenshot:
  // Browser + Pattern Picker + Playlist with Piano Roll docked cleanly below!
  const [splitMode, setSplitMode] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [activePatternId, setActivePatternId] = useState<string>(
    () => project.patterns[0]?.id ?? 'pat_1'
  );
  const [selectedChannelId, setSelectedChannelId] = useState<string>(() => {
    const arp = project.channels.find((c) => c.id === 'ch_arp');
    const firstSynth = project.channels.find((c) => c.type === 'synth');
    return arp?.id ?? firstSynth?.id ?? project.channels[0]?.id ?? 'ch_kick';
  });

  const [transportMode, setTransportMode] = useState<TransportMode>('song');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [metronome, setMetronome] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [currentBar, setCurrentBar] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'project' | 'export' | 'shortcuts'>('project');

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
    audioEngine.updateProject(project, activePattern.id, transportMode, metronome);
  }, [project, activePattern.id, transportMode, metronome]);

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
        }
      );
    }
  }, [isPlaying, activePattern.id, transportMode, metronome, currentBar, currentStep]);

  const handleStop = useCallback(() => {
    audioEngine.stop();
    setIsPlaying(false);
    setCurrentStep(0);
    setCurrentBar(project.loopStartBar);
  }, [project.loopStartBar]);

  // FL Studio authentic keyboard shortcuts (Space, F5-F9, Alt+F8, Ctrl+Z/Y, A-L live piano)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        setActiveView('playlist');
        return;
      }
      if (e.key === 'F6') {
        e.preventDefault();
        setActiveView('sequencer');
        setSplitMode(false);
        return;
      }
      if (e.key === 'F7') {
        e.preventDefault();
        setActiveView('pianoroll');
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        if (e.altKey) setSidebarOpen((o) => !o);
        else {
          setActiveView('synth');
          setSplitMode(false);
        }
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        setActiveView('mixer');
        setSplitMode(false);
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

      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const offset = KEY_TO_MIDI_OFFSET[e.key.toLowerCase()];
        if (offset !== undefined) {
          audioEngine.previewNote(selectedChannel, 60 + offset, 0.84, 0.36);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleUndo, handleRedo, selectedChannel]);

  const handleLoadProject = (nextProj: ProjectData) => {
    audioEngine.stop();
    setIsPlaying(false);
    setHistory([]);
    setFuture([]);
    const cloned = cloneProject(nextProj);
    setProject(cloned);
    setActivePatternId(cloned.patterns[0]?.id ?? 'pat_1');
    const firstSynth = cloned.channels.find((c) => c.type === 'synth');
    setSelectedChannelId(firstSynth?.id ?? cloned.channels[0]?.id ?? 'ch_kick');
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
      name: `Pattern ${nextIdx}`,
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

  const handleApplyFxPreset = (fxId: string) => {
    const presets: Record<string, Partial<Channel['fx']>> = {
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
    setActiveView('pianoroll');
    if (notes[0]) audioEngine.previewNote(selectedChannel, notes[0].pitch, 0.78);
  };

  const handleExportMidiQuick = () => {
    const bytes = encodeProjectToMidi(project, transportMode === 'pattern' ? activePattern : undefined);
    const blob = new Blob([bytes], { type: 'audio/midi' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.mid`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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

  const showSplit = splitMode && (activeView === 'playlist' || activeView === 'pianoroll');

  return (
    <div
      className="h-screen w-screen flex flex-col bg-[#2A3137] text-[#E2E7EB] overflow-hidden"
      data-playing={isPlaying ? 'true' : 'false'}
    >
      <TopBar
        projectName={project.name}
        bpm={project.bpm}
        swing={project.swing}
        isPlaying={isPlaying}
        isRecording={isRecording}
        metronome={metronome}
        transportMode={transportMode}
        currentStep={currentStep}
        currentBar={currentBar}
        activeView={activeView}
        splitMode={splitMode}
        sidebarOpen={sidebarOpen}
        activePattern={activePattern}
        patterns={project.patterns}
        canUndo={history.length > 0}
        canRedo={future.length > 0}
        masterVolume={project.master.volume}
        onTogglePlay={handleTogglePlay}
        onStop={handleStop}
        onToggleRecord={() => setIsRecording((r) => !r)}
        onToggleMetronome={() => setMetronome((m) => !m)}
        onModeChange={setTransportMode}
        onBpmChange={(bpm) => setProject((prev) => ({ ...prev, bpm }))}
        onSwingChange={(swing) => setProject((prev) => ({ ...prev, swing }))}
        onMasterVolumeChange={(volume) => handleUpdateMaster({ volume })}
        onViewChange={(view) => {
          setActiveView(view);
          if (view !== 'playlist' && view !== 'pianoroll') setSplitMode(false);
        }}
        onToggleSplitMode={() => {
          setSplitMode((s) => !s);
          if (activeView !== 'playlist' && activeView !== 'pianoroll') {
            setActiveView('playlist');
          }
        }}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onSelectPattern={setActivePatternId}
        onAddPattern={handleAddPattern}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenProjectModal={(tab) => {
          setModalTab(tab);
          setModalOpen(true);
        }}
        onExportMidi={handleExportMidiQuick}
        onNewProject={() => handleLoadProject(createEmptyProject('Nuovo Beat Slag'))}
        onAddChannel={(type) => handleAddChannel(type)}
      />

      {/* Main FL Studio Multi-Window Body */}
      <main className="flex-1 flex min-h-0 min-w-0 overflow-hidden bg-[#232A2F]">
        {sidebarOpen && (
          <LibrarySidebar
            project={project}
            activePattern={activePattern}
            selectedChannel={selectedChannel}
            onLoadProject={handleLoadProject}
            onSelectChannel={(id) => {
              setSelectedChannelId(id);
              const ch = project.channels.find((c) => c.id === id);
              if (ch) audioEngine.previewNote(ch, 60, 0.72);
            }}
            onSelectPattern={setActivePatternId}
            onApplySynthPreset={(preset) => {
              handleUpdateSynth(selectedChannel.id, preset);
              audioEngine.previewNote(
                { ...selectedChannel, synth: preset },
                60,
                0.8
              );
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

        <div className="flex-1 flex flex-col min-h-0 min-w-0 p-1 gap-1 overflow-hidden">
          {showSplit ? (
            <>
              {/* Top Half: FL Playlist Arrangement */}
              <div className="flex flex-[54] min-h-0 min-w-0">
                <PlaylistView
                  project={project}
                  activePatternId={activePattern.id}
                  currentBar={currentBar}
                  isPlaying={isPlaying}
                  onSelectPattern={setActivePatternId}
                  onAddPattern={handleAddPattern}
                  onDuplicatePattern={handleDuplicatePattern}
                  onPlaceClip={(patternId, trackIndex, startBar) => {
                    const pat = project.patterns.find((p) => p.id === patternId);
                    const lenBars = Math.max(1, Math.round((pat?.lengthSteps ?? 16) / 16));
                    const newClip = {
                      id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                      patternId,
                      trackIndex,
                      startBar,
                      lengthBars: lenBars,
                    };
                    commitProject((prev) => ({
                      ...prev,
                      playlist: [...prev.playlist, newClip],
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
                  onOpenPatternInPianoRoll={(patId) => {
                    setActivePatternId(patId);
                    setActiveView('pianoroll');
                  }}
                  onSetLoopEndBar={(loopEndBar) =>
                    setProject((prev) => ({ ...prev, loopEndBar }))
                  }
                />
              </div>

              {/* Bottom Half: FL Piano Roll (always visible in split mode like the reference!) */}
              <div className="flex flex-[46] min-h-0 min-w-0">
                <PianoRoll
                  compact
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
              </div>
            </>
          ) : (
            <>
              {activeView === 'playlist' && (
                <PlaylistView
                  project={project}
                  activePatternId={activePattern.id}
                  currentBar={currentBar}
                  isPlaying={isPlaying}
                  onSelectPattern={setActivePatternId}
                  onAddPattern={handleAddPattern}
                  onDuplicatePattern={handleDuplicatePattern}
                  onPlaceClip={(patternId, trackIndex, startBar) => {
                    const pat = project.patterns.find((p) => p.id === patternId);
                    const lenBars = Math.max(1, Math.round((pat?.lengthSteps ?? 16) / 16));
                    commitProject((prev) => ({
                      ...prev,
                      playlist: [
                        ...prev.playlist,
                        {
                          id: `clip_${Date.now()}`,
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
                  onOpenPatternInPianoRoll={(patId) => {
                    setActivePatternId(patId);
                    setActiveView('pianoroll');
                  }}
                  onSetLoopEndBar={(loopEndBar) =>
                    setProject((prev) => ({ ...prev, loopEndBar }))
                  }
                />
              )}

              {activeView === 'pianoroll' && (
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

              {activeView === 'sequencer' && (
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
                  onToggleMute={(chId) => {
                    const ch = project.channels.find((c) => c.id === chId);
                    if (ch) handleUpdateChannel(chId, { muted: !ch.muted });
                  }}
                  onToggleSolo={(chId) => {
                    const ch = project.channels.find((c) => c.id === chId);
                    if (ch) handleUpdateChannel(chId, { solo: !ch.solo });
                  }}
                  onUpdateChannel={handleUpdateChannel}
                  onOpenPianoRoll={(chId) => {
                    setSelectedChannelId(chId);
                    setActiveView('pianoroll');
                  }}
                  onOpenSynth={(chId) => {
                    setSelectedChannelId(chId);
                    setActiveView('synth');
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

              {activeView === 'mixer' && (
                <MixerView
                  project={project}
                  selectedChannelId={selectedChannel.id}
                  onSelectChannel={setSelectedChannelId}
                  onUpdateChannel={handleUpdateChannel}
                  onUpdateChannelFx={handleUpdateChannelFx}
                  onUpdateMaster={handleUpdateMaster}
                  onToggleMute={(chId) => {
                    const ch = project.channels.find((c) => c.id === chId);
                    if (ch) handleUpdateChannel(chId, { muted: !ch.muted });
                  }}
                  onToggleSolo={(chId) => {
                    const ch = project.channels.find((c) => c.id === chId);
                    if (ch) handleUpdateChannel(chId, { solo: !ch.solo });
                  }}
                />
              )}

              {activeView === 'synth' && (
                <SynthView
                  channel={selectedChannel}
                  channels={project.channels}
                  onSelectChannel={setSelectedChannelId}
                  onUpdateSynth={handleUpdateSynth}
                  onPreviewNote={(ch, pitch) => audioEngine.previewNote(ch, pitch ?? 60, 0.85)}
                />
              )}
            </>
          )}
        </div>
      </main>

      <BottomDock
        selectedChannel={selectedChannel}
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
        onNewProject={() => handleLoadProject(createEmptyProject('Nuovo Beat Slag'))}
      />
    </div>
  );
}
