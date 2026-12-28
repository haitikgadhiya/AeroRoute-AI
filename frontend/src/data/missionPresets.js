
export const missionPresets = {
  urban: {
    label: "1. Urban Delivery",
    pickup: [-175, -35],
    delivery: [175, 35],
    drone: {
      mass_kg: 2,
      payload_kg: 0.5,
      battery_wh: 80,
      reserve_frac: 0.2,
      cruise_speed_ms: 8,
      max_altitude_m: 120,
      safety_clearance_m: 5,
    },
    wind: { speed: 4, from_deg: 270, turbulence: 0.3 },
    nsga: { pop_size: 40, n_gen: 30, n_waypoints: 4, seed: 1 },
  },

  longRange: {
    label: "2. Long-Range Delivery",
    pickup: [-210, -180],
    delivery: [210, 180],
    drone: {
      mass_kg: 2.5,
      payload_kg: 1,
      battery_wh: 150,
      reserve_frac: 0.2,
      cruise_speed_ms: 12,
      max_altitude_m: 120,
      safety_clearance_m: 8,
    },
    wind: { speed: 6, from_deg: 225, turbulence: 0.4 },
    nsga: { pop_size: 60, n_gen: 40, n_waypoints: 6, seed: 42 },
  },

  windy: {
    label: "3. High-Wind Delivery",
    pickup: [-175, 100],
    delivery: [175, -100],
    drone: {
      mass_kg: 2.2,
      payload_kg: 0.3,
      battery_wh: 100,
      reserve_frac: 0.25,
      cruise_speed_ms: 8,
      max_altitude_m: 120,
      safety_clearance_m: 8,
    },
    wind: { speed: 12, from_deg: 90, turbulence: 0.8 },
    nsga: { pop_size: 60, n_gen: 40, n_waypoints: 6, seed: 7 },
  },
};

export const defaultMission = missionPresets.urban;
