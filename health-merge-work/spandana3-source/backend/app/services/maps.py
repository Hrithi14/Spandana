from dataclasses import dataclass

import httpx

from app.core.config import get_settings


DISTRICT_COORDINATES = {
    "Bengaluru": (12.9716, 77.5946),
    "Bengaluru Urban": (12.9716, 77.5946),
    "Kolar": (13.1367, 78.1292),
    "Hoskote": (13.0707, 77.7981),
    "Mulbagal": (13.1635, 78.3935),
    "Bangarapet": (12.9912, 78.1780),
    "Mysuru": (12.2958, 76.6394),
}


@dataclass
class GeoPoint:
    latitude: float
    longitude: float
    formatted_address: str


class MapService:
    def __init__(self) -> None:
        self.settings = get_settings()

    async def geocode(self, location: str | None, district: str | None = None) -> GeoPoint:
        query = location or district or "Karnataka"
        if self.settings.google_maps_api_key:
            async with httpx.AsyncClient(timeout=8) as client:
                response = await client.get(
                    "https://maps.googleapis.com/maps/api/geocode/json",
                    params={"address": f"{query}, Karnataka, India", "key": self.settings.google_maps_api_key},
                )
                response.raise_for_status()
                data = response.json()
                if data.get("results"):
                    first = data["results"][0]
                    lat_lng = first["geometry"]["location"]
                    return GeoPoint(lat_lng["lat"], lat_lng["lng"], first["formatted_address"])

        for key in [query, district, location]:
            if key and key in DISTRICT_COORDINATES:
                lat, lng = DISTRICT_COORDINATES[key]
                return GeoPoint(lat, lng, f"{key}, Karnataka, India")
        lat, lng = DISTRICT_COORDINATES["Kolar"]
        return GeoPoint(lat, lng, "Kolar, Karnataka, India")
