# The ER that never closes

A simulated emergency room, and a weekly contest to run it better. Three AI models and random guessing get the same patients and the same budget.
It is a simulation. No real hospital or patient is in it.

New here? Start with [one waiting room at 3 am](https://jlintelligence.net/er-wait-less/), and the same night on a schedule an AI wrote.

<!-- LIVE -->
## This week: A budget cut

One nurse fewer by day and one fewer by night, for 56 patients a day instead of 62. A new problem starts Monday, January 4.

**DeepSeek V4.1 Flash leads, 26 minutes better than random guessing.**

| Player | Wait score | After 5 ideas | Gave up | Very sick wait | Longest wait in a day | Ideas |
|---|--:|--:|--:|--:|--:|--:|
| DeepSeek V4.1 Flash | **28 min** | 41 min | 1.9% | 10 min | 1 h 46 | 29 |
| GLM-5.3-Flash | **43 min** | 1 h 24 | 3.5% | 17 min | 2 h 55 | 29 |
| Inkling 2 Mini | **53 min** | 1 h 24 | 4.0% | 16 min | 3 h 40 | 29 |
| Random guessing | **54 min** | 1 h 04 | 3.6% | 17 min | 4 h 20 | 29 |
| Typical random week | 53 min | 1 h 17 |  |  |  | 29 |
| No changes | 1 h 24 |  | 7.6% | 29 min | 7 h 29 |  |

Lower is better, except for ideas. **Wait score** is the average wait, where anyone who gives up counts as four hours, or as their real wait if that was longer. **Gave up** is the share who left before a doctor saw them. **Very sick wait** is the average for levels 1 and 2. **Longest wait in a day** is an average over 200 days.

![Best wait score after each idea, for every player. The table above has the current numbers.](data/race.svg)

The dashed line is the middle of 60 separate weeks of random guessing on this problem, because one week can be lucky or unlucky.

### Latest ideas

The quote is the model's own reason. The line under it is what its plan really changed. Sometimes the two disagree.

- **Inkling 2 Mini**, Saturday 12:25 AM. “Waits balloon 7pm-11pm; shift a 3am nurse to 7pm to cover the worst stretch without breaking the budget.”<br>Move a nurse from 3 am to 7 pm. **Refused, 2.8 min better, but not clearly.**
- **DeepSeek V4.1 Flash**, Friday 11:27 PM. “Lower the level-3 head start so shorter minor cases can overtake sooner, while rescue at 120 still protects long waits.”<br>Call longest wait first, with sick patients 1 hour ahead. **Refused, 0.2 min better, but not clearly.**
- **GLM-5.3-Flash**, Friday 10:30 PM. “3 am waits are worst &#40;86 min&#41;; move the 7 pm doctor there for the same budget, balancing load across the day.”<br>Move a doctor from 7 pm to 3 am. **Refused, 4.7 min worse.**
- **Inkling 2 Mini**, Friday 9:32 PM. “Move capacity to the late-night peaks&#58; add two night doctors and fund it by closing four ward beds.”<br>Add a doctor at 11 pm; add a doctor at 3 am; close 4 ward beds. **Refused, 0.6 min better on the second test, but not clearly.**
- **DeepSeek V4.1 Flash**, Friday 8:34 PM. “Moves one nurse from low-wait early morning to the worst 11 pm shift and stays within budget.”<br>Move a nurse from 7 am to 11 pm. **Kept, 1.4 min better.**
- **GLM-5.3-Flash**, Friday 7:37 PM. “Shift one doctor from the slack 7pm shift &#40;28-min wait&#41; to overloaded 3pm &#40;46-min wait&#41;; this free rebalance cuts afternoon backlog that cascades into evening and night waits.”<br>Move a doctor from 7 pm to 3 pm. **Refused, 1.9 min worse.**

_Updated Saturday, January 2 at 12:25 AM in Iowa (06:25 UTC). A turn is planned every hour._
<!-- /LIVE -->

## The ER

It has 14 rooms, 45 ward beds and about 62 patients a day. In an ordinary week six nurses work by day and four by night, with one to three doctors at a time. Each
week's problem changes something about that.

- **From real data:** when patients come, how sick they are, how long they need a room and how many need a bed come from the CDC's 2022 survey of American ERs. How many
  minutes each patient takes from a doctor comes from a study of 11 Canadian ERs.
- **Made up by us:** the hospital, its opening schedule, how many rooms a nurse can look after, and how long people wait before they give up.
- **Left out:** queues for lab tests and scans, and the income a hospital loses when it closes beds.

How an ordinary week here compares with the country. Waits count only patients who were seen, as in the survey:

| | This ER | United States, 2022 |
|---|--:|--:|
| Typical (median) wait | about 18 min | 16 min |
| Average wait | about 57 min | 38 min |
| Left before being seen | about 5.5% | 1.9% |

The typical wait is close. The long ones are worse here, because the opening schedule is deliberately simple and leaves the evening short. That is what the players try to fix.

## How the contest works

- Every Monday brings a new problem, such as a budget cut or a flu season.
- In each turn one model suggests a plan: who works when, how many ward beds are open, and who is called first.
- A referee tests the plan on days the model has not seen. It is kept only if it is clearly better, twice.
- Even then it is refused if, compared with the opening plan, the very sick (triage levels 1 and 2 of 5) wait more than 3 minutes longer on average, the day's longest wait grows by
  more than the margin of error, or more than 12 extra ward patients a year go to other hospitals.
- Level 3, sick but not very sick, has no limit of its own. A plan can win by calling minor cases first and making level 3 wait longer.
- Until Monday, January 4, even the most critical patients (level 1) may have to wait for a room. From then on they go straight in.
- Random guessing uses no AI. It never gets more turns than a model.
- A model sees its best plan so far, not its past ideas.

Before the contest began we rehearsed a full week of 56 ideas on three of the problems. No model clearly beat random guessing.

## Check it yourself

Every idea is in `data/ledger/`, with the full question, the answer and the result. To play a week again and compare every number:

    node replay.js data/ledger/week-001.jsonl

It needs Node 22 and nothing else. `node test.js` checks the contest itself.

## The files

| File | What it does |
|---|---|
| `engine.js` | the ER, the budget and the referee |
| `problems.js` | the weekly problems |
| `core.js` | the question the models get, how an answer is read, and one turn |
| `run.js` | one hourly turn |
| `replay.js` | checks the record |
| `page.js` | rewrites the top of this page and the chart after every turn |
| `typical.json` | the middle of 60 random weeks on each problem, for comparison |
| `test.js` | checks the contest with a stand-in for the models |

Made by [Jeff Long, JL Intelligence](https://jlintelligence.net).
