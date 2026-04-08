# Phase 2: Data Model + New Game (Week 3-4)

## Goal
Define the core Rust data structures for the game world, create moddable JSON data files for clubs and leagues, implement player generation with the grade-based attribute system (F- to S+ for youth, FM-style 1-20 after Evaluation Day), build the U9-U13 feeder pipeline abstraction, and create the "New Game" flow with both "Start Unemployed" and "Choose a Club" paths.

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

    // Raw attributes (f32, backend only — never shown directly to player for youth)
    pub technical: TechnicalAttributes,   // f32 values 1.0-20.0
    pub physical: PhysicalAttributes,
    pub mental: MentalAttributes,
    // Hidden attributes
    pub hidden: HiddenAttributes,
    // Youth-specific
    pub youth: YouthAttributes,

    // Display mode: grades for youth (U14-U15), numbers after Evaluation Day
    pub evaluated: bool,  // false = show grades, true = show 1-20 integers

    // State
    pub club_id: Option<u64>,
    pub contract: Option<Contract>,
    pub morale: u8,           // 1-100
    pub fitness: u8,          // 1-100
    pub injury: Option<Injury>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechnicalAttributes {
    pub crossing: f32,       // Backend: 1.0-20.0 (float for granular growth)
    pub dribbling: f32,
    pub finishing: f32,
    pub first_touch: f32,
    pub heading: f32,
    pub long_shots: f32,
    pub passing: f32,
    pub technique: f32,
    pub free_kicks: f32,
    pub corners: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhysicalAttributes {
    pub acceleration: f32,
    pub pace: f32,
    pub stamina: f32,
    pub strength: f32,
    pub agility: f32,
    pub balance: f32,
    pub jumping: f32,
    pub natural_fitness: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MentalAttributes {
    pub aggression: f32,
    pub anticipation: f32,
    pub bravery: f32,
    pub composure: f32,
    pub concentration: f32,
    pub decisions: f32,
    pub determination: f32,
    pub flair: f32,
    pub leadership: f32,
    pub off_the_ball: f32,
    pub positioning: f32,
    pub teamwork: f32,
    pub vision: f32,
    pub work_rate: f32,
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

### 2.1b Grade System

**`src-tauri/src/data/grades.rs`**

Youth players (U14-U15, and U16+ who haven't been evaluated yet) display attributes as grades, **relative to their age group and position**. The backend stores raw floats; grades are a display layer.

```rust
/// 18-tier grade system: F-, F, F+, D-, D, D+, C-, C, C+, B-, B, B+, A-, A, A+, S-, S, S+
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum Grade {
    FMinus, F, FPlus,
    DMinus, D, DPlus,
    CMinus, C, CPlus,
    BMinus, B, BPlus,
    AMinus, A, APlus,
    SMinus, S, SPlus,
}

/// Convert a raw attribute value to a grade, relative to age group + position
pub fn attribute_to_grade(
    raw_value: f32,
    age_group: AgeGroup,
    position: Position,
    attribute_name: &str,
) -> Grade {
    // Look up percentile table for this age_group + position + attribute
    let percentile_table = get_percentile_table(age_group, position, attribute_name);
    // Map raw value to percentile, then percentile to grade
    let percentile = percentile_table.value_to_percentile(raw_value);
    percentile_to_grade(percentile)
}

/// After Evaluation Day: convert raw f32 to integer 1-20 for display
pub fn attribute_to_integer(raw_value: f32) -> u8 {
    raw_value.round().clamp(1.0, 20.0) as u8
}
```

**Grade-to-percentile mapping:**
- S+: top 1% | S: top 3% | S-: top 5%
- A+: top 8% | A: top 12% | A-: top 17%
- B+: top 23% | B: top 30% | B-: top 38%
- C+: top 47% | C: top 56% | C-: top 65%
- D+: top 74% | D: top 82% | D-: top 89%
- F+: top 94% | F: top 97% | F-: bottom 3%

**Key design point:** A "B" rated dribbling for a U14 center back means something very different from a "B" rated dribbling for a U14 winger. The percentile tables are per-position, reflecting real expectations.

**Percentile tables** are defined in `src-tauri/resources/data/grade_tables.toml` (moddable).

### 2.1c Feeder Pipeline (U9-U13 Abstraction)

**`src-tauri/src/simulation/feeder_pipeline.rs`**

U9-U13 age groups exist as an abstracted pipeline — not individually managed:

```rust
pub struct FeederPipeline {
    pub academy_category: AcademyCategory,
    pub facilities_quality: u8,
    pub philosophy: Option<Philosophy>,
    pub regional_talent_level: u8,    // 1-20, based on club location
    pub grassroots_investment: u8,    // 1-20, from budget allocation
}

impl FeederPipeline {
    /// Generate U14 intake candidates each summer (June)
    /// Returns a pool of players for the director to evaluate/trial
    pub fn generate_u14_intake(&self, season_year: u16) -> Vec<Player> {
        let pool_size = match self.academy_category {
            AcademyCategory::Category1 => 20..30,  // Large intake pool
            AcademyCategory::Category2 => 15..22,
            AcademyCategory::Category3 => 10..16,
            AcademyCategory::Category4 => 6..12,
        };
        // Generate players with quality influenced by:
        // - Academy category (higher = better average talent)
        // - Facilities (affect physical development)
        // - Philosophy (affect which attributes are stronger)
        // - Regional talent level
        // - Grassroots investment (budget allocated to U9-U13 in Phase 3)
        // Players arrive as U14 candidates for trials
    }
}
```

The director can influence the feeder pipeline indirectly via:
- **Budget allocation**: More grassroots spending = larger, better intake pool
- **Philosophy**: Shapes what kind of players emerge (technical vs physical)
- **Facilities**: Better facilities = better physical development
- **Reputation**: Higher club/academy reputation attracts better local talent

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

The player generator creates realistic youth players for age groups **U14 through U21**:

1. **Pick nationality** — weighted by club's recruitment range
2. **Pick name** — from nationality name pools
3. **Generate age** — based on which age group (U14-U21)
4. **Set position** — weighted distribution (more midfielders, fewer GKs)
5. **Generate potential ability** — normal distribution, higher for better academies
6. **Generate current ability** — fraction of potential, based on age
7. **Distribute attributes** — based on CA, position templates, and randomness (stored as f32)
8. **Set hidden attributes** — professionalism, ambition, etc. (random with some position correlation)
9. **Set youth attributes** — development speed, adaptability, parent influence inversely correlated with age
10. **Set evaluated flag** — `false` for U14-U15, potentially `true` for U16+ who were already evaluated in previous seasons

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
2. **Game mode selection**:
   - **Start Unemployed** — Full career grind from zero. Study for licenses, apply for jobs, work your way up.
   - **Choose a Club** — Skip to employed. Pick a club and role from available positions that match your chosen background/license. Still has full career progression (can be fired, headhunted, promoted).
3. **Director creation**:
   - First name + Last name (text inputs)
   - Date of birth (date picker, determines starting age)
   - Background selection (4 cards with descriptions + starting bonuses):
     - Ex-Player: +reputation, faster license progress, weaker admin. Starts with UEFA B.
     - Sport Scientist: +player development insight, +sports science knowledge. Starts with UEFA C.
     - Scout: +scouting knowledge, wider network, start with contacts. Starts with UEFA C.
     - Fresh Graduate: Blank slate, all-round average, most flexible. Starts with no license.
4. **[If "Choose a Club"]** — Club selection screen:
   - Browse available clubs filtered by your license level
   - Show club info: academy category, budget, reputation, current staff
   - Available roles at each club (e.g., Age Group Coach at Cat 3, Academy Manager at Cat 2)
   - License requirements shown per role (greyed out if unqualified)
5. **World settings**:
   - World database size: Small (1 league) / Medium / Large (future)
   - Difficulty modifiers: Development speed, board patience, AI competition level
6. **Confirmation screen** — Summary of choices
7. **World generation** — Loading screen while Rust generates clubs, players (U14-U21), staff, feeder pipeline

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
- [ ] Grade system: raw f32 attributes convert to F- through S+ grades relative to age group + position
- [ ] Feeder pipeline generates realistic U14 intake pool based on academy quality
- [ ] JSON data files load successfully (leagues, clubs, names, grade_tables)
- [ ] Player generation creates realistic youth players (U14-U21) with f32 attributes
- [ ] "Start Unemployed" path: create director -> see career profile (unemployed)
- [ ] "Choose a Club" path: create director -> pick club/role -> start employed
- [ ] Career profile screen shows director info, license level, employment status
- [ ] Save/load works: save game, restart app, load game, state matches
- [ ] Generated world has correct structure: league with clubs, clubs with academies with U14-U21 players + feeder pipeline

---

## Key Files

```
src-tauri/src/data/
  mod.rs, player.rs, staff.rs, club.rs, league.rs, career.rs, grades.rs

src-tauri/src/simulation/
  player_gen.rs, world_gen.rs, feeder_pipeline.rs

src-tauri/src/db/
  schema.rs (expanded)

src-tauri/resources/data/
  leagues.json, clubs.json, names.json, attributes.toml, grade_tables.toml

src/components/new-game/
  NewGameFlow.tsx, GameModeSelect.tsx, DirectorCreation.tsx,
  ClubSelection.tsx, WorldSettings.tsx

src/components/career/
  CareerProfile.tsx
```
