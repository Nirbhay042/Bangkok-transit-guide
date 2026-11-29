# Bangkok map services

This Compose file is an **unprovisioned deployment template** for services that do not fit safely inside the website/API process. It does not download or commit map datasets, publish ports publicly, or switch the app to live services. Production driving/walking needs a private Valhalla URL, and transit stays unavailable until a private MOTIS service is prepared. The public Overpass service returned HTTP 502 for Bangkok-area queries during implementation; category-focused nearby search uses Photon-derived OSM results first, which are useful but not exhaustive. Use a reliable private `OVERPASS_BASE_URL` as the primary source for full POI coverage.

## Prepare the host

Use a separate Linux host or managed container platform with persistent SSD storage. Replit Preview is not a production host for building or serving geospatial indexes. From this directory:

```sh
cp .env.example .env
# Review BANGKOK_OSM_PBF_URL and VALHALLA_SERVER_THREADS for the host's capacity.
docker compose config
docker compose up -d valhalla
```

The default Valhalla input is the Thailand OSM extract, not a Bangkok-only extract. It is region-scoped rather than planet-wide, but will use considerably more disk and build time than a prepared Bangkok-area PBF. The scripted image downloads the PBF and builds route tiles into `data/valhalla`; keep that directory on persistent storage. Select and refresh the extract under its provider's terms. Valhalla is configured for roads only; it is not being used as a transit timetable.

Ports bind to loopback so the services are not exposed directly to the public internet. Put them behind a private network or an authenticated TLS reverse proxy before allowing the Replit API server to connect. Do not enter the example URLs as production settings unless the host is actually reachable from the deployed app.

## Configure the website API

Set these **server-side** environment variables in the API deployment's secrets/environment settings. Never put them in Vite variables or browser code:

- `VALHALLA_BASE_URL` — private Valhalla root URL; production road and walking routes return a clear unavailable response until this is set.
- `MOTIS_BASE_URL` — private MOTIS root URL; transit stays disabled until configured.
- `PHOTON_BASE_URL` — optional Photon root URL. The app currently uses the public Photon endpoint when omitted, with server-side limits and caching; public demo usage is not guaranteed.
- `OVERPASS_BASE_URL` — optional Overpass API endpoint. The Dashboard uses Photon-derived, explicitly non-exhaustive results first to avoid waiting on overloaded public Overpass workers; Overpass is tried when Photon has no results.
- `OVERPASS_PREFER_OVERPASS=true` — optional server setting for a reliable private Overpass service. This makes Overpass the primary POI source; use it only after checking that the endpoint can handle the selected Bangkok query volume.

The MOTIS and Valhalla base URLs must be reachable over HTTPS or an authenticated private network. The API uses the providers' standard root paths (`/api/v6/plan` and `/route`).

## Prepare MOTIS only after validating the feed

MOTIS needs both an OSM PBF and one or more GTFS archives. Copy the chosen, legally usable files into `data/motis/`, then run the official MOTIS import workflow:

```sh
docker compose --profile transit run --rm --entrypoint /motis motis \
  config bangkok.osm.pbf namtang-gtfs.zip
docker compose --profile transit run --rm --entrypoint /motis motis import
docker compose --profile transit up -d motis
```

The Thailand OTP/Namtang feed examined on 2026-11-29 covered BTS, MRT, Airport Rail Link and other operators through 2026-12-31, but its feed validation reported errors. The feed also did not include `transfers.txt`. It is **not approved here as a production timetable or fare source**. Refresh it, check the current validity dates, inspect rail routes and stop sequences, validate each supported line, and verify fare policy separately before importing or advertising transit results. The app deliberately returns no invented journey or fare when MOTIS is absent.

## Optional self-hosted Photon

The Photon service has a separate profile because its Java archive and indexed data are intentionally not included in this repository:

1. Obtain the official Photon release JAR and a prepared Photon database (for example, from a country/regional Photon dump or an import pipeline).
2. Put the JAR at the path in `PHOTON_JAR_PATH` and the indexed data under `data/photon/photon_data/`.
3. Run `docker compose --profile photon up -d photon`.
4. Test `/status`, `/api?q=Siam&lat=13.7563&lon=100.5018`, and `/reverse?lat=13.7563&lon=100.5018` before setting `PHOTON_BASE_URL`.

Photon needs substantial persistent storage and memory for indexed data. Its upstream public demo may throttle extensive use; this template does not treat it as unlimited production infrastructure.

## Data and operating limits

- OpenFreeMap supplies the visible vector basemap; its style attribution and the OpenStreetMap copyright link are shown in the Dashboard map.
- OSM place results are cached and rate-limited by the API. Public OSM services are not unlimited; use regional/self-hosted services for sustained traffic.
- Valhalla estimates are based on OSM road data and are not live traffic estimates.
- Transit schedules, transfers, fares and real-time service are separate data products. No fare or live-delay claim is enabled by this template.
- OSRM is intentionally omitted: Valhalla is the selected road engine, so a second road router would add operational cost without a demonstrated need.
- Dataset hosting, SSD capacity, RAM, backups, bandwidth, TLS/reverse proxy and update work can incur costs. No infrastructure was created or published as part of this change.
