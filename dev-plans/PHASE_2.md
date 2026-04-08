# Phase 2: Data Model + New Game (Week 3-4)

## Goal
Define the core Rust data structures for the game world, create moddable JSON data files for clubs and leagues, implement player generation with FM-style attributes, and build the "New Game" flow where the player creates their Youth Director character.

---

## Step-by-Step Implementation

### 2.1 Core Data Structures

**`src-tauri/src/data/player.rs`**

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Player {
    pub id: u64,
    pub first_name: String,
    pub last_name: String,
    pub date_of_birth: NaiveDate,
    pub nationality: String,
    pub position: Position,
    pub secondary_positions: Vec<Position>,

    // Technical attributes (1-20)
    pub technical: TechnicalAttributes,
    // Physical attributes (1-20)
    pub physical: PhysicalAttributes,
    // Mental attributes (1-20)
    pub mental: MentalAttributes,
    // Hidden attributes
    pub hidden: HiddenAttributes,
    // Youth-specific
    pub youth: YouthAttributes,

    // State
    pub club_id: Option<u64>,
    pub contract: Option<Contract>,
    pub morale: u8,           // 1-100
    pub fitness: u8,          // 1-100
    pub injury: Option<Injury>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechnicalAttributes {
    pub crossing: u8,
    pub dribbling: u8,
    pub finishing: u8,
    pub first_touch: u8,
    pub heading: u8,
    pub long_shots: u8,
    pub passing: u8,
    pub technique: u8,
    pub free_kicks: u8,
    pub corners: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhysicalAttributes {
    pub acceleration: u8,
    pub pace: u8,
    pub stamina: u8,
    pub strength: u8,
    pub agility: u8,
    pub balance: u8,
    pub jumping: u8,
    pub natural_fitness: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MentalAttributes {
    pub aggression: u8,
    pub anticipation: u8,
    pub bravery: u8,
    pub composure: u8,
    pub concentration: u8,
    pub decisions: u8,
    pub determination: u8,
    pub flair: u8,
    pub leadership: u8,
    pub off_the_ball: u8,
    pub positioning: u8,
    pub teamwork: u8,
    pub vision: u8,
    pub work_rate: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HiddenAttributes {
    pub current_ability: u16,    // 1-200
    pub potential_ability: u16,  // 1-200
    pub professionalism: u8,     // 1-20
    pub ambition: u8,            // 1-20
    pub loyalty: u8,             // 1-20
    pub temperament: u8,         // 1-20
    pub injury_proneness: u8,    // 1-20
    pub consistency: u8,         // 1-20
    pub big_match_temperament: u8, // 1-20
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct YouthAttributes {
    pub development_speed: u8,     // 1-20
    pub adaptability: u8,          // 1-20
    pub homesickness_risk: u8,     // 1-20
    pub parent_influence: u8,      // 1-20 (higher for younger players)
}
```

**`src-tauri/src/data/staff.rs`**
```rust
pub struct Staff {
    pub id: u64,
    pub first_name: String,
    pub last_name: String,
    pub role: StaffRole,
    pub coaching_ability: u8,       // 1-20
    pub youth_development: u8,      // 1-20
    pub tactical_knowledge: u8,     // 1-20
    pub man_management: u8,         // 1-20
    pub discipline: u8,             // 1-20
    pub motivation: u8,             // 1-20
    pub salary: u32,
    pub contract_end: NaiveDate,
    pub personality: Personality,
}

pub enum StaffRole {
    HeadOfCoaching,
    AgeGroupCoach { age_group: AgeGroup },
    GoalkeeperCoach,
    FitnessCoach,
    Scout,
    PhysioTherapist,
    SportScientist,
    HeadOfRecruitment,
    HeadOfEducation,
    Psychologist,
}
```

**`src-tauri/src/data/club.rs`**
```rust
pub struct Club {
    pub id: u64,
    pub name: String,
    pub short_name: String,
    pub league_id: u64,
    pub academy: Academy,
    pub reputation: u16,    // 1-200
    pub finances: ClubFinances,
}

pub struct Academy {
    pub category: AcademyCategory,  // 1-4 (EPPP)
    pub budget: u32,
    pub facilities_rating: u8,      // 1-20
    pub coaching_rating: u8,        // 1-20
    pub youth_recruitment_range: RecruitmentRange,
    pub philosophy: Option<Philosophy>,
}

pub enum AcademyCategory {
    Category1,  // Elite: national recruitment, 150-250 players
    Category2,  // Good: regional, 100-150 players
    Category3,  // Developing: local, 60-100 players
    Category4,  // Basic: very local, small squads
}
```

**`src-tauri/src/data/league.rs`**
```rust
pub struct League {
    pub id: u64,
    pub name: String,
    pub country: String,
    pub tier: u8,           // 1 = top division
    pub club_ids: Vec<u64>,
    pub season_start_month: u8,
    pub season_end_month: u8,
}
```

### 2.2 Moddable JSON Data Files

**`src-tauri/resources/data/leagues.json`**
Create 1 fictional league inspired by the English football system:
- "Premier League" analog: "Albion Premier Division" (20 clubs)

**`src-tauri/resources/data/clubs.json`**
Create 10 fictional clubs with varying academy categories:
- 2x Category 1 (elite, high budget)
- 3x Category 2 (regional)
- 3x Category 3 (local)
- 2x Category 4 (grassroots)

Each with: name, short_name, reputation, academy details, finances.

**`src-tauri/resources/data/names.json`**
Name pools by nationality for player generation:
- English, Spanish, French, German, Brazilian, Nigerian (start with these)
- First names + last names arrays

**`src-tauri/resources/data/attributes.toml`**
Attribute definitions with metadata:
- Name, category, min, max, description
- Which positions weight which attributes
- Age-based development curves

### 2.3 Player Generation System

**`src-tauri/src/simulation/player_gen.rs`**

The player generator creates realistic youth players:

1. **Pick nationality** — weighted by club's recruitment range
2. **Pick name** — from nationality name pools
3. **Generate age** — based on which age group (U9-U21)
4. **Set position** — weighted distribution (more midfielders, fewer GKs)
5. **Generate potential ability** — normal distribution, higher for better academies
6. **Generate current ability** — fraction of potential, based on age
7. **Distribute attributes** — based on CA, position templates, and randomness
8. **Set hidden attributes** — professionalism, ambition, etc. (random with some position correlation)
9. **Set youth attributes** — development speed, adaptability, parent influence inversely correlated with age

**Attribute distribution algorithm:**
- Each position has a weight template (e.g., striker: high finishing, pace; midfielder: high passing, vision)
- Allocate CA points across attributes with noise
- Higher potential = more room for growth
- Physical attributes follow age curves (pace peaks at 24-28, etc.)

### 2.4 Career Data Structure

**`src-tauri/src/data/career.rs`**
```rust
pub struct Career {
    pub director: Director,
    pub world: World,
    pub calendar: Calendar,
}

pub struct Director {
    pub first_name: String,
    pub last_name: String,
    pub age: u8,
    pub background: Background,
    pub license_level: LicenseLevel,
    pub license_progress: f32,      // 0.0-1.0 progress to next level
    pub reputation: u16,            // 1-200
    pub employed_at: Option<u64>,   // club_id
    pub contract: Option<DirectorContract>,
    pub personal_funds: u32,
    pub stats: DirectorStats,
}

pub enum Background {
    ExPlayer,
    SportScientist,
    Scout,
    FreshGraduate,
}

pub enum LicenseLevel {
    None,
    UefaC,
    UefaB,
    UefaA,
    UefaPro,
    UefaYouthA,
}
```

### 2.5 New Game Flow (Frontend)

**`src/components/new-game/NewGameFlow.tsx`**

Multi-step wizard:

1. **Welcome screen** — Game title, "New Game" / "Load Game" / "Settings"
2. **Director creation**:
   - First name + Last name (text inputs)
   - Date of birth (date picker, determines starting age)
   - Background selection (4 cards with descriptions + starting bonuses):
     - Ex-Player: +reputation, faster license progress, weaker admin
     - Sport Scientist: +player development insight, +sports science knowledge
     - Scout: +scouting knowledge, wider network, start with contacts
     - Fresh Graduate: Blank slate, all-round average, most flexible
3. **Difficulty / World settings**:
   - Starting license: None (hardest) / UEFA C (normal) / UEFA B (easy)
   - Starting funds: Low / Medium / High
   - World database size: Small (1 league) / Medium / Large (future)
4. **Confirmation screen** — Summary of choices
5. **World generation** — Loading screen while Rust generates clubs, players, staff

### 2.6 SQLite Save/Load

**`src-tauri/src/db/schema.rs`** — Expand schema:
```sql
CREATE TABLE IF NOT EXISTS saves (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data BLOB NOT NULL  -- MessagePack serialized Career struct
);
```

Use `rmp-serde` (MessagePack) for compact binary serialization of the full Career struct.

**Tauri commands:**
- `new_game(config: NewGameConfig) -> Career` — generates world, returns initial state
- `save_game(name: String) -> SaveInfo`
- `load_game(save_id: u64) -> Career`
- `list_saves() -> Vec<SaveInfo>`

---

## Deliverables Checklist

- [ ] All Rust data structures compile and serialize/deserialize correctly
- [ ] JSON data files load successfully (leagues, clubs, names)
- [ ] Player generation creates realistic youth players with FM-style attributes
- [ ] New Game wizard works end-to-end: create director -> generate world -> see career profile
- [ ] Career profile screen shows director info, license level, employment status
- [ ] Save/load works: save game, restart app, load game, state matches
- [ ] Generated world has correct structure: league with clubs, clubs with academies with players

---

## Key Files

```
src-tauri/src/data/
  mod.rs, player.rs, staff.rs, club.rs, league.rs, career.rs

src-tauri/src/simulation/
  player_gen.rs, world_gen.rs

src-tauri/src/db/
  schema.rs (expanded)

src-tauri/resources/data/
  leagues.json, clubs.json, names.json, attributes.toml

src/components/new-game/
  NewGameFlow.tsx, DirectorCreation.tsx, WorldSettings.tsx

src/components/career/
  CareerProfile.tsx
```
