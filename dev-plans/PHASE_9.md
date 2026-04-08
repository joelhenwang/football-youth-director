# Phase 9: Polish + Moddability (Week 21-24)

## Goal
Polish the game with illustrative art for key moments, sound design, a comprehensive mod system for community-created content, settings screen, tutorial/onboarding, and final balance tuning. Prepare for open-source release.

---

## Step-by-Step Implementation

### 9.1 Pre-Rendered Illustration Scenes

Key emotional moments in the game deserve visual treatment. Create or commission illustrated scenes:

**Priority scenes (static illustrations with subtle animation):**

| Scene | Trigger | Mood |
|-------|---------|------|
| **Scholarship Day** | Offering/denying scholarships to U16s | Bittersweet — pride and heartbreak |
| **First Team Debut** | Your academy player plays for first team | Triumph — pitch lights, crowd |
| **Release Conversation** | Releasing a young player | Heavy — office setting, tissues |
| **Signing Day** | New player signs for your academy | Hopeful — pen on paper, smiles |
| **FA Youth Cup Glory** | Winning a cup round / the final | Celebration — team huddle, trophy |
| **Getting Hired** | Accepting a new job | Professional — handshake, stadium tour |
| **Getting Fired** | Being let go by the board | Somber — packing desk, empty office |
| **License Exam Pass** | Passing coaching license | Achievement — certificate, graduation |
| **Transfer Windfall** | Player sold for big fee | Satisfaction — phone call, numbers |
| **Season Start** | First day of new season | Energy — training ground, fresh kits |

**Implementation:**
- Illustrations stored in `src/assets/scenes/`
- SVG or high-quality PNG (with dark theme compatibility)
- Displayed as full-screen overlays or modal with text overlay
- Subtle CSS animations (parallax layers, gentle fade-ins, particle effects)
- Each scene has:
  - Background illustration
  - Optional foreground elements (characters)
  - Text overlay area for narrative description
  - "Continue" button

### 9.2 Sound Design

**Ambient audio layers:**
- Menu/dashboard: subtle ambient office sounds, distant training ground
- Calendar view: clock ticking softly
- Match day: distant crowd noise
- Transfer window: phone ringing, keyboard typing

**Event sounds:**
- New inbox message: gentle notification chime
- Day advance: page turn / calendar flip
- Positive event: subtle positive chord
- Negative event: minor key note
- Button clicks: soft mechanical click
- Scene transitions: whoosh

**Implementation:**
- Use Web Audio API or Howler.js in the React frontend
- Audio files in `src/assets/audio/` (small .ogg files)
- Volume controls in settings
- Mute toggle in header

### 9.3 Mod System

The mod system enables community-created content via JSON/TOML data files.

**`mods/` directory structure:**
```
mods/
├── example-mod/
│   ├── mod.toml              # Mod metadata
│   ├── leagues.json          # Override/extend leagues
│   ├── clubs.json            # Override/extend clubs
│   ├── names.json            # Additional name pools
│   └── README.md             # Mod description
```

**`mod.toml` format:**
```toml
[mod]
name = "English Realism Pack"
version = "1.0.0"
author = "Community"
description = "Replaces fictional clubs with real English football clubs and leagues"
compatibility = "0.1.x"

[data]
leagues = "leagues.json"      # Replaces default leagues
clubs = "clubs.json"          # Replaces default clubs
names = "names.json"          # Extends name pools (merged, not replaced)
```

**Mod loading logic (`src-tauri/src/data/mod_loader.rs`):**
1. Scan `mods/` directory for `mod.toml` files
2. Parse metadata, check compatibility
3. On "New Game", let player select which mods to enable
4. Mod data overrides or extends default data:
   - **Replace mode**: mod file replaces default (leagues, clubs)
   - **Extend mode**: mod file merges with default (names, attributes)
5. Mod selection saved with each game save

**What's moddable:**
- Leagues (structure, teams, names)
- Clubs (names, reputations, academy categories, finances)
- Player names (by nationality)
- Attribute definitions (add custom attributes)
- Training philosophies (custom philosophies with custom weight maps)
- LLM prompt templates (custom dialogue scenarios)

**What's NOT moddable (yet):**
- Game mechanics (match engine, development curves)
- UI layouts
- New features

### 9.4 Settings Screen

**`src/components/settings/Settings.tsx`**

| Category | Settings |
|----------|----------|
| **Game** | Game speed (slow/normal/fast), auto-save frequency, notification level |
| **LLM** | Model quality (if multiple quants available), enable/disable LLM (use templates only), generation timeout |
| **Audio** | Master volume, ambient volume, SFX volume, mute toggle |
| **Display** | UI scale, font size, high contrast mode, reduce animations |
| **Mods** | Enable/disable installed mods, mod load order |
| **Data** | Save file location, export/import saves, clear model cache |

**Tauri commands:**
```rust
#[tauri::command]
async fn get_settings() -> Result<GameSettings, String>;

#[tauri::command]
async fn update_settings(settings: GameSettings) -> Result<(), String>;
```

Settings stored in `settings.toml` in app data directory.

### 9.5 Tutorial / Onboarding

**First-time experience:**

1. **Welcome modal** — brief overview of the game concept
2. **Guided new game** — tooltips during director creation explaining each choice
3. **First day walkthrough** — highlight key UI areas:
   - "This is your inbox — you'll receive scout reports, match results, and event notifications here"
   - "This is the calendar — advance day by day and choose how to spend your time"
   - "Visit the Career tab to start studying for your coaching license"
4. **Contextual hints** — first time you encounter each mechanic:
   - First scout report: "Scouts find players for you. Review their reports and decide who to invite for a trial."
   - First match day: "You can attend one match per day. Attending gives you more detailed reports."
   - First dialogue: "Conversations are powered by AI. Your choices affect relationships and outcomes."

**Implementation:**
- `src/components/tutorial/TutorialOverlay.tsx` — dark overlay with spotlight on target element
- `src/stores/tutorialStore.ts` — tracks which hints have been shown
- Tutorial can be reset in settings
- Can be fully skipped/disabled

### 9.6 Balance Tuning

Create tuning files that are easy to adjust:

**`src-tauri/resources/data/balance.toml`**
```toml
[development]
base_growth_rate = 0.001
age_peak_start = 15
age_peak_end = 19
coach_quality_multiplier = 0.3
facilities_multiplier = 0.2
observation_boost = 0.05

[match_engine]
home_advantage = 1.15
morale_impact = 0.15
fatigue_impact = 0.1
injury_base_probability = 0.02

[career]
license_study_hours_per_day = 4
reputation_gain_per_graduate = 10
board_confidence_decay_per_month = 2

[economy]
category_1_budget_range = [3000000, 8000000]
category_2_budget_range = [1000000, 3000000]
category_3_budget_range = [300000, 1000000]
category_4_budget_range = [50000, 300000]
```

All simulation constants pulled from this file — no magic numbers in code.

### 9.7 Open-Source Release Preparation

**Repository cleanup:**
- `.gitignore` — exclude builds, node_modules, model files, save data
- `LICENSE` — MIT or Apache 2.0
- `README.md` — Project overview, screenshots, installation, modding guide
- `CONTRIBUTING.md` — How to contribute, code style, PR guidelines
- `CODE_OF_CONDUCT.md`
- GitHub issue templates (bug report, feature request, mod idea)
- GitHub Actions CI: build on Windows, macOS, Linux

**README structure:**
- Game overview with screenshots/GIFs
- Features list
- Installation (download release or build from source)
- Build from source instructions (Rust + Node.js + platform deps)
- Modding guide (link to detailed docs)
- Contributing guide
- License
- Credits

### 9.8 CI/CD Pipeline

**`.github/workflows/build.yml`**
```yaml
name: Build
on: [push, pull_request]
jobs:
  build:
    strategy:
      matrix:
        os: [windows-latest, macos-latest, ubuntu-latest]
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - uses: dtolnay/rust-toolchain@stable
      - run: pnpm install
      - run: pnpm tauri build
      - uses: actions/upload-artifact@v4
        with:
          name: build-${{ matrix.os }}
          path: src-tauri/target/release/bundle/
```

**Release workflow:**
- Tag a version -> GitHub Actions builds for all platforms
- Upload installers as GitHub Release assets
- Windows: .msi / .exe
- macOS: .dmg
- Linux: .AppImage / .deb

---

## Deliverables Checklist

- [ ] Key moment illustrations display correctly for all 10 scene types
- [ ] Ambient audio and SFX work with volume controls
- [ ] Mod system: install a test mod, start new game with it, data loads correctly
- [ ] Mod documentation written and accessible
- [ ] Settings screen with all categories functional
- [ ] Tutorial guides new player through first session
- [ ] Balance.toml tuning file controls all simulation constants
- [ ] README, CONTRIBUTING, LICENSE files present
- [ ] CI/CD builds successfully on Windows, macOS, Linux
- [ ] Full playthrough test: create director -> study -> get hired -> run academy -> 2 seasons
- [ ] No crashes, save/load stable, LLM generates dialogues

---

## Key Files

```
src/assets/scenes/              # Illustration files
src/assets/audio/               # Sound files

src/components/settings/
  Settings.tsx

src/components/tutorial/
  TutorialOverlay.tsx, TutorialStep.tsx

src-tauri/src/data/
  mod_loader.rs

src-tauri/resources/data/
  balance.toml

mods/example-mod/
  mod.toml, leagues.json, clubs.json, names.json

.github/workflows/
  build.yml, release.yml

README.md, CONTRIBUTING.md, LICENSE, CODE_OF_CONDUCT.md
```
