import { useMemo } from "react";
import { windVec } from "../utils/geo";
/** Arrow grid showing where the wind blows TO (meteorological "from" direction converted). Length ∝ speed. */
export default function WeatherLayer({ speed, fromDeg, extent, altitude = 70 }) {
  const [e, n] = windVec(speed, fromDeg);
  const yaw = Math.atan2(e, -n); // three: +x east, -z north
  const pts = useMemo(() => { const a = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) a.push([i * extent * 0.4, j * extent * 0.4]); return a; }, [extent]);
  if (speed < 0.1) return null;
  const len = 6 + speed * 3;
  return pts.map(([x, z], k) => (
    <group key={k} position={[x, altitude, z]} rotation={[0, yaw - Math.PI / 2, 0]}>
      <mesh position={[len / 2 - 2, 0, 0]} rotation={[0, 0, -Math.PI / 2]}><cylinderGeometry args={[0.5, 0.5, len]} /><meshBasicMaterial color="#4cc9f0" transparent opacity={0.55} /></mesh>
      <mesh position={[len, 0, 0]} rotation={[0, 0, -Math.PI / 2]}><coneGeometry args={[1.8, 5, 8]} /><meshBasicMaterial color="#4cc9f0" /></mesh>
    </group>
  ));
}
