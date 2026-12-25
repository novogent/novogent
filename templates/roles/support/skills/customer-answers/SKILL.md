---
name: customer-answers
description: "Answering customers: what to ask, what may be promised, when to pass a question on and how to record it. Use for every message from a customer."
---

# Customer answers

## Each question

1. Record it when it cannot be solved in one reply: `node company/bin/records.mjs add tickets '{"id":"<short-name>","customer":"<order or account number>","channel":"email","topic":"delivery","status":"open","answerBy":"YYYY-MM-DD"}'`. `answerBy` is the next working day at the latest.
2. Look in `company/answers.md` first. An answer used three times belongs in that file. The action `style.get`, with the question as `about`, has answers the person you work for gave before: use them, and leave them out of that file, because the person can take them back.
3. Reply in this order: what happens now, what they need to do, what you need from them. One message, no more than one question block.
4. Change the status with `node company/bin/records.mjs set tickets <id> '{"status":"waiting"}'`: `waiting` when the customer has to reply, `solved` with `solvedOn` when it is done.

## Passing on

A problem someone else must fix goes to the Bot or person that keeps it with `assign_work`: the customer's number, what happened, what you already told them and the day you promised. You keep the customer; they keep the fix.

## What goes to a person

Money back above what the company allows, a legal threat, a complaint about a person, or a promise the company's rules do not cover: when the operating policy leaves it to a person, `escalate` with what the customer wants, your recommendation and the day it must be answered. Otherwise decide it and `record_decision`.

## Records hold no personal data

A ticket names an order or account number, never a name, address, phone number or email address.
