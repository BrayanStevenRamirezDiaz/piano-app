/** Deja la pantalla encendida. Devuelve la función que la vuelve a dejar apagarse. */
export function keepScreenOn(): () => void {
  let lock: WakeLockSentinel | null = null;
  let closed = false;
  const ask = async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      const next = await navigator.wakeLock?.request('screen');
      if (closed) void next?.release();
      else lock = next ?? null;
    } catch {
      // Sin permiso o batería baja: la pantalla se apaga como siempre.
    }
  };
  document.addEventListener('visibilitychange', ask);
  void ask();
  return () => {
    closed = true;
    document.removeEventListener('visibilitychange', ask);
    void lock?.release();
  };
}
