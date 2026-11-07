# Examples

Three abridged sessions of [`idea-refine`](SKILL.md), one for each way the Land step ends. Each Converge step is shortened: a full session states Value, Cost, Difference, and Bets for every rival direction.

Adapted from `examples.md` in [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills/tree/main/skills/idea-refine).

## 1. Standalone, bets still open

The user says: "I want to help small local restaurants compete with the big delivery platforms."

### Frame

The grilling round asks two questions, each with a recommended answer:

```
❓ **Q1** - **Which part of "compete"**: customer acquisition, delivery logistics, ordering, retention, or the platform fee?

➡️ The platform fee. It is the cost an owner can name.

---

❓ **Q2** - **Who is this for**: the owner, the diner, or both?

➡️ The owner.
```

The user answers: "Owners. They pay 25 to 30 percent commission and cannot leave, because the customers are on the platform. I am thinking software."

The confirmed sentence: "How might we help an independent restaurant owner keep existing customers ordering direct, without the owner paying commission on them?" Success is the share of repeat orders that move off the platform.

The user said "compete". The confirmed sentence names a narrower problem: the platform owns the customer relationship.

### Diverge

1. **Direct channel** (Combination): branded web and SMS ordering for customers who already know the restaurant. It exists because reordering needs no discovery.
2. **Customer pays** (Inversion): the diner pays a small premium and the restaurant pays no commission.
3. **Pickup only** (Constraint removal): drop delivery, which is most of the cost.
4. **Neighbourhood collective** (Scale): twenty to fifty restaurants share one platform and promote each other.
5. **Regulars only** (Audience shift): build for the weekly customers alone, with a one-tap "your usual" reorder. This direction is smaller than the original idea.
6. **Runs itself** (Expert lens): the owner is in the kitchen, so the tool texts a lapsed regular without the owner doing anything. The user did not ask for this direction.

The user reacts: "I like 5 and 6. Number 1 feels necessary but boring. Number 4 is interesting but complex."

### Converge

| | A. Regulars engine (5 + 6) | B. Direct channel plus retention (1 + 5) |
| --- | --- | --- |
| **Value** | Needed. Fifty regulars at 30 dollars a week save about 20,000 dollars a year in commission. | Needed, and only when both halves work together. |
| **Cost** | Medium. The hardest part is the first reorder, because the order history sits on the platform. | High. It is two products. |
| **Difference** | A new context. The platforms build for discovery and ignore retention. | Weak. Square and Toast already sell the channel. |

Direction B is the weak one. The channel that the user called "necessary" is the part Square and Toast already sell, so adding the channel weakens the Difference. The channel can follow once the regulars engine works.

Bets under direction A:

- **Must be true**: a regular will reorder by SMS in place of the delivery app.
- **Must be true**: an owner can name twenty regulars and will share their phone numbers.
- **Should be true**: the saved commission is enough for an owner to spend fifteen minutes on setup.
- **Should be true**: SMS marketing rules allow these texts.
- **Might be true**: an owner wants weekly reporting.

The grilling question recommends A. The user picks A.

### Land

**Destination**: a decision on whether to build an SMS reorder tool for a restaurant's regulars, pickup only, sized to a four-week trial with five restaurants.

**Tickets**:

- Will regulars reorder by SMS in place of the delivery app? (`prototype`)
- Can an owner name twenty regulars and share their numbers? (`grilling`)
- Which SMS marketing rules apply to these texts? (`research`)

**Not yet specified**:

- Whether the saved commission moves an owner to set the tool up. The question sharpens once the trial has an owner in it.

**Out of scope**:

- Direct channel plus retention: two products, and the channel is a commodity.
- Neighbourhood collective: too complex for a first test.
- Customer pays: it asks the diner to pay more for the same meal.
- Delivery: pickup tests the demand without the operations.
- Weekly reporting: a might-be-true bet about a secondary feature.

The agent ends the session: "Bets are still open. Run `/pmatt-stack:wayfinder` on these four parts to chart the map."

## 2. Inside a wayfinder session

The user ran `/pmatt-stack:wayfinder` with "add real-time collaboration to our document editor". Wayfinder is at "Name the destination", and the idea has only the direction it arrived with. The agent calls `idea-refine`.

### Frame

The agent reads the repo before it asks anything. The editor is block-based and saves over REST. There is no WebSocket layer. `src/models/document.ts:45` stores blocks in a flat order.

The user answers the grilling round: "Two to five people, mostly in different sections. Customers keep asking. We lose deals to Notion."

The confirmed sentence: "How might we let two to five people work in one document at once, so that a buyer stops ruling us out?" Success is that collaboration stops appearing as a reason for lost deals.

### Diverge

1. **Block locking** (Imposed constraint): a block locks while someone edits it, and others see who holds it. The flat block model in `src/models/document.ts` can carry a `locked_by` field with little change.
2. **Async first** (Inversion): suggestions and proposed edits that the owner merges, in place of live editing.
3. **Presence only** (Simplification): show who is viewing which section, with no shared editing. This direction is smaller than the original idea.
4. **Branches** (Combination): each person edits a branch and merges it, built on the versioning in `src/models/version.ts`.
5. **AI-mediated** (Scale): each person describes what they want and the AI drafts the section. The user did not ask for this direction.

The user reacts: "1 or 3. We need this shipped."

### Converge

The two rival directions are block locking and presence only. Both are low cost. Presence only is the weak one on value, because a buyer who asks for real-time editing may not accept it. The grilling question recommends block locking, and the user picks it.

Bets under block locking:

- **Must be true**: block locking satisfies a buyer who asks for real-time collaboration.
- **Must be true**: a block can carry a lock without a change to how documents save.
- **Should be true**: the current hosting can hold WebSocket connections for presence.
- **Should be true**: something sensible happens to a lock when its holder disconnects.
- **Might be true**: users want to comment on a locked block.

### Land

The agent returns the four parts to the wayfinder session.

**Destination**: a spec for block-level locking with presence, for two to five people in one document.

**Tickets**:

- Does block locking satisfy the buyers in the last three lost deals? (`grilling`)
- Can a block carry a lock without a change to how documents save? (`prototype`)
- Can the current hosting hold WebSocket connections? (`research`)

**Not yet specified**:

- What happens to a lock when its holder disconnects. This bet waits on the prototype.

**Out of scope**:

- Presence only: it may not satisfy a buyer.
- Async first and branches: each is a different product from the one buyers ask for.
- AI-mediated drafting: no buyer has asked for it.
- Character-level merging: blocks make conflicts rare at this team size.
- Comments on a locked block: a might-be-true bet about a secondary feature.

Charting resumes at "Map the frontier" with this Destination.

## 3. Standalone, no bets open

The user says: "Our weekly retrospectives have gone stale and people dread them."

### Frame

The user answers the grilling round: "Eight people, and three or four talk. The same three-column format for a year. Action items pile up and nothing changes."

The confirmed sentence: "How might we make a retrospective change one thing each week for a team of eight?" Success is that last week's action is done when the next retrospective starts.

The user said "stale". The confirmed sentence names a different problem: nothing follows from the meeting.

### Diverge

1. **One action** (Simplification): one action item per retrospective, with an owner and a date. The next retrospective opens with a demo of that action. This direction is smaller than the original idea.
2. **No meeting** (Inversion): written reflections during the week, then fifteen minutes to agree one change.
3. **For the quiet five** (Audience shift): anonymous topics, dot voting, and pairs before the group.
4. **One question** (Imposed constraint): each week asks a single, different question.
5. **Experiments** (Combination): each action is a two-week hypothesis that the team keeps or drops.
6. **Safety first** (Expert lens): a facilitator would say people stay silent because speaking feels unsafe. The user did not ask for this direction.

The user reacts: "1, and the anonymous topics from 3."

### Converge

The two rival directions are fixing the output (1 and 5) and fixing the input (2, 3, and 4). The grilling question recommends fixing the output. It costs nothing, and it addresses the complaint the user made. The user picks one action per week with anonymous topics.

The grilling round settles the first two bets in the conversation:

- **Must be true**: the user can change the format without approval. The user confirms: "I run the meeting."
- **Should be true**: silence comes from futility and not from fear. The user confirms: "People are blunt one to one."
- **Might be true**: the team wants a tool for anonymous topics.

### Land

**Destination**: the next retrospective runs with anonymous topics and ends with one owned action, which its owner demonstrates the week after.

**Tickets**: none. Both bets were settled in the conversation.

**Not yet specified**: nothing.

**Out of scope**:

- No meeting: the largest change, for a problem a smaller change may fix.
- One question and experiments: each adds process before the single action is proven.
- Safety first: the user ruled fear out.
- A tool for anonymous topics: paper works for eight people.

No bets are open, so the session needs no map. The agent keeps grilling the picked direction: who collects the topics, and what happens when the action is not done.
