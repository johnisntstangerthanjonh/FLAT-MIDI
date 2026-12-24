import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SensorTelemetry } from '../components/SensorsView';
import {
  detectSensorCapabilities,
  requestMotionPermission,
  requestOrientationPermission,
  type SensorCapabilities,
} from '../midi/sensorCapabilities';
import {
  evaluateHit,
  mapProximityBinary,
  normalizeAngle,
  normalizeUnipolar,
  stepContinuousCc,
  wrapAngleDelta,
  type ContinuousState,
  type SensorsPreset,
} from '../midi/sensorEngine';
import { buildNoteOff, resolveChannel, type MidiBytes } from '../midi/protocol';

interface GenericSensorLike {
  start: () => void;
  stop: () => void;
  addEventListener: (type: string, listener: EventListener) => void;
  removeEventListener: (type: string, listener: EventListener) => void;
  near?: boolean;
  illuminance?: number;
}

interface GenericSensorCtor {
  new (options?: { frequency?: number }): GenericSensorLike;
}

interface UseSensorsRuntimeOptions {
  sensors: SensorsPreset;
  globalChannel: number;
  dispatchMidi: (bytes: MidiBytes) => void;
}

const INITIAL_TELEMETRY: SensorTelemetry = {
  orientationActive: false,
  orientationStatus: null,
  motionActive: false,
  motionStatus: null,
  proximityStatus: null,
  lightStatus: null,
  pitchDeg: null,
  rollDeg: null,
  yawDeg: null,
  pitchCc: 64,
  rollCc: 64,
  yawCc: 64,
  shakeMag: 0,
  shakeCc: 0,
  hitPeak: 0,
  hitFlashing: false,
  lastHitVelocity: 0,
  proximityNear: null,
  proximityCc: 0,
  lightLux: null,
  lightCc: 0,
};

export function useSensorsRuntime({
  sensors,
  globalChannel,
  dispatchMidi,
}: UseSensorsRuntimeOptions) {
  const capabilities: SensorCapabilities = useMemo(() => detectSensorCapabilities(), []);
  const [telemetry, setTelemetry] = useState<SensorTelemetry>(INITIAL_TELEMETRY);

  const sensorsRef = useRef(sensors);
  const globalChannelRef = useRef(globalChannel);
  const dispatchRef = useRef(dispatchMidi);

  useEffect(() => {
    sensorsRef.current = sensors;
    globalChannelRef.current = globalChannel;
    dispatchRef.current = dispatchMidi;
  }, [sensors, globalChannel, dispatchMidi]);

  const rawOrientRef = useRef<{ beta: number; gamma: number; alpha: number } | null>(null);
  const zeroOrientRef = useRef<{ beta: number; gamma: number; alpha: number }>({
    beta: 0,
    gamma: 0,
    alpha: 0,
  });

  const pitchStateRef = useRef<ContinuousState>({ smoothed: 0.5, lastCc: null });
  const rollStateRef = useRef<ContinuousState>({ smoothed: 0.5, lastCc: null });
  const yawStateRef = useRef<ContinuousState>({ smoothed: 0.5, lastCc: null });
  const shakeStateRef = useRef<ContinuousState>({ smoothed: 0, lastCc: null });
  const lightStateRef = useRef<ContinuousState>({ smoothed: 0, lastCc: null });
  const proxLastCcRef = useRef<number | null>(null);

  const lastHitMsRef = useRef<number>(0);
  const hitNoteOffTimerRef = useRef<number | null>(null);
  const hitFlashTimerRef = useRef<number | null>(null);
  const activeHitNoteRef = useRef<{ channel: number; note: number } | null>(null);

  const prevGravityRef = useRef<{ x: number; y: number; z: number } | null>(null);

  const releaseHitNote = useCallback(() => {
    if (hitNoteOffTimerRef.current !== null) {
      window.clearTimeout(hitNoteOffTimerRef.current);
      hitNoteOffTimerRef.current = null;
    }
    if (hitFlashTimerRef.current !== null) {
      window.clearTimeout(hitFlashTimerRef.current);
      hitFlashTimerRef.current = null;
    }
    if (activeHitNoteRef.current) {
      const { channel, note } = activeHitNoteRef.current;
      activeHitNoteRef.current = null;
      dispatchRef.current(buildNoteOff(channel, note));
      setTelemetry((prev) => ({ ...prev, hitFlashing: false }));
    }
  }, []);

  const calibrateOrientation = useCallback(() => {
    const raw = rawOrientRef.current;
    if (raw) {
      zeroOrientRef.current = { ...raw };
    }
    pitchStateRef.current = { smoothed: 0.5, lastCc: null };
    rollStateRef.current = { smoothed: 0.5, lastCc: null };
    yawStateRef.current = { smoothed: 0.5, lastCc: null };
    setTelemetry((prev) => ({
      ...prev,
      pitchDeg: 0,
      rollDeg: 0,
      yawDeg: 0,
      pitchCc: 64,
      rollCc: 64,
      yawCc: 64,
    }));
  }, []);

  // Orientation listener (Pitch, Roll, Yaw)
  const orientEnabled = sensors.pitch.enabled || sensors.roll.enabled || sensors.yaw.enabled;
  useEffect(() => {
    if (!orientEnabled || !capabilities.orientation) {
      setTelemetry((prev) => ({
        ...prev,
        orientationActive: false,
        orientationStatus: null,
      }));
      return;
    }

    let cancelled = false;
    let receivedData = false;
    let lastUiUpdate = 0;

    pitchStateRef.current.lastCc = null;
    rollStateRef.current.lastCc = null;
    yawStateRef.current.lastCc = null;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta === null && event.gamma === null && event.alpha === null) return;
      receivedData = true;

      const beta = event.beta ?? 0;
      const gamma = event.gamma ?? 0;
      const alpha = event.alpha ?? 0;
      rawOrientRef.current = { beta, gamma, alpha };

      const zero = zeroOrientRef.current;
      const dPitch = wrapAngleDelta(beta, zero.beta);
      const dRoll = wrapAngleDelta(gamma, zero.gamma);
      const dYaw = wrapAngleDelta(alpha, zero.alpha);

      const s = sensorsRef.current;
      const glb = globalChannelRef.current;

      const pStep = stepContinuousCc(
        normalizeAngle(dPitch, s.pitch.range, s.pitch.deadzone),
        s.pitch,
        resolveChannel(s.pitch.channel, glb),
        pitchStateRef.current
      );
      pitchStateRef.current = pStep.nextState;
      if (pStep.message) dispatchRef.current(pStep.message);

      const rStep = stepContinuousCc(
        normalizeAngle(dRoll, s.roll.range, s.roll.deadzone),
        s.roll,
        resolveChannel(s.roll.channel, glb),
        rollStateRef.current
      );
      rollStateRef.current = rStep.nextState;
      if (rStep.message) dispatchRef.current(rStep.message);

      const yStep = stepContinuousCc(
        normalizeAngle(dYaw, s.yaw.range, s.yaw.deadzone),
        s.yaw,
        resolveChannel(s.yaw.channel, glb),
        yawStateRef.current
      );
      yawStateRef.current = yStep.nextState;
      if (yStep.message) dispatchRef.current(yStep.message);

      const now = performance.now();
      if (now - lastUiUpdate >= 50) {
        lastUiUpdate = now;
        setTelemetry((prev) => ({
          ...prev,
          orientationActive: true,
          orientationStatus: null,
          pitchDeg: dPitch,
          rollDeg: dRoll,
          yawDeg: dYaw,
          pitchCc: pStep.cc,
          rollCc: rStep.cc,
          yawCc: yStep.cc,
        }));
      }
    };

    let waitTimer: number | null = null;
    void requestOrientationPermission().then((granted) => {
      if (cancelled) return;
      if (!granted) {
        setTelemetry((prev) => ({
          ...prev,
          orientationActive: false,
          orientationStatus: 'Нет разрешения браузера на ориентацию',
        }));
        return;
      }
      setTelemetry((prev) => ({
        ...prev,
        orientationActive: false,
        orientationStatus: 'Ожидание данных гироскопа...',
      }));
      window.addEventListener('deviceorientation', handleOrientation);
      waitTimer = window.setTimeout(() => {
        if (!cancelled && !receivedData) {
          setTelemetry((prev) => ({
            ...prev,
            orientationStatus: 'Нет данных от датчика ориентации',
          }));
        }
      }, 2000);
    });

    return () => {
      cancelled = true;
      if (waitTimer !== null) window.clearTimeout(waitTimer);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [orientEnabled, capabilities.orientation]);

  // Motion listener (Shake CC + Hit Note)
  const motionEnabled = sensors.shake.enabled || sensors.hit.enabled;
  useEffect(() => {
    if (!motionEnabled || !capabilities.motion) {
      releaseHitNote();
      setTelemetry((prev) => ({
        ...prev,
        motionActive: false,
        motionStatus: null,
      }));
      return;
    }

    let cancelled = false;
    let receivedData = false;
    let lastUiUpdate = 0;
    let peakDecay = 0;

    shakeStateRef.current.lastCc = null;

    const handleMotion = (event: DeviceMotionEvent) => {
      let ax = 0;
      let ay = 0;
      let az = 0;

      if (event.acceleration && event.acceleration.x !== null) {
        ax = event.acceleration.x ?? 0;
        ay = event.acceleration.y ?? 0;
        az = event.acceleration.z ?? 0;
      } else if (event.accelerationIncludingGravity && event.accelerationIncludingGravity.x !== null) {
        const gx = event.accelerationIncludingGravity.x ?? 0;
        const gy = event.accelerationIncludingGravity.y ?? 0;
        const gz = event.accelerationIncludingGravity.z ?? 0;
        if (prevGravityRef.current) {
          ax = gx - prevGravityRef.current.x;
          ay = gy - prevGravityRef.current.y;
          az = gz - prevGravityRef.current.z;
        }
        prevGravityRef.current = { x: gx, y: gy, z: gz };
      } else {
        return;
      }

      receivedData = true;
      const mag = Math.sqrt(ax * ax + ay * ay + az * az);
      peakDecay = Math.max(mag, peakDecay * 0.85);

      const s = sensorsRef.current;
      const glb = globalChannelRef.current;

      const shStep = stepContinuousCc(
        normalizeUnipolar(mag, s.shake.range, s.shake.deadzone),
        s.shake,
        resolveChannel(s.shake.channel, glb),
        shakeStateRef.current
      );
      shakeStateRef.current = shStep.nextState;
      if (shStep.message) dispatchRef.current(shStep.message);

      const now = performance.now();
      const hitCh = resolveChannel(s.hit.channel, glb);
      const hitEval = evaluateHit(mag, now, lastHitMsRef.current, s.hit, hitCh);
      let triggeredVel: number | null = null;
      if (hitEval.triggered && hitEval.message) {
        lastHitMsRef.current = now;
        triggeredVel = hitEval.velocity;
        releaseHitNote();
        activeHitNoteRef.current = { channel: hitCh, note: s.hit.note };
        dispatchRef.current(hitEval.message);

        hitNoteOffTimerRef.current = window.setTimeout(() => {
          releaseHitNote();
        }, s.hit.gateMs);
        hitFlashTimerRef.current = window.setTimeout(() => {
          setTelemetry((prev) => ({ ...prev, hitFlashing: false }));
        }, Math.max(80, s.hit.gateMs));
      }

      if (triggeredVel !== null || now - lastUiUpdate >= 50) {
        lastUiUpdate = now;
        setTelemetry((prev) => ({
          ...prev,
          motionActive: true,
          motionStatus: null,
          shakeMag: mag,
          shakeCc: shStep.cc,
          hitPeak: peakDecay,
          hitFlashing: triggeredVel !== null ? true : prev.hitFlashing,
          lastHitVelocity: triggeredVel !== null ? triggeredVel : prev.lastHitVelocity,
        }));
      }
    };

    let waitTimer: number | null = null;
    void requestMotionPermission().then((granted) => {
      if (cancelled) return;
      if (!granted) {
        setTelemetry((prev) => ({
          ...prev,
          motionActive: false,
          motionStatus: 'Нет разрешения браузера на акселерометр',
        }));
        return;
      }
      setTelemetry((prev) => ({
        ...prev,
        motionActive: false,
        motionStatus: 'Ожидание данных акселерометра...',
      }));
      window.addEventListener('devicemotion', handleMotion);
      waitTimer = window.setTimeout(() => {
        if (!cancelled && !receivedData) {
          setTelemetry((prev) => ({
            ...prev,
            motionStatus: 'Нет данных от акселерометра',
          }));
        }
      }, 2000);
    });

    return () => {
      cancelled = true;
      if (waitTimer !== null) window.clearTimeout(waitTimer);
      window.removeEventListener('devicemotion', handleMotion);
      releaseHitNote();
    };
  }, [motionEnabled, capabilities.motion, releaseHitNote]);

  // Proximity sensor (binary near/far -> 127/0)
  const proxEnabled = sensors.proximity.enabled;
  useEffect(() => {
    if (!proxEnabled || !capabilities.proximity) {
      proxLastCcRef.current = null;
      setTelemetry((prev) => ({ ...prev, proximityStatus: null }));
      return;
    }

    const Ctor = (window as unknown as { ProximitySensor?: GenericSensorCtor }).ProximitySensor;
    if (!Ctor) return;

    let sensor: GenericSensorLike | null = null;
    const handleReading = () => {
      if (!sensor || typeof sensor.near !== 'boolean') return;
      const cfg = sensorsRef.current.proximity;
      const ch = resolveChannel(cfg.channel, globalChannelRef.current);
      const res = mapProximityBinary(sensor.near, cfg, ch, proxLastCcRef.current);
      proxLastCcRef.current = res.cc;
      if (res.message) dispatchRef.current(res.message);
      setTelemetry((prev) => ({
        ...prev,
        proximityStatus: null,
        proximityNear: sensor?.near ?? null,
        proximityCc: res.cc,
      }));
    };

    const handleError = () => {
      setTelemetry((prev) => ({
        ...prev,
        proximityStatus: 'Датчик приближения заблокирован',
      }));
    };

    try {
      sensor = new Ctor({ frequency: 10 });
      sensor.addEventListener('reading', handleReading);
      sensor.addEventListener('error', handleError);
      sensor.start();
    } catch {
      setTelemetry((prev) => ({
        ...prev,
        proximityStatus: 'Датчик приближения недоступен',
      }));
    }

    return () => {
      if (sensor) {
        try {
          sensor.removeEventListener('reading', handleReading);
          sensor.removeEventListener('error', handleError);
          sensor.stop();
        } catch {
          // Ignore stop errors
        }
      }
    };
  }, [proxEnabled, capabilities.proximity]);

  // Ambient Light sensor (lux -> CC)
  const lightEnabled = sensors.ambientLight.enabled;
  useEffect(() => {
    if (!lightEnabled || !capabilities.ambientLight) {
      lightStateRef.current.lastCc = null;
      setTelemetry((prev) => ({ ...prev, lightStatus: null }));
      return;
    }

    const Ctor = (window as unknown as { AmbientLightSensor?: GenericSensorCtor })
      .AmbientLightSensor;
    if (!Ctor) return;

    let sensor: GenericSensorLike | null = null;
    const handleReading = () => {
      if (!sensor || typeof sensor.illuminance !== 'number') return;
      const cfg = sensorsRef.current.ambientLight;
      const ch = resolveChannel(cfg.channel, globalChannelRef.current);
      const res = stepContinuousCc(
        normalizeUnipolar(sensor.illuminance, cfg.range, cfg.deadzone),
        cfg,
        ch,
        lightStateRef.current
      );
      lightStateRef.current = res.nextState;
      if (res.message) dispatchRef.current(res.message);
      setTelemetry((prev) => ({
        ...prev,
        lightStatus: null,
        lightLux: sensor?.illuminance ?? null,
        lightCc: res.cc,
      }));
    };

    const handleError = () => {
      setTelemetry((prev) => ({
        ...prev,
        lightStatus: 'Датчик света заблокирован',
      }));
    };

    try {
      sensor = new Ctor({ frequency: 10 });
      sensor.addEventListener('reading', handleReading);
      sensor.addEventListener('error', handleError);
      sensor.start();
    } catch {
      setTelemetry((prev) => ({
        ...prev,
        lightStatus: 'Датчик света недоступен',
      }));
    }

    return () => {
      if (sensor) {
        try {
          sensor.removeEventListener('reading', handleReading);
          sensor.removeEventListener('error', handleError);
          sensor.stop();
        } catch {
          // Ignore stop errors
        }
      }
    };
  }, [lightEnabled, capabilities.ambientLight]);

  const sensorsActiveCount =
    Number(sensors.pitch.enabled) +
    Number(sensors.roll.enabled) +
    Number(sensors.yaw.enabled) +
    Number(sensors.shake.enabled) +
    Number(sensors.hit.enabled) +
    Number(sensors.proximity.enabled) +
    Number(sensors.ambientLight.enabled);

  return {
    capabilities,
    telemetry,
    sensorsActiveCount,
    calibrateOrientation,
    releaseHitNote,
  };
}
