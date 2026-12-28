import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Grid, Html } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";
import BuildingLayer from "./BuildingLayer";
import DroneModel from "./DroneModel";
import RouteVisualization from "./RouteVisualization";
import WeatherLayer from "./WeatherLayer";
import { toThree } from "../utils/geo";

function FollowCam({ target, active }) {
  const { camera } = useThree(); const look = useRef(new THREE.Vector3());
  useFrame(() => {
    if (!active || !target) return;
    const t = new THREE.Vector3(...target);
    camera.position.lerp(t.clone().add(new THREE.Vector3(45, 28, 45)), 0.06);
    look.current.lerp(t, 0.12); camera.lookAt(look.current);
  });
  return null;
}
const Marker = ({ p, color, label }) => (
  <group position={toThree([p[0], p[1], 0])}>
    <mesh position={[0, 3, 0]}><cylinderGeometry args={[4, 4, 6, 24]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} /></mesh>
    <Html position={[0, 12, 0]} center distanceFactor={160}><div className="tag">{label}</div></Html>
  </group>
);
export default function CityScene({ env, pickup, delivery, routes, drone, camMode, resetKey, wind, onHover }) {
  const ext = env.bounds;
  return (
    <Canvas camera={{ position: [ext * 1.3, ext * 0.9, ext * 1.3], fov: 50, near: 1, far: 5000 }} dpr={[1, 2]}>
      <color attach="background" args={["#0a0f18"]} />
      <fog attach="fog" args={["#0a0f18", ext * 2, ext * 6]} />
      <ambientLight intensity={0.6} /><directionalLight position={[200, 300, 100]} intensity={1.2} />
      <Grid args={[ext * 2, ext * 2]} cellSize={10} sectionSize={50} cellColor="#1c2a3d" sectionColor="#2f4666" fadeDistance={ext * 4} infiniteGrid />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]} onPointerMove={(e) => onHover?.({ kind: "Ground", text: `E ${e.point.x.toFixed(0)} m, N ${(-e.point.z).toFixed(0)} m · flat-ground (no DEM)` })} onPointerOut={() => onHover?.(null)}>
        <planeGeometry args={[ext * 2, ext * 2]} /><meshBasicMaterial color="#0a0f18" transparent opacity={0.01} />
      </mesh>
      <BuildingLayer buildings={env.buildings} onHover={onHover} />
      {env.zones.map((z) => { // restricted volume = extruded translucent red polygon
        const pts = z.footprint.map(([x, y]) => new THREE.Vector2(x, y));
        const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: z.z_max - z.z_min, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
        return <mesh key={z.id} geometry={g} position={[0, z.z_min, 0]} onPointerMove={(e) => { e.stopPropagation(); onHover?.({ kind: "Restricted", text: `${z.id}: ${z.z_min}–${z.z_max} m (user-provided)` }); }} onPointerOut={() => onHover?.(null)}>
          <meshBasicMaterial color="#ff2a4d" transparent opacity={0.28} depthWrite={false} /></mesh>;
      })}
      <Marker p={pickup} color="#2ecc71" label="Pickup / warehouse" />
      <Marker p={delivery} color="#f1c40f" label="Delivery" />
      <RouteVisualization routes={routes} />
      <WeatherLayer speed={wind.speed} fromDeg={wind.from_deg} extent={ext} />
      {drone && <DroneModel position={toThree(drone.pos)} heading={drone.heading} parcel={drone.parcel} spinning={drone.state !== "COMPLETED"} />}
      <OrbitControls key={resetKey} enabled={camMode === "overview"} makeDefault target={[0, 20, 0]} maxPolarAngle={Math.PI / 2.05} />
      <FollowCam target={drone ? toThree(drone.pos) : null} active={camMode === "follow"} />
    </Canvas>
  );
}
