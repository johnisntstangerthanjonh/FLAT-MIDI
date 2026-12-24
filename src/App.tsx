import { useCallback, useEffect, useRef, useState } from 'react';
import { ArpView, type ArpPulseInfo } from './components/ArpView';
import { ButtonsView } from './components/ButtonsView';
import { ChordsView } from './components/ChordsView';
import { FadersView } from './components/FadersView';
import { KeysView, type MpeVoiceUi } from './components/KeysView';
import { McuView } from './components/McuView';
import { ModView, type ModLiveSlotState } from './components/ModView';
import { PadsView } from './components/PadsView';
import { SensorsView } from './components/SensorsView';
import { SequencerView, type SeqFlashInfo } from './components/SequencerView';
import { SettingsView } from './components/SettingsView';
import { StringsView } from './components/StringsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TopBar, type ControllerTab } from './components/TopBar';
import { XyView } from './components/XyView';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useSensorsRuntime } from './hooks/useSensorsRuntime';
import {
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getNextTheme,
  parseStoredTheme,
  type AppTheme,
} from './utils/theme';
import {
  buildArpSequence,
  computeArpStepFeel,
  pickNextArpNote,
} from './midi/arpEngine';
import { AudioPreviewSynth } from './midi/audioPreview';
import {
  createDefaultButtonsPreset,
  type HardwareButtonConfig,
} from './midi/buttons';
import {
  computeModStep,
  createInitialModRuntimeState,
  type ModMatrixPreset,
  type ModSlotConfig,
} from './midi/modEngine';
import {
  MCU_NOTES,
  applyMcuFeedback,
  buildMcuFader,
  buildMcuNote,
  createInitialMcuState,
  type McuState,
} from './midi/mcuProtocol';
import {
  MpeAllocator,
  buildChannelPressure,
  buildMpeZoneRpn,
  buildPitchBendRangeRpn,
  buildPitchBendSemitones,
} from './midi/mpe';
import { NoteTracker } from './midi/noteTracker';
import {
  DEFAULT_PRESET,
  clonePreset,
  parsePreset,
  serializePreset,
  type MidiPreset,
} from './midi/presets';
import {
  buildCC,
  buildNoteOff,
  buildNoteOn,
  buildPanicMessages,
  buildProgramChange,
  clamp7,
  formatMidiMessage,
  resolveChannel,
  type MidiBytes,
} from './midi/protocol';
import {
  computeSeqHit,
  computeSeqStepTimingMs,
  createDefaultSequencerPreset,
} from './midi/sequencer';
import {
  WebMidiTransport,
  type MidiPortInfo,
  type UsbMidiStatus,
} from './midi/webMidiTransport';
import { computeXyUpdate, type XyAxisMode } from './midi/xy';

const STORAGE_KEY = 'flat_midi_preset_v1';

const EMPTY_ARP_PULSE: ArpPulseInfo = {
  note: null,
  seqIndex: -1,
  velocity: 0,
  skipped: false,
  on: false,
};

function loadInitialPreset(): MidiPreset {
  if (typeof window === 'undefined') return clonePreset(DEFAULT_PRESET);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return clonePreset(DEFAULT_PRESET);
    const parsed = parsePreset(raw);
    return parsed.ok ? parsed.preset : clonePreset(DEFAULT_PRESET);
  } catch {
    return clonePreset(DEFAULT_PRESET);
  }
}

interface MpeVoice {
  channel: number;
  note: number;
  startX: number;
  startY: number;
  lastTs: number;
  lastPb: number;
  lastCc74: number;
  lastAt: number;
}

export default function App() {
  const pwa = usePWAInstall();
  const [theme, setTheme] = useState<AppTheme>(() => {
    if (typeof window === 'undefined') return 'roland';
    try {
      return parseStoredTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
    } catch {
      return 'roland';
    }
  });
  const [activeTab, setActiveTab] = useState<ControllerTab>('PADS');
  const [preset, setPreset] = useState<MidiPreset>(loadInitialPreset);
  const [activeNotes, setActiveNotes] = useState<Set<number>>(() => new Set());
  const [xyValue, setXyValue] = useState<{ x: number; y: number }>({ x: 64, y: 64 });
  const [xyAxisMode, setXyAxisMode] = useState<XyAxisMode>('xy');
  const [faderValues, setFaderValues] = useState<number[]>(() => [100, 127, 96, 24, 16, 48, 32, 0]);

  // MCU state (Variant A isolated tab)
  const [mcuState, setMcuState] = useState<McuState>(createInitialMcuState);

  // Arp & Note Repeat state
  const [arpActiveNotes, setArpActiveNotes] = useState<number[]>([]);
  const [arpPulse, setArpPulse] = useState<ArpPulseInfo>(EMPTY_ARP_PULSE);
  const [repeatPulseNotes, setRepeatPulseNotes] = useState<Set<number>>(() => new Set());
  const arpHeldNotesRef = useRef<number[]>([]);
  const arpStepRef = useRef<number>(0);
  const arpKeysPointerRef = useRef<Map<number, number>>(new Map());
  const arpPlayingNoteRef = useRef<{ channel: number; note: number } | null>(null);
  const repeatHeldRef = useRef<Map<number, { channel: number; note: number; velocity: number }>>(
    new Map()
  );
  const repeatPulseCountsRef = useRef<Map<number, number>>(new Map());

  // Sequencer state
  const [seqPlaying, setSeqPlaying] = useState(false);
  const [seqCurrentStep, setSeqCurrentStep] = useState(0);
  const [seqFlash, setSeqFlash] = useState<SeqFlashInfo | null>(null);
  const seqStepRef = useRef(0);

  // Live MPE voice visualization state
  const [mpeVoicesUi, setMpeVoicesUi] = useState<MpeVoiceUi[]>([]);

  // BTNS (4x4 hardware button bank) state
  const [btnToggleStates, setBtnToggleStates] = useState<Record<number, boolean>>({});
  const [btnMomentaryStates, setBtnMomentaryStates] = useState<Set<number>>(() => new Set());
  const [btnFlashStates, setBtnFlashStates] = useState<Set<number>>(() => new Set());
  const btnFlashTimersRef = useRef<Map<number, number>>(new Map());
  const btnTriggerNoteTimersRef = useRef<Map<number, number>>(new Map());
  const btnMomentaryNotesRef = useRef<Map<number, { channel: number; note: number }>>(new Map());

  // MOD (4-channel tempo-synced CC modulation rack) state
  const modRuntimeRef = useRef(createInitialModRuntimeState());
  const [modLiveSlots, setModLiveSlots] = useState<ModLiveSlotState[]>(() =>
    preset.mod.slots.map((s) => ({
      phase01: (s.phaseDeg / 360) % 1,
      ccValue: s.offset,
    }))
  );

  // USB MIDI state
  const [usbStatus, setUsbStatus] = useState<UsbMidiStatus>('disconnected');
  const [usbError, setUsbError] = useState<string | null>(null);
  const [ports, setPorts] = useState<MidiPortInfo[]>([]);
  const [selectedPortId, setSelectedPortId] = useState<string | null>(null);
  const [inputPorts, setInputPorts] = useState<MidiPortInfo[]>([]);
  const [selectedInputId, setSelectedInputId] = useState<string | null>(null);

  const [audioPreviewEnabled, setAudioPreviewEnabled] = useState(false);
  const [lastMidiMessage, setLastMidiMessage] = useState('');
  const [presetNotice, setPresetNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [keysResetToken, setKeysResetToken] = useState(0);

  const activeTabRef = useRef<ControllerTab>('PADS');
  const presetRef = useRef<MidiPreset>(preset);
  const trackerRef = useRef<NoteTracker>(new NoteTracker());
  const transportRef = useRef<WebMidiTransport | null>(null);
  const synthRef = useRef<AudioPreviewSynth | null>(null);
  const mpeAllocRef = useRef<MpeAllocator>(new MpeAllocator());
  const mpeVoicesRef = useRef<Map<number, MpeVoice>>(new Map());
  const mpeInitTimersRef = useRef<number[]>([]);
  const xyValueRef = useRef<{ x: number; y: number }>({ x: 64, y: 64 });
  const xyLastSentRef = useRef<{ x: number | null; y: number | null }>({ x: null, y: null });

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => getNextTheme(prev));
  }, []);

  const dispatchMidi = useCallback((bytes: MidiBytes) => {
    transportRef.current?.send(bytes);
    synthRef.current?.handleMidi(bytes);
    setLastMidiMessage(formatMidiMessage(bytes));
  }, []);

  const syncActiveNotes = useCallback(() => {
    const next = trackerRef.current.getActiveNoteSet();
    mpeVoicesRef.current.forEach((v) => next.add(v.note));
    repeatHeldRef.current.forEach((v) => next.add(v.note));
    setActiveNotes(next);
  }, []);

  const {
    capabilities: sensorCapabilities,
    telemetry: sensorTelemetry,
    sensorsActiveCount,
    calibrateOrientation,
    releaseHitNote,
  } = useSensorsRuntime({
    sensors: preset.sensors,
    globalChannel: preset.globalChannel,
    dispatchMidi,
  });

  const syncMpeVoicesUi = useCallback(() => {
    const next: MpeVoiceUi[] = [];
    mpeVoicesRef.current.forEach((v) => {
      next.push({
        channel: v.channel,
        note: v.note,
        pbSemi: v.lastPb,
        cc74: v.lastCc74,
        pressure: v.lastAt,
      });
    });
    setMpeVoicesUi(next);
  }, []);

  const clearRepeatPulse = useCallback(() => {
    repeatPulseCountsRef.current.clear();
    setRepeatPulseNotes((prev) => (prev.size === 0 ? prev : new Set()));
  }, []);

  const bumpRepeatPulse = useCallback((note: number, delta: 1 | -1) => {
    const counts = repeatPulseCountsRef.current;
    const nextCount = Math.max(0, (counts.get(note) ?? 0) + delta);
    if (nextCount === 0) {
      counts.delete(note);
    } else {
      counts.set(note, nextCount);
    }
    setRepeatPulseNotes(new Set(counts.keys()));
  }, []);

  const releaseAllMpe = useCallback(() => {
    mpeVoicesRef.current.forEach((voice) => {
      dispatchMidi(buildNoteOff(voice.channel, voice.note));
      dispatchMidi(buildPitchBendSemitones(voice.channel, 0, presetRef.current.mpe.bendRange));
    });
    mpeVoicesRef.current.clear();
    mpeAllocRef.current.clear();
    setMpeVoicesUi([]);
  }, [dispatchMidi]);

  const releaseArpNote = useCallback(() => {
    if (arpPlayingNoteRef.current) {
      const { channel, note } = arpPlayingNoteRef.current;
      arpPlayingNoteRef.current = null;
      dispatchMidi(buildNoteOff(channel, note));
    }
    setArpPulse((prev) => (prev.on ? { ...prev, on: false } : prev));
  }, [dispatchMidi]);

  const releaseButtonMomentaries = useCallback(() => {
    btnMomentaryNotesRef.current.forEach(({ channel, note }) => {
      dispatchMidi(buildNoteOff(channel, note));
    });
    btnMomentaryNotesRef.current.clear();
    btnTriggerNoteTimersRef.current.forEach((tid) => window.clearTimeout(tid));
    btnTriggerNoteTimersRef.current.clear();
    setBtnMomentaryStates((prev) => (prev.size === 0 ? prev : new Set()));
  }, [dispatchMidi]);

  const releaseAllNotes = useCallback(() => {
    releaseHitNote();
    releaseArpNote();
    releaseAllMpe();
    releaseButtonMomentaries();
    arpKeysPointerRef.current.clear();
    repeatHeldRef.current.clear();
    clearRepeatPulse();
    const events = trackerRef.current.releaseAll();
    for (const msg of events) {
      dispatchMidi(msg);
    }
    synthRef.current?.allNotesOff();
    setKeysResetToken((n) => n + 1);
    syncActiveNotes();
  }, [
    clearRepeatPulse,
    dispatchMidi,
    releaseAllMpe,
    releaseArpNote,
    releaseButtonMomentaries,
    releaseHitNote,
    syncActiveNotes,
  ]);

  const releaseMcuTouches = useCallback(() => {
    setMcuState((prev) => {
      let changed = false;
      const nextStrips = prev.strips.map((s, idx) => {
        if (s.touched) {
          changed = true;
          dispatchMidi(buildMcuNote(MCU_NOTES.FADER_TOUCH_BASE + idx, false));
          return { ...s, touched: false };
        }
        return s;
      });
      return changed ? { ...prev, strips: nextStrips } : prev;
    });
  }, [dispatchMidi]);

  const stopModEngine = useCallback(() => {
    setPreset((prev) =>
      prev.mod.masterRun ? { ...prev, mod: { ...prev.mod, masterRun: false } } : prev
    );
  }, []);

  const handlePanic = useCallback(() => {
    setSeqPlaying(false);
    setSeqFlash(null);
    stopModEngine();
    arpHeldNotesRef.current = [];
    arpKeysPointerRef.current.clear();
    setArpActiveNotes([]);
    setArpPulse(EMPTY_ARP_PULSE);
    releaseHitNote();
    releaseArpNote();
    releaseAllMpe();
    releaseButtonMomentaries();
    releaseMcuTouches();
    repeatHeldRef.current.clear();
    clearRepeatPulse();

    const events = trackerRef.current.releaseAll();
    for (const msg of events) {
      dispatchMidi(msg);
    }
    const panicMsgs = buildPanicMessages();
    for (const msg of panicMsgs) {
      transportRef.current?.send(msg);
    }
    synthRef.current?.allNotesOff();
    setKeysResetToken((n) => n + 1);
    setLastMidiMessage('PANIC ALL CH (CC64/123/120=0)');
    syncActiveNotes();
  }, [
    clearRepeatPulse,
    dispatchMidi,
    releaseAllMpe,
    releaseArpNote,
    releaseButtonMomentaries,
    releaseHitNote,
    releaseMcuTouches,
    stopModEngine,
    syncActiveNotes,
  ]);

  // Persist preset in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, serializePreset(preset));
    } catch {
      // Ignore storage quota errors
    }
  }, [preset]);

  // Initialize Web MIDI transport (OUT + IN for MCU feedback)
  useEffect(() => {
    const synth = new AudioPreviewSynth();
    synthRef.current = synth;

    const transport = new WebMidiTransport({
      onStatusChange: (status, error) => {
        setUsbStatus(status);
        setUsbError(error);
      },
      onPortsChange: (nextPorts, nextSelectedId) => {
        setPorts(nextPorts);
        setSelectedPortId(nextSelectedId);
      },
      onInputPortsChange: (nextInputs, nextSelectedInputId) => {
        setInputPorts(nextInputs);
        setSelectedInputId(nextSelectedInputId);
      },
      onMidiMessage: (data) => {
        // Apply MCU feedback to mixer state
        setMcuState((prev) => applyMcuFeedback(prev, data) ?? prev);
      },
      onActiveDisconnect: () => {
        setSeqPlaying(false);
        setSeqFlash(null);
        setPreset((prev) =>
          prev.mod.masterRun ? { ...prev, mod: { ...prev.mod, masterRun: false } } : prev
        );
        setArpPulse(EMPTY_ARP_PULSE);
        btnMomentaryNotesRef.current.clear();
        setBtnMomentaryStates(new Set());
        repeatHeldRef.current.clear();
        repeatPulseCountsRef.current.clear();
        setRepeatPulseNotes(new Set());
        mpeVoicesRef.current.clear();
        mpeAllocRef.current.clear();
        setMpeVoicesUi([]);
        const events = trackerRef.current.releaseAll();
        for (const msg of events) {
          synthRef.current?.handleMidi(msg);
        }
        synthRef.current?.allNotesOff();
        setActiveNotes(new Set());
        setKeysResetToken((n) => n + 1);
        setLastMidiMessage('USB ОТКЛЮЧЁН — НОТЫ СБРОШЕНЫ');
      },
    });
    transportRef.current = transport;
    void transport.init();

    return () => {
      const events = trackerRef.current.releaseAll();
      for (const msg of events) {
        transport.send(msg);
      }
      transport.dispose();
      synth.dispose();
      transportRef.current = null;
      synthRef.current = null;
    };
  }, []);

  // Release notes when hidden, blurred, or page closed
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        setSeqPlaying(false);
        stopModEngine();
        releaseAllNotes();
        releaseMcuTouches();
      }
    };
    const handleBlur = () => {
      releaseAllNotes();
      releaseMcuTouches();
    };
    const handlePageHide = () => {
      setSeqPlaying(false);
      stopModEngine();
      releaseAllNotes();
      releaseMcuTouches();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [releaseAllNotes, releaseMcuTouches, stopModEngine]);

  // Background Arpeggiator clock with Swing / Humanize feel
  useEffect(() => {
    if (!preset.arp.enabled || activeTab === 'MCU') {
      releaseArpNote();
      setArpPulse(EMPTY_ARP_PULSE);
      return;
    }

    let timer: number | null = null;
    let gateTimer: number | null = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const p = presetRef.current;
      const a = p.arp;
      const stepIdx = arpStepRef.current;
      const feel = computeArpStepFeel({
        bpm: p.bpm,
        division: a.division,
        stepIndex: stepIdx,
        swing: a.swing,
        gatePct: a.gatePct,
        gateRndPct: a.gateRndPct,
        velocity: a.velocity,
        velRnd: a.velRnd,
        timeRndMs: a.timeRndMs,
        probability: a.probability,
      });
      const held = arpHeldNotesRef.current;

      if (held.length > 0 && activeTabRef.current !== 'MCU') {
        const seq = buildArpSequence(held, a.pattern, a.octaves);
        const note = pickNextArpNote(seq, stepIdx, a.pattern);
        const seqIndex = seq.length > 0 ? stepIdx % seq.length : -1;
        arpStepRef.current += 1;

        if (gateTimer !== null) {
          window.clearTimeout(gateTimer);
          gateTimer = null;
        }

        if (note !== null && feel.trigger) {
          const ch = resolveChannel(a.channel, p.globalChannel);
          releaseArpNote();
          arpPlayingNoteRef.current = { channel: ch, note };
          dispatchMidi(buildNoteOn(ch, note, feel.velocity));
          setArpPulse({
            note,
            seqIndex,
            velocity: feel.velocity,
            skipped: false,
            on: true,
          });

          gateTimer = window.setTimeout(() => {
            gateTimer = null;
            if (!cancelled) releaseArpNote();
          }, feel.gateMs);
        } else if (note !== null) {
          releaseArpNote();
          setArpPulse({
            note,
            seqIndex,
            velocity: 0,
            skipped: true,
            on: true,
          });

          gateTimer = window.setTimeout(() => {
            gateTimer = null;
            if (!cancelled) {
              setArpPulse((prev) => (prev.on ? { ...prev, on: false } : prev));
            }
          }, Math.max(40, feel.gateMs));
        }
      }

      timer = window.setTimeout(tick, feel.intervalMs);
    };

    timer = window.setTimeout(tick, 10);

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      if (gateTimer !== null) window.clearTimeout(gateTimer);
      releaseArpNote();
      setArpPulse(EMPTY_ARP_PULSE);
    };
  }, [activeTab, dispatchMidi, preset.arp.enabled, releaseArpNote]);

  // Background Note Repeat clock (for PADS) with Swing / Humanize feel
  useEffect(() => {
    if (!preset.arp.noteRepeat || activeTab === 'MCU') {
      clearRepeatPulse();
      return;
    }

    let timer: number | null = null;
    let cancelled = false;
    let repeatStep = 0;
    const gateTimers = new Set<number>();

    const tick = () => {
      if (cancelled) return;
      const p = presetRef.current;
      const a = p.arp;
      const feel = computeArpStepFeel({
        bpm: p.bpm,
        division: a.division,
        stepIndex: repeatStep,
        swing: a.swing,
        gatePct: 50,
        gateRndPct: a.gateRndPct,
        velocity: a.velocity,
        velRnd: a.velRnd,
        timeRndMs: a.timeRndMs,
        probability: a.probability,
      });
      repeatStep += 1;

      if (feel.trigger) {
        repeatHeldRef.current.forEach((entry) => {
          const vel =
            a.velRnd > 0
              ? Math.max(
                  1,
                  Math.min(127, entry.velocity + Math.round((Math.random() * 2 - 1) * a.velRnd))
                )
              : entry.velocity;
          dispatchMidi(buildNoteOn(entry.channel, entry.note, vel));
          bumpRepeatPulse(entry.note, 1);
          const gt = window.setTimeout(() => {
            gateTimers.delete(gt);
            if (!cancelled) {
              dispatchMidi(buildNoteOff(entry.channel, entry.note));
              bumpRepeatPulse(entry.note, -1);
            }
          }, feel.gateMs);
          gateTimers.add(gt);
        });
      }

      timer = window.setTimeout(tick, feel.intervalMs);
    };

    timer = window.setTimeout(tick, 10);

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      gateTimers.forEach((gt) => window.clearTimeout(gt));
      gateTimers.clear();
      clearRepeatPulse();
    };
  }, [activeTab, bumpRepeatPulse, clearRepeatPulse, dispatchMidi, preset.arp.noteRepeat]);

  // Background 16-step Sequencer clock with Swing / Humanize / Per-step Velocity
  useEffect(() => {
    if (!seqPlaying || activeTab === 'MCU') {
      setSeqFlash(null);
      return;
    }

    let timer: number | null = null;
    let cancelled = false;
    const offTimers = new Set<number>();

    const tick = () => {
      if (cancelled) return;
      const p = presetRef.current;
      const seq = p.sequencer;
      const step = seqStepRef.current % seq.length;
      setSeqCurrentStep(step);

      const hits: Record<number, number> = {};
      const skippedTracks: number[] = [];

      seq.tracks.forEach((track, trackIdx) => {
        if (track.muted || !track.steps[step]) return;
        const hit = computeSeqHit(track, step, seq.velRnd, seq.probability);
        if (!hit.trigger) {
          skippedTracks.push(trackIdx);
          return;
        }
        hits[trackIdx] = hit.velocity;
        const ch = resolveChannel(track.channel, p.globalChannel);
        dispatchMidi(buildNoteOn(ch, track.note, hit.velocity));
        const ot = window.setTimeout(() => {
          offTimers.delete(ot);
          if (!cancelled) {
            dispatchMidi(buildNoteOff(ch, track.note));
          }
        }, 70);
        offTimers.add(ot);
      });

      setSeqFlash({ step, hits, skippedTracks });

      const delay = computeSeqStepTimingMs(p.bpm, step, seq.swing, seq.timeRndMs);
      seqStepRef.current = (step + 1) % seq.length;
      timer = window.setTimeout(tick, delay);
    };

    seqStepRef.current = 0;
    timer = window.setTimeout(tick, 10);

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      offTimers.forEach((ot) => window.clearTimeout(ot));
      offTimers.clear();
      setSeqFlash(null);
    };
  }, [activeTab, dispatchMidi, seqPlaying]);

  // Background 4-channel tempo-synced CC Modulation Engine
  const hasEnabledModSlot = preset.mod.slots.some((s) => s.enabled);
  useEffect(() => {
    if (!preset.mod.masterRun || activeTab === 'MCU' || !hasEnabledModSlot) {
      return;
    }

    let lastTs = performance.now();
    const interval = window.setInterval(() => {
      if (activeTabRef.current === 'MCU') return;
      const now = performance.now();
      const dtMs = Math.min(120, Math.max(0, now - lastTs));
      lastTs = now;

      const p = presetRef.current;
      const nextUi: ModLiveSlotState[] = [];

      p.mod.slots.forEach((slot, idx) => {
        const rt = modRuntimeRef.current[idx];
        if (!rt) {
          nextUi.push({ phase01: (slot.phaseDeg / 360) % 1, ccValue: slot.offset });
          return;
        }
        if (!slot.enabled) {
          nextUi.push({ phase01: (rt.phase01 + slot.phaseDeg / 360) % 1, ccValue: slot.offset });
          return;
        }
        const res = computeModStep(
          slot,
          rt,
          dtMs,
          p.bpm,
          p.mod.morphRateX,
          p.mod.morphDepthY
        );
        if (res.shouldSend) {
          const ch = resolveChannel(slot.channel, p.globalChannel);
          dispatchMidi(buildCC(ch, slot.cc, res.ccValue));
        }
        nextUi.push({ phase01: res.phase01, ccValue: res.ccValue });
      });

      setModLiveSlots(nextUi);
    }, 33);

    return () => {
      window.clearInterval(interval);
    };
  }, [activeTab, dispatchMidi, hasEnabledModSlot, preset.mod.masterRun]);

  // Clear button flash timers on unmount
  useEffect(() => {
    return () => {
      btnFlashTimersRef.current.forEach((tid) => window.clearTimeout(tid));
      btnFlashTimersRef.current.clear();
      btnTriggerNoteTimersRef.current.forEach((tid) => window.clearTimeout(tid));
      btnTriggerNoteTimersRef.current.clear();
    };
  }, []);

  // Variant A isolation on tab switches
  const handleSelectTab = useCallback(
    (nextTab: ControllerTab) => {
      if (nextTab === activeTab) return;
      if (activeTab === 'MCU') {
        releaseMcuTouches();
      }
      if (nextTab === 'MCU') {
        setSeqPlaying(false);
        setSeqFlash(null);
        stopModEngine();
        arpHeldNotesRef.current = [];
        setArpActiveNotes([]);
        setArpPulse(EMPTY_ARP_PULSE);
      }
      releaseAllNotes();
      setActiveTab(nextTab);
    },
    [activeTab, releaseAllNotes, releaseMcuTouches, stopModEngine]
  );

  // Standard multitouch note handlers
  const handleNotePress = useCallback(
    (pointerId: number, channel: number, note: number, velocity: number) => {
      if (presetRef.current.arp.enabled && activeTabRef.current === 'KEYS') {
        arpKeysPointerRef.current.set(pointerId, note);
        const next = presetRef.current.arp.latch
          ? arpHeldNotesRef.current.includes(note)
            ? arpHeldNotesRef.current.filter((n) => n !== note)
            : [...arpHeldNotesRef.current, note]
          : Array.from(new Set([...arpHeldNotesRef.current, note]));
        arpHeldNotesRef.current = next;
        setArpActiveNotes(next);
        return;
      }
      if (presetRef.current.arp.noteRepeat && activeTabRef.current === 'PADS') {
        repeatHeldRef.current.set(pointerId, { channel, note, velocity });
        syncActiveNotes();
        return;
      }
      const events = trackerRef.current.press(pointerId, channel, note, velocity);
      for (const msg of events) {
        dispatchMidi(msg);
      }
      syncActiveNotes();
    },
    [dispatchMidi, syncActiveNotes]
  );

  const handleNoteMove = useCallback(
    (pointerId: number, channel: number, note: number | null, velocity: number) => {
      if (presetRef.current.arp.enabled && activeTabRef.current === 'KEYS') {
        if (presetRef.current.arp.latch) return;
        const prevNote = arpKeysPointerRef.current.get(pointerId);
        if (prevNote === undefined && note === null) return;
        if (note === null) {
          arpKeysPointerRef.current.delete(pointerId);
        } else {
          arpKeysPointerRef.current.set(pointerId, note);
        }
        const next = Array.from(new Set(arpKeysPointerRef.current.values()));
        arpHeldNotesRef.current = next;
        setArpActiveNotes(next);
        return;
      }
      if (presetRef.current.arp.noteRepeat && activeTabRef.current === 'PADS') {
        if (note === null) {
          repeatHeldRef.current.delete(pointerId);
        } else {
          repeatHeldRef.current.set(pointerId, { channel, note, velocity });
        }
        syncActiveNotes();
        return;
      }
      const events = trackerRef.current.move(pointerId, channel, note, velocity);
      if (events.length === 0) return;
      for (const msg of events) {
        dispatchMidi(msg);
      }
      syncActiveNotes();
    },
    [dispatchMidi, syncActiveNotes]
  );

  const handleNoteRelease = useCallback(
    (pointerId: number) => {
      if (arpKeysPointerRef.current.has(pointerId)) {
        arpKeysPointerRef.current.delete(pointerId);
        if (!presetRef.current.arp.latch) {
          const next = Array.from(new Set(arpKeysPointerRef.current.values()));
          arpHeldNotesRef.current = next;
          setArpActiveNotes(next);
        }
        return;
      }
      if (repeatHeldRef.current.has(pointerId)) {
        repeatHeldRef.current.delete(pointerId);
        syncActiveNotes();
        return;
      }
      const events = trackerRef.current.release(pointerId);
      if (events.length === 0) return;
      for (const msg of events) {
        dispatchMidi(msg);
      }
      syncActiveNotes();
    },
    [dispatchMidi, syncActiveNotes]
  );

  // Clear queued MPE init timers on unmount
  useEffect(() => {
    return () => {
      mpeInitTimersRef.current.forEach((id) => window.clearTimeout(id));
      mpeInitTimersRef.current = [];
    };
  }, []);

  // Safe, staggered MPE toggle (never floods USB MIDI with 90 synchronous bytes)
  const handleToggleMpe = useCallback(() => {
    releaseAllNotes();
    mpeInitTimersRef.current.forEach((id) => window.clearTimeout(id));
    mpeInitTimersRef.current = [];

    const nextEnabled = !presetRef.current.mpe.enabled;
    const bendRange = presetRef.current.mpe.bendRange;
    setPreset((prev) => ({ ...prev, mpe: { ...prev.mpe, enabled: nextEnabled } }));

    if (nextEnabled) {
      // Configure Lower Zone MCM (CH 1 -> 14 member channels) + Bend Range gently spaced
      const batches: MidiBytes[][] = [
        buildMpeZoneRpn(14),
        buildPitchBendRangeRpn(1, 2),
        buildPitchBendRangeRpn(2, bendRange),
      ];
      batches.forEach((msgs, idx) => {
        const tid = window.setTimeout(() => {
          for (const msg of msgs) {
            transportRef.current?.send(msg);
          }
        }, idx * 8);
        mpeInitTimersRef.current.push(tid);
      });
    } else {
      for (const msg of buildMpeZoneRpn(0)) {
        transportRef.current?.send(msg);
      }
    }
  }, [releaseAllNotes]);

  const handleMpeDown = useCallback(
    (pointerId: number, note: number, velocity: number, normX: number, normY: number) => {
      const ch = mpeAllocRef.current.allocate(pointerId);
      const initCc74 = clamp7((1 - normY) * 127);
      mpeVoicesRef.current.set(pointerId, {
        channel: ch,
        note,
        startX: normX,
        startY: normY,
        lastTs: performance.now(),
        lastPb: 0,
        lastCc74: initCc74,
        lastAt: 0,
      });
      dispatchMidi(buildPitchBendSemitones(ch, 0, presetRef.current.mpe.bendRange));
      dispatchMidi(buildCC(ch, 74, initCc74));
      dispatchMidi(buildNoteOn(ch, note, velocity));
      syncActiveNotes();
      syncMpeVoicesUi();
    },
    [dispatchMidi, syncActiveNotes, syncMpeVoicesUi]
  );

  const handleMpeMove = useCallback(
    (pointerId: number, normX: number, normY: number) => {
      const voice = mpeVoicesRef.current.get(pointerId);
      if (!voice) return;
      const now = performance.now();
      if (now - voice.lastTs < 16) return;
      voice.lastTs = now;

      const bendRange = presetRef.current.mpe.bendRange;
      const semitones = Math.round((normX - voice.startX) * bendRange * 0.5 * 10) / 10;
      const cc74 = clamp7((1 - normY) * 127);
      const pressure = clamp7(normY * 127);

      let changed = false;
      if (semitones !== voice.lastPb) {
        voice.lastPb = semitones;
        changed = true;
        dispatchMidi(buildPitchBendSemitones(voice.channel, semitones, bendRange));
      }
      if (cc74 !== voice.lastCc74) {
        voice.lastCc74 = cc74;
        changed = true;
        dispatchMidi(buildCC(voice.channel, 74, cc74));
      }
      if (pressure !== voice.lastAt) {
        voice.lastAt = pressure;
        changed = true;
        dispatchMidi(buildChannelPressure(voice.channel, pressure));
      }
      if (changed) {
        syncMpeVoicesUi();
      }
    },
    [dispatchMidi, syncMpeVoicesUi]
  );

  const handleMpeUp = useCallback(
    (pointerId: number) => {
      const voice = mpeVoicesRef.current.get(pointerId);
      if (!voice) return;
      mpeVoicesRef.current.delete(pointerId);
      mpeAllocRef.current.release(pointerId);
      dispatchMidi(buildNoteOff(voice.channel, voice.note));
      dispatchMidi(buildPitchBendSemitones(voice.channel, 0, presetRef.current.mpe.bendRange));
      syncActiveNotes();
      syncMpeVoicesUi();
    },
    [dispatchMidi, syncActiveNotes, syncMpeVoicesUi]
  );

  const handleKeysModCc = useCallback(
    (channel: number, cc: number, value: number) => {
      dispatchMidi(buildCC(channel, cc, value));
    },
    [dispatchMidi]
  );

  const handleKeysPitchBend = useCallback(
    (channel: number, semitoneOffset: number, bendRange: number) => {
      dispatchMidi(buildPitchBendSemitones(channel, semitoneOffset, bendRange));
    },
    [dispatchMidi]
  );

  // XY axis-lock handler
  useEffect(() => {
    xyLastSentRef.current = { x: null, y: null };
  }, [preset.globalChannel, preset.xy.channel, preset.xy.xCc, preset.xy.yCc]);

  const handleChangeXy = useCallback(
    (channel: number, xCc: number, xVal: number, yCc: number, yVal: number) => {
      const result = computeXyUpdate({
        mode: xyAxisMode,
        prev: xyValueRef.current,
        nextRaw: { x: xVal, y: yVal },
        channel,
        xCc,
        yCc,
        lastSent: xyLastSentRef.current,
      });
      xyValueRef.current = result.next;
      xyLastSentRef.current = result.lastSent;
      setXyValue(result.next);
      for (const msg of result.messages) {
        dispatchMidi(msg);
      }
    },
    [dispatchMidi, xyAxisMode]
  );

  const handleChangeFader = useCallback(
    (index: number, channel: number, cc: number, value: number) => {
      setFaderValues((prev) => {
        if (prev[index] === value) return prev;
        const next = prev.slice();
        next[index] = value;
        return next;
      });
      dispatchMidi(buildCC(channel, cc, value));
    },
    [dispatchMidi]
  );

  // MCU action handlers
  const handleMcuNote = useCallback(
    (note: number, pressed: boolean) => {
      dispatchMidi(buildMcuNote(note, pressed));
      // Optimistically toggle local state only when no MIDI IN feedback port is connected
      if (!selectedInputId) {
        setMcuState((prev) => {
          if (note === MCU_NOTES.REW) {
            return prev.transport.rew === pressed
              ? prev
              : { ...prev, transport: { ...prev.transport, rew: pressed } };
          }
          if (note === MCU_NOTES.FF) {
            return prev.transport.ff === pressed
              ? prev
              : { ...prev, transport: { ...prev.transport, ff: pressed } };
          }
          if (!pressed) return prev;
          if (note >= MCU_NOTES.REC_ARM_BASE && note < MCU_NOTES.REC_ARM_BASE + 8) {
            const idx = note - MCU_NOTES.REC_ARM_BASE;
            const strips = prev.strips.slice();
            strips[idx] = { ...strips[idx], recArm: !strips[idx].recArm };
            return { ...prev, strips };
          }
          if (note >= MCU_NOTES.SOLO_BASE && note < MCU_NOTES.SOLO_BASE + 8) {
            const idx = note - MCU_NOTES.SOLO_BASE;
            const strips = prev.strips.slice();
            strips[idx] = { ...strips[idx], solo: !strips[idx].solo };
            return { ...prev, strips };
          }
          if (note >= MCU_NOTES.MUTE_BASE && note < MCU_NOTES.MUTE_BASE + 8) {
            const idx = note - MCU_NOTES.MUTE_BASE;
            const strips = prev.strips.slice();
            strips[idx] = { ...strips[idx], mute: !strips[idx].mute };
            return { ...prev, strips };
          }
          if (note >= MCU_NOTES.SELECT_BASE && note < MCU_NOTES.SELECT_BASE + 8) {
            const idx = note - MCU_NOTES.SELECT_BASE;
            const strips = prev.strips.map((s, i) => ({ ...s, select: i === idx }));
            return { ...prev, strips };
          }
          const t = prev.transport;
          if (note === MCU_NOTES.PLAY) {
            return { ...prev, transport: { ...t, play: true, stop: false } };
          }
          if (note === MCU_NOTES.STOP) {
            return { ...prev, transport: { ...t, stop: true, play: false, rec: false } };
          }
          if (note === MCU_NOTES.REC) {
            return { ...prev, transport: { ...t, rec: !t.rec } };
          }
          if (note === MCU_NOTES.CYCLE) {
            return { ...prev, transport: { ...t, cycle: !t.cycle } };
          }
          return prev;
        });
      }
    },
    [dispatchMidi, selectedInputId]
  );

  const handleMcuFader = useCallback(
    (stripIndex: number, value14: number) => {
      setMcuState((prev) => {
        const next = prev.strips.slice();
        next[stripIndex] = { ...next[stripIndex], fader: value14 };
        return { ...prev, strips: next };
      });
      dispatchMidi(buildMcuFader(stripIndex, value14));
    },
    [dispatchMidi]
  );

  const handleMcuTouch = useCallback(
    (stripIndex: number, touched: boolean) => {
      setMcuState((prev) => {
        const next = prev.strips.slice();
        next[stripIndex] = { ...next[stripIndex], touched };
        return { ...prev, strips: next };
      });
      dispatchMidi(buildMcuNote(MCU_NOTES.FADER_TOUCH_BASE + stripIndex, touched));
    },
    [dispatchMidi]
  );

  const handleUpdatePreset = useCallback(
    (updater: (prev: MidiPreset) => MidiPreset) => {
      setPreset((prev) => updater(prev));
      setPresetNotice(null);
    },
    []
  );

  // BTNS handlers
  const flashButtonLed = useCallback((id: number, ms = 160) => {
    const existing = btnFlashTimersRef.current.get(id);
    if (existing !== undefined) window.clearTimeout(existing);
    setBtnFlashStates((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    const tid = window.setTimeout(() => {
      btnFlashTimersRef.current.delete(id);
      setBtnFlashStates((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, ms);
    btnFlashTimersRef.current.set(id, tid);
  }, []);

  const handleButtonDown = useCallback(
    (btn: HardwareButtonConfig) => {
      const ch = resolveChannel(btn.channel, presetRef.current.globalChannel);
      if (btn.mode === 'momentary') {
        setBtnMomentaryStates((prev) => {
          const next = new Set(prev);
          next.add(btn.id);
          return next;
        });
        if (btn.type === 'cc') {
          dispatchMidi(buildCC(ch, btn.number, btn.onValue));
        } else if (btn.type === 'note') {
          btnMomentaryNotesRef.current.set(btn.id, { channel: ch, note: btn.number });
          dispatchMidi(buildNoteOn(ch, btn.number, btn.onValue));
        } else {
          dispatchMidi(buildProgramChange(ch, btn.number));
        }
        return;
      }

      if (btn.mode === 'toggle') {
        if (btn.type === 'pc') {
          dispatchMidi(buildProgramChange(ch, btn.number));
          flashButtonLed(btn.id, 180);
          return;
        }
        setBtnToggleStates((prev) => {
          const nextOn = !prev[btn.id];
          if (btn.type === 'cc') {
            dispatchMidi(buildCC(ch, btn.number, nextOn ? btn.onValue : btn.offValue));
          } else {
            dispatchMidi(
              nextOn ? buildNoteOn(ch, btn.number, btn.onValue) : buildNoteOff(ch, btn.number)
            );
          }
          return { ...prev, [btn.id]: nextOn };
        });
        return;
      }

      // Trigger mode
      flashButtonLed(btn.id, 160);
      if (btn.type === 'cc') {
        dispatchMidi(buildCC(ch, btn.number, btn.onValue));
      } else if (btn.type === 'pc') {
        dispatchMidi(buildProgramChange(ch, btn.number));
      } else {
        dispatchMidi(buildNoteOn(ch, btn.number, btn.onValue));
        const existing = btnTriggerNoteTimersRef.current.get(btn.id);
        if (existing !== undefined) window.clearTimeout(existing);
        const tid = window.setTimeout(() => {
          btnTriggerNoteTimersRef.current.delete(btn.id);
          dispatchMidi(buildNoteOff(ch, btn.number));
        }, 120);
        btnTriggerNoteTimersRef.current.set(btn.id, tid);
      }
    },
    [dispatchMidi, flashButtonLed]
  );

  const handleButtonUp = useCallback(
    (btn: HardwareButtonConfig) => {
      if (btn.mode !== 'momentary') return;
      const ch = resolveChannel(btn.channel, presetRef.current.globalChannel);
      setBtnMomentaryStates((prev) => {
        if (!prev.has(btn.id)) return prev;
        const next = new Set(prev);
        next.delete(btn.id);
        return next;
      });
      if (btn.type === 'cc') {
        dispatchMidi(buildCC(ch, btn.number, btn.offValue));
      } else if (btn.type === 'note') {
        btnMomentaryNotesRef.current.delete(btn.id);
        dispatchMidi(buildNoteOff(ch, btn.number));
      }
    },
    [dispatchMidi]
  );

  const handleUpdateButton = useCallback(
    (id: number, patch: Partial<HardwareButtonConfig>) => {
      handleUpdatePreset((prev) => ({
        ...prev,
        buttons: prev.buttons.map((b) => (b.id === id ? { ...b, ...patch } : b)),
      }));
    },
    [handleUpdatePreset]
  );

  const handleResetButtons = useCallback(() => {
    releaseButtonMomentaries();
    setBtnToggleStates({});
    handleUpdatePreset((prev) => ({
      ...prev,
      buttons: createDefaultButtonsPreset(),
    }));
  }, [handleUpdatePreset, releaseButtonMomentaries]);

  // MOD handlers
  const handleToggleModMaster = useCallback(() => {
    handleUpdatePreset((prev) => ({
      ...prev,
      mod: { ...prev.mod, masterRun: !prev.mod.masterRun },
    }));
  }, [handleUpdatePreset]);

  const handleSyncModPhases = useCallback(() => {
    modRuntimeRef.current.forEach((rt) => {
      rt.phase01 = 0;
      rt.lastCycleStep = -1;
      rt.lastSentCc = null;
    });
    setModLiveSlots(
      presetRef.current.mod.slots.map((s) => ({
        phase01: (s.phaseDeg / 360) % 1,
        ccValue: s.offset,
      }))
    );
  }, []);

  const handleUpdateModMorph = useCallback(
    (morphRateX: number, morphDepthY: number) => {
      handleUpdatePreset((prev) => ({
        ...prev,
        mod: { ...prev.mod, morphRateX, morphDepthY },
      }));
    },
    [handleUpdatePreset]
  );

  const handleUpdateModSlot = useCallback(
    (id: number, patch: Partial<ModSlotConfig>) => {
      handleUpdatePreset((prev) => ({
        ...prev,
        mod: {
          ...prev.mod,
          slots: prev.mod.slots.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        },
      }));
      if (patch.offset !== undefined && !presetRef.current.mod.masterRun) {
        setModLiveSlots((prev) =>
          prev.map((live, idx) => (idx === id ? { ...live, ccValue: patch.offset! } : live))
        );
      }
    },
    [handleUpdatePreset]
  );

  const handleUpdateMod = useCallback(
    (patch: Partial<ModMatrixPreset>) => {
      handleUpdatePreset((prev) => ({
        ...prev,
        mod: { ...prev.mod, ...patch },
      }));
    },
    [handleUpdatePreset]
  );

  const handleToggleAudioPreview = useCallback(() => {
    setAudioPreviewEnabled((prev) => {
      const next = !prev;
      synthRef.current?.setEnabled(next);
      return next;
    });
  }, []);

  const handleExportPreset = useCallback(() => {
    const json = serializePreset(preset);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safeName = (preset.name || 'preset').replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase();
    const link = document.createElement('a');
    link.href = url;
    link.download = `flat-midi-${safeName}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setPresetNotice({ type: 'ok', text: `Экспортирован пресет "${preset.name}"` });
  }, [preset]);

  const handleImportPresetText = useCallback(
    (raw: string) => {
      const result = parsePreset(raw);
      if (!result.ok) {
        setPresetNotice({ type: 'error', text: `Ошибка импорта: ${result.error}` });
        return;
      }
      releaseAllNotes();
      setPreset(result.preset);
      setPresetNotice({ type: 'ok', text: `Импортирован пресет "${result.preset.name}"` });
    },
    [releaseAllNotes]
  );

  const handleResetPreset = useCallback(() => {
    setSeqPlaying(false);
    releaseAllNotes();
    setPreset(clonePreset(DEFAULT_PRESET));
    setPresetNotice({ type: 'ok', text: 'Сброшено к настройкам по умолчанию' });
  }, [releaseAllNotes]);

  return (
    <div
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
      className="h-[100dvh] w-screen bg-[var(--c-chassis)] text-[var(--c-fg)] flex flex-col overflow-hidden"
    >
      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        usbStatus={usbStatus}
        sensorsActiveCount={sensorsActiveCount}
        arpRunning={preset.arp.enabled || preset.arp.noteRepeat}
        seqRunning={seqPlaying}
        modRunning={preset.mod.masterRun && hasEnabledModSlot}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        pwa={pwa}
        onPanic={handlePanic}
      />

      <main
        data-tab={activeTab}
        data-active-notes={activeNotes.size}
        className="flex-1 min-h-0 w-full bg-[var(--c-chassis)] overflow-hidden"
      >
        {activeTab === 'PADS' && (
          <PadsView
            preset={preset}
            activeNotes={activeNotes}
            repeatPulseNotes={repeatPulseNotes}
            onChangeBaseNote={(baseNote) => {
              releaseAllNotes();
              handleUpdatePreset((prev) => ({
                ...prev,
                pads: { ...prev.pads, baseNote },
              }));
            }}
            onToggleNoteRepeat={() => {
              repeatHeldRef.current.clear();
              clearRepeatPulse();
              handleUpdatePreset((prev) => ({
                ...prev,
                arp: { ...prev.arp, noteRepeat: !prev.arp.noteRepeat },
              }));
            }}
            onNotePress={handleNotePress}
            onNoteMove={handleNoteMove}
            onNoteRelease={handleNoteRelease}
          />
        )}

        {activeTab === 'KEYS' && (
          <KeysView
            preset={preset}
            activeNotes={activeNotes}
            arpPlayingNote={arpPulse.on && !arpPulse.skipped ? arpPulse.note : null}
            mpeVoices={mpeVoicesUi}
            resetToken={keysResetToken}
            onChangeOctave={(startOctave) => {
              releaseAllNotes();
              handleUpdatePreset((prev) => ({
                ...prev,
                keys: { ...prev.keys, startOctave },
              }));
            }}
            onChangeOctaves={(octaves) => {
              releaseAllNotes();
              handleUpdatePreset((prev) => ({
                ...prev,
                keys: { ...prev.keys, octaves },
              }));
            }}
            onChangeExprMode={(exprMode) => {
              releaseAllNotes();
              handleUpdatePreset((prev) => ({
                ...prev,
                keys: { ...prev.keys, exprMode },
              }));
            }}
            onToggleMpe={handleToggleMpe}
            onModCc={handleKeysModCc}
            onPitchBend={handleKeysPitchBend}
            onMpeDown={handleMpeDown}
            onMpeMove={handleMpeMove}
            onMpeUp={handleMpeUp}
            onNotePress={handleNotePress}
            onNoteMove={handleNoteMove}
            onNoteRelease={handleNoteRelease}
          />
        )}

        {activeTab === 'XY' && (
          <XyView
            preset={preset}
            xyValue={xyValue}
            axisMode={xyAxisMode}
            onChangeAxisMode={(mode) => setXyAxisMode(mode)}
            onChangeXy={handleChangeXy}
            onToggleHold={() =>
              handleUpdatePreset((prev) => ({
                ...prev,
                xy: { ...prev.xy, hold: !prev.xy.hold },
              }))
            }
            onNotePress={handleNotePress}
            onNoteRelease={handleNoteRelease}
          />
        )}

        {activeTab === 'FADERS' && (
          <FadersView
            preset={preset}
            values={faderValues}
            onChangeFader={handleChangeFader}
          />
        )}

        {activeTab === 'CHORDS' && (
          <ChordsView
            preset={preset}
            onUpdateChords={(patch) =>
              handleUpdatePreset((prev) => ({
                ...prev,
                chords: { ...prev.chords, ...patch },
              }))
            }
            onChordNoteOn={handleNotePress}
            onChordNoteOff={handleNoteRelease}
          />
        )}

        {activeTab === 'STRINGS' && (
          <StringsView
            preset={preset}
            onUpdateStrings={(patch) => {
              releaseAllNotes();
              handleUpdatePreset((prev) => ({
                ...prev,
                strings: { ...prev.strings, ...patch },
              }));
            }}
            onNotePress={handleNotePress}
            onNoteMove={handleNoteMove}
            onNoteRelease={handleNoteRelease}
          />
        )}

        {activeTab === 'ARP' && (
          <ArpView
            preset={preset}
            arpActiveNotes={arpActiveNotes}
            arpPulse={arpPulse}
            onUpdateBpm={(bpm) => handleUpdatePreset((prev) => ({ ...prev, bpm }))}
            onUpdateArp={(patch) =>
              handleUpdatePreset((prev) => ({
                ...prev,
                arp: { ...prev.arp, ...patch },
              }))
            }
            onTriggerArpKeyDown={(note) => {
              const next = arpHeldNotesRef.current.includes(note)
                ? preset.arp.latch
                  ? arpHeldNotesRef.current.filter((n) => n !== note)
                  : arpHeldNotesRef.current
                : [...arpHeldNotesRef.current, note];
              arpHeldNotesRef.current = next;
              setArpActiveNotes(next);
            }}
            onTriggerArpKeyUp={(note) => {
              const next = arpHeldNotesRef.current.filter((n) => n !== note);
              arpHeldNotesRef.current = next;
              setArpActiveNotes(next);
            }}
            onClearLatch={() => {
              arpHeldNotesRef.current = [];
              setArpActiveNotes([]);
              setArpPulse(EMPTY_ARP_PULSE);
              releaseArpNote();
            }}
          />
        )}

        {activeTab === 'SEQ' && (
          <SequencerView
            preset={preset}
            isPlaying={seqPlaying}
            currentStep={seqCurrentStep}
            seqFlash={seqFlash}
            onTogglePlay={() => setSeqPlaying((prev) => !prev)}
            onUpdateBpm={(bpm) => handleUpdatePreset((prev) => ({ ...prev, bpm }))}
            onUpdateSequencer={(updater) =>
              handleUpdatePreset((prev) => ({
                ...prev,
                sequencer: updater(prev.sequencer),
              }))
            }
            onClearPattern={() =>
              handleUpdatePreset((prev) => ({
                ...prev,
                sequencer: {
                  ...createDefaultSequencerPreset(),
                  length: prev.sequencer.length,
                  swing: prev.sequencer.swing,
                  tracks: prev.sequencer.tracks.map((tr) => ({
                    ...tr,
                    steps: Array<boolean>(16).fill(false),
                  })),
                },
              }))
            }
          />
        )}

        {activeTab === 'MOD' && (
          <ModView
            preset={preset}
            liveSlots={modLiveSlots}
            theme={theme}
            onToggleMaster={handleToggleModMaster}
            onSyncPhases={handleSyncModPhases}
            onUpdateMorph={handleUpdateModMorph}
            onUpdateSlot={handleUpdateModSlot}
            onUpdateMod={handleUpdateMod}
          />
        )}

        {activeTab === 'BTNS' && (
          <ButtonsView
            preset={preset}
            toggleStates={btnToggleStates}
            momentaryStates={btnMomentaryStates}
            flashStates={btnFlashStates}
            onButtonDown={handleButtonDown}
            onButtonUp={handleButtonUp}
            onUpdateButton={handleUpdateButton}
            onResetButtons={handleResetButtons}
          />
        )}

        {activeTab === 'SENSORS' && (
          <SensorsView
            preset={preset}
            capabilities={sensorCapabilities}
            telemetry={sensorTelemetry}
            onToggleSensor={(key) => {
              if (key === 'hit' && preset.sensors.hit.enabled) {
                releaseHitNote();
              }
              handleUpdatePreset((prev) => ({
                ...prev,
                sensors: {
                  ...prev.sensors,
                  [key]: {
                    ...prev.sensors[key],
                    enabled: !prev.sensors[key].enabled,
                  },
                },
              }));
            }}
            onUpdateContinuous={(key, patch) =>
              handleUpdatePreset((prev) => ({
                ...prev,
                sensors: {
                  ...prev.sensors,
                  [key]: { ...prev.sensors[key], ...patch },
                },
              }))
            }
            onUpdateHit={(patch) =>
              handleUpdatePreset((prev) => ({
                ...prev,
                sensors: {
                  ...prev.sensors,
                  hit: { ...prev.sensors.hit, ...patch },
                },
              }))
            }
            onUpdateProximity={(patch) =>
              handleUpdatePreset((prev) => ({
                ...prev,
                sensors: {
                  ...prev.sensors,
                  proximity: { ...prev.sensors.proximity, ...patch },
                },
              }))
            }
            onCalibrateOrientation={calibrateOrientation}
          />
        )}

        {activeTab === 'MCU' && (
          <McuView
            mcuState={mcuState}
            midiInConnected={selectedInputId !== null}
            onMcuNote={handleMcuNote}
            onMcuFader={handleMcuFader}
            onMcuTouch={handleMcuTouch}
            onShiftBank={(delta) =>
              setMcuState((prev) => ({
                ...prev,
                bankOffset: Math.max(0, prev.bankOffset + delta),
              }))
            }
          />
        )}

        {activeTab === 'SET' && (
          <SettingsView
            preset={preset}
            onUpdatePreset={handleUpdatePreset}
            usbStatus={usbStatus}
            usbError={usbError}
            ports={ports}
            selectedPortId={selectedPortId}
            onSelectPort={(portId) => {
              releaseAllNotes();
              transportRef.current?.selectPort(portId);
            }}
            inputPorts={inputPorts}
            selectedInputId={selectedInputId}
            onSelectInputPort={(inputId) => {
              transportRef.current?.selectInputPort(inputId);
            }}
            onRefreshPorts={() => {
              void transportRef.current?.refresh();
            }}
            audioPreviewEnabled={audioPreviewEnabled}
            onToggleAudioPreview={handleToggleAudioPreview}
            lastMidiMessage={lastMidiMessage}
            activeNoteCount={activeNotes.size}
            presetNotice={presetNotice}
            onExportPreset={handleExportPreset}
            onImportPresetText={handleImportPresetText}
            onResetPreset={handleResetPreset}
            pwa={pwa}
            theme={theme}
            onSelectTheme={setTheme}
          />
        )}
      </main>
      <OfflineIndicator />
    </div>
  );
}
