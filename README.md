# The ER that never closes

A simulated emergency room, and a weekly contest to run it better. Three AI models and a random search get the same patients and the same budget.
It is a simulation. No real hospital or patient is in it.

## How the contest works

- Every Monday brings a new problem, such as a budget cut or a flu season.
- Each hour one model suggests a plan: who works when, how many ward beds are open, and who is called first.
- A referee tests the plan on days the model has not seen. It is kept only if it is clearly better, twice, and only if the very sick don't wait longer, the
  day's longest wait doesn't grow, and no more than a few extra ward patients a year go to other hospitals.
- Random search only guesses. It never gets more turns than a model.
- A model sees its best plan so far, not its past ideas.

The score is the average wait. Anyone who gives up counts as four hours, or as their real wait if that was longer.

## Check it yourself

Every idea will be in `data/ledger/`, with the full question, the answer and the result. To play a week again and compare every number:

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
| `typical.json` | the middle of 60 random weeks on each problem, for comparison |
| `test.js` | checks the contest with a stand-in for the models |

Made by [Jeff Long, JL Intelligence](https://jlintelligence.net).
