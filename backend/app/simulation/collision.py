
import math
import numpy as np
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree


class Obstacles:
    """
    buildings: (Polygon, height_m, estimated)
    zones: (Polygon, z_min, z_max)
    Coordinates use local metres: east, north, altitude.
    """

    def __init__(self, buildings, zones=()):
        self.b = list(buildings)
        self.zones = list(zones)
        self._polygons = [item[0] for item in self.b]
        self._tree = STRtree(self._polygons) if self._polygons else None
        self._geometry_indices = {
            id(geom): i for i, geom in enumerate(self._polygons)
        }

    @staticmethod
    def _geom(p0, p1):
        if np.linalg.norm(np.asarray(p1[:2]) - np.asarray(p0[:2])) < 1e-9:
            return Point(float(p0[0]), float(p0[1]))
        return LineString([
            (float(p0[0]), float(p0[1])),
            (float(p1[0]), float(p1[1])),
        ])

    @staticmethod
    def _coords(geom):
        if geom.is_empty:
            return []

        if geom.geom_type in ("Point", "LineString", "LinearRing"):
            return list(geom.coords)

        if geom.geom_type == "Polygon":
            return list(geom.exterior.coords)

        result = []
        if hasattr(geom, "geoms"):
            for part in geom.geoms:
                result.extend(Obstacles._coords(part))
        return result

    @staticmethod
    def _height_at(p0, p1, line, xy):
        horizontal_length = line.length
        if horizontal_length <= 1e-9:
            return float(p0[2])

        fraction = line.project(Point(xy)) / horizontal_length
        return float(p0[2] + fraction * (p1[2] - p0[2]))

    def _candidate_indices(self, query_geometry):
        if self._tree is None:
            return []

        results = self._tree.query(query_geometry)
        indices = []

        for item in results:
            # Shapely 2.x returns integer indices.
            if isinstance(item, (int, np.integer)):
                indices.append(int(item))
            else:
                # Shapely 1.x returns geometry objects.
                idx = self._geometry_indices.get(id(item))
                if idx is not None:
                    indices.append(idx)
                else:
                    # Safe fallback for cloned geometry objects.
                    for i, polygon in enumerate(self._polygons):
                        if polygon.equals(item):
                            indices.append(i)

        return list(dict.fromkeys(indices))

    def segment_collides(self, p0, p1, clearance):
        p0, p1 = np.asarray(p0, float), np.asarray(p1, float)

        if (
            p0.shape != (3,)
            or p1.shape != (3,)
            or not np.isfinite(p0).all()
            or not np.isfinite(p1).all()
            or clearance < 0
        ):
            return True

        line = self._geom(p0, p1)

        # Building footprints are buffered by the safety clearance.
        search = line.buffer(clearance + 1.0)

        for i in self._candidate_indices(search):
            polygon, height, _estimated = self.b[i]
            intersection = line.intersection(polygon.buffer(clearance))

            if intersection.is_empty:
                continue

            coords = self._coords(intersection)
            if not coords:
                continue

            heights = [
                self._height_at(p0, p1, line, xy)
                for xy in coords
            ]

            if min(heights) <= float(height) + clearance:
                return True

        # Restricted volumes are hard constraints, not just visual overlays.
        for polygon, z_min, z_max in self.zones:
            intersection = line.intersection(polygon)

            if intersection.is_empty:
                continue

            coords = self._coords(intersection)
            if not coords:
                continue

            heights = [
                self._height_at(p0, p1, line, xy)
                for xy in coords
            ]

            if min(heights) <= z_max and max(heights) >= z_min:
                return True

        return False

    def min_clearance(self, p0, p1, step=2.0, cap=50.0):
        """Approximate minimum 3D clearance to buildings only."""
        if self._tree is None:
            return float(cap)

        p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
        distance = float(np.linalg.norm(p1 - p0))
        count = max(2, int(distance / max(step, 0.1)) + 1)
        best = float(cap)

        for fraction in np.linspace(0.0, 1.0, count):
            q = p0 + fraction * (p1 - p0)
            query = Point(float(q[0]), float(q[1])).buffer(cap)

            for i in self._candidate_indices(query):
                polygon, height, _estimated = self.b[i]
                horizontal = polygon.distance(Point(float(q[0]), float(q[1])))
                vertical = max(0.0, float(q[2]) - float(height))

                if q[2] > height:
                    distance_to_building = math.hypot(horizontal, vertical)
                else:
                    distance_to_building = horizontal

                best = min(best, distance_to_building)

        return best
