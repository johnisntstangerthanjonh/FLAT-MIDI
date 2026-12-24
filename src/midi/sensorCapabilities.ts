export interface SensorCapabilities {
  orientation: boolean;
  motion: boolean;
  proximity: boolean;
  ambientLight: boolean;
  /** Standard Web APIs do not expose barometer on Android Chrome */
  barometer: boolean;
}

export function detectSensorCapabilities(): SensorCapabilities {
  if (typeof window === 'undefined') {
    return {
      orientation: false,
      motion: false,
      proximity: false,
      ambientLight: false,
      barometer: false,
    };
  }

  return {
    orientation: 'DeviceOrientationEvent' in window,
    motion: 'DeviceMotionEvent' in window,
    proximity: 'ProximitySensor' in window,
    ambientLight: 'AmbientLightSensor' in window,
    barometer: false,
  };
}

interface PermissionEventCtor {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export async function requestOrientationPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const ctor = (window as unknown as { DeviceOrientationEvent?: PermissionEventCtor })
    .DeviceOrientationEvent;
  if (ctor && typeof ctor.requestPermission === 'function') {
    try {
      return (await ctor.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  return true;
}

export async function requestMotionPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const ctor = (window as unknown as { DeviceMotionEvent?: PermissionEventCtor })
    .DeviceMotionEvent;
  if (ctor && typeof ctor.requestPermission === 'function') {
    try {
      return (await ctor.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  return true;
}
