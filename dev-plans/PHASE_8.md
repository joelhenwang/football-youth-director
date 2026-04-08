# Phase 8: Match Simulation + Results (Week 19-20)

## Goal
Implement the background match simulation engine that generates realistic results based on youth coaches' capability, player mentality/performance/capability/potential, and tactical setup. The director never watches matches live but receives detailed reports. Include the FA Youth Cup as a prestige knockout tournament and the **Evaluation Day match** as a special high-stakes match type.

---

## Step-by-Step Implementation

### 8.1 Match Engine

**`src-tauri/src/simulation/match_engine.rs`**

The match engine is stat-based, not visual. It simulates a match by:

1. **Calculate team strength** — aggregate of starting XI attributes weighted by position
2. **Apply coach factor** — youth coach's tactical knowledge, man management, motivation affect team performance
3. **Apply player factors** — mentality (composure, determination, big match temperament), physical capability, current form
4. **Apply modifiers** — home advantage, morale, fatigue, tactical matchup
5. **Factor in potential** — high-potential players occasionally produce moments of brilliance beyond their current ability
6. **Simulate events** — goals, assists, cards, injuries (probability-based)
7. **Generate match flow** — key moments timeline (chances, saves, goals)
8. **Calculate ratings** — individual player performance ratings (1-10)

```rust
pub struct MatchEngine;

impl MatchEngine {
    pub fn simulate(
        home: &MatchTeam,
        away: &MatchTeam,
        match_type: MatchType,
    ) -> MatchResult {
        let home_strength = Self::calculate_strength(home);
        let away_strength = Self::calculate_strength(away);

        // Base expected goals from strength difference
        let home_xg = Self::expected_goals(home_strength, away_strength, true);
        let away_xg = Self::expected_goals(away_strength, home_strength, false);

        // Simulate minute-by-minute (simplified)
        let events = Self::simulate_events(home, away, home_xg, away_xg);

        // Calculate individual ratings
        let home_ratings = Self::calculate_ratings(home, &events);
        let away_ratings = Self::calculate_ratings(away, &events);

        MatchResult {
            home_score: events.iter().filter(|e| e.is_home_goal()).count() as u8,
            away_score: events.iter().filter(|e| e.is_away_goal()).count() as u8,
            events,
            home_ratings,
            away_ratings,
            man_of_the_match: Self::determine_motm(&home_ratings, &away_ratings),
        }
    }
}

pub struct MatchTeam {
    pub club_id: u64,
    pub age_group: AgeGroup,
    pub starting_xi: Vec<MatchPlayer>,
    pub substitutes: Vec<MatchPlayer>,
    pub philosophy: Philosophy,
    pub coach_tactical_ability: u8,
    pub morale_average: u8,
}

pub struct MatchResult {
    pub home_score: u8,
    pub away_score: u8,
    pub events: Vec<MatchEvent>,
    pub home_ratings: Vec<PlayerRating>,
    pub away_ratings: Vec<PlayerRating>,
    pub man_of_the_match: u64,
}
```

### 8.2 Team Strength Calculation

```rust
fn calculate_strength(team: &MatchTeam) -> f64 {
    let mut strength = 0.0;

    for player in &team.starting_xi {
        // Position-weighted attribute contribution
        let pos_weight = position_attribute_weights(&player.position);
        let player_strength: f64 = pos_weight.iter()
            .map(|(attr, weight)| player.get_attribute(attr) as f64 * weight)
            .sum();
        strength += player_strength;
    }

    // Modifiers
    strength *= philosophy_effectiveness(team.philosophy, team.age_group);
    strength *= 1.0 + (team.coach_tactical_ability as f64 - 10.0) / 100.0;
    strength *= 1.0 + (team.morale_average as f64 - 50.0) / 200.0;

    strength
}
```

**Position attribute weights (examples):**
- GK: handling 0.3, reflexes 0.25, positioning 0.2, communication 0.15, aerial 0.1
- CB: positioning 0.2, tackling 0.2, heading 0.15, strength 0.15, composure 0.15, pace 0.15
- CM: passing 0.25, vision 0.2, stamina 0.15, technique 0.15, decisions 0.15, positioning 0.1
- ST: finishing 0.3, composure 0.15, movement 0.15, pace 0.15, heading 0.1, dribbling 0.15

### 8.3 Match Events

```rust
pub enum MatchEvent {
    Goal { minute: u8, scorer_id: u64, assist_id: Option<u64>, goal_type: GoalType },
    YellowCard { minute: u8, player_id: u64 },
    RedCard { minute: u8, player_id: u64 },
    Injury { minute: u8, player_id: u64, severity: InjurySeverity },
    Substitution { minute: u8, off_id: u64, on_id: u64 },
    Chance { minute: u8, player_id: u64, outcome: ChanceOutcome },
    Save { minute: u8, goalkeeper_id: u64, quality: SaveQuality },
}

pub enum GoalType {
    OpenPlay,
    Header,
    FreeKick,
    Penalty,
    LongRange,
    OwnGoal,
}
```

### 8.4 Match Reports

**`src-tauri/src/simulation/match_reports.rs`**

After each match, generate a report for the director's inbox:

```rust
pub struct MatchReport {
    pub fixture: Fixture,
    pub result: MatchResult,
    pub summary: String,              // Template-generated text summary
    pub key_moments: Vec<String>,     // "23' - James Wilson scored with a powerful header"
    pub player_ratings: Vec<PlayerRating>,
    pub standout_performers: Vec<u64>,
    pub concerns: Vec<String>,        // "Tom Davies looked fatigued and was subbed at 60'"
    pub development_notes: Vec<String>, // "This match experience boosted Wilson's composure"
    pub coach_assessment: String,      // Age group coach's summary
    pub attended: bool,               // Was the director at this match?
}
```

**Report detail level depends on attendance:**
- **Director attended**: Full detail — all ratings, detailed key moments, hidden attribute hints
- **Director not present**: Summary only — score, standout performers, major concerns, coach assessment
- This incentivizes the time management decision of which matches to attend

### 8.5 Match Impact on Development

Matches are a key development tool:

```rust
pub fn apply_match_development(
    player: &mut Player,
    rating: &PlayerRating,
    match_type: MatchType,
) {
    let base_xp = match match_type {
        MatchType::League => 1.0,
        MatchType::Cup => 1.2,           // Higher stakes = more growth
        MatchType::EvaluationDay => 1.5, // Highest stakes — career-defining
        MatchType::Friendly => 0.6,
        MatchType::Tournament => 0.8,
    };

    // Performance-based: better performance = more growth
    let performance_mult = (rating.overall as f64 - 5.0) / 10.0 + 1.0;

    // Mental attributes grow more from matches than training
    // Composure, decisions, concentration, big match temperament
    for attr in MENTAL_MATCH_ATTRIBUTES {
        maybe_grow_attribute(player, attr, base_xp * performance_mult * 2.0);
    }

    // Physical attributes get match fitness
    maybe_grow_attribute(player, "stamina", base_xp * 0.5);

    // Morale impact
    if rating.overall >= 7 {
        player.morale = (player.morale + 5).min(100);
    } else if rating.overall <= 4 {
        player.morale = player.morale.saturating_sub(3);
    }
}
```

### 8.6 Fixture Generation

**`src-tauri/src/simulation/fixtures.rs`**

Generate season fixtures for all age groups:

```rust
pub struct FixtureSchedule {
    pub age_group: AgeGroup,
    pub league_fixtures: Vec<Fixture>,
    pub cup_fixtures: Vec<Fixture>,
    pub friendlies: Vec<Fixture>,
}

pub struct Fixture {
    pub id: u64,
    pub date: NaiveDate,
    pub home_club_id: u64,
    pub away_club_id: u64,
    pub age_group: AgeGroup,
    pub match_type: MatchType,
    pub competition_name: String,
    pub result: Option<MatchResult>,
}
```

**Schedule structure per age group:**
- U18/U21: ~30 league matches + cup + friendlies
- U14-U16: ~22 league matches + cup
- **Evaluation Day match**: 1 per season (late March/April) — special fixture type
- FA Youth Cup: knockout rounds starting November

### 8.7 FA Youth Cup

The marquee youth competition:

```rust
pub struct YouthCup {
    pub rounds: Vec<CupRound>,
    pub your_team_status: CupStatus,
}

pub struct CupRound {
    pub round_name: String,  // "First Round", "Quarter-Final", etc.
    pub fixtures: Vec<Fixture>,
    pub date_range: (NaiveDate, NaiveDate),
}
```

- First round: November
- Category 1-2 academies enter in later rounds
- Draws are random but seeded by category
- Each round = special event in calendar
- Winning rounds = reputation boost, board happiness, media attention
- Winning the cup = massive reputation event, potential real-world inspired celebration scene

### 8.8 Evaluation Day Match

A special match type that feeds into the Evaluation Day system (Phase 4):

```rust
pub enum MatchType {
    League,
    Cup,
    Friendly,
    Tournament,
    EvaluationDay,  // Special: U16/U17 promotion cohort vs current youth contract squad
}
```

**Evaluation Day match specifics:**
- **Teams**: Promotion cohort (U16/U17 candidates) vs current youth contract squad
- **Always interrupts auto-advance** — this is a must-attend event
- **Enhanced report**: Individual performance ratings carry extra weight for youth contract decisions
- **High development XP** (1.5x) — the pressure and stakes accelerate mental growth
- **Mentality matters most**: Composure, determination, big match temperament heavily affect performance
- **Potential factor amplified**: High-PA players may produce standout moments that reveal their ceiling
- **Staff evaluate during the match**: Each staff member's assessment is colored by what they see
- **Report feeds directly into EvaluationDayView** (Phase 4) for contract decisions

This is where you see which players crumble under pressure and which ones rise. A B-grade player who dominates Evaluation Day might earn a contract over an A-grade player who freezes.

### 8.9 Director's Indirect Influence

The director doesn't pick the team or set tactics directly. Their influence on matches is:

1. **Philosophy** — determines the tactical approach all age groups use
2. **Training quality** — player attributes (the director built this)
3. **Coach quality** — better coaches = better match preparation
4. **IDP alignment** — players in correct positions per their development plan perform better
5. **Morale** — director's relationship management affects team morale
6. **Team selection guidance** — can recommend players to age group coaches (they may or may not listen)

### 8.9 Frontend

**`src/components/matches/MatchCenter.tsx`**
- Upcoming fixtures list (all age groups)
- Recent results with scores
- Click fixture for match report

**`src/components/matches/MatchReport.tsx`**
- Score header with team names
- Key moments timeline (minute-by-minute key events)
- Player ratings table (sortable)
- Man of the match highlight
- Development notes panel
- Coach assessment quote

**`src/components/matches/LeagueTable.tsx`**
- League standings per age group
- Form guide (last 5 results)
- Goal stats

**`src/components/matches/YouthCup.tsx`**
- Cup bracket visualization
- Your team's path highlighted
- Round-by-round results

---

## Deliverables Checklist

- [ ] Match engine factors in coach capability, player mentality, and potential
- [ ] Match events (goals, cards, injuries) occur at realistic frequencies
- [ ] Player ratings (1-10) correlate with attribute quality and match contribution
- [ ] Match reports generated for director's inbox
- [ ] Report detail varies based on whether director attended
- [ ] Match experience boosts player development (especially mental attributes)
- [ ] Evaluation Day match type works: cohort vs youth squad, enhanced reports, mentality emphasis
- [ ] Evaluation Day results feed into Phase 4's EvaluationDayView for contract decisions
- [ ] League fixtures generated for full season, all age groups (U14-U21)
- [ ] FA Youth Cup bracket works with correct round progression
- [ ] League tables update correctly after each match
- [ ] Multiple age groups play on same day (director chooses which to attend)

---

## Key Files

```
src-tauri/src/simulation/
  match_engine.rs, match_reports.rs, fixtures.rs, youth_cup.rs, league_table.rs

src/components/matches/
  MatchCenter.tsx, MatchReport.tsx, MatchTimeline.tsx,
  LeagueTable.tsx, YouthCup.tsx, PlayerRatings.tsx

src/stores/
  matchStore.ts

src/types/
  match.ts
```
