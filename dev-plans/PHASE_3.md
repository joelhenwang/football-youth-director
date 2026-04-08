# Phase 3: Calendar + Core Loop (Week 5-7)

## Goal
Implement the plan-then-auto-advance simulation engine: the player plans their weekly agenda upfront, days auto-advance with planned activities, and smart interruptions pause for critical events. Add conflicting event decisions, relationship tracking with key NPCs, and an inbox/notification system. This is the heartbeat of the game — time and relationship management are the core tensions.

---

## Step-by-Step Implementation

### 3.1 Calendar Engine

**`src-tauri/src/simulation/calendar.rs`**

```rust
pub struct Calendar {
    pub current_date: NaiveDate,
    pub season: Season,
    pub day_of_week: Weekday,
    pub scheduled_events: Vec<ScheduledEvent>,
    pub weekly_agenda: WeeklyAgenda,
    pub relationships: RelationshipTracker,
}

pub struct Season {
    pub year: u16,              // e.g., 2024 for 2024/25 season
    pub phase: SeasonPhase,
    pub transfer_window: TransferWindowState,
}

pub enum SeasonPhase {
    PreSeason,      // June - August
    EarlySeason,    // September - December
    MidSeason,      // January - March
    LateSeason,     // April - May
    OffSeason,      // Late May - Early June (reviews, decisions)
}

pub struct ScheduledEvent {
    pub date: NaiveDate,
    pub event_type: EventType,
    pub priority: Priority,
    pub auto_resolve: bool,
}
```

**Core loop: Plan → Auto-Advance → Interrupt**

The game does NOT advance day-by-day manually. Instead:

1. **Plan** — Player sets their weekly agenda (activities for Mon-Sun)
2. **Advance** — Click "Advance Week" (or "Advance to [date]"). Days auto-process with planned activities.
3. **Interrupt** — Auto-advance **pauses** when a critical event occurs. Player handles it, then resumes.
4. **Adjust** — After an interruption, player can modify remaining days' plans before resuming.

```rust
pub struct WeeklyAgenda {
    pub days: [DayPlan; 7],        // Mon-Sun
    pub template: Option<AgendaTemplate>,  // Reusable weekly template
}

pub struct DayPlan {
    pub date: NaiveDate,
    pub activities: Vec<Activity>,
    pub action_points_used: u8,
    pub action_points_total: u8,    // 3-4 per day
    pub status: DayStatus,
}

pub enum DayStatus {
    Planned,        // Not yet processed
    Completed,      // Auto-advanced through
    Interrupted,    // Paused for critical event
    Current,        // Today — being handled
}
```

### 3.2 Activity System

**`src-tauri/src/simulation/activities.rs`**

```rust
pub enum Activity {
    // 1 action point each
    ObserveTraining { age_group: AgeGroup },
    MeetPlayer { player_id: u64 },
    MeetCoach { staff_id: u64 },
    ReviewScoutReports,
    AdminWork,              // budgets, compliance, paperwork
    StudyForLicense,        // progresses license

    // 2 action points
    AttendMatch { fixture_id: u64 },
    BoardMeeting,
    ParentMeeting { player_id: u64 },
    AgentMeeting { agent_id: u64 },

    // Special (full day)
    ScoutingTrip { region: String },
    ConferenceDay,          // networking, reputation boost
}
```

**Activity effects:**
- `ObserveTraining` — reveals hidden player attributes, evaluates coach performance, small development boost to observed players
- `MeetPlayer` — triggers LLM dialogue (Phase 6), affects morale/relationship
- `MeetCoach` — affects coach relationship, philosophy alignment, feedback
- `ReviewScoutReports` — unlocks new scout reports in inbox
- `StudyForLicense` — increments license progress bar
- `AttendMatch` — see match report with more detail, relationship boost with that age group's coach
- `BoardMeeting` — affects board relationship, budget negotiations
- `AgentMeeting` — negotiate, build agent relationships

### 3.2b Smart Interruption System

Auto-advance pauses for these critical events (not configurable — smart defaults):

```rust
pub fn should_interrupt(event: &GameEvent) -> bool {
    matches!(event.event_type,
        // Always interrupt
        EventType::BoardSummons { .. } |
        EventType::FirstTeamRequest { .. } |
        EventType::TransferDeadlineEvent { .. } |
        EventType::EvaluationDay { .. } |

        // Interrupt if involves high-value players
        EventType::PlayerInjury { severity: InjurySeverity::Serious | InjurySeverity::Major, .. } |
        EventType::AgentContact { player_potential: ProdigyLevel::High | ProdigyLevel::Exceptional, .. } |
        EventType::ProdigyScouted { .. } |  // World-class club watching your player

        // Interrupt for conflicts
        EventType::ConflictingEvent { .. }
    )
}
```

Non-critical events (minor injuries, routine scout reports, standard match results) are processed silently and land in the inbox.

### 3.2c Conflicting Events

When two important events overlap on the same day:

```rust
pub struct ConflictingEvent {
    pub option_a: Activity,
    pub option_b: Activity,
    pub description: String,  // "Observe U16 prodigy training OR attend urgent board meeting"
    pub consequences_a: String,
    pub consequences_b: String,
}
```

The game presents a choice screen: pick one, lose the other. This is the core tension — **you can't be everywhere and please everyone**.

Examples:
- Observe prodigy's first training session vs. board quarterly meeting
- Meet unhappy player vs. attend scout's urgent report on a target
- Match day: U18 FA Youth Cup quarter-final vs. U16 Evaluation Day match

### 3.3 Relationship Tracking

**`src-tauri/src/simulation/relationships.rs`**

```rust
pub struct RelationshipTracker {
    pub relationships: HashMap<NpcId, Relationship>,
}

pub struct Relationship {
    pub npc_id: NpcId,
    pub npc_type: NpcType,
    pub trust: i8,           // -100 to 100
    pub respect: i8,         // -100 to 100
    pub last_interaction: NaiveDate,
    pub interaction_history: Vec<InteractionRecord>,
}

pub enum NpcType {
    BoardChairman,
    SportingDirector,
    FirstTeamManager,
    AgeGroupCoach { age_group: AgeGroup },
    HeadOfRecruitment,
    Agent { agent_id: u64 },
    Parent { player_id: u64 },
}
```

**Relationship effects:**
- **Board trust < 30**: Warning meetings, budget cuts, firing risk
- **First team manager respect < 20**: Won't listen to promotion recommendations, may poach youth players without consulting you
- **Coach trust > 70**: Coach follows your philosophy closely, gives better training sessions
- **Agent trust > 60**: Tips you off about available players, smoother negotiations
- **Parent trust < 30**: Public complaints, destabilizes their child, may pull player from academy

Relationships decay slowly if you don't interact. Key NPCs expect regular contact.

### 3.4 Weekly Schedule Template

Pre-populate the agenda with a realistic weekly structure:

| Day | Available Activities | Notes |
|-----|---------------------|-------|
| **Monday** | Recovery day. Video analysis, staff meeting, admin. | Fewer training observations available. |
| **Tuesday** | Full training all age groups. Observation + player meetings. | Peak activity day. |
| **Wednesday** | Midweek matches (U18/U21). Training for non-match groups. | Match attendance option. |
| **Thursday** | Full training. Scouting review. Medical review. | Scout reports become available. |
| **Friday** | Light training. Pre-match prep. Admin. Board call. | Board meeting possible. |
| **Saturday** | MATCH DAY — multiple age groups play. | Must choose which match to attend. |
| **Sunday** | Youth matches (U14-U16). Optional day off. | Rest = small morale boost for you. |

### 3.4 Seasonal Event Schedule

Hard-coded calendar events by month:

**June**: End-of-season reviews, youth contract decisions, retained/released lists
**July**: Trials, pre-season training, new scholar intake, academy audit
**August**: Season start, transfer window closes, squad registration
**September**: Education programme starts, first IDP review
**October**: Half-term tournaments, first phase review
**November**: FA Youth Cup begins, scouting intensifies
**December**: January window prep, holiday schedule, budget review
**January**: Transfer window, loan decisions, mid-season signings
**February**: FA Youth Cup knockouts, international youth tournaments
**March**: Spring review, next season planning, youth contract discussions, **Evaluation Day** (late March/April)
**April**: Youth contract offers (10-18 spots), pro contract offers, release decisions, board quarterly presentations
**May**: Season ends, tournaments, award ceremonies, exit interviews

### 3.5 Event System

**`src-tauri/src/simulation/events.rs`**

```rust
pub enum EventType {
    // Scheduled
    MatchDay { fixture: Fixture },
    TrainingSession { age_group: AgeGroup },
    StaffMeeting,
    BoardMeeting,
    TransferWindowOpen,
    TransferWindowClose,
    YouthContractDecisionDeadline,
    EvaluationDay { cohort_age_group: AgeGroup },
    ProdigyScouted { player_id: u64, scouting_club: String },
    AcademyAudit,
    EndOfSeasonReview,

    // Random (probability per day)
    PlayerInjury { player_id: u64 },
    ParentComplaint { player_id: u64 },
    AgentContact { player_id: u64 },
    MediaStory { topic: String },
    FirstTeamRequest { player_id: u64 },    // senior manager wants a youth player
    PlayerHomesick { player_id: u64 },
    CoachConflict { staff_id: u64, staff_id_2: u64 },
    ScoutDiscovery { player_id: u64 },      // scout found someone special
    InternationalCallUp { player_id: u64 },
    FacilityIssue,                           // pitch waterlogged, gym broken, etc.
}

pub struct GameEvent {
    pub id: u64,
    pub date: NaiveDate,
    pub event_type: EventType,
    pub title: String,
    pub description: String,
    pub requires_response: bool,
    pub response_deadline: Option<NaiveDate>,
    pub responses: Vec<EventResponse>,
}
```

**Random event probabilities** (per day):
- Player injury: 2% per player in training
- Parent complaint: 5% (higher if player underperforming)
- Agent contact: 3% (higher for high-potential players)
- First team request: 1% (higher for top performers in good clubs)
- Homesickness: 2% for players far from home under 16

### 3.6 Inbox / Notification System

**`src-tauri/src/data/inbox.rs`**
```rust
pub struct InboxMessage {
    pub id: u64,
    pub date: NaiveDate,
    pub from: MessageSender,
    pub subject: String,
    pub body: String,
    pub category: MessageCategory,
    pub read: bool,
    pub requires_action: bool,
    pub action_deadline: Option<NaiveDate>,
    pub related_event_id: Option<u64>,
}

pub enum MessageCategory {
    Event,
    ScoutReport,
    MatchReport,
    Transfer,
    Staff,
    Board,
    Personal,  // license progress, job offers
}
```

### 3.7 Frontend: Calendar + Agenda View

**`src/components/calendar/CalendarView.tsx`**
- Monthly calendar grid showing events/matches
- Day detail panel when clicking a date
- Color-coded days: planned (blue), completed (green), interrupted (orange), match day (red)

**`src/components/calendar/WeeklyAgenda.tsx`**
- 7-day agenda planner (drag-and-drop activities onto days)
- Action points budget per day shown
- Pre-fill from template (reusable weekly templates)
- Scheduled events auto-placed (matches, meetings)
- "Advance Week" button (processes all planned days with interruptions)
- "Advance to [date]" for multi-week jumps

**`src/components/calendar/InterruptionModal.tsx`**
- Full-screen modal when auto-advance pauses
- Shows the critical event description
- Required action (respond, decide, acknowledge)
- Option to adjust remaining days' plans before resuming
- "Resume Auto-Advance" button

**`src/components/calendar/ConflictDecision.tsx`**
- Side-by-side comparison of two conflicting activities
- Consequences preview for each choice
- "Choose A" / "Choose B" buttons
- Shows what you'll miss

**`src/components/relationships/RelationshipPanel.tsx`**
- Sidebar panel or dashboard widget
- Key NPC relationship meters (trust + respect)
- Warning indicators when relationships are low
- Last interaction date

**`src/components/inbox/Inbox.tsx`**
- Message list with filters (All, Unread, Events, Scout Reports, etc.)
- Message detail view
- Action buttons for messages that require response
- Unread count badge in sidebar

### 3.8 Tauri Commands

```rust
#[tauri::command]
async fn set_weekly_agenda(state: State<'_, AppState>, agenda: WeeklyAgenda) -> Result<(), String>;

#[tauri::command]
async fn advance_week(state: State<'_, AppState>) -> Result<WeekAdvanceResult, String>;
// Returns: completed days, any interruptions, inbox messages generated

#[tauri::command]
async fn advance_to_date(state: State<'_, AppState>, target: NaiveDate) -> Result<AdvanceResult, String>;
// Processes multiple weeks, stops on interruption

#[tauri::command]
async fn handle_interruption(state: State<'_, AppState>, event_id: u64, response: EventResponse) -> Result<(), String>;

#[tauri::command]
async fn resolve_conflict(state: State<'_, AppState>, conflict_id: u64, chosen: Activity) -> Result<(), String>;

#[tauri::command]
async fn resume_advance(state: State<'_, AppState>) -> Result<AdvanceResult, String>;

#[tauri::command]
async fn get_inbox(state: State<'_, AppState>, filter: Option<MessageCategory>) -> Result<Vec<InboxMessage>, String>;

#[tauri::command]
async fn get_relationships(state: State<'_, AppState>) -> Result<Vec<Relationship>, String>;
```

---

## Deliverables Checklist

- [ ] Weekly agenda planner: can set activities for each day of the week
- [ ] Auto-advance processes planned days correctly
- [ ] Smart interruptions pause auto-advance for critical events
- [ ] Non-critical events processed silently, appear in inbox
- [ ] Conflicting events present as A/B decisions with consequences
- [ ] Relationship meters track trust/respect for key NPCs
- [ ] Relationships decay when neglected, improve with interactions
- [ ] Season phase transitions at correct months
- [ ] Scheduled events appear on correct dates (matches, meetings, windows, Evaluation Day)
- [ ] Random events fire at expected frequency
- [ ] Inbox receives messages for all processed events
- [ ] Can advance multiple weeks without errors; state is consistent
- [ ] Reusable agenda templates work (save/load weekly plans)

---

## Key Files

```
src-tauri/src/simulation/
  calendar.rs, activities.rs, events.rs, day_processor.rs,
  relationships.rs, interruptions.rs, agenda.rs

src-tauri/src/data/
  inbox.rs, events.rs, relationships.rs

src/components/calendar/
  CalendarView.tsx, WeeklyAgenda.tsx, InterruptionModal.tsx,
  ConflictDecision.tsx, AgendaTemplate.tsx

src/components/relationships/
  RelationshipPanel.tsx

src/components/inbox/
  Inbox.tsx, MessageDetail.tsx

src/stores/
  calendarStore.ts, inboxStore.ts, relationshipStore.ts
```
