export type HardwareButtonType = 'cc' | 'note' | 'pc';
export type HardwareButtonMode = 'momentary' | 'toggle' | 'trigger';

export interface HardwareButtonConfig {
  id: number;
  label: string;
  type: HardwareButtonType;
  mode: HardwareButtonMode;
  channel: number; // 0 = global, 1..16
  number: number; // CC#, Note#, or Program# (0..127)
  onValue: number; // 0..127
  offValue: number; // 0..127
}

export const BUTTON_COUNT = 16;

export function createDefaultButtonsPreset(): HardwareButtonConfig[] {
  return [
    { id: 0, label: 'SUSTAIN', type: 'cc', mode: 'momentary', channel: 0, number: 64, onValue: 127, offValue: 0 },
    { id: 1, label: 'MOD', type: 'cc', mode: 'momentary', channel: 0, number: 1, onValue: 127, offValue: 0 },
    { id: 2, label: 'PORTA', type: 'cc', mode: 'toggle', channel: 0, number: 65, onValue: 127, offValue: 0 },
    { id: 3, label: 'SOSTN', type: 'cc', mode: 'momentary', channel: 0, number: 66, onValue: 127, offValue: 0 },

    { id: 4, label: 'CUT HI', type: 'cc', mode: 'toggle', channel: 0, number: 74, onValue: 120, offValue: 40 },
    { id: 5, label: 'RES UP', type: 'cc', mode: 'toggle', channel: 0, number: 71, onValue: 108, offValue: 24 },
    { id: 6, label: 'REV ON', type: 'cc', mode: 'toggle', channel: 0, number: 91, onValue: 96, offValue: 0 },
    { id: 7, label: 'CHORUS', type: 'cc', mode: 'toggle', channel: 0, number: 93, onValue: 96, offValue: 0 },

    { id: 8, label: 'MUTE', type: 'cc', mode: 'toggle', channel: 0, number: 7, onValue: 0, offValue: 100 },
    { id: 9, label: 'PAN L', type: 'cc', mode: 'toggle', channel: 0, number: 10, onValue: 16, offValue: 64 },
    { id: 10, label: 'PAN R', type: 'cc', mode: 'toggle', channel: 0, number: 10, onValue: 112, offValue: 64 },
    { id: 11, label: 'RESET', type: 'cc', mode: 'trigger', channel: 0, number: 121, onValue: 0, offValue: 0 },

    { id: 12, label: 'PROG 1', type: 'pc', mode: 'trigger', channel: 0, number: 0, onValue: 127, offValue: 0 },
    { id: 13, label: 'PROG 2', type: 'pc', mode: 'trigger', channel: 0, number: 1, onValue: 127, offValue: 0 },
    { id: 14, label: 'PROG 3', type: 'pc', mode: 'trigger', channel: 0, number: 2, onValue: 127, offValue: 0 },
    { id: 15, label: 'PROG 4', type: 'pc', mode: 'trigger', channel: 0, number: 3, onValue: 127, offValue: 0 },
  ];
}

export function cloneButtonsPreset(buttons: HardwareButtonConfig[]): HardwareButtonConfig[] {
  return buttons.map((b) => ({ ...b }));
}

export function isValidButtonConfig(value: unknown): value is HardwareButtonConfig {
  if (!value || typeof value !== 'object') return false;
  const b = value as Record<string, unknown>;
  const validType = b.type === 'cc' || b.type === 'note' || b.type === 'pc';
  const validMode = b.mode === 'momentary' || b.mode === 'toggle' || b.mode === 'trigger';
  const isInt = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
  return (
    isInt(b.id, 0, BUTTON_COUNT - 1) &&
    typeof b.label === 'string' &&
    b.label.length <= 10 &&
    validType &&
    validMode &&
    isInt(b.channel, 0, 16) &&
    isInt(b.number, 0, 127) &&
    isInt(b.onValue, 0, 127) &&
    isInt(b.offValue, 0, 127)
  );
}
