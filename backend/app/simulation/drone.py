from dataclasses import dataclass

@dataclass
class DroneParams:
    mass_kg: float = 2.0
    payload_kg: float = 0.5
    battery_wh: float = 80.0
    reserve_frac: float = 0.2
    cruise_speed_ms: float = 8.0
    max_airspeed_ms: float = 15.0
    max_wind_ms: float = 12.0
    climb_rate_ms: float = 3.0
    descent_rate_ms: float = 2.0
    rotor_disk_area_m2: float = 0.18
    frontal_area_m2: float = 0.04
    cd: float = 1.0
    efficiency: float = 0.7
    overhead_w: float = 15.0
    safety_clearance_m: float = 5.0
    max_altitude_m: float = 120.0

    @property
    def total_mass(self): return self.mass_kg + self.payload_kg
    @property
    def usable_wh(self): return self.battery_wh * (1 - self.reserve_frac)
