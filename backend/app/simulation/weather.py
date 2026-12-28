"""Wind conventions. Meteorological direction = bearing the wind blows FROM (0=N, 90=E)."""
import math
import numpy as np

def wind_vector(speed_ms: float, from_deg: float) -> np.ndarray:
    """Return (east, north) velocity in m/s of the air mass."""
    th = math.radians(from_deg)
    return np.array([-speed_ms * math.sin(th), -speed_ms * math.cos(th)])

def lerp_wind(t, t0, t1, w0, w1):
    a = 0.0 if t1 == t0 else min(1.0, max(0.0, (t - t0) / (t1 - t0)))
    return (1 - a) * np.asarray(w0) + a * np.asarray(w1)
