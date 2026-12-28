"""Local metric coordinates: UTM grid axes (east/north) relative to an origin. Grid north differs slightly from true north (grid convergence)."""
from pyproj import Transformer

class LocalProjection:
    def __init__(self, origin_lon: float, origin_lat: float):
        if not (-80 <= origin_lat <= 84 and -180 <= origin_lon <= 180):
            raise ValueError("Coordinates outside supported UTM range")
        zone = int((origin_lon + 180) // 6) + 1
        epsg = (32600 if origin_lat >= 0 else 32700) + zone
        self.epsg = epsg
        self._fwd = Transformer.from_crs(4326, epsg, always_xy=True)
        self._inv = Transformer.from_crs(epsg, 4326, always_xy=True)
        self.ox, self.oy = self._fwd.transform(origin_lon, origin_lat)

    def to_local(self, lon, lat):
        x, y = self._fwd.transform(lon, lat)
        return x - self.ox, y - self.oy

    def to_geo(self, x, y):
        return self._inv.transform(x + self.ox, y + self.oy)
