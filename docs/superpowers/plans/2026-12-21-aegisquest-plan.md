# AegisQuest — Implementačný plán (Prístup A)

> *„Štít pre rodičov, dobrodružstvo pre deti.“* / *"Shield for Parents, Adventure for Kids."*

**Dátum:** 2026-12-21  
**Workspace:** `/home/slime/Documents/Coding/AegisQuest` *(premenované z `/home/slime/Documents/Coding/Child link` v Komponente 0)*  
**Architektúra:** Prístup A — TypeScript Monorepo Core + Self-Hosted/Firebase-Ready Backend + dve oddelené Expo (React Native + Web) aplikácie (SK + EN) + natívne *Defense-in-Depth* OS enforcement agenty.

---

## Cieľ projektu (Goal Description)

Vytvoriť multiplatformovú, nepriestrelnú (*Defense-in-Depth*) a vysoko gamifikovanú platformu rodičovskej kontroly **AegisQuest** pre mobily, tablety, počítače a podporované Smart TV bez ohľadu na OS.

Platforma rieši tri hlavné slabiny klasických riešení typu Family Link:
1. **Zdieľaný aj per-device časový rozpočet:** Hierarchický výpočet zostávajúceho času naprieč všetkými zariadeniami dieťaťa (`min(globalSharedPool, categorySharedPool, deviceDailyCap, appOrDomainCap)`), takže čas minutý na telefóne sa v reálnom čase odráta aj zo zdieľaného poolu na Windows/Linux PC a TV. V offline režime zariadenie normálne čerpá zostávajúci čas cez ES256 podpísaný `PolicySnapshot`, monotónny časovač a zapečatený lokálny ledger, a po opätovnom pripojení sa automaticky zosynchronizuje.
2. **Maximálna nepriestrelnosť (Defense-in-Depth):** Blokovanie odinštalovania, inštalácií z Google Play aj `.apk` sideloadingu, multi-user / Work Profile / Dual Workspace, Safe Mode, zmeny systémových hodín a obchádzania cez prehliadač (katalóg **Service Signatures** blokuje natívnu appku aj jej webovú verziu + blokovanie DoH/DoT/QUIC).
3. **Pozitívna motivácia cez RPG gamifikáciu a podmienené „Gate“ pravidlá:** Avatar, XP, Levely, Streaky, Odznaky, Coins (`reward_ledger`), 3 typy questov (reálne s foto dôkazom + push Approve/Deny rodičom, GPS/geofence zóny, in-app vzdelávacie míľniky) a Reward Shop.

```mermaid
flowchart TB
    subgraph Surface["Oddelené Expo React Native + Web Aplikácie (SK + EN)"]
        PAPP["apps/parent-app<br/>AegisQuest Guard (PWA + Mobile)"]
        CLAU["apps/child-launcher<br/>AegisQuest Launcher / Kiosk UI"]
    end

    subgraph Central["Centrálna platforma (Docker Self-Hosted / Firebase-Ready)"]
        PROT["@aegisquest/protocol<br/>OpenAPI 3.1 + JSON Schemas + Golden Test Vectors"]
        CORE["@aegisquest/shared-core<br/>Brand Tokens, Time Pools, ES256 Leases, Gate AST, RPG, Service Signatures, i18n"]
        BE["@aegisquest/backend<br/>Fastify 5 + Drizzle/PG16 + Redis 7 + Socket.IO + 30d Purge"]
        AD["Hexagonal Adapters<br/>Local (Argon2id / WebPush / UnifiedPush / Disk) ↔ Firebase (Auth / FCM / GCS)"]
        BE --> CORE
        BE --> AD
    end

    subgraph Agents["Natívne Deep-System Enforcement Agenty"]
        AND["agents/android-dpc<br/>Kotlin + Gradle: Device Owner DPC + VpnService DNS/SNI + Android TV"]
        WIN["agents/windows-service<br/>C# / .NET 10: LocalSystem + Per-SID + WFP/DNS/DoH-off"]
        LIN["agents/linux-daemon<br/>TS systemd Root Daemon + Per-UID + nftables/DNS"]
        DNS["agents/network-dns<br/>TS UDP/TCP DNS Proxy: Smart TV (Tizen/webOS) & Konzoly"]
        APP["agents/apple-swift<br/>Swift Package (FamilyControls + NetworkExtension) + MDM .mobileconfig"]
    end

    PAPP <-->|"HTTPS REST + WSS + WebPush/UnifiedPush/FCM"| BE
    CLAU <-->|"HTTPS REST + WSS"| BE
    CLAU <-->|"Local Binder IPC (signature-verified)"| AND
    CLAU <-->|"127.0.0.1 CSPRNG Token Bridge"| WIN
    CLAU <-->|"127.0.0.1 CSPRNG Token Bridge"| LIN
    AND & WIN & LIN & DNS & APP <-->|"Device Token + WSS + ES256 Policy & Offline Sync"| BE
```

---

## Brand & Dizajnový systém (AegisQuest)

- **Názov & Slogan:** **AegisQuest**
  - **SK:** *„Štít pre rodičov, dobrodružstvo pre deti.“*
  - **EN:** *"Shield for Parents, Adventure for Kids."*
- **Logo Mark (`packages/shared-core/src/brand/logo.svg`):** Kryštalický fazetovaný RPG štít (*Aegis*) s vnútornou žiariacou zlatou kompasovou hviezdou (*Quest*), dodaný ako vektorové SVG v 3 variantoch (plnofarebný, svetlý/tmavý monochromatický, app icon).
- **Dvojitý vizuálny jazyk (`packages/shared-core/src/brand/tokens.ts`) — paleta `Nordic Carbon & Gold` (bez tmavomodrej/navy):**
  - **AegisQuest Guard (`apps/parent-app` — Parent Command Center):** Matný obsidián a čistý papier — Svetlé pozadie `#F9F9F8`, Karta `#FFFFFF`, Rámik `#E4E4E0`, Primárny text `#141413`, Vedľajší text `#575752`, Primárna (Guard) `#18181B`, Sekundárna (bezpečné/povolené) `#15803D`, Akcent (čaká na schválenie/štít) `#CA8A04`, Nebezpečenstvo (tamper alert) `#DC2626`. Typografia: `Plus Jakarta Sans` / `Inter` + `JetBrains Mono` (tokeny, ID, DNS).
  - **AegisQuest (`apps/child-launcher` — Child Quest Launcher / Kiosk):** Matný karbón so zlatou energiou — Pozadie `#141413`, Karta `#20201E`, Rámik `#343430`, Primárny text `#FAFAF9`, Vedľajší text `#A8A8A2`, Primárna (Quest/štít) `#EAB308`, Coins `#FACC15`, XP fialová `#C084FC`, Streak oranžová `#F97316`, Víťazná smaragdová `#15803D` / `#22C55E`. Typografia: zaoblené herné nadpisy (`Fredoka` / `Nunito`) + čitateľný body font.
- **Jednotné technické namespaces naprieč všetkými OS:**
  - **Monorepo priečinok:** `/home/slime/Documents/Coding/AegisQuest`
  - **npm workspaces:** `@aegisquest/protocol`, `@aegisquest/shared-core`, `@aegisquest/backend`, `@aegisquest/parent-app`, `@aegisquest/child-launcher`, `@aegisquest/linux-daemon`, `@aegisquest/network-dns`, `@aegisquest/apple-mdm`
  - **Android / Android TV:** `app.aegisquest.dpc` (Device Owner DPC) & `app.aegisquest.launcher` (Child Launcher)
  - **Windows `.NET 10`:** `AegisQuest.Windows.sln` (`AegisQuest.Windows.Core`, `AegisQuest.Windows.Service`, `AegisQuest.Windows.Tests`, Windows služba `AegisQuestGuardService`)
  - **Linux systemd:** `aegisquest-daemon.service` (`/etc/aegisquest/`, `/run/aegisquest/`)
  - **Apple Swift:** `app.aegisquest.ios` / `app.aegisquest.macos` (`AegisQuestCore`, `AegisQuestMDM`)

---

## Vyžaduje kontrolu používateľa (User Review Required)

> [!IMPORTANT]
> **5 technických volieb (Builder Calls) zapracovaných do tohto plánu:**
> 1. **Kryptografia `ECDSA P-256 (ES256)`:** Natívna zero-dependency podpora naprieč Node.js, Android Keystore, `.NET 10` aj Apple CryptoKit; jednotne overená cez *Golden Test Vectors* v `packages/protocol/test-vectors/`.
> 2. **Plnohodnotné offline čerpanie času & synchronizácia po pripojení:** Ak je zariadenie offline (napr. v aute, lietadle alebo bez signálu), dieťa **normálne čerpá svoj zostávajúci časový rozpočet** z posledného ES256-podpísaného `PolicySnapshot` úplne rovnako ako online — lokálne pravidlá (denné limity, večierka cez `lastServerTime + monotonicDelta`, geofencing, DNS/SNI blokovanie) fungujú bez prerušenia. Každých 30 s sa spotrebované sekundy ukladajú do **tamper-evident (zapečateného) lokálneho ledgeru**, takže ani reštart offline zariadenia neresetuje denný limit a nezamkne dieťa neprávom. Po opätovnom pripojení sa celý offline ledger automaticky zosynchronizuje so serverom; ak dieťa offline čerpalo na 2 zariadeniach naraz nad spoločný pool, prečerpanie sa bezpečne vyrovná (zostatok dňa sa zamkne na `0`, voliteľne sa dlh odráta z ďalšieho dňa a rodič dostane `OFFLINE_OVERDRAFT` upozornenie). Vzdelávacie a núdzové appky (`consumesPool: false`) nečerpajú zábavný pool.
> 3. **Offline Break-Glass Unenroll (Challenge-Response + Rodinný Recovery kľúč):** Zamknuté offline zariadenie zobrazí náhodný `nonce`/QR; rodič podpíše `deviceId || nonce || UNENROLL` (serverom alebo offline vytlačeným rodinným Recovery kľúčom), takže výpadok domáceho servera nikdy nezablokuje Android Device Owner telefón natrvalo.
> 4. **Hranica UI ↔ Natívny agent:** Na Androide/TV spolupracuje `agents/android-dpc` (`Device Owner` + `VpnService` + `setPackagesSuspended()`) s `apps/child-launcher` (persistentný `HOME` launcher cez autentifikovaný Binder IPC); na Windows/Linuxe komunikuje `apps/child-launcher` (Expo Web/PWA Kiosk shell) so systémovou službou cez autentifikovaný localhost bridge (`127.0.0.1` + per-session CSPRNG token chránený ACL pre konkrétny Windows SID / Linux UID).
> 5. **Self-Hosted Push & Smart TV DNS:** V self-hosted režime `IPushProvider` používa Web Push (VAPID) + UnifiedPush/ntfy (bez Google účtu), s prepínačom na `FcmPushAdapter` cez env premennú pri komerčnom prechode na Firebase. `agents/network-dns` pre Tizen/webOS Smart TV funguje ako Policy Enforcer + voliteľný manuálny TV časovač.

> [!WARNING]
> **Limitácia buildu pre Apple (iOS/iPadOS/macOS) na Linuxe:**
> Lokálne prostredie beží na Linuxe (Node 22, JDK 21, Android SDK 35–37, `.NET 10`, Docker 29). Android `.apk`, Windows `.NET 10` (`win-x64`), Linux daemon, Network DNS, Backend aj obe Expo Web aplikácie sa **plne skompilujú a otestujú priamo tu**. Pre `agents/apple-swift` vygenerujeme kompletné Swift zdroje (`FamilyControls` / `NetworkExtension`), MDM `.mobileconfig` generátor a JSON-Schema kontraktové testy; samotná kompilácia `.ipa`/`.app` vyžaduje macOS + Xcode + Apple Family Controls entitlement.

> [!IMPORTANT]
> **Bezpečnostná brána `/vault` (NVIDIA SkillSpector):**
> Pred spustením `/swarm` prejdú všetky externé kandidátske skilly zo `skills.sh` karanténou v `~/agent-vault/upstream/` a skenom `agy-profile audit` (**NVIDIA SkillSpector `--no-llm`** + sémantická kontrola). Akýkoľvek skill s nevysvetleným `HIGH`/`CRITICAL` nálezom sa automaticky zamietne.

---

## Global Constraints & Review Focus

### Global Constraints
- Každý kľúčový dátový kontrakt a ES256 podpis musí prejsť zdieľanými **Golden Test Vectors** (`packages/protocol/test-vectors/`).
- Všetky UI texty musia byť kompletne lokalizované v **SK aj EN** (žiadne hardcoded texty).
- Multi-family + viacerí rodičia od 1. dňa; mobily/tablety 1:1 na dieťa; rodinné Windows/Linux PC viazané per OS účet (`Windows SID` / `Linux UID`).
- Live lokácia pri pripojenom internete + periodický geofencing check (s anti-mock-location detekciou).
- Striktná **30-dňová retencia** pre polohu, foto dôkazy a detailné logy + jednoklikový GDPR export a hard-delete.
- Žiadna vlastná Root CA / HTTPS MITM inšpekcia — sieťový filter používa **DNS + plaintext TLS SNI + blokovanie QUIC (UDP/443), DoH a ECH**.
- Všetky na Linuxe zostaviteľné ciele musia prejsť reálnou kompiláciou a automatizovanými testami (0 zlyhaní).
- **Nemenná akceptačná sada (`tests/acceptance/`):** Vytvorí a zamkne ju koordinátor pred spustením `/swarm` workerov. Implementační subagenti **nesmú upraviť, preskočiť ani zoslabiť jediný riadok** v `tests/acceptance/` (overuje sa cez `git diff --name-only <acceptance-lock-commit> -- tests/acceptance/`); smú pridávať len vlastné testy do svojich priečinkov. Aplikácia je úspešne naprogramovaná až pri **100 % priechode AC-01 až AC-09**.
- **Bezpečnosť hostiteľského Linuxu:** Linux agent sa **nikdy** neinštaluje ani netestuje priamo na tvojom hlavnom Linux účte ani na hostiteľskom `systemd`/`nftables` — automatizované testy bežia výhradne v izolovanom Docker kontajneri s oddelenými testovacími UID účtami (`parent_test` / `child_test`), prípadne manuálne na samostatnom Linux účte.

### Review Focus (5 kľúčových okrajových prípadov s povinnými testami)
1. **Súbežné schválenie dvomi rodičmi (Race Condition):** Dvojité kliknutie Approve/Deny na ten istý quest/žiadosť musí cez atomický DB prechod (`WHERE status = 'PENDING'`) pripísať XP/Coins max 1× a druhému rodičovi vrátiť `409 Conflict`.
2. **Offline čerpanie, reštart & dvojité čerpanie (Split-Brain):** Offline zariadenie musí normálne odpočítavať čas až do nuly, po reštarte offline musí zapečatený ledger zachovať už minuté minúty (žiadny reset limitu, žiadny falošný lockout) a po pripojení 2 offline zariadení sa musí prípadné prečerpanie spoločného poolu deterministicky vyrovnať bez záporných pádov (s `OFFLINE_OVERDRAFT` alertom rodičovi).
3. **Obchádzanie cez prehliadač, DoH a QUIC:** Zablokovanie služby *YouTube* musí odmietnuť DNS aj TLS SNI pre `m.youtube.com`, `youtu.be`, `googlevideo.com`, blokovať DoH endpointy (`dns.google`, `cloudflare-dns.com`) a QUIC UDP/443.
4. **Prednosť pravidiel & ochrana vzdelávania:** Pri 0 minútach zábavy musia vzdelávacie (`EDU_MINUTES_MET`) a núdzové appky ďalej fungovať; nákup `+15 min` v Shope nesmie odomknúť zariadenie počas aktívnej *Večierky* alebo v zóne *Škola*.
5. **30-dňový Purge & Offline Recovery Break-Glass:** Denný purge job zmaže záznamy a fotky staršie ako 30 dní bez poškodenia profilov/XP/streakov; offline zamknuté zariadenie sa odomkne Challenge-Response podpisom z offline rodinného Recovery kľúča.

---

## Navrhované zmeny (Proposed Changes)

### Komponent 0: Premenovanie priečinka, Workspace Bootstrap, Docs & `/vault` Skill Security Intake

#### [RENAME] `/home/slime/Documents/Coding/Child link` → `/home/slime/Documents/Coding/AegisQuest`
Bezpečné premenovanie koreňového priečinka projektu na `AegisQuest` *(poznámka: po premenovaní na disku odporúčame znova otvoriť priečinok `/home/slime/Documents/Coding/AegisQuest` v editore)*.

#### [NEW] `docs/superpowers/specs/2026-12-21-aegisquest-design.md`
Trvalá kópia schváleného dizajnového dokumentu (Prístup A, branding AegisQuest).

#### [NEW] `docs/superpowers/plans/2026-12-21-aegisquest-plan.md`
Trvalá kópia tohto implementačného plánu.

#### [NEW] `package.json` a `tsconfig.base.json`
Root `npm workspaces` monorepo konfigurácia pre `@aegisquest/*`:
- `packages/*` (`protocol`, `shared-core`)
- `apps/*` (`backend`, `parent-app`, `child-launcher`)
- `agents/linux-daemon`, `agents/network-dns`, `agents/apple-swift/mdm-generator`

#### [NEW] `.agents/skills.json`
Aktivácia overených skillov pre hlavný composer a `/swarm` workerov:
- Existujúce **VERIFIED** profily cez `agy-profile init fullstack-composer web-frontend firebase-backend`
- Prenos už stiahnutého `~/agent-vault/upstream/vercel-agent-skills/skills/react-native-skills` → `agy-profile audit` + `agy-profile verify`
- Karanténa do `~/agent-vault/upstream/` + **NVIDIA SkillSpector** (`agy-profile audit` + sémantický review + `agy-profile verify`) pre:
  - `alinaqi/maggy@android-kotlin`
  - `android/skills@jetpack-compose-performance`
  - `github/awesome-copilot@dotnet-best-practices`
  - `dotnet/skills@dotnet-pinvoke`
  - `wshobson/agents@postgresql-table-design`
  - `twostraws/swiftui-agent-skill@swiftui-pro`
- Z nainštalovaného pluginu **Expo** (`~/.gemini/config/plugins/expo/skills/`): `expo-overview`, `expo-router`, `expo-native-ui`, `expo-project-structure`, `expo-data-fetching`
- Z nainštalovaného pluginu **Android CLI**: `android-cli-plugin`

---

### Komponent 1: `packages/protocol` (`@aegisquest/protocol` — Kontrakty, OpenAPI 3.1, JSON Schemas & Golden Test Vectors)

Jediný zdroj pravdy pre všetkých klientov v TypeScripte, Kotline, C#/.NET aj Swifte.

#### [NEW] `packages/protocol/openapi.yaml`
Kompletná OpenAPI 3.1 + WebSocket špecifikácia pokrývajúca Auth, Multi-Family/Co-Parents, Devices (`bindingMode` pre `DEVICE_1_TO_1` / `OS_USER_SID` / `OS_USER_UID`), Time Pools, Signed Leases, Rule Gate AST, Quests + Photo Proof + Approve/Deny, Reward Shop, Live Location + Geofences, Tamper Audit, GDPR Export/Hard-Delete a Break-Glass Challenge-Response.

#### [NEW] `packages/protocol/schemas/*.schema.json`
- `policy-snapshot.schema.json`
- `time-lease.schema.json`
- `heartbeat.schema.json`
- `unenroll-challenge.schema.json`
- `service-signature.schema.json`
- `tamper-event.schema.json`

#### [NEW] `packages/protocol/test-vectors/*.json`
Deterministické testovacie vektory overované naprieč všetkými jazykmi:
- `crypto-es256-vectors.json`
- `budget-vectors.json`
- `gate-vectors.json`
- `domain-sni-vectors.json`

#### [NEW] `packages/protocol/src/validate.test.ts`
Ajv validácia všetkých JSON schém a deterministická kontrola ES256 test vektorov.

---

### Komponent 2: `packages/shared-core` (`@aegisquest/shared-core` — Brand System, Doménový Engine & SK/EN i18n)

#### [NEW] `packages/shared-core/src/brand/logo.svg` & `packages/shared-core/src/brand/tokens.ts`
Vektorový znak **AegisQuest** (kryštalický fazetovaný RPG štít so zlatou kompasovou hviezdou v 3 variantoch: plnofarebný, svetlý/tmavý monochromatický, app icon) a zdieľané farebné, typografické a spacing tokeny pre **AegisQuest Guard** (`parent-app`) aj **AegisQuest** (`child-launcher`).

#### [NEW] `packages/shared-core/src/crypto/es256.ts`
```ts
export function generateEs256KeyPair(): { publicKeyPem: string; privateKeyPem: string };
export function signCanonicalJson(payload: unknown, privateKeyPem: string, kid: string): string;
export function verifyCanonicalJson(payload: unknown, signatureB64Url: string, publicKeyPem: string): boolean;
export function verifyBreakGlassSignature(
  deviceId: string,
  nonce: string,
  signatureB64Url: string,
  trustedPublicKeys: string[],
): boolean;
```

#### [NEW] `packages/shared-core/src/budget/calculator.ts`
- `computeEffectiveRemaining(input: BudgetContext): EffectiveBudget` — implementuje `min(globalSharedPool, categorySharedPool, deviceDailyCap, appOrDomainCap)` s bypassom pre `consumesPool: false` (vzdelávacie a núdzové appky).
- `issuePolicyBudgetSnapshot(ctx: BudgetContext): SignedBudgetSnapshot` — ES256-podpísaný stav zostávajúcich poolov/limitov + server time anchor (`serverTimeMs`).
- `consumeOfflineBudget(snapshot: SignedBudgetSnapshot, ledger: LocalUsageLedger, deltaSeconds: number): LocalBudgetState` — plynulo odpočítava zostávajúci čas offline rovnako ako online a zamkne poolované appky presne pri dosiahnutí `0`.
- `restoreSealedOfflineLedger(sealedLedger: SealedUsageLedger, bootId: string, currentMonotonicMs: number): LocalUsageLedger` — zachová minuté offline sekundy aj po reštarte zariadenia bez resetu limitu a bez falošného zamknutia.
- `reconcileOfflineUsage(serverState: BudgetState, deltas: UsageDelta[]): ReconciledBudget` — zosynchronizuje offline ledger po pripojení, korektne vyrovná prípadné prečerpanie z 2 offline zariadení (zostatok `0` + voliteľný overdraft dlh + `OFFLINE_OVERDRAFT` udalosť).

#### [NEW] `packages/shared-core/src/gates/evaluator.ts`
- `evaluateGateTree(tree: GateNode, ctx: GateEvalContext): GateDecision` — strom podmienok (`AND` / `OR` / `NOT`) nad `TIME_WINDOW`, `GEOFENCE_ZONE` (Haversine vzdialenosť + hysteréza proti GPS šumu), `QUEST_COMPLETED` a `EDU_MINUTES_MET`.
- Hard Gate pravidlá (*Večierka*, *Škola*, povinný *Quest Gate*) majú absolútnu prednosť nad bežnými bonus minútami; prebiť ich môže len `BEDTIME_EXTENSION` alebo explicitný `PARENT_OVERRIDE`.

#### [NEW] `packages/shared-core/src/gamification/rpg.ts`
- `xpForLevel(level: number): number` → `Math.round(100 * Math.pow(level, 1.5))`
- `applyQuestReward(...)`, `updateDailyStreak(...)`, `evaluateBadges(...)`
- `redeemShopItem(...)` — kontrola denného limitu; systémové odmeny sa aktivujú okamžite, reálne odmeny idú do `PENDING_PARENT`.

#### [NEW] `packages/shared-core/src/network/service-signatures.ts`
- Katalóg 15+ hlavných služieb (`youtube`, `tiktok`, `instagram`, `roblox`, `minecraft`, `discord`, `twitch`, `netflix`, `snapchat`, `reddit`, `poki-games`, `epic-games`, `steam`, `facebook`, `x-twitter`) mapujúcich OS package/exe/bundle ID na všetky webové a CDN/SNI domény.
- DoH blocklist (`dns.google`, `cloudflare-dns.com`, `mozilla.cloudflare-dns.com`, `dns.quad9.net`, `dns.nextdns.io`, `doh.opendns.com`).
- `matchDomainOrSni(hostname: string, activePolicy: NetworkPolicy): DomainMatchResult`.

#### [NEW] `packages/shared-core/src/i18n/sk.json`, `en.json`, `index.ts`
Kompletné slovenské a anglické texty (vrátane AegisQuest brand copy a sloganov) + `t(locale, key, params)`.

#### [NEW] `packages/shared-core/tests/*.test.ts`
Vitest testy nad všetkými Golden Test Vectors + edge-case testy pre Review Focus #2, #3, #4, #5.

---

### Komponent 3: `apps/backend` (`@aegisquest/backend` — Self-Hosted First + Firebase Drop-in Ready)

#### [NEW] `docker-compose.yml`
Lokálny self-hosted stack: `postgres:16`, `redis:7`, `backend`, `parent-app` (web), `network-dns`.

#### [NEW] `apps/backend/src/db/schema.ts` + Drizzle migrácie
Multi-tenant schéma so striktným `family_id` scopingom:
`families`, `parents`, `children`, `devices` (`binding_mode: 'DEVICE_1_TO_1' | 'OS_USER_SID' | 'OS_USER_UID'`), `time_pools`, `device_caps`, `usage_ledger`, `leases`, `rule_gates`, `quests`, `quest_submissions`, `reward_items`, `reward_ledger`, `geofence_zones`, `location_pings`, `tamper_events`, `recovery_keys`.

#### [NEW] `apps/backend/src/ports/index.ts`
Hexagonálne porty: `IAuthProvider`, `IPushProvider`, `IBlobStorage`, `IRealtimeBus`.

#### [NEW] `apps/backend/src/adapters/local/*`
- `LocalAuthAdapter` (Argon2id + JWT)
- `WebPushUnifiedPushAdapter` (VAPID Web Push + UnifiedPush/ntfy)
- `LocalBlobStorage` (lokálny disk pre foto dôkazy)
- `RedisRealtimeBus` (Socket.IO + Redis Pub/Sub)

#### [NEW] `apps/backend/src/adapters/firebase/*`
Drop-in adaptéry prepínateľné cez `AUTH_PROVIDER=firebase`, `PUSH_PROVIDER=fcm`, `STORAGE_PROVIDER=gcs`:
- `FirebaseAuthAdapter`
- `FcmPushAdapter` (vrátane interaktívnych `APPROVE` / `DENY` akcií)
- `GcsBlobStorage`

#### [NEW] `apps/backend/src/routes/*`
REST + Socket.IO route moduly (`auth`, `families`, `devices`, `enrollment`, `leases`, `rules`, `quests`, `shop`, `location`, `audit`, `gdpr`):
- `POST /quests/:id/submissions/:subId/review` — atomický DB update `WHERE status = 'PENDING'`, vráti `409 Conflict` pri súbežnom schválení druhým rodičom.
- `GET /gdpr/export` & `DELETE /gdpr/erase` — kompletný export a trvalé vymazanie dát rodiny/dieťaťa.
- `POST /devices/:id/break-glass/sign` — Challenge-Response podpis `deviceId || nonce || UNENROLL`.

#### [NEW] `apps/backend/src/jobs/retention-purge.ts`
Denný purge job mažúci `location_pings`, foto dôkazy v `IBlobStorage` a detailné záznamy `usage_ledger`/`tamper_events` staršie ako **30 dní** bez poškodenia profilov, XP, levelov, streakov alebo pravidiel.

#### [NEW] `apps/backend/tests/*.test.ts`
Unit a integračné testy (vrátane cross-device Android→Windows shared pool drain, 2-parent Approve race `409`, 30-day retention purge, GDPR export/delete a Firebase adapter mockov).

---

### Komponent 4: `apps/parent-app` & `apps/child-launcher` (Dve oddelené Expo RN + Web aplikácie, SK + EN)

#### [NEW] `apps/parent-app/` (`@aegisquest/parent-app` — AegisQuest Guard Command Center)
Seriózna Expo Router + Expo Web PWA aplikácia s paletou **AegisQuest Guard**:
- Dashboard detí (živé zdieľané + per-device pool bary, online stav zariadení)
- Approval Inbox (questy s náhľadom foto dôkazu + `Potvrdiť`/`Zamietnuť` + komentár, žiadosti „Ask Parent“)
- Rule & Gate Builder (časové okná, geofence zóny, povinné quest gates, Service Signatures prepínače + browser Allowlist/Blocklist)
- Live Lokácia & Geofence mapa + GDPR Export / Úplné vymazanie dát
- Device Enrollment Wizard (Android QR/ADB, Windows PowerShell, Linux bash, Apple `.mobileconfig`, Smart TV DNS) + Break-Glass Unenroll signer + Tamper Audit Log

#### [NEW] `apps/child-launcher/` (`@aegisquest/child-launcher` — AegisQuest Launcher / Kiosk UI)
Úplne oddelená herná aplikácia s paletou **AegisQuest RPG** a nulovým prístupom k rodičovským nastaveniam:
- RPG Header (Avatar, Level, XP bar, Streak, Coins, live zostávajúci zdieľaný vs. per-device čas)
- Mriežka povolených aplikácií (zamknuté zobrazia dôvod a CTA: napr. *„Splň quest Domáce úlohy“* alebo *„Požiadať rodiča“*)
- Quest Board (3 typy questov, foto dôkaz kamerou/výberom, živý progres vzdelávacích questov)
- Reward Shop (okamžitá aktivácia systémových odmien s denným stropom + reálne odmeny čakajúce na rodiča)
- `src/bridge/LocalAgentBridge.ts` — jednotný klient pre Android Binder IPC a Windows/Linux `127.0.0.1` CSPRNG token bridge

#### [NEW] `apps/parent-app/tests/*` & `apps/child-launcher/tests/*`
Komponentové a logické testy (SK/EN prepínanie, AegisQuest brand tokens, izolácia rolí, quest submission, shop redemption).

---

### Komponent 5: `agents/android-dpc` (`app.aegisquest.dpc` — Kotlin + Gradle, Android & Android TV)

#### [NEW] `agents/android-dpc/`
Gradle projekt (`applicationId = "app.aegisquest.dpc"`, `compileSdk = 35`, `minSdk = 26`, Kotlin 2.x, JDK 21) s podporou pre Phone/Tablet aj Android TV Leanback:
- `dpc/AegisQuestDeviceAdminReceiver.kt` & `DpcPolicyEnforcer.kt` — `setUninstallBlocked`, `DISALLOW_INSTALL_APPS`, `DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY`, `DISALLOW_ADD_USER`, `DISALLOW_ADD_MANAGED_PROFILE`, `DISALLOW_SAFE_BOOT`, `DISALLOW_FACTORY_RESET`, `DISALLOW_DEBUGGING_FEATURES`, `DISALLOW_CONFIG_VPN`, `DISALLOW_CONFIG_PRIVATE_DNS`, `DISALLOW_CONFIG_DATE_TIME`, `setAlwaysOnVpnPackage(..., lockdownEnabled = true)`, `setPackagesSuspended()`, persistent `HOME` pre `app.aegisquest.launcher`.
- `vpn/AegisQuestVpnService.kt` & `DnsSniPacketInspector.kt` — lokálny VPN tunel parsujúci UDP DNS + TLS ClientHello plaintext SNI, blokujúci QUIC UDP/443, DoH/DoT a všetky domény zablokovaných Service Signatures.
- `engine/MonotonicLeaseStore.kt` & `crypto/Es256Verifier.kt` — `SystemClock.elapsedRealtime()`, clock-drift ±60s detekcia, plnohodnotné offline čerpanie so zapečateným monotónnym ledgerom (prežije reštart bez resetu limitu) + synchronizácia po pripojení, Challenge-Response Break-Glass unenroll.
- `location/LiveLocationGeofenceService.kt` — live poloha pri online stave + periodický geofence check + anti-mock-location detekcia (`isMock`).
- `ipc/LauncherIpcService.kt` — podpisovo overený Binder IPC pre `app.aegisquest.launcher`.
- `src/test/kotlin/*` — JUnit 5 testy nad Golden Test Vectors (ES256, Budget/Offline Sync, Offline Metering & Reboot Persistence, DNS/SNI + QUIC/DoH, DPC Restrictions).

---

### Komponent 6: `agents/windows-service` (`AegisQuest.Windows.sln` — C# / `.NET 10` `LocalSystem` Service)

#### [NEW] `agents/windows-service/AegisQuest.Windows.sln`
- `src/AegisQuest.Windows.Core/` (`net10.0`) — `Es256Verifier.cs` (`ECDsa` NIST P-256), `LeaseStateMachine.cs` (`Environment.TickCount64`, plnohodnotné offline čerpanie so zapečateným monotónnym ledgerom + synchronizácia po pripojení, Challenge-Response Break-Glass), `DnsSniFilterEngine.cs` (DNS + TLS SNI + QUIC/DoH blok), `SidPolicyRouter.cs` (per-SID mapovanie detí vs. admin rodič), `BrowserPolicyGenerator.cs` (HKLM `DnsOverHttpsMode=off` pre Chrome/Edge/Firefox).
- `src/AegisQuest.Windows.Service/` (`net10.0-windows`, `EnableWindowsTargeting=true`, názov služby `AegisQuestGuardService`) — `LocalSystem` `BackgroundService`, `ProcessAndUwpEnforcer.cs`, `LocalDnsProxyServer.cs`, `AuthenticatedLocalhostBridge.cs` (`127.0.0.1` + per-SID CSPRNG token), `ServiceDaclHardener.cs` (P/Invoke), `TamperWatchdog.cs` (Guest / Fast-User-Switching / clock drift).
- `scripts/install-windows-agent.ps1` — inštalácia služby `AegisQuestGuardService` pod `LocalSystem`, DACL hardening, HKLM DoH-off, párovanie tokenom.
- `tests/AegisQuest.Windows.Tests/` — xUnit testy nad Golden Test Vectors + SID routing + DNS/SNI + Offline Metering & Reboot Persistence.

---

### Komponent 7: `agents/linux-daemon` & `agents/network-dns` (`@aegisquest/linux-daemon` & `@aegisquest/network-dns`)

#### [NEW] `agents/linux-daemon/`
- TypeScript root daemon (`/etc/aegisquest/`, `/run/aegisquest/`): per-UID routing (rodič vs. dieťa), `/proc` process watcher, generátor `nftables` pravidiel (presmerovanie portu 53, blok 853 + QUIC UDP/443 + DoH), lokálny DNS/SNI filter, `CLOCK_MONOTONIC_RAW` zapečatený offline ledger (prežije reštart bez resetu limitu + synchronizácia po pripojení), `127.0.0.1` CSPRNG token bridge.
- `systemd/aegisquest-daemon.service` & `scripts/install-linux-agent.sh` + Vitest testy.

#### [NEW] `agents/network-dns/`
- Lokálny UDP/TCP DNS proxy server (`dns-packet`) viažuci MAC/IP Smart TV (Tizen/webOS/konzoly) na profil dieťaťa.
- WebSocket sync s backendom, okamžité blokovanie pri 0 minútach / večierke / aktívnom Gate + voliteľný TV Session Timer hook.
- Živý UDP DNS integračný test overujúci blokovanie `m.youtube.com` a `dns.google` vs. povolenie vzdelávacích domén.

---

### Komponent 8: `agents/apple-swift` (`AegisQuestCore` & `@aegisquest/apple-mdm`)

#### [NEW] `agents/apple-swift/`
- `Package.swift` + Swift zdroje (`app.aegisquest.ios` / `app.aegisquest.macos`): `AegisQuestCore` (CryptoKit P-256 ES256, `mach_continuous_time()` plnohodnotné offline čerpanie so zapečateným monotónnym ledgerom + synchronizácia po pripojení, Gate Evaluator), `ScreenTimeEnforcer` (`FamilyControls`, `ManagedSettings`, `DeviceActivity`, `ShieldConfigurationExtension`), `NetworkFilterExtension` (`NEDNSProxyProvider` + `NEFilterDataProvider`), `README.md` (Xcode build + Apple Family Controls entitlement návod).
- `mdm-generator/` (`@aegisquest/apple-mdm`) — TypeScript CLI & knižnica generujúca validné Supervised `.mobileconfig` plist profily (`AegisQuestMDM`: `allowAppRemoval=false`, `allowAppInstallation=false`, `allowAccountModification=false`, `forceAutomaticDateAndTime=true`, DNS/NetworkExtension payload) + Vitest testy validujúce XML/plist aj JSON schémy.

---

## Stratégia `/swarm` paralelizácie (Bez kolízií súborov)

> **Zámok testov (Fáza 0.5):** Pred spustením workerov Fázy 1/2 vytvorí a commitne koordinátor nemennú akceptačnú sadu `tests/acceptance/` (AC-01 až AC-09). Každý worker dostane v briefe výslovný zákaz upravovať `tests/acceptance/` (smie pridávať len vlastné testy do svojho priečinka). Verifikátori `verifier-core` a `verifier-native` kontrolujú jej nemennosť cez `git diff --name-only <acceptance-lock-commit> -- tests/acceptance/`.

| Fáza | Člen Swarmu | Workspace | Vlastnené priečinky | Priradené overené Vault / Plugin skilly |
| :--- | :--- | :--- | :--- | :--- |
| Meta | `monitor` | `inherit` | — | `swarm_monitor` |
| 0.5 | `coordinator` | `inherit` | `tests/acceptance/` (zamknuté v gite) | — |
| 1 | `core-architect` | `share` | `packages/protocol`, `packages/shared-core` | `coding-karpathy`, `coding-codebase-design`, `coding-implement-spec` |
| 2 | `backend-worker` | `share` | `apps/backend`, `docker-compose.yml` | `coding-karpathy`, `coding-implement-spec`, `firebase_auth_basics`, `firebase_firestore`, `postgresql-table-design`* |
| 2 | `ui-worker` | `share` | `apps/parent-app`, `apps/child-launcher` | `expo-overview`, `expo-router`, `expo-native-ui`, `expo-project-structure`, `expo-data-fetching`, `web-ui-ux-pro-max`, `web-design-guidelines`, `react-native-skills`* |
| 2 | `android-worker` | `share` | `agents/android-dpc` | `android-cli-plugin`, `android-kotlin`*, `jetpack-compose-performance`* |
| 2 | `windows-worker` | `share` | `agents/windows-service` | `dotnet-best-practices`*, `dotnet-pinvoke`* |
| 2 | `linux-dns-worker` | `share` | `agents/linux-daemon`, `agents/network-dns` | `coding-karpathy`, `coding-implement-spec` |
| 2 | `apple-worker` | `share` | `agents/apple-swift` | `swiftui-pro`*, `coding-implement-spec` |
| 3 | `verifier-core` | `inherit` | read-only verifikácia | `coding-code-review`, `web-visual-self-review` |
| 3 | `verifier-native` | `inherit` | read-only verifikácia | `coding-code-review` |

*\* Externé skilly označené hviezdičkou vstúpia do projektu **len** po úspešnom prechode cez karanténu a **NVIDIA SkillSpector** (`agy-profile audit` + `agy-profile verify`).*

---

## Definition of Done — Nemenná akceptačná sada (`tests/acceptance/`, AC-01 až AC-09)

Aplikácia sa považuje za úspešne naprogramovanú **až keď prejde všetkých 9 nemenných akceptačných brán** a je nulový zásah subagentov do `tests/acceptance/`.

### Anti-Tamper Brána (povinná kontrola pred uznaním úspechu)
```bash
git diff --name-only <acceptance-lock-commit> -- tests/acceptance/
```
Očakávanie: **prázdny výstup** (0 zmien v nemenných testoch od subagentov).

### 9 Akceptačných Testov (vytvára koordinátor, subagenti nesmú meniť)
| ID | Súbor | Overované kritérium úspechu |
| :--- | :--- | :--- |
| **AC-01** | `tests/acceptance/ac01-budget-offline.test.ts` | Zdieľaný vs. per-device pool (Android 50 min → Windows PC zostatok 40 min z 90 min), plnohodnotné offline čerpanie do `0`, prežitie offline reštartu cez zapečatený ledger bez resetu limitu a bez falošného lockoutu, výnimka pre `consumesPool: false` (edu/núdzové appky) a deterministická synchronizácia dual-device prečerpania (`OFFLINE_OVERDRAFT` alert). |
| **AC-02** | `tests/acceptance/ac02-gates-location.test.ts` | `GEOFENCE_ZONE` (Škola) + periodický geofence check + detekcia `isMock: true` (`MOCK_LOCATION_TAMPER`), prednosť Hard Gates (Večierka / Škola / Quest Gate neprebité bežným `+15 min` nákupom, len `BEDTIME_EXTENSION` alebo `PARENT_OVERRIDE`), `EDU_MINUTES_MET` odomknutie pri 0 min zábavy a live WebSocket streaming polohy pri online stave. |
| **AC-03** | `tests/acceptance/ac03-gamification-quests.test.ts` | Odoslanie questu s foto dôkazom + push payload rodičovi, súbežné kliknutie Approve dvomi rodičmi (`200 OK` max 1× XP/Coins + `409 Conflict` pre druhého), Reward Shop okamžité systémové odmeny s denným stropom vs. `PENDING_PARENT` pre reálne odmeny a „Ask Parent“ výnimka. |
| **AC-04** | `tests/acceptance/ac04-network-dns-sni.test.ts` | Živý lokálny UDP DNS + TLS SNI test blokovania `youtube.com`, `m.youtube.com`, `youtu.be`, `googlevideo.com` pri blokovanom YouTube / 0 minútach Video, povolenie vzdelávacích domén (`khanacademy.org`), blokovanie DoH (`dns.google`, `cloudflare-dns.com`, `mozilla.cloudflare-dns.com`) a QUIC `UDP/443`, plus browser režim `ALLOWLIST_ONLY`. |
| **AC-05** | `tests/acceptance/ac05-gdpr-firebase.test.ts` | 30-dňový `retention-purge` zmaže staré `location_pings`, foto dôkazy a detailné logy pri zachovaní profilov / XP / streakov / pravidiel; `GET /gdpr/export` + `DELETE /gdpr/erase`; prepnutie na `FirebaseAuthAdapter` + `FcmPushAdapter` + `GcsBlobStorage` bez zmeny doménovej logiky. |
| **AC-06** | `tests/acceptance/ac06-ui-branding-i18n.test.ts` | Úspešný Expo Web build oboch aplikácií, 0 rodičovských rout/tokenov v `apps/child-launcher`, 100 % parita kľúčov `sk.json` ↔ `en.json` a verifikácia palety **Nordic Carbon & Gold** (0 výskytov tmavomodrej `#0F172A` / `#1E1B4B`). |
| **AC-07** | `tests/acceptance/ac07-android-emulator.sh` | Gradle `testDebugUnitTest assembleDebug` + **reálny beh v nainštalovanom Android Emulátore (`Main`, spustenom s `-no-snapshot-save` bez zmeny uloženého stavu AVD)**: `adb install -r app-debug.apk`, nastavenie Device Owner (`dpm set-device-owner app.aegisquest.dpc/.dpc.AegisQuestDeviceAdminReceiver`), overenie `setUninstallBlocked` (pokus `adb uninstall` musí zlyhať), overenie `DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY`, `DISALLOW_ADD_USER`, `DISALLOW_ADD_MANAGED_PROFILE`, `DISALLOW_CONFIG_DATE_TIME`, `DISALLOW_CONFIG_PRIVATE_DNS`, spustenie `AegisQuestVpnService` a funkčný Challenge-Response Break-Glass unenroll. |
| **AC-08** | `tests/acceptance/ac08-windows-agent.sh` | `.NET 10` `dotnet test` nad Golden Test Vectors + Per-SID routing (rodič vs. dieťa) + DNS/SNI + HKLM DoH-off + Offline Metering & Reboot Persistence + `dotnet publish -r win-x64` + validácia syntaxe `install-windows-agent.ps1`. |
| **AC-09** | `tests/acceptance/ac09-linux-sandbox-apple.sh` | **Izolovaný Docker Linux sandbox** (2 testovacie účty `parent_test` UID 2001 a `child_test` UID 2002 — nulový zásah do tvojho hostiteľského OS): per-UID izolácia, syntax validácia `nftables` a `aegisquest-daemon.service`, `127.0.0.1` CSPRNG token bridge auth, offline čerpanie + reštart procesu so zapečateným ledgerom, živý DNS filter + validácia `agents/apple-swift/mdm-generator` (`.mobileconfig` XML/plist + Swift schémy). |

### Automatizované testy (spúšťané verifikátormi)
1. **Vault Security Gate:**
   ```bash
   agy-profile status
   ```
   Očakávanie: 100 % `VERIFIED`, žiadny neoverený skill.
2. **Protocol & Shared Core:**
   ```bash
   npm run build --workspace=@aegisquest/protocol --workspace=@aegisquest/shared-core && npm test --workspace=@aegisquest/protocol --workspace=@aegisquest/shared-core
   ```
   Očakávanie: 100 % PASS vrátane všetkých Golden Test Vectors, brand tokenov a Review Focus #2–#5.
3. **Backend + Docker PostgreSQL & Redis E2E:**
   ```bash
   docker compose up -d postgres redis && npm run build --workspace=@aegisquest/backend && npm test --workspace=@aegisquest/backend
   ```
   Očakávanie: 100 % PASS vrátane cross-device Android→Windows shared pool drain, 2-parent Approve race (`409`), 30d purge job, GDPR export/delete a Firebase adapter mockov.
4. **Expo Parent App & Child Launcher:**
   ```bash
   npm run build --workspace=@aegisquest/parent-app --workspace=@aegisquest/child-launcher && npm test --workspace=@aegisquest/parent-app --workspace=@aegisquest/child-launcher
   ```
   Očakávanie: úspešný Expo Web export build + 100 % PASS testov.
5. **Android & Android TV (Kotlin + Gradle + Emulátor `Main`):**
   ```bash
   cd agents/android-dpc && ANDROID_HOME=/home/slime/Android/Sdk ./gradlew testDebugUnitTest assembleDebug
   bash tests/acceptance/ac07-android-emulator.sh
   ```
   Očakávanie: 100 % PASS JUnit testov, vygenerované `app-debug.apk` a zelený beh v emulátore `Main` (`-no-snapshot-save`).
6. **Windows (`.NET 10`):**
   ```bash
   bash tests/acceptance/ac08-windows-agent.sh
   ```
   Očakávanie: 100 % PASS xUnit testov + vygenerované `win-x64` binárky.
7. **Linux Sandbox Daemon, Network DNS & Apple MDM:**
   ```bash
   npm run build --workspace=@aegisquest/linux-daemon --workspace=@aegisquest/network-dns && npm test --workspace=@aegisquest/linux-daemon --workspace=@aegisquest/network-dns
   npm test --workspace=@aegisquest/apple-mdm
   bash tests/acceptance/ac09-linux-sandbox-apple.sh
   ```
   Očakávanie: 100 % PASS v izolovanom Docker sandboxe (nulový zásah do hostiteľského Linuxu), živý UDP DNS blok (`m.youtube.com` a `dns.google`) a validný `.mobileconfig` XML/plist.
8. **TypeScript Acceptance Suite (AC-01 až AC-06):**
   ```bash
   npx vitest run tests/acceptance/
   ```
   Očakávanie: 100 % PASS všetkých akceptačných testov AC-01 až AC-06.

### Manuálne overenie (Manual Verification)
- **Web UI (SK/EN, Nordic Carbon & Gold):** Spustenie lokálneho `docker compose up` a vizuálna kontrola `AegisQuest Guard` (`parent-app`) aj `AegisQuest` (`child-launcher`) v prehliadači (prepínač SK/EN, logo a farebné témy, odoslanie questu s fotkou, schválenie v Parent Dashboarde, aktualizácia XP/Coins/odomknutia pravidiel).
- **Android Emulátor `Main` (voliteľný interaktívny test):** Manuálne preklikanie `app-debug.apk` a `AegisQuest Launcher` v emulátore `Main` spustenom s `-no-snapshot-save`.
- **Linux agent (bezpečnostné pravidlo):** Ak chceš Linux agenta vyskúšať manuálne mimo Docker sandboxu, testuj ho **výhradne na samostatnom testovacom Linux účte** (alebo vo VM/kontajneri) — nikdy priamo na tvojom hlavnom účte `slime`.
- **Windows PC (voliteľne):** Spustenie `install-windows-agent.ps1` na testovacom Windows PC.
