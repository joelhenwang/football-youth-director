# Phase 5: Scouting + Recruitment (Week 11-13)

## Goal
Implement the scouting network, scout deployment, scout report generation, trial system, intake decisions, and basic transfer market mechanics. Scouting focuses on **U14+ players** — U9-U13 come through the feeder pipeline (Phase 4). The director builds their recruitment pipeline by deploying scouts, evaluating reports, inviting trialists, and competing with other clubs for talent. Add prodigy scouting events where world-class clubs watch your best players.

---

## Step-by-Step Implementation

### 5.1 Scouting System

**`src-tauri/src/simulation/scouting.rs`**

```rust
pub struct ScoutingNetwork {
    pub scouts: Vec<Scout>,
    pub assignments: Vec<ScoutAssignment>,
    pub known_players: HashMap<u64, ScoutKnowledge>,
    pub budget_remaining: u32,
}

pub struct Scout {
    pub staff_id: u64,
    pub judging_ability: u8,       // 1-20: accuracy of attribute estimates
    pub judging_potential: u8,     // 1-20: accuracy of PA estimates
    pub tactical_knowledge: u8,
    pub network: Vec<String>,      // regions they know well
    pub adaptability: u8,          // how well they scout unfamiliar regions
}

pub struct ScoutAssignment {
    pub scout_id: u64,
    pub target: ScoutTarget,
    pub start_date: NaiveDate,
    pub duration_weeks: u8,
    pub status: AssignmentStatus,
    pub reports_generated: Vec<u64>,
}

pub enum ScoutTarget {
    Region { country: String, area: String },
    Tournament { name: String, age_group: AgeGroup },
    SpecificPlayer { player_id: u64 },
    Club { club_id: u64, age_group: AgeGroup },
}
```

**Scout deployment rules:**
- Each scout can have 1 active assignment
- Assignments last 1-4 weeks
- Scouts in familiar regions produce better reports
- Multiple scouts on same target = more comprehensive coverage
- Budget cost: travel + per diem based on distance

### 5.2 Scout Report Generation

**`src-tauri/src/simulation/scout_reports.rs`**

When a scout completes an assignment, they generate reports on discovered players:

```rust
pub struct ScoutReport {
    pub id: u64,
    pub scout_id: u64,
    pub player_id: u64,
    pub date: NaiveDate,
    pub overall_rating: u8,          // Scout's assessment (1-10)
    pub potential_rating: u8,        // Scout's PA estimate (1-10, accuracy varies)
    pub estimated_attributes: PartialAttributes,  // Only key ones, with error margin
    pub strengths: Vec<String>,
    pub weaknesses: Vec<String>,
    pub recommendation: ScoutRecommendation,
    pub narrative: String,           // Prose description (template-based now, LLM later)
    pub confidence: u8,              // 1-10: how confident the scout is
}

pub enum ScoutRecommendation {
    MustSign,           // Exceptional talent, act fast
    Invite,             // Worth a trial
    Monitor,            // Keep watching, not ready to decide
    Pass,               // Not right for us
}
```

**Report accuracy:**
- `judging_ability` determines attribute estimate error: low ability = +/- 4-5 points, high = +/- 1-2
- `judging_potential` determines PA estimate accuracy: some scouts overrate flashy players, underrate quiet ones
- Confidence increases with more time spent observing
- Multiple reports on same player improve accuracy (average reduces error)

**Narrative generation (template-based for Phase 5):**
Pre-written templates with slot-filling:
```
"{player_name} is a {age}-year-old {position} playing for {club}.
{strength_sentence} {weakness_sentence} {recommendation_sentence}"
```
In Phase 6, these can be enhanced/replaced with LLM-generated prose.

### 5.3 Player Discovery

The world contains many unattached/untracked youth players. Scouting is how you discover them:

**Discovery mechanics (U14+ only — U9-U13 come through feeder pipeline):**
1. **Region scouting** — scout discovers 2-5 U14+ players per week in a region
2. **Tournament scouting** — high density: 5-10 players discovered, but only during tournament dates
3. **Player-specific scouting** — deep dive on a known player, generates detailed report
4. **Club scouting** — observe another academy's U14-U21 age groups, discover their best players
5. **Network referrals** — occasionally scouts hear about players through contacts (passive discovery)

**Discovery quality:**
- Better scouts find better players (weighted probability towards higher PA)
- Better-known regions have more competition from other clubs
- Off-the-radar regions may have hidden gems (risk/reward)

### 5.3b Prodigy Scouting Events

When you have exceptional players (PA > threshold), world-class clubs may send scouts:

```rust
pub struct ProdigyScoutingEvent {
    pub player_id: u64,
    pub scouting_club: String,     // "A world-class Spanish club"
    pub frequency: u8,             // How many times spotted (escalates over time)
    pub agent_involved: bool,      // Agent may be facilitating
    pub board_aware: bool,         // Board knows and may pressure you
}
```

**Effects:**
- Player's agent may start pushing for a move
- Board may want to sell for a high fee (ROI pressure)
- Player's morale: excited (wants the move) or loyal (wants to stay)
- First team manager may accelerate promotion to retain the player
- Other clubs may also notice and make approaches
- Creates dramatic tension and dialogue opportunities (LLM)

### 5.4 Trial System

**`src-tauri/src/simulation/trials.rs`**

```rust
pub struct Trial {
    pub player_id: u64,
    pub start_date: NaiveDate,
    pub end_date: NaiveDate,
    pub duration_weeks: u8,       // 1-4 weeks
    pub age_group: AgeGroup,
    pub status: TrialStatus,
    pub observations: Vec<TrialObservation>,
    pub coach_recommendation: Option<CoachRecommendation>,
}

pub enum TrialStatus {
    Scheduled,
    InProgress,
    Completed { offered: bool },
    PlayerDeclined,
    PlayerAccepted,
}

pub struct TrialObservation {
    pub date: NaiveDate,
    pub observer: ObserverType,  // Director, Coach, Scout
    pub performance_rating: u8,  // 1-10
    pub notes: String,
    pub attributes_revealed: Vec<(String, u8)>,
}
```

**Trial flow:**
1. Invite player to trial (from scout report or direct knowledge)
2. Player arrives for 1-4 week trial period
3. Player trains with their age group
4. Coaches provide feedback (auto-generated)
5. Director can observe trial sessions (reveals more attributes)
6. At end: decide to offer contract/scholarship or release
7. Player decides whether to accept (based on club reputation, academy category, competition for their position)

### 5.5 Intake and Contract Decisions

**`src-tauri/src/simulation/recruitment.rs`**

```rust
pub struct IntakeDecision {
    pub player_id: u64,
    pub offer_type: OfferType,
    pub offered_date: NaiveDate,
    pub response_deadline: NaiveDate,
    pub player_response: Option<OfferResponse>,
}

pub enum OfferType {
    AcademyPlace,                    // U9-U15 (no contract, registration)
    Scholarship { duration_years: u8 }, // U16 (2-year scholarship)
    ProfessionalContract {           // U17+ (first pro contract)
        duration_years: u8,
        weekly_wage: u32,
        bonus_clauses: Vec<BonusClause>,
    },
}
```

**Squad balance constraints:**
- Max players per age group (e.g., 20 for Cat 1)
- Position balance: need GKs, defenders, midfielders, forwards
- Budget constraints: wages, signing-on fees, compensation to previous club
- For U18+ international signings: regulatory restrictions (can't sign international U18s in most cases)

**Compensation system:**
- Signing a player from another academy requires compensation
- Amount based on: player's age, years at previous academy, previous academy's category
- Tribunal can set fee if clubs disagree

### 5.6 AI Club Competition

Other clubs in the world also scout and recruit:

```rust
pub struct AIRecruitment {
    /// Run weekly: AI clubs make scouting/recruitment decisions
    pub fn process_ai_recruitment(world: &mut World) {
        for club in world.clubs.iter_mut() {
            if club.is_player_club { continue; }
            // AI scouts discover players
            // AI evaluates trials
            // AI makes offers
            // AI competes with player for same targets
        }
    }
}
```

**Competition effects:**
- If you take too long to decide on a trialist, another club may sign them
- Higher-reputation clubs have an advantage in recruitment
- Some players prefer specific clubs (location, philosophy, pathway to first team)

### 5.7 Frontend: Scouting UI

**`src/components/scouting/ScoutingHub.tsx`**
- Map view showing scout deployments (simple regional map)
- Scout roster with assignment status
- Deploy scout modal: choose scout, target type, duration
- Budget tracker

**`src/components/scouting/ScoutReports.tsx`**
- Report list (filterable by recommendation, age group, position)
- Report detail view: estimated attributes, strengths/weaknesses, narrative
- Actions: "Invite to Trial", "Monitor", "Dismiss"
- Compare discovered player with current squad members

**`src/components/scouting/Trials.tsx`**
- Active trials list
- Trial progress timeline
- Observation notes (from coaches and director)
- Decision buttons: "Offer" / "Release"

**`src/components/transfers/TransferHub.tsx`**
- Incoming: trial offers, transfer bids received
- Outgoing: your bids, loan offers
- Contract negotiations interface
- Compensation calculator

---

## Deliverables Checklist

- [ ] Can deploy scouts to regions, tournaments, specific players
- [ ] Scouts generate reports with realistic accuracy based on their abilities
- [ ] Scout reports include estimated attributes, strengths/weaknesses, recommendation
- [ ] Discovered players appear in scouting database
- [ ] Can invite players to trials from scout reports
- [ ] Trial system: player trains, coaches give feedback, director can observe
- [ ] Can offer academy place / scholarship / professional contract after trial
- [ ] Player responds to offer based on club attractiveness
- [ ] AI clubs compete for the same players
- [ ] Scouting UI: map, scout roster, reports, trials all functional
- [ ] Budget constraints enforced (scouting budget, wages)

---

## Key Files

```
src-tauri/src/simulation/
  scouting.rs, scout_reports.rs, trials.rs, recruitment.rs, ai_recruitment.rs

src/components/scouting/
  ScoutingHub.tsx, ScoutReports.tsx, ReportDetail.tsx, Trials.tsx,
  DeployScoutModal.tsx, ScoutMap.tsx

src/components/transfers/
  TransferHub.tsx, ContractOffer.tsx, CompensationCalc.tsx

src/stores/
  scoutingStore.ts

src/types/
  scouting.ts
```
