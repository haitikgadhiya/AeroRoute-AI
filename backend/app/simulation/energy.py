"""Physics-INSPIRED multirotor energy model (momentum theory + parasitic drag).
Units: power W, energy Wh, speed m/s, time s. NOT a validated aerodynamic simulator:
ignores rotor tilt, motor/ESC curves, battery sag, temperature, gusts and ground effect."""
import math
import numpy as np
from .drone import DroneParams
RHO, G = 1.225, 9.81

def hover_power(p: DroneParams) -> float:
    T = p.total_mass * G
    return (T ** 1.5) / math.sqrt(2 * RHO * p.rotor_disk_area_m2) / p.efficiency + p.overhead_w

def forward_power(p: DroneParams, v_air: float) -> float:
    T = p.total_mass * G
    vh = math.sqrt(T / (2 * RHO * p.rotor_disk_area_m2))
    vi = math.sqrt(-v_air ** 2 / 2 + math.sqrt(v_air ** 4 / 4 + vh ** 4))
    induced = T * vi / p.efficiency
    parasitic = 0.5 * RHO * p.cd * p.frontal_area_m2 * v_air ** 3 / p.efficiency
    return induced + parasitic + p.overhead_w

def segment_cost(p0, p1, wind_en, p: DroneParams):
    """Return dict(feasible, reason, energy_wh, time_s). p0/p1 are (x,y,z) metres."""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    d = p1 - p0
    lh, dz = float(np.hypot(d[0], d[1])), float(d[2])
    wind = np.asarray(wind_en, float)
    if np.linalg.norm(wind) > p.max_wind_ms:
        return dict(feasible=False, reason="wind exceeds limit", energy_wh=math.inf, time_s=math.inf)
    vz = p.climb_rate_ms if dz >= 0 else p.descent_rate_ms
    t = max(lh / p.cruise_speed_ms, abs(dz) / vz)
    if t < 1e-9:
        return dict(feasible=True, reason="", energy_wh=0.0, time_s=0.0)
    vg = d[:2] / t
    v_air = float(np.linalg.norm(vg - wind))
    if v_air > p.max_airspeed_ms:
        return dict(feasible=False, reason="required airspeed exceeds max", energy_wh=math.inf, time_s=math.inf)
    power = forward_power(p, v_air)
    if dz > 0:
        power += p.total_mass * G * (dz / t) / p.efficiency
    return dict(feasible=True, reason="", energy_wh=power * t / 3600.0, time_s=t)
