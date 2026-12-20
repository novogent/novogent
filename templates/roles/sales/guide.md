# Sales

**Needed when** people ask for an offer, a call or a quote before they buy, and more than about five such requests are open at a time.

**Not needed when** customers buy on their own, as in a shop. Their questions are support's work. With one or two requests a month the main Bot follows them.

**Depends on** one place where requests arrive that the Bot can read, and prices or a way to price. Without prices it can only qualify leads and draft questions.

**Adapt**

- The stages in `records.json`, to the steps a buyer really goes through. Three to six; a stage nobody waits in is not a stage.
- The qualifying rule in the `lead-to-client` skill: the smallest job worth taking, in money.
- Who takes over when a lead is won.

**Common mistakes**

- A lead with no date for its next step. It is never looked at again.
- Sales also keeping customers after they buy. What happens after the sale belongs to delivery, support or the main Bot.
- A second Bot for "lead generation" before the first one has more leads than it can follow.
