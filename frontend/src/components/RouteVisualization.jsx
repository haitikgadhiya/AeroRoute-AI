import { Line } from "@react-three/drei";
import { toThree } from "../utils/geo";
export default function RouteVisualization({ routes }) {
  return routes.map((r) => (
    <group key={r.key}>
      <Line points={r.points.map(toThree)} color={r.color} lineWidth={r.width ?? 2} dashed={!!r.dashed} dashSize={4} gapSize={3} />
      {r.showWaypoints && r.points.slice(1, -1).map((p, i) => (
        <mesh key={i} position={toThree(p)}><sphereGeometry args={[1.4]} /><meshBasicMaterial color={r.color} /></mesh>))}
    </group>
  ));
}
