# Phase 4: Player Development + Training (Week 8-10)

## Goal
Implement the FM-style attribute system with hidden potential, age-based growth curves, training simulation influenced by philosophy, training observation mechanics, Individual Development Plans (IDPs), and player profile UI with attribute visualizations.

---

## Step-by-Step Implementation

### 4.1 Development Engine

**`src-tauri/src/simulation/development.rs`**

The development engine runs daily for every player in the academy and determines attribute growth:

```rust
pub struct DevelopmentEngine;

impl DevelopmentEngine {
    /// Process one day of development for a player
    pub fn process_daily(
        player: &mut Player,
        training_config: &TrainingConfig,
        coach_quality: u8,
        facilities_quality: u8,
        was_observed: bool,
    ) -> DevelopmentResult {
        // 1. Calculate base development rate
        let base_rate = Self::base_development_rate(player);
        
        // 2. Apply modifiers
        let rate = base_rate
            * Self::age_modifier(player.age())
            * Self::coach_modifier(coach_quality)
            * Self::facilities_modifier(facilities_quality)
            * Self::professionalism_modifier(player.hidden.professionalism)
            * Self::morale_modifier(player.morale)
            * Self::observation_modifier(was_observed);
        
        // 3. Determine which attributes grow based on training focus
        let growth_map = training_config.attribute_weights();
        
        // 4. Apply growth (probabilistic per attribute per day)
        // ...
    }
}
```

**Age-based development curves:**
```
Ages 9-12:  Very fast technical development, slow physical
Ages 12-15: Fast technical + mental, moderate physical growth
Ages 15-18: Peak overall development window
Ages 18-21: Slowing technical, peak physical, steady mental
Ages 21-24: Slow development, mainly mental maturity
Ages 24+:   Minimal development (not relevant for youth game)
```

**Key modifiers:**
- Coach quality: +/- 30% development speed
- Facilities: +/- 20%
- Player professionalism: +/- 25%
- Morale: +/- 15%
- Being observed by director: +5% boost (attention matters)
- Correct philosophy match: +10% for aligned attributes

### 4.2 Growth Curves and Potential

**Potential Ability (PA)** is the ceiling. **Current Ability (CA)** is where they are now.

```rust
/// Daily probability of a +1 attribute point
fn growth_probability(
    current_attribute: u8,
    current_ability: u16,
    potential_ability: u16,
    age: u8,
    development_speed: u8,
    daily_rate: f64,
) -> f64 {
    let headroom = (potential_ability - current_ability) as f64 / potential_ability as f64;
    let age_factor = age_curve(age);
    let speed_factor = development_speed as f64 / 20.0;
    
    // Base: ~0.1% per attribute per day at peak conditions
    // A player trains ~250 days/year, so ~25% chance of +1 per attribute per year
    // Good prospects might gain 2-4 CA points per month during peak years
    0.001 * headroom * age_factor * speed_factor * daily_rate
}
```

**Realistic growth expectations:**
- U12 player (CA 40, PA 140): gains ~15-25 CA per year
- U16 player (CA 80, PA 160): gains ~10-20 CA per year
- U18 player (CA 120, PA 170): gains ~5-15 CA per year
- U21 player (CA 150, PA 170): gains ~2-8 CA per year

### 4.3 Training Configuration

**`src-tauri/src/simulation/training.rs`**

```rust
pub struct TrainingConfig {
    pub philosophy: Philosophy,
    pub focus_areas: Vec<TrainingFocus>,
    pub intensity: TrainingIntensity,
}

pub enum Philosophy {
    Possession,      // +passing, +technique, +first_touch, +composure
    Direct,          // +pace, +strength, +heading, +crossing
    HighPress,       // +stamina, +work_rate, +aggression, +anticipation
    TotalFootball,   // +all technical, +versatility, slower growth per attribute
    Defensive,       // +positioning, +concentration, +tackling, +decisions
}

pub enum TrainingFocus {
    Technical,       // All technical attributes
    Physical,        // All physical attributes
    Tactical,        // Mental attributes related to game understanding
    SetPieces,       // Free kicks, corners, penalties
    Positional,      // Position-specific drills
    GameManagement,  // Composure, decisions, leadership
}

pub enum TrainingIntensity {
    Light,      // Lower injury risk, slower development
    Normal,     // Balanced
    Intense,    // Faster development, higher injury risk, morale impact
}
```

Each `Philosophy` provides a weight map across all attributes. E.g., Possession:
```
passing: 1.5x, technique: 1.3x, first_touch: 1.4x, composure: 1.2x,
vision: 1.3x, decisions: 1.2x
// Everything else: 0.8x (still develops, just slower)
```

### 4.4 Training Observation Mechanic

When the director observes a training session:

1. **Reveals hidden attributes** — each observation has a chance to reveal one hidden attribute for observed players (based on director's experience/license level)
2. **Evaluates coach performance** — shows a coach rating for the session (quality of drills, player engagement)
3. **Identifies issues** — might flag a player underperforming, injured, or unhappy
4. **Development boost** — small bonus to all observed players' development for that day
5. **Generates report** — inbox message with session summary

```rust
pub struct TrainingObservation {
    pub age_group: AgeGroup,
    pub date: NaiveDate,
    pub coach: StaffId,
    pub coach_session_rating: u8,  // 1-10
    pub player_reports: Vec<PlayerTrainingReport>,
    pub issues_spotted: Vec<TrainingIssue>,
    pub hidden_attribute_revealed: Option<(PlayerId, String, u8)>,
}

pub struct PlayerTrainingReport {
    pub player_id: u64,
    pub effort: u8,          // 1-10
    pub quality: u8,         // 1-10
    pub standout_moment: Option<String>,
    pub concern: Option<String>,
}
```

### 4.5 Individual Development Plans (IDP)

**`src-tauri/src/data/idp.rs`**

Each player can have an IDP set by the director:

```rust
pub struct IndividualDevelopmentPlan {
    pub player_id: u64,
    pub created_date: NaiveDate,
    pub target_position: Position,
    pub focus_attributes: Vec<String>,  // Up to 3 attributes to prioritize
    pub training_overrides: Option<TrainingFocus>,
    pub notes: String,
    pub milestones: Vec<Milestone>,
    pub review_date: NaiveDate,
}

pub struct Milestone {
    pub description: String,
    pub target_date: NaiveDate,
    pub completed: bool,
}
```

**IDP effects:**
- Focus attributes get a 1.5x development multiplier
- Target position affects training drill selection
- Milestones trigger review events in calendar
- Player morale boost when milestones are achieved

### 4.6 Physical Growth Model

Youth players have physical growth separate from training:

```rust
pub struct PhysicalGrowthProfile {
    pub height_curve: GrowthCurve,   // Genetic height trajectory
    pub weight_curve: GrowthCurve,
    pub maturation_age: f32,         // Early (13), average (15), late (17) maturer
    pub growth_spurt_active: bool,
}
```

- **Early maturers**: Physically dominant at U14-U16, may plateau
- **Late maturers**: Struggle physically early, often catch up and surpass
- **Growth spurts**: Temporary coordination loss, injury risk up, need adjusted training

This creates realistic scenarios where a big U14 dominates but a small U14 with better technique eventually becomes the better player.

### 4.7 Frontend: Player Profiles

**`src/components/players/PlayerProfile.tsx`**

Full player profile screen:
- **Header**: Name, photo placeholder (silhouette by position), age, nationality flag, position
- **Attribute radar chart**: Pentagon/hexagon visualization of main attribute categories
- **Attribute detail tabs**: Technical, Physical, Mental (each showing individual attributes 1-20 with bar charts)
- **Hidden attributes**: Shown as "?" until revealed through observation. Director's assessment confidence percentage.
- **Development history**: Line chart of CA over time
- **IDP section**: Current plan, milestones, focus areas
- **Personal info**: Contract, morale, fitness, injury status, parent influence

**`src/components/players/SquadView.tsx`**

Squad overview per age group:
- Table with sortable columns (name, position, age, CA, key attributes)
- Filter by age group (U9, U10, ... U21)
- Quick-compare: select 2-3 players to compare side by side
- Color coding: green (developing well), yellow (stagnating), red (declining/issues)

**`src/components/players/AttributeRadar.tsx`**
- Reusable radar chart component (6 axes: Technical, Physical, Mental, etc.)
- Overlay mode for comparing players
- Animated transitions when attributes change

### 4.8 Tauri Commands

```rust
#[tauri::command]
async fn get_player(state: State<'_, AppState>, player_id: u64) -> Result<PlayerView, String>;

#[tauri::command]
async fn get_squad(state: State<'_, AppState>, age_group: AgeGroup) -> Result<Vec<PlayerSummary>, String>;

#[tauri::command]
async fn set_training_config(state: State<'_, AppState>, config: TrainingConfig) -> Result<(), String>;

#[tauri::command]
async fn set_player_idp(state: State<'_, AppState>, idp: IndividualDevelopmentPlan) -> Result<(), String>;

#[tauri::command]
async fn get_development_history(state: State<'_, AppState>, player_id: u64) -> Result<Vec<DevelopmentSnapshot>, String>;
```

`PlayerView` vs `Player`: `PlayerView` only includes attributes the director has revealed. Hidden attributes show as `None` until observed.

---

## Deliverables Checklist

- [ ] Players develop daily based on training, coaching, facilities
- [ ] Development rate follows realistic age curves
- [ ] Philosophy affects which attributes grow faster
- [ ] Training observation reveals hidden attributes over time
- [ ] IDP system works: set focus, see accelerated growth in chosen attributes
- [ ] Physical growth model creates realistic early/late maturer dynamics
- [ ] Player profile UI shows attributes, radar chart, development history
- [ ] Squad view with filtering, sorting, and comparison
- [ ] Advance 1 season: player attributes show realistic growth patterns
- [ ] High-potential players develop faster than low-potential ones

---

## Key Files

```
src-tauri/src/simulation/
  development.rs, training.rs, physical_growth.rs

src-tauri/src/data/
  idp.rs

src/components/players/
  PlayerProfile.tsx, SquadView.tsx, AttributeRadar.tsx,
  AttributeDetail.tsx, DevelopmentChart.tsx, IDPEditor.tsx

src/stores/
  playerStore.ts

src/types/
  player.ts
```
