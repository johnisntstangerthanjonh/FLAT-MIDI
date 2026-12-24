import type { MidiBytes } from './protocol';

export type UsbMidiStatus = 'unsupported' | 'denied' | 'disconnected' | 'connected';

export interface MidiPortInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export interface WebMidiCallbacks {
  onStatusChange: (status: UsbMidiStatus, error: string | null) => void;
  onPortsChange: (ports: MidiPortInfo[], selectedPortId: string | null) => void;
  onInputPortsChange?: (ports: MidiPortInfo[], selectedInputId: string | null) => void;
  onMidiMessage?: (data: Uint8Array) => void;
  onActiveDisconnect: () => void;
}

export class WebMidiTransport {
  private access: MIDIAccess | null = null;
  private selectedPortId: string | null = null;
  private preferredPortId: string | null = null;
  private preferredPortName: string | null = null;

  private selectedInputId: string | null = null;
  private preferredInputId: string | null = null;
  private preferredInputName: string | null = null;

  private status: UsbMidiStatus = 'disconnected';
  private callbacks: WebMidiCallbacks;

  constructor(callbacks: WebMidiCallbacks) {
    this.callbacks = callbacks;
  }

  async init(): Promise<void> {
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      this.setStatus('unsupported', 'Web MIDI API недоступен в этом браузере (используйте Chrome/Edge)');
      this.callbacks.onPortsChange([], null);
      this.callbacks.onInputPortsChange?.([], null);
      return;
    }

    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      this.access = access;
      access.onstatechange = this.handleStateChange;
      this.syncPorts(false);
    } catch {
      this.setStatus('denied', 'Доступ к MIDI-устройствам отклонён');
      this.callbacks.onPortsChange([], null);
      this.callbacks.onInputPortsChange?.([], null);
    }
  }

  dispose(): void {
    this.detachInputListener();
    if (this.access) {
      this.access.onstatechange = null;
      this.access = null;
    }
    this.selectedPortId = null;
    this.selectedInputId = null;
  }

  getPorts(): MidiPortInfo[] {
    if (!this.access) return [];
    const list: MidiPortInfo[] = [];
    this.access.outputs.forEach((port) => {
      if (port.state === 'connected') {
        list.push({
          id: port.id,
          name: port.name || `MIDI OUT ${port.id}`,
          manufacturer: port.manufacturer || '',
          state: port.state,
        });
      }
    });
    return list;
  }

  getInputPorts(): MidiPortInfo[] {
    if (!this.access) return [];
    const list: MidiPortInfo[] = [];
    this.access.inputs.forEach((port) => {
      if (port.state === 'connected') {
        list.push({
          id: port.id,
          name: port.name || `MIDI IN ${port.id}`,
          manufacturer: port.manufacturer || '',
          state: port.state,
        });
      }
    });
    return list;
  }

  getSelectedPortId(): string | null {
    return this.selectedPortId;
  }

  getSelectedInputId(): string | null {
    return this.selectedInputId;
  }

  selectPort(portId: string | null): void {
    this.selectedPortId = portId;
    if (portId && this.access) {
      const port = this.access.outputs.get(portId);
      if (port && port.state === 'connected') {
        this.preferredPortId = port.id;
        this.preferredPortName = port.name || null;
        this.safeOpenPort(port);
        this.setStatus('connected', null);
      } else {
        this.selectedPortId = null;
        this.setStatus('disconnected', null);
      }
    } else {
      this.preferredPortId = null;
      this.preferredPortName = null;
      this.setStatus('disconnected', null);
    }
    this.callbacks.onPortsChange(this.getPorts(), this.selectedPortId);
  }

  selectInputPort(portId: string | null): void {
    this.detachInputListener();
    this.selectedInputId = portId;
    if (portId && this.access) {
      const port = this.access.inputs.get(portId);
      if (port && port.state === 'connected') {
        this.preferredInputId = port.id;
        this.preferredInputName = port.name || null;
        this.attachInputListener(port);
      } else {
        this.selectedInputId = null;
      }
    } else {
      this.preferredInputId = null;
      this.preferredInputName = null;
    }
    this.callbacks.onInputPortsChange?.(this.getInputPorts(), this.selectedInputId);
  }

  async refresh(): Promise<void> {
    if (!this.access) {
      await this.init();
      return;
    }
    this.syncPorts(false);
  }

  send(bytes: MidiBytes): boolean {
    if (!this.access || !this.selectedPortId) return false;
    const port = this.access.outputs.get(this.selectedPortId);
    if (!port || port.state !== 'connected') {
      this.handleActiveLost();
      return false;
    }
    try {
      port.send(bytes);
      return true;
    } catch {
      // Only treat as disconnect if the underlying port is no longer connected
      if (port.state !== 'connected') {
        this.handleActiveLost();
      }
      return false;
    }
  }

  private handleIncomingMidi = (event: MIDIMessageEvent): void => {
    if (event.data && event.data.length > 0) {
      this.callbacks.onMidiMessage?.(event.data);
    }
  };

  private attachInputListener(port: MIDIInput): void {
    this.safeOpenPort(port);
    port.onmidimessage = this.handleIncomingMidi;
  }

  private detachInputListener(): void {
    if (!this.access || !this.selectedInputId) return;
    const port = this.access.inputs.get(this.selectedInputId);
    if (port) {
      port.onmidimessage = null;
    }
  }

  private handleStateChange = (event: MIDIConnectionEvent): void => {
    const port = event.port;
    if (!port) return;
    if (port.type === 'output') {
      const wasSelected = port.id === this.selectedPortId && port.state === 'disconnected';
      this.syncPorts(wasSelected);
    } else if (port.type === 'input') {
      this.syncInputPorts();
    }
  };

  private handleActiveLost(): void {
    const hadPort = this.selectedPortId !== null;
    this.selectedPortId = null;
    if (hadPort) {
      this.callbacks.onActiveDisconnect();
    }
    this.setStatus('disconnected', null);
    this.callbacks.onPortsChange(this.getPorts(), null);
  }

  private syncPorts(triggerDisconnectCallback: boolean): void {
    const ports = this.getPorts();

    if (triggerDisconnectCallback) {
      this.callbacks.onActiveDisconnect();
    }

    if (this.selectedPortId && ports.some((p) => p.id === this.selectedPortId)) {
      this.setStatus('connected', null);
      this.callbacks.onPortsChange(ports, this.selectedPortId);
      this.syncInputPorts();
      return;
    }

    let target: MidiPortInfo | undefined;
    if (this.preferredPortId) {
      target = ports.find((p) => p.id === this.preferredPortId);
    }
    if (!target && this.preferredPortName) {
      target = ports.find((p) => p.name === this.preferredPortName);
    }
    if (!target && ports.length > 0) {
      target = ports[0];
    }

    if (target && this.access) {
      const output = this.access.outputs.get(target.id);
      if (output && output.state === 'connected') {
        this.selectedPortId = target.id;
        this.preferredPortId = target.id;
        this.preferredPortName = target.name;
        this.safeOpenPort(output);
        this.setStatus('connected', null);
        this.callbacks.onPortsChange(ports, this.selectedPortId);
        this.syncInputPorts();
        return;
      }
    }

    this.selectedPortId = null;
    this.setStatus('disconnected', null);
    this.callbacks.onPortsChange(ports, null);
    this.syncInputPorts();
  }

  private syncInputPorts(): void {
    const inputs = this.getInputPorts();
    if (this.selectedInputId && inputs.some((p) => p.id === this.selectedInputId)) {
      this.callbacks.onInputPortsChange?.(inputs, this.selectedInputId);
      return;
    }

    this.detachInputListener();

    let target: MidiPortInfo | undefined;
    if (this.preferredInputId) {
      target = inputs.find((p) => p.id === this.preferredInputId);
    }
    if (!target && this.preferredInputName) {
      target = inputs.find((p) => p.name === this.preferredInputName);
    }
    if (!target && inputs.length > 0) {
      target = inputs[0];
    }

    if (target && this.access) {
      const input = this.access.inputs.get(target.id);
      if (input && input.state === 'connected') {
        this.selectedInputId = target.id;
        this.preferredInputId = target.id;
        this.preferredInputName = target.name;
        this.attachInputListener(input);
        this.callbacks.onInputPortsChange?.(inputs, this.selectedInputId);
        return;
      }
    }

    this.selectedInputId = null;
    this.callbacks.onInputPortsChange?.(inputs, null);
  }

  private safeOpenPort(port: MIDIPort): void {
    if (typeof port.open === 'function' && port.connection !== 'open') {
      void port.open().catch(() => {
        // Recover on next send/statechange
      });
    }
  }

  private setStatus(status: UsbMidiStatus, error: string | null): void {
    this.status = status;
    this.callbacks.onStatusChange(status, error);
  }

  getStatus(): UsbMidiStatus {
    return this.status;
  }
}
