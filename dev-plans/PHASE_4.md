# Phase 4: Player Development + Training (Week 8-10)

## Goal
Implement the grade-based attribute display system (F- to S+ for youth, 1-20 integers after Evaluation Day), age-based growth curves with hidden potential, training simulation influenced by philosophy, training observation mechanics, the Evaluation Day match event, the U9-U13 feeder pipeline configuration, Individual Development Plans (IDPs), and player profile UI.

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

### 4.7 Evaluation Day

**`src-tauri/src/simulation/evaluation_day.rs`**

The most emotionally charged event in the calendar. Once per season (late March/April), the U16/U17 promotion cohort plays a match against the current youth contract squad. The entire staff evaluates them, and grades convert to FM-style 1-20 integers.

```rust
pub struct EvaluationDay {
    pub date: NaiveDate,
    pub cohort: Vec<u64>,            // Player IDs being evaluated
    pub match_result: Option<MatchResult>,
    pub staff_evaluations: Vec<StaffEvaluation>,
    pub final_ratings: HashMap<u64, EvaluationResult>,
}

pub struct StaffEvaluation {
    pub staff_id: u64,
    pub staff_role: StaffRole,
    pub player_ratings: HashMap<u64, StaffPlayerRating>,
}

pub struct StaffPlayerRating {
    pub overall_impression: u8,      // 1-10
    pub recommended_for_contract: bool,
    pub notes: String,
}

pub struct EvaluationResult {
    pub player_id: u64,
    pub match_performance: u8,       // 1-10 rating from the match
    pub staff_consensus: f32,        // Average staff recommendation score
    pub converted_attributes: bool,  // true = grades now show as 1-20 integers
    pub recommended_action: EvaluationAction,
}

pub enum EvaluationAction {
    OfferYouthContract,     // Staff recommends signing
    Monitor,                // On the fence, extend trial
    Release,                // Not good enough
}
```

**Evaluation Day flow:**
1. Calendar event triggers (interrupts auto-advance)
2. Pre-match: Director sees cohort list, can review grades one last time
3. Match simulates (special match type — see Phase 8)
4. Post-match: All staff submit evaluations (auto-generated based on their judging ability)
5. Director reviews staff consensus + their own observations
6. **Grades convert to 1-20 integers** for the entire cohort
7. Player profiles switch from grade display to number display
8. Director makes youth contract decisions (10-18 spots) — this flows into the transfer/contract system
9. Released players get exit conversations (LLM dialogue — emotional, consequential)

**Senior staff involvement:**
- If the first team manager attends (relationship-dependent), their evaluation carries extra weight
- Sporting director may have input on specific players
- This is where prodigy battles happen: board may pressure you to keep/release certain players

### 4.8 Feeder Pipeline Configuration

The director can influence the U9-U13 abstracted pipeline via budget and philosophy:

**In the Board Meeting / Budget UI (Phase 3):**
- Allocate a percentage of academy budget to grassroots (U9-U13)
- Higher allocation = larger and better-quality U14 intake pool next summer
- Philosophy setting cascades to feeder pipeline (affects what kind of players emerge)

This is a strategic long-term investment: spending more on grassroots today means better intake in 2-3 years.

### 4.9 Frontend: Player Profiles

**`src/components/players/PlayerProfile.tsx`**

Full player profile screen with **two display modes**:

**Grade Mode (youth, pre-evaluation):**
- **Header**: Name, photo placeholder (silhouette by position), age, nationality flag, position
- **Attribute display**: Grades (F- to S+) shown as colored letter badges
  - S/S+: Gold | A: Green | B: Blue | C: Gray | D: Orange | F: Red
- **Relative context**: "B for a U14 Winger" shown below each grade
- **Attribute radar chart**: Pentagon visualization using grade tiers (not raw values)
- **Hidden attributes**: Shown as "?" until revealed through observation
- **Grade trend arrows**: Up/down/stable indicators showing recent development direction
- **IDP section**: Current plan, milestones, focus areas
- **Personal info**: Contract status, morale, fitness, injury status, parent influence

**Number Mode (post-Evaluation Day, youth contract holders):**
- Same layout but attributes show as **1-20 integers** with bar charts
- Development history: Line chart of attribute values over time
- Cleaner, more FM-like presentation
- Previous grade history still visible in a "Youth Development" tab

**`src/components/players/SquadView.tsx`**

Squad overview per age group:
- Table with sortable columns (name, position, age, key attributes)
- Attributes show as grades or numbers depending on player's `evaluated` flag
- Filter by age group (U14, U15, ... U21)
- Quick-compare: select 2-3 players to compare side by side
- Color coding: green (developing well), yellow (stagnating), red (declining/issues)

**`src/components/players/AttributeRadar.tsx`**
- Reusable radar chart component (6 axes: Technical, Physical, Mental, etc.)
- Works in both grade mode and number mode
- Overlay mode for comparing players
- Animated transitions when attributes change

**`src/components/evaluation/EvaluationDayView.tsx`**
- Special full-screen view for Evaluation Day
- Cohort list with current grades
- Match result and individual performance ratings
- Staff evaluation summaries (each staff member's recommendation)
- Side-by-side: staff consensus vs your observations
- Decision buttons per player: "Offer Youth Contract" / "Monitor" / "Release"
- Emotional weight: illustrations/scenes for key moments (Phase 9)

### 4.10 Tauri Commands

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

#[tauri::command]
async fn get_evaluation_day(state: State<'_, AppState>) -> Result<EvaluationDay, String>;

#[tauri::command]
async fn submit_evaluation_decisions(state: State<'_, AppState>, decisions: Vec<(u64, EvaluationAction)>) -> Result<(), String>;

#[tauri::command]
async fn set_grassroots_budget(state: State<'_, AppState>, percentage: f32) -> Result<(), String>;
```

`PlayerView` vs `Player`: `PlayerView` shows grades (for unevaluated youth) or integers (for evaluated players). Hidden attributes show as `None` until revealed through observation.

---

## Deliverables Checklist

- [ ] Grade system displays F- to S+ for youth players, relative to age group + position
- [ ] Grades update as players develop (trending arrows)
- [ ] Evaluation Day match event triggers correctly in late season
- [ ] Staff evaluations auto-generate based on staff judging ability
- [ ] Grades convert to 1-20 integers for promotion cohort after Evaluation Day
- [ ] Player profile UI switches from grade mode to number mode after evaluation
- [ ] Youth contract decisions (10-18 spots) work after Evaluation Day
- [ ] Players develop daily based on training, coaching, facilities
- [ ] Development rate follows realistic age curves
- [ ] Philosophy affects which attributes grow faster
- [ ] Training observation reveals hidden attributes over time
- [ ] IDP system works: set focus, see accelerated growth in chosen attributes
- [ ] Physical growth model creates realistic early/late maturer dynamics
- [ ] Feeder pipeline budget allocation influences next year's U14 intake quality
- [ ] Advance 1 season: player attributes show realistic growth patterns

---

## Key Files

```
src-tauri/src/simulation/
  development.rs, training.rs, physical_growth.rs, evaluation_day.rs

src-tauri/src/data/
  idp.rs, grades.rs

src/components/players/
  PlayerProfile.tsx, SquadView.tsx, AttributeRadar.tsx,
  AttributeDetail.tsx, GradeBadge.tsx, DevelopmentChart.tsx, IDPEditor.tsx

src/components/evaluation/
  EvaluationDayView.tsx, CohortList.tsx, StaffEvaluations.tsx,
  ContractDecisions.tsx

src/stores/
  playerStore.ts

src/types/
  player.ts, grades.ts
```
