# Football Youth Director — Game Plan

## Context

Build an open-source football youth academy management sim where the player **is the Youth Director** — starting unemployed, earning coaching licenses, and climbing from grassroots to running a Category 1 elite academy. Inspired by Football Manager's depth but with a more visually appealing, modern UI. Core gameplay is conversation-driven (not match-watching), powered by a local LLM that generates dynamic dialogue trees for interactions with coaches, players, agents, parents, and board members.

---

## Tech Stack

| Layer | Choice | Rationale |
|-------|--------|-----------|
| **App shell** | Tauri v2 | Rust backend for performance + local LLM inference. Web frontend for rich UI. ~5MB binary vs Electron's 150MB. Open-source. |
| **Frontend** | React 19 + TypeScript + Vite | Largest ecosystem, best for complex stateful UIs. Vite for fast dev. |
| **UI styling** | Tailwind CSS + shadcn/ui | Dark modern dashboard + illustrative character art. Consistent design system. |
| **State management** | Zustand | Lightweight, works well with Tauri IPC. |
| **Backend / game engine** | Rust (Tauri commands) | Game simulation, save/load, LLM inference, data management. |
| **LLM (Win/Linux)** | `llama-cpp-2` crate + LFM2.5-1.2B-Thinking Q8_0 GGUF (1.25GB) | In-process Rust inference via Vulkan GPU + CPU fallback. |
| **LLM (macOS)** | Python sidecar + `mlx-lm` + LFM2.5-1.2B-Thinking-MLX-8bit | Native Apple Silicon acceleration via MLX. Tauri sidecar manages Python process. |
| **Data storage** | SQLite via `rusqlite` | Game saves, player database, world state. Embedded, no server. |
| **Data format (moddable)** | JSON/TOML files for leagues, clubs, names, attributes | Community can mod in real-world data. |

---

## Game Design Summary

### Player Role
You are a **Youth Director**. You do NOT watch matches — you manage people, make decisions, and navigate politics. Key interactions happen through LLM-generated dialogue trees.

### Career Mode
1. **Start unemployed or choose a Club** — choose background (ex-player, sport scientist, scout, fresh graduate)
2. **Study for coaching licenses** — UEFA C -> B -> A -> Pro/Youth A (costs time + money, unlocks job tiers)
3. **Apply for jobs** — browse openings, submit applications, interview (LLM dialogue)
4. **Get hired** — start at a small club, work your way up
5. **Get headhunted / fired** — reputation system drives career mobility

### Core Gameplay Pillars

**1. Scouting & Recruitment**
- Deploy scouts to regions/tournaments
- Review scout reports (LLM-flavored prose)
- Invite trialists, run trials, decide intake
- Compete with AI clubs for talent
- Manage recruitment budget

**2. Training & Development**
- Set training philosophy (possession, direct, high-press, mentality, technical, etc.)
- Design development paths per player (Individual Development Plans)
- Observe training sessions (choose which age group — opportunity cost)
- FM-style attributes with hidden potential
- Injury/load management via sports science

**3. Politics & Relationships**
- **Board**: Budget requests, justify ROI, fight for prodigy retention or acquisition, present academy quarterly value
- **First team manager**: Philosophy alignment, player promotion timing, resist demands for unready players, persuade prodigy promotion
- **Parents**: Manage expectations, especially for younger age groups
- **Agents**: Negotiate, resist destabilization, leverage good agents
- **Coaches**: Hire, fire, mentor, align to your philosophy, interact with Football Director and/or President for staff management ("coach of coaches only at the youth domain")
- **Players**: Morale, discipline, welfare, contract talks (LLM dialogue)

### Time System
- **Day-by-day simulation** with a calendar
- Plan weekly/monthly agenda
- Each day: choose activities from available options (observe training, meet player, review scouts, etc.)
- Decide on sudden conflicting options (eg. observe/meet potential prodigy in person vs urgent meeting with board)
- Time and Relationship management IS the core tension — you can't be everywhere and please everyone
- Weekly rhythm: training days, match days, meeting days
- Seasonal rhythm: pre-season trials, transfer windows, scholarship decisions, end-of-season reviews

### Key Decision Points
- **Release/retain players** (ages 14-16) — emotionally heavy, long-term consequences
- **Youth contract offers** (ages 15-16) — youth contract decision day, 10-18 spots, expectations delivery, wrong balance has 3-5 year impact
- **Professional contracts** (U18) — financial risk vs losing talent, agent/parents/board/senior coach pressure
- **First team promotion** — timing is everything, agent/parents/board/senior coach pressure
- **Loan destinations** — good loan accelerates, bad loan ruins
- **Philosophy** — cascading effects on all development

### Match System
- Matches happen in the background (simulated by game engine: youth coaches capability, young athlete mentality/perfomance/capability/potential)
- You receive **results, reports, and highlights** (text + pre-rendered scenes)
- Your influence is indirect: training, tactics philosophy, team selection guidance to coaches
- Key moments surface as events (e.g., "Your U18 striker scored a hat-trick in the FA Youth Cup", "Your U16 prodigy is being scouted by World class clubs")

### World Structure
- Real-world inspired leagues (fictional names, real structure)
- 4-tier academy category system (EPPP model)
- Age groups: U14 through U21/U23
- 150-250 players at Category 1, fewer at lower tiers
- Moddable: JSON/TOML data files for clubs, leagues, player names, nationalities

---

## LLM Integration

### Model: LFM2.5-1.2B-Thinking (Liquid AI)
- **Architecture**: Hybrid — 16 layers (10 double-gated LIV convolution blocks + 6 GQA attention blocks). NOT a standard transformer.
- **Context window**: 32,768 tokens (more than enough — we'll use 512-1024 for dialogue)
- **Special features**: Chain-of-thought reasoning via `<think>` tags, tool calling support
- **Prompt format**: ChatML — `<|im_start|>system\n...<|im_end|>\n<|im_start|>user\n...<|im_end|>\n<|im_start|>assistant\n`
- **Recommended params**: Temperature 0.05-0.1, Top K 50, Top P 0.1, Repetition penalty 1.05

### Platform-Specific Inference

**Windows / Linux — llama.cpp (in-process)**
- `llama-cpp-2` Rust crate linked into Tauri binary
- Model: `LFM2.5-1.2B-Thinking-Q8_0.gguf` (1.25 GB)
- GPU: Vulkan (works on AMD, NVIDIA, Intel) with CPU fallback (AVX2/AVX-512)
- Inference runs on `tokio::task::spawn_blocking` to avoid blocking UI
- Performance: ~239 tok/s on AMD CPU, faster on GPU
- Model loaded lazily on first dialogue (1-3 sec from SSD), stays in memory

**macOS — MLX (Python sidecar)**
- Model: `LFM2.5-1.2B-Thinking-MLX-8bit` (official Liquid AI MLX variant)
- Tauri sidecar process runs a small Python script using `mlx-lm`
- Communication: stdio JSON-RPC between Tauri and Python process
- Native Apple Silicon unified memory — no CPU/GPU transfer overhead
- Sidecar launched on first dialogue request, stays alive
- Bundled via PyInstaller or shipped with embedded Python + mlx-lm

```
Windows / Linux:  Tauri App -> llama-cpp-2 (in-process) -> GGUF
macOS:            Tauri App -> stdio JSON-RPC -> Python sidecar -> mlx-lm
```

### Unified Inference Abstraction
A Rust trait `LlmBackend` abstracts over both backends:
```rust
#[async_trait]
trait LlmBackend {
    async fn generate(&self, prompt: &str, grammar: &str, max_tokens: u32) -> Result<String>;
    fn is_loaded(&self) -> bool;
    async fn load_model(&self) -> Result<()>;
}
```
- `LlamaCppBackend` implements it for Windows/Linux (in-process)
- `MlxSidecarBackend` implements it for macOS (stdio JSON-RPC to Python)
- Runtime detection at startup picks the right backend

### Dialogue Tree Generation
- LLM generates structured JSON dialogue nodes using **GBNF grammar constraints** (llama.cpp) or **JSON schema enforcement** (mlx-lm structured output)
- Grammar guarantees valid JSON output — no parsing failures
- Each node: NPC line + emotion + 3 player response choices with tone and outcome hints
- The `<think>` tags from the Thinking model are stripped before parsing — but the chain-of-thought reasoning improves dialogue quality for free
- **Lazy branching**: generate next node only when player picks a choice (1-2 sec, masked by "NPC thinking" animation, use "thinking" to describe NPC emotion)

### Prompt Template (ChatML format)
```
<|im_start|>system
You are a dialogue writer for a football youth academy game. Generate realistic dialogue
for NPC interactions. Respond ONLY with valid JSON matching the schema below. No other text.
Schema: {"npc_line": string, "emotion": "neutral"|"happy"|"angry"|"sad"|"excited"|"nervous",
"choices": [{"text": string, "tone": "friendly"|"aggressive"|"diplomatic"|"sarcastic"|"pleading",
"outcome": string}]}
<|im_end|>
<|im_start|>user
SCENE: {scene_description}
NPC: {name}, {role} (personality: {traits}, mood: {mood})
RELATIONSHIP: {relationship_level}
CONTEXT: {recent_events}
Generate the NPC's line and 3 player response choices.
<|im_end|>
<|im_start|>assistant
```

### Model Distribution
- Download on first run (show progress bar) — keeps installer small
- Win/Linux: Download Q8_0 GGUF (1.25 GB) from Hugging Face
- macOS: Download MLX-8bit variant + bundle mlx-lm Python environment
- Store in app data directory
- Fallback: hand-written templates for critical moments or if generation fails

---

## Architecture Overview

```
football-youth-director/
├── src-tauri/                    # Rust backend (Tauri)
│   ├── Cargo.toml
│   ├── src/
│   │   ├── main.rs               # Tauri app setup
│   │   ├── state.rs              # App state (game state, LLM engine)
│   │   ├── commands/             # Tauri IPC command handlers
│   │   │   ├── mod.rs
│   │   │   ├── game_cmd.rs       # New game, save, load, advance day
│   │   │   ├── dialogue_cmd.rs   # LLM dialogue generation
│   │   │   ├── player_cmd.rs     # Player queries, scouting
│   │   │   └── career_cmd.rs     # License study, job applications
│   │   ├── llm/                  # LLM inference module
│   │   │   ├── mod.rs
│   │   │   ├── backend.rs        # LlmBackend trait definition
│   │   │   ├── llamacpp.rs       # LlamaCppBackend (Win/Linux, in-process Q8 GGUF)
│   │   │   ├── mlx_sidecar.rs    # MlxSidecarBackend (macOS, Python sidecar)
│   │   │   ├── prompt.rs         # ChatML prompt templates
│   │   │   ├── dialogue.rs       # Dialogue tree types + generation pipeline
│   │   │   └── grammar.rs        # GBNF grammar definitions
│   │   ├── simulation/           # Game simulation engine
│   │   │   ├── mod.rs
│   │   │   ├── world.rs          # World state, clubs, leagues
│   │   │   ├── match_engine.rs   # Match simulation (results only)
│   │   │   ├── training.rs       # Training simulation + development
│   │   │   ├── calendar.rs       # Day/week/season progression
│   │   │   ├── transfer.rs       # Transfer market, loans, contracts
│   │   │   ├── scouting.rs       # Scout deployment + reports
│   │   │   └── career.rs         # Licenses, reputation, job market
│   │   ├── data/                 # Data models
│   │   │   ├── mod.rs
│   │   │   ├── player.rs         # Player attributes, potential, IDP
│   │   │   ├── staff.rs          # Coaches, scouts, medical
│   │   │   ├── club.rs           # Club, academy, facilities
│   │   │   └── league.rs         # League structure, fixtures
│   │   └── db/                   # SQLite persistence
│   │       ├── mod.rs
│   │       └── schema.rs         # Tables, migrations
│   └── resources/                # Bundled game data
│       ├── data/                 # Moddable JSON/TOML files
│       │   ├── leagues.json
│       │   ├── clubs.json
│       │   ├── names.json        # Name pools by nationality
│       │   └── attributes.toml   # Attribute definitions
│       └── prompts/              # LLM prompt templates
│           └── dialogue.toml
├── src/                          # React frontend
│   ├── App.tsx
│   ├── main.tsx
│   ├── components/
│   │   ├── layout/               # App shell, sidebar, header
│   │   ├── dashboard/            # Main hub screen
│   │   ├── calendar/             # Day view, schedule
│   │   ├── players/              # Player profiles, squad views
│   │   ├── scouting/             # Scout reports, recruitment
│   │   ├── training/             # Training observation, plans
│   │   ├── dialogue/             # LLM dialogue UI
│   │   ├── career/               # License progress, job board
│   │   ├── transfers/            # Transfer negotiations
│   │   └── board/                # Board meetings, budget
│   ├── stores/                   # Zustand stores
│   ├── hooks/                    # Custom React hooks (Tauri IPC)
│   ├── types/                    # TypeScript type definitions
│   └── assets/                   # Images, illustrations, fonts
├── sidecar/                      # macOS MLX Python sidecar
│   ├── mlx_inference.py          # JSON-RPC server for mlx-lm inference
│   ├── requirements.txt          # mlx-lm + dependencies
│   └── build_sidecar.sh          # PyInstaller bundling script
├── mods/                         # Community mod directory
│   └── example-mod/
├── dev-plans/                    # Detailed implementation guides per phase
├── package.json
├── tsconfig.json
├── tailwind.config.js
├── vite.config.ts
└── README.md
```

---

## Implementation Phases

| Phase | Name | Weeks | Description |
|-------|------|-------|-------------|
| 1 | [Skeleton](dev-plans/PHASE_1.md) | 1-2 | Tauri + React + dark dashboard shell |
| 2 | [Data Model + New Game](dev-plans/PHASE_2.md) | 3-4 | Rust data structures, player gen, new game flow |
| 3 | [Calendar + Core Loop](dev-plans/PHASE_3.md) | 5-7 | Day-by-day sim, activities, events, inbox |
| 4 | [Player Development](dev-plans/PHASE_4.md) | 8-10 | FM attributes, training, growth, IDPs |
| 5 | [Scouting + Recruitment](dev-plans/PHASE_5.md) | 11-13 | Scouts, trials, intake, transfers |
| 6 | [LLM Integration](dev-plans/PHASE_6.md) | 14-17 | llama.cpp + MLX backends, dialogue generation |
| 7 | [Career Progression](dev-plans/PHASE_7.md) | 17-18 | Licenses, job board, interviews, reputation |
| 8 | [Match Simulation](dev-plans/PHASE_8.md) | 19-20 | Background match engine, reports, FA Youth Cup |
| 9 | [Polish + Moddability](dev-plans/PHASE_9.md) | 21-24 | Illustrations, sound, mods, tutorial, settings |

See `dev-plans/PHASE_X.md` for detailed implementation guides.

---

## Player Attribute System (FM-inspired)

### Technical
Crossing, Dribbling, Finishing, First Touch, Heading, Long Shots, Passing, Technique, Free Kicks, Corners

### Physical
Acceleration, Pace, Stamina, Strength, Agility, Balance, Jumping, Natural Fitness

### Mental
Aggression, Anticipation, Bravery, Composure, Concentration, Decisions, Determination, Flair, Leadership, Off the Ball, Positioning, Teamwork, Vision, Work Rate

### Hidden
Current Ability (1-200), Potential Ability (1-200), Professionalism, Ambition, Loyalty, Temperament, Injury Proneness, Consistency, Big Match Temperament

### Youth-Specific
Development Speed, Adaptability, Homesickness Risk, Parent Influence (high for younger players)

### Note
Attributes are shown as grades (F-) through (S+), and they are relative to their age group and position.
Meaning that if a U12 player has 'A' tier in dribbling for his age group + position combo but doesn't improve after his jump for U14 class, it might downgrade (also depends on the position, eg. 'A' tier dribbling as a Center Back might mantain as 'A' tier when he gets older)

### Attributes grade conversion to numerical values
The grades of the youth players are converted to FM-like numerical values (float with 1 decimal value on the backend but integer on the frontend) on the day of youth contract decisions. It is always the day after the current youth team plays against the to-be promoted players (later half of the season) and are evaluated by the whole youth staff and, possibly, by the senior squad staff. (Think of a per-position conversion algorithm)

---

## Key Risks

| Risk | Mitigation |
|------|------------|
| LFM2.5 hybrid architecture not fully supported by llama.cpp | Model already has official GGUF on HF and llama.cpp is listed as supported. Pin to tested llama.cpp version. |
| 1.2B model produces incoherent dialogue | GBNF grammar + low temperature (0.05-0.1) + `<think>` chain-of-thought improves quality + hand-written fallbacks |
| llama.cpp build complexity on Windows | Pin version, document MSVC/CMake setup, CI builds |
| macOS sidecar Python packaging | Bundle via PyInstaller or embedded Python. Test on clean installs. Alternatively explore mlx-rs if mature enough. |
| Scope creep | MVP is core loop only — no visual matches, no multiplayer, no mobile |
| Data balance (player growth, match results) | Iterative playtesting, expose tuning knobs in TOML configs |
