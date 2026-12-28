import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** One merged mesh per height-source (actual vs estimated); hover resolves the building via faceIndex. */
function build(list) {
  const geos = [], ends = [];
  let tri = 0;
  for (const b of list) {
    const s = new THREE.Shape(b.footprint.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: b.height, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    tri += g.attributes.position.count / 3; ends.push(tri); geos.push(g);
  }
  return { geo: geos.length ? mergeGeometries(geos) : null, ends };
}
export default function BuildingLayer({ buildings, onHover }) {
  const groups = useMemo(() => [
    { list: buildings.filter((b) => !b.height_estimated), color: "#5b7a99" },
    { list: buildings.filter((b) => b.height_estimated), color: "#3a4a63" },
  ].map((g) => ({ ...g, ...build(g.list) })), [buildings]);
  return groups.map((g, k) => g.geo && (
    <mesh key={k} geometry={g.geo}
      onPointerMove={(e) => { e.stopPropagation(); const i = g.ends.findIndex((v) => e.faceIndex < v); const b = g.list[i];
        onHover?.(b && { kind: "Building", text: `#${b.id} · height ${b.height} m (${b.height_estimated ? "ESTIMATED" : "OSM tag"})` }); }}
      onPointerOut={() => onHover?.(null)}>
      <meshStandardMaterial color={g.color} roughness={0.85} metalness={0.1} />
    </mesh>
  ));
}
