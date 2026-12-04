// One bounded snapshot per sign-in; never watches or tracks subsequent movement.
export function captureSignInLocation(env = window, deadline = 6500) {
  return new Promise((resolve) => {
    if (!env.isSecureContext) return resolve({ status: 'insecure' });
    if (!env.navigator.geolocation) return resolve({ status: 'unsupported' });
    let finished = false;
    const finish = (value) => {
      if (!finished) {
        finished = true;
        clearTimeout(timer);
        resolve(value);
      }
    };
    // Browser timeout does not always include time spent waiting for permission.
    const timer = setTimeout(() => finish({ status: 'timeout' }), deadline);
    try {
      env.navigator.geolocation.getCurrentPosition(
        (position) =>
          finish({
            status: 'recorded',
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            captured_at: position.timestamp || Date.now(),
          }),
        (error) =>
          finish({
            status: { 1: 'denied', 2: 'unavailable', 3: 'timeout' }[error.code] || 'unavailable',
          }),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 6000 }
      );
    } catch {
      finish({ status: 'unavailable' });
    }
  });
}
