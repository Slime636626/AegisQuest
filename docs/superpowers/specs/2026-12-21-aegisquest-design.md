# AegisQuest — Architektonická a produktová špecifikácia (Prístup A)

> *„Štít pre rodičov, dobrodružstvo pre deti.“* / *"Shield for Parents, Adventure for Kids."*

**Dátum:** 2026-12-21  
**Stav:** Schválené používateľom  
**Priečinok:** `/home/slime/Documents/Coding/AegisQuest`

## 1. Architektúra (Prístup A)
- **Zdieľané jadro:** `@aegisquest/protocol` (OpenAPI 3.1, JSON schémy, Golden Test Vectors) a `@aegisquest/shared-core` (Nordic Carbon & Gold brand tokens + SVG logo, ES256 crypto, hierarchické časové pooly, plnohodnotné offline čerpanie so zapečateným ledgerom + synchronizácia po pripojení, Gate AST, RPG ekonomika, Service Signatures + DoH blocklist, SK/EN i18n).
- **Backend (`@aegisquest/backend`):** Self-hosted first v Dockeri (Node 22 + Fastify 5 + Drizzle ORM + PostgreSQL 16 + Redis 7 + Socket.IO + Web Push VAPID/UnifiedPush) s hexagonálnymi portami (`IAuthProvider`, `IPushProvider`, `IBlobStorage`, `IRealtimeBus`) a drop-in adaptérmi pre Firebase (`FirebaseAuthAdapter`, `FcmPushAdapter`, `GcsBlobStorage`).
- **Dve úplne oddelené Expo React Native + Web aplikácie (SK + EN):**
  - `apps/parent-app` (**AegisQuest Guard**): Svetlá paleta `#F9F9F8` / `#FFFFFF` / `#18181B` / `#15803D` / `#CA8A04` / `#DC2626` (bez tmavomodrej).
  - `apps/child-launcher` (**AegisQuest Launcher**): Matný karbón `#141413` / `#20201E` / `#EAB308` / `#FACC15` / `#C084FC` / `#F97316` / `#22C55E`, nulový prístup k rodičovským nastaveniam.
- **Natívne Defense-in-Depth OS agenty:**
  - `agents/android-dpc` (`app.aegisquest.dpc`, Kotlin + Gradle, Phone/Tablet/Android TV Device Owner + VpnService DNS/SNI + QUIC/DoH block + monotonic sealed ledger + live location & periodic geofencing + anti-mock + Binder IPC).
  - `agents/windows-service` (`AegisQuest.Windows.sln`, `.NET 10` `LocalSystem` `AegisQuestGuardService` + per-SID routing + HKLM DoH-off + DNS/SNI + sealed ledger + `127.0.0.1` CSPRNG token bridge + `install-windows-agent.ps1`).
  - `agents/linux-daemon` (`@aegisquest/linux-daemon`, systemd root daemon + per-UID routing + `nftables` generator + DNS/SNI + sealed ledger + `127.0.0.1` CSPRNG token bridge; testovaný výhradne v izolovanom Docker sandboxe).
  - `agents/network-dns` (`@aegisquest/network-dns`, UDP/TCP DNS proxy cez `dns-packet` pre Tizen/webOS Smart TV & konzoly).
  - `agents/apple-swift` (`AegisQuestCore` Swift Package + `FamilyControls` + `NetworkExtension` + `@aegisquest/apple-mdm` `.mobileconfig` XML/plist generátor).

## 2. Kľúčové produktové a bezpečnostné pravidlá
- **Multi-family & zdieľané PC:** Multi-family + viacerí rodičia od 1. dňa; mobily/tablety 1:1; rodinné Windows/Linux PC viazané per OS účet (`Windows SID` / `Linux UID`).
- **Offline čerpanie & synchronizácia:** Zariadenie offline normálne čerpá zostávajúci čas z ES256-podpísaného `PolicySnapshot` cez monotónny časovač a zapečatený lokálny ledger (prežije reštart bez resetu limitu a bez falošného lockoutu); po pripojení sa zosynchronizuje a prípadné dual-device prečerpanie sa vyrovná na `0` + voliteľný dlh + `OFFLINE_OVERDRAFT` upozornenie rodičovi.
- **Sieťové blokovanie:** DNS + plaintext TLS SNI + blokovanie QUIC (`UDP/443`), DoH a ECH (bez vlastnej Root CA / HTTPS MITM).
- **Prednosť pravidiel:** Tvrdé zámky (Večierka, Škola, Quest Gate) nie sú prebité bežným `+15 min` nákupom — len `BEDTIME_EXTENSION` alebo `PARENT_OVERRIDE`. Vzdelávacie a núdzové appky (`consumesPool: false`) nečerpajú zábavný pool.
- **Poloha & GDPR 30-dňová retencia:** Live lokácia pri pripojenom internete + periodický geofencing check (anti-mock detekcia); denný purge job zmaže `location_pings`, foto dôkazy a detailné logy staršie ako 30 dní; `GET /api/gdpr/export` a `DELETE /api/gdpr/erase`.
- **Break-Glass Unenroll:** Challenge-Response podpis (`deviceId || nonce || UNENROLL`) cez server alebo offline rodinný Recovery kľúč.
- **Nemenná akceptačná sada (`tests/acceptance/`):** AC-01 až AC-09 vytvorené koordinátorom a zamknuté v Gite pred spustením `/swarm` workerov.
