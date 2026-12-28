import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
const ARMS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
export default function DroneModel({ position, heading, parcel, spinning }) {
  const rotors = useRef([]);
  useFrame((_, dt) => rotors.current.forEach((r) => r && (r.rotation.y += dt * (spinning ? 60 : 6))));
  return (
    <group position={position} rotation={[0, heading - Math.PI / 2 + Math.PI, 0]} scale={2.2}>
      <mesh><boxGeometry args={[1.2, 0.3, 0.8]} /><meshStandardMaterial color="#e5e9f0" metalness={0.5} roughness={0.3} /></mesh>
      <mesh position={[0.65, 0, 0]}><boxGeometry args={[0.2, 0.15, 0.3]} /><meshStandardMaterial color="#ff6b35" emissive="#ff6b35" emissiveIntensity={0.6} /></mesh>
      {ARMS.map(([a, b], i) => (
        <group key={i} position={[a * 0.9, 0.1, b * 0.7]}>
          <mesh position={[-a * 0.45, -0.1, -b * 0.35]} rotation={[0, Math.atan2(-b * 0.7, a * 0.9), Math.PI / 2]}><cylinderGeometry args={[0.04, 0.04, 1.1]} /><meshStandardMaterial color="#2c3440" /></mesh>
          <mesh ref={(el) => (rotors.current[i] = el)} position={[0, 0.1, 0]}><boxGeometry args={[0.9, 0.02, 0.08]} /><meshStandardMaterial color="#9fb3c8" transparent opacity={0.7} /></mesh>
        </group>
      ))}
      {parcel && <mesh position={[0, -0.45, 0]}><boxGeometry args={[0.5, 0.4, 0.5]} /><meshStandardMaterial color="#c98b4b" /></mesh>}
    </group>
  );
}
