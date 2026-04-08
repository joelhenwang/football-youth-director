# Phase 7: Career Progression (Week 17-18)

## Goal
Implement the full career arc with two starting paths: "Start Unemployed" (full career grind) and "Choose a Club" (skip to employed). Includes coaching license study system, job board with AI-generated openings, application and interview flow (using LLM dialogue from Phase 6), reputation system, and the ability to be fired or headhunted.

---

## Step-by-Step Implementation

### 7.1 License Study System

**`src-tauri/src/simulation/career.rs`**

```rust
pub struct LicenseSystem {
    pub current_level: LicenseLevel,
    pub study_progress: f32,         // 0.0 - 1.0 for current level
    pub study_hours_total: u32,      // Cumulative hours studied
    pub enrolled_in: Option<LicenseLevel>,  // Currently studying for
}

pub struct LicenseRequirements {
    pub level: LicenseLevel,
    pub study_hours: u32,           // Total hours needed
    pub cost: u32,                  // Course fee
    pub min_experience_years: u8,   // Years as a coach/director
    pub prerequisite: Option<LicenseLevel>,
    pub exam_pass_rate: f32,        // Base probability of passing exam
}
```

**License progression table:**

| Level | Hours | Cost | Prerequisite | Min Exp | Exam Pass Rate |
|-------|-------|------|-------------|---------|---------------|
| UEFA C | 120 | 1,500 | None | 0 | 85% |
| UEFA B | 180 | 3,000 | UEFA C | 1 year | 75% |
| UEFA A | 180 | 6,000 | UEFA B | 3 years | 65% |
| UEFA Pro | 240 | 12,000 | UEFA A | 5 years | 55% |
| UEFA Youth A | 200 | 8,000 | UEFA A | 4 years | 60% |

**Study mechanics:**
- "Study for License" is a daily activity (costs 1 action point)
- Each study day = ~4 hours of progress
- So UEFA C: ~30 study days (6 weeks if studying every day)
- Can study while employed (weekends, spare action points)
- At 100% progress: take the exam (probability-based pass/fail)
- Director's determination and intelligence affect pass rate
- Failed exam: can retake after 30 days, costs additional fee

### 7.2 Job Board

**`src-tauri/src/simulation/job_market.rs`**

```rust
pub struct JobBoard {
    pub open_positions: Vec<JobListing>,
    pub your_applications: Vec<Application>,
}

pub struct JobListing {
    pub id: u64,
    pub club_id: u64,
    pub role: JobRole,
    pub posted_date: NaiveDate,
    pub deadline: NaiveDate,
    pub requirements: JobRequirements,
    pub salary_range: (u32, u32),
    pub description: String,
}

pub enum JobRole {
    GrassrootsCoach,                   // UEFA C required
    FoundationPhaseCoach,              // UEFA B required
    AgeGroupCoach { age_group: AgeGroup }, // UEFA B/A required
    HeadOfCoaching,                    // UEFA A required
    AcademyManager,                    // UEFA A/Pro required
    AcademyDirector,                   // UEFA Pro or Youth A required
}

pub struct JobRequirements {
    pub min_license: LicenseLevel,
    pub min_experience_years: u8,
    pub min_reputation: u16,
    pub preferred_philosophy: Option<Philosophy>,
}
```

**Job generation logic (runs monthly):**
1. AI simulates staff turnover at clubs (firings, retirements, poaching)
2. When a position opens, it's added to the job board
3. Higher-tier positions appear less frequently
4. Job descriptions generated from templates
5. Multiple AI candidates also apply (competition)

**Board refresh schedule:**
- Check for new openings: 1st of each month
- Random firings/resignations throughout season
- More movement in summer (June-July) and January
- Your own reputation affects which jobs you see (some approach you directly)

### 7.2b "Choose a Club" Starting Path

When the player selects "Choose a Club" in the New Game flow (Phase 2), the career system handles it differently:

```rust
pub struct ChooseClubConfig {
    pub club_id: u64,
    pub role: JobRole,
    pub starting_salary: u32,
    pub contract_years: u8,
}
```

**How it works:**
1. During New Game, player's background determines their starting license:
   - Ex-Player: UEFA B | Sport Scientist: UEFA C | Scout: UEFA C | Fresh Graduate: None
2. Job board is pre-filtered to show only positions matching the license
3. Player picks a club and an available role
4. They start the game **already employed** — no application or interview needed
5. Full career progression still applies from that point:
   - Can be fired if performance is poor
   - Can be headhunted by better clubs
   - Can study for higher licenses while employed
   - Can resign and apply for other jobs
6. Starting reputation is set based on the role level (lower role = lower starting reputation)

**Key difference from unemployed path:** Skips the early grind of studying for first license + applying for first job. Gets the player into the core gameplay loop faster while still having meaningful career progression ahead.

### 7.3 Application + Interview Flow

**Application process:**
1. Browse job board, filter by eligible positions (based on license + experience)
2. Submit application (choose: emphasize philosophy, results, or development track record)
3. Wait 3-7 days for response
4. If shortlisted: interview (LLM dialogue scene)
5. Interview performance affects hiring decision
6. Offer or rejection within 3 days of interview

**Interview dialogue context:**
```rust
DialogueContext {
    scene_description: "Job interview for Academy Manager at Riverside FC.
        The chairman wants to know your vision for the youth academy.",
    npc_name: "Richard Hayes",
    npc_role: "Chairman of Riverside FC",
    personality_traits: vec!["business-minded", "impatient", "results-oriented"],
    current_mood: "neutral",
    relationship_level: 1,  // You don't know them yet
    recent_events_summary: "Riverside FC recently sacked their academy manager
        after poor youth cup results. The club is in League One and wants
        to develop players for sale to fund first-team transfers.",
}
```

The player's dialogue choices during interview affect:
- Whether they get the job
- Starting salary (negotiation choices)
- Board expectations (if you promise too much, expectations are higher)
- Initial relationship with board

### 7.4 Reputation System

**`src-tauri/src/simulation/reputation.rs`**

```rust
pub struct Reputation {
    pub overall: u16,              // 1-200
    pub components: ReputationComponents,
    pub history: Vec<ReputationEvent>,
}

pub struct ReputationComponents {
    pub player_development: u16,   // How well your players develop
    pub first_team_graduates: u16, // Players who made it to first team
    pub transfer_income: u16,      // Revenue from player sales
    pub academy_results: u16,      // Youth cup, league performance
    pub youth_international: u16,  // Players called up for national youth teams
    pub coaching_reputation: u16,  // Peer respect, awards
    pub stability: u16,            // How long you stay at clubs (job-hopping hurts)
}
```

**Reputation events (+ or -):**
| Event | Impact |
|-------|--------|
| Player graduates to first team | +5 to +15 (more for top clubs) |
| Player sold for high fee | +3 to +10 (based on fee) |
| Youth international call-up | +2 per call-up |
| FA Youth Cup progress | +2 per round, +10 for winning |
| Academy audit: good rating | +5 |
| Getting fired | -10 to -20 |
| Resigning mid-season | -5 |
| Job-hopping (< 1 year at club) | -3 per occurrence |
| Player publicly unhappy | -2 |
| Parent scandal | -3 |

### 7.5 Getting Fired

**Firing triggers:**
- Board confidence drops below 20% (out of 100%)
- Board confidence is affected by:
  - Academy results vs expectations
  - Player development ratings
  - Budget management (over/under spending)
  - Player sales (or lack thereof)
  - First team manager satisfaction
  - Compliance issues (audit failures)
  - Public incidents (media, parents)

**Firing process:**
1. Board confidence drops to critical level
2. Warning meeting (LLM dialogue) — chance to defend yourself
3. If confidence doesn't recover in 30 days: terminated
4. Severance pay based on remaining contract
5. Back to job board as unemployed
6. Reputation hit, but experience retained

### 7.6 Being Headhunted

**Headhunting triggers:**
- Your reputation exceeds a threshold relative to your current position
- Specifically: reputation > current_club_requirement + 30
- Other clubs with openings may approach you directly

**Headhunting flow:**
1. Inbox message: "Approach from [Club]"
2. Initial dialogue with new club's chairman (LLM)
3. Decide: pursue or decline
4. If pursuing: negotiate terms (salary, budget, contract length)
5. Ask permission from current club (or breach contract with penalty)
6. Accept or reject offer

### 7.7 Frontend

**`src/components/career/CareerDashboard.tsx`**
- Current position info (club, role, contract details)
- License progress bar with study button
- Reputation breakdown (radar chart of components)
- Career history timeline (previous jobs)
- Board confidence meter (if employed)

**`src/components/career/JobBoard.tsx`**
- List of available positions with filters
- Job detail with requirements + your qualification match
- Apply button (greyed out if unqualified)
- Your active applications with status

**`src/components/career/LicenseStudy.tsx`**
- Current license level
- Progress to next level (progress bar)
- Study history
- Exam booking (when progress = 100%)
- Cost display + personal funds

---

## Deliverables Checklist

- [ ] License study system: daily study activity progresses license
- [ ] Exams work: pass/fail based on probability + modifiers
- [ ] Job board populates with realistic openings based on world state
- [ ] Can apply for jobs that match qualifications
- [ ] Interview dialogue works via LLM (or fallback templates)
- [ ] Getting hired: transition to new club, salary, contract
- [ ] Reputation updates based on achievements and failures
- [ ] Board confidence system with warning and firing mechanic
- [ ] Headhunting: higher-tier clubs approach you when reputation is high
- [ ] Full career arc testable: unemployed -> grassroots -> academy manager

---

## Key Files

```
src-tauri/src/simulation/
  career.rs (expanded), job_market.rs, reputation.rs, board_confidence.rs

src/components/career/
  CareerDashboard.tsx, JobBoard.tsx, JobDetail.tsx,
  LicenseStudy.tsx, ReputationView.tsx, CareerTimeline.tsx

src/stores/
  careerStore.ts
```
