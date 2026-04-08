# Phase 3: Calendar + Core Loop (Week 5-7)

## Goal
Implement the day-by-day simulation engine with a calendar system, daily activity selection, weekly/seasonal events, and an inbox/notification system. This is the heartbeat of the game — the core loop that drives everything.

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
    pub auto_resolve: bool,  // true = happens without player input
}
```

**Key calendar logic:**
- `advance_day()` — core function, processes one day:
  1. Check for scheduled events on this date
  2. Generate random events (probability-based)
  3. Process training sessions (auto or observed)
  4. Process matches (if match day)
  5. Update player states (fitness, morale, development)
  6. Generate inbox messages
  7. Return `DayResult` with events, messages, state changes

### 3.2 Daily Activity System

**`src-tauri/src/simulation/activities.rs`**

Each day, the player has a limited number of **action points** (e.g., 3-4 per day). Activities cost action points:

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

    // Special (full day)
    ScoutingTrip { region: String },
    ConferenceDay,          // networking, reputation boost
}

pub struct DayPlan {
    pub date: NaiveDate,
    pub activities: Vec<Activity>,
    pub action_points_used: u8,
    pub action_points_total: u8,
}
```

**Activity effects:**
- `ObserveTraining` — reveals hidden player attributes, evaluates coach performance, small development boost to observed players
- `MeetPlayer` — triggers LLM dialogue (Phase 6), affects morale/relationship
- `ReviewScoutReports` — unlocks new scout reports in inbox
- `StudyForLicense` — increments license progress bar
- `AttendMatch` — see match report with more detail, relationship boost with that age group's coach

### 3.3 Weekly Schedule Template

Pre-populate the calendar with a realistic weekly structure:

| Day | Available Activities | Notes |
|-----|---------------------|-------|
| **Monday** | Recovery day. Video analysis, staff meeting, admin. | Fewer training observations available. |
| **Tuesday** | Full training all age groups. Observation + player meetings. | Peak activity day. |
| **Wednesday** | Midweek matches (U18/U21). Training for non-match groups. | Match attendance option. |
| **Thursday** | Full training. Scouting review. Medical review. | Scout reports become available. |
| **Friday** | Light training. Pre-match prep. Admin. Board call. | Board meeting possible. |
| **Saturday** | MATCH DAY — multiple age groups play. | Must choose which match to attend. |
| **Sunday** | Youth matches (U9-U16). Optional day off. | Rest = small morale boost for you. |

### 3.4 Seasonal Event Schedule

Hard-coded calendar events by month:

**June**: End-of-season reviews, scholarship decisions, retained/released lists
**July**: Trials, pre-season training, new scholar intake, academy audit
**August**: Season start, transfer window closes, squad registration
**September**: Education programme starts, first IDP review
**October**: Half-term tournaments, first phase review
**November**: FA Youth Cup begins, scouting intensifies
**December**: January window prep, holiday schedule, budget review
**January**: Transfer window, loan decisions, mid-season signings
**February**: FA Youth Cup knockouts, international youth tournaments
**March**: Spring review, next season planning, scholarship discussions
**April**: Scholarship offers, pro contract offers, release decisions, board presentations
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
    ScholarshipDecisionDeadline,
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

### 3.7 Frontend: Calendar View

**`src/components/calendar/CalendarView.tsx`**
- Monthly calendar grid showing events/matches
- Day detail panel when clicking a date
- Activity selection interface for current day
- Action points display (e.g., "2/4 actions remaining")
- "Advance Day" / "Advance to Next Event" buttons

**`src/components/calendar/DayView.tsx`**
- Current day's available activities (buttons/cards)
- Scheduled events for the day
- Quick stats: players in training, matches today, inbox count

**`src/components/inbox/Inbox.tsx`**
- Message list with filters (All, Unread, Events, Scout Reports, etc.)
- Message detail view
- Action buttons for messages that require response
- Unread count badge in sidebar

### 3.8 Tauri Commands

```rust
#[tauri::command]
async fn advance_day(state: State<'_, AppState>) -> Result<DayResult, String>;

#[tauri::command]
async fn advance_to_date(state: State<'_, AppState>, target: NaiveDate) -> Result<Vec<DayResult>, String>;

#[tauri::command]
async fn select_activity(state: State<'_, AppState>, activity: Activity) -> Result<ActivityResult, String>;

#[tauri::command]
async fn get_inbox(state: State<'_, AppState>, filter: Option<MessageCategory>) -> Result<Vec<InboxMessage>, String>;

#[tauri::command]
async fn respond_to_event(state: State<'_, AppState>, event_id: u64, response: EventResponse) -> Result<(), String>;
```

---

## Deliverables Checklist

- [ ] Day advances correctly, date updates, weekday changes
- [ ] Season phase transitions at correct months
- [ ] Activity selection works with action point limits
- [ ] Scheduled events appear on correct dates (matches, meetings, windows)
- [ ] Random events fire at expected frequency
- [ ] Inbox receives messages for events, scout reports, match reports
- [ ] Calendar UI shows month view with events
- [ ] Day view shows available activities with action point cost
- [ ] "Advance Day" and "Advance to Next Event" work correctly
- [ ] Can advance 30+ days without errors; state is consistent

---

## Key Files

```
src-tauri/src/simulation/
  calendar.rs, activities.rs, events.rs, day_processor.rs

src-tauri/src/data/
  inbox.rs, events.rs

src/components/calendar/
  CalendarView.tsx, DayView.tsx, ActivitySelector.tsx

src/components/inbox/
  Inbox.tsx, MessageDetail.tsx

src/stores/
  calendarStore.ts, inboxStore.ts
```
